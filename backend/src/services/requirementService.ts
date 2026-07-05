/**
 * 需求分析服务 - 使用 Function Calling
 * AI 通过调用工具查询产品和供应商信息，生成结构化的需求分析结果
 */

import type { ParsedRequirement, SceneType, RequirementProduct, ProductCategory } from '../types/requirement'
import { aiService, Message } from './aiService'
import { tools } from '../tools/toolDefinitions'
import { executeTool } from '../tools/toolExecutor'
import { loadPrompt } from '../prompts/loader'

/**
 * 非 MRO 输入异常 — 当 AI 判定用户输入不属于 MRO 劳保用品采购时抛出
 */
export class NonMROError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'NonMROError'
  }
}

/**
 * 生成唯一 ID
 */
const generateId = () => `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`

/**
 * parseAIResponse 的返回类型
 */
type ParseResult =
  | { type: 'non_mro'; message: string }
  | { type: 'success'; scene: SceneType; products: RequirementProduct[] }
  | { type: 'error' }

/**
 * System Prompt — 从外部文件加载（缓存避免重复 I/O）
 */
function getSystemPrompt(): string {
  return loadPrompt('requirement-analysis')
}

/**
 * 场景关键词映射
 */
const SCENE_KEYWORDS: Record<string, SceneType> = {
  '工地': 'construction',
  '建筑': 'construction',
  '施工': 'construction',
  '重体力': 'construction',
  '焊接': 'welding',
  '焊工': 'welding',
  '热加工': 'welding',
  '焊割': 'welding'
}

/**
 * 场景中文映射
 */
const SCENE_LABELS: Record<SceneType, string> = {
  construction: '建筑工地/重体力作业',
  welding: '焊接/热加工作业'
}

/**
 * 解析 AI 返回的内容为结构化结果
 *
 * 返回值：
 * - { type: 'non_mro', message } — AI 判定输入不属于 MRO 劳保用品采购
 * - { type: 'success', scene, products } — 正常解析成功
 * - { type: 'error' } — 解析失败，需要走降级方案
 */
function parseAIResponse(content: string): ParseResult {
  console.log('[requirementService] [parseAIResponse] Starting parsing, content length:', content.length)

  try {
    const jsonMatch = content.match(/\{[\s\S]*\}/)
    if (!jsonMatch) {
      console.error('[requirementService] [parseAIResponse] No JSON block found in response')
      console.error('[requirementService] [parseAIResponse] First 500 chars:', content.substring(0, 500))
      return { type: 'error' }
    }

    console.log('[requirementService] [parseAIResponse] Found JSON block, length:', jsonMatch[0].length)
    const parsed = JSON.parse(jsonMatch[0])

    // 优先检查是否为非 MRO 输入
    if (parsed.isMRO === false) {
      console.log('[requirementService] [parseAIResponse] AI determined input is NOT MRO-related')
      const message = typeof parsed.message === 'string'
        ? parsed.message
        : '抱歉，本系统仅支持MRO劳保用品采购需求分析，请输入相关的采购需求'
      return { type: 'non_mro', message }
    }

    let scene: SceneType | null = null
    if (parsed.scene === 'construction' || parsed.scene === 'welding') {
      scene = parsed.scene
      console.log('[requirementService] [parseAIResponse] Scene validated:', scene)
    } else if (typeof parsed.scene === 'string') {
      console.log('[requirementService] [parseAIResponse] Scene is non-standard:', parsed.scene)
      for (const [keyword, value] of Object.entries(SCENE_KEYWORDS)) {
        if (parsed.scene.includes(keyword)) {
          scene = value
          console.log('[requirementService] [parseAIResponse] Scene mapped via keyword:', keyword, '->', value)
          break
        }
      }
    } else {
      console.warn('[requirementService] [parseAIResponse] Scene field missing or invalid:', parsed.scene)
    }

    if (!Array.isArray(parsed.products)) {
      console.error('[requirementService] [parseAIResponse] products is not an array, type:', typeof parsed.products)
      return { type: 'error' }
    }

    console.log('[requirementService] [parseAIResponse] Found', parsed.products.length, 'product items in response')
    const products: RequirementProduct[] = []
    const validCategories: ProductCategory[] = ['gloves', 'helmet', 'shoes', 'clothing', 'accessories']

    for (const item of parsed.products) {
      if (!item.category || !item.name) {
        console.warn('[requirementService] [parseAIResponse] Skipping item - missing category/name:', item)
        continue
      }

      if (!validCategories.includes(item.category)) {
        console.warn('[requirementService] [parseAIResponse] Skipping item - invalid category:', item.category)
        continue
      }

      const quantity = typeof item.quantity === 'number' ? item.quantity : 1
      products.push({ category: item.category, name: item.name, quantity })
      console.log('[requirementService] [parseAIResponse] Added product:', item.name, '-', item.category, 'x', quantity)
    }

    if (!scene) {
      console.error('[requirementService] [parseAIResponse] Final scene is null')
    }
    if (products.length === 0) {
      console.error('[requirementService] [parseAIResponse] No valid products after filtering')
    }

    if (!scene || products.length === 0) {
      console.error('[requirementService] [parseAIResponse] Parsing failed - scene or products invalid')
      return { type: 'error' }
    }

    console.log('[requirementService] [parseAIResponse] Parsing succeeded - scene:', scene, ', products:', products.length)
    return { type: 'success', scene, products }
  } catch (error: any) {
    console.error('[requirementService] [parseAIResponse] JSON parsing exception:', error.message)
    console.error('[requirementService] [parseAIResponse] Response snippet:', content.substring(0, 200))
    return { type: 'error' }
  }
}

/**
 * 使用关键词匹配的降级方案
 */
function fallbackAnalyze(rawInput: string): ParsedRequirement {
  console.log('[requirementService] [fallbackAnalyze] ===== START =====')
  console.log('[requirementService] [fallbackAnalyze] Input:', rawInput)

  let scene: SceneType = 'construction'
  let matchedKeyword: string | null = null

  for (const [keyword, value] of Object.entries(SCENE_KEYWORDS)) {
    if (rawInput.includes(keyword)) {
      console.log('[requirementService] [fallbackAnalyze] Matched keyword:', keyword, '->', value)
      if (value === 'welding') {
        scene = 'welding'
        matchedKeyword = keyword
        break
      }
    }
  }

  console.log('[requirementService] [fallbackAnalyze] Detected scene:', scene, '(keyword:', matchedKeyword || 'default', ')')

  const quantityMatch = rawInput.match(/(\d+)\s*(副|个|顶|双|套|名|人)/)
  const quantity = quantityMatch ? parseInt(quantityMatch[1]) : 50
  console.log('[requirementService] [fallbackAnalyze] Extracted quantity:', quantity, '(matched:', quantityMatch?.[0] || 'default 50', ')')

  const products: RequirementProduct[] = []

  if (scene === 'construction') {
    console.log('[requirementService] [fallbackAnalyze] Processing construction scene')
    if (rawInput.includes('手套') || rawInput.includes('劳保')) {
      products.push({ category: 'gloves', name: '防护手套', quantity })
      console.log('[requirementService] [fallbackAnalyze] Added gloves (matched keyword)')
    }
    if (rawInput.includes('安全帽') || rawInput.includes('头盔')) {
      products.push({ category: 'helmet', name: '安全帽', quantity })
      console.log('[requirementService] [fallbackAnalyze] Added helmet (matched keyword)')
    }
    if (rawInput.includes('鞋') || rawInput.includes('安全鞋')) {
      products.push({ category: 'shoes', name: '安全鞋', quantity })
      console.log('[requirementService] [fallbackAnalyze] Added shoes (matched keyword)')
    }

    if (products.length === 0) {
      console.log('[requirementService] [fallbackAnalyze] No product keywords matched, using default construction set')
      products.push(
        { category: 'gloves', name: '防护手套', quantity },
        { category: 'helmet', name: '安全帽', quantity },
        { category: 'shoes', name: '安全鞋', quantity }
      )
    }
  } else {
    console.log('[requirementService] [fallbackAnalyze] Processing welding scene')
    if (rawInput.includes('手套') || rawInput.includes('劳保')) {
      products.push({ category: 'gloves', name: '焊接手套', quantity })
      console.log('[requirementService] [fallbackAnalyze] Added gloves (matched keyword)')
    }
    if (rawInput.includes('安全帽') || rawInput.includes('头盔')) {
      products.push({ category: 'helmet', name: '安全帽', quantity })
      console.log('[requirementService] [fallbackAnalyze] Added helmet (matched keyword)')
    }
    if (rawInput.includes('面罩') || rawInput.includes('防护')) {
      products.push({ category: 'accessories', name: '焊接面罩', quantity })
      console.log('[requirementService] [fallbackAnalyze] Added accessories (matched keyword)')
    }

    if (products.length === 0) {
      console.log('[requirementService] [fallbackAnalyze] No product keywords matched, using default welding set')
      products.push(
        { category: 'gloves', name: '焊接手套', quantity },
        { category: 'helmet', name: '安全帽', quantity },
        { category: 'accessories', name: '焊接面罩', quantity }
      )
    }
  }

  console.log('[requirementService] [fallbackAnalyze] Generated', products.length, 'products:', products.map(p => p.name).join(', '))
  console.log('[requirementService] [fallbackAnalyze] ===== END =====')

  return {
    id: generateId(),
    rawInput,
    scene,
    products,
    createdAt: new Date().toISOString()
  }
}

export const requirementService = {
  /**
   * 分析采购需求
   * 使用 Function Calling，让 AI 主动查询产品和供应商信息
   */
  analyze: async (rawInput: string): Promise<ParsedRequirement> => {
    const startTime = Date.now()
    console.log('[requirementService] [analyze] ===== START =====')
    console.log('[requirementService] [analyze] Raw input:', rawInput)
    console.log('[requirementService] [analyze] Input length:', rawInput.length)

    const messages: Message[] = [
      { role: 'system', content: getSystemPrompt() },
      { role: 'user', content: rawInput }
    ]

    console.log('[requirementService] [analyze] Messages prepared:', messages.length, '(system + user)')

    try {
      console.log('[requirementService] [analyze] Calling aiService.chatWithTools...')
      const aiResponse = await aiService.chatWithTools(
        messages,
        tools,
        async (toolName: string, params: Record<string, any>) => {
          console.log('[requirementService] [analyze] Tool executor called:', toolName, 'with params:', JSON.stringify(params))
          const result = await executeTool(toolName, params)
          console.log('[requirementService] [analyze] Tool executor result:', toolName, '- success:', result.success)
          return {
            success: result.success,
            data: result.data,
            error: result.error
          }
        }
      )

      console.log('[requirementService] [analyze] AI response received - maxLoopExceeded:', aiResponse.maxLoopExceeded)
      console.log('[requirementService] [analyze] Tool call stats:', JSON.stringify(aiResponse.toolCallStats))
      console.log('[requirementService] [analyze] AI response content length:', aiResponse.content.length)

      if (aiResponse.maxLoopExceeded) {
        console.warn('[requirementService] [analyze] WARNING: Max loop count exceeded, using last response')
      }

      console.log('[requirementService] [analyze] Starting response parsing...')
      const parsed = parseAIResponse(aiResponse.content)

      if (parsed.type === 'non_mro') {
        const duration = Date.now() - startTime
        console.log('[requirementService] [analyze] ===== END (non-MRO detected) =====')
        console.log('[requirementService] [analyze] Message:', parsed.message)
        console.log('[requirementService] [analyze] Total duration:', duration, 'ms')
        throw new NonMROError(parsed.message)
      }

      if (parsed.type === 'success') {
        const duration = Date.now() - startTime
        console.log('[requirementService] [analyze] ===== END (AI success) =====')
        console.log('[requirementService] [analyze] Result - scene:', parsed.scene, ', products:', parsed.products.length)
        console.log('[requirementService] [analyze] Total duration:', duration, 'ms')

        return {
          id: generateId(),
          rawInput,
          scene: parsed.scene,
          products: parsed.products,
          createdAt: new Date().toISOString()
        }
      }

      console.warn('[requirementService] [analyze] AI response parsing FAILED, switching to fallback')
      return fallbackAnalyze(rawInput)

    } catch (error: any) {
      // NonMROError 需要向上传播，不走降级方案
      if (error instanceof NonMROError) {
        throw error
      }

      const duration = Date.now() - startTime
      console.error('[requirementService] [analyze] ===== END (EXCEPTION) =====')
      console.error('[requirementService] [analyze] Exception caught:', error.message)
      console.error('[requirementService] [analyze] Stack:', error.stack?.substring(0, 500))
      console.error('[requirementService] [analyze] Duration before error:', duration, 'ms')
      console.warn('[requirementService] [analyze] Switching to fallback keyword matching')
      return fallbackAnalyze(rawInput)
    }
  }
}

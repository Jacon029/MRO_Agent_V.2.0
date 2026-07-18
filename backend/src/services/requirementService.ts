/**
 * 需求分析服务 - 使用 Function Calling
 * AI 通过调用工具查询产品和供应商信息，生成结构化的需求分析结果
 */

import type { ParsedRequirement, SceneType, RequirementProduct, ProductCategory } from '../types/requirement'
import { aiService, Message } from './aiService'
import { mroModule } from '../modules/mro'
import { executeTool } from '../tools/toolExecutor'
import { loadPrompt } from '../prompts/loader'
import { logger } from '../utils/logger'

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
 * 仅用于 fallbackAnalyze 的关键词匹配，非跨模块复用，保留在此处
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

// SCENE_LABELS 已提取到 constants/index.ts（单一真源）
// 原在此处定义但未被使用（死代码），已删除

/**
 * 解析 AI 返回的内容为结构化结果
 *
 * 返回值：
 * - { type: 'non_mro', message } — AI 判定输入不属于 MRO 劳保用品采购
 * - { type: 'success', scene, products } — 正常解析成功
 * - { type: 'error' } — 解析失败，需要走降级方案
 */
function parseAIResponse(content: string): ParseResult {
  logger.ai('parseAIResponse Starting parsing', { contentLength: content.length })

  try {
    const jsonMatch = content.match(/\{[\s\S]*\}/)
    if (!jsonMatch) {
      logger.error('parseAIResponse No JSON block found in response')
      logger.error('parseAIResponse First 500 chars', { snippet: content.substring(0, 500) })
      return { type: 'error' }
    }

    logger.ai('parseAIResponse Found JSON block', { length: jsonMatch[0].length })
    const parsed = JSON.parse(jsonMatch[0])

    // 优先检查是否为非 MRO 输入
    if (parsed.isMRO === false) {
      logger.ai('parseAIResponse AI determined input is NOT MRO-related')
      const message = typeof parsed.message === 'string'
        ? parsed.message
        : '抱歉，本系统仅支持MRO劳保用品采购需求分析，请输入相关的采购需求'
      return { type: 'non_mro', message }
    }

    let scene: SceneType | null = null
    if (parsed.scene === 'construction' || parsed.scene === 'welding') {
      scene = parsed.scene
      logger.ai('parseAIResponse Scene validated', { scene })
    } else if (typeof parsed.scene === 'string') {
      logger.ai('parseAIResponse Scene is non-standard', { scene: parsed.scene })
      for (const [keyword, value] of Object.entries(SCENE_KEYWORDS)) {
        if (parsed.scene.includes(keyword)) {
          scene = value
          logger.ai('parseAIResponse Scene mapped via keyword', { keyword, value })
          break
        }
      }
    } else {
      logger.warn('parseAIResponse Scene field missing or invalid', { scene: parsed.scene })
    }

    if (!Array.isArray(parsed.products)) {
      logger.error('parseAIResponse products is not an array', { type: typeof parsed.products })
      return { type: 'error' }
    }

    logger.ai('parseAIResponse Found product items', { count: parsed.products.length })
    const products: RequirementProduct[] = []
    const validCategories: ProductCategory[] = ['gloves', 'helmet', 'shoes', 'clothing', 'accessories']

    for (const item of parsed.products) {
      if (!item.category || !item.name) {
        logger.warn('parseAIResponse Skipping item - missing category/name', { item })
        continue
      }

      if (!validCategories.includes(item.category)) {
        logger.warn('parseAIResponse Skipping item - invalid category', { category: item.category })
        continue
      }

      const quantity = typeof item.quantity === 'number' ? item.quantity : 1
      products.push({ category: item.category, name: item.name, quantity })
      logger.ai('parseAIResponse Added product', { name: item.name, category: item.category, quantity })
    }

    if (!scene) {
      logger.error('parseAIResponse Final scene is null')
    }
    if (products.length === 0) {
      logger.error('parseAIResponse No valid products after filtering')
    }

    if (!scene || products.length === 0) {
      logger.error('parseAIResponse Parsing failed - scene or products invalid')
      return { type: 'error' }
    }

    logger.ai('parseAIResponse Parsing succeeded', { scene, productCount: products.length })
    return { type: 'success', scene, products }
  } catch (error: any) {
    logger.error('parseAIResponse JSON parsing exception', { error: error.message })
    logger.error('parseAIResponse Response snippet', { snippet: content.substring(0, 200) })
    return { type: 'error' }
  }
}

/**
 * 使用关键词匹配的降级方案
 */
function fallbackAnalyze(rawInput: string): ParsedRequirement {
  logger.ai('fallbackAnalyze START', { input: rawInput })

  let scene: SceneType = 'construction'
  let matchedKeyword: string | null = null

  for (const [keyword, value] of Object.entries(SCENE_KEYWORDS)) {
    if (rawInput.includes(keyword)) {
      logger.ai('fallbackAnalyze Matched keyword', { keyword, value })
      if (value === 'welding') {
        scene = 'welding'
        matchedKeyword = keyword
        break
      }
    }
  }

  logger.ai('fallbackAnalyze Detected scene', { scene, matchedKeyword: matchedKeyword || 'default' })

  const quantityMatch = rawInput.match(/(\d+)\s*(副|个|顶|双|套|名|人)/)
  const quantity = quantityMatch ? parseInt(quantityMatch[1]) : 50
  logger.ai('fallbackAnalyze Extracted quantity', { quantity, matched: quantityMatch?.[0] || 'default 50' })

  const products: RequirementProduct[] = []

  if (scene === 'construction') {
    logger.ai('fallbackAnalyze Processing construction scene')
    if (rawInput.includes('手套') || rawInput.includes('劳保')) {
      products.push({ category: 'gloves', name: '防护手套', quantity })
      logger.ai('fallbackAnalyze Added gloves (matched keyword)')
    }
    if (rawInput.includes('安全帽') || rawInput.includes('头盔')) {
      products.push({ category: 'helmet', name: '安全帽', quantity })
      logger.ai('fallbackAnalyze Added helmet (matched keyword)')
    }
    if (rawInput.includes('鞋') || rawInput.includes('安全鞋')) {
      products.push({ category: 'shoes', name: '安全鞋', quantity })
      logger.ai('fallbackAnalyze Added shoes (matched keyword)')
    }

    if (products.length === 0) {
      logger.ai('fallbackAnalyze No product keywords matched, using default construction set')
      products.push(
        { category: 'gloves', name: '防护手套', quantity },
        { category: 'helmet', name: '安全帽', quantity },
        { category: 'shoes', name: '安全鞋', quantity }
      )
    }
  } else {
    logger.ai('fallbackAnalyze Processing welding scene')
    if (rawInput.includes('手套') || rawInput.includes('劳保')) {
      products.push({ category: 'gloves', name: '焊接手套', quantity })
      logger.ai('fallbackAnalyze Added gloves (matched keyword)')
    }
    if (rawInput.includes('安全帽') || rawInput.includes('头盔')) {
      products.push({ category: 'helmet', name: '安全帽', quantity })
      logger.ai('fallbackAnalyze Added helmet (matched keyword)')
    }
    if (rawInput.includes('面罩') || rawInput.includes('防护')) {
      products.push({ category: 'accessories', name: '焊接面罩', quantity })
      logger.ai('fallbackAnalyze Added accessories (matched keyword)')
    }

    if (products.length === 0) {
      logger.ai('fallbackAnalyze No product keywords matched, using default welding set')
      products.push(
        { category: 'gloves', name: '焊接手套', quantity },
        { category: 'helmet', name: '安全帽', quantity },
        { category: 'accessories', name: '焊接面罩', quantity }
      )
    }
  }

  logger.ai('fallbackAnalyze Generated products', { count: products.length, names: products.map(p => p.name) })
  logger.ai('fallbackAnalyze END')

  return {
    id: generateId(),
    rawInput,
    scene,
    products,
    source: 'fallback',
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
    logger.ai('analyze START', { input: rawInput, length: rawInput.length })

    const messages: Message[] = [
      { role: 'system', content: getSystemPrompt() },
      { role: 'user', content: rawInput }
    ]

    logger.ai('analyze Messages prepared', { count: messages.length })

    try {
      logger.ai('analyze Calling aiService.chatWithTools...')
      const aiResponse = await aiService.chatWithTools(
        messages,
        mroModule.tools.definitions,
        async (toolName: string, params: Record<string, any>) => {
          logger.ai('analyze Tool executor called', { toolName, params })
          const result = await executeTool(toolName, params)
          logger.ai('analyze Tool executor result', { toolName, success: result.success })
          return {
            success: result.success,
            data: result.data,
            error: result.error
          }
        }
      )

      logger.ai('analyze AI response received', { maxLoopExceeded: aiResponse.maxLoopExceeded, toolCallStats: aiResponse.toolCallStats, contentLength: aiResponse.content.length })

      if (aiResponse.maxLoopExceeded) {
        logger.warn('analyze WARNING: Max loop count exceeded, using last response')
      }

      logger.ai('analyze Starting response parsing...')
      const parsed = parseAIResponse(aiResponse.content)

      if (parsed.type === 'non_mro') {
        const duration = Date.now() - startTime
        logger.ai('analyze END (non-MRO detected)', { message: parsed.message, duration })
        throw new NonMROError(parsed.message)
      }

      if (parsed.type === 'success') {
        const duration = Date.now() - startTime
        logger.ai('analyze END (AI success)', { scene: parsed.scene, productCount: parsed.products.length, duration })

        return {
          id: generateId(),
          rawInput,
          scene: parsed.scene,
          products: parsed.products,
          source: 'ai',
          createdAt: new Date().toISOString()
        }
      }

      logger.warn('analyze AI response parsing FAILED, switching to fallback')
      return fallbackAnalyze(rawInput)

    } catch (error: any) {
      // NonMROError 需要向上传播，不走降级方案
      if (error instanceof NonMROError) {
        throw error
      }

      const duration = Date.now() - startTime
      logger.error('analyze END (EXCEPTION)', { error: error.message, stack: error.stack?.substring(0, 500), duration })
      logger.warn('analyze Switching to fallback keyword matching')
      return fallbackAnalyze(rawInput)
    }
  }
}

/**
 * AI 响应 fixture（Q4=A 推荐：手写代表性响应）
 *
 * 用途：作为 vi.mock('../services/aiService') 的返回值，
 *       让测试不依赖真实 DeepSeek API。
 *
 * 设计原则：
 * - 只覆盖主链路测试需要的场景（建筑工地需求 + 焊接场景需求）
 * - 响应格式与 aiService.chatWithTools 返回的 AIResponse 接口对齐
 * - 响应内容与 requirementService.parseAIResponse 期望的 JSON 结构对齐
 */

import type { AIResponse } from '../../services/aiService'

/**
 * 建筑工地需求 - AI 成功响应
 *
 * 输入示例："工地10人需要安全帽"
 * 期望解析：scene=construction, products=[{category:helmet, ...}]
 */
export const CONSTRUCTION_HELMET_AI_RESPONSE: AIResponse = {
  content: JSON.stringify({
    isMRO: true,
    scene: 'construction',
    products: [
      { category: 'helmet', name: 'V型透气ABS安全帽', quantity: 10 }
    ]
  }),
  maxLoopExceeded: false,
  toolCallStats: {}
}

/**
 * 焊接场景需求 - AI 成功响应
 *
 * 输入示例："焊接车间50人需要手套和面罩"
 * 期望解析：scene=welding, products=[{category:gloves,...}, {category:accessories,...}]
 */
export const WELDING_GLOVES_AI_RESPONSE: AIResponse = {
  content: JSON.stringify({
    isMRO: true,
    scene: 'welding',
    products: [
      { category: 'gloves', name: 'YARR耐高温手套', quantity: 50 },
      { category: 'accessories', name: '焊接面罩', quantity: 50 }
    ]
  }),
  maxLoopExceeded: false,
  toolCallStats: {}
}

/**
 * 非 MRO 输入 - AI 拒识响应
 */
export const NON_MRO_AI_RESPONSE: AIResponse = {
  content: JSON.stringify({
    isMRO: false,
    message: '抱歉，本系统仅支持MRO劳保用品采购需求分析'
  }),
  maxLoopExceeded: false,
  toolCallStats: {}
}

/**
 * L3 AI 合规分析 - 通过
 */
export const L3_PASS = {
  status: 'pass' as const,
  suggestions: [],
  confidence: 0.95
}

/**
 * L3 AI 合规分析 - 警示
 */
export const L3_WARNING = {
  status: 'warning' as const,
  suggestions: ['建议核查认证有效期'],
  confidence: 0.9
}

/**
 * L3 AI 合规分析 - 低置信（触发挂起）
 */
export const L3_LOW_CONFIDENCE = {
  status: 'pass' as const,
  suggestions: [],
  confidence: 0.5
}

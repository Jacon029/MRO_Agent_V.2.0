/**
 * AI 服务 mock helper（Q2=B 推荐：vi.mock，零源码改动）
 *
 * 用法：
 *   import { vi } from 'vitest'
 *   vi.mock('../../services/aiService', () => createAiMock())
 *
 * 或在测试文件中：
 *   vi.mock('../services/aiService', () => createAiMock({
 *     chatWithTools: () => CONSTRUCTION_HELMET_AI_RESPONSE
 *   }))
 *
 * 设计：
 * - 不修改源码 aiService.ts
 * - 通过 vi.mock 替换整个模块，返回可控的 fixture
 * - 提供 createAiMock 工厂函数，让每个测试文件独立配置
 */

import type { AIResponse, Message, ToolDefinition, L3Analysis } from '../../services/aiService'

export interface AiMockConfig {
  /** chatWithTools 返回值或返回值工厂 */
  chatWithTools?:
    | AIResponse
    | ((messages: Message[], tools: ToolDefinition[]) => Promise<AIResponse>)
  /** chat 返回值 */
  chat?: string | ((messages: Message[]) => Promise<string>)
  /** analyzeCompliance 返回值 */
  analyzeCompliance?:
    | L3Analysis
    | ((productName: string, sceneLabel: string) => Promise<L3Analysis>)
}

/**
 * 创建 aiService 模块的 mock 实现。
 *
 * 默认返回成功响应；测试可通过 AiMockConfig 覆盖。
 */
export function createAiMock(config: AiMockConfig = {}) {
  return {
    aiService: {
      chat: async (messages: Message[]): Promise<string> => {
        if (typeof config.chat === 'function') return config.chat(messages)
        if (typeof config.chat === 'string') return config.chat
        return ''
      },

      chatWithTools: async (
        messages: Message[],
        _tools: ToolDefinition[]
      ): Promise<AIResponse> => {
        if (typeof config.chatWithTools === 'function') {
          return config.chatWithTools(messages, _tools)
        }
        if (config.chatWithTools) {
          return config.chatWithTools
        }
        // 默认返回空响应（不应被使用，测试应显式配置）
        return { content: '', maxLoopExceeded: false, toolCallStats: {} }
      },

      analyzeCompliance: async (
        _productName: string,
        _sceneLabel: string
      ): Promise<L3Analysis> => {
        if (typeof config.analyzeCompliance === 'function') {
          return config.analyzeCompliance(_productName, _sceneLabel)
        }
        if (config.analyzeCompliance) {
          return config.analyzeCompliance
        }
        // 默认低置信（触发挂起），避免测试意外通过
        return { status: 'pass', suggestions: [], confidence: 0.5 }
      }
    },
    // 导出类型标识，供 vi.mock 返回
    Message: {} as never
  }
}

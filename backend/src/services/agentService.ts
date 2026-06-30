/**
 * Agent 服务 - 核心 ReAct 循环实现
 * 基于 Function Calling 的智能助手，支持多轮工具调用和推理
 */

import { aiService, AIResponse, Message, ToolDefinition } from './aiService'
import { executeTool } from '../tools/toolExecutor'
import { agentTools } from '../tools/agentTools'
import type { AgentChatRequest, AgentChatResponse, ToolCallRecord } from '../types/agent'
import { loadPrompt } from '../prompts/loader'

/**
 * 默认最大循环次数
 */
const DEFAULT_MAX_LOOPS = 5

/**
 * System Prompt — 从外部文件加载（缓存避免重复 I/O）
 */
function getReActSystemPrompt(): string {
  return loadPrompt('agent-system')
}

/**
 * 生成唯一 ID
 */
function generateId(): string {
  return `${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
}

/**
 * 生成会话 ID
 */
function generateSessionId(): string {
  return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
}

/**
 * 创建工具调用记录
 */
function createToolCallRecord(
  toolName: string,
  arguments_: Record<string, any>,
  result: any,
  success: boolean,
  error?: string,
  duration?: number
): ToolCallRecord {
  return {
    id: generateId(),
    toolName,
    arguments: arguments_,
    result: success ? result : undefined,
    success,
    error,
    duration: duration || 0,
    timestamp: new Date().toISOString()
  }
}

/**
 * 解析 AI 返回的内容
 * 尝试提取 JSON 格式的结果
 */
function parseAIResponse(content: string): { reasoning?: string[]; finalResponse?: string } {
  console.log('[agentService] [parseAIResponse] Content length:', content.length)

  try {
    // 尝试匹配 JSON 代码块
    const jsonMatch = content.match(/```json\n?([\s\S]*?)\n?```/) || content.match(/\{[\s\S]*\}/)
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[1] || jsonMatch[0])
      return {
        reasoning: parsed.reasoning,
        finalResponse: parsed.response || parsed.finalResponse || parsed.answer
      }
    }

    // 如果没有 JSON，返回原文作为最终响应
    return { finalResponse: content }
  } catch (error: any) {
    console.warn('[agentService] [parseAIResponse] JSON parse failed:', error.message)
    return { finalResponse: content }
  }
}

/**
 * 格式化工具结果为字符串
 */
function formatToolResult(result: any): string {
  if (typeof result === 'string') {
    return result.length > 2000 ? result.substring(0, 2000) + '...(truncated)' : result
  }
  try {
    const jsonStr = JSON.stringify(result)
    return jsonStr.length > 2000 ? jsonStr.substring(0, 2000) + '...(truncated)' : jsonStr
  } catch {
    return String(result)
  }
}

export const agentService = {
  /**
   * 核心 ReAct 循环
   * @param message 用户输入消息
   * @param context 可选上下文信息（场景、品类）
   * @param options 可选配置（最大循环次数、是否包含推理过程）
   * @returns Agent 聊天响应
   */
  chatWithReAct: async (
    message: string,
    context?: { scene?: string; categories?: string[] },
    options?: { maxLoops?: number; includeReasoning?: boolean }
  ): Promise<AgentChatResponse> => {
    const startTime = Date.now()
    const sessionId = generateSessionId()
    const maxLoops = options?.maxLoops || DEFAULT_MAX_LOOPS
    const includeReasoning = options?.includeReasoning || false

    console.log('[agentService] [chatWithReAct] ===== START =====')
    console.log('[agentService] [chatWithReAct] Session:', sessionId)
    console.log('[agentService] [chatWithReAct] Message:', message)
    console.log('[agentService] [chatWithReAct] Context:', JSON.stringify(context))
    console.log('[agentService] [chatWithReAct] Options - maxLoops:', maxLoops, ', includeReasoning:', includeReasoning)

    // 初始化消息列表
    const messages: Message[] = [
      { role: 'system', content: getReActSystemPrompt() }
    ]

    // 如果有上下文信息，添加到首条用户消息中
    if (context && (context.scene || context.categories)) {
      const contextInfo = []
      if (context.scene) {
        contextInfo.push(`应用场景：${context.scene === 'construction' ? '建筑工地/重体力作业' : '焊接/热加工作业'}`)
      }
      if (context.categories && context.categories.length > 0) {
        contextInfo.push(`关注品类：${context.categories.join(', ')}`)
      }
      messages.push({
        role: 'user',
        content: `${message}\n\n[上下文信息] ${contextInfo.join('，')}`
      })
    } else {
      messages.push({ role: 'user', content: message })
    }

    const toolCallRecords: ToolCallRecord[] = []
    const reasoningHistory: string[] = []
    let finalResponse = ''
    let errorOccurred = false
    let errorMessage = ''

    console.log('[agentService] [chatWithReAct] Initial messages prepared:', messages.length)
    console.log('[agentService] [chatWithReAct] Available tools:', agentTools.map(t => t.function.name).join(', '))

    // 单次调用 chatWithTools，它内部会处理完整的 ReAct 循环（最多 MAX_LOOP_COUNT 次工具调用）
    // 不需要外层循环，因为 chatWithTools 已经实现了完整的推理-行动循环
    let aiResponse: AIResponse | undefined
    try {
      aiResponse = await aiService.chatWithTools(
        messages,
        agentTools as ToolDefinition[],
        async (toolName: string, params: Record<string, any>) => {
          console.log('[agentService] Tool executor called:', toolName)
          const result = await executeTool(toolName, params)
          return {
            success: result.success,
            data: result.data,
            error: result.error
          }
        }
      )

      console.log('[agentService] AI response received - content length:', aiResponse.content.length)
      console.log('[agentService] AI maxLoopExceeded:', aiResponse.maxLoopExceeded)
      console.log('[agentService] Tool call stats:', JSON.stringify(aiResponse.toolCallStats))
    } catch (error: any) {
      console.error('[agentService] AI call failed:', error.message)
      errorOccurred = true
      errorMessage = `AI 调用失败: ${error.message}`
    }

    // 处理工具调用统计和记录
    if (!errorOccurred && aiResponse?.toolCallStats) {
      for (const [toolName, stats] of Object.entries(aiResponse.toolCallStats) as [string, { success: number; failed: number }][]) {
        if (stats.success > 0 || stats.failed > 0) {
          console.log('[agentService] Tool', toolName, '- success:', stats.success, ', failed:', stats.failed)
        }
      }
    }

    // 检查 AI 是否达到最大循环限制
    if (!errorOccurred) {
      if (aiResponse?.maxLoopExceeded) {
        console.warn('[agentService] Max loop limit reached by AI')
        finalResponse = aiResponse.content || '已达到最大分析次数，请稍后重试。'
      } else if (aiResponse?.content) {
        finalResponse = aiResponse.content
      }
    }

    const totalDuration = Date.now() - startTime
    console.log(`\n[agentService] [chatWithReAct] ===== END =====`)
    console.log(`[agentService] [chatWithReAct] Total duration: ${totalDuration}ms`)
    console.log(`[agentService] [chatWithReAct] Tool calls: ${toolCallRecords.length}`)
    console.log(`[agentService] [chatWithReAct] Final response length: ${finalResponse.length}`)

    // 构建响应
    if (errorOccurred) {
      return {
        success: false,
        error: {
          code: 'AGENT_ERROR',
          message: errorMessage
        },
        timestamp: new Date().toISOString()
      }
    }

    return {
      success: true,
      data: {
        response: finalResponse,
        toolCalls: toolCallRecords,
        reasoning: includeReasoning ? reasoningHistory : undefined,
        sessionId
      },
      timestamp: new Date().toISOString()
    }
  }
}

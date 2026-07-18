/**
 * AI 服务 - 支持 Function Calling
 * 使用 DeepSeek API（OpenAI 兼容）
 */

import { logger } from '../utils/logger'
import { DEEPSEEK_API_KEY, DEEPSEEK_API_URL } from '../config'
import { loadPrompt } from '../prompts/loader'
import { AGENT_MAX_LOOPS } from '../constants'

// AGENT_MAX_LOOPS 已提取到 constants/index.ts（单一真源，统一为 AGENT_MAX_LOOPS）
// 原在此处定义（=5），与 agentService.ts 的 DEFAULT_MAX_LOOPS 重复

/**
 * 单个工具最大连续失败次数
 */
const MAX_TOOL_FAILURE_COUNT = 2

/**
 * 消息角色
 */
export type MessageRole = 'system' | 'user' | 'assistant' | 'tool'

/**
 * 聊天消息
 */
export interface Message {
  role: MessageRole
  content: string
  /** 工具调用 ID（用于 tool 角色的消息） */
  tool_call_id?: string
  /** 工具调用（用于 assistant 角色的消息） */
  tool_calls?: ToolCall[]
}

/**
 * 工具调用
 */
export interface ToolCall {
  id: string
  type: 'function'
  function: {
    name: string
    arguments: string
  }
}

/**
 * 工具定义（OpenAI 格式）
 */
export interface ToolDefinition {
  type: 'function'
  function: {
    name: string
    description: string
    parameters: {
      type: 'object'
      properties: Record<string, any>
      required?: string[]
    }
  }
}

/**
 * Chat Completion 响应
 */
interface ChatCompletionResponse {
  choices: {
    message: {
      content: string | null
      role?: string
      tool_calls?: ToolCall[]
    }
    finish_reason?: string
  }[]
  usage?: {
    prompt_tokens: number
    completion_tokens: number
    total_tokens: number
  }
}

/**
 * AI 服务响应（包含是否达到循环限制的标记）
 */
export interface AIResponse {
  content: string
  maxLoopExceeded: boolean
  toolCallStats: Record<string, { success: number; failed: number }>
}

/**
 * L3 AI 合规补充校验的分析结果（非确定性层）。
 * - status 仅可能为 'pass' | 'warning'：AI 永不判定 fail，fail 由确定性规则裁决。
 * - confidence 为 AI 对自身结论的置信度（0~1）；缺失时默认 0.5（触发挂起）。
 * - suggestions 为面向用户的合规建议文本。
 */
export interface L3Analysis {
  status: 'pass' | 'warning'
  suggestions: string[]
  confidence: number
}

/**
 * 调用 DeepSeek API
 */
async function callDeepSeekAPI(
  messages: Message[],
  tools?: readonly ToolDefinition[]
): Promise<ChatCompletionResponse> {
  const startTime = Date.now()
  const requestBody: any = {
    model: 'deepseek-chat',
    messages,
    temperature: 0.7
  }

  if (tools && tools.length > 0) {
    requestBody.tools = tools
    requestBody.tool_choice = 'auto'
  }

  logger.ai('API Request started', {
    model: requestBody.model,
    tools: tools?.length || 0,
    messageCount: messages.length,
    lastRole: messages[messages.length - 1]?.role,
    lastContentLength: messages[messages.length - 1]?.content?.length || 0
  })

  const response = await fetch(DEEPSEEK_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${DEEPSEEK_API_KEY}`
    },
    body: JSON.stringify(requestBody)
  })

  const duration = Date.now() - startTime

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}))
    const errorMsg = errorData.error?.message || `API request failed: ${response.status}`
    logger.error('DeepSeek API 请求失败', {
      model: requestBody.model,
      status: response.status,
      error: errorMsg,
      duration,
      messageCount: messages.length
    })
    throw new Error(errorMsg)
  }

  const data = await response.json()
  const toolCalls = data.choices?.[0]?.message?.tool_calls || []
  const contentLength = data.choices?.[0]?.message?.content?.length || 0

  logger.ai('DeepSeek API 调用', {
    model: requestBody.model,
    messageCount: messages.length,
    lastRole: messages[messages.length - 1]?.role,
    toolCallsRequested: toolCalls.map((tc: ToolCall) => tc.function.name),
    contentLength,
    tokens: data.usage,
    duration
  })

  return data
}

/**
 * 执行工具
 */
async function executeToolCall(
  toolCall: ToolCall,
  toolExecutor: (name: string, params: Record<string, any>) => Promise<{ success: boolean; data?: any; error?: string }>
): Promise<{ success: boolean; result?: any; error?: string }> {
  const startTime = Date.now()
  const toolName = toolCall.function.name

  try {
    const args = JSON.parse(toolCall.function.arguments)

    const result = await toolExecutor(toolName, args)
    const duration = Date.now() - startTime

    logger.tool(`${toolName} 执行`, {
      toolName,
      params: args,
      success: result.success,
      error: result.error,
      result: result.data ? JSON.stringify(result.data).substring(0, 500) : undefined,
      duration
    })

    return {
      success: result.success,
      result: result.data,
      error: result.error
    }
  } catch (error: any) {
    const duration = Date.now() - startTime
    logger.error(`工具 ${toolName} 执行异常`, {
      toolName,
      params: toolCall.function.arguments?.substring(0, 200),
      error: error.message,
      stack: error.stack,
      duration
    })
    return {
      success: false,
      error: error.message || '工具执行失败'
    }
  }
}

export const aiService = {
  /**
   * 简单聊天（无 Function Calling）
   */
  chat: async (messages: Message[]): Promise<string> => {
    const data = await callDeepSeekAPI(messages)
    return data.choices[0]?.message?.content || ''
  },

  /**
   * L3 AI 合规补充校验（非确定性层）。
   * 只返回 pass/warning + 置信度 + 建议；AI 永不判定 fail。
   *
   * 钳制规则（方向2 约束）：
   * - 若模型返回 fail，钳制为 warning（AI 无权否决确定性规则结论）。
   * - confidence 缺失时默认 0.5，确保低置信走人工复核挂起，避免伪造通过。
   *
   * @param productName 产品名称
   * @param sceneLabel  场景中文标签
   */
  analyzeCompliance: async (
    productName: string,
    sceneLabel: string
  ): Promise<L3Analysis> => {
    const userPrompt = loadPrompt('compliance-check', {
      productName,
      sceneLabel
    })

    try {
      const response = await aiService.chat([
        { role: 'system', content: userPrompt }
      ])

      const jsonMatch = response.match(/\{[\s\S]*\}/)
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]) as {
          status?: string
          suggestions?: unknown
          confidence?: unknown
        }

        // 钳制 status：仅允许 pass/warning，fail 钳制为 warning
        let status: 'pass' | 'warning' = 'pass'
        if (parsed.status === 'warning') {
          status = 'warning'
        } else if (parsed.status === 'fail') {
          // AI 无权判 fail → 钳制为 warning
          status = 'warning'
        } else {
          status = 'pass'
        }

        // 钳制 confidence：缺失或非法 → 0.5（触发挂起）
        const confidenceRaw = typeof parsed.confidence === 'number' ? parsed.confidence : 0.5
        const confidence = Math.min(1, Math.max(0, confidenceRaw))

        const suggestions = Array.isArray(parsed.suggestions)
          ? (parsed.suggestions as unknown[]).filter((s) => typeof s === 'string').map(String)
          : []

        return { status, suggestions, confidence }
      }
    } catch (error: any) {
      logger.error('L3 AI 合规分析失败，降级为低置信 pass', {
        productName,
        sceneLabel,
        error: error?.message
      })
    }

    // 降级：无法判定时返回低置信 pass（触发挂起），避免伪造通过
    return { status: 'pass', suggestions: [], confidence: 0.5 }
  },

  /**
   * 支持 Function Calling 的聊天
   * @param messages 消息列表（包含 system、user 消息）
   * @param tools 工具定义列表
   * @param toolExecutor 工具执行器函数
   * @returns AI 响应内容及状态标记
   */
  chatWithTools: async (
    messages: Message[],
    tools: readonly ToolDefinition[],
    toolExecutor: (name: string, params: Record<string, any>) => Promise<{ success: boolean; data?: any; error?: string }>
  ): Promise<AIResponse> => {
    const totalStartTime = Date.now()

    logger.ai('chatWithTools START', {
      messageCount: messages.length,
      tools: tools.map(t => t.function.name)
    })
    logger.ai('chatWithTools loop config', {
      maxLoops: AGENT_MAX_LOOPS,
      maxToolFailure: MAX_TOOL_FAILURE_COUNT
    })

    const conversationMessages = [...messages]

    const toolFailureCount: Record<string, number> = {}
    const disabledTools: Set<string> = new Set()
    const toolCallStats: Record<string, { success: number; failed: number }> = {}
    let maxLoopExceeded = false

    for (const tool of tools) {
      toolCallStats[tool.function.name] = { success: 0, failed: 0 }
    }

    for (let loopCount = 0; loopCount < AGENT_MAX_LOOPS; loopCount++) {
      logger.ai(`Loop ${loopCount + 1} START`, {
        loop: loopCount + 1,
        maxLoops: AGENT_MAX_LOOPS,
        messageCount: conversationMessages.length,
        disabledTools: Array.from(disabledTools)
      })
      logger.ai(`Loop ${loopCount + 1} stats`, {
        loop: loopCount + 1,
        toolCallStats
      })

      try {
        // 调用 API
        const data = await callDeepSeekAPI(conversationMessages, tools)

        const choice = data.choices[0]
        const assistantMessage = choice.message

        // 检查是否需要调用工具
        if (assistantMessage.tool_calls && assistantMessage.tool_calls.length > 0) {
          logger.ai(`Loop ${loopCount + 1} AI requested tool calls`, {
            loop: loopCount + 1,
            toolCalls: assistantMessage.tool_calls.map(tc => tc.function.name)
          })

          // 添加助手消息到对话
          // 注意：当 assistant 消息包含 tool_calls 时，DeepSeek 可能需要明确的 content
          conversationMessages.push({
            role: 'assistant',
            content: assistantMessage.content || 'Using tools to analyze the requirement', // 提供明确的 content
            tool_calls: assistantMessage.tool_calls
          })

          // 执行每个工具调用
          for (const toolCall of assistantMessage.tool_calls) {
            const toolName = toolCall.function.name

            // 检查工具是否被禁用
            if (disabledTools.has(toolName)) {
              logger.ai(`Tool ${toolName} is disabled, skipping`, { toolName })
              // 添加一个空的工具结果消息
              conversationMessages.push({
                role: 'tool',
                content: `工具 ${toolName} 已禁用（连续失败触发降级）`,
                tool_call_id: toolCall.id
              })
              continue
            }

            // 执行工具
            const toolResult = await executeToolCall(toolCall, toolExecutor)

            if (toolResult.success) {
              toolCallStats[toolName].success++
              toolFailureCount[toolName] = 0
              logger.ai(`Loop ${loopCount + 1} Tool ${toolName} succeeded`, {
                loop: loopCount + 1,
                toolName,
                resultLength: JSON.stringify(toolResult.result).length
              })
              conversationMessages.push({
                role: 'tool',
                content: JSON.stringify(toolResult.result),
                tool_call_id: toolCall.id
              })
            } else {
              toolCallStats[toolName].failed++
              toolFailureCount[toolName] = (toolFailureCount[toolName] || 0) + 1
              logger.error(`Loop ${loopCount + 1} Tool ${toolName} failed`, {
                loop: loopCount + 1,
                toolName,
                failureCount: toolFailureCount[toolName],
                error: toolResult.error
              })

              if (toolFailureCount[toolName] >= MAX_TOOL_FAILURE_COUNT) {
                logger.warn('工具连续失败触发降级', { toolName, failureCount: toolFailureCount[toolName], loopCount })
                disabledTools.add(toolName)
                conversationMessages.push({
                  role: 'tool',
                  content: `工具 ${toolName} 执行失败（连续${toolFailureCount[toolName]}次），已禁用`,
                  tool_call_id: toolCall.id
                })
              } else {
                conversationMessages.push({
                  role: 'tool',
                  content: `工具 ${toolName} 执行失败: ${toolResult.error}`,
                  tool_call_id: toolCall.id
                })
              }
            }
          }
          logger.ai(`Loop ${loopCount + 1} Tool executions completed`, {
            loop: loopCount + 1,
            toolCallStats
          })
        } else {
          logger.ai(`Loop ${loopCount + 1} AI finished with final response`, {
            loop: loopCount + 1,
            responseLength: assistantMessage.content?.length || 0
          })

          if (assistantMessage.content) {
            conversationMessages.push({
              role: 'assistant',
              content: assistantMessage.content
            })
          }

          const totalDuration = Date.now() - totalStartTime
          logger.ai('ReAct 循环正常结束', {
            loops: loopCount + 1,
            totalDuration,
            toolCallStats,
            responseLength: assistantMessage.content?.length || 0
          })
          return {
            content: assistantMessage.content || '',
            maxLoopExceeded: false,
            toolCallStats
          }
        }
        logger.ai(`Loop ${loopCount + 1} END`, { loop: loopCount + 1 })
      } catch (error: any) {
        logger.error(`Loop ${loopCount + 1} Exception caught`, {
          loop: loopCount + 1,
          error: error.message,
          stack: error.stack
        })

        if (loopCount === AGENT_MAX_LOOPS - 1) {
          logger.error('chatWithTools last loop failed, throwing error', {
            loop: loopCount + 1,
            error: error.message
          })
          throw error
        }
        logger.warn(`Loop ${loopCount + 1} continuing to next loop after error`, {
          loop: loopCount + 1,
          error: error.message
        })
      }
    }

    maxLoopExceeded = true
    const totalDuration = Date.now() - totalStartTime
    logger.warn('ReAct 循环达到最大次数限制', {
      maxLoops: AGENT_MAX_LOOPS,
      totalDuration,
      toolCallStats,
      disabledTools: Array.from(disabledTools)
    })

    return {
      content: conversationMessages[conversationMessages.length - 1]?.content || '',
      maxLoopExceeded,
      toolCallStats
    }
  }
}

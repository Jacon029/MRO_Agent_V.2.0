import { logger } from '../utils/logger'
import { classifyInput, getRejectionResponse } from '../utils/validators'
import { agentService } from '../services/serviceFactory'
import { createErrorResponse, createSuccessResponse } from '../middlewares/errorHandler'

// ==================== Agent 类型定义 ====================

/**
 * Agent 聊天请求
 */
export interface AgentChatRequest {
  message: string
  sessionId?: string
  options?: {
    maxLoops?: number
  }
}

/**
 * 工具调用记录
 */
export interface ToolCallRecord {
  id: string
  toolName: string
  arguments: Record<string, any>
  success: boolean
  duration?: number
  timestamp: string
}

/**
 * Agent 聊天响应
 */
export interface AgentChatResponse {
  response: string
  toolCalls: ToolCallRecord[]
  sessionId: string
}

// ==================== 工具函数 ====================

const generateSessionId = (): string => {
  return `agent_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`
}

// ==================== 路由 ====================

export const agentRoutes = (router: any) => {
  /**
   * POST /api/agent/chat
   * Agent 聊天接口
   */
  router.post('/agent/chat', async (req: any, res: any) => {
    const startTime = Date.now()
    const clientIp = req.ip || req.connection?.remoteAddress || 'unknown'
    try {
      const { message, sessionId, options }: AgentChatRequest = req.body

      // 参数校验
      if (!message || !message.trim()) {
        logger.access('Agent Chat 请求 - 消息为空', { ip: clientIp, duration: Date.now() - startTime })
        return res.status(400).json(createErrorResponse('INVALID_REQUEST', 'message 不能为空'))
      }

      // 输入风控 — 分类 + 黑名单
      const validation = classifyInput(message)
      if (!validation.allowed) {
        logger.access('Agent Chat 请求 - 输入被拦截', {
          ip: clientIp,
          category: validation.category,
          reason: validation.reason,
          input: message.substring(0, 100),
          duration: Date.now() - startTime
        })
        return res.status(400).json(createErrorResponse(
          validation.category === 'classified' ? 'CLASSIFIED' : 'INVALID_REQUEST',
          getRejectionResponse(validation)
        ))
      }

      // maxLoops 校验：默认 10，最大 20
      const maxLoops = options?.maxLoops ?? 10
      const validatedMaxLoops = Math.min(Math.max(1, maxLoops), 20)

      // 调用 agentService 处理请求
      const result = await agentService.chatWithReAct(
        message,
        undefined, // context
        {
          maxLoops: validatedMaxLoops
        }
      )

      const duration = Date.now() - startTime
      logger.access('Agent Chat 完成', {
        ip: clientIp,
        sessionId: result.data?.sessionId || sessionId,
        message: message.substring(0, 200),
        toolCallsCount: result.data?.toolCalls?.length || 0,
        success: result.success,
        duration
      })

      const response = result.success
        ? createSuccessResponse<AgentChatResponse>({
            response: result.data?.response || '',
            toolCalls: result.data?.toolCalls || [],
            sessionId: result.data?.sessionId || sessionId || generateSessionId()
          })
        : createErrorResponse(
            result.error?.code || 'AGENT_ERROR',
            result.error?.message || '处理失败'
          )

      res.status(result.success ? 200 : 500).json(response)
    } catch (error: any) {
      const duration = Date.now() - startTime
      logger.error('Agent Chat 处理异常', { error: error.message, stack: error.stack, ip: clientIp, duration })
      res.status(500).json(createErrorResponse('INTERNAL_ERROR', error.message || '处理失败'))
    }
  })

  return router
}

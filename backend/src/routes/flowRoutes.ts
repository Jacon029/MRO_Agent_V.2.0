/**
 * 流程状态机路由（T04，方向1：flowState 查询 / 推进）。
 *
 * 复用既有 reducer / FlowEvent / FlowState（src/flow/stateMachine.ts），不重写状态机。
 * 状态持久化于 chat_sessions.context（{ flowState, extra }），与 Agent 侧 chatWithReAct 同源。
 *
 * 端点（挂载于 /api）：
 *  - GET  /api/flow/:sessionId/state    → 返回当前 flowState + flowCtx（guard 上下文）
 *  - POST /api/flow/:sessionId/advance  → body { event, flowCtx }，经 reducer 计算下一态并守卫校验，写回 context
 *
 * 契约不变：arbitrate 与状态机判定逻辑均不在此处，仅做「读取 → 计算 → 持久化」编排。
 */

import type { FlowState, FlowEvent, FlowContext } from '../flow/stateMachine'
import { reducer } from '../flow/stateMachine'
import { ChatSessionRepository } from '../repositories/chatSessionRepository'
import { getDb } from '../db/database'
import { logger } from '../utils/logger'
import { createErrorResponse, createSuccessResponse } from '../middlewares/errorHandler'

// 步骤 5 重构：模块级 ChatSessionRepository 实例（替代原 database.ts 的 chat_sessions CRUD）
const chatSessionRepo = new ChatSessionRepository(getDb())

// ==================== 类型定义 ====================

export interface GetFlowStateResponse {
  /** 当前流程状态 */
  flowState: FlowState
  /** 守卫上下文（requirementAnalysisComplete / hasBlockingFail / hasSuspended / returnState） */
  flowCtx: FlowContext
}

export interface AdvanceFlowRequest {
  /** 状态机事件（NEXT / BACK / REVISE_REQUIREMENT / SUSPEND / RESOLVE / ENTER_REVIEW_QUEUE） */
  event: FlowEvent
  /** 守卫上下文；缺省时沿用会话已存 extra */
  flowCtx?: FlowContext
}

export interface AdvanceFlowResponse {
  flowState: FlowState
  flowCtx: FlowContext
}

// ==================== 常量 ====================

const VALID_EVENTS: FlowEvent[] = [
  'NEXT',
  'BACK',
  'REVISE_REQUIREMENT',
  'SUSPEND',
  'RESOLVE',
  'ENTER_REVIEW_QUEUE'
]

// ==================== 路由 ====================

export const flowRoutes = (router: any) => {
  /**
   * GET /api/flow/:sessionId/state
   * 返回当前 flowState 与 guard 上下文（从 chat_sessions.context 解析）。
   */
  router.get('/flow/:sessionId/state', (req: any, res: any) => {
    const startTime = Date.now()
    try {
      const { sessionId } = req.params
      const session = chatSessionRepo.get(sessionId)

      if (!session) {
        return res.status(404).json(createErrorResponse('NOT_FOUND', `会话不存在: ${sessionId}`))
      }

      let parsed: { flowState?: FlowState; extra?: FlowContext } = {}
      try {
        parsed = JSON.parse(session.context)
      } catch {
        parsed = {}
      }

      const flowState: FlowState = parsed.flowState || 'IDLE'
      const flowCtx: FlowContext = parsed.extra || {}

      logger.access('查询流程状态', { sessionId, flowState, duration: Date.now() - startTime })
      res.json(createSuccessResponse<GetFlowStateResponse>({ flowState, flowCtx }))
    } catch (error: any) {
      logger.error('查询流程状态失败', { error: error.message, stack: error.stack })
      res.status(500).json(createErrorResponse('INTERNAL_ERROR', error.message || '查询流程状态失败'))
    }
  })

  /**
   * POST /api/flow/:sessionId/advance
   * body: { event, flowCtx }
   * 用既有 reducer 计算下一态（含守卫校验），写回 chat_sessions.context，返回新 state。
   */
  router.post('/flow/:sessionId/advance', (req: any, res: any) => {
    const startTime = Date.now()
    try {
      const { sessionId } = req.params
      const { event, flowCtx }: AdvanceFlowRequest = req.body

      if (!event || !VALID_EVENTS.includes(event)) {
        return res.status(400).json(createErrorResponse(
          'INVALID_INPUT',
          `event 必须为 ${VALID_EVENTS.join(' | ')}`
        ))
      }

      const existing = chatSessionRepo.get(sessionId)
      let currentFlowState: FlowState = 'IDLE'
      let currentExtra: FlowContext = {}
      if (existing) {
        try {
          const parsed = JSON.parse(existing.context)
          currentFlowState = parsed.flowState || 'IDLE'
          currentExtra = parsed.extra || {}
        } catch {
          currentFlowState = 'IDLE'
          currentExtra = {}
        }
      }

      // flowCtx 优先取请求体；缺省沿用会话已存 extra
      const ctx: FlowContext = flowCtx || currentExtra
      const nextState = reducer(currentFlowState, event, ctx)

      const newContext = JSON.stringify({ flowState: nextState, extra: ctx })
      if (existing) {
        chatSessionRepo.updateContext(sessionId, newContext)
      } else {
        chatSessionRepo.upsert(sessionId, 'flow', newContext)
      }

      logger.access('推进流程状态', {
        sessionId,
        event,
        from: currentFlowState,
        to: nextState,
        duration: Date.now() - startTime
      })
      res.json(createSuccessResponse<AdvanceFlowResponse>({ flowState: nextState, flowCtx: ctx }))
    } catch (error: any) {
      logger.error('推进流程状态失败', { error: error.message, stack: error.stack })
      res.status(500).json(createErrorResponse('INTERNAL_ERROR', error.message || '推进流程状态失败'))
    }
  })

  return router
}

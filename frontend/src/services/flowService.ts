import api from './api'
import type { FlowState, FlowEvent, FlowContext } from '@/flow/stateMachine'
import type { ApiResponse } from './types'

/** 流程态查询/推进的负载（T04 约定契约，联调时对齐） */
export interface FlowStatePayload {
  state: FlowState
  context: FlowContext
}

/**
 * 流程状态机 API 调用层（T04 落地）。
 * 若后端 T04 尚未就绪，调用会失败，调用方（useFlow）会回退到本地 reducer 以维持前端可用。
 */
export const flowService = {
  /** GET /api/flow/:sessionId/state → 当前流程态 + 上下文 */
  getState: async (sessionId: string): Promise<ApiResponse<FlowStatePayload>> => {
    const response = await api.get(`/flow/${encodeURIComponent(sessionId)}/state`)
    return response.data
  },

  /** POST /api/flow/:sessionId/advance { event, flowCtx } → 推进后的流程态 + 上下文 */
  advance: async (
    sessionId: string,
    event: FlowEvent,
    flowCtx?: FlowContext
  ): Promise<ApiResponse<FlowStatePayload>> => {
    const response = await api.post(`/flow/${encodeURIComponent(sessionId)}/advance`, {
      event,
      flowCtx,
    })
    return response.data
  },
}

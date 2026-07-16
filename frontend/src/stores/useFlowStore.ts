import { create } from 'zustand'
import type { FlowState, FlowContext } from '@/flow/stateMachine'

/** 生成本次会话的 sessionId（用于 flowState 端点与审核上下文） */
function generateSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `session-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

interface FlowStoreState {
  sessionId: string
  flowState: FlowState
  flowContext: FlowContext

  setSessionId: (id: string) => void
  setFlow: (state: FlowState, context: FlowContext) => void
  patchContext: (patch: Partial<FlowContext>) => void
  resetFlow: () => void
}

/**
 * 流程状态机前端 store：单一事实来源。
 * - flowState 初始为 REQUIREMENT_INPUT，由 useFlow 通过后端 GET/POST 同步，离线时由 reducer 乐观更新。
 * - flowContext 承载守卫所需的 requirementAnalysisComplete / hasBlockingFail / hasSuspended。
 */
export const useFlowStore = create<FlowStoreState>((set) => ({
  sessionId: generateSessionId(),
  flowState: 'REQUIREMENT_INPUT',
  flowContext: {},

  setSessionId: (id) => set({ sessionId: id }),
  setFlow: (state, context) => set({ flowState: state, flowContext: context }),
  patchContext: (patch) => set((s) => ({ flowContext: { ...s.flowContext, ...patch } })),
  // 重置时重新生成会话，避免沿用旧的流程态
  resetFlow: () => set({ flowState: 'REQUIREMENT_INPUT', flowContext: {} }),
}))

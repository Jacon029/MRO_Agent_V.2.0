/**
 * 流程状态机 — 前后端同构纯函数实现（方向1：流程状态机显式化）
 *
 * 不引入 XState 等重依赖，使用「转换表 + reducer」模式。
 * 后端持久化于 chat_sessions.context.flowState，前端 Steps 由 reducer 驱动。
 *
 * 注意：本文件为纯函数、无外部依赖，与 backend/src/flow/stateMachine.ts
 * 为同一份逻辑的同构拷贝，任何修改须保持两端一致。
 */

// ============================================
// 状态与事件定义
// ============================================

export type FlowState =
  | 'IDLE'
  | 'REQUIREMENT_INPUT'
  | 'REQUIREMENT_ANALYSIS'
  | 'COMPLIANCE_CHECK'
  | 'SUPPLIER_SCREENING'
  | 'PRODUCT_RECOMMEND'
  | 'PROPOSAL_OVERVIEW'
  | 'SUSPENDED'
  | 'REVIEW_QUEUE'

export type FlowEvent =
  | 'NEXT'
  | 'BACK'
  | 'REVISE_REQUIREMENT'
  | 'SUSPEND'
  | 'RESOLVE'
  | 'ENTER_REVIEW_QUEUE'

export interface FlowContext {
  requirementAnalysisComplete?: boolean
  hasBlockingFail?: boolean
  hasSuspended?: boolean
  returnState?: FlowState
}

// ============================================
// 转换表（TRANSITIONS）
// ============================================

export const TRANSITIONS: Record<FlowState, Partial<Record<FlowEvent, FlowState>>> = {
  IDLE: {
    NEXT: 'REQUIREMENT_INPUT'
  },
  REQUIREMENT_INPUT: {
    NEXT: 'REQUIREMENT_ANALYSIS'
  },
  REQUIREMENT_ANALYSIS: {
    NEXT: 'COMPLIANCE_CHECK',
    BACK: 'REQUIREMENT_INPUT',
    REVISE_REQUIREMENT: 'REQUIREMENT_INPUT'
  },
  COMPLIANCE_CHECK: {
    NEXT: 'SUPPLIER_SCREENING',
    BACK: 'REQUIREMENT_ANALYSIS',
    REVISE_REQUIREMENT: 'REQUIREMENT_INPUT',
    SUSPEND: 'SUSPENDED',
    ENTER_REVIEW_QUEUE: 'REVIEW_QUEUE'
  },
  SUPPLIER_SCREENING: {
    NEXT: 'PRODUCT_RECOMMEND',
    BACK: 'COMPLIANCE_CHECK',
    REVISE_REQUIREMENT: 'REQUIREMENT_INPUT'
  },
  PRODUCT_RECOMMEND: {
    NEXT: 'PROPOSAL_OVERVIEW',
    BACK: 'SUPPLIER_SCREENING',
    REVISE_REQUIREMENT: 'REQUIREMENT_INPUT'
  },
  PROPOSAL_OVERVIEW: {
    BACK: 'PRODUCT_RECOMMEND',
    REVISE_REQUIREMENT: 'REQUIREMENT_INPUT'
  },
  SUSPENDED: {
    RESOLVE: 'COMPLIANCE_CHECK',
    BACK: 'COMPLIANCE_CHECK',
    REVISE_REQUIREMENT: 'REQUIREMENT_INPUT'
  },
  REVIEW_QUEUE: {
    RESOLVE: 'COMPLIANCE_CHECK',
    BACK: 'COMPLIANCE_CHECK'
  }
}

// ============================================
// 守卫（Guards）
// ============================================

export function canEnterCompliance(check: { requirementAnalysisComplete?: boolean }): boolean {
  return check.requirementAnalysisComplete === true
}

export function canEnterProposal(check: { hasBlockingFail?: boolean; hasSuspended?: boolean }): boolean {
  return check.hasBlockingFail !== true
}

// ============================================
// Reducer（纯函数）
// ============================================

export function reducer(
  state: FlowState,
  event: FlowEvent,
  context: FlowContext = {}
): FlowState {
  const candidate = TRANSITIONS[state]?.[event]
  if (!candidate) {
    return state
  }

  if (event === 'NEXT' && state === 'REQUIREMENT_ANALYSIS') {
    if (!canEnterCompliance({ requirementAnalysisComplete: context.requirementAnalysisComplete })) {
      return state
    }
  }

  if (event === 'NEXT' && candidate === 'PROPOSAL_OVERVIEW') {
    if (!canEnterProposal({ hasBlockingFail: context.hasBlockingFail, hasSuspended: context.hasSuspended })) {
      return state
    }
  }

  if (event === 'RESOLVE' && state === 'REVIEW_QUEUE') {
    return context.returnState ?? 'COMPLIANCE_CHECK'
  }

  return candidate
}

export default reducer

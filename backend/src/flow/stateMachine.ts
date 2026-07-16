/**
 * 流程状态机 — 前后端同构纯函数实现（方向1：流程状态机显式化）
 *
 * 不引入 XState 等重依赖，使用「转换表 + reducer」模式。
 * 后端持久化于 chat_sessions.context.flowState，前端 Steps 由 reducer 驱动。
 *
 * 注意：本文件为纯函数、无外部依赖，前端 frontend/src/flow/stateMachine.ts
 * 为同一份逻辑的同构拷贝，任何修改须保持两端一致。
 */

// ============================================
// 状态与事件定义
// ============================================

/**
 * 流程状态集合。
 * - 主链：IDLE → REQUIREMENT_INPUT → REQUIREMENT_ANALYSIS → COMPLIANCE_CHECK
 *          → SUPPLIER_SCREENING → PRODUCT_RECOMMEND → PROPOSAL_OVERVIEW
 * - 子态：SUSPENDED（合规期挂起）、REVIEW_QUEUE（挂起待办队列）
 */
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

/**
 * 状态机事件（共享知识 §5 命名）。
 */
export type FlowEvent =
  | 'NEXT'                 // 前进一步
  | 'BACK'                 // 后退一步
  | 'REVISE_REQUIREMENT'   // 需求变更 → 回到需求输入
  | 'SUSPEND'              // 进入挂起态
  | 'RESOLVE'              // 解决挂起/复核完成
  | 'ENTER_REVIEW_QUEUE'   // 进入审核队列

/**
 * reducer 上下文：用于 guard 校验的全局判断条件。
 */
export interface FlowContext {
  /** 需求分析是否已完成（进入合规校验的前提，决策：guard canEnterCompliance） */
  requirementAnalysisComplete?: boolean
  /** 是否存在未决 fail（阻塞进入方案概览，决策 2.3） */
  hasBlockingFail?: boolean
  /** 是否存在 suspended（允许进入方案概览，但方案需标注待确认） */
  hasSuspended?: boolean
  /** REVIEW_QUEUE 处理完成后回退到的状态（默认回到 COMPLIANCE_CHECK） */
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

/**
 * 是否允许进入 COMPLIANCE_CHECK。
 * 前置条件：需求分析已完成。
 */
export function canEnterCompliance(check: { requirementAnalysisComplete?: boolean }): boolean {
  return check.requirementAnalysisComplete === true
}

/**
 * 是否允许进入 PROPOSAL_OVERVIEW（方案概览）。
 * 前置条件：无未决 fail 阻塞。
 * 注意：suspended 允许进入（决策 2.3），但由调用方在方案上标注「待人工确认」，
 * 故 hasSuspended 不在此拦截。
 */
export function canEnterProposal(check: { hasBlockingFail?: boolean; hasSuspended?: boolean }): boolean {
  return check.hasBlockingFail !== true
}

// ============================================
// Reducer（纯函数）
// ============================================

/**
 * 状态转换纯函数。
 * - 查 TRANSITIONS 表，无对应转换则保持原态（不抛异常）。
 * - 转换前经过 guard 校验，guard 拒绝则保持原态。
 * - 幂等：相同入参永远返回相同结果。
 *
 * @param state   当前状态
 * @param event   触发的事件
 * @param context 用于 guard 的上下文（默认空对象）
 * @returns       新状态（或原态，若转换被拒）
 */
export function reducer(
  state: FlowState,
  event: FlowEvent,
  context: FlowContext = {}
): FlowState {
  const candidate = TRANSITIONS[state]?.[event]
  if (!candidate) {
    return state
  }

  // guard：需求分析完成方可进入合规校验
  if (event === 'NEXT' && state === 'REQUIREMENT_ANALYSIS') {
    if (!canEnterCompliance({ requirementAnalysisComplete: context.requirementAnalysisComplete })) {
      return state
    }
  }

  // guard：无未决 fail 方可进入方案概览（suspended 放行）
  if (event === 'NEXT' && candidate === 'PROPOSAL_OVERVIEW') {
    if (!canEnterProposal({ hasBlockingFail: context.hasBlockingFail, hasSuspended: context.hasSuspended })) {
      return state
    }
  }

  // 审核完成后回到指定状态（默认合规校验）
  if (event === 'RESOLVE' && state === 'REVIEW_QUEUE') {
    return context.returnState ?? 'COMPLIANCE_CHECK'
  }

  return candidate
}

export default reducer

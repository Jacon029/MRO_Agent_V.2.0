import { useCallback, useEffect, useState } from 'react'
import { useFlowStore } from '@/stores/useFlowStore'
import { flowService } from '@/services/flowService'
import {
  TRANSITIONS,
  reducer,
  canEnterCompliance,
  canEnterProposal,
} from '@/flow/stateMachine'
import type { FlowState, FlowEvent, FlowContext } from '@/flow/stateMachine'

export interface UseFlowReturn {
  sessionId: string
  flowState: FlowState
  flowContext: FlowContext
  loading: boolean
  error: string | null
  /** 后端 flow 端点是否就绪：null=尚未探测，true=就绪，false=不可用（已回退本地） */
  backendReady: boolean | null
  sync: () => Promise<void>
  advance: (event: FlowEvent) => Promise<void>
  /** 守卫：该事件在当前态是否允许（需求未完成禁合规、未决 fail 禁方案概览、suspended 放行） */
  canAdvance: (event: FlowEvent) => boolean
  enterReviewQueue: () => void
  patchContext: (patch: Partial<FlowContext>) => void
  resetFlow: () => void
}

/**
 * 流程状态机 React 适配 Hook。
 * 与 backend/src/flow/stateMachine.ts 守卫语义保持一致：
 * - REQUIREMENT_ANALYSIS + NEXT → COMPLIANCE_CHECK：需 requirementAnalysisComplete。
 * - PRODUCT_RECOMMEND + NEXT → PROPOSAL_OVERVIEW：需 !hasBlockingFail（suspended 放行）。
 */
export function useFlow(): UseFlowReturn {
  const { sessionId, flowState, flowContext, setFlow, patchContext, resetFlow } = useFlowStore()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [backendReady, setBackendReady] = useState<boolean | null>(null)

  const sync = useCallback(async () => {
    setLoading(true)
    try {
      const res = await flowService.getState(sessionId)
      if (res.success && res.data) {
        setFlow(res.data.state, res.data.context ?? {})
        setBackendReady(true)
      } else {
        setBackendReady(false)
      }
    } catch {
      // 后端 T04 未就绪时静默回退到本地状态
      setBackendReady(false)
    } finally {
      setLoading(false)
    }
  }, [sessionId, setFlow])

  useEffect(() => {
    void sync()
  }, [sync])

  const advance = useCallback(
    async (event: FlowEvent) => {
      // 本地乐观计算（与后端 reducer 同构），保证离线可用
      const optimistic = reducer(flowState, event, flowContext)
      setLoading(true)
      setError(null)
      try {
        const res = await flowService.advance(sessionId, event, flowContext)
        if (res.success && res.data) {
          setFlow(res.data.state, res.data.context ?? flowContext)
          setBackendReady(true)
        } else {
          setFlow(optimistic, flowContext)
          setBackendReady(false)
          if (res?.error?.message) setError(res.error.message)
        }
      } catch (err: any) {
        setFlow(optimistic, flowContext)
        setBackendReady(false)
        setError(err?.message || '流程推进失败（已使用本地状态）')
      } finally {
        setLoading(false)
      }
    },
    [sessionId, flowState, flowContext, setFlow]
  )

  const canAdvance = useCallback(
    (event: FlowEvent): boolean => {
      const candidate = TRANSITIONS[flowState]?.[event]
      if (!candidate) return false

      if (event === 'NEXT' && flowState === 'REQUIREMENT_ANALYSIS') {
        return canEnterCompliance({
          requirementAnalysisComplete: flowContext.requirementAnalysisComplete,
        })
      }
      if (event === 'NEXT' && candidate === 'PROPOSAL_OVERVIEW') {
        return canEnterProposal({
          hasBlockingFail: flowContext.hasBlockingFail,
          hasSuspended: flowContext.hasSuspended,
        })
      }
      return true
    },
    [flowState, flowContext]
  )

  const enterReviewQueue = useCallback(() => {
    setFlow('REVIEW_QUEUE', flowContext)
  }, [flowContext, setFlow])

  return {
    sessionId,
    flowState,
    flowContext,
    loading,
    error,
    backendReady,
    sync,
    advance,
    canAdvance,
    enterReviewQueue,
    patchContext,
    resetFlow,
  }
}

/** FlowState → 页面渲染 step（1..5，与现有 5 个页面映射；SUPPLIER_SCREENING/PRODUCT_RECOMMEND 共用步骤4） */
export function flowStateToStep(state: FlowState): number {
  switch (state) {
    case 'REQUIREMENT_INPUT':
      return 1
    case 'REQUIREMENT_ANALYSIS':
      return 2
    case 'COMPLIANCE_CHECK':
    case 'SUSPENDED':
    case 'REVIEW_QUEUE':
      return 3
    case 'SUPPLIER_SCREENING':
    case 'PRODUCT_RECOMMEND':
      return 4
    case 'PROPOSAL_OVERVIEW':
      return 5
    default:
      return 1
  }
}

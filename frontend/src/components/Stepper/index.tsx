import { Alert, Button, Space, Steps } from 'antd'
import { useFlow } from '@/hooks/useFlow'
import type { FlowState } from '@/flow/stateMachine'

/** 主阶段（与状态机主态一一对应；SUSPENDED/REVIEW_QUEUE 为 COMPLIANCE_CHECK 的子态） */
const MAIN_STEPS: { state: FlowState; title: string }[] = [
  { state: 'REQUIREMENT_INPUT', title: '需求输入' },
  { state: 'REQUIREMENT_ANALYSIS', title: '需求分析' },
  { state: 'COMPLIANCE_CHECK', title: '合规校验' },
  { state: 'SUPPLIER_SCREENING', title: '供应商筛选' },
  { state: 'PRODUCT_RECOMMEND', title: '产品推荐' },
  { state: 'PROPOSAL_OVERVIEW', title: '方案概览' },
]

/** 子态映射到合规校验步（index 2），使高亮位置正确 */
function currentIndex(state: FlowState): number {
  if (state === 'SUSPENDED' || state === 'REVIEW_QUEUE') return 2
  const idx = MAIN_STEPS.findIndex((s) => s.state === state)
  return idx >= 0 ? idx : 0
}

/**
 * 状态机 Steps 组件（T05）。
 * - 通过 GET /api/flow/:sessionId/state 读当前态并高亮当前步；
 * - 点"下一步"调 POST /api/flow/:sessionId/advance { event: 'NEXT' }；
 * - 用守卫禁用未解锁的下一步：需求未完成不能点合规、未决 fail 不能点方案概览、suspended 放行。
 */
const FlowStepper: React.FC = () => {
  const { flowState, flowContext, loading, canAdvance, advance, enterReviewQueue } = useFlow()

  const idx = currentIndex(flowState)
  const isSuspended = flowState === 'SUSPENDED' || flowState === 'REVIEW_QUEUE'
  const canNext = canAdvance('NEXT')
  const canBack = canAdvance('BACK')

  return (
    <div className="flow-stepper">
      <Steps
        current={idx}
        items={MAIN_STEPS.map((s) => ({ title: s.title }))}
        style={{ marginBottom: 16 }}
      />

      <Space style={{ marginBottom: 16 }} wrap>
        <Button onClick={() => void advance('BACK')} disabled={!canBack || loading}>
          返回上一步
        </Button>
        <Button
          type="primary"
          onClick={() => void advance('NEXT')}
          disabled={!canNext || loading}
          loading={loading}
        >
          下一步
        </Button>
        {isSuspended && (
          <Button danger type="default" onClick={enterReviewQueue}>
            进入审核队列
          </Button>
        )}
      </Space>

      {isSuspended && (
        <Alert
          type="warning"
          showIcon
          message="存在待人工确认的合规项"
          description="相关产品已保留在推荐列表并标注「待人工确认」，请在审核队列中通过或驳回。suspended 不阻塞进入方案概览。"
          style={{ marginBottom: 12 }}
        />
      )}

      {flowContext.hasBlockingFail && (
        <Alert
          type="error"
          showIcon
          message="存在未决的不通过项"
          description="需先消除不通过项，方可进入方案概览。"
        />
      )}
    </div>
  )
}

export default FlowStepper

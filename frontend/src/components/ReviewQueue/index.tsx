import { useEffect, useState } from 'react'
import { Alert, Button, Card, Empty, Input, List, Modal, Space, Tag, Typography, message as antdMessage } from 'antd'
import { complianceService } from '@/services/complianceService'
import { useFlow } from '@/hooks/useFlow'
import type { ReviewQueueItem, ResolveDecision } from '@/types/compliance'

const { Text, Paragraph, Title } = Typography
const { TextArea } = Input

const LAYER_LABEL: Record<string, string> = {
  hard_rule: '硬规则',
  scene: '场景适配',
  ai: 'AI 模型',
}

interface ReviewQueueProps {
  /** 审核人标识，默认 compliance_reviewer */
  resolvedBy?: string
}

const DEFAULT_REVIEWER = 'compliance_reviewer'

/**
 * 人工审核队列面板（T05 / 方向3）。
 * - GET /api/compliance/review-queue 列出 suspended 项；
 * - 每项提供「通过(approve)/驳回(reject)」；驳回时可选填 resolveNote；
 * - POST /api/compliance/resolve 后即时刷新队列；队列清空后清除 suspended 上下文。
 */
const ReviewQueue: React.FC<ReviewQueueProps> = ({ resolvedBy = DEFAULT_REVIEWER }) => {
  const { patchContext, advance } = useFlow()
  const [items, setItems] = useState<ReviewQueueItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [rejectTarget, setRejectTarget] = useState<ReviewQueueItem | null>(null)
  const [rejectNote, setRejectNote] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const fetchQueue = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await complianceService.getReviewQueue()
      if (res.success && res.data) {
        setItems(res.data.items ?? [])
      } else {
        setError(res.error?.message || '获取审核队列失败')
      }
    } catch (err: any) {
      setError(err?.message || '获取审核队列失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void fetchQueue()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleResolve = async (item: ReviewQueueItem, decision: ResolveDecision, note?: string) => {
    setSubmitting(true)
    try {
      const res = await complianceService.resolve({
        checkLogId: item.checkLogId,
        decision,
        resolvedBy,
        resolveNote: note,
      })
      if (res.success) {
        antdMessage.success(decision === 'approve' ? '已通过，保留原结论' : '已驳回，结论置为不通过')
        const next = items.filter((i) => i.checkLogId !== item.checkLogId)
        setItems(next)
        if (decision === 'reject') setRejectTarget(null)
        // 队列清空：解除 suspended 阻塞，并尝试退出审核子态
        if (next.length === 0) {
          patchContext({ hasSuspended: false })
          void advance('RESOLVE')
        }
      } else {
        antdMessage.error(res.error?.message || '操作失败')
      }
    } catch (err: any) {
      antdMessage.error(err?.message || '操作失败')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Card style={{ marginTop: 24 }}>
      <Space style={{ marginBottom: 12, justifyContent: 'space-between', width: '100%' }} align="center">
        <Title level={4} style={{ margin: 0 }}>人工审核队列</Title>
        <Button onClick={() => void fetchQueue()} loading={loading}>刷新</Button>
      </Space>

      {error && (
        <Alert type="error" showIcon message={error} style={{ marginBottom: 12 }} />
      )}

      {items.length === 0 && !loading ? (
        <Empty description="暂无待人工确认的合规项" />
      ) : (
        <List
          loading={loading}
          dataSource={items}
          renderItem={(item) => (
            <List.Item
              actions={[
                <Button
                  key="approve"
                  type="primary"
                  loading={submitting}
                  onClick={() => void handleResolve(item, 'approve')}
                >
                  通过
                </Button>,
                <Button
                  key="reject"
                  danger
                  loading={submitting}
                  onClick={() => {
                    setRejectTarget(item)
                    setRejectNote('')
                  }}
                >
                  驳回
                </Button>,
              ]}
            >
              <List.Item.Meta
                title={
                  <Space>
                    <Tag color="warning">待人工确认</Tag>
                    <Text strong>{item.productName}</Text>
                  </Space>
                }
                description={
                  <div>
                    <Paragraph style={{ marginBottom: 4 }}>
                      规则：{item.ruleName}
                      {item.message ? `（${item.message}）` : ''}
                    </Paragraph>
                    <Space size="small" wrap>
                      <Tag color="blue">{LAYER_LABEL[item.layer] || item.layer}</Tag>
                      <Tag>置信度：{Math.round(item.confidence * 100)}%</Tag>
                      <Tag>挂起方：{item.suspendedBy}</Tag>
                    </Space>
                  </div>
                }
              />
            </List.Item>
          )}
        />
      )}

      <Modal
        title="驳回合规结论"
        open={rejectTarget !== null}
        confirmLoading={submitting}
        onOk={() => rejectTarget && void handleResolve(rejectTarget, 'reject', rejectNote)}
        onCancel={() => setRejectTarget(null)}
        okText="确认驳回"
        cancelText="取消"
      >
        <Paragraph>将把该合规结论置为「不通过」并退出审核队列。</Paragraph>
        <TextArea
          rows={3}
          placeholder="驳回备注（可选）"
          value={rejectNote}
          onChange={(e) => setRejectNote(e.target.value)}
        />
      </Modal>
    </Card>
  )
}

export default ReviewQueue

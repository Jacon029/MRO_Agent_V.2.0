import { Card, Tag, Table, Button, Space, Typography, Alert, Progress } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useRequirementStore } from '@/stores/useRequirementStore'
import { useProposalStore } from '@/stores/useProposalStore'
import { useAppStore } from '@/stores/useAppStore'
import { useFlow } from '@/hooks/useFlow'
import type { ComplianceStatus, ComplianceResult } from '@/types/compliance'
import { useComplianceCheck } from '@/hooks/useComplianceCheck'
import { sceneTags, categoryLabels, statusConfig } from '@/constants'
import { summarizeCompliance } from '@/utils/compliance'
import ComplianceBadge from '@/components/ComplianceBadge'
import LoadingSpinner from '@/components/LoadingSpinner'
import ErrorAlert from '@/components/ErrorAlert'
import EmptyState from '@/components/EmptyState'
import { useEffect } from 'react'

const { Title } = Typography

const ComplianceCheckPage: React.FC = () => {
  const { parsedRequirement } = useRequirementStore()
  const { setComplianceResults } = useProposalStore()
  const { setError } = useAppStore()
  const { advance, patchContext } = useFlow()
  const { loading: checking, error, results, check } = useComplianceCheck()

  useEffect(() => {
    if (parsedRequirement && parsedRequirement.products.length > 0) {
      void handleCheck()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleCheck = async () => {
    if (!parsedRequirement) return

    setError(null)

    const products = parsedRequirement.products.map((p, index) => ({
      id: `product_${index}`,
      category: p.category,
      name: p.name,
      quantity: p.quantity
    }))

    const data = await check(products, parsedRequirement.scene)
    if (data) {
      // 同步守卫上下文：未决 fail 阻塞方案概览；suspended 放行
      patchContext({
        hasBlockingFail: data.some((r) => r.status === 'fail'),
        hasSuspended: data.some((r) => r.status === 'suspended'),
      })
      setComplianceResults(data)
    }
  }

  const handleBack = () => {
    void advance('BACK')
  }

  const handleContinue = () => {
    // 进入供应商筛选：fail 不在此阻塞（方案概览处由守卫拦截）；suspended 放行
    void advance('NEXT')
  }

  if (!parsedRequirement) {
    return (
      <Card>
        <EmptyState
          description="暂无分析结果，请先完成需求分析"
          buttonText="去输入需求"
          onButtonClick={() => void advance('REVISE_REQUIREMENT')}
        />
      </Card>
    )
  }

  const summary = summarizeCompliance(results)

  const checkColumns: ColumnsType<ComplianceResult['checks'][0]> = [
    { title: '规则名称', dataIndex: 'ruleName', key: 'ruleName' },
    {
      title: '标准',
      dataIndex: 'standard',
      key: 'standard',
      render: (text: string) => text || '-'
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status: ComplianceStatus) => (
        <Tag color={statusConfig[status].color}>
          {statusConfig[status].label}
        </Tag>
      )
    },
    {
      title: '说明',
      dataIndex: 'message',
      key: 'message',
      render: (text: string) => text || '-'
    }
  ]

  return (
    <div className="compliance-check-page">
      <Card>
        <Title level={4}>合规校验报告</Title>

        <Alert
          message={`应用场景：${sceneTags[parsedRequirement.scene]?.label || parsedRequirement.scene}`}
          type="info"
          showIcon
          className="page-scene-alert"
        />

        {checking ? (
          <LoadingSpinner tip="AI 正在分析产品合规性，预计需要 10-30 秒" />
        ) : error ? (
          <ErrorAlert
            message="合规校验失败"
            description={error}
            onRetry={() => void handleCheck()}
          />
        ) : results.length > 0 ? (
          <>
            <div style={{ marginBottom: 16 }}>
              <Title level={5}>校验结果</Title>
              <Space size="large" wrap>
                <Tag color="success" style={{ fontSize: 14, padding: '4px 12px' }}>
                  ✅ 合规：{summary.pass} 款
                </Tag>
                <Tag color="warning" style={{ fontSize: 14, padding: '4px 12px' }}>
                  ⚠️ 需确认：{summary.warning} 款
                </Tag>
                <Tag color="error" style={{ fontSize: 14, padding: '4px 12px' }}>
                  ❌ 不通过：{summary.fail} 款
                </Tag>
                {summary.suspended > 0 && (
                  <Tag color="warning" style={{ fontSize: 14, padding: '4px 12px' }}>
                  🕓 待人工确认：{summary.suspended} 款
                  </Tag>
                )}
              </Space>
              <div style={{ marginTop: 12 }}>
                <span>整体合规率：</span>
                <Progress
                  percent={summary.passRate}
                  status={summary.fail > 0 ? 'exception' : 'active'}
                  style={{ width: 200, display: 'inline-block', marginLeft: 8 }}
                />
              </div>
              {summary.suspended > 0 && (
                <Alert
                  type="warning"
                  showIcon
                  style={{ marginTop: 12 }}
                  message="存在待人工确认项"
                  description="已保留在推荐列表并标注「待人工确认」，不计入合规通过统计，请在下方审核队列中处理。"
                />
              )}
            </div>

            {results.map((result) => (
              <Card
                key={result.productId}
                size="small"
                title={
                  <Space>
                    <Tag color="cyan">{categoryLabels[result.category] || result.category}</Tag>
                    <span>{result.productName}</span>
                    {result.status === 'fail' && (
                      <Tag color="error">已排除出推荐</Tag>
                    )}
                  </Space>
                }
                extra={
                  result.status === 'suspended' ? (
                    <ComplianceBadge confidence={result.confidence} />
                  ) : (
                    <Tag color={statusConfig[result.status].color} style={{ fontSize: 14 }}>
                      {statusConfig[result.status].label}
                    </Tag>
                  )
                }
                style={{
                  marginBottom: 16,
                  opacity: result.status === 'fail' ? 0.6 : 1,
                }}
              >
                <Table
                  columns={checkColumns}
                  dataSource={result.checks}
                  pagination={false}
                  rowKey="ruleId"
                  size="small"
                />
              </Card>
            ))}

            <Space className="page-actions">
              <Button onClick={handleBack}>返回修改</Button>
              <Button type="primary" onClick={handleContinue}>
                确认并查看推荐产品
              </Button>
            </Space>
          </>
        ) : null}
      </Card>
    </div>
  )
}

export default ComplianceCheckPage

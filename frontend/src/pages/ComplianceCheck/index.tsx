import { Card, Tag, Table, Button, Space, Typography, Alert, Progress } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useRequirementStore } from '@/stores/useRequirementStore'
import { useProposalStore } from '@/stores/useProposalStore'
import { useAppStore } from '@/stores/useAppStore'
import type { ComplianceStatus, ComplianceResult } from '@/types/compliance'
import { useComplianceCheck } from '@/hooks/useComplianceCheck'
import LoadingSpinner from '@/components/LoadingSpinner'
import ErrorAlert from '@/components/ErrorAlert'
import EmptyState from '@/components/EmptyState'
import { useEffect } from 'react'

const { Title } = Typography

const sceneTags: Record<string, { color: string; label: string }> = {
  construction: { color: 'blue', label: '建筑工地 / 重体力作业' },
  welding: { color: 'orange', label: '焊接加工 / 热加工作业' }
}

const categoryLabels: Record<string, string> = {
  gloves: '防护手套',
  helmet: '安全帽',
  shoes: '防护鞋',
  clothing: '防护服装',
  accessories: '防护配件'
}

const statusConfig: Record<ComplianceStatus, { color: string; label: string; icon: string }> = {
  pass: { color: 'success', label: '合规', icon: '✅' },
  warning: { color: 'warning', label: '需确认', icon: '⚠️' },
  fail: { color: 'error', label: '不合规', icon: '❌' }
}

const ComplianceCheckPage: React.FC = () => {
  const { parsedRequirement } = useRequirementStore()
  const { setComplianceResults } = useProposalStore()
  const { setCurrentStep, setError } = useAppStore()
  const { loading: checking, error, results, check } = useComplianceCheck()

  useEffect(() => {
    if (parsedRequirement && parsedRequirement.products.length > 0) {
      handleCheck()
    }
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

    const success = await check(products, parsedRequirement.scene)
    if (success) {
      setComplianceResults(results)
    }
  }

  const handleBack = () => {
    setCurrentStep(2)
  }

  const handleContinue = () => {
    setCurrentStep(4)
  }

  if (!parsedRequirement) {
    return (
      <Card>
        <EmptyState 
          description="暂无分析结果，请先完成需求分析" 
          buttonText="去输入需求"
          onButtonClick={() => setCurrentStep(1)}
        />
      </Card>
    )
  }

  const passCount = results.filter(r => r.status === 'pass').length
  const warningCount = results.filter(r => r.status === 'warning').length
  const failCount = results.filter(r => r.status === 'fail').length
  const passRate = results.length > 0 ? Math.round((passCount / results.length) * 100) : 0

  const checkColumns: ColumnsType<ComplianceResult['checks'][0]> = [
    {
      title: '规则名称',
      dataIndex: 'ruleName',
      key: 'ruleName'
    },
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
          {statusConfig[status].icon} {statusConfig[status].label}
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
          style={{ marginBottom: 16 }}
        />

        {checking ? (
          <LoadingSpinner tip="AI 正在分析产品合规性，预计需要 10-30 秒" />
        ) : error ? (
          <ErrorAlert 
            message="合规校验失败" 
            description={error} 
            onRetry={handleCheck} 
          />
        ) : results.length > 0 ? (
          <>
            <div style={{ marginBottom: 16 }}>
              <Title level={5}>校验结果</Title>
              <Space size="large">
                <Tag color="success" style={{ fontSize: 14, padding: '4px 12px' }}>
                  ✅ 合规：{passCount} 款
                </Tag>
                <Tag color="warning" style={{ fontSize: 14, padding: '4px 12px' }}>
                  ⚠️ 需确认：{warningCount} 款
                </Tag>
                <Tag color="error" style={{ fontSize: 14, padding: '4px 12px' }}>
                  ❌ 不合规：{failCount} 款
                </Tag>
              </Space>
              <div style={{ marginTop: 12 }}>
                <span>整体合规率：</span>
                <Progress percent={passRate} status={failCount > 0 ? 'exception' : 'active'} style={{ width: 200, display: 'inline-block', marginLeft: 8 }} />
              </div>
            </div>

            {results.map((result) => (
              <Card
                key={result.productId}
                size="small"
                title={
                  <Space>
                    <Tag color="cyan">{categoryLabels[result.category] || result.category}</Tag>
                    <span>{result.productName}</span>
                  </Space>
                }
                extra={
                  <Tag color={statusConfig[result.status].color} style={{ fontSize: 14 }}>
                    {statusConfig[result.status].icon} {statusConfig[result.status].label}
                  </Tag>
                }
                style={{ marginBottom: 16 }}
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

            <Space>
              <Button onClick={handleBack}>返回修改</Button>
              <Button type="primary" onClick={handleContinue} disabled={failCount > 0}>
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

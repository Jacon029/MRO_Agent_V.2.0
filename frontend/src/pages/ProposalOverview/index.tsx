import { Card, Tag, Button, Space, Typography, Row, Col, Statistic, Table, Divider, Alert } from 'antd'
import { useProposalStore } from '@/stores/useProposalStore'
import { useRequirementStore } from '@/stores/useRequirementStore'
import { useAppStore } from '@/stores/useAppStore'
import type { ProposalProduct } from '@/types/proposal'
import { formatCurrency, formatDate } from '@/utils/format'
import EmptyState from '@/components/EmptyState'

const { Title } = Typography

const categoryLabels: Record<string, string> = {
  gloves: '防护手套',
  helmet: '安全帽',
  shoes: '防护鞋',
  clothing: '防护服装',
  accessories: '防护配件'
}

const sceneTags: Record<string, string> = {
  construction: '建筑工地 / 重体力作业',
  welding: '焊接加工 / 热加工作业'
}

const statusColors: Record<string, string> = {
  pass: 'green',
  warning: 'orange',
  fail: 'red'
}

const statusLabels: Record<string, string> = {
  pass: '合规',
  warning: '待确认',
  fail: '不合规'
}

const ProposalOverviewPage: React.FC = () => {
  const { proposal } = useProposalStore()
  const { setCurrentStep, resetApp } = useAppStore()
  const { reset: resetRequirement } = useRequirementStore()
  const { reset: resetProposal } = useProposalStore()

  const handleBack = () => {
    setCurrentStep(4)
  }

  const handleRestart = () => {
    resetApp()
    resetRequirement()
    resetProposal()
    setCurrentStep(1)
  }

  const columns = [
    {
      title: '产品名称',
      dataIndex: 'productName',
      key: 'productName',
      ellipsis: true
    },
    {
      title: '品类',
      dataIndex: 'category',
      key: 'category',
      render: (category: string) => categoryLabels[category] || category
    },
    {
      title: '数量',
      dataIndex: 'quantity',
      key: 'quantity',
      align: 'center' as const
    },
    {
      title: '单价',
      dataIndex: 'unitPrice',
      key: 'unitPrice',
      align: 'right' as const,
      render: (price: number) => formatCurrency(price)
    },
    {
      title: '单项总价',
      dataIndex: 'totalPrice',
      key: 'totalPrice',
      align: 'right' as const,
      render: (price: number) => (
        <span style={{ color: '#f5222d', fontWeight: 'bold' }}>{formatCurrency(price)}</span>
      )
    },
    {
      title: '供应商',
      dataIndex: 'supplier',
      key: 'supplier',
      render: (supplier: any) => supplier?.name || '-'
    },
    {
      title: '合规状态',
      dataIndex: 'complianceStatus',
      key: 'complianceStatus',
      align: 'center' as const,
      render: (status: string) => (
        <Tag color={statusColors[status] || 'default'}>
          {statusLabels[status] || status}
        </Tag>
      )
    }
  ]

  const dataSource = proposal?.products.map((product: ProposalProduct, index: number) => ({
    key: `${product.productId}_${index}`,
    ...product
  })) || []

  if (!proposal) {
    return (
      <Card>
        <EmptyState 
          description="暂无采购方案，请先选择产品" 
          buttonText="去选择产品"
          onButtonClick={() => setCurrentStep(4)}
        />
      </Card>
    )
  }

  const complianceRateColor = proposal.complianceRate >= 80 ? '#52c41a' : proposal.complianceRate >= 50 ? '#faad14' : '#f5222d'

  return (
    <div className="proposal-overview-page">
      <Card>
        <Title level={4}>采购方案总览</Title>

        <div style={{ marginBottom: 24 }}>
          <Alert
            message={`应用场景：${sceneTags[proposal.scene] || proposal.scene}`}
            type="info"
            showIcon
          />
        </div>

        <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
          <Col xs={24} sm={12} md={6}>
            <Card>
              <Statistic
                title="方案编号"
                value={proposal.id.slice(0, 20)}
                suffix="..."
                prefix="📋"
                style={{ fontSize: 12 }}
              />
            </Card>
          </Col>
          <Col xs={24} sm={12} md={6}>
            <Card>
              <Statistic
                title="创建时间"
                value={formatDate(proposal.createdAt)}
                prefix="🕐"
                style={{ fontSize: 12 }}
              />
            </Card>
          </Col>
          <Col xs={24} sm={12} md={6}>
            <Card>
              <Statistic
                title="总金额"
                value={proposal.totalAmount}
                prefix="¥"
                suffix=""
                valueStyle={{ color: '#f5222d' }}
              />
            </Card>
          </Col>
          <Col xs={24} sm={12} md={6}>
            <Card>
              <Statistic
                title="合规率"
                value={proposal.complianceRate}
                suffix="%"
                valueStyle={{ color: complianceRateColor }}
                prefix={proposal.complianceRate === 100 ? '✅' : '⚠️'}
              />
            </Card>
          </Col>
        </Row>

        <Divider />

        <Title level={5}>产品明细</Title>

        <Table
          columns={columns}
          dataSource={dataSource}
          pagination={false}
          bordered
          summary={() => (
            <Table.Summary.Row>
              <Table.Summary.Cell index={0} colSpan={4}>
                <span style={{ float: 'right', fontWeight: 'bold' }}>合计</span>
              </Table.Summary.Cell>
              <Table.Summary.Cell index={4}>
                <span style={{ float: 'right', fontWeight: 'bold', color: '#f5222d', fontSize: 18 }}>¥{proposal.totalAmount}</span>
              </Table.Summary.Cell>
              <Table.Summary.Cell index={5} colSpan={2} />
            </Table.Summary.Row>
          )}
        />

        {proposal.complianceRate < 100 && (
          <Alert
            message="注意：部分产品合规状态为待确认或不合规，请检查后再提交采购"
            type="warning"
            showIcon
            style={{ marginTop: 16 }}
          />
        )}

        {proposal.complianceRate === 100 && (
          <Alert
            message="所有产品均已通过合规校验，可以放心采购"
            type="success"
            showIcon
            style={{ marginTop: 16 }}
          />
        )}

        <Space style={{ marginTop: 24 }}>
          <Button onClick={handleBack}>返回修改</Button>
          <Button type="primary" onClick={handleRestart}>
            重新开始
          </Button>
        </Space>
      </Card>
    </div>
  )
}

export default ProposalOverviewPage
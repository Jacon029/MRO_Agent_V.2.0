import { Card, Tag, Table, InputNumber, Button, Space, Typography, Alert } from 'antd'
import EmptyState from '@/components/EmptyState'
import type { ColumnsType } from 'antd/es/table'
import { useRequirementStore } from '@/stores/useRequirementStore'
import { useAppStore } from '@/stores/useAppStore'
import type { RequirementProduct } from '@/types/requirement'

const { Title, Paragraph } = Typography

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

interface EditableProduct extends RequirementProduct {
  key: string
  id: string
}

const RequirementAnalysisPage: React.FC = () => {
  const { parsedRequirement, selectedProducts, removeProduct, updateProductQuantity } = useRequirementStore()
  const { setCurrentStep } = useAppStore()

  if (!parsedRequirement) {
    return (
      <Card>
        <EmptyState 
          description="暂无分析结果，请先在首页输入采购需求" 
          buttonText="去输入需求"
          onButtonClick={() => setCurrentStep(1)}
        />
      </Card>
    )
  }

  const handleConfirm = () => {
    setCurrentStep(3)
  }

  const handleBack = () => {
    setCurrentStep(1)
  }

  const handleQuantityChange = (id: string, value: number | null) => {
    updateProductQuantity(id, value || 1)
  }

  const handleRemove = (id: string) => {
    removeProduct(id)
  }

  const columns: ColumnsType<EditableProduct> = [
    {
      title: '品类',
      dataIndex: 'category',
      key: 'category',
      render: (category: string) => <Tag color="cyan">{categoryLabels[category] || category}</Tag>
    },
    {
      title: '产品名称',
      dataIndex: 'name',
      key: 'name'
    },
    {
      title: '数量',
      dataIndex: 'quantity',
      key: 'quantity',
      width: 120,
      render: (quantity: number, record: EditableProduct) => (
        <InputNumber
          min={1}
          max={9999}
          value={quantity}
          onChange={(value) => handleQuantityChange(record.id, value)}
        />
      )
    },
    {
      title: '操作',
      key: 'action',
      width: 100,
      render: (_: unknown, record: EditableProduct) => (
        <Button type="link" danger onClick={() => handleRemove(record.id)}>
          删除
        </Button>
      )
    }
  ]

  const dataSource: EditableProduct[] = selectedProducts.length > 0
    ? selectedProducts.map(p => ({ ...p, key: p.id }))
    : parsedRequirement.products.map((p, index) => ({
        ...p,
        id: `product_${index}`,
        key: `product_${index}`
      }))

  return (
    <div className="requirement-analysis-page">
      <Card>
        <Title level={4}>AI 分析结果</Title>
        
        <Alert
          message={`识别场景：${sceneTags[parsedRequirement.scene]?.label || parsedRequirement.scene}`}
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
        />

        <Paragraph type="secondary" style={{ marginBottom: 8 }}>
          原始需求：{parsedRequirement.rawInput}
        </Paragraph>

        <Title level={5}>推荐采购产品清单</Title>

        <Table
          columns={columns}
          dataSource={dataSource}
          pagination={false}
          rowKey="key"
          style={{ marginBottom: 16 }}
        />

        <Space>
          <Button onClick={handleBack}>返回修改</Button>
          <Button type="primary" onClick={handleConfirm}>
            确认并进入合规校验
          </Button>
        </Space>
      </Card>
    </div>
  )
}

export default RequirementAnalysisPage

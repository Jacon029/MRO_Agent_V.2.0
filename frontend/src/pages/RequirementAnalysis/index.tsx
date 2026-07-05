import { Card, Tag, Table, InputNumber, Button, Space, Typography, Alert, Select, Input } from 'antd'
import EmptyState from '@/components/EmptyState'
import type { ColumnsType } from 'antd/es/table'
import { useRequirementStore } from '@/stores/useRequirementStore'
import { useAppStore } from '@/stores/useAppStore'
import type { RequirementProduct, ProductCategory } from '@/types/requirement'
import { sceneTags, categoryLabels } from '@/constants'
import { useEffect, useState } from 'react'

const { Title, Paragraph } = Typography

interface EditableProduct extends RequirementProduct {
  key: string
  id: string
}

const RequirementAnalysisPage: React.FC = () => {
  const { parsedRequirement, removeProduct, updateProductQuantity } = useRequirementStore()
  const { setCurrentStep } = useAppStore()
  const [localProducts, setLocalProducts] = useState<EditableProduct[]>([])

  // Sync from parsedRequirement into local editable state
  useEffect(() => {
    if (parsedRequirement && parsedRequirement.products.length > 0) {
      const items = parsedRequirement.products.map((p, index) => ({
        ...p,
        id: `product_${index}`,
        key: `product_${index}`
      }))
      setLocalProducts(items)
    }
  }, [parsedRequirement])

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

  const handleQuantityChange = (id: string, index: number, value: number | null) => {
    const newQty = value || 1
    setLocalProducts(prev =>
      prev.map(p => p.id === id ? { ...p, quantity: newQty } : p)
    )
    updateProductQuantity(id, newQty)
    useRequirementStore.getState().updateRequirementProduct(index, { quantity: newQty })
  }

  const handleRemove = (id: string, index: number) => {
    setLocalProducts(prev => prev.filter(p => p.id !== id))
    removeProduct(id)
    useRequirementStore.getState().removeRequirementProduct(index)
  }

  const handleCategoryChange = (index: number, value: ProductCategory) => {
    setLocalProducts(prev =>
      prev.map((p, i) => i === index ? { ...p, category: value } : p)
    )
    useRequirementStore.getState().updateRequirementProduct(index, { category: value })
  }

  const handleNameChange = (index: number, value: string) => {
    setLocalProducts(prev =>
      prev.map((p, i) => i === index ? { ...p, name: value } : p)
    )
    useRequirementStore.getState().updateRequirementProduct(index, { name: value })
  }

  const columns: ColumnsType<EditableProduct> = [
    {
      title: '品类',
      dataIndex: 'category',
      key: 'category',
      width: 160,
      render: (category: string, _: EditableProduct, index: number) => (
        <Select
          value={category}
          onChange={(value) => handleCategoryChange(index, value as ProductCategory)}
          style={{ width: '100%' }}
          size="small"
        >
          {Object.entries(categoryLabels).map(([key, label]) => (
            <Select.Option key={key} value={key}>{label}</Select.Option>
          ))}
        </Select>
      )
    },
    {
      title: '产品名称',
      dataIndex: 'name',
      key: 'name',
      render: (name: string, _: EditableProduct, index: number) => (
        <Input
          value={name}
          onChange={(e) => handleNameChange(index, e.target.value)}
          size="small"
          style={{ width: '100%' }}
        />
      )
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
          onChange={(value) => handleQuantityChange(record.id, index, value)}
        />
      )
    },
    {
      title: '操作',
      key: 'action',
      width: 100,
      render: (_: unknown, record: EditableProduct, index: number) => (
        <Button type="link" danger onClick={() => handleRemove(record.id, index)}>
          删除
        </Button>
      )
    }
  ]

  const dataSource = localProducts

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

        <Space className="page-actions">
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

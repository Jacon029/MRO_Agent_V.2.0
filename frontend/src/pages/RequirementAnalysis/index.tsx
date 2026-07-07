import { Card, Tag, Table, InputNumber, Button, Space, Typography, Alert, Select, Input, Tooltip, message } from 'antd'
import { CheckCircleOutlined, ExclamationCircleOutlined, EditOutlined } from '@ant-design/icons'
import EmptyState from '@/components/EmptyState'
import type { ColumnsType } from 'antd/es/table'
import { useRequirementStore } from '@/stores/useRequirementStore'
import { useAppStore } from '@/stores/useAppStore'
import type { RequirementProduct, ProductCategory } from '@/types/requirement'
import { sceneTags, categoryLabels } from '@/constants'
import { QUANTITY_SOURCE_LABELS } from '@/constants/labels'
import { useEffect, useState, useMemo } from 'react'

const { Title, Paragraph } = Typography

interface EditableProduct extends RequirementProduct {
  key: string
  id: string
  _index: number
}

const RequirementAnalysisPage: React.FC = () => {
  const {
    parsedRequirement,
    removeProduct,
    updateProductQuantity,
    confirmAllQuantities,
    confirmProductQuantity,
  } = useRequirementStore()
  const { setCurrentStep } = useAppStore()
  const [localProducts, setLocalProducts] = useState<EditableProduct[]>([])

  // Sync from parsedRequirement into local editable state
  useEffect(() => {
    if (parsedRequirement && parsedRequirement.products.length > 0) {
      const items = parsedRequirement.products.map((p, index) => ({
        ...p,
        id: `product_${index}`,
        key: `product_${index}`,
        _index: index,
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

  // 确认状态计算
  const needsConfirmation = useMemo(() =>
    localProducts.some(p => !p.quantityConfirmed || p.quantity === 0),
    [localProducts]
  )
  const unconfirmedCount = useMemo(() =>
    localProducts.filter(p => !p.quantityConfirmed || p.quantity === 0).length,
    [localProducts]
  )
  const hasInferred = useMemo(() =>
    localProducts.some(p => p.quantitySource && p.quantitySource !== 'explicit'),
    [localProducts]
  )
  const hasZeroQuantity = useMemo(() =>
    localProducts.some(p => p.quantity === 0),
    [localProducts]
  )

  const handleConfirm = () => {
    confirmAllQuantities()
    setCurrentStep(3)
  }

  const handleBack = () => {
    setCurrentStep(1)
  }

  const handleQuantityChange = (id: string, index: number, value: number | null) => {
    const newQty = value || 1
    setLocalProducts(prev =>
      prev.map(p => p.id === id ? { ...p, quantity: newQty, quantityConfirmed: true, quantitySource: 'explicit' as const } : p)
    )
    updateProductQuantity(id, newQty)
    useRequirementStore.getState().updateRequirementProduct(index, { quantity: newQty, quantityConfirmed: true, quantitySource: 'explicit' as const })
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

  const handleConfirmOne = (index: number) => {
    confirmProductQuantity(index)
    setLocalProducts(prev =>
      prev.map((p, i) => i === index ? { ...p, quantityConfirmed: true } : p)
    )
    message.success('数量已确认')
  }

  const handleConfirmAll = () => {
    confirmAllQuantities()
    setLocalProducts(prev =>
      prev.map(p => ({ ...p, quantityConfirmed: true }))
    )
    message.success('全部产品数量已确认')
  }

  const columns: ColumnsType<EditableProduct> = [
    {
      title: '品类',
      dataIndex: 'category',
      key: 'category',
      width: 130,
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
      width: 160,
      render: (name: string, record: EditableProduct, _2: any, index: number) => (
        <span>
          <Input
            value={name}
            onChange={(e) => handleNameChange(index, e.target.value)}
            size="small"
            style={{ width: 'calc(100% - 20px)' }}
          />
          {record.quantityInferenceReason && !record.quantityConfirmed && (
            <Tooltip title={record.quantityInferenceReason}>
              <Tag color="blue" style={{ marginLeft: 2, cursor: 'help', fontSize: 10, padding: '0 4px' }}>💡</Tag>
            </Tooltip>
          )}
        </span>
      )
    },
    {
      title: '来源',
      dataIndex: 'quantitySource',
      key: 'quantitySource',
      width: 90,
      render: (source: string | undefined, record: EditableProduct) => {
        const src = source || (record.quantity > 0 ? 'explicit' : 'unknown')
        const config = QUANTITY_SOURCE_LABELS[src] || QUANTITY_SOURCE_LABELS.unknown
        return <Tag color={config.color} style={{ fontSize: 11 }}>{config.label}</Tag>
      }
    },
    {
      title: '数量',
      dataIndex: 'quantity',
      key: 'quantity',
      width: 130,
      render: (quantity: number, record: EditableProduct, _2: any, index: number) => (
        <InputNumber
          min={1}
          max={9999}
          value={quantity || undefined}
          placeholder={quantity === 0 ? '请输入' : undefined}
          status={quantity === 0 ? 'error' : (!record.quantityConfirmed ? 'warning' : undefined)}
          size="small"
          onChange={(value) => handleQuantityChange(record.id, index, value)}
          style={{
            width: '100%',
            ...(quantity === 0 ? { borderColor: '#ff4d4f' } : {}),
            ...(!record.quantityConfirmed && quantity > 0 ? { borderColor: '#faad14' } : {}),
          }}
        />
      )
    },
    {
      title: '确认',
      key: 'confirm',
      width: 85,
      render: (_: unknown, record: EditableProduct) => {
        if (record.quantityConfirmed && record.quantity > 0) {
          return <Tag color="success" icon={<CheckCircleOutlined />} style={{ fontSize: 11 }}>已确认</Tag>
        }
        if (record.quantity === 0) {
          return <Tag color="error" icon={<ExclamationCircleOutlined />} style={{ fontSize: 11 }}>需填写</Tag>
        }
        return (
          <Button size="small" type="primary" ghost icon={<CheckCircleOutlined />}
            onClick={() => handleConfirmOne(record._index)}>
            确认
          </Button>
        )
      }
    },
    {
      title: '操作',
      key: 'action',
      width: 70,
      render: (_: unknown, record: EditableProduct, _2: any, index: number) => (
        <Button type="link" danger size="small" onClick={() => handleRemove(record.id, index)}>
          删除
        </Button>
      )
    }
  ]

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

        {/* 数量确认警告横幅 */}
        {hasInferred && (
          <Alert
            message={
              hasZeroQuantity
                ? '部分产品的数量无法确定，请手动填写'
                : `还有 ${unconfirmedCount} 款产品的数量为系统推断，请确认或修改`
            }
            description={
              hasZeroQuantity
                ? '标有「待填写」的产品需要您手动输入数量，填写后可进入下一步。'
                : '标有「系统推断」或「待确认」的数量可能不准确，请逐项确认或点击「全部确认」。确认后数量将用于总价计算。'
            }
            type="warning"
            showIcon
            style={{ marginBottom: 16 }}
          />
        )}

        <Title level={5}>推荐采购产品清单</Title>

        <Table
          columns={columns}
          dataSource={localProducts}
          pagination={false}
          rowKey="key"
          style={{ marginBottom: 16 }}
          rowClassName={(record: EditableProduct) => {
            if (record.quantity === 0) return 'row-quantity-unknown'
            if (!record.quantityConfirmed) return 'row-quantity-inferred'
            return ''
          }}
        />

        <style>{`
          .row-quantity-unknown { background-color: #fff1f0 !important; }
          .row-quantity-inferred { background-color: #fffbe6 !important; }
          .row-quantity-unknown:hover > td,
          .row-quantity-inferred:hover > td {
            background-color: inherit !important;
          }
        `}</style>

        <Space className="page-actions">
          <Button onClick={handleBack}>返回修改</Button>
          {needsConfirmation && (
            <Button type="default" onClick={handleConfirmAll}
              icon={<CheckCircleOutlined />} disabled={hasZeroQuantity}>
              确认全部数量
            </Button>
          )}
          <Button type="primary" onClick={handleConfirm}
            disabled={needsConfirmation}
            icon={needsConfirmation ? <EditOutlined /> : undefined}>
            {needsConfirmation ? '请先确认数量后再进入下一步' : '确认并进入合规校验'}
          </Button>
        </Space>
      </Card>
    </div>
  )
}

export default RequirementAnalysisPage

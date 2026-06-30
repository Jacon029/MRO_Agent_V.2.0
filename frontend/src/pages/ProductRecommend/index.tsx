import { Card, Tag, Button, Space, Typography, Row, Col, Checkbox, InputNumber, Alert, Drawer, List, Spin } from 'antd'
import { useRequirementStore } from '@/stores/useRequirementStore'
import { useProposalStore } from '@/stores/useProposalStore'
import { useAppStore } from '@/stores/useAppStore'
import { proposalService } from '@/services/proposalService'
import type { RecommendedProduct } from '@/services/types'
import { useProductRecommend } from '@/hooks/useProductRecommend'
import { priceComparisonService, CompareResult } from '@/services/priceComparisonService'
import { formatCurrency } from '@/utils/format'
import LoadingSpinner from '@/components/LoadingSpinner'
import EmptyState from '@/components/EmptyState'
import { useEffect, useState } from 'react'

const { Title, Paragraph } = Typography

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

interface SelectedProduct extends RecommendedProduct {
  quantity: number
}

const ProductRecommendPage: React.FC = () => {
  const { parsedRequirement } = useRequirementStore()
  const { setProposal } = useProposalStore()
  const { setCurrentStep, setError, setLoading: setAppLoading } = useAppStore()
  const { loading: loadProductsLoading, error: productError, products, getRecommended } = useProductRecommend()
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [selectedProducts, setSelectedProducts] = useState<SelectedProduct[]>([])
  const [quantities, setQuantities] = useState<Record<string, number>>({})
  const [compareDrawerOpen, setCompareDrawerOpen] = useState(false)
  const [compareLoading, setCompareLoading] = useState(false)
  const [compareResult, setCompareResult] = useState<CompareResult | null>(null)

  useEffect(() => {
    if (parsedRequirement && parsedRequirement.products.length > 0) {
      loadProducts()
    }
  }, [])

  const loadProducts = async () => {
    if (!parsedRequirement) return

    setError(null)

    const categories = parsedRequirement.products.map(p => p.category)
    const uniqueCategories = [...new Set(categories)]

    const defaultQuantities: Record<string, number> = {}
    parsedRequirement.products.forEach(p => {
      defaultQuantities[p.name] = p.quantity
    })
    setQuantities(defaultQuantities)

    const success = await getRecommended(uniqueCategories as any, parsedRequirement.scene)
    if (!success && productError) {
      setError(productError)
    }
  }

  const handleSelect = (productId: string, checked: boolean) => {
    const newSelectedIds = new Set(selectedIds)
    if (checked) {
      newSelectedIds.add(productId)
    } else {
      newSelectedIds.delete(productId)
    }
    setSelectedIds(newSelectedIds)

    const product = products.find(p => p.id === productId)
    if (product) {
      if (checked) {
        setSelectedProducts(prev => [...prev, { ...product, quantity: quantities[product.name] || 1 }])
      } else {
        setSelectedProducts(prev => prev.filter(p => p.id !== productId))
      }
    }
  }

  const handleQuantityChange = (productId: string, quantity: number) => {
    setQuantities(prev => ({ ...prev, quantity: quantity }))
    setSelectedProducts(prev =>
      prev.map(p => p.id === productId ? { ...p, quantity } : p)
    )
  }

  const handleCompare = async (productName: string, category: string) => {
    setCompareLoading(true)
    setCompareDrawerOpen(true)
    setCompareResult(null)
    try {
      const res = await priceComparisonService.compare({
        productName,
        category,
        scene: parsedRequirement?.scene
      })
      if (res.success && res.data) {
        setCompareResult(res.data)
      }
    } catch (err: any) {
      console.error('比价失败:', err)
    } finally {
      setCompareLoading(false)
    }
  }

  const handleBack = () => {
    setCurrentStep(3)
  }

  const handleContinue = async () => {
    if (selectedProducts.length === 0) {
      setError('请至少选择一款产品')
      return
    }

    setAppLoading(true)
    setError(null)

    try {
      const response = await proposalService.generate({
        products: selectedProducts.map(p => ({
          id: p.id,
          quantity: p.quantity
        })),
        scene: parsedRequirement?.scene || 'construction',
        requirementId: parsedRequirement?.id
      })

      if (response.success && response.data?.proposal) {
        setProposal(response.data.proposal)
        setCurrentStep(5)
      } else {
        setError(response.error?.message || '生成方案失败')
      }
    } catch (err: any) {
      setError(err.message || '生成方案失败')
      console.error('Generate proposal error:', err)
    } finally {
      setAppLoading(false)
    }
  }

  if (!parsedRequirement) {
    return (
      <Card>
        <EmptyState 
          description="暂无需求信息，请先完成需求分析" 
          buttonText="去输入需求"
          onButtonClick={() => setCurrentStep(1)}
        />
      </Card>
    )
  }

  const groupedProducts = products.reduce((acc, product) => {
    if (!acc[product.category]) {
      acc[product.category] = []
    }
    acc[product.category].push(product)
    return acc
  }, {} as Record<string, RecommendedProduct[]>)

  return (
    <div className="product-recommend-page">
      <Card>
        <Title level={4}>产品推荐</Title>

        <Alert
          message={`应用场景：${sceneTags[parsedRequirement.scene] || parsedRequirement.scene}`}
          description={`已为您推荐 ${products.length} 款符合该场景的产品`}
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
        />

        {loadProductsLoading ? (
          <LoadingSpinner tip="正在加载产品推荐..." />
        ) : products.length > 0 ? (
          <>
            {Object.entries(groupedProducts).map(([category, categoryProducts]) => (
              <div key={category} style={{ marginBottom: 24 }}>
                <Title level={5}>{categoryLabels[category] || category}</Title>
                <Row gutter={[16, 16]}>
                  {categoryProducts.map(product => (
                    <Col xs={24} sm={12} md={8} key={product.id}>
                      <Card
                        hoverable
                        style={{
                          borderColor: selectedIds.has(product.id) ? '#1890ff' : undefined,
                          borderWidth: selectedIds.has(product.id) ? 2 : 1
                        }}
                        cover={
                          <div style={{ padding: 16, textAlign: 'center', background: '#f5f5f5' }}>
                            <Tag color="cyan" style={{ fontSize: 12 }}>{categoryLabels[product.category]}</Tag>
                            <Title level={5} style={{ margin: '8px 0' }}>{product.name}</Title>
                          </div>
                        }
                        actions={[
                          <Checkbox
                            key="select"
                            checked={selectedIds.has(product.id)}
                            onChange={e => handleSelect(product.id, e.target.checked)}
                          >
                            选择
                          </Checkbox>,
                          <Button
                            key="compare"
                            type="link"
                            size="small"
                            onClick={() => handleCompare(product.name, product.category)}
                          >
                            比价
                          </Button>
                        ]}
                      >
                        <Paragraph type="secondary" ellipsis={{ rows: 2 }}>
                          {product.description}
                        </Paragraph>
                        <div style={{ marginBottom: 8 }}>
                          <strong>价格：</strong>
                          <span style={{ color: '#f5222d', fontSize: 18, fontWeight: 'bold' }}>
                            {formatCurrency(product.price)}
                          </span>
                        </div>
                        <div style={{ marginBottom: 8 }}>
                          <strong>供应商：</strong>
                          <span>{product.supplier?.name || '-'}</span>
                          {product.supplier?.rating && (
                            <Tag color="gold" style={{ marginLeft: 8 }}>
                              ⭐ {product.supplier.rating}
                            </Tag>
                          )}
                        </div>
                        <div style={{ marginBottom: 8 }}>
                          {product.certifications?.map(cert => (
                            <Tag key={cert} color="green" style={{ marginBottom: 4 }}>{cert}</Tag>
                          ))}
                        </div>
                        <div>
                          {product.matchReasons?.map((reason, index) => (
                            <Tag key={index} color="blue" style={{ marginBottom: 4 }}>{reason}</Tag>
                          ))}
                        </div>
                        {selectedIds.has(product.id) && (
                          <div style={{ marginTop: 8 }}>
                            <span>数量：</span>
                            <InputNumber
                              min={1}
                              max={9999}
                              value={quantities[product.name] || 1}
                              onChange={value => handleQuantityChange(product.id, value || 1)}
                            />
                          </div>
                        )}
                      </Card>
                    </Col>
                  ))}
                </Row>
              </div>
            ))}

            <div style={{ marginTop: 24, padding: 16, background: '#f6ffed', borderRadius: 8 }}>
              <Space size="large">
                <span>已选择：<strong>{selectedProducts.length}</strong> 款产品</span>
                <span>预计总价：<strong style={{ color: '#f5222d', fontSize: 18 }}>¥{selectedProducts.reduce((sum, p) => sum + p.price * p.quantity, 0)}</strong></span>
              </Space>
            </div>

            <Space style={{ marginTop: 24 }}>
              <Button onClick={handleBack}>返回</Button>
              <Button type="primary" onClick={handleContinue} disabled={selectedProducts.length === 0}>
                生成采购方案
              </Button>
            </Space>
          </>
        ) : (
          <EmptyState description="暂无推荐产品" />
        )}
      </Card>

      <Drawer
        title={compareResult ? `比价结果：${compareResult.productName}` : '正在比价...'}
        placement="right"
        width={480}
        open={compareDrawerOpen}
        onClose={() => setCompareDrawerOpen(false)}
      >
        {compareLoading ? (
          <Spin tip="正在搜索各平台价格..." style={{ display: 'block', marginTop: 120 }} />
        ) : compareResult ? (
          <div>
            {compareResult.prices.length === 0 ? (
              <Alert message="未找到价格信息" type="warning" showIcon />
            ) : (
              <>
                {compareResult.bestPick && (
                  <Alert
                    type="success"
                    showIcon
                    message={`最优选择：${compareResult.bestPick.supplierName}`}
                    description={`${compareResult.bestPick.priceDisplay} ${compareResult.bestPick.platform || ''} ${compareResult.bestPick.notes || ''}`}
                    style={{ marginBottom: 16 }}
                  />
                )}
                <List
                  dataSource={compareResult.prices}
                  renderItem={(item, index) => (
                    <List.Item
                      extra={
                        <span style={{ fontWeight: 'bold', color: '#f5222d', fontSize: 16 }}>
                          {item.priceDisplay}
                        </span>
                      }
                    >
                      <List.Item.Meta
                        title={
                          <Space>
                            <Tag color={item.source === 'internal' ? 'blue' : 'orange'}>
                              {item.source === 'internal' ? '内部库' : item.platform || '电商'}
                            </Tag>
                            <span>{item.supplierName}</span>
                          </Space>
                        }
                        description={
                          <div style={{ fontSize: 12, color: '#666' }}>
                            <div>{item.productName}</div>
                            {item.notes && <div>{item.notes}</div>}
                            {item.deliveryFrom && <span>发货: {item.deliveryFrom} </span>}
                            {item.freeShipping && <Tag color="green" style={{ fontSize: 10 }}>包邮</Tag>}
                            {item.moq && <span> 起订: {item.moq}</span>}
                            {item.url && (
                              <div>
                                <a href={item.url} target="_blank" rel="noopener noreferrer" style={{ fontSize: 11 }}>
                                  查看商品 →
                                </a>
                              </div>
                            )}
                          </div>
                        }
                      />
                      {index === 0 && compareResult.bestPick && (
                        <Tag color="gold" style={{ position: 'absolute', top: 0, right: 0 }}>最优</Tag>
                      )}
                    </List.Item>
                  )}
                />
                <div style={{ marginTop: 16, color: '#999', fontSize: 12 }}>
                  内部库 {compareResult.internalCount} 条 + 联网 {compareResult.webCount} 条
                </div>
              </>
            )}
          </div>
        ) : (
          <Alert message="比价查询失败，请重试" type="error" showIcon />
        )}
      </Drawer>
    </div>
  )
}

export default ProductRecommendPage

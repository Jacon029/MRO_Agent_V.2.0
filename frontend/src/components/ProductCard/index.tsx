import { Card, Tag, Typography, Checkbox, InputNumber, Button, Space } from 'antd'
import { formatCurrency } from '@/utils/format'
import { categoryLabels } from '@/constants'
import type { RecommendedProduct } from '@/services/types'

const { Paragraph, Text, Title } = Typography

interface ProductCardProps {
  product: RecommendedProduct
  selected: boolean
  quantity: number
  onSelect: (productId: string, checked: boolean) => void
  onQuantityChange: (productId: string, quantity: number) => void
  onCompare: (productName: string, category: string) => void
}

const ProductCard: React.FC<ProductCardProps> = ({
  product,
  selected,
  quantity,
  onSelect,
  onQuantityChange,
  onCompare,
}) => {
  return (
    <Card
      hoverable
      style={{
        background: 'var(--bg-card)',
        backdropFilter: 'blur(var(--glass-blur))',
        WebkitBackdropFilter: 'blur(var(--glass-blur))',
        borderColor: selected ? 'var(--color-primary)' : 'var(--glass-border)',
        borderWidth: selected ? 2 : 1,
        boxShadow: selected ? '0 0 0 2px var(--color-primary)' : 'var(--glass-shadow)',
        transition: 'all 0.3s ease',
      }}
      styles={{
        body: {
          transition: 'background-color 0.3s ease',
        },
      }}
      cover={
        <div style={{
          padding: 16,
          textAlign: 'center',
          background: 'linear-gradient(135deg, rgba(99,102,241,0.04), rgba(139,92,246,0.02))',
          borderBottom: '1px solid var(--glass-border)',
        }}>
          <Tag color="cyan" style={{ fontSize: 12 }}>
            {categoryLabels[product.category] || product.category}
          </Tag>
          <Title level={5} style={{ margin: '8px 0', color: 'inherit' }}>
            {product.name}
          </Title>
          <div style={{ marginTop: 8 }}>
            <Text style={{
              fontSize: 20,
              fontWeight: 700,
              color: 'var(--color-error)',
            }}>
              {formatCurrency(product.price)}
            </Text>
          </div>
        </div>
      }
      actions={[
        <Checkbox
          key="select"
          checked={selected}
          onChange={(e) => onSelect(product.id, e.target.checked)}
          style={{ transition: 'color 0.3s ease' }}
        >
          选择
        </Checkbox>,
        <Button
          key="compare"
          type="link"
          size="small"
          onClick={() => onCompare(product.name, product.category)}
        >
          比价
        </Button>,
      ]}
    >
      <Paragraph
        type="secondary"
        ellipsis={{ rows: 2 }}
        style={{ marginBottom: 12, fontSize: 13 }}
      >
        {product.description}
      </Paragraph>

      <div style={{ marginBottom: 8 }}>
        <Text type="secondary" style={{ fontSize: 12 }}>供应商：</Text>
        <Text style={{ fontSize: 13 }}>{product.supplier?.name || '-'}</Text>
        {product.supplier?.rating && (
          <Tag color="gold" style={{ marginLeft: 6, fontSize: 11 }}>
            ⭐ {product.supplier.rating}
          </Tag>
        )}
      </div>

      {product.certifications && product.certifications.length > 0 && (
        <div style={{ marginBottom: 8 }}>
          {product.certifications.map((cert) => (
            <Tag key={cert} color="green" style={{ marginBottom: 4, fontSize: 11 }}>
              {cert}
            </Tag>
          ))}
        </div>
      )}

      {product.matchReasons && product.matchReasons.length > 0 && (
        <div style={{ marginBottom: 8 }}>
          {product.matchReasons.map((reason, index) => (
            <Tag key={index} color="blue" style={{ marginBottom: 4, fontSize: 11 }}>
              {reason}
            </Tag>
          ))}
        </div>
      )}

      {selected && (
        <div style={{
          marginTop: 12,
          paddingTop: 12,
          borderTop: '1px solid var(--glass-border)',
        }}>
          <Space>
            <Text style={{ fontSize: 13 }}>数量：</Text>
            <InputNumber
              min={1}
              max={9999}
              value={quantity}
              onChange={(value) => onQuantityChange(product.id, value || 1)}
              size="small"
              style={{ width: 80 }}
            />
          </Space>
        </div>
      )}
    </Card>
  )
}

export default ProductCard

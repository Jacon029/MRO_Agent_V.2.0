import type { Supplier, ProductCategory, ComplianceStatus } from './supplier'

export interface Product {
  id: string
  name: string
  category: ProductCategory
  specifications: Record<string, string>
  certifications: string[]
  price: number
  supplier: Supplier
  complianceStatus?: ComplianceStatus
  description?: string
  imageUrl?: string
  brand?: string
  model?: string
  applicableScenes?: string[]
  notApplicableScenes?: string[]
  /** 库存数量 */
  stock?: number
  /** 交货周期（天） */
  deliveryDays?: number
  /** 最小起订量 */
  minOrderQuantity?: number
  /** 适用场景标签（scene id 列表，供规则引擎 scene 维度判定） */
  sceneTags?: string[]
}

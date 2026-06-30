import type { ProductCategory, SceneType } from './requirement'
import type { Supplier } from './supplier'
import type { ComplianceStatus } from './compliance'

export interface ProposalProduct {
  productId: string
  productName: string
  category: ProductCategory
  quantity: number
  unitPrice: number
  totalPrice: number
  supplier: Supplier
  complianceStatus: ComplianceStatus
}

export interface Proposal {
  id: string
  requirementId?: string
  scene: SceneType
  products: ProposalProduct[]
  totalAmount: number
  complianceRate: number
  createdAt: string
}

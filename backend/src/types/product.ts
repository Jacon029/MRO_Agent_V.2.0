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
}

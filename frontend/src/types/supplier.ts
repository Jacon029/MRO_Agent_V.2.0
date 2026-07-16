export interface Supplier {
  id: string
  name: string
  certifications: string[]
  rating: number
  mainCategories: ProductCategory[]
  contact?: {
    phone?: string
    email?: string
    address?: string
  }
}

export type ComplianceStatus = 'pass' | 'warning' | 'fail' | 'suspended'

export type ProductCategory = 'gloves' | 'helmet' | 'shoes' | 'clothing' | 'accessories'

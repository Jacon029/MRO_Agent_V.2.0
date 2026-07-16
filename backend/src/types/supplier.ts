// ComplianceStatus 单一来源在 types/compliance.ts，此处 re-export 以兼容既有引用
export type { ComplianceStatus } from './compliance'

export interface Supplier {
  id: string
  name: string
  certifications: string[]
  rating: number
  mainCategories: ProductCategory[]
  /** 可配送区域（如 ['华东','华北']） */
  deliveryRegions: string[]
  /** 平均交货周期（天） */
  leadTimeDays: number
  /** 最小起订金额（元） */
  minOrderAmount: number
  contact?: {
    phone?: string
    email?: string
    address?: string
  }
}

export type ProductCategory = 'gloves' | 'helmet' | 'shoes' | 'clothing' | 'accessories'

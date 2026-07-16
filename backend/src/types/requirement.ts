// SceneType 单一来源在 types/compliance.ts，此处引用并保持对外导出一致
import type { SceneType } from './compliance'
export type { SceneType }

export type ProductCategory = 'gloves' | 'helmet' | 'shoes' | 'clothing' | 'accessories'

export interface RequirementProduct {
  category: ProductCategory
  name: string
  quantity: number
  specifications?: Record<string, string>
}

export interface ParsedRequirement {
  id: string
  rawInput: string
  scene: SceneType
  products: RequirementProduct[]
  budget?: number
  createdAt: string
}

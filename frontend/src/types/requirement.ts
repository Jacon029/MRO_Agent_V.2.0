export type SceneType = 'construction' | 'welding'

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

export type SceneType = 'construction' | 'welding'

export type ProductCategory = 'gloves' | 'helmet' | 'shoes' | 'clothing' | 'accessories'

/** 数量来源：explicit=用户明确指定, inferred=系统推断, fallback=降级提取, unknown=无法确定 */
export type QuantitySource = 'explicit' | 'inferred' | 'fallback' | 'unknown'

export interface RequirementProduct {
  category: ProductCategory
  name: string
  quantity: number
  specifications?: Record<string, string>
  /** 数量来源方式 */
  quantitySource?: QuantitySource
  /** 推断依据说明（inferred 时填写） */
  quantityInferenceReason?: string
  /** 用户是否已确认该数量 */
  quantityConfirmed?: boolean
}

export interface ParsedRequirement {
  id: string
  rawInput: string
  scene: SceneType
  products: RequirementProduct[]
  budget?: number
  createdAt: string
}

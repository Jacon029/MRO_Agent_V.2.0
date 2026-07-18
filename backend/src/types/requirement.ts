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
  /**
   * 需求来源标识（P1 修复，mvp-assessment.md 3.1 节）：
   * - 'ai'       AI 分析成功
   * - 'fallback' AI 失败降级到关键词匹配
   *
   * 前端和审计层可据此显示降级提示，避免 AI 静默降级误导用户。
   */
  source: 'ai' | 'fallback'
  createdAt: string
}

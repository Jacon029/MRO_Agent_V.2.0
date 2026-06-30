import type { ProductCategory } from './requirement'

export type RiskLevel = 'low' | 'medium' | 'high'
export type ComplianceStatus = 'pass' | 'warning' | 'fail'
export type SceneType = 'construction' | 'welding'
export type RuleLevel = 'required' | 'suggestion'

export interface ComplianceRule {
  id: string
  name: string
  category: ProductCategory
  standard: string
  description: string
  isRequired: boolean
}

export interface ComplianceCheckItem {
  ruleId: string
  ruleName: string
  standard: string
  status: ComplianceStatus
  message: string
  level: RuleLevel
}

export interface ComplianceResult {
  productId: string
  productName: string
  category: ProductCategory
  status: ComplianceStatus
  checks: ComplianceCheckItem[]
  suggestions: string[]
}

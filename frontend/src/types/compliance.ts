import type { ProductCategory } from './requirement'

export type RiskLevel = 'low' | 'medium' | 'high'
export type ComplianceStatus = 'pass' | 'warning' | 'fail' | 'suspended'
export type SceneType = 'construction' | 'welding'
export type RuleLevel = 'required' | 'suggestion'

/** 合规判定层级（方向2/3）：硬规则 / 场景适配 / AI */
export type ComplianceLayer = 'hard_rule' | 'scene' | 'ai'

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
  /** 判定层（方向2）：hard_rule / scene / ai */
  layer?: ComplianceLayer
  /** 置信度 0~1（方向2）：L1/L2 固定 1.0，L3 取 AI 值，suspended 记原值 */
  confidence?: number
}

export interface ComplianceResult {
  productId: string
  productName: string
  category: ProductCategory
  status: ComplianceStatus
  checks: ComplianceCheckItem[]
  suggestions: string[]
  /** 整体置信度 0~1（方向2）：非 suspended 记 1.0，suspended 记 L3 置信度或 0 */
  confidence?: number
}

/** 审核队列项（方向3）：status='suspended' 且 resolved=0 的合规结论 */
export interface ReviewQueueItem {
  checkLogId: string
  productId: string
  productName: string
  ruleId: string
  ruleName: string
  message?: string
  /** 判定层 */
  layer: ComplianceLayer
  /** 置信度 0~1 */
  confidence: number
  /** 挂起发起方（system / reviewer id） */
  suspendedBy: string
}

export type ResolveDecision = 'approve' | 'reject'

export interface ResolveReviewRequest {
  checkLogId: string
  decision: ResolveDecision
  resolvedBy: string
  resolveNote?: string
}

export interface ResolveReviewResponse {
  checkLogId: string
  status: ComplianceStatus
}

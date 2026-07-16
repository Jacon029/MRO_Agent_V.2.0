import type { ProductCategory } from './requirement'

// ============================================
// 裁决状态（前后端共享单一来源，含 'suspended'）
// ============================================

/** 合规裁决状态：pass=通过 / warning=警示 / fail=不合规 / suspended=待人工确认挂起 */
export type ComplianceStatus = 'pass' | 'warning' | 'fail' | 'suspended'

/**
 * 场景标识（方向1）。
 * 原版仅 'construction' | 'welding'，为支持 6 场景扩展，放开为 string。
 * 单一来源在本文件，requirement.ts / api.ts 等从此引用。
 */
export type SceneType = string

export type RiskLevel = 'low' | 'medium' | 'high'
export type RuleLevel = 'required' | 'suggestion'

// ============================================
// 方向2：规则 operator 与层级
// ============================================

/**
 * 规则操作符（T08 规则引擎分派依据）。
 * - contains / notContains：目标值集合是否包含（或不包含）requiredValue
 * - in：requiredValue 为逗号分隔枚举，目标值命中任一即满足
 * - eq / gte / lte：相等 / 大于等于 / 小于等于（数值或字符串）
 * - matches：requiredValue 为正则，目标值通过正则测试
 */
export type RuleOperator = 'contains' | 'notContains' | 'in' | 'eq' | 'gte' | 'lte' | 'matches'

/**
 * 规则类型：决定从产品哪个维度取值参与 operator 判定。
 */
export type RuleType =
  | 'certification'  // 认证维度（product.certifications）
  | 'material'       // 材质维度（product.specifications.material 或所有规格值）
  | 'specification'  // 规格维度（product.specifications 全部值）
  | 'brand'          // 品牌维度（product.brand）
  | 'price'          // 价格维度（product.price 数值）
  | 'scene'          // 场景维度（product.sceneTags / applicableScenes）
  | 'category'       // 品类维度（product.category）

/**
 * 合规校验主导层（方向2 三层架构）。
 * - hard_rule：L1 硬规则（确定性，confidence=1.0）
 * - scene：L2 场景适配（确定性，confidence=1.0）
 * - ai：L3 AI 补充校验（置信度取 AI 返回值）
 */
export type ComplianceLayer = 'hard_rule' | 'scene' | 'ai'

/**
 * 触发方（方向3 审计留痕）。
 */
export type TriggeredBy = 'rule' | 'ai' | 'human'

// ============================================
// 场景定义
// ============================================

export interface Scene {
  id: string
  name: string
  label: string
  description?: string
  keywords: string[]
  requiredPPE: string[]
}

// ============================================
// 合规规则
// ============================================

export interface ComplianceRule {
  id: string
  name: string
  category: ProductCategory
  standard: string
  description: string
  isRequired: boolean
  /** 适用场景；为空表示全场景生效 */
  scene: string
  /** 判定维度（决定从产品哪个字段取值） */
  ruleType: RuleType
  /** operator 的右操作数（期望值） */
  requiredValue: string
  /** 比较操作符（T08 引擎分派） */
  operator: RuleOperator
}

// ============================================
// 合规检查结果
// ============================================

export interface ComplianceCheckItem {
  ruleId: string
  ruleName: string
  standard: string
  status: ComplianceStatus
  message: string
  level: RuleLevel
  /** 置信度 0~1；L1/L2 确定性层固定 1.0，L3 取 AI 返回值（T02 起必填，支撑审计留痕） */
  confidence: number
  /** 主导层（T02 起必填：hard_rule / scene / ai） */
  layer: ComplianceLayer
}

export interface ComplianceResult {
  productId: string
  productName: string
  category: ProductCategory
  status: ComplianceStatus
  checks: ComplianceCheckItem[]
  suggestions: string[]
  /** 整体置信度 0~1（L1/L2 确定性为 1.0，含 L3 时取 L3 置信度） */
  confidence: number
}

// ============================================
// 合规审计日志（方向3：信任三件套）
// ============================================

/**
 * 写入 compliance_check_logs 的参数。
 * 审计列全量，suspended 时由调用方置 suspendedBy，resolved 默认 0。
 */
export interface LogComplianceCheckParams {
  productId: string
  scene: string
  status: ComplianceStatus
  checks: ComplianceCheckItem[]
  suggestions: string[]
  /** 0~1，非 suspended 记 1.0，suspended 记 L3 置信度或 0 */
  confidence: number
  layer: ComplianceLayer
  triggeredBy: TriggeredBy
  /** 挂起发起方（system / reviewer id），非 suspended 为 null */
  suspendedBy?: string | null
  resolved?: boolean
  resolvedBy?: string | null
  resolvedAt?: string | null
  resolveNote?: string | null
}

/**
 * compliance_check_logs 行映射类型（含全部审计列）。
 */
export interface ComplianceCheckLog {
  id: string
  productId: string
  scene: string
  status: ComplianceStatus
  checks: ComplianceCheckItem[]
  suggestions: string[]
  confidence: number
  layer: ComplianceLayer
  triggeredBy: TriggeredBy
  suspendedBy: string | null
  resolved: boolean
  resolvedBy: string | null
  resolvedAt: string | null
  resolveNote: string | null
  createdAt: string
}

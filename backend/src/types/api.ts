import type { ParsedRequirement, ProductCategory } from './requirement'
import type { ComplianceResult, SceneType, ComplianceCheckLog } from './compliance'
import type { Proposal } from './proposal'
import type { Product } from './product'

export interface ApiResponse<T> {
  success: boolean
  data?: T
  error?: ApiError
  timestamp: string
}

export interface ApiError {
  code: string
  message: string
}

// ==================== Function Calling 类型 ====================

/**
 * 工具调用结果状态
 */
export interface ToolResult {
  toolName: string
  success: boolean
  data?: any
  error?: string
}

/**
 * 工具调用统计
 */
export interface ToolCallStats {
  success: number
  failed: number
}

/**
 * AI 响应（包含 Function Calling 状态）
 */
export interface AIResponse {
  content: string
  maxLoopExceeded: boolean
  toolCallStats: Record<string, ToolCallStats>
}

// ==================== 请求/响应类型 ====================

export interface AnalyzeRequirementRequest {
  rawInput: string
}

export interface AnalyzeRequirementResponse {
  requirement: ParsedRequirement
}

export interface CheckComplianceRequest {
  /** 仅传产品 id 列表，后端按 id 解析完整 Product 后执行三层裁决 */
  products: { id: string }[]
  scene: SceneType
}

export interface CheckComplianceResponse {
  results: ComplianceResult[]
}

// ==================== 方向3：审核队列 / 复核 ====================

/** 人工复核请求体 */
export interface ResolveComplianceRequest {
  checkLogId: string
  decision: 'approve' | 'reject'
  note: string
  reviewer: string
}

export interface ResolveComplianceResponse {
  checkLogId: string
  status: string
}

export interface ReviewQueueResponse {
  items: ComplianceCheckLog[]
}

export interface ProductRecommendRequest {
  categories: ProductCategory[]
  scene: SceneType
}

export interface RecommendedProduct extends Product {
  matchScore: number
  matchReasons: string[]
}

export interface ProductRecommendResponse {
  products: RecommendedProduct[]
}

export interface GenerateProposalRequest {
  products: { id: string; quantity: number }[]
  scene: SceneType
  requirementId?: string
}

export interface GenerateProposalResponse {
  proposal: Proposal
}

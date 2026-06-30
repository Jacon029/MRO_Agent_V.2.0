import type { ParsedRequirement } from '@/types/requirement'
import type { ComplianceResult, SceneType } from '@/types/compliance'
import type { Proposal } from '@/types/proposal'
import type { ProductCategory } from '@/types/requirement'
import type { Product } from '@/types/product'

export interface ApiResponse<T> {
  success: boolean
  data?: T
  error?: {
    code: string
    message: string
  }
  timestamp: string
}

export interface AnalyzeRequirementRequest {
  rawInput: string
}

export interface AnalyzeRequirementResponse {
  requirement: ParsedRequirement
}

export interface CheckComplianceRequest {
  products: { id: string; category: ProductCategory; name: string; quantity: number }[]
  scene: SceneType
}

export interface CheckComplianceResponse {
  results: ComplianceResult[]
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

export interface AgentChatRequest {
  message: string
  context?: {
    requirementId?: string
    scene?: SceneType
    [key: string]: any
  }
  options?: {
    stream?: boolean
    [key: string]: any
  }
}

export interface AgentToolCall {
  id: string
  /** 工具名称 */
  toolName: string
  /** 调用参数 */
  arguments: Record<string, any>
  /** 执行结果 */
  result?: any
  /** 是否成功 */
  success: boolean
  /** 错误信息 */
  error?: string
  /** 耗时 (ms) */
  duration?: number
  /** 时间戳 */
  timestamp: string
}

export interface AgentChatResponse {
  /** AI 响应文本 */
  response: string
  /** 工具调用记录 */
  toolCalls?: AgentToolCall[]
  /** 推理过程（AI 思考链） */
  reasoning?: string[]
  /** 会话 ID */
  sessionId: string
}

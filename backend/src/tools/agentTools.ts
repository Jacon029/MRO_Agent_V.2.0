/**
 * Agent 工具集 - 符合 OpenAI Function Calling 规范
 * 专门为 AI Agent 提供的工具函数定义
 * 工具定义统一从 toolDefinitions.ts 导入，避免重复定义
 */

import type { ProductCategory, SceneType } from '../types/requirement'
import type { ToolDefinition } from './toolDefinitions'
import {
  searchProductsTool,
  searchSuppliersTool,
  checkComplianceTool,
  recommendProductsTool,
  searchWebProductsTool,
  screenSuppliersTool
} from './toolDefinitions'

// 重新导出参数类型（保持向后兼容）
export type CheckComplianceParams = {
  products: Array<{
    productId: string
    name: string
    category: ProductCategory
  }>
  scene: SceneType
}

export type RecommendProductsParams = {
  categories: ProductCategory[]
  scene: SceneType
}

// 重新导出工具定义
export {
  searchProductsTool,
  searchSuppliersTool,
  checkComplianceTool,
  recommendProductsTool,
  searchWebProductsTool,
  screenSuppliersTool
}

/**
 * 所有 Agent 工具列表
 */
export const agentTools: ToolDefinition[] = [
  searchProductsTool,
  searchSuppliersTool,
  checkComplianceTool,
  recommendProductsTool,
  searchWebProductsTool,
  screenSuppliersTool
]

/**
 * Agent 工具名称常量
 */
export const AGENT_TOOL_NAMES = {
  SEARCH_PRODUCTS: 'search_products',
  SEARCH_SUPPLIERS: 'search_suppliers',
  CHECK_COMPLIANCE: 'check_compliance',
  RECOMMEND_PRODUCTS: 'recommend_products',
  SEARCH_WEB_PRODUCTS: 'search_web_products',
  SCREEN_SUPPLIERS: 'screen_suppliers'
} as const

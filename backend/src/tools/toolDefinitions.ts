/**
 * 工具函数定义 - 符合 OpenAI Function Calling 规范
 * 工具函数作为 AI 可调用的外部函数，供 chatWithTools 使用
 */

import type { ProductCategory, SceneType } from '../types/requirement'

/**
 * search_products 工具参数
 */
export interface SearchProductsParams {
  /** 产品品类 */
  category?: ProductCategory
  /** 应用场景 */
  scene?: SceneType
  /** 搜索关键词（产品名称、品牌等） */
  keyword?: string
  /** 返回数量限制，默认10，最多20 */
  limit?: number
}

/**
 * search_suppliers 工具参数
 */
export interface SearchSuppliersParams {
  /** 产品品类 */
  category?: ProductCategory
  /** 供应商名称关键词 */
  name?: string
  /** 返回数量限制，默认10，最多20 */
  limit?: number
}

/**
 * 工具定义 - 符合 OpenAI Function Calling 规范
 */
export interface ToolDefinition {
  type: 'function'
  function: {
    name: string
    description: string
    parameters: {
      type: 'object'
      properties: Record<string, any>
      required?: string[]
    }
  }
}

/**
 * 工具调用结果
 */
export interface ToolCallResult {
  toolName: string
  success: boolean
  data?: any
  error?: string
}

/**
 * search_products 工具定义
 */
export const searchProductsTool: ToolDefinition = {
  type: 'function',
  function: {
    name: 'search_products',
    description: '搜索产品信息。根据品类、场景、关键词等条件查询产品列表，返回匹配的产品详细信息（名称、价格、认证、供应商等）。',
    parameters: {
      type: 'object',
      properties: {
        category: {
          type: 'string',
          enum: ['gloves', 'helmet', 'shoes', 'clothing', 'accessories'],
          description: '产品品类，如 gloves(防护手套)、helmet(安全帽)、shoes(防护鞋)、clothing(防护服)、accessories(配件)'
        },
        scene: {
          type: 'string',
          enum: ['construction', 'welding'],
          description: '应用场景，construction(建筑工地/重体力作业) 或 welding(焊接/热加工作业)'
        },
        keyword: {
          type: 'string',
          description: '搜索关键词，用于匹配产品名称、品牌、规格等'
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 20,
          default: 10,
          description: '返回数量限制，默认10条，最多20条'
        }
      },
      required: []
    }
  }
}

/**
 * search_suppliers 工具定义
 */
export const searchSuppliersTool: ToolDefinition = {
  type: 'function',
  function: {
    name: 'search_suppliers',
    description: '搜索供应商信息。根据品类、名称等条件查询供应商列表，返回匹配的供应商详细信息（名称、评分、认证、联系方式等）。',
    parameters: {
      type: 'object',
      properties: {
        category: {
          type: 'string',
          enum: ['gloves', 'helmet', 'shoes', 'clothing', 'accessories'],
          description: '产品品类，筛选主要经营该品类的供应商'
        },
        name: {
          type: 'string',
          description: '供应商名称关键词，用于匹配供应商名称'
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 20,
          default: 10,
          description: '返回数量限制，默认10条，最多20条'
        }
      },
      required: []
    }
  }
}

/**
 * check_compliance 工具定义 - 合规校验
 */
export const checkComplianceTool: ToolDefinition = {
  type: 'function',
  function: {
    name: 'check_compliance',
    description: '检查产品是否符合特定场景的合规要求。根据提供的场景类型，验证产品是否具备必要的认证、标准符合性和安全要求，返回详细的合规评估结果。',
    parameters: {
      type: 'object',
      properties: {
        products: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              productId: { type: 'string', description: '产品ID' },
              name: { type: 'string', description: '产品名称' },
              category: { type: 'string', enum: ['gloves', 'helmet', 'shoes', 'clothing', 'accessories'], description: '产品品类' }
            },
            required: ['productId', 'name', 'category']
          },
          description: '待校验的产品列表'
        },
        scene: { type: 'string', enum: ['construction', 'welding'], description: '应用场景' }
      },
      required: ['products', 'scene']
    }
  }
}

/**
 * recommend_products 工具定义 - 产品推荐
 */
export const recommendProductsTool: ToolDefinition = {
  type: 'function',
  function: {
    name: 'recommend_products',
    description: '基于应用场景和品类推荐合适的产品。根据场景特点和品类需求，从产品库中筛选并推荐最合适的产品组合，返回推荐理由和产品列表。',
    parameters: {
      type: 'object',
      properties: {
        categories: {
          type: 'array',
          items: { type: 'string', enum: ['gloves', 'helmet', 'shoes', 'clothing', 'accessories'] },
          description: '需要推荐的产品品类列表，如 ["gloves", "helmet"]'
        },
        scene: { type: 'string', enum: ['construction', 'welding'], description: '应用场景' }
      },
      required: ['categories', 'scene']
    }
  }
}

/**
 * 所有工具定义列表
 */
export const tools: ToolDefinition[] = [
  searchProductsTool,
  searchSuppliersTool,
  checkComplianceTool,
  recommendProductsTool
]

/**
 * 工具名称常量
 */
export const TOOL_NAMES = {
  SEARCH_PRODUCTS: 'search_products',
  SEARCH_SUPPLIERS: 'search_suppliers',
  CHECK_COMPLIANCE: 'check_compliance',
  RECOMMEND_PRODUCTS: 'recommend_products'
} as const

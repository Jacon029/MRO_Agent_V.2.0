/**
 * MRO Agent 工具定义（阶段二步骤 2）。
 *
 * 职责：
 * - 定义 MRO 专属的 6 个 Agent 工具（符合 OpenAI Function Calling 规范）。
 * - 提供工具列表 + 名称常量供消费者 import。
 *
 * 步骤 2：合并原 tools/toolDefinitions.ts + tools/agentTools.ts 内容到此文件。
 * - 消除原 `tools` 与 `agentTools` 数组的重复定义（agentTools 改为 tools 别名）。
 * - 消除原 `TOOL_NAMES` 与 `AGENT_TOOL_NAMES` 常量的重复定义（AGENT_TOOL_NAMES 改为 TOOL_NAMES 别名）。
 * - 保留两个名称 export 以保持消费者兼容（只需改 import 路径，不需改 import 名称）。
 *
 * 依据：
 * - mvp-assessment.md 4.1 节：MRO 工具集中到 modules/mro/tools.ts。
 * - AGENTS.md 禁止无意义向后兼容：消除重复定义，但保留别名以降低消费者改动范围。
 */

import type { ProductCategory, SceneType } from '../../types/requirement'

// ============================================
// 工具参数类型
// ============================================

/** search_products 工具参数 */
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

/** search_suppliers 工具参数 */
export interface SearchSuppliersParams {
  /** 产品品类 */
  category?: ProductCategory
  /** 供应商名称关键词 */
  name?: string
  /** 返回数量限制，默认10，最多20 */
  limit?: number
}

/** search_web_products 工具参数（联网搜索电商平台的供应商/产品线索） */
export interface SearchWebProductsParams {
  /** 搜索关键词，如 "焊接手套 1688 厂家直销" */
  keyword: string
  /** 采购上下文，如 "建筑工地50人使用" */
  context?: string
  /** 返回数量限制，默认10，最多50 */
  limit?: number
}

/** screen_suppliers 工具参数（真实供应商筛选：推荐 + 三层合规 + 评分惩罚） */
export interface ScreenSuppliersParams {
  /** 需要筛选的产品品类列表 */
  categories: ProductCategory[]
  /** 应用场景 */
  scene: SceneType
  /** 返回候选数量限制，默认10，最多20 */
  limit?: number
}

/** 工具定义 - 符合 OpenAI Function Calling 规范 */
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

/** 工具调用结果 */
export interface ToolCallResult {
  toolName: string
  success: boolean
  data?: any
  error?: string
}

/** check_compliance 工具参数（保持原 agentTools.ts 的类型兼容） */
export type CheckComplianceParams = {
  products: Array<{
    productId: string
    name: string
    category: ProductCategory
  }>
  scene: SceneType
}

/** recommend_products 工具参数（保持原 agentTools.ts 的类型兼容） */
export type RecommendProductsParams = {
  categories: ProductCategory[]
  scene: SceneType
}

// ============================================
// 工具定义
// ============================================

/** search_products 工具定义 */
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

/** search_suppliers 工具定义 */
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

/** check_compliance 工具定义 - 合规校验 */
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

/** recommend_products 工具定义 - 产品推荐 */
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

/** search_web_products 工具定义 - 联网搜索 */
export const searchWebProductsTool: ToolDefinition = {
  type: 'function',
  function: {
    name: 'search_web_products',
    description: '联网搜索电商平台的供应商与产品价格信息（含 24h 缓存，同关键词不重复请求）。用于补充站内产品库之外的外部采购线索，如 1688/淘宝的厂家与报价。',
    parameters: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: '搜索关键词，如 "焊接手套 1688 厂家直销"' },
        context: { type: 'string', description: '采购上下文信息，如 "建筑工地50人使用"' },
        limit: { type: 'integer', minimum: 1, maximum: 50, default: 10, description: '返回数量限制，默认10条，最多50条' }
      },
      required: ['keyword']
    }
  }
}

/** screen_suppliers 工具定义 - 真实供应商筛选 */
export const screenSuppliersTool: ToolDefinition = {
  type: 'function',
  function: {
    name: 'screen_suppliers',
    description: '供应商筛选（真实逻辑）：依据场景与品类，先获取推荐产品（含5维评分），再逐件做三层合规校验，按合规结论用 adjustScoreByCompliance 惩罚或排除不合格项，产出排序后的候选供应商/产品清单。',
    parameters: {
      type: 'object',
      properties: {
        categories: {
          type: 'array',
          items: { type: 'string', enum: ['gloves', 'helmet', 'shoes', 'clothing', 'accessories'] },
          description: '需要筛选的产品品类列表，如 ["gloves", "helmet"]'
        },
        scene: { type: 'string', enum: ['construction', 'welding'], description: '应用场景' },
        limit: { type: 'integer', minimum: 1, maximum: 20, default: 10, description: '返回候选数量限制，默认10条' }
      },
      required: ['categories', 'scene']
    }
  }
}

// ============================================
// 工具列表 + 名称常量
// ============================================

/**
 * 所有 MRO Agent 工具列表。
 *
 * 步骤 2：合并原 `tools`（toolDefinitions.ts）与 `agentTools`（agentTools.ts）数组。
 * 两者内容完全相同，此处保留单一真源，`agentTools` 作为别名 export 保持消费者兼容。
 */
export const tools: ToolDefinition[] = [
  searchProductsTool,
  searchSuppliersTool,
  checkComplianceTool,
  recommendProductsTool,
  searchWebProductsTool,
  screenSuppliersTool
]

/** `agentTools` 为 `tools` 的别名，保持原 agentTools.ts 消费者兼容 */
export const agentTools: ToolDefinition[] = tools

/**
 * MRO Agent 工具名称常量。
 *
 * 步骤 2：合并原 `TOOL_NAMES`（toolDefinitions.ts）与 `AGENT_TOOL_NAMES`（agentTools.ts）。
 * 两者内容完全相同，此处保留单一真源，`AGENT_TOOL_NAMES` 作为别名 export 保持消费者兼容。
 */
export const TOOL_NAMES = {
  SEARCH_PRODUCTS: 'search_products',
  SEARCH_SUPPLIERS: 'search_suppliers',
  CHECK_COMPLIANCE: 'check_compliance',
  RECOMMEND_PRODUCTS: 'recommend_products',
  SEARCH_WEB_PRODUCTS: 'search_web_products',
  SCREEN_SUPPLIERS: 'screen_suppliers'
} as const

/** `AGENT_TOOL_NAMES` 为 `TOOL_NAMES` 的别名，保持原 agentTools.ts 消费者兼容 */
export const AGENT_TOOL_NAMES = TOOL_NAMES

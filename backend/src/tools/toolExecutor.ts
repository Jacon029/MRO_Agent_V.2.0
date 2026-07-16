/**
 * 工具执行器 - 执行 AI 调用的工具函数
 * 按数据库查询接口设计，当前用 Mock 数据实现，后续可无缝替换为真实数据库查询
 */

import type { SearchProductsParams, SearchSuppliersParams, ToolCallResult } from './toolDefinitions'
import type { ProductCategory, SceneType } from '../types/requirement'
import { getAllProducts, getAllSuppliers, getProductById } from '../db/database'
import type { Supplier } from '../types/supplier'
import type { Product } from '../types/product'
import { logger } from '../utils/logger'
import { complianceService } from '../services/complianceService'
import { productService } from '../services/productService'

/**
 * 有效的 category 枚举值
 */
const VALID_CATEGORIES: ProductCategory[] = ['gloves', 'helmet', 'shoes', 'clothing', 'accessories']

/**
 * 分页默认值和最大值
 */
const DEFAULT_LIMIT = 10
const MAX_LIMIT = 20

/**
 * 参数校验：验证 category 是否有效
 */
function validateCategory(category?: string): { valid: boolean; error?: string; normalized?: ProductCategory } {
  console.log('[toolExecutor] [validateCategory] Input:', category)
  if (category === undefined || category === null || category === '') {
    console.log('[toolExecutor] [validateCategory] Category is empty, allowing all')
    return { valid: true, normalized: undefined }
  }

  if (!VALID_CATEGORIES.includes(category as ProductCategory)) {
    const error = `category 参数无效，有效值: ${VALID_CATEGORIES.join(', ')}`
    console.error('[toolExecutor] [validateCategory] Invalid category:', category, '- error:', error)
    return { valid: false, error }
  }

  console.log('[toolExecutor] [validateCategory] Valid category:', category)
  return { valid: true, normalized: category as ProductCategory }
}

/**
 * 参数校验：验证 scene 是否有效
 */
function validateScene(scene?: string): { valid: boolean; error?: string; normalized?: SceneType } {
  console.log('[toolExecutor] [validateScene] Input:', scene)
  if (scene === undefined || scene === null || scene === '') {
    console.log('[toolExecutor] [validateScene] Scene is empty, allowing all')
    return { valid: true, normalized: undefined }
  }

  if (scene !== 'construction' && scene !== 'welding') {
    const error = `scene 参数无效，有效值: construction, welding`
    console.error('[toolExecutor] [validateScene] Invalid scene:', scene, '- error:', error)
    return { valid: false, error }
  }

  console.log('[toolExecutor] [validateScene] Valid scene:', scene)
  return { valid: true, normalized: scene as SceneType }
}

/**
 * 限制返回数量
 */
function applyLimit<T>(items: T[], limit?: number): T[] {
  const effectiveLimit = Math.min(
    Math.max(1, limit ?? DEFAULT_LIMIT),
    MAX_LIMIT
  )
  console.log('[toolExecutor] [applyLimit] Requested:', limit, '-> Effective:', effectiveLimit, '(default:', DEFAULT_LIMIT, ', max:', MAX_LIMIT, ')')
  return items.slice(0, effectiveLimit)
}

/**
 * 搜索产品
 * TODO: 后续替换为真实数据库查询
 *   return await productRepository.search(params)
 */
export async function searchProducts(params: SearchProductsParams): Promise<ToolCallResult> {
  const startTime = Date.now()
  console.log('[toolExecutor] [searchProducts] ===== START =====')
  console.log('[toolExecutor] [searchProducts] Input params:', JSON.stringify(params))

  try {
    const categoryValidation = validateCategory(params.category)
    if (!categoryValidation.valid) {
      console.error('[toolExecutor] [searchProducts] Category validation FAILED:', categoryValidation.error)
      return {
        toolName: 'search_products',
        success: false,
        error: categoryValidation.error
      }
    }

    const sceneValidation = validateScene(params.scene)
    if (!sceneValidation.valid) {
      console.error('[toolExecutor] [searchProducts] Scene validation FAILED:', sceneValidation.error)
      return {
        toolName: 'search_products',
        success: false,
        error: sceneValidation.error
      }
    }

    console.log('[toolExecutor] [searchProducts] Validation passed - category:', categoryValidation.normalized, ', scene:', sceneValidation.normalized)

    let filteredProducts = [...getAllProducts()]
    console.log('[toolExecutor] [searchProducts] Initial product count:', filteredProducts.length)

    if (categoryValidation.normalized) {
      filteredProducts = filteredProducts.filter(p => p.category === categoryValidation.normalized)
      console.log('[toolExecutor] [searchProducts] After category filter:', filteredProducts.length)
    }

    if (sceneValidation.normalized) {
      const sceneKeywords = sceneValidation.normalized === 'construction'
        ? ['建筑工地', '一般作业']
        : ['焊接', '热加工']
      console.log('[toolExecutor] [searchProducts] Scene keywords:', sceneKeywords)

      filteredProducts = filteredProducts.filter(p =>
        p.applicableScenes?.some(scene =>
          sceneKeywords.some(keyword => scene.includes(keyword))
        )
      )
      console.log('[toolExecutor] [searchProducts] After scene filter:', filteredProducts.length)
    }

    if (params.keyword) {
      const keyword = params.keyword.toLowerCase()
      console.log('[toolExecutor] [searchProducts] Keyword filter:', keyword)
      filteredProducts = filteredProducts.filter(p =>
        p.name.toLowerCase().includes(keyword) ||
        p.brand?.toLowerCase().includes(keyword) ||
        p.description?.toLowerCase().includes(keyword)
      )
      console.log('[toolExecutor] [searchProducts] After keyword filter:', filteredProducts.length)
    }

    console.log('[toolExecutor] [searchProducts] Sorting by certifications and supplier rating')
    filteredProducts.sort((a, b) => {
      if (a.certifications.length !== b.certifications.length) {
        return b.certifications.length - a.certifications.length
      }
      if ((a.supplier?.rating ?? 0) !== (b.supplier?.rating ?? 0)) {
        return (b.supplier?.rating ?? 0) - (a.supplier?.rating ?? 0)
      }
      return 0
    })

    const result = applyLimit(filteredProducts, params.limit ?? DEFAULT_LIMIT)
    console.log('[toolExecutor] [searchProducts] Paged result count:', result.length, '(total available:', filteredProducts.length, ')')

    const formattedResult = result.map(p => ({
      id: p.id,
      name: p.name,
      category: p.category,
      brand: p.brand,
      model: p.model,
      price: p.price,
      certifications: p.certifications,
      supplier: {
        id: p.supplier.id,
        name: p.supplier.name,
        rating: p.supplier.rating
      },
      applicableScenes: p.applicableScenes,
      description: p.description
    }))

    const duration = Date.now() - startTime
    console.log('[toolExecutor] [searchProducts] ===== END (success) ===== Duration:', duration, 'ms')

    return {
      toolName: 'search_products',
      success: true,
      data: {
        total: filteredProducts.length,
        returned: formattedResult.length,
        products: formattedResult
      }
    }
  } catch (error: any) {
    const duration = Date.now() - startTime
    console.error('[toolExecutor] [searchProducts] ===== END (error) ===== Duration:', duration, 'ms')
    console.error('[toolExecutor] [searchProducts] Exception:', error.message, error)
    return {
      toolName: 'search_products',
      success: false,
      error: error.message || '查询产品失败'
    }
  }
}

/**
 * 搜索供应商
 * TODO: 后续替换为真实数据库查询
 *   return await supplierRepository.search(params)
 */
export async function searchSuppliers(params: SearchSuppliersParams): Promise<ToolCallResult> {
  const startTime = Date.now()
  console.log('[toolExecutor] [searchSuppliers] ===== START =====')
  console.log('[toolExecutor] [searchSuppliers] Input params:', JSON.stringify(params))

  try {
    const categoryValidation = validateCategory(params.category)
    if (!categoryValidation.valid) {
      console.error('[toolExecutor] [searchSuppliers] Category validation FAILED:', categoryValidation.error)
      return {
        toolName: 'search_suppliers',
        success: false,
        error: categoryValidation.error
      }
    }

    console.log('[toolExecutor] [searchSuppliers] Validation passed - category:', categoryValidation.normalized)

    let filteredSuppliers = [...getAllSuppliers()]
    console.log('[toolExecutor] [searchSuppliers] Initial supplier count:', filteredSuppliers.length)

    if (categoryValidation.normalized) {
      filteredSuppliers = filteredSuppliers.filter(s =>
        s.mainCategories.includes(categoryValidation.normalized!)
      )
      console.log('[toolExecutor] [searchSuppliers] After category filter:', filteredSuppliers.length)
    }

    if (params.name) {
      const nameKeyword = params.name.toLowerCase()
      console.log('[toolExecutor] [searchSuppliers] Name keyword filter:', nameKeyword)
      filteredSuppliers = filteredSuppliers.filter(s =>
        s.name.toLowerCase().includes(nameKeyword)
      )
      console.log('[toolExecutor] [searchSuppliers] After name filter:', filteredSuppliers.length)
    }

    console.log('[toolExecutor] [searchSuppliers] Sorting by rating (descending)')
    filteredSuppliers.sort((a, b) => b.rating - a.rating)

    const result = applyLimit(filteredSuppliers, params.limit ?? DEFAULT_LIMIT)
    console.log('[toolExecutor] [searchSuppliers] Paged result count:', result.length, '(total available:', filteredSuppliers.length, ')')

    const formattedResult = result.map((s: Supplier) => ({
      id: s.id,
      name: s.name,
      rating: s.rating,
      certifications: s.certifications,
      mainCategories: s.mainCategories,
      contact: s.contact
    }))

    const duration = Date.now() - startTime
    console.log('[toolExecutor] [searchSuppliers] ===== END (success) ===== Duration:', duration, 'ms')

    return {
      toolName: 'search_suppliers',
      success: true,
      data: {
        total: filteredSuppliers.length,
        returned: formattedResult.length,
        suppliers: formattedResult
      }
    }
  } catch (error: any) {
    const duration = Date.now() - startTime
    console.error('[toolExecutor] [searchSuppliers] ===== END (error) ===== Duration:', duration, 'ms')
    console.error('[toolExecutor] [searchSuppliers] Exception:', error.message, error)
    return {
      toolName: 'search_suppliers',
      success: false,
      error: error.message || '查询供应商失败'
    }
  }
}

/**
 * check_compliance 工具 — 调用合规服务
 */
async function checkCompliance(params: {
  products: Array<{ productId: string; name: string; category: ProductCategory }>
  scene: SceneType
}): Promise<ToolCallResult> {
  const startTime = Date.now()
  console.log('[toolExecutor] [checkCompliance] ===== START =====')
  console.log('[toolExecutor] [checkCompliance] Input:', JSON.stringify(params))

  try {
    // 按 productId 解析完整 Product 对象（checkProducts 需要完整产品字段）
    const fullProducts = params.products
      .map(p => getProductById(p.productId))
      .filter((p): p is Product => p !== null)

    const results = await complianceService.checkProducts(fullProducts, params.scene)

    const duration = Date.now() - startTime
    console.log('[toolExecutor] [checkCompliance] ===== END (success) ===== Duration:', duration, 'ms')

    return {
      toolName: 'check_compliance',
      success: true,
      data: { results, total: results.length }
    }
  } catch (error: any) {
    const duration = Date.now() - startTime
    console.error('[toolExecutor] [checkCompliance] ===== END (error) ===== Duration:', duration, 'ms')
    console.error('[toolExecutor] [checkCompliance] Exception:', error.message)
    return {
      toolName: 'check_compliance',
      success: false,
      error: error.message || '合规校验失败'
    }
  }
}

/**
 * recommend_products 工具 — 调用产品推荐服务
 */
async function recommendProducts(params: {
  categories: ProductCategory[]
  scene: SceneType
}): Promise<ToolCallResult> {
  const startTime = Date.now()
  console.log('[toolExecutor] [recommendProducts] ===== START =====')
  console.log('[toolExecutor] [recommendProducts] Input:', JSON.stringify(params))

  try {
    const recommendations = await productService.getRecommendedProducts(params.categories, params.scene)

    const duration = Date.now() - startTime
    console.log('[toolExecutor] [recommendProducts] ===== END (success) ===== Duration:', duration, 'ms')

    return {
      toolName: 'recommend_products',
      success: true,
      data: {
        recommendations: recommendations.map(p => ({
          id: p.id,
          name: p.name,
          category: p.category,
          price: p.price,
          brand: p.brand,
          matchScore: p.matchScore,
          matchReasons: p.matchReasons,
          certifications: p.certifications,
          supplier: p.supplier ? { id: p.supplier.id, name: p.supplier.name, rating: p.supplier.rating } : null
        })),
        total: recommendations.length
      }
    }
  } catch (error: any) {
    const duration = Date.now() - startTime
    console.error('[toolExecutor] [recommendProducts] ===== END (error) ===== Duration:', duration, 'ms')
    console.error('[toolExecutor] [recommendProducts] Exception:', error.message)
    return {
      toolName: 'recommend_products',
      success: false,
      error: error.message || '产品推荐失败'
    }
  }
}

/**
 * 工具执行器映射
 */
export const toolExecutor = {
  search_products: searchProducts,
  search_suppliers: searchSuppliers,
  check_compliance: checkCompliance,
  recommend_products: recommendProducts
}

/**
 * 执行工具调用
 */
export async function executeTool(
  toolName: string,
  params: Record<string, any>
): Promise<ToolCallResult> {
  const startTime = Date.now()
  const executor = toolExecutor[toolName as keyof typeof toolExecutor]
  if (!executor) {
    logger.error('未知工具调用', { toolName, params })
    return {
      toolName,
      success: false,
      error: `未知工具: ${toolName}`
    }
  }

  const result = await executor(params as any)
  const duration = Date.now() - startTime

  logger.tool(`${toolName} 执行`, {
    toolName,
    params,
    success: result.success,
    error: result.error,
    resultSummary: result.success
      ? JSON.stringify(result).substring(0, 500)
      : undefined,
    duration
  })

  return result
}

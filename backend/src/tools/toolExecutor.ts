/**
 * 工具执行器 - 执行 AI 调用的工具函数
 * 按数据库查询接口设计，当前用 Mock 数据实现，后续可无缝替换为真实数据库查询
 */

import type { SearchProductsParams, SearchSuppliersParams, SearchWebProductsParams, ScreenSuppliersParams, ToolCallResult } from './toolDefinitions'
import type { ProductCategory, SceneType } from '../types/requirement'
import { getDb } from '../db/database'
import { ProductRepository } from '../repositories/productRepository'
import { SupplierRepository } from '../repositories/supplierRepository'
import { ToolCallLogRepository } from '../repositories/toolCallLogRepository'
import type { Supplier } from '../types/supplier'
import type { Product } from '../types/product'
import type { ToolCallLog } from '../types/agent'
import { logger } from '../utils/logger'
import { complianceService } from '../services/complianceService'
import { productService, adjustScoreByCompliance } from '../services/productService'
import { webSearchService } from '../services/webSearchService'

// ============================================
// 步骤 5 重构：模块级 Repository 实例（替代原 database.ts 的 CRUD 函数）
// toolExecutor 保持函数式导出，内部改用 Repository 访问数据；
// 步骤 6 将由 ServiceFactory 集中创建并注入。
// ============================================
const productRepo = new ProductRepository(getDb())
const supplierRepo = new SupplierRepository(getDb())
const toolCallLogRepo = new ToolCallLogRepository(getDb())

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
  logger.tool('validateCategory Input', { category })
  if (category === undefined || category === null || category === '') {
    logger.tool('validateCategory Category is empty, allowing all')
    return { valid: true, normalized: undefined }
  }

  if (!VALID_CATEGORIES.includes(category as ProductCategory)) {
    const error = `category 参数无效，有效值: ${VALID_CATEGORIES.join(', ')}`
    logger.error('validateCategory Invalid category', { category, error })
    return { valid: false, error }
  }

  logger.tool('validateCategory Valid category', { category })
  return { valid: true, normalized: category as ProductCategory }
}

/**
 * 参数校验：验证 scene 是否有效
 */
function validateScene(scene?: string): { valid: boolean; error?: string; normalized?: SceneType } {
  logger.tool('validateScene Input', { scene })
  if (scene === undefined || scene === null || scene === '') {
    logger.tool('validateScene Scene is empty, allowing all')
    return { valid: true, normalized: undefined }
  }

  if (scene !== 'construction' && scene !== 'welding') {
    const error = `scene 参数无效，有效值: construction, welding`
    logger.error('validateScene Invalid scene', { scene, error })
    return { valid: false, error }
  }

  logger.tool('validateScene Valid scene', { scene })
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
  logger.tool('applyLimit', { requested: limit, effective: effectiveLimit, default: DEFAULT_LIMIT, max: MAX_LIMIT })
  return items.slice(0, effectiveLimit)
}

/**
 * 搜索产品
 * TODO: 后续替换为真实数据库查询
 *   return await productRepository.search(params)
 */
export async function searchProducts(params: SearchProductsParams): Promise<ToolCallResult> {
  const startTime = Date.now()
  logger.tool('searchProducts START', { params })

  try {
    const categoryValidation = validateCategory(params.category)
    if (!categoryValidation.valid) {
      logger.error('searchProducts Category validation FAILED', { error: categoryValidation.error })
      return {
        toolName: 'search_products',
        success: false,
        error: categoryValidation.error
      }
    }

    const sceneValidation = validateScene(params.scene)
    if (!sceneValidation.valid) {
      logger.error('searchProducts Scene validation FAILED', { error: sceneValidation.error })
      return {
        toolName: 'search_products',
        success: false,
        error: sceneValidation.error
      }
    }

    logger.tool('searchProducts Validation passed', { category: categoryValidation.normalized, scene: sceneValidation.normalized })

    let filteredProducts = [...productRepo.getAll()]
    logger.tool('searchProducts Initial product count', { count: filteredProducts.length })

    if (categoryValidation.normalized) {
      filteredProducts = filteredProducts.filter(p => p.category === categoryValidation.normalized)
      logger.tool('searchProducts After category filter', { count: filteredProducts.length })
    }

    if (sceneValidation.normalized) {
      const sceneKeywords = sceneValidation.normalized === 'construction'
        ? ['建筑工地', '一般作业']
        : ['焊接', '热加工']
      logger.tool('searchProducts Scene keywords', { sceneKeywords })

      filteredProducts = filteredProducts.filter(p =>
        p.applicableScenes?.some(scene =>
          sceneKeywords.some(keyword => scene.includes(keyword))
        )
      )
      logger.tool('searchProducts After scene filter', { count: filteredProducts.length })
    }

    if (params.keyword) {
      const keyword = params.keyword.toLowerCase()
      logger.tool('searchProducts Keyword filter', { keyword })
      filteredProducts = filteredProducts.filter(p =>
        p.name.toLowerCase().includes(keyword) ||
        p.brand?.toLowerCase().includes(keyword) ||
        p.description?.toLowerCase().includes(keyword)
      )
      logger.tool('searchProducts After keyword filter', { count: filteredProducts.length })
    }

    logger.tool('searchProducts Sorting by certifications and supplier rating')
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
    logger.tool('searchProducts Paged result', { count: result.length, totalAvailable: filteredProducts.length })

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
    logger.tool('searchProducts END (success)', { duration })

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
    logger.error('searchProducts END (error)', { duration, error: error.message, stack: error.stack })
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
  logger.tool('searchSuppliers START', { params })

  try {
    const categoryValidation = validateCategory(params.category)
    if (!categoryValidation.valid) {
      logger.error('searchSuppliers Category validation FAILED', { error: categoryValidation.error })
      return {
        toolName: 'search_suppliers',
        success: false,
        error: categoryValidation.error
      }
    }

    logger.tool('searchSuppliers Validation passed', { category: categoryValidation.normalized })

    let filteredSuppliers = [...supplierRepo.getAll()]
    logger.tool('searchSuppliers Initial supplier count', { count: filteredSuppliers.length })

    if (categoryValidation.normalized) {
      filteredSuppliers = filteredSuppliers.filter(s =>
        s.mainCategories.includes(categoryValidation.normalized!)
      )
      logger.tool('searchSuppliers After category filter', { count: filteredSuppliers.length })
    }

    if (params.name) {
      const nameKeyword = params.name.toLowerCase()
      logger.tool('searchSuppliers Name keyword filter', { nameKeyword })
      filteredSuppliers = filteredSuppliers.filter(s =>
        s.name.toLowerCase().includes(nameKeyword)
      )
      logger.tool('searchSuppliers After name filter', { count: filteredSuppliers.length })
    }

    logger.tool('searchSuppliers Sorting by rating (descending)')
    filteredSuppliers.sort((a, b) => b.rating - a.rating)

    const result = applyLimit(filteredSuppliers, params.limit ?? DEFAULT_LIMIT)
    logger.tool('searchSuppliers Paged result', { count: result.length, totalAvailable: filteredSuppliers.length })

    const formattedResult = result.map((s: Supplier) => ({
      id: s.id,
      name: s.name,
      rating: s.rating,
      certifications: s.certifications,
      mainCategories: s.mainCategories,
      contact: s.contact
    }))

    const duration = Date.now() - startTime
    logger.tool('searchSuppliers END (success)', { duration })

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
    logger.error('searchSuppliers END (error)', { duration, error: error.message, stack: error.stack })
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
  logger.tool('checkCompliance START', { params })

  try {
    // 按 productId 解析完整 Product 对象（checkProducts 需要完整产品字段）
    const fullProducts = params.products
      .map(p => productRepo.getById(p.productId))
      .filter((p): p is Product => p !== null)

    const results = await complianceService.checkProducts(fullProducts, params.scene)

    const duration = Date.now() - startTime
    logger.tool('checkCompliance END (success)', { duration })

    return {
      toolName: 'check_compliance',
      success: true,
      data: { results, total: results.length }
    }
  } catch (error: any) {
    const duration = Date.now() - startTime
    logger.error('checkCompliance END (error)', { duration, error: error.message })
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
  logger.tool('recommendProducts START', { params })

  try {
    const recommendations = await productService.getRecommendedProducts(params.categories, params.scene)

    const duration = Date.now() - startTime
    logger.tool('recommendProducts END (success)', { duration })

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
    logger.error('recommendProducts END (error)', { duration, error: error.message })
    return {
      toolName: 'recommend_products',
      success: false,
      error: error.message || '产品推荐失败'
    }
  }
}

/**
 * search_web_products 工具 — 联网搜索（带 24h 缓存）
 */
async function searchWebProducts(params: SearchWebProductsParams): Promise<ToolCallResult> {
  const startTime = Date.now()
  logger.tool('searchWebProducts START', { params })

  try {
    const result = await webSearchService.search(params.keyword, params.context)
    const limited = result.products.slice(0, params.limit ?? 10)
    const duration = Date.now() - startTime
    logger.tool('searchWebProducts END (success)', { duration, cacheHit: result.cacheHit })

    return {
      toolName: 'search_web_products',
      success: true,
      data: {
        products: limited,
        source: result.source,
        cacheHit: result.cacheHit ?? false,
        total: result.products.length
      }
    }
  } catch (error: any) {
    const duration = Date.now() - startTime
    logger.error('searchWebProducts END (error)', { duration, error: error.message })
    return {
      toolName: 'search_web_products',
      success: false,
      error: error.message || '联网搜索失败'
    }
  }
}

/**
 * screen_suppliers 工具 — 真实供应商筛选（方向2 收口）。
 *
 * 流程：getRecommendedProducts(品类, 场景) 取排序推荐 → 逐件三层合规校验
 * → 按 adjustScoreByCompliance 用合规结论惩罚/排除（fail 直接出局）→ 产出排序候选清单。
 */
async function screenSuppliers(params: ScreenSuppliersParams): Promise<ToolCallResult> {
  const startTime = Date.now()
  logger.tool('screenSuppliers START', { params })

  try {
    const recommendations = await productService.getRecommendedProducts(params.categories, params.scene)
    if (recommendations.length === 0) {
      return {
        toolName: 'screen_suppliers',
        success: true,
        data: { candidates: [], total: 0, excludedCount: 0, note: '无候选产品' }
      }
    }

    // 推荐结果已是完整 Product（extends Product），直接做三层合规校验
    const fullProducts = recommendations.map(r => ({ ...r })) as Product[]
    const complianceResults = await complianceService.checkProducts(fullProducts, params.scene)
    const statusById = new Map(complianceResults.map(c => [c.productId, c.status]))

    const candidates = recommendations.map(r => {
      const status = statusById.get(r.id) ?? 'pass'
      const adjustedScore = adjustScoreByCompliance(r.matchScore, status)
      return {
        id: r.id,
        name: r.name,
        category: r.category,
        price: r.price,
        brand: r.brand,
        matchScore: r.matchScore,
        adjustedScore,
        complianceStatus: status,
        matchReasons: r.matchReasons,
        certifications: r.certifications,
        supplier: r.supplier ? { id: r.supplier.id, name: r.supplier.name, rating: r.supplier.rating } : null,
        excluded: status === 'fail'
      }
    })

    // 排除 fail，按调整后评分降序
    const ranked = candidates
      .filter(c => !c.excluded)
      .sort((a, b) => b.adjustedScore - a.adjustedScore)
    const limited = ranked.slice(0, params.limit ?? 10)

    const duration = Date.now() - startTime
    logger.tool('screenSuppliers END (success)', { duration, candidates: limited.length })

    return {
      toolName: 'screen_suppliers',
      success: true,
      data: {
        candidates: limited,
        total: limited.length,
        excludedCount: candidates.filter(c => c.excluded).length
      }
    }
  } catch (error: any) {
    const duration = Date.now() - startTime
    logger.error('screenSuppliers END (error)', { duration, error: error.message })
    return {
      toolName: 'screen_suppliers',
      success: false,
      error: error.message || '供应商筛选失败'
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
  recommend_products: recommendProducts,
  search_web_products: searchWebProducts,
  screen_suppliers: screenSuppliers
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

/**
 * 生成审计日志 ID
 */
function genToolCallId(): string {
  return `tcl_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
}

/**
 * 带审计落库的工具执行包装（决策 3.3 信任三件套）。
 *
 * 在原有 `executeTool` 之上写入 `tool_call_logs`（输入摘要 / 输出 / 耗时 / success /
 * 失败原因），实现「每次工具调用必留痕」。AI 调用失败也照样记录（success=false）。
 *
 * Agent 主流程在 `aiService.chatWithTools` 的 toolExecutor 回调中使用本函数，
 * 从而把「谁、基于什么输入、调用了什么工具、得出什么结果」完整写入审计库，
 * 而不修改 `chatWithTools` 本身。
 *
 * @param toolName     工具名称
 * @param params       工具参数
 * @param triggeredBy  触发方语义：'ai'（Agent 内 AI 调用）/ 'rule' / 'human'
 * @returns            与原 executeTool 一致的 ToolCallResult
 */
export async function executeToolWithAudit(
  toolName: string,
  params: Record<string, any>,
  triggeredBy: 'rule' | 'ai' | 'human' = 'ai'
): Promise<ToolCallResult> {
  const startTime = Date.now()
  const inputSummary = JSON.stringify(params ?? {}).slice(0, 500)

  let result: ToolCallResult
  try {
    result = await executeTool(toolName, params)
  } catch (error: any) {
    const durationMs = Date.now() - startTime
    const failLog: ToolCallLog = {
      id: genToolCallId(),
      toolName,
      inputSummary,
      output: '',
      durationMs,
      success: false,
      error: error?.message || '工具执行异常',
      triggeredBy,
      createdAt: new Date().toISOString()
    }
    try {
      toolCallLogRepo.insert(failLog)
    } catch {
      // 审计写入失败不应影响主流程
    }
    return { toolName, success: false, error: failLog.error }
  }

  const durationMs = Date.now() - startTime
  const outputSummary = result.success
    ? JSON.stringify(result.data ?? '').slice(0, 1000)
    : (result.error || '')
  const log: ToolCallLog = {
    id: genToolCallId(),
    toolName,
    inputSummary,
    output: outputSummary,
    durationMs,
    success: result.success,
    error: result.success ? undefined : result.error,
    triggeredBy,
    createdAt: new Date().toISOString()
  }
  try {
    toolCallLogRepo.insert(log)
  } catch {
    // 审计写入失败不应影响主流程
  }

  return result
}

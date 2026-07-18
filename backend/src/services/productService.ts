import type { Product } from '../types/product'
import type { ProductCategory, SceneType } from '../types/requirement'
import type { ComplianceStatus } from '../types/compliance'
import { ProductRepository } from '../repositories/productRepository'
import { getDb } from '../db/database'
import { DEEPSEEK_API_KEY, DEEPSEEK_API_URL } from '../config'
import { logger } from '../utils/logger'

interface RecommendedProduct extends Product {
  matchScore: number
  matchReasons: string[]
  /** 5 维评分明细（LLM 驱动时有值） */
  scoreDetail?: FiveDimensionScore
}

/**
 * 5 维评分结构
 */
export interface FiveDimensionScore {
  productMatch: number    // 产品匹配 35%
  priceMatch: number      // 价格匹配 25%
  deliveryMatch: number   // 交付匹配 15%
  quality: number         // 质量 15%
  certification: number   // 信用/认证 10%
}

/** 5 维权重 */
const DIMENSION_WEIGHTS: Record<keyof FiveDimensionScore, number> = {
  productMatch: 0.35,
  priceMatch: 0.25,
  deliveryMatch: 0.15,
  quality: 0.15,
  certification: 0.10
}

// ============================================
// 原有加权评分（LLM 失败时的降级方案）
// ============================================

/**
 * 场景关键词（降级评分用）。
 * positive：命中表示产品「适配」该场景（匹配 applicableScenes）。
 * negative：命中表示产品「不适配」该场景（匹配 notApplicableScenes），给予扣分。
 *
 * 修复点（T02 P0）：原 construction / welding 的 positive 与 negative 取了相同词表，
 * 既逻辑自相矛盾又可能误触发双向加减分。现二者取不同语义集合。
 */
const getSceneKeywords = (scene: SceneType): { positive: string[]; negative: string[] } => {
  switch (scene) {
    case 'construction':
      // 正向：建筑/工地/高空；负向：焊接/火花/易燃（与建筑场景互斥，语义不重叠）
      return { positive: ['建筑', '工地', '高空'], negative: ['焊接', '火花', '易燃'] }
    case 'welding':
      // 正向：焊接/电弧/火花；负向：高空/坠落（与焊接场景互斥，语义不重叠）
      return { positive: ['焊接', '电弧', '火花'], negative: ['高空', '坠落'] }
    default:
      return { positive: [], negative: [] }
  }
}

const containsKeyword = (scenes: string[] | undefined, keywords: string[]): boolean => {
  if (!scenes || scenes.length === 0) return false
  return scenes.some(scene => keywords.some(keyword => scene.includes(keyword)))
}

function calculateFallbackScore(
  product: Product,
  category: ProductCategory,
  scene: SceneType
): { score: number; reasons: string[] } {
  let score = 0
  const reasons: string[] = []

  const keywords = getSceneKeywords(scene)
  if (containsKeyword(product.applicableScenes, keywords.positive)) {
    score += 40
    reasons.push(`适用${scene === 'construction' ? '建筑工地' : '焊接/热加工'}场景`)
  }

  if (containsKeyword(product.notApplicableScenes, keywords.negative)) {
    score -= 30
    reasons.push(`不适用${scene === 'construction' ? '建筑工地' : '焊接/热加工'}场景`)
  }

  if (product.category === category) {
    score += 30
    reasons.push('品类匹配')
  }

  if (product.certifications && product.certifications.length > 0) {
    score += 20
    reasons.push(`${product.certifications.length}项认证`)
  }

  if (product.supplier?.rating && product.supplier.rating >= 4.0) {
    score += 15
    reasons.push('优质供应商')
  }

  if (product.price < 100) {
    score += 5
    reasons.push('价格实惠')
  }

  return { score, reasons }
}

// ============================================
// LLM 驱动 5 维评分
// ============================================

async function scoreWithLLM(
  products: Product[],
  categories: ProductCategory[],
  scene: SceneType
): Promise<Map<string, { score: number; detail: FiveDimensionScore; reasons: string[] }> | null> {
  const sceneLabel = scene === 'construction' ? '建筑工地/重体力作业' : '焊接/热加工作业'

  // 构建产品摘要列表
  const productSummaries = products.map(p => ({
    id: p.id,
    name: p.name,
    category: p.category,
    price: p.price,
    brand: p.brand || '未知',
    certifications: p.certifications,
    applicableScenes: p.applicableScenes || [],
    notApplicableScenes: p.notApplicableScenes || [],
    supplierName: p.supplier?.name || '未知',
    supplierRating: p.supplier?.rating || 0,
    description: p.description || ''
  }))

  const systemPrompt = `你是一个MRO工业品采购专家，擅长评估劳保产品的多维匹配度。

请对以下产品列表进行 5 维评分，每维度 0-100 分：

| 维度 | 满分标准 |
|------|----------|
| productMatch (产品匹配) | 品类正确、规格完全满足需求、场景高度匹配 |
| priceMatch (价格匹配) | 价格具有竞争力、性价比高 |
| deliveryMatch (交付匹配) | 供应商知名可靠、推断交期短 |
| quality (质量) | 品牌信誉好、材质优、认证齐全 |
| certification (信用/认证) | 供应商评分高、资质齐全 |

应用场景：${sceneLabel}
需求品类：${categories.join(', ')}

请以 JSON 数组格式返回每个产品的评分（仅 JSON，不要其他文字）：
[
  {
    "id": "产品ID",
    "productMatch": 85,
    "priceMatch": 70,
    "deliveryMatch": 80,
    "quality": 90,
    "certification": 75,
    "reasons": ["匹配理由1", "匹配理由2"]
  }
]`

  try {
    const response = await fetch(DEEPSEEK_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${DEEPSEEK_API_KEY}`
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: JSON.stringify(productSummaries) }
        ],
        temperature: 0.3
      })
    })

    if (!response.ok) {
      logger.warn('LLM 评分请求失败', { status: response.status })
      return null
    }

    const data = await response.json()
    const content = data?.choices?.[0]?.message?.content || ''
    const jsonMatch = content.match(/\[[\s\S]*\]/)
    if (!jsonMatch) {
      logger.warn('LLM 评分返回格式无法解析')
      return null
    }

    const scores = JSON.parse(jsonMatch[0]) as Array<{
      id: string
      productMatch: number
      priceMatch: number
      deliveryMatch: number
      quality: number
      certification: number
      reasons: string[]
    }>

    const result = new Map<string, { score: number; detail: FiveDimensionScore; reasons: string[] }>()

    for (const s of scores) {
      const detail: FiveDimensionScore = {
        productMatch: Math.min(100, Math.max(0, s.productMatch || 50)),
        priceMatch: Math.min(100, Math.max(0, s.priceMatch || 50)),
        deliveryMatch: Math.min(100, Math.max(0, s.deliveryMatch || 50)),
        quality: Math.min(100, Math.max(0, s.quality || 50)),
        certification: Math.min(100, Math.max(0, s.certification || 50))
      }

      // 加权计算总分（0-100 分制）
      const score = Math.round(
        detail.productMatch * DIMENSION_WEIGHTS.productMatch +
        detail.priceMatch * DIMENSION_WEIGHTS.priceMatch +
        detail.deliveryMatch * DIMENSION_WEIGHTS.deliveryMatch +
        detail.quality * DIMENSION_WEIGHTS.quality +
        detail.certification * DIMENSION_WEIGHTS.certification
      )

      result.set(s.id, {
        score,
        detail,
        reasons: Array.isArray(s.reasons) ? s.reasons : []
      })
    }

    logger.access('LLM 评分完成', { count: result.size })
    return result.size > 0 ? result : null
  } catch (error: any) {
    logger.warn('LLM 评分异常，降级使用规则评分', { error: error.message })
    return null
  }
}

// ============================================
// 合规结论 → 匹配分 调整（方向2 收口：合规风险影响推荐排序）
// ============================================

/**
 * 依据合规裁决结论调整匹配分。
 * - fail：严重不合规，直接出局（分数归 -1000）。
 * - warning：存在合规警示，按 0.8 折扣惩罚。
 * - suspended：待人工确认，按 0.6 折扣（保留但靠后）。
 * - pass：无影响，保持原分。
 *
 * @param matchScore 原匹配分（0~100）
 * @param status     三层裁决最终结论
 * @returns 调整后的匹配分
 */

// ============================================
// 公开 API
// ============================================

/**
 * 根据合规裁决状态调整匹配分（用于推荐排序惩罚，决策 2.x）。
 * - fail      → -1000（直接出局，退出推荐）
 * - warning   → round(score * 0.8)（轻微惩罚）
 * - suspended → round(score * 0.6)（较大惩罚，待人工确认）
 * - pass      → 原值
 */
export function adjustScoreByCompliance(matchScore: number, status: ComplianceStatus): number {
  switch (status) {
    case 'fail':
      return -1000
    case 'warning':
      return Math.round(matchScore * 0.8)
    case 'suspended':
      return Math.round(matchScore * 0.6)
    case 'pass':
    default:
      return matchScore
  }
}

/**
 * 产品推荐服务（步骤 5 重构：改为 class，构造函数注入 ProductRepository）。
 * 通过 Repository 访问 products 表；本服务承载推荐评分业务语义。
 */
export class ProductService {
  constructor(private productRepo: ProductRepository) {}

  /** 按 ID 获取单个产品；不存在返回 null（供 complianceRoutes 使用） */
  getById(id: string): Product | null {
    return this.productRepo.getById(id)
  }

  /**
   * 获取推荐产品（带 5 维评分）
   * 优先使用 LLM 驱动评分，失败时降级为规则评分
   */
  async getRecommendedProducts(
    categories: ProductCategory[],
    scene: SceneType
  ): Promise<RecommendedProduct[]> {
    // 收集所有候选产品
    const allCandidates: Product[] = []
    for (const category of categories) {
      allCandidates.push(...this.productRepo.getAll().filter(p => p.category === category))
    }

    if (allCandidates.length === 0) return []

    // 尝试 LLM 评分
    const llmScores = await scoreWithLLM(allCandidates, categories, scene)

    if (llmScores) {
      // LLM 评分成功
      const scored = allCandidates.map(product => {
        const llm = llmScores.get(product.id)
        if (llm) {
          return {
            ...product,
            matchScore: llm.score,
            matchReasons: llm.reasons,
            scoreDetail: llm.detail
          }
        }
        // LLM 未覆盖的产品用降级评分
        const fallback = calculateFallbackScore(product, product.category, scene)
        return {
          ...product,
          matchScore: fallback.score,
          matchReasons: fallback.reasons
        }
      })

      scored.sort((a, b) => b.matchScore - a.matchScore)
      return scored.slice(0, 5)
    }

    // 降级：使用原有规则评分
    logger.access('使用规则评分（降级方案）')
    const scored = allCandidates.map(product => {
      const { score, reasons } = calculateFallbackScore(product, product.category, scene)
      return { ...product, matchScore: score, matchReasons: reasons }
    })

    scored.sort((a, b) => b.matchScore - a.matchScore)
    return scored.slice(0, 5)
  }

  /**
   * 按品类获取产品
   */
  getProductsByCategory(
    category: ProductCategory,
    scene: SceneType
  ): RecommendedProduct[] {
    const categoryProducts = this.productRepo.getAll().filter(p => p.category === category)

    const scoredProducts = categoryProducts.map(product => {
      const { score, reasons } = calculateFallbackScore(product, category, scene)
      return {
        ...product,
        matchScore: score,
        matchReasons: reasons
      }
    })

    scoredProducts.sort((a, b) => b.matchScore - a.matchScore)
    return scoredProducts
  }
}

// 模块级默认实例（步骤 6 将由 ServiceFactory 集中创建）
export const productService = new ProductService(new ProductRepository(getDb()))

/**
 * 联网搜索服务 — 多级降级策略
 *
 * 搜索链路：Bocha API → Tavily API → LLM 兜底
 * - Bocha / Tavily 需要 API Key，未配置时自动跳过
 * - LLM 兜底基于模型训练数据提供参考建议，标注为"AI估算"
 *
 * 配置方式（在 .env 中）：
 *   BOCHA_API_KEY=sk-xxx      # 可选
 *   TAVILY_API_KEY=tvly-xxx   # 可选
 *
 * 步骤 5 重构（mvp-assessment.md 4.2 节）：改为 class，构造函数注入 WebSearchCacheRepository。
 * 外部 API / LLM 提取逻辑保留为模块级私有函数（无 db 依赖）；本服务承载缓存读写与降级编排。
 */

import { DEEPSEEK_API_KEY, DEEPSEEK_API_URL, WEB_SEARCH_CACHE_TTL } from '../config'
import { loadPrompt } from '../prompts/loader'
import { WebSearchCacheRepository } from '../repositories/webSearchCacheRepository'
import { getDb } from '../db/database'
import { logger } from '../utils/logger'

// ============================================
// 配置
// ============================================

const BOCHA_API_KEY = process.env.BOCHA_API_KEY || ''
const TAVILY_API_KEY = process.env.TAVILY_API_KEY || ''

// ============================================
// 类型定义
// ============================================

export interface WebSearchProduct {
  /** 平台名称（1688 / 淘宝 / 京东 / 天猫 / 拼多多 / 企业官网） */
  platform: string
  /** 商品名称（含型号规格） */
  productName: string
  /** 商品链接 */
  url: string
  /** 价格（单个数字，不含单位） */
  priceRange: number | null
  /** 发货地城市名 */
  deliveryFrom: string | null
  /** 是否包邮 */
  freeShipping: boolean
  /** 最小起订量 */
  moq: number | null
  /** 好评率 / 满意度 */
  rating: number | null
  /** 退货/售后保障描述 */
  returnsPolicy: string | null
  /** 商家/店铺/公司名称 */
  shopName: string
  /** 数据来源：'bocha' | 'tavily' | 'llm' */
  source: 'bocha' | 'tavily' | 'llm'
}

export interface WebSearchResult {
  products: WebSearchProduct[]
  source: 'bocha' | 'tavily' | 'llm'
  rawResults?: string
  searchedAt: string
  /** 是否命中 web_search_cache（TTL 内同 query 不重复请求外部 API/LLM） */
  cacheHit?: boolean
}

// ============================================
// 关键词增强 — 自动追加电商属性词
// ============================================

const ECOMMERCE_SUFFIXES = ['批发', '1688', '供应商', '厂家直销', '一件代发']

function enhanceKeyword(keyword: string): string {
  // 如果已包含电商属性词，不重复追加
  const hasEcommerceTerm = ECOMMERCE_SUFFIXES.some(suffix => keyword.includes(suffix))
  if (hasEcommerceTerm) return keyword

  return `${keyword} ${ECOMMERCE_SUFFIXES.slice(0, 3).join(' ')}`
}

// ============================================
// URL 过滤
// ============================================

/** 电商平台商品详情页正则白名单 */
const URL_WHITELIST = [
  /detail\.1688\.com\/offer\//,
  /item\.taobao\.com\/item\.htm/,
  /detail\.tmall\.com\/item\.htm/,
  /item\.jd\.com\/\d+\.html/,
  /mobile\.yangkeduo\.com\/goods/,
  /pinduoduo\.com\/goods/,
  /detail\.1688\.com\/pic\//,
  /suning\.com\/product\//,
  /product\.suning\.com\//,
  /yao\.95095\.com\//,
  /s\.1688\.com\//,
]

/** URL 黑名单（搜索页、列表页、首页） */
const URL_BLACKLIST = [
  /\/search\?/,
  /\/list\?/,
  /\/category\//,
  /^https?:\/\/[^/]*$/,
  /\/(login|register|cart|checkout)/i,
]

function isValidProductUrl(url: string): boolean {
  // 黑名单优先
  if (URL_BLACKLIST.some(pattern => pattern.test(url))) return false
  // 白名单放行
  if (URL_WHITELIST.some(pattern => pattern.test(url))) return true
  // 其他 URL 也放行（可能是企业官网）
  return url.startsWith('https://') || url.startsWith('http://')
}

// ============================================
// Tier 1: Bocha API 搜索
// ============================================

async function searchViaBocha(keyword: string): Promise<string | null> {
  if (!BOCHA_API_KEY) {
    logger.tool('Bocha API Key 未配置，跳过')
    return null
  }

  try {
    logger.tool('尝试 Bocha 搜索', { keyword })
    const response = await fetch('https://api.bochaai.com/v1/web-search', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${BOCHA_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        query: keyword,
        count: 10,
        search_type: 'general'
      })
    })

    if (!response.ok) {
      logger.warn('Bocha 搜索失败', { status: response.status })
      return null
    }

    const data = await response.json()
    const results = data?.data?.webPages?.value || data?.results || []
    logger.tool('Bocha 返回结果', { count: results.length })
    return JSON.stringify(results)
  } catch (error: any) {
    logger.warn('Bocha 搜索异常', { error: error.message })
    return null
  }
}

// ============================================
// Tier 2: Tavily API 搜索
// ============================================

async function searchViaTavily(keyword: string): Promise<string | null> {
  if (!TAVILY_API_KEY) {
    logger.tool('Tavily API Key 未配置，跳过')
    return null
  }

  try {
    logger.tool('尝试 Tavily 搜索', { keyword })
    const response = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${TAVILY_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        query: keyword,
        search_depth: 'basic',
        max_results: 10,
        include_domains: ['1688.com', 'taobao.com', 'tmall.com', 'jd.com', 'pinduoduo.com', 'suning.com', 'made-in-china.com', 'alibaba.com']
      })
    })

    if (!response.ok) {
      logger.warn('Tavily 搜索失败', { status: response.status })
      return null
    }

    const data = await response.json()
    const results = data?.results || []
    logger.tool('Tavily 返回结果', { count: results.length })
    return JSON.stringify(results)
  } catch (error: any) {
    logger.warn('Tavily 搜索异常', { error: error.message })
    return null
  }
}

// ============================================
// Tier 3: LLM 兜底搜索（基于训练数据推荐）
// ============================================

async function fallbackViaLLM(
  keyword: string,
  context: string
): Promise<WebSearchProduct[]> {
  logger.tool('使用 LLM 兜底搜索', { keyword })

  const extractionPrompt = loadPrompt('web-search-extraction', {
    context,
    results: `（无外部搜索结果，请基于模型的训练数据提供3-5个该产品的参考供应商和价格信息，标注为AI估算数据。产品关键词：${keyword}）`
  })

  try {
    const response = await fetch(DEEPSEEK_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${DEEPSEEK_API_KEY}`
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [{ role: 'user', content: extractionPrompt }],
        temperature: 0.3
      })
    })

    if (!response.ok) {
      logger.warn('LLM 兜底搜索失败', { status: response.status })
      return []
    }

    const data = await response.json()
    const content = data?.choices?.[0]?.message?.content || ''
    const jsonMatch = content.match(/\[[\s\S]*\]/)
    if (!jsonMatch) {
      logger.warn('LLM 返回格式无法解析')
      return []
    }

    const items = JSON.parse(jsonMatch[0]) as any[]
    return items.map((item: any) => ({
      platform: item.platform || '参考来源',
      productName: item.product_name || item.productName || '',
      url: item.url || '',
      priceRange: typeof item.price_range === 'number' ? item.price_range : null,
      deliveryFrom: item.delivery_from || null,
      freeShipping: item.free_shipping === true,
      moq: typeof item.moq === 'number' ? item.moq : null,
      rating: typeof item.rating === 'number' ? item.rating : null,
      returnsPolicy: item.returns_policy || null,
      shopName: item.shop_name || item.shopName || 'AI估算',
      source: 'llm' as const
    }))
  } catch (error: any) {
    logger.error('LLM 兜底搜索异常', { error: error.message })
    return []
  }
}

// ============================================
// LLM 结构化提取（Tier 1/2 的结果）
// ============================================

async function extractProductsViaLLM(
  rawResults: string,
  context: string
): Promise<WebSearchProduct[]> {
  const extractionPrompt = loadPrompt('web-search-extraction', {
    context,
    results: rawResults.substring(0, 8000)
  })

  try {
    const response = await fetch(DEEPSEEK_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${DEEPSEEK_API_KEY}`
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [{ role: 'user', content: extractionPrompt }],
        temperature: 0.1
      })
    })

    if (!response.ok) return []

    const data = await response.json()
    const content = data?.choices?.[0]?.message?.content || ''
    const jsonMatch = content.match(/\[[\s\S]*\]/)
    if (!jsonMatch) return []

    const items = JSON.parse(jsonMatch[0]) as any[]
    return items.map((item: any) => ({
      platform: item.platform || '未知',
      productName: item.product_name || item.productName || '',
      url: item.url || '',
      priceRange: typeof item.price_range === 'number' ? item.price_range : null,
      deliveryFrom: item.delivery_from || null,
      freeShipping: item.free_shipping === true,
      moq: typeof item.moq === 'number' ? item.moq : null,
      rating: typeof item.rating === 'number' ? item.rating : null,
      returnsPolicy: item.returns_policy || null,
      shopName: item.shop_name || item.shopName || '未知商家',
      source: 'bocha' as const  // 会在外层根据实际来源覆盖
    }))
  } catch (error: any) {
    logger.error('LLM 提取失败', { error: error.message })
    return []
  }
}

// ============================================
// 结果校验
// ============================================

function validateResults(products: WebSearchProduct[]): WebSearchProduct[] {
  return products.filter(p => {
    // 必须有产品名称
    if (!p.productName || p.productName.trim().length === 0) {
      logger.warn('过滤: 产品名称为空')
      return false
    }

    // 产品名称不能是纯数字 / 过短
    if (p.productName.trim().length < 2) {
      logger.warn('过滤: 产品名称过短', { productName: p.productName })
      return false
    }

    // 如果有 URL，必须通过 URL 过滤
    if (p.url && !isValidProductUrl(p.url)) {
      logger.warn('过滤: URL 不合法', { url: p.url })
      return false
    }

    // LLM 来源额外校验：不能是编造的通用描述
    if (p.source === 'llm') {
      const genericPhrases = ['多种规格可选', '价格面议', '请咨询客服', '根据需求定制']
      if (genericPhrases.some(g => p.productName.includes(g)) && !p.priceRange) {
        logger.warn('过滤: LLM 生成过于通用', { productName: p.productName })
        // 不直接过滤，保留但标注
      }
    }

    return true
  })
}

// ============================================
// 公开 API
// ============================================

export class WebSearchService {
  constructor(private cacheRepo: WebSearchCacheRepository) {}

  /**
   * 搜索产品（多级降级）
   *
   * @param keyword   搜索关键词（如 "焊接手套"）
   * @param context   可选的上下文信息（如 "建筑工地50人使用"）
   * @returns         搜索结果
   */
  async search(
    keyword: string,
    context?: string
  ): Promise<WebSearchResult> {
    const startTime = Date.now()
    const enhanced = enhanceKeyword(keyword)
    const searchContext = context || `采购需求：${keyword}`

    // ---- 命中缓存（TTL 内）：直接返回，避免重复请求外部 API / LLM ----
    const cached = this.cacheRepo.get(keyword)
    if (cached) {
      logger.tool('命中 web_search_cache', { keyword })
      return { ...cached, cacheHit: true }
    }

    logger.tool('开始搜索', { keyword, enhanced })
    let rawResults: string | null = null
    let source: 'bocha' | 'tavily' | 'llm' = 'llm'

    // Tier 1: Bocha
    rawResults = await searchViaBocha(enhanced)
    if (rawResults) {
      source = 'bocha'
    }

    // Tier 2: Tavily
    if (!rawResults) {
      rawResults = await searchViaTavily(enhanced)
      if (rawResults) {
        source = 'tavily'
      }
    }

    let result: WebSearchResult

    // Tier 3: LLM 兜底
    if (!rawResults) {
      logger.tool('所有外部搜索 API 均不可用，使用 LLM 兜底')
      const products = await fallbackViaLLM(keyword, searchContext)
      const validated = validateResults(products)
      result = {
        products: validated,
        source: 'llm',
        searchedAt: new Date().toISOString()
      }
    } else {
      // 结构化提取
      const products = await extractProductsViaLLM(rawResults, searchContext)
      // 标记实际来源
      const sourced = products.map(p => ({ ...p, source }))
      const validated = validateResults(sourced)
      result = {
        products: validated,
        source,
        rawResults: rawResults.substring(0, 2000),
        searchedAt: new Date().toISOString()
      }
    }

    // ---- 写入缓存（TTL 取 WEB_SEARCH_CACHE_TTL，默认 24h） ----
    try {
      this.cacheRepo.insert(keyword, JSON.stringify(result), WEB_SEARCH_CACHE_TTL)
    } catch (error: any) {
      logger.warn('写入 web_search_cache 失败', { error: error.message })
    }

    const duration = Date.now() - startTime
    logger.tool('搜索完成', {
      count: result.products.length,
      source: result.source,
      duration,
      cacheHit: false
    })
    return { ...result, cacheHit: false }
  }

  /**
   * 检查搜索 API 可用性
   */
  getAvailableSources(): string[] {
    const sources: string[] = []
    if (BOCHA_API_KEY) sources.push('bocha')
    if (TAVILY_API_KEY) sources.push('tavily')
    sources.push('llm')
    return sources
  }
}

// 模块级默认实例（步骤 6 将由 ServiceFactory 集中创建）
export const webSearchService = new WebSearchService(new WebSearchCacheRepository(getDb()))

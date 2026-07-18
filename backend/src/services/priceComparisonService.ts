/**
 * 比价服务 — 简化版
 *
 * 职责：给定一个产品，查询内部供应商价格 + 联网电商价格，返回价格对比列表。
 * 产品推荐模块产出"哪个产品好"，比价模块产出"去哪买划算"。
 */

import { getProductsByCategory, getAllSuppliers } from '../db/database'
import type { ProductCategory, SceneType } from '../types/requirement'
import type { Supplier } from '../types/supplier'
import { webSearchService } from './webSearchService'
import { logger } from '../utils/logger'

// ============================================
// 类型
// ============================================

export interface PriceEntry {
  source: 'internal' | 'web'
  supplierName: string
  supplierRating?: number
  productName: string
  price: number | null
  priceDisplay: string
  url?: string
  platform?: string      // 电商平台名（1688/淘宝/京东等）
  deliveryFrom?: string
  freeShipping?: boolean
  moq?: number
  notes?: string
}

export interface CompareResult {
  productName: string
  category: string
  prices: PriceEntry[]
  bestPick: PriceEntry | null
  internalCount: number
  webCount: number
}

// ============================================
// 内部库询价
// ============================================

function queryInternal(
  productName: string,
  category: ProductCategory
): PriceEntry[] {
  const products = getProductsByCategory(category)
  const suppliers = getAllSuppliers()

  const matched = products.filter(p =>
    p.name.includes(productName) ||
    productName.includes(p.name) ||
    p.name.toLowerCase().includes(productName.toLowerCase())
  )

  if (matched.length === 0) {
    // 品类匹配宽松兜底
    return products.slice(0, 3).map(p => ({
      source: 'internal' as const,
      supplierName: p.supplier?.name || '未知',
      supplierRating: p.supplier?.rating,
      productName: p.name,
      price: p.price,
      priceDisplay: `¥${p.price}`,
      notes: p.brand ? `${p.brand} ${p.model || ''}` : undefined
    }))
  }

  return matched.slice(0, 3).map(p => ({
    source: 'internal' as const,
    supplierName: p.supplier?.name || '未知',
    supplierRating: p.supplier?.rating,
    productName: p.name,
    price: p.price,
    priceDisplay: `¥${p.price}`,
    notes: p.brand ? `${p.brand} ${p.model || ''}` : undefined
  }))
}

// ============================================
// 联网电商询价
// ============================================

async function queryWeb(
  productName: string,
  category: string
): Promise<PriceEntry[]> {
  try {
    const keyword = `${productName} ${category}`
    const result = await webSearchService.search(keyword)

    if (!result.products || result.products.length === 0) {
      return []
    }

    return result.products.slice(0, 5).map(p => ({
      source: 'web' as const,
      supplierName: p.shopName || '电商商家',
      productName: p.productName,
      price: p.priceRange,
      priceDisplay: p.priceRange ? `¥${p.priceRange}` : '见商品页',
      platform: p.platform,
      url: p.url,
      deliveryFrom: p.deliveryFrom || undefined,
      freeShipping: p.freeShipping,
      moq: p.moq || undefined,
      notes: [
        p.freeShipping ? '包邮' : '',
        p.deliveryFrom ? `发货地${p.deliveryFrom}` : '',
        p.rating ? `好评${p.rating}%` : '',
        p.returnsPolicy || ''
      ].filter(Boolean).join(' ') || undefined
    }))
  } catch (error: any) {
    logger.warn('联网询价异常', { error: error.message })
    return []
  }
}

// ============================================
// 公开 API
// ============================================

export const priceComparisonService = {
  /**
   * 对比产品价格
   */
  compare: async (
    productName: string,
    category: ProductCategory,
    scene?: SceneType
  ): Promise<CompareResult> => {
    // 并行查询
    const [internalPrices, webPrices] = await Promise.all([
      Promise.resolve(queryInternal(productName, category)),
      queryWeb(productName, category)
    ])

    const allPrices = [...internalPrices, ...webPrices]

    // 找最优选择：有价格的最低者优先
    const pricedOnly = allPrices.filter(p => p.price !== null && p.price > 0)
    pricedOnly.sort((a, b) => (a.price || 0) - (b.price || 0))

    const bestPick = pricedOnly.length > 0 ? pricedOnly[0] : null

    return {
      productName,
      category,
      prices: allPrices,
      bestPick,
      internalCount: internalPrices.length,
      webCount: webPrices.length
    }
  }
}

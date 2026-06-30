import api from './api'
import type { ApiResponse } from './types'

export interface PriceEntry {
  source: 'internal' | 'web'
  supplierName: string
  supplierRating?: number
  productName: string
  price: number | null
  priceDisplay: string
  url?: string
  platform?: string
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

export interface CompareRequest {
  productName: string
  category: string
  scene?: string
}

export const priceComparisonService = {
  /**
   * 对比产品价格（内部库 + 联网电商）
   */
  compare: async (req: CompareRequest): Promise<ApiResponse<CompareResult>> => {
    const response = await api.post<ApiResponse<CompareResult>>(
      '/price-comparison/compare',
      req
    )
    return response.data
  }
}

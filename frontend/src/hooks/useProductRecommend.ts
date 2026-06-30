import { useState, useCallback } from 'react'
import { productService } from '@/services/productService'
import type { RecommendedProduct } from '@/services/types'
import type { ProductCategory, SceneType } from '@/types/requirement'

export interface UseProductRecommendReturn {
  loading: boolean
  error: string | null
  products: RecommendedProduct[]
  getRecommended: (categories: ProductCategory[], scene: SceneType) => Promise<boolean>
}

export const useProductRecommend = (): UseProductRecommendReturn => {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [products, setProducts] = useState<RecommendedProduct[]>([])

  const getRecommended = useCallback(async (
    categories: ProductCategory[],
    scene: SceneType
  ): Promise<boolean> => {
    if (!categories || categories.length === 0) {
      setError('品类列表不能为空')
      return false
    }

    setLoading(true)
    setError(null)

    try {
      const response = await productService.getRecommended({ categories, scene })
      if (response.success && response.data) {
        setProducts(response.data.products)
        return true
      } else {
        setError(response.error?.message || '获取产品推荐失败')
        return false
      }
    } catch (err: any) {
      setError(err.message || '获取产品推荐失败')
      return false
    } finally {
      setLoading(false)
    }
  }, [])

  return { loading, error, products, getRecommended }
}
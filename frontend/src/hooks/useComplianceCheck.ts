import { useState, useCallback } from 'react'
import { complianceService } from '@/services/complianceService'
import type { ComplianceResult } from '@/types/compliance'
import type { SceneType, ProductCategory } from '@/types/requirement'

export interface UseComplianceCheckReturn {
  loading: boolean
  error: string | null
  results: ComplianceResult[]
  /** 返回合规结论数组（失败/空返回 null），便于调用方同步守卫上下文 */
  check: (
    products: Array<{ id: string; category: ProductCategory; name: string; quantity: number }>,
    scene: SceneType
  ) => Promise<ComplianceResult[] | null>
}

export const useComplianceCheck = (): UseComplianceCheckReturn => {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [results, setResults] = useState<ComplianceResult[]>([])

  const check = useCallback(async (
    products: Array<{ id: string; category: ProductCategory; name: string; quantity: number }>,
    scene: SceneType
  ): Promise<ComplianceResult[] | null> => {
    if (!products || products.length === 0) {
      setError('产品列表不能为空')
      return null
    }

    setLoading(true)
    setError(null)

    try {
      const response = await complianceService.check({ products, scene })
      if (response.success && response.data) {
        setResults(response.data.results)
        return response.data.results
      } else {
        setError(response.error?.message || '合规校验失败')
        return null
      }
    } catch (err: any) {
      setError(err.message || '合规校验失败')
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  return { loading, error, results, check }
}
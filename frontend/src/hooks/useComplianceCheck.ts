import { useState, useCallback } from 'react'
import { complianceService } from '@/services/complianceService'
import type { ComplianceResult } from '@/types/compliance'
import type { SceneType, ProductCategory } from '@/types/requirement'

export interface UseComplianceCheckReturn {
  loading: boolean
  error: string | null
  results: ComplianceResult[]
  check: (products: Array<{ id: string; category: ProductCategory; name: string; quantity: number }>, scene: SceneType) => Promise<boolean>
}

export const useComplianceCheck = (): UseComplianceCheckReturn => {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [results, setResults] = useState<ComplianceResult[]>([])

  const check = useCallback(async (
    products: Array<{ id: string; category: ProductCategory; name: string; quantity: number }>,
    scene: SceneType
  ): Promise<boolean> => {
    if (!products || products.length === 0) {
      setError('产品列表不能为空')
      return false
    }

    setLoading(true)
    setError(null)

    try {
      const response = await complianceService.check({ products, scene })
      if (response.success && response.data) {
        setResults(response.data.results)
        return true
      } else {
        setError(response.error?.message || '合规校验失败')
        return false
      }
    } catch (err: any) {
      setError(err.message || '合规校验失败')
      return false
    } finally {
      setLoading(false)
    }
  }, [])

  return { loading, error, results, check }
}
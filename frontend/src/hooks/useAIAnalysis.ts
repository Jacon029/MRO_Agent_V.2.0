import { useState, useCallback } from 'react'
import { requirementService } from '@/services/requirementService'
import type { ParsedRequirement } from '@/types/requirement'

export interface UseAIAnalysisReturn {
  loading: boolean
  error: string | null
  result: ParsedRequirement | null
  analyze: (rawInput: string) => Promise<boolean>
}

export const useAIAnalysis = (): UseAIAnalysisReturn => {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ParsedRequirement | null>(null)

  const analyze = useCallback(async (rawInput: string): Promise<boolean> => {
    if (!rawInput.trim()) {
      setError('请输入采购需求描述')
      return false
    }

    setLoading(true)
    setError(null)

    try {
      const response = await requirementService.analyze({ rawInput })
      if (response.success && response.data) {
        setResult(response.data.requirement)
        return true
      } else {
        setError(response.error?.message || '分析失败，请重试')
        return false
      }
    } catch (err: any) {
      setError(err.message || '分析失败，请重试')
      return false
    } finally {
      setLoading(false)
    }
  }, [])

  return { loading, error, result, analyze }
}
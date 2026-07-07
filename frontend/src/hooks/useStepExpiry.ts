import { useMemo } from 'react'
import { useAppStore } from '@/stores/useAppStore'

/**
 * 检查指定步骤的数据是否已过期
 * 当上游步骤的数据被修改后，下游步骤的 stepCompletedAtVersion 会低于全局 dataVersion
 */
export function useStepExpiry(stepNum: number): boolean {
  const dataVersion = useAppStore((s) => s.dataVersion)
  const stepCompletedAtVersion = useAppStore((s) => s.stepCompletedAtVersion)

  return useMemo(() => {
    const completedAt = stepCompletedAtVersion[stepNum]
    return completedAt === undefined || completedAt < dataVersion
  }, [dataVersion, stepCompletedAtVersion, stepNum])
}

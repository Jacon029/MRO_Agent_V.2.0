import type { ComplianceResult } from '@/types/compliance'

export interface ComplianceSummary {
  pass: number
  warning: number
  fail: number
  /** 待人工确认（suspended）数量 */
  suspended: number
  total: number
  /** 合规率（基于全部结果；suspended 不计入 pass 统计） */
  passRate: number
}

/**
 * 汇总合规结论统计。
 * 规则（方向3 决策 2.3）：
 * - suspended 项保留在列表、不计入 pass 统计；
 * - fail 项不计入 pass（并在推荐中排除）。
 */
export function summarizeCompliance(results: ComplianceResult[]): ComplianceSummary {
  const summary: ComplianceSummary = {
    pass: 0,
    warning: 0,
    fail: 0,
    suspended: 0,
    total: results.length,
    passRate: 0,
  }

  for (const r of results) {
    switch (r.status) {
      case 'pass':
        summary.pass += 1
        break
      case 'warning':
        summary.warning += 1
        break
      case 'fail':
        summary.fail += 1
        break
      case 'suspended':
        summary.suspended += 1
        break
    }
  }

  summary.passRate =
    summary.total > 0 ? Math.round((summary.pass / summary.total) * 100) : 0

  return summary
}

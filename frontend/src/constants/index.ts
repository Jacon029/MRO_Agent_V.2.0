import type { ComplianceStatus } from '@/types/compliance'

// ─── Product Categories ──────────────────────────────────────
export const categoryLabels: Record<string, string> = {
  gloves: '防护手套',
  helmet: '安全帽',
  shoes: '防护鞋',
  clothing: '防护服装',
  accessories: '防护配件',
}

// ─── Scene Tags ──────────────────────────────────────────────
export const sceneTags: Record<string, { color: string; label: string }> = {
  construction: { color: 'blue', label: '建筑工地 / 重体力作业' },
  welding: { color: 'orange', label: '焊接加工 / 热加工作业' },
}

// ─── Compliance Status Config ────────────────────────────────
export const statusConfig: Record<ComplianceStatus, { color: string; label: string }> = {
  pass: { color: 'success', label: '合规' },
  warning: { color: 'warning', label: '需确认' },
  fail: { color: 'error', label: '不通过' },
  suspended: { color: 'warning', label: '待人工确认' },
}

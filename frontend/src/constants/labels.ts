import type { ComplianceStatus } from '@/types/compliance'

/** 场景标签配置 */
export const SCENE_LABELS: Record<string, { color: string; label: string }> = {
  construction: { color: 'blue', label: '建筑工地 / 重体力作业' },
  welding: { color: 'orange', label: '焊接加工 / 热加工作业' },
}

/** 品类标签 */
export const CATEGORY_LABELS: Record<string, string> = {
  gloves: '防护手套',
  helmet: '安全帽',
  shoes: '防护鞋',
  clothing: '防护服装',
  accessories: '防护配件',
}

/** 合规状态配置 */
export const COMPLIANCE_STATUS_CONFIG: Record<ComplianceStatus, { color: string; label: string; icon: string }> = {
  pass: { color: 'success', label: '合规', icon: '✅' },
  warning: { color: 'warning', label: '需确认', icon: '⚠️' },
  fail: { color: 'error', label: '不合规', icon: '❌' },
}

/** 数量来源标签 */
export const QUANTITY_SOURCE_LABELS: Record<string, { color: string; label: string }> = {
  explicit:  { color: 'green',  label: '用户指定' },
  inferred:  { color: 'blue',   label: '系统推断' },
  fallback:  { color: 'orange', label: '待确认' },
  unknown:   { color: 'red',    label: '待填写' },
}

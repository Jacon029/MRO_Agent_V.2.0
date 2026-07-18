/**
 * 合规审计日志数据访问层 — Repository 层
 *
 * 步骤 5 引入：从 db/database.ts 迁移 compliance_check_logs CRUD + 审核队列 + row 转换
 * 作为 AuditService 的合规审计 owner
 */

import type Database from 'better-sqlite3'
import type {
  ComplianceStatus,
  ComplianceCheckLog,
  LogComplianceCheckParams
} from '../types/compliance'

export class ComplianceCheckLogRepository {
  constructor(private db: Database.Database) {}

  /**
   * 写入一条合规审计日志（审计列全量）。返回生成的日志 ID。
   */
  insert(params: LogComplianceCheckParams): string {
    const id = `ccl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    this.db.prepare(`
      INSERT INTO compliance_check_logs
        (id, product_id, scene, status, checks, suggestions, confidence, layer, triggered_by, suspended_by, resolved, resolved_by, resolved_at, resolve_note, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      params.productId, params.scene, params.status,
      JSON.stringify(params.checks || []),
      JSON.stringify(params.suggestions || []),
      params.confidence,
      params.layer,
      params.triggeredBy,
      params.suspendedBy ?? null,
      params.resolved ? 1 : 0,
      params.resolvedBy ?? null,
      params.resolvedAt ?? null,
      params.resolveNote ?? null,
      new Date().toISOString()
    )
    return id
  }

  /**
   * 审核队列：status='suspended' AND resolved=0 的全部待办。
   */
  getReviewQueue(): ComplianceCheckLog[] {
    const rows = this.db.prepare(`
      SELECT * FROM compliance_check_logs
      WHERE status = 'suspended' AND resolved = 0
      ORDER BY created_at DESC
    `).all() as any[]
    return rows.map(rowToComplianceCheckLog)
  }

  /**
   * 人工复核一条挂起日志。
   * - approve：保留原结论。
   * - reject：将结论置为 'fail'（决策 2.3：退出推荐）。
   * 返回复核后的 status。
   */
  resolve(
    id: string,
    decision: 'approve' | 'reject',
    note: string,
    reviewer: string
  ): { status: ComplianceStatus } {
    const row = this.db.prepare('SELECT status FROM compliance_check_logs WHERE id = ?').get(id) as any
    if (!row) {
      throw new Error(`合规审计日志不存在: ${id}`)
    }
    const newStatus: ComplianceStatus = decision === 'approve' ? row.status : 'fail'
    this.db.prepare(`
      UPDATE compliance_check_logs
      SET resolved = 1, resolved_by = ?, resolved_at = ?, resolve_note = ?, status = ?
      WHERE id = ?
    `).run(reviewer, new Date().toISOString(), note, newStatus, id)
    return { status: newStatus }
  }
}

function rowToComplianceCheckLog(row: any): ComplianceCheckLog {
  return {
    id: row.id,
    productId: row.product_id,
    scene: row.scene,
    status: row.status,
    checks: JSON.parse(row.checks || '[]'),
    suggestions: JSON.parse(row.suggestions || '[]'),
    confidence: row.confidence,
    layer: row.layer,
    triggeredBy: row.triggered_by,
    suspendedBy: row.suspended_by ?? null,
    resolved: row.resolved === 1,
    resolvedBy: row.resolved_by ?? null,
    resolvedAt: row.resolved_at ?? null,
    resolveNote: row.resolve_note ?? null,
    createdAt: row.created_at
  }
}

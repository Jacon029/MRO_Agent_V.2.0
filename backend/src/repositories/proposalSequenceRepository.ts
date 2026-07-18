/**
 * 方案流水号数据访问层 — Repository 层
 *
 * 步骤 5 引入：从 db/database.ts 迁移 proposal_sequences 自增逻辑
 * 作为 ProposalService 的流水号 owner（PR-YYYYMMDD-NNN 格式）
 */

import type Database from 'better-sqlite3'

export class ProposalSequenceRepository {
  constructor(private db: Database.Database) {}

  /**
   * 取下一天的下一个流水号（格式 PR-YYYYMMDD-NNN）。
   * - 当天已有记录则 last_seq + 1 并更新
   * - 当天无记录则插入 1
   */
  getNext(): string {
    const today = new Date()
    const y = today.getFullYear()
    const m = String(today.getMonth() + 1).padStart(2, '0')
    const d = String(today.getDate()).padStart(2, '0')
    const dateStr = `${y}${m}${d}`

    const row = this.db.prepare(
      'SELECT last_seq FROM proposal_sequences WHERE date = ?'
    ).get(dateStr) as { last_seq: number } | undefined

    const nextSeq = row ? row.last_seq + 1 : 1

    if (row) {
      this.db.prepare('UPDATE proposal_sequences SET last_seq = ? WHERE date = ?').run(nextSeq, dateStr)
    } else {
      this.db.prepare('INSERT INTO proposal_sequences (date, last_seq) VALUES (?, ?)').run(dateStr, nextSeq)
    }

    return `PR-${dateStr}-${String(nextSeq).padStart(3, '0')}`
  }
}

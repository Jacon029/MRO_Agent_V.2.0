/**
 * 工具调用日志数据访问层 — Repository 层
 *
 * 步骤 5 引入：从 db/database.ts 迁移 tool_call_logs 写入
 * 作为 ToolExecutor 的工具调用审计 owner
 */

import type Database from 'better-sqlite3'
import type { ToolCallLog } from '../types/agent'

export class ToolCallLogRepository {
  constructor(private db: Database.Database) {}

  insert(log: ToolCallLog): void {
    this.db.prepare(`
      INSERT INTO tool_call_logs
        (id, tool_name, input_summary, output, duration_ms, success, error, triggered_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      log.id, log.toolName, log.inputSummary, log.output, log.durationMs,
      log.success ? 1 : 0, log.error || null, log.triggeredBy || null, log.createdAt
    )
  }
}

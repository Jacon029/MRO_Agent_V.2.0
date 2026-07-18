/**
 * 聊天会话数据访问层 — Repository 层
 *
 * 步骤 5 引入：从 db/database.ts 迁移 chat_sessions CRUD + ChatSessionRow 接口
 * 作为 AgentService / flowRoutes 的会话状态 owner（方向1：flowState 持久化于 chat_sessions.context）
 */

import type Database from 'better-sqlite3'

export interface ChatSessionRow {
  id: string
  title: string
  /** JSON 字符串，解析为 SessionContext { flowState, extra } */
  context: string
  created_at: string
  updated_at: string
}

export class ChatSessionRepository {
  constructor(private db: Database.Database) {}

  /**
   * 写入或更新会话（标题 + context）。
   */
  upsert(id: string, title: string, contextJson: string): void {
    const now = new Date().toISOString()
    this.db.prepare(`
      INSERT INTO chat_sessions (id, title, context, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET title = excluded.title, context = excluded.context, updated_at = excluded.updated_at
    `).run(id, title, contextJson, now, now)
  }

  /**
   * 读取会话（含 JSON 字符串 context）。不存在返回 null。
   */
  get(id: string): ChatSessionRow | null {
    const row = this.db.prepare('SELECT * FROM chat_sessions WHERE id = ?').get(id) as ChatSessionRow | undefined
    return row ?? null
  }

  /**
   * 仅更新会话的 context（JSON 字符串）。
   */
  updateContext(id: string, contextJson: string): void {
    this.db.prepare(`UPDATE chat_sessions SET context = ?, updated_at = datetime('now') WHERE id = ?`).run(contextJson, id)
  }
}

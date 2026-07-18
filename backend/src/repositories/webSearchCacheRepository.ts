/**
 * 联网搜索缓存数据访问层 — Repository 层
 *
 * 步骤 5 引入：从 db/database.ts 迁移 web_search_cache 查询/写入
 * 作为 WebSearchService 的缓存 owner（决策 3.2 缓存复用，TTL 取 WEB_SEARCH_CACHE_TTL）
 */

import crypto from 'crypto'
import type Database from 'better-sqlite3'

export class WebSearchCacheRepository {
  constructor(private db: Database.Database) {}

  /**
   * 命中未过期的缓存则返回解析后的结果；否则返回 null。
   */
  get(query: string): any | null {
    const row = this.db.prepare(
      `SELECT result FROM web_search_cache WHERE query = ? AND expires_at > datetime('now') ORDER BY created_at DESC LIMIT 1`
    ).get(query) as any
    if (!row) return null
    try {
      return JSON.parse(row.result)
    } catch {
      return null
    }
  }

  /**
   * 写入/覆盖某 query 的搜索缓存。
   * @param query       查询关键词（作为缓存键）
   * @param resultJson  结果 JSON 字符串
   * @param ttlSeconds  TTL（秒），与 getWebSearchCache 的 datetime('now') 保持同一格式
   */
  insert(query: string, resultJson: string, ttlSeconds: number): void {
    const id = `wsc_${crypto.createHash('md5').update(query).digest('hex')}`
    this.db.prepare(`
      INSERT OR REPLACE INTO web_search_cache (id, query, result, expires_at, created_at)
      VALUES (?, ?, ?, datetime('now', '+' || ? || ' seconds'), datetime('now'))
    `).run(id, query, resultJson, ttlSeconds)
  }
}

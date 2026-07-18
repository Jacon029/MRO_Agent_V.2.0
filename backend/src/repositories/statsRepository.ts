/**
 * 统计数据访问层 — Repository 层
 *
 * 步骤 5 引入：从 db/database.ts 迁移 getStats 聚合查询
 * 作为种子脚本 / 健康检查的统计 owner
 */

import type Database from 'better-sqlite3'

export interface DbStats {
  products: number
  suppliers: number
  rules: number
  scenes: number
}

export class StatsRepository {
  constructor(private db: Database.Database) {}

  get(): DbStats {
    return {
      products: (this.db.prepare('SELECT COUNT(*) as c FROM products').get() as any).c,
      suppliers: (this.db.prepare('SELECT COUNT(*) as c FROM suppliers').get() as any).c,
      rules: (this.db.prepare('SELECT COUNT(*) as c FROM compliance_rules').get() as any).c,
      scenes: (this.db.prepare('SELECT COUNT(*) as c FROM scenes').get() as any).c
    }
  }
}

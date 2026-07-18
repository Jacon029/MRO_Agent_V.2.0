/**
 * 场景数据访问层 — Repository 层
 *
 * 步骤 5 引入：从 db/database.ts 迁移 scenes CRUD + row 转换
 * 作为 SceneService 的场景数据 owner
 */

import type Database from 'better-sqlite3'
import type { Scene } from '../types/compliance'

export class SceneRepository {
  constructor(private db: Database.Database) {}

  getAll(): Scene[] {
    const rows = this.db.prepare('SELECT * FROM scenes ORDER BY id').all() as any[]
    return rows.map(rowToScene)
  }

  getById(id: string): Scene | null {
    const row = this.db.prepare('SELECT * FROM scenes WHERE id = ?').get(id) as any
    return row ? rowToScene(row) : null
  }

  insert(scene: Scene): void {
    this.db.prepare(`
      INSERT OR REPLACE INTO scenes (id, name, label, description, keywords, required_ppe)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      scene.id, scene.name, scene.label, scene.description || '',
      JSON.stringify(scene.keywords || []),
      JSON.stringify(scene.requiredPPE || [])
    )
  }
}

function rowToScene(row: any): Scene {
  return {
    id: row.id,
    name: row.name,
    label: row.label,
    description: row.description || undefined,
    keywords: JSON.parse(row.keywords || '[]'),
    requiredPPE: JSON.parse(row.required_ppe || '[]')
  }
}

/**
 * 合规规则数据访问层 — Repository 层
 *
 * 步骤 5 引入：从 db/database.ts 迁移 compliance_rules CRUD + row 转换
 * 作为 SceneService / ComplianceService 的规则数据 owner
 */

import type Database from 'better-sqlite3'
import type { ComplianceRule } from '../types/compliance'
import type { ProductCategory } from '../types/requirement'

export class ComplianceRuleRepository {
  constructor(private db: Database.Database) {}

  getAll(): ComplianceRule[] {
    const rows = this.db.prepare('SELECT * FROM compliance_rules ORDER BY category, id').all() as any[]
    return rows.map(rowToComplianceRule)
  }

  getByCategory(category: ProductCategory): ComplianceRule[] {
    const rows = this.db.prepare(
      'SELECT * FROM compliance_rules WHERE category = ? ORDER BY id'
    ).all(category) as any[]
    return rows.map(rowToComplianceRule)
  }

  insert(r: ComplianceRule): void {
    this.db.prepare(`
      INSERT OR REPLACE INTO compliance_rules
        (id, name, category, standard, description, is_required, scene, rule_type, required_value, operator)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      r.id, r.name, r.category, r.standard, r.description, r.isRequired ? 1 : 0,
      r.scene || '', r.ruleType || 'certification', r.requiredValue || '', r.operator || 'contains'
    )
  }
}

function rowToComplianceRule(row: any): ComplianceRule {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    standard: row.standard,
    description: row.description,
    isRequired: row.is_required === 1,
    scene: row.scene || '',
    ruleType: row.rule_type || 'certification',
    requiredValue: row.required_value || '',
    operator: row.operator || 'contains'
  }
}

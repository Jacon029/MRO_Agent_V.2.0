/**
 * 供应商数据访问层 — Repository 层
 *
 * 步骤 5 引入：从 db/database.ts 迁移 suppliers CRUD + row 转换
 * 作为 ProductService / PriceComparisonService / ToolExecutor 的供应商数据 owner
 */

import type Database from 'better-sqlite3'
import type { Supplier } from '../types/supplier'
import type { ProductCategory } from '../types/requirement'

export class SupplierRepository {
  constructor(private db: Database.Database) {}

  getAll(): Supplier[] {
    const rows = this.db.prepare('SELECT * FROM suppliers ORDER BY rating DESC').all() as any[]
    return rows.map(rowToSupplier)
  }

  getById(id: string): Supplier | null {
    const row = this.db.prepare('SELECT * FROM suppliers WHERE id = ?').get(id) as any
    return row ? rowToSupplier(row) : null
  }

  getByCategory(category: ProductCategory): Supplier[] {
    const rows = this.db.prepare(
      "SELECT * FROM suppliers WHERE main_categories LIKE ? ORDER BY rating DESC"
    ).all(`%"${category}"%`) as any[]
    return rows.map(rowToSupplier)
  }

  insert(s: Supplier): void {
    this.db.prepare(`
      INSERT OR REPLACE INTO suppliers
        (id, name, certifications, rating, main_categories, delivery_regions, lead_time_days, min_order_amount, contact_phone, contact_email, contact_address)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      s.id, s.name,
      JSON.stringify(s.certifications), s.rating,
      JSON.stringify(s.mainCategories),
      JSON.stringify(s.deliveryRegions || []),
      s.leadTimeDays ?? 0,
      s.minOrderAmount ?? 0,
      s.contact?.phone || '', s.contact?.email || '', s.contact?.address || ''
    )
  }
}

function rowToSupplier(row: any): Supplier {
  return {
    id: row.id,
    name: row.name,
    certifications: JSON.parse(row.certifications || '[]'),
    rating: row.rating,
    mainCategories: JSON.parse(row.main_categories || '[]'),
    deliveryRegions: JSON.parse(row.delivery_regions || '[]'),
    leadTimeDays: row.lead_time_days ?? 0,
    minOrderAmount: row.min_order_amount ?? 0,
    contact: {
      phone: row.contact_phone || undefined,
      email: row.contact_email || undefined,
      address: row.contact_address || undefined
    }
  }
}

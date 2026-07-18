/**
 * 产品数据访问层 — Repository 层
 *
 * 步骤 5 引入（mvp-assessment.md 4.2 节示例）：
 * - 从 db/database.ts 迁移 products CRUD + row 转换
 * - 作为 ProductService / ProposalService / PriceComparisonService / ToolExecutor 的数据访问 owner
 * - 构造函数注入 Database 实例，便于未来 ServiceFactory 统一装配
 */

import type Database from 'better-sqlite3'
import type { Product } from '../types/product'
import type { ProductCategory } from '../types/requirement'

export class ProductRepository {
  constructor(private db: Database.Database) {}

  getAll(): Product[] {
    const rows = this.db.prepare(`
      SELECT p.*, s.name as supplier_name, s.certifications as supplier_certs,
             s.rating as supplier_rating, s.main_categories as supplier_cats,
             s.delivery_regions as supplier_delivery_regions,
             s.lead_time_days as supplier_lead_time_days,
             s.min_order_amount as supplier_min_order_amount,
             s.contact_phone, s.contact_email, s.contact_address
      FROM products p
      JOIN suppliers s ON p.supplier_id = s.id
      ORDER BY p.category, p.price ASC
    `).all() as any[]
    return rows.map(rowToProduct)
  }

  getById(id: string): Product | null {
    const row = this.db.prepare(`
      SELECT p.*, s.name as supplier_name, s.certifications as supplier_certs,
             s.rating as supplier_rating, s.main_categories as supplier_cats,
             s.delivery_regions as supplier_delivery_regions,
             s.lead_time_days as supplier_lead_time_days,
             s.min_order_amount as supplier_min_order_amount,
             s.contact_phone, s.contact_email, s.contact_address
      FROM products p
      JOIN suppliers s ON p.supplier_id = s.id
      WHERE p.id = ?
    `).get(id) as any
    return row ? rowToProduct(row) : null
  }

  getByCategory(category: ProductCategory): Product[] {
    const rows = this.db.prepare(`
      SELECT p.*, s.name as supplier_name, s.certifications as supplier_certs,
             s.rating as supplier_rating, s.main_categories as supplier_cats,
             s.delivery_regions as supplier_delivery_regions,
             s.lead_time_days as supplier_lead_time_days,
             s.min_order_amount as supplier_min_order_amount,
             s.contact_phone, s.contact_email, s.contact_address
      FROM products p
      JOIN suppliers s ON p.supplier_id = s.id
      WHERE p.category = ?
      ORDER BY p.price ASC
    `).all(category) as any[]
    return rows.map(rowToProduct)
  }

  search(params: {
    category?: ProductCategory
    keyword?: string
    limit?: number
  }): Product[] {
    let sql = `
      SELECT p.*, s.name as supplier_name, s.certifications as supplier_certs,
             s.rating as supplier_rating, s.main_categories as supplier_cats,
             s.delivery_regions as supplier_delivery_regions,
             s.lead_time_days as supplier_lead_time_days,
             s.min_order_amount as supplier_min_order_amount,
             s.contact_phone, s.contact_email, s.contact_address
      FROM products p
      JOIN suppliers s ON p.supplier_id = s.id
      WHERE 1=1
    `
    const bindings: any[] = []

    if (params.category) {
      sql += ' AND p.category = ?'
      bindings.push(params.category)
    }

    if (params.keyword) {
      sql += ' AND (p.name LIKE ? OR p.brand LIKE ? OR p.description LIKE ?)'
      const kw = `%${params.keyword}%`
      bindings.push(kw, kw, kw)
    }

    sql += ' ORDER BY p.price ASC'

    if (params.limit) {
      sql += ' LIMIT ?'
      bindings.push(params.limit)
    }

    const rows = this.db.prepare(sql).all(...bindings) as any[]
    return rows.map(rowToProduct)
  }

  insert(p: Product): void {
    this.db.prepare(`
      INSERT OR REPLACE INTO products
        (id, name, category, specifications, certifications, price, supplier_id,
         compliance_status, brand, model, applicable_scenes, not_applicable_scenes,
         description, image_url, stock, delivery_days, min_order_quantity, scene_tags)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      p.id, p.name, p.category,
      JSON.stringify(p.specifications || {}),
      JSON.stringify(p.certifications || []),
      p.price, p.supplier.id,
      p.complianceStatus || 'pass',
      p.brand || '', p.model || '',
      JSON.stringify(p.applicableScenes || []),
      JSON.stringify(p.notApplicableScenes || []),
      p.description || '', p.imageUrl || '',
      p.stock ?? 0, p.deliveryDays ?? 0, p.minOrderQuantity ?? 1,
      JSON.stringify(p.sceneTags || [])
    )
  }
}

function rowToProduct(row: any): Product {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    specifications: JSON.parse(row.specifications || '{}'),
    certifications: JSON.parse(row.certifications || '[]'),
    price: row.price,
    supplier: {
      id: row.supplier_id,
      name: row.supplier_name,
      certifications: JSON.parse(row.supplier_certs || '[]'),
      rating: row.supplier_rating,
      mainCategories: JSON.parse(row.supplier_cats || '[]'),
      deliveryRegions: JSON.parse(row.supplier_delivery_regions || '[]'),
      leadTimeDays: row.supplier_lead_time_days ?? 0,
      minOrderAmount: row.supplier_min_order_amount ?? 0,
      contact: {
        phone: row.contact_phone || undefined,
        email: row.contact_email || undefined,
        address: row.contact_address || undefined
      }
    },
    complianceStatus: row.compliance_status || 'pass',
    brand: row.brand || undefined,
    model: row.model || undefined,
    applicableScenes: JSON.parse(row.applicable_scenes || '[]'),
    notApplicableScenes: JSON.parse(row.not_applicable_scenes || '[]'),
    description: row.description || undefined,
    imageUrl: row.image_url || undefined,
    stock: row.stock ?? 0,
    deliveryDays: row.delivery_days ?? 0,
    minOrderQuantity: row.min_order_quantity ?? 1,
    sceneTags: JSON.parse(row.scene_tags || '[]')
  }
}

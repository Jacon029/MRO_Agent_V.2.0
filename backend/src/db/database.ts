/**
 * 数据库初始化和 CRUD 操作
 * 使用 better-sqlite3（同步 API，零依赖）
 */

import Database from 'better-sqlite3'
import path from 'path'
import fs from 'fs'
import { DB_PATH } from '../config'
import type { Product } from '../types/product'
import type { Supplier } from '../types/supplier'
import type { ComplianceRule } from '../types/compliance'
import type { ProductCategory } from '../types/requirement'

// ============================================
// 数据库初始化
// ============================================

let db: Database.Database

export function getDb(): Database.Database {
  if (!db) {
    const dir = path.dirname(DB_PATH)
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true })
    }

    db = new Database(DB_PATH)
    db.pragma('journal_mode = WAL')
    db.pragma('foreign_keys = ON')

    // 执行建表语句
    const schemaPath = path.resolve(__dirname, 'schema.sql')
    const schema = fs.readFileSync(schemaPath, 'utf-8')
    db.exec(schema)

    console.log(`[Database] 数据库已初始化: ${DB_PATH}`)
  }
  return db
}

// ============================================
// 供应商 CRUD
// ============================================

export function getAllSuppliers(): Supplier[] {
  const rows = getDb().prepare('SELECT * FROM suppliers ORDER BY rating DESC').all() as any[]
  return rows.map(rowToSupplier)
}

export function getSupplierById(id: string): Supplier | null {
  const row = getDb().prepare('SELECT * FROM suppliers WHERE id = ?').get(id) as any
  return row ? rowToSupplier(row) : null
}

export function getSuppliersByCategory(category: ProductCategory): Supplier[] {
  const rows = getDb().prepare(
    "SELECT * FROM suppliers WHERE main_categories LIKE ? ORDER BY rating DESC"
  ).all(`%"${category}"%`) as any[]
  return rows.map(rowToSupplier)
}

export function insertSupplier(s: Supplier): void {
  getDb().prepare(`
    INSERT OR REPLACE INTO suppliers (id, name, certifications, rating, main_categories, contact_phone, contact_email, contact_address)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    s.id, s.name,
    JSON.stringify(s.certifications), s.rating,
    JSON.stringify(s.mainCategories),
    s.contact?.phone || '', s.contact?.email || '', s.contact?.address || ''
  )
}

function rowToSupplier(row: any): Supplier {
  return {
    id: row.id,
    name: row.name,
    certifications: JSON.parse(row.certifications || '[]'),
    rating: row.rating,
    mainCategories: JSON.parse(row.main_categories || '[]'),
    contact: {
      phone: row.contact_phone || undefined,
      email: row.contact_email || undefined,
      address: row.contact_address || undefined
    }
  }
}

// ============================================
// 产品 CRUD
// ============================================

export function getAllProducts(): Product[] {
  const rows = getDb().prepare(`
    SELECT p.*, s.name as supplier_name, s.certifications as supplier_certs,
           s.rating as supplier_rating, s.main_categories as supplier_cats,
           s.contact_phone, s.contact_email, s.contact_address
    FROM products p
    JOIN suppliers s ON p.supplier_id = s.id
    ORDER BY p.category, p.price ASC
  `).all() as any[]
  return rows.map(rowToProduct)
}

export function getProductById(id: string): Product | null {
  const row = getDb().prepare(`
    SELECT p.*, s.name as supplier_name, s.certifications as supplier_certs,
           s.rating as supplier_rating, s.main_categories as supplier_cats,
           s.contact_phone, s.contact_email, s.contact_address
    FROM products p
    JOIN suppliers s ON p.supplier_id = s.id
    WHERE p.id = ?
  `).get(id) as any
  return row ? rowToProduct(row) : null
}

export function getProductsByCategory(category: ProductCategory): Product[] {
  const rows = getDb().prepare(`
    SELECT p.*, s.name as supplier_name, s.certifications as supplier_certs,
           s.rating as supplier_rating, s.main_categories as supplier_cats,
           s.contact_phone, s.contact_email, s.contact_address
    FROM products p
    JOIN suppliers s ON p.supplier_id = s.id
    WHERE p.category = ?
    ORDER BY p.price ASC
  `).all(category) as any[]
  return rows.map(rowToProduct)
}

export function searchProducts(params: {
  category?: ProductCategory
  keyword?: string
  limit?: number
}): Product[] {
  let sql = `
    SELECT p.*, s.name as supplier_name, s.certifications as supplier_certs,
           s.rating as supplier_rating, s.main_categories as supplier_cats,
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

  const rows = getDb().prepare(sql).all(...bindings) as any[]
  return rows.map(rowToProduct)
}

export function insertProduct(p: Product): void {
  getDb().prepare(`
    INSERT OR REPLACE INTO products
      (id, name, category, specifications, certifications, price, supplier_id,
       compliance_status, brand, model, applicable_scenes, not_applicable_scenes,
       description, image_url)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    p.id, p.name, p.category,
    JSON.stringify(p.specifications || {}),
    JSON.stringify(p.certifications || []),
    p.price, p.supplier.id,
    p.complianceStatus || 'pass',
    p.brand || '', p.model || '',
    JSON.stringify(p.applicableScenes || []),
    JSON.stringify(p.notApplicableScenes || []),
    p.description || '', p.imageUrl || ''
  )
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
    imageUrl: row.image_url || undefined
  }
}

// ============================================
// 合规规则 CRUD
// ============================================

export function getAllComplianceRules(): ComplianceRule[] {
  const rows = getDb().prepare('SELECT * FROM compliance_rules ORDER BY category, id').all() as any[]
  return rows.map(rowToComplianceRule)
}

export function getComplianceRulesByCategory(category: ProductCategory): ComplianceRule[] {
  const rows = getDb().prepare(
    'SELECT * FROM compliance_rules WHERE category = ? ORDER BY id'
  ).all(category) as any[]
  return rows.map(rowToComplianceRule)
}

export function insertComplianceRule(r: ComplianceRule): void {
  getDb().prepare(`
    INSERT OR REPLACE INTO compliance_rules (id, name, category, standard, description, is_required)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(r.id, r.name, r.category, r.standard, r.description, r.isRequired ? 1 : 0)
}

function rowToComplianceRule(row: any): ComplianceRule {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    standard: row.standard,
    description: row.description,
    isRequired: row.is_required === 1
  }
}

// ============================================
// 统计查询
// ============================================

export function getStats(): { products: number; suppliers: number; rules: number } {
  const db = getDb()
  return {
    products: (db.prepare('SELECT COUNT(*) as c FROM products').get() as any).c,
    suppliers: (db.prepare('SELECT COUNT(*) as c FROM suppliers').get() as any).c,
    rules: (db.prepare('SELECT COUNT(*) as c FROM compliance_rules').get() as any).c
  }
}

// ============================================
// 方案流水号
// ============================================

/**
 * 获取下一个方案编号，格式：PR-YYYYMMDD-XXX
 * 同一日期内从 001 开始依次递增
 */
export function getNextProposalSequence(): string {
  const today = new Date()
  const y = today.getFullYear()
  const m = String(today.getMonth() + 1).padStart(2, '0')
  const d = String(today.getDate()).padStart(2, '0')
  const dateStr = `${y}${m}${d}`

  const db = getDb()
  const row = db.prepare(
    'SELECT last_seq FROM proposal_sequences WHERE date = ?'
  ).get(dateStr) as { last_seq: number } | undefined

  const nextSeq = row ? row.last_seq + 1 : 1

  if (row) {
    db.prepare('UPDATE proposal_sequences SET last_seq = ? WHERE date = ?').run(nextSeq, dateStr)
  } else {
    db.prepare('INSERT INTO proposal_sequences (date, last_seq) VALUES (?, ?)').run(dateStr, nextSeq)
  }

  return `PR-${dateStr}-${String(nextSeq).padStart(3, '0')}`
}

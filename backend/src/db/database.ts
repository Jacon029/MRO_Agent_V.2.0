/**
 * 数据库初始化和 CRUD 操作
 * 使用 better-sqlite3（同步 API，零依赖）
 *
 * Phase 1 增量：
 * - 新增 scenes / chat_sessions / tool_call_logs / web_search_cache / compliance_check_logs 表
 * - products / compliance_rules / suppliers 增加字段列（经 runMigrations 幂等迁移）
 * - compliance_check_logs 具备全部审计列（confidence/layer/triggered_by/suspended_by/resolved...）
 * - 导出 insertComplianceCheckLog / getReviewQueue / resolveComplianceCheck / insertToolCallLog（供 T07/T03 调用）
 */

import Database from 'better-sqlite3'
import path from 'path'
import fs from 'fs'
import crypto from 'crypto'
import { DB_PATH } from '../config'
import { logger } from '../utils/logger'
import type { Product } from '../types/product'
import type { Supplier } from '../types/supplier'
import type { ComplianceRule, ComplianceStatus, ComplianceCheckLog, LogComplianceCheckParams, Scene } from '../types/compliance'
import type { ToolCallLog } from '../types/agent'
import type { ProductCategory } from '../types/requirement'

// ============================================
// 数据库初始化
// ============================================

let db: Database.Database | null = null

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

    // 幂等迁移：新增列 / 放宽 CHECK 约束
    runMigrations()

    logger.access('数据库已初始化', { dbPath: DB_PATH })
  }
  return db
}

/**
 * 关闭数据库连接（主要用于测试清理）。
 * 生产环境通常不需要调用，进程退出时 OS 会自动清理。
 */
export function closeDb(): void {
  if (db) {
    db.close()
    db = null
  }
}

// ============================================
// 幂等迁移（保证可重复运行）
// ============================================

function runMigrations(): void {
  const conn = getDb()
  const hasColumn = (table: string, column: string): boolean => {
    const row = conn.prepare('SELECT COUNT(*) as c FROM pragma_table_info(?) WHERE name = ?').get(table, column) as any
    return row.c > 0
  }
  const tableExists = (table: string): boolean =>
    !!conn.prepare("SELECT 1 FROM sqlite_master WHERE name = ? AND type = 'table'").get(table)
  const colExists = (table: string, column: string): boolean =>
    (conn.prepare('SELECT COUNT(*) as c FROM pragma_table_info(?) WHERE name = ?').get(table, column) as any).c > 0

  /**
   * 确保某张「新增表」结构完整：若表不存在则创建；若表存在但缺少关键列（来自旧库残余的残缺版本），
   * 用 ALTER TABLE ADD COLUMN 增量补齐缺失列，不再 DROP TABLE 重建（避免数据丢失）。
   *
   * P0 修复（mvp-assessment.md 3.1 节"禁止 DROP TABLE"）：
   * - 旧实现：sentinel 缺失时 DROP TABLE + CREATE TABLE，会丢失 chat_sessions/tool_call_logs/compliance_check_logs 等审计数据
   * - 新实现：sentinel 缺失时逐个 ALTER TABLE ADD COLUMN 补齐 columns 列表中的列
   *
   * 已知限制：ALTER TABLE 无法修改现有列的 CHECK 约束。若旧表的 CHECK 约束不正确
   *（如 compliance_check_logs.status 不允许 'suspended'），需单独处理（重建表或应用层校验）。
   */
  const ensureTable = (
    table: string,
    sentinel: string,
    createSql: string,
    columns: Array<{ name: string; def: string }>
  ): void => {
    if (!tableExists(table)) {
      conn.exec(createSql)
      return
    }
    // 表存在：sentinel 缺失说明是旧库残缺版本，用 ALTER TABLE 补齐缺失列
    if (!colExists(table, sentinel)) {
      for (const col of columns) {
        if (!colExists(table, col.name)) {
          conn.exec(`ALTER TABLE ${table} ADD COLUMN ${col.name} ${col.def}`)
        }
      }
    }
  }

  // ---- 5 张新增表：确保结构完整（兼容旧库残缺版本，ALTER TABLE 增量补齐） ----
  ensureTable('scenes', 'required_ppe', `
    CREATE TABLE scenes (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      label TEXT DEFAULT '',
      description TEXT DEFAULT '',
      keywords TEXT NOT NULL DEFAULT '[]',
      required_ppe TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `, [
    { name: 'label', def: "TEXT DEFAULT ''" },
    { name: 'description', def: "TEXT DEFAULT ''" },
    { name: 'keywords', def: "TEXT NOT NULL DEFAULT '[]'" },
    { name: 'required_ppe', def: "TEXT NOT NULL DEFAULT '[]'" }
  ])
  ensureTable('chat_sessions', 'context', `
    CREATE TABLE chat_sessions (
      id TEXT PRIMARY KEY,
      title TEXT DEFAULT '',
      context TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `, [
    { name: 'title', def: "TEXT DEFAULT ''" },
    { name: 'context', def: "TEXT NOT NULL DEFAULT '{}'" },
    { name: 'updated_at', def: "TEXT NOT NULL DEFAULT (datetime('now'))" }
  ])
  ensureTable('tool_call_logs', 'triggered_by', `
    CREATE TABLE tool_call_logs (
      id TEXT PRIMARY KEY,
      tool_name TEXT NOT NULL,
      input_summary TEXT DEFAULT '',
      output TEXT DEFAULT '',
      duration_ms INTEGER NOT NULL DEFAULT 0,
      success INTEGER NOT NULL DEFAULT 1,
      error TEXT DEFAULT '',
      triggered_by TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `, [
    { name: 'input_summary', def: "TEXT DEFAULT ''" },
    { name: 'output', def: "TEXT DEFAULT ''" },
    { name: 'duration_ms', def: "INTEGER NOT NULL DEFAULT 0" },
    { name: 'success', def: "INTEGER NOT NULL DEFAULT 1" },
    { name: 'error', def: "TEXT DEFAULT ''" },
    { name: 'triggered_by', def: "TEXT DEFAULT ''" }
  ])
  ensureTable('web_search_cache', 'expires_at', `
    CREATE TABLE web_search_cache (
      id TEXT PRIMARY KEY,
      query TEXT NOT NULL,
      result TEXT NOT NULL DEFAULT '{}',
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `, [
    { name: 'result', def: "TEXT NOT NULL DEFAULT '{}'" },
    { name: 'expires_at', def: "TEXT NOT NULL" }
  ])
  ensureTable('compliance_check_logs', 'suspended_by', `
    CREATE TABLE compliance_check_logs (
      id TEXT PRIMARY KEY,
      product_id TEXT,
      scene TEXT DEFAULT '',
      status TEXT CHECK(status IN ('pass','warning','fail','suspended')),
      checks TEXT DEFAULT '[]',
      suggestions TEXT DEFAULT '[]',
      confidence REAL DEFAULT 0,
      layer TEXT DEFAULT '',
      triggered_by TEXT DEFAULT '',
      suspended_by TEXT DEFAULT NULL,
      resolved INTEGER DEFAULT 0,
      resolved_by TEXT DEFAULT NULL,
      resolved_at TEXT DEFAULT NULL,
      resolve_note TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `, [
    { name: 'product_id', def: "TEXT" },
    { name: 'scene', def: "TEXT DEFAULT ''" },
    { name: 'status', def: "TEXT CHECK(status IN ('pass','warning','fail','suspended'))" },
    { name: 'checks', def: "TEXT DEFAULT '[]'" },
    { name: 'suggestions', def: "TEXT DEFAULT '[]'" },
    { name: 'confidence', def: "REAL DEFAULT 0" },
    { name: 'layer', def: "TEXT DEFAULT ''" },
    { name: 'triggered_by', def: "TEXT DEFAULT ''" },
    { name: 'suspended_by', def: "TEXT DEFAULT NULL" },
    { name: 'resolved', def: "INTEGER DEFAULT 0" },
    { name: 'resolved_by', def: "TEXT DEFAULT NULL" },
    { name: 'resolved_at', def: "TEXT DEFAULT NULL" },
    { name: 'resolve_note', def: "TEXT DEFAULT NULL" }
  ])

  // ---- products 新列 ----
  if (!hasColumn('products', 'stock')) conn.exec('ALTER TABLE products ADD COLUMN stock INTEGER DEFAULT 0')
  if (!hasColumn('products', 'delivery_days')) conn.exec('ALTER TABLE products ADD COLUMN delivery_days INTEGER DEFAULT 0')
  if (!hasColumn('products', 'min_order_quantity')) conn.exec('ALTER TABLE products ADD COLUMN min_order_quantity INTEGER DEFAULT 1')
  if (!hasColumn('products', 'scene_tags')) conn.exec("ALTER TABLE products ADD COLUMN scene_tags TEXT DEFAULT '[]'")

  // ---- compliance_rules 新列 ----
  if (!hasColumn('compliance_rules', 'scene')) conn.exec("ALTER TABLE compliance_rules ADD COLUMN scene TEXT DEFAULT ''")
  if (!hasColumn('compliance_rules', 'rule_type')) conn.exec("ALTER TABLE compliance_rules ADD COLUMN rule_type TEXT DEFAULT 'certification'")
  if (!hasColumn('compliance_rules', 'required_value')) conn.exec("ALTER TABLE compliance_rules ADD COLUMN required_value TEXT DEFAULT ''")
  if (!hasColumn('compliance_rules', 'operator')) conn.exec("ALTER TABLE compliance_rules ADD COLUMN operator TEXT DEFAULT 'contains'")

  // ---- suppliers 新列 ----
  if (!hasColumn('suppliers', 'delivery_regions')) conn.exec("ALTER TABLE suppliers ADD COLUMN delivery_regions TEXT DEFAULT '[]'")
  if (!hasColumn('suppliers', 'lead_time_days')) conn.exec('ALTER TABLE suppliers ADD COLUMN lead_time_days INTEGER DEFAULT 0')
  if (!hasColumn('suppliers', 'min_order_amount')) conn.exec('ALTER TABLE suppliers ADD COLUMN min_order_amount INTEGER DEFAULT 0')

  // ---- 放宽 products.compliance_status 的 CHECK 以允许 'suspended' ----
  // P0 修复（mvp-assessment.md 4.3 节）：用 db.transaction() 包装表重建逻辑，保证原子性
  // SQLite 不支持 ALTER TABLE 修改 CHECK 约束，必须重建表；事务包装后失败自动回滚
  const productsSql = (conn.prepare("SELECT sql FROM sqlite_master WHERE name = 'products' AND type = 'table'").get() as any)?.sql || ''
  if (productsSql && !productsSql.includes('suspended')) {
    const migrateProductsCheck = conn.transaction(() => {
      conn.exec(`
        CREATE TABLE products_new (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          category TEXT NOT NULL CHECK(category IN ('gloves','helmet','shoes','clothing','accessories')),
          specifications TEXT NOT NULL DEFAULT '{}',
          certifications TEXT NOT NULL DEFAULT '[]',
          price REAL NOT NULL DEFAULT 0,
          supplier_id TEXT NOT NULL,
          compliance_status TEXT DEFAULT 'pass' CHECK(compliance_status IN ('pass','warning','fail','suspended')),
          brand TEXT DEFAULT '',
          model TEXT DEFAULT '',
          applicable_scenes TEXT DEFAULT '[]',
          not_applicable_scenes TEXT DEFAULT '[]',
          description TEXT DEFAULT '',
          image_url TEXT DEFAULT '',
          stock INTEGER DEFAULT 0,
          delivery_days INTEGER DEFAULT 0,
          min_order_quantity INTEGER DEFAULT 1,
          scene_tags TEXT DEFAULT '[]',
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
        );
        INSERT INTO products_new
          (id, name, category, specifications, certifications, price, supplier_id, compliance_status, brand, model, applicable_scenes, not_applicable_scenes, description, image_url, stock, delivery_days, min_order_quantity, scene_tags, created_at, updated_at)
          SELECT id, name, category, specifications, certifications, price, supplier_id, compliance_status, brand, model, applicable_scenes, not_applicable_scenes, description, image_url, stock, delivery_days, min_order_quantity, scene_tags, created_at, updated_at
          FROM products;
        DROP TABLE products;
        ALTER TABLE products_new RENAME TO products;
        CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
        CREATE INDEX IF NOT EXISTS idx_products_supplier ON products(supplier_id);
      `)
    })
    migrateProductsCheck()
  }
}

// ============================================
// 场景 CRUD（方向1/方向2）
// ============================================

export function getAllScenes(): Scene[] {
  const rows = getDb().prepare('SELECT * FROM scenes ORDER BY id').all() as any[]
  return rows.map(rowToScene)
}

export function getSceneById(id: string): Scene | null {
  const row = getDb().prepare('SELECT * FROM scenes WHERE id = ?').get(id) as any
  return row ? rowToScene(row) : null
}

export function insertScene(scene: Scene): void {
  getDb().prepare(`
    INSERT OR REPLACE INTO scenes (id, name, label, description, keywords, required_ppe)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    scene.id, scene.name, scene.label, scene.description || '',
    JSON.stringify(scene.keywords || []),
    JSON.stringify(scene.requiredPPE || [])
  )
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

// ============================================
// 产品 CRUD
// ============================================

export function getAllProducts(): Product[] {
  const rows = getDb().prepare(`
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

export function getProductById(id: string): Product | null {
  const row = getDb().prepare(`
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

export function getProductsByCategory(category: ProductCategory): Product[] {
  const rows = getDb().prepare(`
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

export function searchProducts(params: {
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

  const rows = getDb().prepare(sql).all(...bindings) as any[]
  return rows.map(rowToProduct)
}

export function insertProduct(p: Product): void {
  getDb().prepare(`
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
    INSERT OR REPLACE INTO compliance_rules
      (id, name, category, standard, description, is_required, scene, rule_type, required_value, operator)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    r.id, r.name, r.category, r.standard, r.description, r.isRequired ? 1 : 0,
    r.scene || '', r.ruleType || 'certification', r.requiredValue || '', r.operator || 'contains'
  )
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

// ============================================
// 工具调用审计日志（决策 3.3，供 T03 调用）
// ============================================

export function insertToolCallLog(log: ToolCallLog): void {
  getDb().prepare(`
    INSERT INTO tool_call_logs
      (id, tool_name, input_summary, output, duration_ms, success, error, triggered_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    log.id, log.toolName, log.inputSummary, log.output, log.durationMs,
    log.success ? 1 : 0, log.error || null, log.triggeredBy || null, log.createdAt
  )
}

// ============================================
// 联网搜索缓存（决策 3.2 缓存复用，TTL 取 WEB_SEARCH_CACHE_TTL）
// ============================================

/**
 * 按 query 查询未过期的缓存结果。
 * @returns 已解析的结果对象；未命中或已过期返回 null。
 */
export function getWebSearchCache(query: string): any | null {
  const row = getDb().prepare(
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
 * @param ttlSeconds  存活秒数
 */
export function insertWebSearchCache(query: string, resultJson: string, ttlSeconds: number): void {
  const id = `wsc_${crypto.createHash('md5').update(query).digest('hex')}`
  // expires_at 与 getWebSearchCache 的 datetime('now') 保持同一格式，确保 TTL 比较正确
  getDb().prepare(`
    INSERT OR REPLACE INTO web_search_cache (id, query, result, expires_at, created_at)
    VALUES (?, ?, ?, datetime('now', '+' || ? || ' seconds'), datetime('now'))
  `).run(id, query, resultJson, ttlSeconds)
}

// ============================================
// 聊天会话（方向1：flowState 持久化于 chat_sessions.context）
// ============================================

export interface ChatSessionRow {
  id: string
  title: string
  /** JSON 字符串，解析为 SessionContext { flowState, extra } */
  context: string
  created_at: string
  updated_at: string
}

/**
 * 创建或更新会话（幂等）。contextJson 为 SessionContext 的 JSON 字符串。
 */
export function upsertChatSession(id: string, title: string, contextJson: string): void {
  const now = new Date().toISOString()
  getDb().prepare(`
    INSERT INTO chat_sessions (id, title, context, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET title = excluded.title, context = excluded.context, updated_at = excluded.updated_at
  `).run(id, title, contextJson, now, now)
}

/**
 * 读取会话（含 JSON 字符串 context）。不存在返回 null。
 */
export function getChatSession(id: string): ChatSessionRow | null {
  const row = getDb().prepare('SELECT * FROM chat_sessions WHERE id = ?').get(id) as ChatSessionRow | undefined
  return row ?? null
}

/**
 * 仅更新会话的 context（JSON 字符串）。
 */
export function updateSessionContext(id: string, contextJson: string): void {
  getDb().prepare(`UPDATE chat_sessions SET context = ?, updated_at = datetime('now') WHERE id = ?`).run(contextJson, id)
}

// ============================================
// 合规审计日志（方向3 信任三件套）
// ============================================

/**
 * 写入一条合规审计日志（审计列全量）。返回生成的日志 ID。
 * 供 auditService.logComplianceCheck 调用。
 */
export function insertComplianceCheckLog(params: LogComplianceCheckParams): string {
  const id = `ccl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  getDb().prepare(`
    INSERT INTO compliance_check_logs
      (id, product_id, scene, status, checks, suggestions, confidence, layer, triggered_by, suspended_by, resolved, resolved_by, resolved_at, resolve_note, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    params.productId, params.scene, params.status,
    JSON.stringify(params.checks || []),
    JSON.stringify(params.suggestions || []),
    params.confidence,
    params.layer,
    params.triggeredBy,
    params.suspendedBy ?? null,
    params.resolved ? 1 : 0,
    params.resolvedBy ?? null,
    params.resolvedAt ?? null,
    params.resolveNote ?? null,
    new Date().toISOString()
  )
  return id
}

/**
 * 审核队列：status='suspended' AND resolved=0 的全部待办。
 */
export function getReviewQueue(): ComplianceCheckLog[] {
  const rows = getDb().prepare(`
    SELECT * FROM compliance_check_logs
    WHERE status = 'suspended' AND resolved = 0
    ORDER BY created_at DESC
  `).all() as any[]
  return rows.map(rowToComplianceCheckLog)
}

/**
 * 人工复核一条挂起日志。
 * - approve：保留原结论。
 * - reject：将结论置为 'fail'（决策 2.3：退出推荐）。
 * 返回复核后的 status。
 */
export function resolveComplianceCheck(
  id: string,
  decision: 'approve' | 'reject',
  note: string,
  reviewer: string
): { status: ComplianceStatus } {
  const conn = getDb()
  const row = conn.prepare('SELECT status FROM compliance_check_logs WHERE id = ?').get(id) as any
  if (!row) {
    throw new Error(`合规审计日志不存在: ${id}`)
  }
  const newStatus: ComplianceStatus = decision === 'approve' ? row.status : 'fail'
  conn.prepare(`
    UPDATE compliance_check_logs
    SET resolved = 1, resolved_by = ?, resolved_at = ?, resolve_note = ?, status = ?
    WHERE id = ?
  `).run(reviewer, new Date().toISOString(), note, newStatus, id)
  return { status: newStatus }
}

function rowToComplianceCheckLog(row: any): ComplianceCheckLog {
  return {
    id: row.id,
    productId: row.product_id,
    scene: row.scene,
    status: row.status,
    checks: JSON.parse(row.checks || '[]'),
    suggestions: JSON.parse(row.suggestions || '[]'),
    confidence: row.confidence,
    layer: row.layer,
    triggeredBy: row.triggered_by,
    suspendedBy: row.suspended_by ?? null,
    resolved: row.resolved === 1,
    resolvedBy: row.resolved_by ?? null,
    resolvedAt: row.resolved_at ?? null,
    resolveNote: row.resolve_note ?? null,
    createdAt: row.created_at
  }
}

// ============================================
// 统计查询
// ============================================

export function getStats(): { products: number; suppliers: number; rules: number; scenes: number } {
  const conn = getDb()
  return {
    products: (conn.prepare('SELECT COUNT(*) as c FROM products').get() as any).c,
    suppliers: (conn.prepare('SELECT COUNT(*) as c FROM suppliers').get() as any).c,
    rules: (conn.prepare('SELECT COUNT(*) as c FROM compliance_rules').get() as any).c,
    scenes: (conn.prepare('SELECT COUNT(*) as c FROM scenes').get() as any).c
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

  const conn = getDb()
  const row = conn.prepare(
    'SELECT last_seq FROM proposal_sequences WHERE date = ?'
  ).get(dateStr) as { last_seq: number } | undefined

  const nextSeq = row ? row.last_seq + 1 : 1

  if (row) {
    conn.prepare('UPDATE proposal_sequences SET last_seq = ? WHERE date = ?').run(nextSeq, dateStr)
  } else {
    conn.prepare('INSERT INTO proposal_sequences (date, last_seq) VALUES (?, ?)').run(dateStr, nextSeq)
  }

  return `PR-${dateStr}-${String(nextSeq).padStart(3, '0')}`
}

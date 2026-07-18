/**
 * 数据库初始化与连接管理
 * 使用 better-sqlite3（同步 API，零依赖）
 *
 * Phase 1 增量：
 * - 新增 scenes / chat_sessions / tool_call_logs / web_search_cache / compliance_check_logs 表
 * - products / compliance_rules / suppliers 增加字段列（经 runMigrations 幂等迁移）
 * - compliance_check_logs 具备全部审计列（confidence/layer/triggered_by/suspended_by/resolved...）
 *
 * 步骤 5 重构（mvp-assessment.md 4.2 节）：
 * - CRUD 与 row 转换全部迁移到 repositories/ 层
 * - 本文件只保留 getDb / closeDb（连接管理）与 runMigrations（幂等迁移）
 * - Repository 是数据访问的唯一 owner
 */

import Database from 'better-sqlite3'
import path from 'path'
import fs from 'fs'
import { DB_PATH } from '../config'
import { logger } from '../utils/logger'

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

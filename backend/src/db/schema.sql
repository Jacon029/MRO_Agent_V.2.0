-- ============================================
-- MRO 合规采购助手 — 数据库 Schema
-- 使用 SQLite，3 张核心表
-- ============================================

-- 供应商表
CREATE TABLE IF NOT EXISTS suppliers (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    certifications TEXT NOT NULL DEFAULT '[]',  -- JSON array
    rating      REAL NOT NULL DEFAULT 0,
    main_categories TEXT NOT NULL DEFAULT '[]', -- JSON array
    contact_phone   TEXT DEFAULT '',
    contact_email   TEXT DEFAULT '',
    contact_address TEXT DEFAULT '',
    created_at  TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 产品表
CREATE TABLE IF NOT EXISTS products (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    category    TEXT NOT NULL CHECK(category IN ('gloves','helmet','shoes','clothing','accessories')),
    specifications TEXT NOT NULL DEFAULT '{}',   -- JSON object
    certifications TEXT NOT NULL DEFAULT '[]',   -- JSON array
    price       REAL NOT NULL DEFAULT 0,
    supplier_id TEXT NOT NULL,
    compliance_status TEXT DEFAULT 'pass' CHECK(compliance_status IN ('pass','warning','fail')),
    brand       TEXT DEFAULT '',
    model       TEXT DEFAULT '',
    applicable_scenes    TEXT DEFAULT '[]',      -- JSON array
    not_applicable_scenes TEXT DEFAULT '[]',     -- JSON array
    description TEXT DEFAULT '',
    image_url   TEXT DEFAULT '',
    created_at  TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at  TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
);

-- 合规规则表
CREATE TABLE IF NOT EXISTS compliance_rules (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    category    TEXT NOT NULL CHECK(category IN ('gloves','helmet','shoes','clothing','accessories')),
    standard    TEXT NOT NULL,
    description TEXT NOT NULL,
    is_required INTEGER NOT NULL DEFAULT 1,     -- 1 = true, 0 = false
    created_at  TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
CREATE INDEX IF NOT EXISTS idx_products_supplier ON products(supplier_id);
CREATE INDEX IF NOT EXISTS idx_compliance_rules_category ON compliance_rules(category);
CREATE INDEX IF NOT EXISTS idx_suppliers_rating ON suppliers(rating DESC);

-- 方案流水号表（按日期递增）
CREATE TABLE IF NOT EXISTS proposal_sequences (
    date        TEXT PRIMARY KEY,  -- 'YYYYMMDD'
    last_seq    INTEGER NOT NULL DEFAULT 0
);

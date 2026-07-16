-- ============================================
-- MRO 合规采购助手 — 数据库 Schema（Phase 1 增量）
-- 使用 SQLite。
-- 设计原则：所有新增以 CREATE TABLE IF NOT EXISTS + 列迁移（见 database.ts runMigrations）保证可重复运行。
-- ============================================

-- 供应商表
CREATE TABLE IF NOT EXISTS suppliers (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    certifications TEXT NOT NULL DEFAULT '[]',  -- JSON array
    rating      REAL NOT NULL DEFAULT 0,
    main_categories TEXT NOT NULL DEFAULT '[]', -- JSON array
    delivery_regions TEXT NOT NULL DEFAULT '[]', -- JSON array（新增：可配送区域）
    lead_time_days INTEGER NOT NULL DEFAULT 0,   -- 新增：平均交货周期（天）
    min_order_amount INTEGER NOT NULL DEFAULT 0, -- 新增：最小起订金额（元）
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
    compliance_status TEXT DEFAULT 'pass' CHECK(compliance_status IN ('pass','warning','fail','suspended')),
    brand       TEXT DEFAULT '',
    model       TEXT DEFAULT '',
    applicable_scenes    TEXT DEFAULT '[]',      -- JSON array
    not_applicable_scenes TEXT DEFAULT '[]',     -- JSON array
    description TEXT DEFAULT '',
    image_url   TEXT DEFAULT '',
    stock INTEGER DEFAULT 0,                      -- 新增：库存数量
    delivery_days INTEGER DEFAULT 0,              -- 新增：交货周期（天）
    min_order_quantity INTEGER DEFAULT 1,         -- 新增：最小起订量
    scene_tags TEXT DEFAULT '[]',                 -- 新增：适用场景标签 JSON array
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
    scene       TEXT DEFAULT '',                -- 新增：适用场景（空=全场景）
    rule_type   TEXT DEFAULT 'certification',    -- 新增：判定维度
    required_value TEXT DEFAULT '',              -- 新增：期望值（operator 右操作数）
    operator    TEXT DEFAULT 'contains',         -- 新增：操作符
    created_at  TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 方案流水号表（按日期递增）
CREATE TABLE IF NOT EXISTS proposal_sequences (
    date        TEXT PRIMARY KEY,  -- 'YYYYMMDD'
    last_seq    INTEGER NOT NULL DEFAULT 0
);

-- ============================================
-- 方向1/方向2/方向3 新增表
-- ============================================

-- 场景表（6 大作业场景）
CREATE TABLE IF NOT EXISTS scenes (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    label       TEXT DEFAULT '',
    description TEXT DEFAULT '',
    keywords    TEXT NOT NULL DEFAULT '[]',     -- JSON array
    required_ppe TEXT NOT NULL DEFAULT '[]',     -- JSON array
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 会话表（承载状态机 flowState）
CREATE TABLE IF NOT EXISTS chat_sessions (
    id          TEXT PRIMARY KEY,
    title       TEXT DEFAULT '',
    context     TEXT NOT NULL DEFAULT '{}',      -- JSON：含 flowState
    created_at  TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 工具调用审计日志（决策 3.3：每次 AI/工具调用必写）
CREATE TABLE IF NOT EXISTS tool_call_logs (
    id              TEXT PRIMARY KEY,
    tool_name       TEXT NOT NULL,
    input_summary   TEXT DEFAULT '',
    output          TEXT DEFAULT '',
    duration_ms     INTEGER NOT NULL DEFAULT 0,
    success         INTEGER NOT NULL DEFAULT 1,  -- 0/1
    error           TEXT DEFAULT '',
    triggered_by    TEXT DEFAULT '',             -- 'rule' | 'ai' | 'human'
    created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 联网搜索缓存（TTL 24h，方向3）
CREATE TABLE IF NOT EXISTS web_search_cache (
    id          TEXT PRIMARY KEY,
    query       TEXT NOT NULL,
    result      TEXT NOT NULL DEFAULT '{}',     -- JSON
    expires_at  TEXT NOT NULL,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 合规审计日志（方向3 信任三件套：含全部审计列）
CREATE TABLE IF NOT EXISTS compliance_check_logs (
    id              TEXT PRIMARY KEY,
    product_id      TEXT,
    scene           TEXT DEFAULT '',
    status          TEXT CHECK(status IN ('pass','warning','fail','suspended')),
    checks          TEXT DEFAULT '[]',          -- JSON：ComplianceCheckItem[]
    suggestions     TEXT DEFAULT '[]',          -- JSON array
    confidence      REAL DEFAULT 0,             -- L3 置信度；非 suspended 记 1.0
    layer           TEXT DEFAULT '',            -- 触发主导层 'hard_rule'|'scene'|'ai'
    triggered_by    TEXT DEFAULT '',            -- 'rule'|'ai'|'human'
    suspended_by    TEXT DEFAULT NULL,          -- 挂起发起方（system/reviewer id）
    resolved        INTEGER DEFAULT 0,          -- 0/1 是否已人工复核
    resolved_by     TEXT DEFAULT NULL,          -- 复核人
    resolved_at     TEXT DEFAULT NULL,          -- 复核时间
    resolve_note    TEXT DEFAULT NULL,          -- 复核备注
    created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ============================================
-- 索引
-- ============================================
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
CREATE INDEX IF NOT EXISTS idx_products_supplier ON products(supplier_id);
CREATE INDEX IF NOT EXISTS idx_compliance_rules_category ON compliance_rules(category);
CREATE INDEX IF NOT EXISTS idx_suppliers_rating ON suppliers(rating DESC);
CREATE INDEX IF NOT EXISTS idx_compliance_check_logs_status ON compliance_check_logs(status);
CREATE INDEX IF NOT EXISTS idx_compliance_check_logs_review ON compliance_check_logs(status, resolved);
CREATE INDEX IF NOT EXISTS idx_tool_call_logs_created ON tool_call_logs(created_at);

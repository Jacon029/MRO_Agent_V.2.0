# MRO 合规采购助手 — 产品优化 PRD

## 一、产品现状评估

### 1.1 整体判断

当前产品处于"**架构骨架搭好了但核心逻辑是空壳**"的状态。前后端分层、Agent ReAct 循环、Function Calling 工具系统、多级降级搜索等基础设施均已搭建，但**最关键的业务逻辑（合规校验、推荐评分）是假的或矛盾的**，数据层严重不足，多个已实现的模块未接入主流程。

### 1.2 核心问题清单（按严重程度排序）

| 级别 | 问题 | 代码位置 | 影响 |
|------|------|----------|------|
| **P0** | 合规校验硬编码 pass | `complianceService.ts` L54-61 | 所有产品一律"通过"，合规引擎形同虚设 |
| **P0** | 合规AI提示词信息不足 | `prompts/compliance-check.md` | AI 只收到产品名+场景标签，不知道产品有没有GB认证，只能猜 |
| **P0** | 推荐评分正负关键词相同 | `productService.ts` L40-41 | construction: positive=['建筑工地'], negative=['建筑工地']，一个产品同时+40分又-30分 |
| **P0** | 数据量极少 | `data/products.ts` | 仅20个产品（10安全帽+10手套），6个供应商但产品全部挂在s001一家，shoes/clothing/accessories 三个品类零数据 |
| **P0** | 场景硬编码为2个 | `types/requirement.ts` L1 | `SceneType = 'construction' \| 'welding'`，无法支持化工、电力、冶金等常见MRO场景 |
| **P1** | Agent工具调用记录丢失 | `agentService.ts` L148 | `toolCallRecords` 数组初始化后从未填充，返回给前端永远是空数组 |
| **P1** | 联网搜索未接入主流程 | `routes/index.ts` | `webSearchService` 只被 `priceComparisonService` 调用，需求分析和推荐流程均未使用 |
| **P1** | 供应商筛选有提示词无服务 | `prompts/supplier-screening.md` | 提示词写好了但没有对应的 service 实现 |
| **P1** | productService/webSearchService 绕过 aiService | `productService.ts` L150, `webSearchService.ts` L207 | 直接 `fetch(DEEPSEEK_API_URL)`，不走统一的 aiService，无法统一管理重试/降级/日志 |
| **P1** | Agent Chat 无会话历史 | `agentService.ts` L116 | 每次请求生成新 sessionId，不保留历史消息，无法多轮对话 |
| **P2** | 过度 console.log | 全局 | 数百条调试日志，影响性能和可读性 |
| **P2** | 前端状态竞态 | `useAIAnalysis.ts` 等 hooks | 异步操作未做竞态保护 |

### 1.3 当前产品流程

```
用户输入需求 → AI分析(场景识别+产品拆解) → 合规校验(假) → 产品推荐(矛盾) → 方案生成(汇总)
                                                        ↓
                                                  Agent Chat(无记忆)
```

**结论：产品"跑得通"但"跑不对"，用户看到的结果是虚假的。**

---

## 二、大改决策

### 2.1 产品路径：需要中度重构（非推倒重来）

**结论：路径骨架保留，但需要打通断点 + 增加回溯能力。**

理由：
- 当前5步流程（输入→分析→合规→推荐→方案）的**业务逻辑是对的**，企业MRO采购确实走这个路径
- 但当前路径是**单向线性**的，用户无法回溯修改，也无法在推荐阶段发现合规问题时反向触发合规复查
- 多个已实现能力（联网比价、供应商筛选）未接入路径，用户感知不到
- Agent Chat 与主流程**完全割裂**，无法在流程中随时咨询

改动方向：保持5步骨架，改为**可回溯的网状流程**，并将 Agent Chat 从独立页面改为**全程可调用的侧边助手**。

### 2.2 核心引擎：需要大改（重写合规引擎和推荐引擎）

**结论：合规引擎必须重写，推荐引擎必须修复，AI引擎需要重构提示词和会话管理，Agent引擎需要补全工具调用记录。**

| 引擎 | 改动级别 | 理由 |
|------|----------|------|
| 合规引擎 | **重写** | 当前是假的（硬编码pass），必须基于真实规则+产品数据做校验，AI只做补充判断 |
| 推荐引擎 | **大改** | 降级评分逻辑矛盾（正负关键词相同），LLM评分绕过aiService，5维评分设计合理但需修复实现 |
| AI引擎 | **中度重构** | 提示词信息不足、productService/webSearchService绕过aiService直接调API、无会话管理 |
| Agent引擎 | **补全** | ReAct循环实现正确，但工具调用记录丢失、无会话历史、工具集不够（缺供应商筛选、联网搜索） |

### 2.3 数据层：需要大改（扩数据 + 加表 + 接管道）

**结论：数据结构需扩展（加会话表、工具记录表、搜索缓存表），数据量需大幅扩充（20→200+产品），爬虫数据需接入数据库。**

理由：
- 当前3张表（products/suppliers/compliance_rules）不足以支撑完整功能
- 20个产品+1家供应商无法产生有意义的推荐结果
- 爬虫数据（webSearchService搜索到的电商产品）未持久化，每次搜索即丢弃
- 合规规则缺少场景维度（当前只有品类维度），无法区分"建筑工地用安全帽"和"焊接用安全帽"的不同合规要求

---

## 三、优化后的产品路径设计

### 3.1 新路径流程

```
┌──────────────────────────────────────────────────────────────────┐
│                    MRO 合规采购助手 — 优化后路径                    │
├──────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌──────────┐     ┌──────────┐     ┌──────────┐                │
│  │ 1.需求输入 │────→│ 2.AI分析  │────→│ 3.合规校验 │                │
│  │ (自然语言) │     │(场景+拆解) │     │(规则+AI)  │                │
│  └──────────┘     └─────┬────┘     └─────┬────┘                │
│       ↑                  │               │                      │
│       │              可回溯修改          可回溯修改                 │
│       │                  ↓               ↓                      │
│       │            ┌──────────┐   ┌──────────┐                  │
│       │            │ 供应商筛选 │   │ 4.产品推荐 │                  │
│       │            │ (新增步骤) │←→│(评分+排序) │                  │
│       │            └─────┬────┘   └─────┬────┘                  │
│       │                  │              │                        │
│       │                  ↓              ↓                        │
│       │            ┌──────────┐   ┌──────────┐                  │
│       └────────────│ 6.比价参考 │←→│ 5.方案生成 │                  │
│                    │ (联网数据) │   │ (汇总+PDF) │                  │
│                    └──────────┘   └──────────┘                  │
│                                                                  │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │              Agent 侧边助手（全程可用）                     │   │
│  │  · 在任意步骤可唤起对话                                    │   │
│  │  · 携带当前步骤上下文（场景、品类、已选产品）               │   │
│  │  · 支持多轮对话（会话历史持久化）                          │   │
│  │  · 可调用全部工具（搜索、合规、推荐、供应商筛选、比价）     │   │
│  └──────────────────────────────────────────────────────────┘   │
│                                                                  │
└──────────────────────────────────────────────────────────────────┘
```

### 3.2 关键路径变更说明

| 变更 | 原路径 | 新路径 | 理由 |
|------|--------|--------|------|
| 增加供应商筛选步骤 | 无独立步骤 | 在合规校验后、推荐前增加 | 当前供应商筛选提示词已有但无服务实现，MRO采购中供应商资质筛选是独立决策环节 |
| 增加比价参考 | 无 | 方案生成阶段可触发联网比价 | webSearchService已实现但未接入主流程，比价结果辅助用户决策 |
| Agent Chat 改为侧边栏 | 独立页面，与主流程互斥 | 全程可调用的侧边助手 | 当前Agent与主流程完全割裂，用户在流程中遇到问题无法咨询 |
| 支持回溯修改 | 单向线性 | 任意步骤可回退修改 | 采购需求经常需要迭代调整，当前线性流程无法回退 |
| 合规校验结果反馈到推荐 | 无关联 | 合规fail的产品在推荐阶段降权或排除 | 当前合规和推荐是两个孤立环节，不合规产品仍可能被推荐 |

---

## 四、优化后的核心引擎设计

### 4.1 合规引擎（重写）

#### 当前问题
```
complianceService.ts L54-61:
  status: 'pass' as ComplianceStatus,  // 硬编码！所有规则一律通过
  message: '符合标准要求',               // 假消息
```

#### 重写设计

**核心原则：规则先行，AI补充。不再让AI"猜"合规性，而是用结构化规则做硬校验，AI只做规则未覆盖的补充判断。**

```typescript
// 合规校验流程（重写后）
function checkProductCompliance(product, scene, rules): ComplianceResult {
  const checks: ComplianceCheckItem[] = []

  // 第一层：硬规则校验（基于产品数据 vs 规则要求）
  for (const rule of rules) {
    const checkResult = evaluateRule(product, rule, scene)
    checks.push(checkResult)
  }

  // 第二层：场景适配校验（基于产品场景标签 vs 当前场景）
  const sceneCheck = checkSceneCompatibility(product, scene)
  checks.push(sceneCheck)

  // 第三层：AI补充校验（传入完整产品信息，让AI做规则未覆盖的判断）
  const aiCheck = await analyzeWithAI({
    product: {  // 传入完整产品信息，不再只传名称
      name: product.name,
      category: product.category,
      certifications: product.certifications,       // 认证信息
      specifications: product.specifications,       // 规格参数
      supplier: product.supplier,                   // 供应商资质
      applicableScenes: product.applicableScenes    // 适用场景
    },
    scene: scene,
    rules: rules                                   // 当前应用的规则列表
  })

  // 综合判定
  const overallStatus = aggregateStatus(checks)
  return { productId, productName, status: overallStatus, checks, suggestions }
}
```

**evaluateRule 规则评估逻辑（新增）：**

| 规则类型 | 评估方式 | 示例 |
|----------|----------|------|
| 标准认证类 | 检查 `product.certifications` 是否包含规则要求的标准号 | 规则要求 GB 2811-2019，产品 certifications 包含 → pass；不包含 → fail |
| 场景适配类 | 检查 `product.applicableScenes` 是否包含当前场景，`notApplicableScenes` 是否排除当前场景 | 产品标记"不适用于焊接"但场景是焊接 → fail |
| 供应商资质类 | 检查 `supplier.certifications` 是否包含规则要求的资质 | 规则要求LA劳安认证，供应商无 → warning |
| 规格参数类 | 检查 `product.specifications` 关键字段是否满足场景要求 | 焊接场景要求面罩遮光号≥10，产品规格无此参数 → warning |

**合规AI提示词重写（compliance-check.md）：**

```markdown
你是MRO工业品采购合规专家。请基于以下完整产品信息，判断产品在指定场景下的合规性。

## 产品信息
- 名称：{productName}
- 品类：{category}
- 认证：{certifications}
- 规格：{specifications}
- 供应商：{supplierName}（资质：{supplierCerts}，评分：{supplierRating}）
- 适用场景：{applicableScenes}
- 不适用场景：{notApplicableScenes}

## 当前应用场景
{sceneLabel}

## 已应用的合规规则及结果
{ruleResults}

## 你的任务
基于以上信息，判断规则未覆盖的合规风险，重点关注：
1. 产品规格是否满足该场景的特殊安全要求
2. 认证标准是否为最新有效版本
3. 供应商资质是否充分
4. 是否存在已知的安全隐患

返回JSON：
{
  "status": "pass" | "warning" | "fail",
  "riskPoints": ["风险点1", "风险点2"],
  "suggestions": ["建议1", "建议2"]
}
```

### 4.2 推荐引擎（大改）

#### 当前问题
```
productService.ts L40-41:
  case 'construction':
    return { positive: ['建筑工地'], negative: ['建筑工地'] }  // 正负相同！
```
一个产品同时命中 positive（+40分）和 negative（-30分），净得分+10，逻辑矛盾。

#### 大改设计

**1. 修复降级评分逻辑：**

positive 和 negative 必须是互补而非相同的。正确逻辑：
- positive = 场景关键词（命中则加分，表示适用）
- negative = 不适用场景关键词（命中则减分，表示不适用）

```typescript
const getSceneKeywords = (scene: SceneType): { positive: string[]; negative: string[] } => {
  switch (scene) {
    case 'construction':
      return {
        positive: ['建筑工地', '一般作业', '施工', '重体力'],      // 适用场景词
        negative: ['消防', '应急救援', '高温作业']                  // 不适用场景词
      }
    case 'welding':
      return {
        positive: ['焊接', '热加工', '金属冶炼', '钢铁冶金'],
        negative: ['搬运', '机械加工', '冷环境']                    // 焊接手套不适合搬运
      }
    // ... 新增场景
  }
}
```

**2. LLM评分统一走 aiService：**

当前 `productService.ts` L150 直接 `fetch(DEEPSEEK_API_URL)`，绕过了 aiService 的重试/降级/日志机制。

```typescript
// 修改前：直接调API
const response = await fetch(DEEPSEEK_API_URL, { ... })

// 修改后：走统一 aiService
const response = await aiService.chat([
  { role: 'system', content: systemPrompt },
  { role: 'user', content: JSON.stringify(productSummaries) }
])
```

**3. 合规结果反馈到推荐评分：**

在推荐阶段，将合规校验结果作为评分因子：
- complianceStatus = 'fail' → 排除或大幅降权（matchScore *= 0.3）
- complianceStatus = 'warning' → 适度降权（matchScore *= 0.7）
- complianceStatus = 'pass' → 正常评分

**4. 5维评分权重保持不变（设计合理）：**
```
productMatch: 0.35, priceMatch: 0.25, deliveryMatch: 0.15, quality: 0.15, certification: 0.10
```
但需在 productMatch 维度中引入合规校验结果。

### 4.3 AI引擎（中度重构）

#### 4.3.1 统一AI调用入口

**问题：** productService 和 webSearchService 绕过 aiService 直接调 DeepSeek API。

**方案：** 所有 AI 调用必须走 `aiService.chat()` 或 `aiService.chatWithTools()`，统一管理：
- API Key 和 URL 配置
- 重试和降级策略
- 日志记录
- Token 用量统计

#### 4.3.2 提示词体系重构

| 提示词文件 | 当前问题 | 优化方向 |
|-----------|----------|----------|
| `compliance-check.md` | 只传产品名+场景，信息不足 | 传入完整产品信息（认证、规格、供应商、适用场景）+ 规则结果 |
| `requirement-analysis.md` | 场景仅2选，品类固定5个 | 扩展场景枚举，支持更多品类，增加预算/交期提取 |
| `agent-system.md` | 过于简略，无角色设定和约束 | 增加MRO领域知识、安全合规优先原则、工具使用策略 |
| `supplier-screening.md` | 有提示词无服务 | 新建 supplierService 实现该提示词逻辑 |
| `web-search-extraction.md` | 基本可用 | 增加"标注数据可信度"指令 |

#### 4.3.3 会话管理（新增）

**问题：** agentService 每次请求生成新 sessionId，不保留历史消息。

**方案：** 新增会话管理模块：

```typescript
// 新增：会话存储（内存 + SQLite 持久化）
interface Session {
  id: string
  messages: Message[]       // 完整对话历史
  context: {                // 会话上下文
    scene?: SceneType
    categories?: ProductCategory[]
    selectedProducts?: string[]
  }
  createdAt: string
  updatedAt: string
}

// agentService.chatWithReAct 修改：
// 1. 如果传入 sessionId，加载历史消息
// 2. 新消息追加到历史
// 3. 带历史消息调用 AI
// 4. 持久化更新后的会话
```

### 4.4 Agent引擎（补全）

#### 4.4.1 修复工具调用记录

**问题：** `agentService.ts` L148 `toolCallRecords` 初始化后从未填充。

**方案：** 在 aiService.chatWithTools 的 toolExecutor 回调中，将每次工具调用记录下来：

```typescript
// agentService.ts 修改：
const toolCallRecords: ToolCallRecord[] = []

const aiResponse = await aiService.chatWithTools(
  messages,
  agentTools,
  async (toolName, params) => {
    const startTime = Date.now()
    const result = await executeTool(toolName, params)

    // 记录工具调用（新增）
    toolCallRecords.push({
      id: generateId(),
      toolName,
      arguments: params,
      result: result.success ? result.data : undefined,
      success: result.success,
      error: result.error,
      duration: Date.now() - startTime,
      timestamp: new Date().toISOString()
    })

    return { success: result.success, data: result.data, error: result.error }
  }
)
```

#### 4.4.2 扩展工具集

当前 Agent 仅有4个工具，需要补充：

| 新增工具 | 功能 | 理由 |
|----------|------|------|
| `screen_suppliers` | 供应商筛选（基于 supplier-screening.md 提示词） | 提示词已有但无工具，Agent 无法主动筛选供应商 |
| `search_web_products` | 联网搜索产品/比价 | webSearchService 已实现但未接入 Agent 工具集 |
| `generate_proposal` | 生成采购方案 | Agent 可在对话中直接生成方案 |
| `get_compliance_rules` | 查询合规规则库 | Agent 可主动查询适用规则 |

#### 4.4.3 Agent 系统提示词增强

```markdown
# 优化后的 agent-system.md

你是 MRO 合规采购智能助手，服务于企业采购人员。

## 核心原则
1. **安全合规优先**：任何推荐都必须先通过合规校验，不合规产品不得推荐
2. **数据驱动**：基于工具返回的真实数据回答，不编造产品信息
3. **主动引导**：如果用户需求不明确，主动追问场景、数量、预算等关键信息

## 可用工具
- search_products: 搜索内部产品库
- search_suppliers: 搜索供应商
- check_compliance: 合规校验（必须基于真实产品数据）
- recommend_products: 产品推荐（会自动考虑合规性）
- screen_suppliers: 供应商多维度筛选（新增）
- search_web_products: 联网搜索电商产品/比价（新增）
- get_compliance_rules: 查询合规规则（新增）

## 工作策略
1. 理解用户需求 → 识别场景和品类
2. 查询产品库 → 了解可用产品
3. 合规校验 → 确认产品合规性
4. 推荐产品 → 基于合规结果推荐
5. 如需比价 → 联网搜索

## 重要约束
- 每次只调用一个工具
- 合规校验结果为 fail 的产品，不得在推荐中列为首选
- 联网搜索结果标注数据来源（bocha/tavily/llm）
- 如果数据不足，明确告知用户而非编造
```

---

## 五、优化后的数据层设计

### 5.1 数据结构变更

#### 5.1.1 现有表变更

**products 表 — 新增字段：**

```sql
ALTER TABLE products ADD COLUMN stock INTEGER DEFAULT 0;           -- 库存数量
ALTER TABLE products ADD COLUMN delivery_days INTEGER DEFAULT 7;    -- 预计交期
ALTER TABLE products ADD COLUMN min_order_quantity INTEGER DEFAULT 1; -- 最小起订量
ALTER TABLE products ADD COLUMN scene_tags TEXT DEFAULT '[]';       -- 场景标签（JSON数组，支持多场景）
```

**compliance_rules 表 — 新增字段：**

```sql
ALTER TABLE compliance_rules ADD COLUMN scene TEXT DEFAULT '';       -- 适用场景（空=通用）
ALTER TABLE compliance_rules ADD COLUMN rule_type TEXT DEFAULT 'certification'; -- 规则类型：certification/scene/supplier/spec
ALTER TABLE products ADD COLUMN required_value TEXT DEFAULT '';      -- 规则要求的值（如标准号、资质名）
```

**suppliers 表 — 新增字段：**

```sql
ALTER TABLE suppliers ADD COLUMN delivery_regions TEXT DEFAULT '[]';  -- 交付区域
ALTER TABLE suppliers ADD COLUMN lead_time_days INTEGER DEFAULT 7;    -- 平均交期
ALTER TABLE suppliers ADD COLUMN min_order_amount REAL DEFAULT 0;     -- 最小订单金额
```

#### 5.1.2 新增表

```sql
-- 会话历史表
CREATE TABLE IF NOT EXISTS chat_sessions (
    id          TEXT PRIMARY KEY,
    title       TEXT DEFAULT '',
    messages    TEXT NOT NULL DEFAULT '[]',    -- JSON array of messages
    context     TEXT DEFAULT '{}',             -- JSON: { scene, categories, selectedProducts }
    created_at  TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 工具调用记录表
CREATE TABLE IF NOT EXISTS tool_call_logs (
    id          TEXT PRIMARY KEY,
    session_id  TEXT,
    tool_name   TEXT NOT NULL,
    arguments   TEXT NOT NULL DEFAULT '{}',    -- JSON
    result      TEXT,                          -- JSON
    success     INTEGER NOT NULL DEFAULT 0,
    error       TEXT,
    duration_ms INTEGER DEFAULT 0,
    created_at  TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (session_id) REFERENCES chat_sessions(id)
);

-- 联网搜索缓存表
CREATE TABLE IF NOT EXISTS web_search_cache (
    id          TEXT PRIMARY KEY,
    keyword     TEXT NOT NULL,
    result      TEXT NOT NULL,                 -- JSON
    source      TEXT NOT NULL,                 -- bocha/tavily/llm
    created_at  TEXT NOT NULL DEFAULT (datetime('now')),
    expires_at  TEXT NOT NULL                  -- 缓存过期时间
);

-- 合规校验记录表
CREATE TABLE IF NOT EXISTS compliance_check_logs (
    id          TEXT PRIMARY KEY,
    product_id  TEXT NOT NULL,
    scene       TEXT NOT NULL,
    status      TEXT NOT NULL,                 -- pass/warning/fail
    checks      TEXT NOT NULL DEFAULT '[]',    -- JSON array
    suggestions TEXT NOT NULL DEFAULT '[]',    -- JSON array
    created_at  TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (product_id) REFERENCES products(id)
);

-- 场景定义表（替代硬编码枚举）
CREATE TABLE IF NOT EXISTS scenes (
    id          TEXT PRIMARY KEY,              -- construction/welding/chemical/electrical/...
    name        TEXT NOT NULL,                 -- 中文名
    description TEXT,
    keywords    TEXT DEFAULT '[]',             -- 触发关键词 JSON array
    required_ppe TEXT DEFAULT '[]',            -- 必需防护用品品类 JSON array
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
```

#### 5.1.3 类型定义变更

```typescript
// types/requirement.ts — 扩展场景和品类
export type SceneType = 'construction' | 'welding' | 'chemical' | 'electrical' | 'mining' | 'general'

// 后续可从 scenes 表动态加载，不再硬编码枚举
```

### 5.2 数据量扩充方案

#### 当前数据量

| 实体 | 当前数量 | 目标数量 | 差距 |
|------|----------|----------|------|
| 产品 | 20 | 200+ | 10倍 |
| 供应商 | 6（实际仅1家挂产品） | 15+ | 2.5倍 |
| 合规规则 | 10 | 30+ | 3倍 |
| 场景 | 2 | 6+ | 3倍 |
| 品类覆盖 | 2/5 | 5/5 | 3个品类缺数据 |

#### 扩充方案

**方案A：人工扩充种子数据（P0，立即执行）**

为每个品类补充至少30个产品，确保：
- 每个品类至少3家供应商
- 每个场景至少有对应品类的产品
- 产品认证信息真实（参考国标）
- 规格参数完整（包含场景相关参数）

数据来源：
- 震坤行(zkh.com)、劳保用品网等公开产品目录
- 各品牌官网产品参数页
- 国标公开数据（GB标准号对应要求）

**方案B：爬虫数据导入（P1，中期执行）**

利用已有的 webSearchService 搜索能力，批量搜索并导入产品数据：

```typescript
// 新增：数据扩充脚本 scripts/importWebProducts.ts
async function importProductsFromWeb() {
  const categories = ['gloves', 'helmet', 'shoes', 'clothing', 'accessories']
  const keywords = ['安全帽', '防护手套', '安全鞋', '防护服', '防护眼镜']

  for (const keyword of keywords) {
    const result = await webSearchService.search(keyword)
    // 将搜索结果转换为 Product 结构并入库
    for (const item of result.products) {
      const product = transformWebProductToProduct(item)
      insertProduct(product)
    }
  }
}
```

**方案C：Excel 批量导入（P1）**

已有 `utils/excelDataConverter.ts`，可利用此工具支持用户上传 Excel 批量导入产品数据。

### 5.3 数据管道设计（爬虫→数据库）

#### 当前问题

`webSearchService` 搜索结果只在 `priceComparisonService` 中使用，搜索完即丢弃，不持久化。

#### 数据管道设计

```
┌──────────────┐     ┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│  搜索触发     │────→│  webSearch    │────→│  LLM结构化    │────→│  数据入库     │
│              │     │  Service      │     │  提取         │     │              │
│ · 比价请求    │     │ (Bocha/Tavily │     │ (extractVia   │     │ · web_search │
│ · 数据扩充    │     │  /LLM兜底)    │     │  LLM)         │     │   _cache表   │
│ · Agent调用   │     │              │     │              │     │ · products表 │
│              │     │              │     │              │     │  (可选导入)   │
└──────────────┘     └──────┬───────┘     └──────────────┘     └──────────────┘
                            │
                            ↓
                     ┌──────────────┐
                     │  缓存检查     │
                     │ (web_search_  │
                     │  cache表)     │
                     │ · 命中→返回   │
                     │ · 未命中→搜索 │
                     └──────────────┘
```

**关键设计：**

1. **搜索缓存**：相同关键词24小时内不重复搜索，直接返回缓存结果
2. **数据分级存储**：
   - 比价场景：结果存入 `web_search_cache`，不导入 products 表（临时数据）
   - 数据扩充场景：结果经人工/AI审核后导入 products 表（永久数据）
3. **数据质量校验**：导入前校验产品名、价格、认证等字段完整性

---

## 六、需求池（P0/P1/P2）

### P0 — 必须完成（产品可用的前提）

| ID | 需求 | 描述 | 验收标准 |
|----|------|------|----------|
| P0-1 | 重写合规校验引擎 | 修复 `complianceService.ts` 硬编码 pass 问题，实现基于产品认证/规格/场景的真实规则校验 | 无认证产品被判定为 fail；认证匹配产品被判定为 pass；AI 传入完整产品信息 |
| P0-2 | 重写合规AI提示词 | `compliance-check.md` 传入完整产品信息（认证、规格、供应商、适用场景） | AI 返回的合规判断基于真实产品数据而非猜测 |
| P0-3 | 修复推荐评分逻辑 | 修复 `productService.ts` 正负关键词相同的问题 | positive 和 negative 不再有交集；不适用场景的产品被正确降权 |
| P0-4 | 扩充种子数据 | 每个品类至少30个产品，至少3家供应商有产品，覆盖全部5个品类和至少4个场景 | 数据库产品数≥150，每品类≥30，shoes/clothing/accessories 有数据 |
| P0-5 | 扩展场景枚举 | SceneType 从2个扩展到至少6个（construction/welding/chemical/electrical/mining/general） | 新场景在需求分析、合规校验、推荐中均可使用 |
| P0-6 | 合规结果反馈到推荐 | 推荐引擎考虑合规校验结果，fail 产品排除或大幅降权 | 合规 fail 的产品不出现在推荐列表前3名 |

### P1 — 应该完成（产品好用的前提）

| ID | 需求 | 描述 | 验收标准 |
|----|------|------|----------|
| P1-1 | 修复Agent工具调用记录 | agentService 中 toolCallRecords 正确填充 | 前端能看到每次工具调用的名称、参数、结果、耗时 |
| P1-2 | 实现Agent会话历史 | 新增 chat_sessions 表，agentService 支持多轮对话 | 同一 sessionId 的多轮对话有上下文记忆 |
| P1-3 | 统一AI调用入口 | productService 和 webSearchService 不再直接调 DeepSeek API，统一走 aiService | 全局搜索 `fetch(DEEPSEEK_API_URL)` 只出现在 aiService.ts |
| P1-4 | 实现供应商筛选服务 | 基于 supplier-screening.md 提示词新建 supplierService | 支持硬性门槛筛选 + 多维度排序 |
| P1-5 | 接入联网搜索到主流程 | 在推荐阶段和Agent工具中可调用 webSearchService | Agent 可通过工具触发联网搜索；推荐结果可展示电商比价 |
| P1-6 | 新增Agent工具 | screen_suppliers、search_web_products、generate_proposal、get_compliance_rules | Agent 工具列表从4个增加到8个 |
| P1-7 | Agent Chat改为侧边助手 | 从独立页面改为全程可调用的侧边栏 | 用户在任意步骤可唤起Agent，携带当前步骤上下文 |
| P1-8 | 联网搜索缓存 | 新增 web_search_cache 表，相同关键词24小时内返回缓存 | 重复搜索不触发API调用 |
| P1-9 | 合规规则增加场景维度 | compliance_rules 表新增 scene 字段，规则可按场景过滤 | 焊接场景的安全帽规则与建筑工地不同 |
| P1-10 | 支持路径回溯 | 用户可在步骤间回退修改 | 从推荐页可回退到合规校验页修改 |

### P2 — 可以优化（提升体验）

| ID | 需求 | 描述 | 验收标准 |
|----|------|------|----------|
| P2-1 | 清理过度console.log | 保留 logger 调用，移除直接 console.log | 代码中 console.log 数量减少90% |
| P2-2 | 修复前端竞态条件 | useAIAnalysis 等 hooks 增加 AbortController | 快速连续请求不会返回过期结果 |
| P2-3 | 增强API错误处理 | 统一错误响应格式，增加错误码体系 | 所有API错误有明确的 error code |
| P2-4 | 合规校验记录持久化 | 新增 compliance_check_logs 表 | 可查询历史合规校验记录 |
| P2-5 | 产品库存和交期 | products 表新增 stock、delivery_days 字段 | 推荐结果展示库存和预计交期 |
| P2-6 | Excel批量导入 | 完善 excelDataConverter 工具 | 用户可上传Excel导入产品数据 |
| P2-7 | 清理空目录 | 删除或填充 MRO_Agent_V.2.0 空目录 | 无空目录残留 |

---

## 七、待确认问题

### 7.1 产品方向

1. **场景范围**：除了 construction/welding/chemical/electrical/mining/general，是否有其他必须支持的场景？是否需要支持自定义场景？
2. **品类范围**：当前5个品类（gloves/helmet/shoes/clothing/accessories）是否足够？是否需要增加耳塞、安全带、防坠器等品类？
3. **Agent定位**：Agent Chat 是定位为"采购咨询助手"（回答问题）还是"采购执行代理"（可以直接操作流程，如自动生成方案）？

### 7.2 数据来源

4. **数据扩充优先级**：先人工扩充种子数据（快但量少）还是先接爬虫批量导入（慢但量大）？还是两条线并行？
5. **电商数据合规性**：联网搜索到的电商产品数据，是否可以直接导入产品库？是否需要人工审核？
6. **供应商数据**：当前6家供应商是否是真实合作伙伴？是否需要对接真实供应商API？

### 7.3 技术选型

7. **搜索API**：当前支持 Bocha 和 Tavily，是否有偏好？是否需要接入更多搜索源（如百度、搜狗）？
8. **会话存储**：会话历史是仅存 SQLite（单机）还是需要支持 Redis（分布式）？预计并发会话数？
9. **前端框架**：当前使用 Ant Design，是否保持？PRD 中涉及的新组件（侧边Agent、路径回溯）是否有UI/UX设计稿？

### 7.4 优先级确认

10. **P0范围确认**：当前 P0 有6项，是否全部需要在第一版完成？还是有取舍？
11. **时间预期**：这次大改的预期时间窗口是多久？是否需要分阶段交付（先修P0让产品可用，再逐步完善P1/P2）？
12. **是否需要完整PRD**：当前为简单PRD模式。是否需要补充竞品分析、竞品象限图等完整PRD内容？

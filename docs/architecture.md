# MRO 合规采购助手 — 产品与架构总览

> 更新时间：2026-07-07

## 一、产品定位

面向 MRO（Maintenance, Repair & Operations）工业品采购场景的智能助手，核心解决**劳保用品**的采购合规与选品问题。用户用自然语言描述采购需求，系统通过 AI 自动解析、合规校验、产品推荐、比价，最终生成一份可导出 PDF 的采购方案。

**支持两个作业场景：**

| 场景 | 标识 | 典型产品 |
|------|------|---------|
| 建筑工地 / 重体力作业 | `construction` | 安全帽、防割手套、安全鞋、防护服 |
| 焊接 / 热加工作业 | `welding` | 焊接手套、安全帽、焊接面罩、焊接防护服 |

---

## 二、用户操作流程（5 步向导）

```
Step 1               Step 2              Step 3              Step 4              Step 5
┌──────────┐        ┌──────────┐        ┌──────────┐        ┌──────────┐        ┌──────────┐
│ 输入需求  │  ───→  │ AI 分析   │  ───→  │ 合规校验  │  ───→  │ 产品推荐  │  ───→  │ 生成方案  │
│          │        │          │        │          │        │          │        │          │
│ 自由文本  │        │ 解析结果  │        │ 合规报告  │        │ 选品+比价 │        │ 采购方案  │
│ 输入     │        │ 确认数量  │        │          │        │          │        │ 导出PDF  │
└──────────┘        └──────────┘        └──────────┘        └──────────┘        └──────────┘
     │                    │                    │                    │                    │
     ▼                    ▼                    ▼                    ▼                    ▼
 POST /api/          前端本地              POST /api/           GET 推荐列表         POST /api/
 requirement/        Zustand               compliance/         + POST /api/        proposal/
 analyze             Store                 check               price-comparison/   generate
                                                               compare             → PDF
```

### Step 1 — 输入需求
- 用户在 TextArea 中输入自然语言需求（如"工地50个工人需要安全帽和防割手套"）
- 提供 3 个示例快速填充
- 支持最多 500 字，带字数统计
- 提交调用 `POST /api/requirement/analyze`

### Step 2 — AI 分析 + 数量确认
- 展示 AI 解析结果：识别场景 + 推荐产品清单（品类、名称、数量）
- **数量来源标签**：用户指定(绿)、系统推断(蓝)、待确认(橙)、待填写(红)
- **强制数量确认**：未确认前禁止进入下一步
- 支持逐条确认或"全部确认"，手动修改数量自动标记为已确认
- 未确认的行黄色高亮，数量为 0 的行红色高亮

### Step 3 — 合规校验
- 展示每个产品与场景的合规检查结果
- 通过/需确认/不合规 三态，带详细检查项
- AI 智能建议作为额外校验项

### Step 4 — 产品推荐 + 比价
- 按品类分组展示推荐产品卡片（名称、价格、供应商、认证、匹配理由）
- 多选产品，调整数量，实时预览总价
- 点击"比价"打开抽屉，并行查询内部库 + 联网电商（1688/淘宝/京东）

### Step 5 — 生成方案
- 展示完整采购方案：产品列表 + 数量 × 单价 = 总价
- 合规率统计
- 导出 PDF 下载

---

## 三、技术架构

```
┌─────────────────────────────────────────────────────────┐
│                      Frontend (React)                    │
│  Vite + TypeScript + Ant Design 5 + Zustand             │
│                                                         │
│  Pages: Input → Analysis → Compliance → Recommend →     │
│         Proposal + AgentChat                            │
│  Stores: useAppStore, useRequirementStore,               │
│          useProposalStore                                │
│  Services: api.ts (axios) → Backend REST                │
└──────────────────────┬──────────────────────────────────┘
                       │ HTTP REST
┌──────────────────────┴──────────────────────────────────┐
│                   Backend (Express)                      │
│  TypeScript + Express + better-sqlite3                   │
│                                                         │
│  Routes: /api/requirement, /api/compliance,              │
│          /api/products, /api/proposal,                   │
│          /api/suppliers, /api/agent,                     │
│          /api/price-comparison                           │
│                                                         │
│  Services: requirementService, complianceService,        │
│            productService, proposalService,              │
│            priceComparisonService, agentService,         │
│            pdfService, webSearchService                  │
│                                                         │
│  AI Layer: aiService (DeepSeek-chat via OpenAI SDK)      │
│            + ReAct Loop (Function Calling)               │
│            + 4 Tools (search_products, search_suppliers, │
│              check_compliance, recommend_products)       │
│                                                         │
│  Prompts: requirement-analysis.md, compliance-check.md   │
│           agent-system.md, supplier-screening.md,        │
│           web-search-extraction.md                       │
└──────────────────────┬──────────────────────────────────┘
                       │ SQL
┌──────────────────────┴──────────────────────────────────┐
│              SQLite Database (better-sqlite3)            │
│  Tables: products, suppliers, compliance_rules           │
│  Seed: 12 产品 + 6 供应商 + 6 合规规则                    │
└─────────────────────────────────────────────────────────┘
```

---

## 四、后端文件清单

### 入口与配置

| 文件 | 用途 |
|------|------|
| `backend/src/server.ts` | 入口，加载 .env 并启动 Express |
| `backend/src/app.ts` | Express 实例，CORS + JSON 中间件 + 路由挂载 + 错误处理 |
| `backend/src/config.ts` | 集中配置：PORT, DEEPSEEK_API_KEY, DB_PATH 等 |

### 路由（Routes）

| 文件 | 端点 | 方法 | 用途 |
|------|------|------|------|
| `routes/index.ts` | `/api/*` | — | 路由聚合入口 |
| `routes/requirementRoutes.ts` | `/api/requirement/analyze` | POST | AI 解析自然语言需求 |
| `routes/complianceRoutes.ts` | `/api/compliance/check` | POST | 合规规则校验 |
| `routes/productRoutes.ts` | `/api/products/recommend` | POST | 产品推荐（带评分） |
| `routes/productRoutes.ts` | `/api/products/category/:category` | GET | 按品类查产品 |
| `routes/proposalRoutes.ts` | `/api/proposal/generate` | POST | 生成采购方案 |
| `routes/proposalRoutes.ts` | `/api/proposal/export-pdf` | POST | 导出方案 PDF |
| `routes/supplierRoutes.ts` | `/api/suppliers` | GET | 供应商列表 |
| `routes/agentRoutes.ts` | `/api/agent/chat` | POST | Agent 自由对话 |
| `routes/priceComparisonRoutes.ts` | `/api/price-comparison/compare` | POST | 内部+联网比价 |

### 服务（Services）

| 文件 | 用途 |
|------|------|
| `services/aiService.ts` | DeepSeek API 封装 + Function Calling ReAct 循环（最多5轮） |
| `services/requirementService.ts` | AI 需求解析 + 降级关键词匹配（多模式正则，不再硬编码50） |
| `services/complianceService.ts` | 合规规则检查 + AI 智能建议 |
| `services/productService.ts` | 产品推荐：LLM 5 维评分 + 规则降级 |
| `services/proposalService.ts` | 方案生成：totalPrice = unitPrice × quantity |
| `services/priceComparisonService.ts` | 比价：内部库 + 联网电商并行查询 |
| `services/agentService.ts` | ReAct Agent 自由对话入口 |
| `services/pdfService.ts` | PDF 方案书生成（PDFKit → HTML → JSON 三级降级） |
| `services/webSearchService.ts` | 联网电商搜索（Bocha → Tavily → LLM 三级降级） |

### 工具（Tools）

| 文件 | 用途 |
|------|------|
| `tools/toolDefinitions.ts` | 4 个 OpenAI Function Calling 工具定义 |
| `tools/toolExecutor.ts` | 工具执行器：参数校验 + 过滤排序 + 格式化 |
| `tools/agentTools.ts` | 工具定义再导出（兼容层） |

### 工具清单

| 工具名 | 能力 | 参数 |
|--------|------|------|
| `search_products` | 按品类/场景/关键词搜索产品 | category?, scene?, keyword?, limit? |
| `search_suppliers` | 按品类/名称搜索供应商 | category?, name?, limit? |
| `check_compliance` | 校验产品合规性 | products[], scene |
| `recommend_products` | 推荐产品组合 | categories[], scene |

### 数据库

| 文件 | 用途 |
|------|------|
| `db/database.ts` | SQLite CRUD：产品、供应商、合规规则 |
| `db/schema.sql` | 建表 DDL（3 张表 + 索引） |
| `db/seed.ts` | 种子数据导入 |

### Prompt 文件

| 文件 | 用途 | 变量 |
|------|------|------|
| `prompts/loader.ts` | Prompt 加载器（缓存 + 模板变量替换） | — |
| `prompts/requirement-analysis.md` | 需求分析 System Prompt | — |
| `prompts/compliance-check.md` | 合规校验 Prompt | `{productName}`, `{sceneLabel}` |
| `prompts/agent-system.md` | Agent Chat System Prompt | — |
| `prompts/supplier-screening.md` | 供应商筛选 Prompt | — |
| `prompts/web-search-extraction.md` | 联网搜索提取 Prompt | `{context}`, `{results}` |

### 类型定义

| 文件 | 主要内容 |
|------|---------|
| `types/requirement.ts` | `SceneType`, `ProductCategory`, `QuantitySource`, `RequirementProduct`, `ParsedRequirement` |
| `types/compliance.ts` | `ComplianceRule`, `ComplianceResult`, `ComplianceStatus`, `RuleLevel` |
| `types/product.ts` | `Product` |
| `types/supplier.ts` | `Supplier` |
| `types/proposal.ts` | `Proposal`, `ProposalProduct` |
| `types/api.ts` | 全部 API 请求/响应类型 |
| `types/agent.ts` | Agent 响应类型 |

### 中间件与工具

| 文件 | 用途 |
|------|------|
| `middlewares/errorHandler.ts` | 全局错误处理 |
| `utils/logger.ts` | Winston 结构化日志（4 类日志按日轮转） |
| `utils/validators.ts` | 输入风控（分类 + 黑名单） |

---

## 五、前端文件清单

### 入口与路由

| 文件 | 用途 |
|------|------|
| `main.tsx` | React 入口 |
| `App.tsx` | 顶层布局 + Steps 向导（5步）+ Agent Chat 切换 |

### 页面（Pages）

| 文件 | 步骤 | 用途 |
|------|------|------|
| `pages/RequirementInput/index.tsx` | Step 1 | 需求输入（TextArea + 示例） |
| `pages/RequirementAnalysis/index.tsx` | Step 2 | AI 分析结果 + 数量确认 |
| `pages/ComplianceCheck/index.tsx` | Step 3 | 合规校验结果 + 检查项详情 |
| `pages/ProductRecommend/index.tsx` | Step 4 | 产品推荐 + 选择 + 比价 |
| `pages/ProposalOverview/index.tsx` | Step 5 | 采购方案 + PDF 导出 |
| `pages/AgentChat/index.tsx` | — | 自由对话（Markdown 渲染 + 工具调用面板） |

### 状态管理（Zustand Stores）

| 文件 | 状态 |
|------|------|
| `stores/useAppStore.ts` | 当前步骤、加载/错误状态、数据版本、步骤过期追踪 |
| `stores/useRequirementStore.ts` | 输入文本、AI 解析结果、选中产品、数量确认 |
| `stores/useProposalStore.ts` | 生成的采购方案 |

### API 服务

| 文件 | 调用的端点 |
|------|-----------|
| `services/api.ts` | axios 实例（baseURL: `/api`） |
| `services/requirementService.ts` | `POST /requirement/analyze` |
| `services/complianceService.ts` | `POST /compliance/check` |
| `services/productService.ts` | `POST /products/recommend` |
| `services/proposalService.ts` | `POST /proposal/generate` + `/proposal/export-pdf` |
| `services/priceComparisonService.ts` | `POST /price-comparison/compare` |
| `services/agentService.ts` | `POST /agent/chat` |
| `services/types.ts` | 前端 API 请求/响应类型定义 |

### Hooks

| 文件 | 用途 |
|------|------|
| `hooks/useComplianceCheck.ts` | 合规校验请求封装 |
| `hooks/useProductRecommend.ts` | 产品推荐请求封装 |
| `hooks/useStepExpiry.ts` | 步骤数据过期检测 |

### 组件

| 文件 | 用途 |
|------|------|
| `components/EmptyState/index.tsx` | 空状态占位（图标 + 描述 + 操作按钮） |
| `components/ErrorAlert/index.tsx` | 错误提示（带重试按钮） |
| `components/LoadingSpinner/index.tsx` | 加载动画 |

### 类型与常量

| 文件 | 用途 |
|------|------|
| `types/requirement.ts` | `SceneType`, `ProductCategory`, `QuantitySource`, `RequirementProduct`, `ParsedRequirement` |
| `types/compliance.ts` | 合规相关类型 |
| `types/product.ts` | `Product` |
| `types/supplier.ts` | `Supplier` |
| `types/proposal.ts` | `Proposal`, `ProposalProduct` |
| `constants/labels.ts` | 场景、品类、合规状态、数量来源的中文标签 |
| `utils/format.ts` | `formatCurrency()`, `formatDate()` |

---

## 六、AI 层详解

### 使用的模型
- **DeepSeek-chat**，通过 OpenAI 兼容 API 调用
- 端点：`https://api.deepseek.com/v1/chat/completions`
- 温度：0.7（对话/工具调用）、0.3（产品评分）、0.1（搜索提取）

### ReAct 循环
```
用户消息 → LLM 判断是否需要工具 → 调用工具 → 返回结果给 LLM → 继续或结束
                                    ↑                    │
                                    └── 最多 5 轮 ──────┘
```
- 单工具连续失败 2 次自动降级禁用
- 超出 5 轮返回最后内容 + `maxLoopExceeded` 标记

### LLM 5 维产品评分

| 维度 | 权重 | 说明 |
|------|------|------|
| productMatch（产品匹配） | 35% | 品类正确、规格满足需求、场景高度匹配 |
| priceMatch（价格匹配） | 25% | 价格竞争力、性价比 |
| deliveryMatch（交付匹配） | 15% | 供应商知名度、推断交期 |
| quality（质量） | 15% | 品牌信誉、材质、认证齐全度 |
| certification（信用/认证） | 10% | 供应商评分、资质齐全度 |

---

## 七、数据库

### 表结构

| 表名 | 记录数 | 主要字段 |
|------|--------|---------|
| `products` | 20 条 | name, category, price, certifications, applicable_scenes, not_applicable_scenes, supplier_id(FK) |
| `suppliers` | 6 条 | name, rating, certifications, main_categories, contact_* |
| `compliance_rules` | 10 条 | name, category, standard, description, is_required |

### 关键产品数据

| 品类 | 产品示例 | 单价范围 |
|------|---------|---------|
| 安全帽 (helmet) | ABS 安全帽、玻璃钢安全帽 | ¥15-35 |
| 防护手套 (gloves) | 防割手套、焊接手套 | ¥8-45 |
| 防护鞋 (shoes) | 钢头安全鞋、防穿刺鞋 | ¥85-150 |
| 防护服 (clothing) | 反光背心、焊工服 | ¥25-180 |
| 配件 (accessories) | 自动变光焊接面罩、护目镜 | ¥45-280 |

---

## 八、数量提取确认机制（v2.0 新增）

### 数量来源四级标记

| 来源 | 含义 | 示例输入 | 前端显示 |
|------|------|---------|---------|
| `explicit` | 用户明确给出数字+量词+产品 | "50顶安全帽" | 绿色"用户指定"，自动确认 |
| `inferred` | 系统从上下文推断 | "工地50个工人"→每人1顶 | 蓝色"系统推断"，需确认 |
| `fallback` | 降级方案关键词提取 | 正则从文本中提取数字 | 橙色"待确认"，需确认 |
| `unknown` | 完全无法确定 | "需要安全帽" | 红色"待填写"，强制输入 |

### 强制确认流程
1. 分析结果返回后，未确认行高亮提示
2. "确认全部数量"按钮批量确认
3. 逐行"确认"按钮单独确认
4. 手动修改数量自动标记为已确认
5. **全部确认前，"确认并进入合规校验"按钮禁用**

---

## 九、数据流核心路径

```
"工地50个工人需要安全帽和手套"
         │
         ▼
[Step 1] RequirementInput → setRawInput()
         │
         ▼ POST /api/requirement/analyze
[Backend] requirementService.analyze()
         │
         ├── AI 路径: DeepSeek ReAct → parseAIResponse()
         │   └── 提取 scene + products[{category, name, quantity, quantitySource}]
         │
         └── 降级路径: fallbackAnalyze()
             └── 关键词匹配 + 多模式正则（不再硬编码 50/1）
         │
         ▼
[Step 2] RequirementAnalysis ← setParsedRequirement()
         │
         ├── 展示产品表格 + 数量来源标签 + 确认按钮
         ├── 用户确认所有数量 → confirmAllQuantities()
         └── 点击"确认并进入合规校验"
         │
         ▼ POST /api/compliance/check
[Step 3] ComplianceCheck ← complianceService.checkProducts()
         │
         ├── DB 查合规规则 + AI 补充建议
         └── 展示 通过/警告/不合规 结果
         │
         ▼
[Step 4] ProductRecommend ← productService.getRecommendedProducts()
         │
         ├── LLM 5 维评分（productMatch 35% + priceMatch 25% + delivery 15%
         │                        + quality 15% + certification 10%）
         ├── 用户选产品 + 调数量 → 实时预览总价
         └── 可选：比价抽屉（内部库 + 联网 1688/淘宝/京东）
         │
         ▼ POST /api/proposal/generate
[Step 5] ProposalOverview ← proposalService.generate()
         │
         ├── totalPrice = unitPrice × quantity
         ├── totalAmount = Σ totalPrice
         ├── complianceRate = 合规产品数 / 总产品数
         └── 导出 PDF（含产品表 + 总价 + 合规说明）
```

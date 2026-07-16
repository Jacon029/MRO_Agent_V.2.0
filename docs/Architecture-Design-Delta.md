# MRO 合规采购助手 — 增量架构设计补丁（Delta）

> 架构师：高见远（Gao） | 基于 `docs/Design-Decisions-MRO.md`（主理人齐活林锁定三大方向）
> 对照基线：`docs/Architecture-Design.md`（原 T01–T05 重构方案）
> 技术栈：Node.js/Express + React/Vite + SQLite + DeepSeek AI（不变）

---

## 0. 当前落地状态核对（Retry 前实测）

用 Glob + 定向 Read 核对了决策纪要要求确认的文件路径，**结论：当前代码仍停留在"原版 3 表基线"，T01–T05 重构尚未落地**。具体证据：

| 核对项 | 预期（重构后） | 实测现状 | 结论 |
|--------|----------------|----------|------|
| `db/schema.sql` | 8 张表（含 scenes/chat_sessions/tool_call_logs/web_search_cache/compliance_check_logs） | 仅 4 张表（suppliers/products/compliance_rules/proposal_sequences） | **未落地** |
| `types/compliance.ts` | `ComplianceStatus` 含 `'suspended'`；`ComplianceRule` 含 `operator`；`ComplianceCheckItem/Result` 含 `confidence/layer` | 原版，无上述字段 | **未落地** |
| `complianceService.ts` | 三层校验 + 裁决契约 + 审计落库 | 单层 AI 判定，无 L1/L2/L3、无 confidence、无写库 | **未落地** |
| `aiService.ts` | 含 `structuredOutput()` + `call()` 统一入口 | 仅 `chat()`/`chatWithTools()` | **未落地** |
| `prompts/compliance-check.md` | 传入产品全信息 + 要求输出 confidence/riskPoints | 原版，仅 productName + sceneLabel | **未落地** |
| `config.ts` | 含 `COMPLIANCE_CONFIDENCE_THRESHOLD` | 无 | **未落地** |
| `data/scenes.ts` / `services/sceneService.ts` | 存在 | 经 Glob 确认不存在 | **[新建]** |
| `data/products.ts` / `data/rules.ts` | 200+ 产品、规则含 operator/requiredValue | 原版 ~20 产品、规则无 operator | **未落地** |

**对 T01 的影响说明**：原 `Architecture-Design.md` 中的 T01（schema/类型/种子）本就属"待做重构"，本次 Delta 在 T01 基础上**叠加**三方向新增字段（operator、审计列、flowState、置信度配置、缺认证/低置信样本）。因此 T01 工程师已完成部分 = **0% 的重构工作量**；原 3 表/原 seed 作为可复用的起点保留。

---

## 1. 变更总览

对比原 `Architecture-Design.md` 的 T01–T05，本次 Delta 受三大方向驱动，增量改动如下：

### 方向1：流程状态机显式化（新增 T06，改造 T04/T05）
- **[新建 T06]** `flow/stateMachine.ts`：前后端同构的 transition table + reducer，**不引 XState**。
- T04 新增 `flowState` 持久化 API（`chat_sessions.context` 承载）。
- T05 的 Steps 改为**由状态机驱动**，任意步骤可经 guard 回退（可回溯网状）。

### 方向2：合规裁决确定性 + AI 建议层边界（重写 T02，新增 T08）
- **[重写 T02]** 合规引擎按**裁决契约**重写：L1→L2 确定性聚合为 baseline；L3（AI）只可 `pass→warning` 升级、**不可翻 fail**（决策 2.1）；置信度低于 `COMPLIANCE_CONFIDENCE_THRESHOLD`（默认 0.85，决策 2.2）即 `suspended`（决策 2.3）。
- **[新建 T08]** `ruleEngine.ts`：实现 `contains/notContains/in/eq/gte/lte/matches`，供 T02 的 L1 调用。
- `ComplianceRule` 增 `operator`；`ComplianceCheckItem` 增 `confidence`/`layer`；`ComplianceResult` 增 `confidence` 且 `status` 允许 `'suspended'`。
- `compliance-check.md` 让 AI 输出 `confidence`（0~1）+ `riskPoints[]` + `riskLevel`。

### 方向3：信任三件套（置信度门槛 + 异常挂起 + 审计留痕）（新增 T07，改造 T02/T03/T04/T05）
- **[新建 T07]** 审计/挂起/审核服务：`compliance_check_logs` 增 `confidence/layer/triggered_by/suspended_by/resolved/resolved_by/resolved_at/resolve_note`；审核队列查询 + resolve 逻辑。
- **挂起触发（任一即 suspended，决策 3.2）**：(a) L3 confidence < 阈值；(b) 规则矛盾（同字段既被要求通过又被判失败）；(c) AI 识别高未知风险（riskLevel=high 且无规则覆盖）。
- **审计留痕**：每次 AI 调用（含失败）均写 `tool_call_logs`（输入摘要/输出/耗时/success，决策 3.3）。
- **挂起处理（决策 2.3）**：suspended 产品**保留在推荐列表**带"待人工确认"徽标 + 进入审核队列；**不计入"合规通过"统计**；方案概览显式标注待确认项。

### 任务基线变化
- 原 T01–T05 保留但内容扩展（叠加三方向字段）。
- 新增 **T06（状态机）**、**T07（信任三件套后端）**、**T08（规则 operator 引擎）**。
- Re-baseline 后任务总数：**8 个（T01–T08）**。

---

## 2. Re-baseline 任务列表（有序、含依赖、文件级）

> 复杂度标记：高 / 中 / 低。依赖遵循"被依赖者先完成"。

### T01：项目基础设施 — Schema + 类型 + 种子 + 规则 operator/审计/置信度字段
| 属性 | 值 |
|------|-----|
| 优先级 | P0 | 
| 依赖 | 无 |
| 复杂度 | 高 |

**涉及文件（14 个）：**

| 文件 | 操作 | 具体改动 |
|------|------|----------|
| `backend/src/db/schema.sql` | [修改] | ①原 5 新表：scenes / chat_sessions / tool_call_logs / web_search_cache / compliance_check_logs；②`compliance_rules` 增 `scene`/`rule_type`/`required_value`/**`operator`**；③`products` 增 `stock`/`delivery_days`/`min_order_quantity`/`scene_tags`；④`compliance_check_logs` 增 **`confidence`/`layer`/`triggered_by`/`suspended_by`/`resolved`/`resolved_by`/`resolved_at`/`resolve_note`**；⑤`chat_sessions.context` 改为 JSON 承载 **`flowState`**；⑥`products.compliance_status` 与 `compliance_check_logs.status` 的 CHECK 放开含 `'suspended'` |
| `backend/src/db/database.ts` | [修改] | 新表 CRUD + `compliance_check_logs` 审计列写入/查询 + `resolveComplianceCheck()` + `getReviewQueue()` + `insertProduct/insertComplianceRule` 含新字段 + `rowToX` 映射 |
| `backend/src/types/compliance.ts` | [修改] | `ComplianceStatus = 'pass'\|'warning'\|'fail'\|'suspended'`；`SceneType → string`；新增 `RuleOperator = 'contains'\|'notContains'\|'in'\|'eq'\|'gte'\|'lte'\|'matches'`、`ComplianceLayer = 'hard_rule'\|'scene'\|'ai'`、`TriggeredBy = 'rule'\|'ai'\|'human'`；`ComplianceRule` 增 `scene`/`ruleType`/`requiredValue`/`operator`；`ComplianceCheckItem` 增 `confidence`/`layer`；`ComplianceResult` 增 `confidence` |
| `backend/src/types/product.ts` | [修改] | `Product` 增 `stock`/`deliveryDays`/`minOrderQuantity`/`sceneTags` |
| `backend/src/types/supplier.ts` | [修改] | `Supplier` 增 `deliveryRegions`/`leadTimeDays`/`minOrderAmount` |
| `backend/src/types/requirement.ts` | [修改] | `SceneType → string`（单一来源在 compliance.ts） |
| `backend/src/types/agent.ts` | [修改] | `ChatSession`/`SessionContext{flowState}`/`ToolCallLog`/`ComplianceCheckLog`（含审计列） |
| `backend/src/data/scenes.ts` | [新建] | 6 场景：construction/welding/chemical/electrical/mining/general（含 keywords/requiredPPE） |
| `backend/src/data/products.ts` | [修改] | 20→200+ 产品，含新字段；**必须包含"缺认证/低置信"样本**（如无有效认证的安全帽、AI 高未知风险产品）以验证 suspended 路径 |
| `backend/src/data/suppliers.ts` | [修改] | 增 `deliveryRegions`/`leadTimeDays`/`minOrderAmount` |
| `backend/src/data/rules.ts` | [修改] | 每条规则增 `scene`/`ruleType`/`requiredValue`/**`operator`**；含可用于触发"规则矛盾(b)"与"低置信(a)"的样本规则 |
| `backend/src/db/seed.ts` | [修改] | 导入 scenes + 新字段导入；幂等 `INSERT OR REPLACE` |
| `backend/src/config.ts` | [修改] | 新增 **`COMPLIANCE_CONFIDENCE_THRESHOLD = 0.85`**、`WEB_SEARCH_CACHE_TTL=86400`、`COMPLIANCE_LOG_ENABLED` |

**验收**：`tsc --noEmit` 通过；`seed.ts` 导入 200+ 产品/6 场景；`compliance_check_logs` 表具备全部审计列。

---

### T06：状态机模块（前后端同构，不引 XState）　**[新建]**
| 属性 | 值 |
|------|-----|
| 优先级 | P1 |
| 依赖 | T01（需 `chat_sessions.context.flowState` 列） |
| 复杂度 | 中 |

**涉及文件（2 个）：**

| 文件 | 操作 | 具体改动 |
|------|------|----------|
| `backend/src/flow/stateMachine.ts` | [新建] | 导出 `FlowState` 联合类型、`FlowEvent` 联合类型、`TRANSITIONS` 转换表、`reducer(state, event, context)`；状态：`IDLE→REQUIREMENT_INPUT→REQUIREMENT_ANALYSIS→COMPLIANCE_CHECK→SUPPLIER_SCREENING→PRODUCT_RECOMMEND→PROPOSAL_OVERVIEW`，子态 `SUSPENDED`/`REVIEW_QUEUE`；guard 函数：`canEnterCompliance(check)`（需求分析完成）、`canEnterProposal(check)`（无未决 fail/suspended 阻塞，suspended 允许进入但标注） |
| `frontend/src/flow/stateMachine.ts` | [新建] | 与后端**同构拷贝**（逻辑一致，纯函数无外部依赖）；不引 XState |

**事件命名（共享知识 §5）**：`NEXT` / `BACK` / `REVISE_REQUIREMENT` / `SUSPEND` / `RESOLVE` / `ENTER_REVIEW_QUEUE`。
**验收**：`reducer` 纯函数单测覆盖全部 guard 拒绝场景与 Agent 回退事件。

---

### T08：规则 operator 引擎　**[新建]**
| 属性 | 值 |
|------|-----|
| 优先级 | P1 |
| 依赖 | T01（`ComplianceRule.operator` 类型） |
| 复杂度 | 低 |

**涉及文件（1 个）：**

| 文件 | 操作 | 具体改动 |
|------|------|----------|
| `backend/src/services/ruleEngine.ts` | [新建] | `evaluate(rule: ComplianceRule, product: Product, scene: Scene): boolean`；按 `rule.operator` 分派：`contains`（product 字段含值）/ `notContains` / `in`（值在枚举数组）/ `eq` / `gte` / `lte` / `matches`（正则）；返回布尔供 L1 判定 |

**验收**：7 种 operator 单测通过；字符串/数值/数组/正则场景全覆盖。

---

### T02：核心引擎层 — 合规引擎（三层 + 裁决契约）+ 推荐引擎 + AI 统一入口
| 属性 | 值 |
|------|-----|
| 优先级 | P0 |
| 依赖 | T01, T07, T08 |
| 复杂度 | 高 |

**涉及文件（5 个）：**

| 文件 | 操作 | 具体改动 |
|------|------|----------|
| `backend/src/services/complianceService.ts` | [修改] | **重写 `checkProducts()`**：①`checkHardRules()` 调 `ruleEngine.evaluate`（L1, `layer='hard_rule'`, confidence=1.0）；②`checkSceneAdaptation()`（L2, `layer='scene'`, confidence=1.0）；③`checkWithAI()` 调 `aiService.structuredOutput`（L3 → status/confidence/riskPoints/riskLevel）；④`aggregateBaseline(L1,L2)` 确定性聚合（fail>warning>pass）；⑤**裁决契约**：`if baseline=='fail' → 'fail'`（AI 不可翻案，决策 2.1）；`elif confidence>=THRESHOLD → (risk? upgrade('warning') : baseline)`；`else → 'suspended'`（决策 2.2）；规则矛盾(b)/AI 高未知风险(c) → `suspended`（决策 3.2）；⑥`ComplianceResult.confidence`：非 suspended=1.0，suspended=L3 confidence 或 0；⑦调 `auditService.logComplianceCheck()` 落 `compliance_check_logs`（含审计列） |
| `backend/src/services/productService.ts` | [修改] | 修复 `calculateFallbackScore()`（positive/negative 互补关键词）；`applyComplianceFeedback()`：fail→排除、warning→×0.7、pass→不变、**suspended→保留并标徽标、不计入 pass**；推荐请求支持含 suspended 的 `complianceResults` |
| `backend/src/services/aiService.ts` | [修改] | 新增 `structuredOutput(messages, schema)`（自动解析 JSON，失败降级返回 null）；新增统一入口 `call(params)`；保留 `chat()`/`chatWithTools()` 为语法糖 |
| `backend/src/prompts/compliance-check.md` | [修改] | 传入完整产品信息（brand/model/specs/certs/price/scene/rulesSummary）；要求 AI 返回 `status`/`confidence`(0~1)/`riskPoints[]`/`riskLevel` |
| `backend/src/services/sceneService.ts` | [新建] | `getAllScenes`/`getSceneById`/`validateScene`/`getSceneKeywords`/`getRequiredPPE`；启动预加载 |

**验收**：缺认证产品→fail；场景不适配→warning；阈值下/高未知风险→suspended；AI 失败→suspended 且仍落 audit 日志；fail 产品在推荐中排除。

---

### T03：Agent 引擎 + 工具层 + 新服务 + 日志填充
| 属性 | 值 |
|------|-----|
| 优先级 | P1 |
| 依赖 | T01, T02 |
| 复杂度 | 高 |

**涉及文件（8 个）：**

| 文件 | 操作 | 具体改动 |
|------|------|----------|
| `backend/src/services/agentService.ts` | [修改] | `chatWithReAct(sessionId?)` 加载历史；结束持久化 `chat_sessions`（含 `context.flowState`）；在工具回调中触发 `tool_call_logs` 写入 |
| `backend/src/tools/toolDefinitions.ts` | [修改] | 新增 `screenSuppliers`/`searchWebProducts`/`generateProposal`/`getComplianceRules`；scene 参数改为动态描述 |
| `backend/src/tools/toolExecutor.ts` | [修改] | 实现 4 工具；**`executeTool()` 统一写 `tool_call_logs`**（输入摘要/输出/耗时/success；**AI 失败也必须记**，决策 3.3） |
| `backend/src/tools/agentTools.ts` | [修改] | 注册 8 工具 + `AGENT_TOOL_NAMES` |
| `backend/src/services/supplierService.ts` | [新建] | `screenSuppliers()` 按品类/区域/交期/起订额筛选；`scoreSupplier()` 多维评分 |
| `backend/src/services/webSearchService.ts` | [修改] | 集成 `web_search_cache`（TTL 24h） |
| `backend/src/prompts/supplier-screening.md` | [修改] | 增强 delivery_regions/lead_time_days/min_order_amount 评估 |
| `backend/src/routes/index.ts` | [修改] | 注册 `sceneRoutes` 等 |

**验收**：sessionId 可续接历史；每次工具/AI 调用在 `tool_call_logs` 有记录；联网搜索 24h 缓存命中。

---

### T07：信任三件套后端 — 审计 / 挂起 / 审核队列　**[新建]**
| 属性 | 值 |
|------|-----|
| 优先级 | P0 |
| 依赖 | T01 |
| 复杂度 | 中 |

**涉及文件（3 个）：**

| 文件 | 操作 | 具体改动 |
|------|------|----------|
| `backend/src/services/auditService.ts` | [新建] | `logComplianceCheck(params)`：写 `compliance_check_logs`（`confidence`/`layer`/`triggered_by`/`suspended_by`/默认 `resolved=0`）；`getReviewQueue()`：查 `status='suspended' AND resolved=0`；`resolveComplianceCheck(id, decision, note, reviewer)`：置 `resolved=1`/`resolved_by`/`resolved_at`/`resolve_note`，`approve` 保留原结论、`reject` 将结论置 `fail` |
| `backend/src/db/database.ts` | [修改] | `insertComplianceCheckLog()`（审计列全量）、`getReviewQueue()`、`resolveComplianceCheck()`、`insertToolCallLog()`（供 T03 调用） |
| `backend/src/routes/complianceRoutes.ts` | [修改] | `POST /api/compliance/resolve`（审核决议）、`GET /api/compliance/review-queue`（待办列表）——路由接入，逻辑委托 T07 |

**验收**：suspended 条目进审核队列；resolve 后从队列移除且审计列完整可回溯；任一裁决可回溯"谁/基于什么输入/什么规则或模型/结论/是否被复核"。

---

### T04：路由层 + 前端 API — 审核队列 resolve + flowState 持久化
| 属性 | 值 |
|------|-----|
| 优先级 | P1 |
| 依赖 | T01, T02, T03, T07 |
| 复杂度 | 中 |

**涉及文件（8 个）：**

| 文件 | 操作 | 具体改动 |
|------|------|----------|
| `backend/src/routes/complianceRoutes.ts` | [修改] | 接入 T07 的 resolve + review-queue 路由 |
| `backend/src/routes/agentRoutes.ts` | [修改] | `GET /api/agent/sessions`、`GET/DELETE /api/agent/sessions/:id`；`POST /api/agent/chat` 支持 `sessionId`；`PUT`/`PATCH` 持久化 `context.flowState` |
| `backend/src/routes/index.ts` | [修改] | 注册审核路由 |
| `frontend/src/services/agentService.ts` | [修改] | `getSessions()`/`getSessionHistory()`/`deleteSession()`；`updateFlowState()` 同步 flowState |
| `frontend/src/services/types.ts` | [修改] | `ChatSession`/`Scene`/`ComplianceCheckItem{confidence,layer}`/`ComplianceResult{confidence,suspended}` |
| `frontend/src/services/complianceService.ts` | [修改] | 适配三层 + confidence/suspended + 审核队列查询 API |
| `frontend/src/services/productService.ts` | [修改] | 推荐请求支持含 suspended 的 `complianceResults` |
| `frontend/src/constants/index.ts` | [修改] | 场景枚举动态化（从 `/api/scenes` 加载） |

**验收**：前端可调审核 resolve；flowState 在后端持久化并可恢复；合规结果正确渲染三层 + confidence。

---

### T05：前端 UI — 状态机 Steps 驱动 + suspended 徽标 + 审核队列 UI
| 属性 | 值 |
|------|-----|
| 优先级 | P1 |
| 依赖 | T04, T06 |
| 复杂度 | 中 |

**涉及文件（9 个）：**

| 文件 | 操作 | 具体改动 |
|------|------|----------|
| `frontend/src/App.tsx` | [修改] | Steps **由 `stateMachine.reducer` 驱动**；点击步骤派发 `NEXT`/`BACK` 经 guard 校验；Sidebar Drawer 常驻；当前步从 flowState 恢复 |
| `frontend/src/stores/useAppStore.ts` | [修改] | 集成状态机 reducer；`stepHistory`/`visitedSteps`；flowState 持久化 |
| `frontend/src/components/AgentSidebar/index.tsx` | [新建] | 侧边助手 Drawer（开合控制，480px，含会话历史） |
| `frontend/src/components/AgentSidebar/style.css` | [新建] | 侧边助手样式 |
| `frontend/src/pages/AgentChat/index.tsx` | [修改] | 适配侧边模式；支持发 `REVISE_REQUIREMENT` 等回退事件 |
| `frontend/src/components/ReviewQueue/index.tsx` | [新建] | 审核队列 UI：列表（confidence/layer/triggered_by）+ approve/reject + 备注 + 审核人 |
| `frontend/src/components/ComplianceBadge/index.tsx` | [新建] | "待人工确认" 徽标 + confidence 展示（suspended 专用） |
| `frontend/src/types/compliance.ts` | [修改] | `ComplianceCheckItem` 增 `layer`/`confidence`；`ComplianceResult` 增 `confidence`/`status:'suspended'` |
| `frontend/src/types/product.ts` | [修改] | `Product` 增 `stock`/`deliveryDays`/`minOrderQuantity`/`sceneTags` |

**验收**：Steps 随状态机跳转并支持 guard 回退；suspended 产品在推荐列表带徽标且方案概览标注待确认；审核队列可 approve/reject 并即时更新。

---

## 3. 数据结构增量

### 3.1 `compliance_check_logs` 表字段扩展（Delta 增量，叠加 T01 原 5 列）

| 字段 | 类型 | 说明 | 来源方向 |
|------|------|------|----------|
| `id` | TEXT PK | 主键 | 原 T01 |
| `product_id` | TEXT | 产品 ID | 原 T01 |
| `scene` | TEXT | 场景 | 原 T01 |
| `status` | TEXT | `'pass'\|'warning'\|'fail'\|'suspended'` | 原 T01 + 方向2 |
| `checks` | TEXT(JSON) | `ComplianceCheckItem[]`（含 confidence/layer） | 原 T01 + 方向2 |
| `suggestions` | TEXT(JSON) | 建议列表 | 原 T01 |
| **`confidence`** | REAL | 0~1，L3 置信度；非 suspended 记 1.0 | **方向2/3 新增** |
| **`layer`** | TEXT | 触发主导层 `'hard_rule'\|'scene'\|'ai'` | **方向2 新增** |
| **`triggered_by`** | TEXT | `'rule'\|'ai'\|'human'` | **方向3 新增** |
| **`suspended_by`** | TEXT | 挂起发起方（system/reviewer id），非 suspended 为 NULL | **方向3 新增** |
| **`resolved`** | INTEGER | 0/1，是否已被人工复核 | **方向3 新增** |
| **`resolved_by`** | TEXT | 复核人 | **方向3 新增** |
| **`resolved_at`** | TEXT | 复核时间（ISO 8601 UTC） | **方向3 新增** |
| **`resolve_note`** | TEXT | 复核备注 | **方向3 新增** |
| `created_at` | TEXT | 创建时间 | 原 T01 |

### 3.2 类型增量（叠加 T01 原扩展）

| 类型 | 字段 | 变更 | 方向 |
|------|------|------|------|
| `ComplianceRule` | `operator: RuleOperator` | **新增** `contains\|notContains\|in\|eq\|gte\|lte\|matches` | 方向2 (T08) |
| `ComplianceCheckItem` | `confidence: number` | **新增**（L1/L2=1.0，L3=AI 值） | 方向2/3 |
| `ComplianceCheckItem` | `layer: ComplianceLayer` | **新增** `'hard_rule'\|'scene'\|'ai'` | 方向2 |
| `ComplianceResult` | `confidence: number` | **新增** | 方向2/3 |
| `ComplianceResult` | `status` | 允许值增 **`'suspended'`** | 方向2 |
| `ChatSession.context` | `flowState: FlowState` | **新增**（承载状态机当前态） | 方向1 (T06) |

```mermaid
classDiagram
    direction TB
    class ComplianceRule {
        +string id
        +string name
        +ProductCategory category
        +string standard
        +string description
        +boolean isRequired
        +string scene
        +RuleType ruleType
        +string requiredValue
        +RuleOperator operator
    }
    class ComplianceCheckItem {
        +string ruleId
        +string ruleName
        +string standard
        +ComplianceStatus status
        +string message
        +RuleLevel level
        +number confidence
        +ComplianceLayer layer
    }
    class ComplianceResult {
        +string productId
        +string productName
        +ProductCategory category
        +ComplianceStatus status
        +ComplianceCheckItem[] checks
        +string[] suggestions
        +number confidence
    }
    class ComplianceCheckLog {
        +string id
        +string productId
        +string scene
        +ComplianceStatus status
        +ComplianceCheckItem[] checks
        +string[] suggestions
        +number confidence
        +ComplianceLayer layer
        +TriggeredBy triggeredBy
        +string suspendedBy
        +boolean resolved
        +string resolvedBy
        +string resolvedAt
        +string resolveNote
    }
    class ChatSession {
        +string id
        +string title
        +Message[] messages
        +SessionContext context
    }
    class SessionContext {
        +FlowState flowState
        +Record~string,any~ extra
    }
    ChatSession --> SessionContext : has
    ComplianceCheckLog --> ComplianceCheckItem : includes
```

---

## 4. 时序图（Mermaid）

### 4.1 合规裁决全流程（L1→L2→L3→仲裁→suspended/审计，体现决策 2.1/2.2/2.3）

```mermaid
sequenceDiagram
    participant Client as 前端
    participant Route as complianceRoutes
    participant CS as ComplianceService
    participant RE as RuleEngine(T08)
    participant SS as SceneService
    participant AI as AIService
    participant AU as AuditService(T07)
    participant DB as Database

    Client->>Route: POST /api/compliance/check {products, scene}
    Route->>CS: checkProducts(products, scene)

    loop 每个产品
        CS->>SS: getSceneById(scene)
        SS-->>CS: Scene{keywords, requiredPPE}

        Note over CS,RE: ===== L1 硬规则校验 (confidence=1.0, layer='hard_rule') =====
        CS->>RE: evaluate(rules, product, scene)  // operator 分派
        RE-->>CS: L1 ComplianceCheckItem[]

        Note over CS: ===== L2 场景适配 (confidence=1.0, layer='scene') =====
        CS->>CS: checkSceneAdaptation(product, scene)
        CS-->>CS: L2 ComplianceCheckItem[]

        Note over CS: baseline = aggregate(L1, L2)  // 确定性

        Note over CS,AI: ===== L3 AI 补充校验 =====
        CS->>AI: structuredOutput(prompt{产品全信息+规则摘要})
        alt AI 调用成功
            AI-->>CS: {status, confidence(0~1), riskPoints[], riskLevel}
        else AI 调用失败 (决策2.2 兜底)
            AI-->>CS: null  // 记 tool_call_logs(success=false)
            CS->>CS: L3 缺失 → 倾向 suspended
        end

        Note over CS: ===== 裁决契约 (决策2.1/2.2/2.3) =====
        alt baseline == 'fail'
            CS->>CS: status='fail'  // AI 不可翻案
        else confidence >= COMPLIANCE_CONFIDENCE_THRESHOLD
            CS->>CS: status = risk? upgrade('warning') : baseline
        else 规则矛盾(b) 或 AI高未知风险(c)
            CS->>CS: status='suspended'
        else 默认低置信
            CS->>CS: status='suspended'  // 决策2.2
        end

        CS->>AU: logComplianceCheck(productId, scene, status, checks, confidence, layer, triggeredBy)
        AU->>DB: INSERT compliance_check_logs (审计列全量)
        Note over AU: suspended → suspended_by='system', resolved=0
        CS-->>Route: ComplianceResult{status, confidence, checks[], suggestions[]}
    end

    Route-->>Client: {success, data:{results}}
```

### 4.2 状态机转换（guard 校验 + Agent 回退事件，方向1）

```mermaid
sequenceDiagram
    participant U as 用户 / Agent
    participant UI as 前端 Steps
    participant SM as stateMachine.reducer(T06)
    participant Store as useAppStore
    participant API as agentRoutes

    Note over SM: 状态集合 IDLE→REQUIREMENT_INPUT→REQUIREMENT_ANALYSIS<br/>→COMPLIANCE_CHECK→SUPPLIER_SCREENING→PRODUCT_RECOMMEND→PROPOSAL_OVERVIEW<br/>子态 SUSPENDED / REVIEW_QUEUE

    U->>UI: 点击步骤 / 提交表单
    UI->>SM: dispatch(event, currentState, context)
    SM->>SM: 查 TRANSITIONS + guard 校验

    alt guard 通过 (如 canEnterCompliance: 需求分析完成)
        SM-->>Store: newState
        Store->>API: PATCH /api/agent/sessions/:id {context.flowState}
        API->>DB: UPDATE chat_sessions SET context
    else guard 拒绝
        SM-->>UI: 拒绝转换 (保持原态)
    end

    Note over U,SM: Agent 侧边助手派发回退事件 (可回溯网状)
    U->>UI: Agent: "修改需求"
    UI->>SM: dispatch(REVISE_REQUIREMENT, COMPLIANCE_CHECK)
    SM-->>Store: → REQUIREMENT_INPUT
```

### 4.3 审核队列 resolve 流程（方向3）

```mermaid
sequenceDiagram
    participant User as 审核员
    participant UI as ReviewQueue UI
    participant API as complianceRoutes
    participant AU as AuditService(T07)
    participant DB as Database

    UI->>API: GET /api/compliance/review-queue
    API->>AU: getReviewQueue()  // status='suspended' AND resolved=0
    AU->>DB: SELECT * FROM compliance_check_logs WHERE status='suspended' AND resolved=0
    DB-->>UI: 待办列表 (confidence/layer/triggered_by)

    User->>UI: 选择条目 → approve / reject + 备注 + 审核人
    UI->>API: POST /api/compliance/resolve {checkLogId, decision, note, reviewer}
    API->>AU: resolveComplianceCheck(id, decision, note, reviewer)
    AU->>DB: UPDATE compliance_check_logs SET resolved=1, resolved_by, resolved_at, resolve_note, status=(approve?原结论:reject→'fail')
    AU-->>UI: {success, data:{newStatus}}
    Note over UI: 列表移除该待办; 前端徽标/统计更新
```

---

## 5. 共享知识（跨文件约定）

1. **裁决状态枚举统一**：`ComplianceStatus = 'pass' | 'warning' | 'fail' | 'suspended'`。前后端类型均引用同一联合类型（后端 `types/compliance.ts` 为单一来源，前端 `types/compliance.ts` 同步）。
2. **置信度 `confidence`**：取值 0~1，**阈值从 `config.COMPLIANCE_CONFIDENCE_THRESHOLD` 读取（默认 0.85）**，不写死。L1/L2 确定性层固定 `1.0`；L3 取 AI 返回值；AI 失败记 `null` 并触发 suspended。
3. **AI 失败也要记 `tool_call_logs`**：`tool_call_logs` 每次 AI/工具调用必写 `input_summary`/`output`/`duration_ms`/`success`（决策 3.3），失败条 `success=false` 仍留存，确保审计闭环。
4. **状态机事件命名（方向1）**：`NEXT` / `BACK` / `REVISE_REQUIREMENT` / `SUSPEND` / `RESOLVE` / `ENTER_REVIEW_QUEUE`；状态机为纯函数 reducer，**前后端同构、不引 XState**。
5. **suspended 处理契约（决策 2.3）**：suspended 产品保留在推荐列表、带"待人工确认"徽标、进入审核队列；**不计入"合规通过"统计**；方案概览显式标注待确认项数量。
6. **数据库迁移**：沿用原 `CREATE TABLE IF NOT EXISTS` + `ALTER TABLE ADD COLUMN`（新增审计列设 DEFAULT），重新运行 `seed.ts` 即可迁移；`compliance_check_logs.status` 的 CHECK 约束放开含 `'suspended'`。

---

## 6. 依赖包

**确认无需新增任何 npm 依赖。**
- 状态机：自研 `flow/stateMachine.ts`（纯函数 + transition table），**明确不引入 XState**。
- 规则引擎：自研 `ruleEngine.ts`（纯 TS 逻辑），无外部依赖。
- 审计/审核：复用现有 better-sqlite3 + Express。
- 前端：复用现有 React + Ant Design（Drawer/Steps/Tag 等组件齐备）+ Zustand。
- AI：沿用 DeepSeek OpenAI 兼容接口（现有 `aiService` 扩展，无新 SDK）。

---

## 7. 任务依赖图

```mermaid
graph LR
    T01[T01: 基础设施<br/>Schema+类型+种子+operator/审计/置信度] --> T06[T06: 状态机模块<br/>flow/stateMachine.ts]
    T01 --> T08[T08: 规则operator引擎<br/>ruleEngine.ts]
    T01 --> T07[T07: 信任三件套后端<br/>审计/挂起/审核]
    T01 --> T02[T02: 核心引擎<br/>三层+裁决契约+AI入口]
    T08 --> T02
    T07 --> T02
    T01 --> T03[T03: Agent引擎<br/>会话+工具+日志]
    T02 --> T03
    T02 --> T04[T04: 路由+前端API<br/>resolve+flowState]
    T03 --> T04
    T07 --> T04
    T04 --> T05[T05: 前端UI<br/>状态机Steps+徽标+审核队列]
    T06 --> T05

    style T01 fill:#ff6b6b,color:#fff
    style T02 fill:#feca57,color:#333
    style T03 fill:#48dbfb,color:#333
    style T04 fill:#1dd1a1,color:#fff
    style T05 fill:#5f27cd,color:#fff
    style T06 fill:#f368e0,color:#fff
    style T07 fill:#ee5253,color:#fff
    style T08 fill:#ff9f43,color:#333
```

**Re-baseline 后任务总数：8 个（T01–T08）。**

---

## 8. 待明确事项（仅限本次 Delta）

| # | 问题 | 当前假设 |
|---|------|----------|
| 1 | 审核 `reject` 后，原 suspended 结论应置为 `fail` 还是保留原 L3 结论？ | 假设：reject → 结论置 `'fail'`（明确不合规，退出推荐） |
| 2 | 规则矛盾(b) 的判定范围：仅限同 `ruleId` 字段，还是同 `category+scene` 维度？ | 假设：同产品同场景内，若一条 required 规则判 pass 而另一条判 fail 即矛盾 |
| 3 | 审核队列是否需分页/筛选（按 scene/confidence）？ | 假设：MVP 不分页，返回全部 `resolved=0` 条目 |
| 4 | flowState 持久化频率？ | 假设：每次状态转换经 guard 通过后落库一次 |

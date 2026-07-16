# MRO 合规采购助手 — 架构设计方案

> 架构师：高见远（Gao） | 基于 PRD-MRO-Optimization v2.0  
> 技术栈：Node.js/Express + React/Vite + SQLite + DeepSeek AI

---

## 一、实现方案 + 框架选型

### 1.1 技术栈确认（不变更）

| 层级 | 当前技术 | 保持/变更 | 说明 |
|------|----------|-----------|------|
| 后端框架 | Express 4.x | 保持 | 现有路由结构清晰，无需更换 |
| 数据库 | SQLite (better-sqlite3) | 保持 | 同步API，零依赖，适合单机部署 |
| AI 模型 | DeepSeek Chat API | 保持 | OpenAI 兼容接口，Function Calling 已验证可用 |
| 前端框架 | React 18 + Vite 5 | 保持 | — |
| UI 组件库 | Ant Design 5.x | 保持 | — |
| 状态管理 | Zustand 4.x | 保持 | — |
| HTTP 客户端 | Axios | 保持 | — |

**结论：技术栈不变，在本轮重构中聚焦于业务逻辑层和数据层的改造。**

### 1.2 架构改动总体思路

```
┌─────────────────────────────────────────────────────────────────┐
│                        前端 (React/Vite)                         │
│  ┌──────────────┐  ┌──────────────┐  ┌───────────────────────┐  │
│  │  网状流程主体  │  │ 侧边Agent助手 │  │  状态管理 (Zustand)   │  │
│  │ (5步可回溯)   │  │ (Drawer)     │  │  useAppStore +        │  │
│  │              │  │              │  │  useRequirementStore  │  │
│  └──────┬───────┘  └──────┬───────┘  └───────────┬───────────┘  │
│         │                 │                      │              │
│         └─────────────────┼──────────────────────┘              │
│                           │ Axios /api                           │
└───────────────────────────┼─────────────────────────────────────┘
                            │
┌───────────────────────────┼─────────────────────────────────────┐
│                     后端 (Express)                                │
│  ┌─────────────────────────┴─────────────────────────────────┐  │
│  │                    路由层 (Routes)                         │  │
│  │  requirement / compliance / product / proposal / supplier │  │
│  │  agent(+session) / priceComparison                        │  │
│  └─────────────────────────┬─────────────────────────────────┘  │
│  ┌─────────────────────────┴─────────────────────────────────┐  │
│  │                  服务层 (Services)                        │  │
│  │  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────────┐ │  │
│  │  │合规引擎   │ │推荐引擎   │ │AI引擎     │ │Agent引擎     │ │  │
│  │  │(三层校验) │ │(5维+合规  │ │(统一入口) │ │(会话+工具记录)│ │  │
│  │  │          │ │ 反馈)     │ │          │ │              │ │  │
│  │  └────┬─────┘ └────┬─────┘ └────┬─────┘ └──────┬───────┘ │  │
│  │  ┌────┴────────────┴────────────┴──────────────┴───────┐ │  │
│  │  │          工具层 (Tools) — 8 个 Agent 工具            │ │  │
│  │  │  search_products / search_suppliers / check_compliance│ │  │
│  │  │  recommend_products / screen_suppliers                │ │  │
│  │  │  search_web_products / generate_proposal              │ │  │
│  │  │  get_compliance_rules                                 │ │  │
│  │  └───────────────────────────┬──────────────────────────┘ │  │
│  └──────────────────────────────┼────────────────────────────┘  │
│  ┌──────────────────────────────┴────────────────────────────┐  │
│  │               数据层 (Database + Prompts)                 │  │
│  │  SQLite: suppliers / products / compliance_rules / scenes │  │
│  │          chat_sessions / tool_call_logs / web_search_cache│  │
│  │          compliance_check_logs / proposal_sequences       │  │
│  └───────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────┘
```

### 1.3 核心技术挑战与解决方案

| 挑战 | 解决方案 |
|------|----------|
| **合规引擎硬编码 pass** | 三层校验架构：L1 硬规则(认证比对) → L2 场景适配(scene_tags+required_ppe) → L3 AI补充(完整产品信息) |
| **推荐评分正负关键词相同** | 修复为互补关键词：positive = 场景适用词，negative = 场景禁用词；同时引入合规反馈降权 |
| **SceneType 硬编码枚举** | 类型从联合类型改为 `string`，运行时从 `scenes` 表动态加载校验，前端从 API 获取场景列表 |
| **Agent 工具调用无记录** | 在 `toolExecutor` 中插入 `tool_call_logs` 表，记录每次调用的参数/结果/耗时/成功状态 |
| **Agent 无会话历史** | 新增 `chat_sessions` 表，`agentService` 支持按 sessionId 加载历史消息上下文 |
| **AI 调用分散** | 统一 `aiService.call()` 入口，封装 chat / chatWithTools / structuredOutput 三种模式 |
| **联网搜索无缓存** | 新增 `web_search_cache` 表，TTL 24h，相同关键词直接返回缓存结果 |
| **前端流程不可回溯** | `useAppStore` 增加 `stepHistory` 数组和 `visitedSteps` Set，支持任意步骤跳转 |

---

## 二、文件列表及相对路径

### 2.1 后端文件（新建/修改）

| # | 文件路径 | 操作 | 说明 |
|---|----------|------|------|
| 1 | `backend/src/db/schema.sql` | [修改] | 新增5张表 + 修改3张表字段 |
| 2 | `backend/src/db/database.ts` | [修改] | 新增5张表CRUD + 扩展现有CRUD |
| 3 | `backend/src/db/seed.ts` | [修改] | 导入场景数据 + 新字段数据 |
| 4 | `backend/src/data/products.ts` | [修改] | 20→200+产品，新增stock/delivery_days等字段 |
| 5 | `backend/src/data/suppliers.ts` | [修改] | 新增delivery_regions/lead_time_days/min_order_amount |
| 6 | `backend/src/data/rules.ts` | [修改] | 合规规则增加scene/rule_type/required_value字段 |
| 7 | `backend/src/data/scenes.ts` | [新建] | 6+场景定义数据 |
| 8 | `backend/src/types/compliance.ts` | [修改] | SceneType→string, ComplianceRule新增字段, 三层校验类型 |
| 9 | `backend/src/types/product.ts` | [修改] | 新增stock/delivery_days/min_order_quantity/scene_tags |
| 10 | `backend/src/types/supplier.ts` | [修改] | 新增delivery_regions/lead_time_days/min_order_amount |
| 11 | `backend/src/types/requirement.ts` | [修改] | SceneType→string |
| 12 | `backend/src/types/agent.ts` | [修改] | 新增会话/工具日志类型 |
| 13 | `backend/src/services/complianceService.ts` | [修改] | 三层校验引擎重写 |
| 14 | `backend/src/services/productService.ts` | [修改] | 修复评分+合规反馈降权 |
| 15 | `backend/src/services/aiService.ts` | [修改] | 统一入口+结构化输出 |
| 16 | `backend/src/services/agentService.ts` | [修改] | 会话管理+工具记录持久化 |
| 17 | `backend/src/services/supplierService.ts` | [新建] | 供应商筛选服务 |
| 18 | `backend/src/services/webSearchService.ts` | [修改] | 集成缓存层 |
| 19 | `backend/src/services/sceneService.ts` | [新建] | 场景动态加载服务 |
| 20 | `backend/src/tools/toolDefinitions.ts` | [修改] | 新增4个工具定义 |
| 21 | `backend/src/tools/toolExecutor.ts` | [修改] | 新增4个工具执行+工具日志记录 |
| 22 | `backend/src/tools/agentTools.ts` | [修改] | 扩展工具集列表 |
| 23 | `backend/src/routes/agentRoutes.ts` | [修改] | 新增会话历史API |
| 24 | `backend/src/routes/index.ts` | [修改] | 注册新路由 |
| 25 | `backend/src/prompts/compliance-check.md` | [修改] | 传入完整产品信息 |
| 26 | `backend/src/prompts/supplier-screening.md` | [修改] | 筛选维度增强 |
| 27 | `backend/src/config.ts` | [修改] | 新增缓存TTL配置 |

### 2.2 前端文件（新建/修改）

| # | 文件路径 | 操作 | 说明 |
|---|----------|------|------|
| 28 | `frontend/src/App.tsx` | [修改] | 网状流程+侧边助手布局 |
| 29 | `frontend/src/stores/useAppStore.ts` | [修改] | 路径回溯状态(stepHistory/visitedSteps) |
| 30 | `frontend/src/pages/AgentChat/index.tsx` | [修改] | 改造为侧边助手模式 |
| 31 | `frontend/src/components/AgentSidebar/index.tsx` | [新建] | 侧边助手抽屉组件 |
| 32 | `frontend/src/components/AgentSidebar/style.css` | [新建] | 侧边助手样式 |
| 33 | `frontend/src/services/agentService.ts` | [修改] | 会话管理API调用 |
| 34 | `frontend/src/services/types.ts` | [修改] | 新增会话/场景类型 |
| 35 | `frontend/src/constants/index.ts` | [修改] | 场景枚举动态化 |
| 36 | `frontend/src/services/complianceService.ts` | [修改] | 适配新合规结果结构 |
| 37 | `frontend/src/services/productService.ts` | [修改] | 适配合规反馈字段 |
| 38 | `frontend/src/types/compliance.ts` | [修改] | 适配三层校验结果类型 |
| 39 | `frontend/src/types/product.ts` | [修改] | 新增字段 |

---

## 三、数据结构和接口（类图）

```mermaid
classDiagram
    direction TB

    %% ===== 数据模型 =====
    class Product {
        +string id
        +string name
        +string category
        +Record~string,string~ specifications
        +string[] certifications
        +number price
        +Supplier supplier
        +ComplianceStatus complianceStatus
        +string brand
        +string model
        +string[] applicableScenes
        +string[] notApplicableScenes
        +string description
        +string imageUrl
        +number stock
        +number deliveryDays
        +number minOrderQuantity
        +string[] sceneTags
    }

    class Supplier {
        +string id
        +string name
        +string[] certifications
        +number rating
        +ProductCategory[] mainCategories
        +ContactInfo contact
        +string[] deliveryRegions
        +number leadTimeDays
        +number minOrderAmount
    }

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
    }

    class Scene {
        +string id
        +string name
        +string description
        +string[] keywords
        +string[] requiredPPE
    }

    class ChatSession {
        +string id
        +string title
        +Message[] messages
        +SessionContext context
        +string createdAt
        +string updatedAt
    }

    class ToolCallLog {
        +string id
        +string sessionId
        +string toolName
        +Record~string,any~ arguments
        +any result
        +boolean success
        +string error
        +number durationMs
        +string createdAt
    }

    class WebSearchCache {
        +string id
        +string keyword
        +string result
        +string source
        +string createdAt
        +string expiresAt
    }

    class ComplianceCheckLog {
        +string id
        +string productId
        +string scene
        +ComplianceStatus status
        +ComplianceCheckItem[] checks
        +string[] suggestions
        +string createdAt
    }

    %% ===== 服务类 =====
    class ComplianceService {
        +checkProducts(products, scene) ComplianceResult[]
        -checkHardRules(product, rules) ComplianceCheckItem[]
        -checkSceneAdaptation(product, scene) ComplianceCheckItem[]
        -checkWithAI(product, scene, rules) ComplianceCheckItem[]
        -logComplianceResult(result) void
        -aggregateStatus(items) ComplianceStatus
    }

    class ProductService {
        +getRecommendedProducts(categories, scene, complianceResults?) RecommendedProduct[]
        +getProductsByCategory(category, scene) RecommendedProduct[]
        -calculateFallbackScore(product, category, scene) ScoreResult
        -scoreWithLLM(products, categories, scene) Map~string,ScoreResult~
        -applyComplianceFeedback(products, complianceResults) RecommendedProduct[]
    }

    class AIService {
        +call(params) AIResponse
        +chat(messages) string
        +chatWithTools(messages, tools, executor) AIResponse
        +structuredOutput(messages, schema) any
        -callDeepSeekAPI(messages, tools?) ChatCompletionResponse
        -executeToolCall(toolCall, executor) ToolExecResult
    }

    class AgentService {
        +chatWithReAct(message, context?, options?) AgentChatResponse
        +getSessionHistory(sessionId) ChatSession
        +listSessions() ChatSession[]
        -saveSession(session) void
        -logToolCall(log) void
        -buildContextMessages(message, history) Message[]
    }

    class SupplierService {
        +screenSuppliers(params) SupplierScreeningResult
        +getSuppliersByCategory(category) Supplier[]
        -scoreSupplier(supplier, params) number
    }

    class SceneService {
        +getAllScenes() Scene[]
        +getSceneById(id) Scene|null
        +validateScene(sceneId) boolean
        +getSceneKeywords(sceneId) string[]
        +getRequiredPPE(sceneId) string[]
        -loadScenes() void
    }

    class WebSearchService {
        +search(keyword, context?) WebSearchResult
        +getAvailableSources() string[]
        -searchViaBocha(keyword) string|null
        -searchViaTavily(keyword) string|null
        -fallbackViaLLM(keyword, context) WebSearchProduct[]
        -getCachedResult(keyword) WebSearchResult|null
        -cacheResult(keyword, result) void
    }

    class ToolExecutor {
        +executeTool(name, params) ToolCallResult
        -searchProducts(params) ToolCallResult
        -searchSuppliers(params) ToolCallResult
        -checkCompliance(params) ToolCallResult
        -recommendProducts(params) ToolCallResult
        -screenSuppliers(params) ToolCallResult
        -searchWebProducts(params) ToolCallResult
        -generateProposal(params) ToolCallResult
        -getComplianceRules(params) ToolCallResult
    }

    %% ===== 关系 =====
    Product --> Supplier : belongs to
    Product --> ComplianceRule : checked against
    ComplianceCheckLog --> Product : references
    ComplianceCheckLog --> Scene : references
    ChatSession --> ToolCallLog : has many
    AgentService --> AIService : uses
    AgentService --> ToolExecutor : invokes
    ComplianceService --> AIService : uses (L3)
    ComplianceService --> SceneService : uses (L2)
    ProductService --> ComplianceService : uses (feedback)
    ToolExecutor --> ComplianceService : calls
    ToolExecutor --> ProductService : calls
    ToolExecutor --> SupplierService : calls
    ToolExecutor --> WebSearchService : calls
    WebSearchService --> WebSearchCache : reads/writes
    SceneService --> Scene : manages
```

---

## 四、程序调用流程（时序图）

### 4.1 合规校验流程（三层校验）

```mermaid
sequenceDiagram
    participant Client as 前端
    participant Route as complianceRoutes
    participant CS as ComplianceService
    participant SS as SceneService
    participant DB as Database
    participant AI as AIService

    Client->>Route: POST /api/compliance/check {products, scene}
    Route->>Route: 参数校验 (products非空, scene有效)

    loop 每个产品
        Route->>CS: checkProducts(products, scene)
        CS->>SS: getSceneById(scene)
        SS->>DB: SELECT * FROM scenes WHERE id = ?
        SS-->>CS: Scene {keywords, requiredPPE}

        Note over CS: ===== Layer 1: 硬规则校验 =====
        CS->>DB: getComplianceRulesByCategory(category, scene)
        DB-->>CS: ComplianceRule[] (含 rule_type, required_value)
        CS->>CS: checkHardRules(product, rules)
        Note over CS: 比对 product.certifications<br/>与 rule.requiredValue<br/>required规则未通过→fail

        Note over CS: ===== Layer 2: 场景适配校验 =====
        CS->>CS: checkSceneAdaptation(product, scene)
        Note over CS: 检查 product.sceneTags<br/>与 scene.keywords 匹配度<br/>检查 scene.requiredPPE 覆盖

        Note over CS: ===== Layer 3: AI 补充校验 =====
        CS->>AI: structuredOutput(messages, schema)
        Note over CS: 传入完整产品信息:<br/>name/brand/model/specs/<br/>certifications/price/scene
        AI-->>CS: {status, suggestions, riskItems}

        CS->>CS: aggregateStatus(L1+L2+L3 items)
        CS->>DB: INSERT INTO compliance_check_logs
        CS-->>Route: ComplianceResult
    end

    Route-->>Client: {success, data: {results}}
```

### 4.2 推荐流程（含合规反馈）

```mermaid
sequenceDiagram
    participant Client as 前端
    participant Route as productRoutes
    participant PS as ProductService
    participant CS as ComplianceService
    participant DB as Database
    participant AI as DeepSeek API

    Client->>Route: POST /api/products/recommend {categories, scene, complianceResults?}
    Route->>PS: getRecommendedProducts(categories, scene, complianceResults)

    PS->>DB: getAllProducts() filter by categories
    DB-->>PS: Product[] (候选产品)

    alt complianceResults 有值
        Note over PS: 合规反馈: fail产品排除, warning降权
        PS->>PS: applyComplianceFeedback(products, complianceResults)
        Note over PS: fail → 移除<br/>warning → matchScore *= 0.7<br/>pass → matchScore *= 1.0
    end

    alt LLM 可用
        PS->>AI: scoreWithLLM(products, categories, scene)
        Note over PS: 发送产品摘要 + 场景信息<br/>请求5维评分 JSON
        AI-->>PS: [{id, productMatch, priceMatch, ...}]
        PS->>PS: 加权计算总分 (35/25/15/15/10)
    else LLM 不可用
        PS->>PS: calculateFallbackScore(product, category, scene)
        Note over PS: 修复: positive/negative 互补<br/>positive = 场景适用词<br/>negative = 场景禁用词
    end

    PS->>PS: 排序 + slice(0,5)
    PS-->>Route: RecommendedProduct[]
    Route-->>Client: {success, data: {products}}
```

### 4.3 Agent 对话流程（含会话管理+工具记录）

```mermaid
sequenceDiagram
    participant Client as 前端
    participant Route as agentRoutes
    participant AS as AgentService
    participant AI as AIService
    participant TE as ToolExecutor
    participant DB as Database

    Client->>Route: POST /api/agent/chat {message, sessionId?, context?}
    Route->>Route: 参数校验 + 输入风控

    Route->>AS: chatWithReAct(message, context, options)

    alt sessionId 存在
        AS->>DB: SELECT * FROM chat_sessions WHERE id = ?
        DB-->>AS: ChatSession (历史消息)
        AS->>AS: buildContextMessages(message, history)
    else sessionId 不存在
        AS->>AS: 创建新会话
    end

    AS->>AI: chatWithTools(messages, agentTools, executor)

    loop ReAct 循环 (max 5)
        AI->>AI: 推理 + 决策是否调用工具

        alt 需要调用工具
            AI-->>AS: tool_calls [{name, arguments}]
            loop 每个工具调用
                AS->>TE: executeTool(name, params)
                TE->>TE: 执行工具逻辑
                TE->>DB: INSERT INTO tool_call_logs
                TE-->>AS: ToolCallResult
                AS->>AS: 记录到 toolCallRecords
            end
            AS-->>AI: tool results (继续循环)
        else 无需调用工具
            AI-->>AS: 最终回复内容
        end
    end

    AS->>DB: INSERT/UPDATE chat_sessions (会话持久化)
    AS-->>Route: AgentChatResponse {response, toolCalls, sessionId}
    Route-->>Client: {success, data: {response, toolCalls, sessionId}}
```

### 4.4 场景动态加载流程

```mermaid
sequenceDiagram
    participant Client as 前端
    participant Route as SceneRoutes
    participant SS as SceneService
    participant DB as Database

    Note over SS: 启动时预加载场景到内存缓存

    Client->>Route: GET /api/scenes
    Route->>SS: getAllScenes()
    SS->>DB: SELECT * FROM scenes
    DB-->>SS: Scene[]
    SS->>SS: 缓存到内存 Map
    SS-->>Route: Scene[]
    Route-->>Client: {success, data: {scenes}}

    Note over Client: 前端使用场景列表渲染下拉框<br/>替代硬编码枚举

    Client->>Route: POST /api/compliance/check {products, scene: "chemical"}
    Route->>SS: validateScene("chemical")
    SS->>SS: 检查内存缓存
    SS-->>Route: true
    Route->>Route: 继续合规校验流程
```

---

## 五、任务列表

> 以下任务按实现顺序排列，每个任务标注依赖关系和优先级。  
> P0 = 核心功能必须完成 | P1 = 重要增强功能

### T01: 项目基础设施 — 数据库 Schema + 类型定义 + 种子数据

| 属性 | 值 |
|------|-----|
| **任务ID** | T01 |
| **任务名称** | 数据库 Schema 扩展 + 类型定义 + 种子数据扩充 |
| **优先级** | P0 |
| **依赖任务** | 无 |
| **预计复杂度** | 高 |

**涉及文件（13个）：**

| 文件 | 操作 | 具体改动 |
|------|------|----------|
| `backend/src/db/schema.sql` | [修改] | 新增5张表: scenes, chat_sessions, tool_call_logs, web_search_cache, compliance_check_logs；修改3张表: products(+stock/delivery_days/min_order_quantity/scene_tags), compliance_rules(+scene/rule_type/required_value), suppliers(+delivery_regions/lead_time_days/min_order_amount) |
| `backend/src/types/compliance.ts` | [修改] | `SceneType` 改为 `string`；`ComplianceRule` 新增 `scene`, `ruleType`, `requiredValue` 字段；新增 `RuleType = 'certification' \| 'standard' \| 'restriction'`；新增 `ComplianceLayer` 类型 |
| `backend/src/types/product.ts` | [修改] | `Product` 新增 `stock: number`, `deliveryDays: number`, `minOrderQuantity: number`, `sceneTags: string[]` |
| `backend/src/types/supplier.ts` | [修改] | `Supplier` 新增 `deliveryRegions: string[]`, `leadTimeDays: number`, `minOrderAmount: number` |
| `backend/src/types/requirement.ts` | [修改] | `SceneType` 改为 `string`（与 compliance.ts 保持一致，统一从 compliance.ts 导入） |
| `backend/src/types/agent.ts` | [修改] | 新增 `ChatSession`, `SessionContext`, `ToolCallLog` 接口；`AgentChatRequest` 新增 `sessionId` 字段 |
| `backend/src/data/scenes.ts` | [新建] | 6个场景定义: construction, welding, chemical, electrical, mining, general；每个含 id/name/description/keywords/requiredPPE |
| `backend/src/data/products.ts` | [修改] | 从20扩充到200+产品（每品类30+），每产品新增 stock/deliveryDays/minOrderQuantity/sceneTags 字段 |
| `backend/src/data/suppliers.ts` | [修改] | 每个供应商新增 deliveryRegions/leadTimeDays/minOrderAmount 字段 |
| `backend/src/data/rules.ts` | [修改] | 每条规则新增 scene/ruleType/requiredValue 字段；按场景维度补充规则（如 chemical 场景的防化服标准） |
| `backend/src/db/database.ts` | [修改] | 新增 scenes/chat_sessions/tool_call_logs/web_search_cache/compliance_check_logs 的 CRUD 函数；扩展 insertProduct/insertSupplier/insertComplianceRule 以包含新字段；扩展 rowToProduct/rowToSupplier/rowToComplianceRule |
| `backend/src/db/seed.ts` | [修改] | 新增 scenes 数据导入；适配新字段导入逻辑 |
| `backend/src/config.ts` | [修改] | 新增 `WEB_SEARCH_CACHE_TTL` (默认86400秒=24h), `COMPLIANCE_LOG_ENABLED` 配置项 |

**验收标准：**
- `npx ts-node src/db/seed.ts` 能成功导入 200+ 产品、6+ 场景、扩展后的供应商和合规规则
- 所有类型定义编译通过（`npx tsc --noEmit`）
- `getStats()` 返回正确的统计数字

---

### T02: 核心引擎层 — 合规引擎 + 推荐引擎 + AI 引擎重构

| 属性 | 值 |
|------|-----|
| **任务ID** | T02 |
| **任务名称** | 合规引擎三层校验 + 推荐评分修复 + AI 统一入口 |
| **优先级** | P0 |
| **依赖任务** | T01 |
| **预计复杂度** | 高 |

**涉及文件（5个）：**

| 文件 | 操作 | 具体改动 |
|------|------|----------|
| `backend/src/services/complianceService.ts` | [修改] | **重写 checkProducts()**：拆分为三个私有方法 `checkHardRules()` (L1: 认证比对, required规则未通过→fail), `checkSceneAdaptation()` (L2: sceneTags与场景keywords匹配, requiredPPE覆盖检查), `checkWithAI()` (L3: 传入完整产品信息brand/model/specs/certs/price/scene)；新增 `aggregateStatus()` 聚合三层结果(fail>warning>pass)；新增 `logComplianceResult()` 写入 compliance_check_logs 表 |
| `backend/src/services/productService.ts` | [修改] | **修复 calculateFallbackScore()**：positive/negative 改为互补关键词(positive=场景适用词, negative=场景禁用词)；**新增 applyComplianceFeedback()**：complianceResults 中 fail→排除, warning→matchScore*0.7, pass→不变；`getRecommendedProducts()` 新增可选参数 `complianceResults` |
| `backend/src/services/aiService.ts` | [修改] | **新增统一入口 `call()`**：封装 chat/chatWithTools/structuredOutput 三种模式；新增 `structuredOutput()` 方法用于合规校验等需要JSON输出的场景（自动解析JSON, 失败降级）；保留现有 `chat()` 和 `chatWithTools()` 作为 `call()` 的语法糖 |
| `backend/src/prompts/compliance-check.md` | [修改] | **传入完整产品信息**：模板变量从 `{productName}`+`{sceneLabel}` 扩展为 `{productName}`+`{productBrand}`+`{productModel}`+`{productSpecs}`+`{productCerts}`+`{productPrice}`+`{sceneLabel}`+`{rulesSummary}`；输出格式增加 `riskItems` 数组 |
| `backend/src/services/sceneService.ts` | [新建] | 场景动态加载服务：`getAllScenes()` 从DB加载并缓存到内存Map；`getSceneById()`；`validateScene()`；`getSceneKeywords()`；`getRequiredPPE()`；启动时预加载 |

**验收标准：**
- 合规校验结果不再全是 pass：缺认证的产品返回 fail，场景不适配返回 warning
- 推荐评分中 positive/negative 关键词不再相同
- 合规结果为 fail 的产品在推荐中被排除
- AI 调用统一通过 `aiService.call()` 入口

---

### T03: Agent 引擎 + 工具层 + 新增服务

| 属性 | 值 |
|------|-----|
| **任务ID** | T03 |
| **任务名称** | Agent 会话管理 + 工具调用记录 + 新增4个工具 + 供应商筛选 + 搜索缓存 |
| **优先级** | P1（含 P0-6 合规反馈已在 T02 完成） |
| **依赖任务** | T01, T02 |
| **预计复杂度** | 高 |

**涉及文件（8个）：**

| 文件 | 操作 | 具体改动 |
|------|------|----------|
| `backend/src/services/agentService.ts` | [修改] | **会话管理**：`chatWithReAct()` 支持 `sessionId` 参数，从 chat_sessions 表加载历史消息构建上下文；`getSessionHistory()` / `listSessions()` 新方法；每次对话结束后持久化到 chat_sessions 表；**工具记录**：在 toolExecutor 回调中插入 tool_call_logs 表 |
| `backend/src/tools/toolDefinitions.ts` | [修改] | **新增4个工具定义**：`screenSuppliersTool` (供应商筛选, 参数: category/region/leadTimeDays/minOrderAmount), `searchWebProductsTool` (联网搜索产品, 参数: keyword/scene), `generateProposalTool` (生成方案, 参数: products/scene/requirementId), `getComplianceRulesTool` (获取合规规则, 参数: category/scene)；所有工具的 scene 参数 enum 改为从场景列表动态描述 |
| `backend/src/tools/toolExecutor.ts` | [修改] | **新增4个工具执行函数**：`screenSuppliers()` 调用 supplierService, `searchWebProducts()` 调用 webSearchService, `generateProposal()` 调用 proposalService, `getComplianceRules()` 查询数据库；**新增工具日志记录**：在 `executeTool()` 中统一插入 tool_call_logs |
| `backend/src/tools/agentTools.ts` | [修改] | `agentTools` 数组新增4个工具，共8个工具；新增 `AGENT_TOOL_NAMES` 常量项 |
| `backend/src/services/supplierService.ts` | [新建] | 供应商筛选服务：`screenSuppliers(params)` 按品类/地区/交期/起订额筛选；`scoreSupplier()` 多维评分(品类匹配+认证+评分+交期+区域)；`getSuppliersByCategory()` |
| `backend/src/services/webSearchService.ts` | [修改] | **集成缓存层**：搜索前调用 `getCachedResult(keyword)` 查 web_search_cache 表(TTL 24h)；搜索后调用 `cacheResult(keyword, result)` 写入缓存；其他逻辑不变 |
| `backend/src/prompts/supplier-screening.md` | [修改] | 筛选维度增强：新增 delivery_regions / lead_time_days / min_order_amount 的评估指导 |
| `backend/src/routes/index.ts` | [修改] | 注册新增路由：`sceneRoutes` (GET /api/scenes) |

**验收标准：**
- Agent 对话支持 sessionId 续接历史
- 每次工具调用在 tool_call_logs 表有记录
- screen_suppliers 工具能按区域/交期筛选供应商
- 联网搜索结果被缓存，相同关键词24h内不重复搜索

---

### T04: 路由层 + 前端适配（API 对接）

| 属性 | 值 |
|------|-----|
| **任务ID** | T04 |
| **任务名称** | 后端路由扩展 + 前端 API 服务层适配 |
| **优先级** | P1 |
| **依赖任务** | T01, T02, T03 |
| **预计复杂度** | 中 |

**涉及文件（7个）：**

| 文件 | 操作 | 具体改动 |
|------|------|----------|
| `backend/src/routes/agentRoutes.ts` | [修改] | **新增会话历史API**：`GET /api/agent/sessions` (列表), `GET /api/agent/sessions/:id` (详情), `DELETE /api/agent/sessions/:id` (删除)；`POST /api/agent/chat` 支持 `sessionId` 参数 |
| `backend/src/routes/index.ts` | [修改] | 注册 sceneRoutes (如果 T03 未完成则在此注册) |
| `frontend/src/services/agentService.ts` | [修改] | 新增 `getSessions()`, `getSessionHistory()`, `deleteSession()` 方法；`chat()` 方法支持 `sessionId` 参数 |
| `frontend/src/services/types.ts` | [修改] | 新增 `ChatSession`, `Scene` 类型；`AgentChatRequest` 新增 `sessionId`；`RecommendedProduct` 新增 `complianceStatus` 字段 |
| `frontend/src/services/complianceService.ts` | [修改] | 适配三层校验结果结构（`checks` 数组含 `layer` 字段标识来源） |
| `frontend/src/services/productService.ts` | [修改] | 推荐请求增加 `complianceResults` 可选参数 |
| `frontend/src/constants/index.ts` | [修改] | 移除硬编码场景枚举，改为从 API 动态加载；保留 fallback 默认值 |

**验收标准：**
- 前端能获取会话历史列表
- 合规校验结果正确渲染三层校验项
- 推荐产品列表受合规结果影响

---

### T05: 前端 UI — 侧边助手 + 网状流程 + 路径回溯

| 属性 | 值 |
|------|-----|
| **任务ID** | T05 |
| **任务名称** | Agent Chat 侧边化 + 5步流程可回溯 + 步骤导航改造 |
| **优先级** | P1 |
| **依赖任务** | T04 |
| **预计复杂度** | 中 |

**涉及文件（7个）：**

| 文件 | 操作 | 具体改动 |
|------|------|----------|
| `frontend/src/App.tsx` | [修改] | **网状流程**：Steps 组件改为可点击导航（`type="navigation"` 或自定义点击），任意步骤可跳转；**侧边助手**：移除 showAgent 切换逻辑，AgentChat 改为 Drawer 侧边弹出，通过 Header 按钮控制开合；保持主流程始终可见 |
| `frontend/src/stores/useAppStore.ts` | [修改] | **路径回溯**：新增 `stepHistory: number[]` (访问历史栈), `visitedSteps: Set<number>` (已访问步骤), `maxStep: number` (最远到达步骤)；`setCurrentStep()` 改为同时更新 history；新增 `canGoToStep(step)` 方法（已访问的步骤均可跳转） |
| `frontend/src/components/AgentSidebar/index.tsx` | [新建] | 侧边助手 Drawer 组件：封装 AgentChat 页面内容；支持开合控制；宽度 480px；包含会话历史侧边栏 |
| `frontend/src/components/AgentSidebar/style.css` | [新建] | 侧边助手样式：Drawer 内部布局、消息列表滚动、工具调用折叠面板 |
| `frontend/src/pages/AgentChat/index.tsx` | [修改] | 适配侧边助手模式：移除外层 Card/Title（由 Drawer 提供）；新增会话历史列表渲染；支持切换历史会话 |
| `frontend/src/types/compliance.ts` | [修改] | 适配三层校验：`ComplianceCheckItem` 新增 `layer: 'hard_rule' \| 'scene' \| 'ai'` 字段 |
| `frontend/src/types/product.ts` | [修改] | `Product` 新增 `stock`, `deliveryDays`, `minOrderQuantity`, `sceneTags` 字段（与后端一致） |

**验收标准：**
- Agent Chat 从全屏切换改为侧边 Drawer，主流程不被遮挡
- 用户可点击 Steps 任意已访问步骤进行回溯
- 侧边助手支持查看和切换历史会话

---

## 六、依赖包列表

本轮重构**不需要新增任何 npm 依赖包**。所有功能均可基于现有技术栈实现：

| 现有包 | 用途 | 是否够用 |
|--------|------|----------|
| express | 后端路由 | ✅ |
| better-sqlite3 | SQLite 操作 | ✅ 新增表和CRUD |
| dotenv | 环境变量 | ✅ 新增配置项 |
| react + antd + zustand | 前端UI+状态 | ✅ Drawer组件Antd已有 |
| axios | HTTP请求 | ✅ |

---

## 七、共享知识（跨文件约定）

### 7.1 命名规范

```
# 文件命名
- 服务层:    xxxService.ts (camelCase, 导出 const xxxService 对象)
- 路由层:    xxxRoutes.ts  (camelCase, 导出 const xxxRoutes 函数)
- 类型定义:  xxx.ts        (camelCase, 在 types/ 目录下)
- 数据文件:  xxx.ts        (camelCase, 在 data/ 目录下, 导出 const xxx 数组)
- 提示词:    xxx.md        (kebab-case, 在 prompts/ 目录下)
- 工具定义:  toolDefinitions.ts / toolExecutor.ts / agentTools.ts

# 变量命名
- 接口/类型:  PascalCase  (如 ComplianceRule, ChatSession)
- 函数/变量:  camelCase   (如 checkProducts, getAllScenes)
- 常量:       UPPER_SNAKE (如 MAX_LOOP_COUNT, DEFAULT_LIMIT)
- 枚举值:     lowercase   (如 'pass', 'warning', 'fail')

# 数据库命名
- 表名:       snake_case 复数 (如 chat_sessions, tool_call_logs)
- 字段名:     snake_case      (如 created_at, duration_ms)
- TypeScript接口属性: camelCase (如 createdAt, durationMs)
  → rowToXxx() 函数负责 snake_case → camelCase 转换
```

### 7.2 API 响应格式

```typescript
// 所有 API 统一返回格式
interface ApiResponse<T> {
  success: boolean
  data?: T
  error?: { code: string; message: string }
  timestamp: string  // ISO 8601 UTC
}

// 成功: 200 { success: true, data: {...}, timestamp: "..." }
// 失败: 400/500 { success: false, error: { code, message }, timestamp: "..." }
```

### 7.3 SceneType 动态化策略

```typescript
// ❌ 旧方式 (硬编码枚举)
export type SceneType = 'construction' | 'welding'

// ✅ 新方式 (string + 运行时校验)
export type SceneType = string  // 值如 'construction', 'welding', 'chemical', ...

// 校验由 SceneService.validateScene() 负责
// 前端从 GET /api/scenes 获取合法值列表
// 数据库 CHECK 约束移除（改为应用层校验）
```

### 7.4 合规反馈数据流

```
合规校验 (Step 3) → ComplianceResult[] 
    ↓ (存入 Zustand store)
推荐请求 (Step 4) → POST /api/products/recommend 
    body: { categories, scene, complianceResults: [...] }
    ↓
ProductService.applyComplianceFeedback()
    fail → 排除 | warning → 降权0.7 | pass → 不变
```

### 7.5 类型导出策略

```
# 单一来源原则
- SceneType 定义在 types/compliance.ts，其他文件 import from '../types/compliance'
- ProductCategory 定义在 types/supplier.ts，其他文件 import from '../types/supplier'
- 避免在多个文件重复定义同一类型
```

### 7.6 工具调用日志约定

```typescript
// 每次工具调用必须记录到 tool_call_logs 表
{
  id: 'auto-generated',
  session_id: '当前会话ID（无会话则为 null）',
  tool_name: 'search_products',
  arguments: { category: 'gloves', limit: 10 },  // JSON
  result: { total: 5, products: [...] },          // JSON (截断到 4KB)
  success: true,
  error: null,
  duration_ms: 120,
  created_at: '2025-01-15T10:30:00Z'
}
```

### 7.7 数据库迁移策略

```
# 增量迁移（不破坏现有数据）
1. schema.sql 使用 CREATE TABLE IF NOT EXISTS（新表安全创建）
2. 现有表新增字段使用 ALTER TABLE ADD COLUMN（SQLite 支持）
3. seed.ts 使用 INSERT OR REPLACE（幂等导入）
4. 新增字段设 DEFAULT 值，保证旧数据查询不报错
5. 重新运行 seed.ts 即可完成数据迁移
```

---

## 八、待明确事项

### 8.1 需产品经理确认

| # | 问题 | 当前假设 | 影响范围 |
|---|------|----------|----------|
| 1 | 200+种子数据是真实产品还是AI生成？ | 假设为基于真实品牌/型号的结构化数据，价格和参数为参考值 | T01 data/products.ts |
| 2 | 6个场景的 requiredPPE 具体清单？ | 假设: construction=[helmet,shoes,gloves], welding=[helmet,gloves,accessories], chemical=[clothing,gloves,shoes], electrical=[gloves,helmet,shoes], mining=[helmet,shoes,clothing], general=[helmet,gloves] | T01 data/scenes.ts |
| 3 | 供应商 deliveryRegions 的数据格式？ | 假设为省份/城市中文名数组，如 ['上海','江苏','浙江'] | T01 types/supplier.ts |
| 4 | 联网搜索缓存的失效策略是纯TTL还是手动刷新？ | 假设为纯TTL(24h)，不提供手动刷新接口 | T03 webSearchService.ts |
| 5 | Agent会话历史保留时长？是否需要自动清理？ | 假设不自动清理，由用户手动删除（DELETE API已提供） | T03 agentRoutes.ts |

### 8.2 技术假设

| # | 假设 | 风险 |
|---|------|------|
| 1 | SQLite ALTER TABLE ADD COLUMN 对现有数据库文件可用 | 低风险，SQLite 原生支持 |
| 2 | DeepSeek API structuredOutput 能稳定返回JSON | 中风险，已有 regex 匹配降级方案 |
| 3 | 前端 Antd Drawer 在窄屏(≤768px)下可用 | 低风险，Antd Drawer 自带响应式 |
| 4 | 200+产品数据导入后 SQLite 查询性能可接受 | 低风险，已有索引，200条数据量极小 |

### 8.3 任务依赖图

```mermaid
graph LR
    T01[T01: 基础设施<br/>Schema+类型+种子数据] --> T02[T02: 核心引擎<br/>合规+推荐+AI重构]
    T01 --> T03[T03: Agent引擎<br/>会话+工具+新服务]
    T02 --> T03
    T01 --> T04[T04: 路由+前端API适配]
    T02 --> T04
    T03 --> T04
    T04 --> T05[T05: 前端UI<br/>侧边助手+网状流程]

    style T01 fill:#ff6b6b,color:#fff
    style T02 fill:#feca57,color:#333
    style T03 fill:#48dbfb,color:#333
    style T04 fill:#1dd1a1,color:#fff
    style T05 fill:#5f27cd,color:#fff
```

### 8.4 增量开发建议

```
推荐实施顺序（确保每步可独立验证）：

1. 完成 T01 → 运行 seed.ts 验证数据导入 → 启动后端验证 API 可用
2. 完成 T02 → 调用 /api/compliance/check 验证三层校验 → 调用 /api/products/recommend 验证评分修复
3. 完成 T03 → 调用 /api/agent/chat 验证会话管理 → 检查 tool_call_logs 表
4. 完成 T04 → 前端联调验证 API 对接
5. 完成 T05 → 前端验证侧边助手 + 步骤回溯

每步完成后进行冒烟测试，确保不破坏已有功能。
```

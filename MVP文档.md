# MRO 合规采购助手 - MVP 文档

## 一、项目进度

### 1.1 开发阶段

| 阶段 | 状态 | 说明 |
|------|------|------|
| 需求分析与设计 | ✅ 完成 | 完成产品定位、功能流程设计、技术选型 |
| 后端服务开发 | ✅ 完成 | Express + TypeScript 后端框架搭建完成 |
| 前端应用开发 | ✅ 完成 | React + TypeScript + Vite 前端应用完成 |
| 核心功能实现 | ✅ 完成 | 需求分析、合规校验、产品推荐、方案生成 |
| AI能力集成 | ✅ 完成 | DeepSeek API 集成完成 |
| Mock数据填充 | ✅ 完成 | 产品、供应商、合规规则数据已完成 |

### 1.2 已完成功能模块

| 模块 | 功能点 | 状态 |
|------|--------|------|
| **需求输入** | 自然语言需求输入 | ✅ |
| | 示例需求快捷填充 | ✅ |
| **AI需求分析** | 场景识别（建筑工地/焊接加工） | ✅ |
| | 产品品类拆解 | ✅ |
| | 数量提取 | ✅ |
| **合规校验** | 基于规则的标准校验 | ✅ |
| | AI智能合规建议 | ✅ |
| **产品推荐** | 场景匹配评分算法 | ✅ |
| | 产品筛选与展示 | ✅ |
| | 产品选择与数量调整 | ✅ |
| **方案生成** | 采购方案汇总 | ✅ |
| | 总价计算 | ✅ |
| | 合规率统计 | ✅ |

### 1.3 待完成功能模块（后续阶段）

| 模块 | 功能点 | 优先级 |
|------|--------|--------|
| 数据真实化 | 接入真实供应商和产品数据 | P1 |
| 规则配置化 | 支持企业自定义合规规则 | P2 |
| 方案导出 | PDF格式方案导出 | P2 |
| 用户系统 | 用户登录与权限管理 | P2 |
| 历史方案 | 历史采购方案管理 | P3 |
| SaaS订阅 | 供应商入驻与商品管理 | P3 |

### 1.4 关键时间节点

| 里程碑 | 预期成果 | 状态 |
|--------|----------|------|
| MVP核心流程 | 完成端到端采购流程 | ✅ 已达成 |
| AI能力集成 | DeepSeek API 需求分析与合规建议 | ✅ 已达成 |
| 产品数据 | 20+产品、6家供应商数据 | ✅ 已达成 |

---

## 二、项目架构

### 2.1 整体架构图

```
┌─────────────────────────────────────────────────────────────┐
│                      前端 (React + Vite)                      │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐       │
│  │需求输入页│→│需求分析页│→│合规校验页│→│产品推荐页│→│方案概览│
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘       │
│       │                                          ▲           │
│       └──────────────────────────────────────────┘           │
└─────────────────────────────────────────────────────────────┘
                            │ HTTP/REST
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                    后端 (Express + TypeScript)               │
│  ┌──────────────────────────────────────────────────────┐    │
│  │                    API Routes                         │    │
│  │  ┌────────────┐ ┌────────────┐ ┌────────────┐     │    │
│  │  │ /requirement│ │ /compliance│ │ /products  │     │    │
│  │  └────────────┘ └────────────┘ └────────────┘     │    │
│  │  ┌────────────┐ ┌────────────┐                     │    │
│  │  │ /proposal  │ │ /suppliers │                     │    │
│  │  └────────────┘ └────────────┘                     │    │
│  └──────────────────────────────────────────────────────┘    │
│                            │                                 │
│  ┌──────────────────────────────────────────────────────┐    │
│  │                   Services Layer                     │    │
│  │  requirementService │ complianceService │ ...       │    │
│  └──────────────────────────────────────────────────────┘    │
│                            │                                 │
│  ┌──────────────────────────────────────────────────────┐    │
│  │                    Data Layer (Mock)                  │    │
│  │  products │ suppliers │ rules                       │    │
│  └──────────────────────────────────────────────────────┘    │
│                            │                                 │
│  ┌──────────────────────────────────────────────────────┐    │
│  │              AI Service (DeepSeek API)                │    │
│  └──────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────┘
```

### 2.2 前端架构

#### 技术栈

| 技术 | 版本 | 用途 |
|------|------|------|
| React | 18 | UI框架 |
| TypeScript | 5 | 类型安全 |
| Vite | 5 | 构建工具 |
| Ant Design | 5 | UI组件库 |
| Zustand | 4 | 状态管理 |
| Axios | 1 | HTTP客户端 |

#### 目录结构

```
frontend/src/
├── App.tsx                    # 应用入口，路由配置
├── main.tsx                   # React DOM 挂载
├── pages/                     # 页面组件
│   ├── RequirementInput/     # 需求输入页
│   ├── RequirementAnalysis/  # 需求分析页
│   ├── ComplianceCheck/       # 合规校验页
│   ├── ProductRecommend/      # 产品推荐页
│   └── ProposalOverview/      # 方案概览页
├── components/                # 公共组件
│   ├── EmptyState/            # 空状态组件
│   ├── ErrorAlert/            # 错误提示组件
│   └── LoadingSpinner/        # 加载动画组件
├── services/                   # API服务层
│   ├── api.ts                 # Axios实例配置
│   ├── requirementService.ts  # 需求分析API
│   ├── complianceService.ts   # 合规校验API
│   ├── productService.ts      # 产品推荐API
│   ├── proposalService.ts     # 方案生成API
│   ├── supplierService.ts     # 供应商API
│   └── types.ts               # API类型定义
├── stores/                     # Zustand状态管理
│   ├── useAppStore.ts         # 应用全局状态
│   ├── useRequirementStore.ts # 需求状态
│   └── useProposalStore.ts    # 方案状态
├── hooks/                      # 自定义Hooks
│   ├── useAIAnalysis.ts       # AI分析Hook
│   ├── useComplianceCheck.ts  # 合规校验Hook
│   └── useProductRecommend.ts # 产品推荐Hook
├── types/                      # 前端类型定义
│   ├── requirement.ts
│   ├── compliance.ts
│   ├── product.ts
│   ├── proposal.ts
│   └── supplier.ts
└── styles/                     # 样式文件
    └── global.css
```

#### 页面流程

```
Step 1: 需求输入 → Step 2: AI分析 → Step 3: 合规校验 → Step 4: 产品推荐 → Step 5: 方案生成
```

### 2.3 后端架构

#### 技术栈

| 技术 | 版本 | 用途 |
|------|------|------|
| Node.js | 18+ | 运行时 |
| TypeScript | 5 | 类型安全 |
| Express | 4 | Web框架 |
| DeepSeek API | - | AI服务 |

#### 目录结构

```
backend/src/
├── server.ts                   # 服务启动入口
├── app.ts                      # Express应用配置
├── routes/                     # API路由
│   ├── index.ts               # 路由汇总
│   ├── requirementRoutes.ts   # 需求分析路由
│   ├── complianceRoutes.ts    # 合规校验路由
│   ├── productRoutes.ts       # 产品推荐路由
│   ├── proposalRoutes.ts      # 方案生成路由
│   └── supplierRoutes.ts      # 供应商路由
├── controllers/                # 控制器层
│   ├── requirementController.ts
│   ├── complianceController.ts
│   ├── productController.ts
│   ├── proposalController.ts
│   └── supplierController.ts
├── services/                   # 业务服务层
│   ├── requirementService.ts  # 需求分析逻辑
│   ├── complianceService.ts   # 合规校验逻辑
│   ├── productService.ts      # 产品推荐逻辑
│   ├── proposalService.ts     # 方案生成逻辑
│   └── aiService.ts           # DeepSeek API调用
├── data/                       # Mock数据层
│   ├── products.ts            # 产品数据 (20个)
│   ├── suppliers.ts           # 供应商数据 (6家)
│   └── rules.ts               # 合规规则数据 (10条)
├── types/                      # 类型定义
│   ├── api.ts                 # API通用类型
│   ├── requirement.ts
│   ├── compliance.ts
│   ├── product.ts
│   ├── proposal.ts
│   └── supplier.ts
└── middlewares/                # 中间件
    ├── errorHandler.ts        # 统一错误处理
    └── validator.ts           # 请求验证
```

---

## 三、实现方式

### 3.1 核心功能模块

#### 3.1.1 需求分析 (AI场景识别)

**实现文件**: [requirementService.ts](file:///d:/TRAEIDE/MRO%20Compliance%20Purchasing%20Assistant/backend/src/services/requirementService.ts)

**技术实现**:
- **关键词匹配算法**: 基于预定义关键词库进行场景识别
- **评分机制**: 分别对 construction 和 welding 场景进行关键词匹配计分

```typescript
const sceneKeywords: Record<SceneType, string[]> = {
  construction: ['工地', '建筑', '施工', '安全帽', '棉纱', '帆布', '重体力'],
  welding: ['焊接', '焊工', '热加工', '焊割', '耐高温', '阻燃', '面罩']
}
```

**产品拆解逻辑**:
- 根据场景类型和关键词匹配，自动拆解出需求产品品类
- 支持数量提取，默认识别文本中的数量，未识别到则默认50

**输出**:
```typescript
interface ParsedRequirement {
  id: string
  rawInput: string
  scene: 'construction' | 'welding'
  products: RequirementProduct[]
  createdAt: string
}
```

#### 3.1.2 合规校验

**实现文件**: [complianceService.ts](file:///d:/TRAEIDE/MRO%20Compliance%20Purchasing%20Assistant/backend/src/services/complianceService.ts)

**技术实现**:
- **双层校验机制**:
  1. **规则校验**: 基于预定义合规规则进行标准检查
  2. **AI校验**: 调用 DeepSeek API 进行智能合规分析

**AI分析提示词**:
```
你是一个MRO工业品采购合规专家，擅长分析劳保产品的合规性。
根据产品名称和应用场景，分析该产品是否满足安全合规要求。
返回JSON格式：{ "status": "pass"|"warning"|"fail", "suggestions": [...] }
```

**合规状态**:
- `pass`: 完全合规，可以直接采购
- `warning`: 基本合规，但需要进一步确认
- `fail`: 不符合要求，不建议采购

#### 3.1.3 产品推荐

**实现文件**: [productService.ts](file:///d:/TRAEIDE/MRO%20Compliance%20Purchasing%20Assistant/backend/src/services/productService.ts)

**评分算法**:

| 维度 | 分数 | 说明 |
|------|------|------|
| 场景匹配 | +40/-30 | 适用/不适用目标场景 |
| 品类匹配 | +30 | 品类完全匹配 |
| 认证 | +20 | 拥有认证证书 |
| 供应商评分 | +15 | 评分≥4.0 |
| 价格优势 | +5 | 价格<100元 |

**推荐逻辑**:
```typescript
const calculateMatchScore = (product, category, scene) => {
  // 1. 场景匹配 (+40分)
  // 2. 场景排除 (-30分)
  // 3. 品类匹配 (30分)
  // 4. 认证 (20分)
  // 5. 供应商评分 (15分)
  // 6. 价格 (5分)
}
```

#### 3.1.4 方案生成

**实现文件**: [proposalService.ts](file:///d:/TRAEIDE/MRO%20Compliance%20Purchasing%20Assistant/backend/src/services/proposalService.ts)

**计算逻辑**:
- 汇总所选产品的详细信息
- 计算每种产品的总价 = 单价 × 数量
- 汇总总金额
- 计算合规率 = (通过数 / 总数) × 100%

### 3.2 数据模型

#### 产品类别
```typescript
type ProductCategory = 'gloves' | 'helmet' | 'shoes' | 'clothing' | 'accessories'
```

#### 场景类型
```typescript
type SceneType = 'construction' | 'welding'
```

#### 产品数据结构
```typescript
interface Product {
  id: string
  name: string
  category: ProductCategory
  specifications: Record<string, string>
  certifications: string[]
  price: number
  supplier: Supplier
  complianceStatus: ComplianceStatus
  brand: string
  model: string
  applicableScenes: string[]    // 适用场景
  notApplicableScenes: string[] // 不适用场景
  description: string
}
```

#### 合规规则结构
```typescript
interface ComplianceRule {
  id: string
  name: string
  category: ProductCategory
  standard: string             // 如 GB 2811-2019
  description: string
  isRequired: boolean           // 是否为必须项
}
```

### 3.3 合规标准

| 品类 | 标准 | 说明 |
|------|------|------|
| 安全帽 | GB 2811-2019 | 头部防护安全帽国家标准 |
| 防护手套 | GB 24541-2019 | 手部防护机械危害防护手套 |
| 安全鞋 | GB 21148-2020 | 足部防护安全鞋 |
| 焊接防护 | GB 3609.1-2016 | 职业眼面部防护 焊接防护 |
| 防护服 | GB 8965.1-2020 | 阻燃防护服 |
| 防护眼镜 | GB 14866-2006 | 眼面部防护 |

---

## 四、API调用逻辑

### 4.1 API基础配置

**配置文件**: [frontend/src/services/api.ts](file:///d:/TRAEIDE/MRO%20Compliance%20Purchasing%20Assistant/frontend/src/services/api.ts)

```typescript
const api = axios.create({
  baseURL: '/api',    // 代理到后端 http://localhost:3001/api
  timeout: 30000,
})
```

### 4.2 接口列表

| 接口 | 方法 | 路径 | 说明 |
|------|------|------|------|
| 健康检查 | GET | `/api/` | 服务健康状态 |
| 需求分析 | POST | `/api/requirement/analyze` | AI分析采购需求 |
| 合规校验 | POST | `/api/compliance/check` | 产品合规性检查 |
| 产品推荐 | POST | `/api/products/recommend` | 获取推荐产品列表 |
| 按品类查询 | GET | `/api/products/category/:category` | 按品类获取产品 |
| 方案生成 | POST | `/api/proposal/generate` | 生成采购方案 |
| 供应商列表 | GET | `/api/suppliers` | 获取供应商列表 |
| 供应商详情 | GET | `/api/suppliers/:id` | 获取供应商详情 |

### 4.3 接口详细定义

#### 4.3.1 需求分析

**请求**
```
POST /api/requirement/analyze
Content-Type: application/json
```

```typescript
// Request
interface AnalyzeRequirementRequest {
  rawInput: string  // 自然语言需求描述
}

// Example
{
  "rawInput": "我们工地有50个工人，要配一批劳保用品"
}
```

**响应**
```typescript
// Response
interface ApiResponse<T> {
  success: boolean
  data?: T
  error?: {
    code: string
    message: string
  }
  timestamp: string
}

interface AnalyzeRequirementResponse {
  requirement: {
    id: string
    rawInput: string
    scene: 'construction' | 'welding'
    products: {
      category: 'gloves' | 'helmet' | 'shoes' | 'clothing' | 'accessories'
      name: string
      quantity: number
    }[]
    createdAt: string
  }
}

// Example
{
  "success": true,
  "data": {
    "requirement": {
      "id": "req_1234567890_abc123",
      "rawInput": "我们工地有50个工人，要配一批劳保用品",
      "scene": "construction",
      "products": [
        { "category": "gloves", "name": "棉纱防护手套", "quantity": 50 },
        { "category": "helmet", "name": "ABS安全帽", "quantity": 50 },
        { "category": "shoes", "name": "防砸安全鞋", "quantity": 50 }
      ],
      "createdAt": "2024-01-15T10:30:00.000Z"
    }
  },
  "timestamp": "2024-01-15T10:30:00.123Z"
}
```

#### 4.3.2 合规校验

**请求**
```
POST /api/compliance/check
Content-Type: application/json
```

```typescript
// Request
interface CheckComplianceRequest {
  products: {
    id: string
    category: ProductCategory
    name: string
    quantity: number
  }[]
  scene: SceneType
}

// Example
{
  "products": [
    { "id": "helmet-001", "category": "helmet", "name": "V型透气ABS安全帽", "quantity": 50 }
  ],
  "scene": "construction"
}
```

**响应**
```typescript
// Response
interface CheckComplianceResponse {
  results: {
    productId: string
    productName: string
    category: ProductCategory
    status: 'pass' | 'warning' | 'fail'
    checks: {
      ruleId: string
      ruleName: string
      standard: string
      status: ComplianceStatus
      message: string
      level: 'required' | 'suggestion'
    }[]
    suggestions: string[]
  }[]
}
```

#### 4.3.3 产品推荐

**请求**
```
POST /api/products/recommend
Content-Type: application/json
```

```typescript
// Request
interface ProductRecommendRequest {
  categories: ProductCategory[]
  scene: SceneType
}

// Example
{
  "categories": ["gloves", "helmet"],
  "scene": "construction"
}
```

**响应**
```typescript
// Response
interface ProductRecommendResponse {
  products: {
    id: string
    name: string
    category: ProductCategory
    specifications: Record<string, string>
    certifications: string[]
    price: number
    supplier: {
      id: string
      name: string
      certifications: string[]
      rating: number
    }
    matchScore: number      // 匹配评分
    matchReasons: string[]  // 匹配原因
  }[]
}
```

#### 4.3.4 方案生成

**请求**
```
POST /api/proposal/generate
Content-Type: application/json
```

```typescript
// Request
interface GenerateProposalRequest {
  products: {
    id: string
    quantity: number
  }[]
  scene: SceneType
  requirementId?: string
}

// Example
{
  "products": [
    { "id": "helmet-001", "quantity": 50 },
    { "id": "gloves-001", "quantity": 50 }
  ],
  "scene": "construction",
  "requirementId": "req_1234567890_abc123"
}
```

**响应**
```typescript
// Response
interface GenerateProposalResponse {
  proposal: {
    id: string
    requirementId?: string
    scene: SceneType
    products: {
      productId: string
      productName: string
      category: ProductCategory
      quantity: number
      unitPrice: number
      totalPrice: number
      supplier: Supplier
      complianceStatus: ComplianceStatus
    }[]
    totalAmount: number
    complianceRate: number
    createdAt: string
  }
}
```

### 4.4 错误处理

**错误码定义**

| 错误码 | 说明 | HTTP状态码 |
|--------|------|------------|
| `INVALID_INPUT` | 输入参数无效 | 400 |
| `NOT_FOUND` | 资源不存在 | 404 |
| `INTERNAL_ERROR` | 服务器内部错误 | 500 |

**错误响应格式**
```typescript
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "需求描述不能为空"
  },
  "timestamp": "2024-01-15T10:30:00.123Z"
}
```

### 4.5 前后端数据交互流程

```
┌─────────┐                           ┌─────────┐
│  前端   │                           │  后端   │
└────┬────┘                           └────┬────┘
     │                                      │
     │  1. POST /api/requirement/analyze    │
     │  ──────────────────────────────────►│
     │     { rawInput: "工地50人劳保" }     │
     │                                      │
     │                                      │ 2. 场景识别算法
     │                                      │ 3. 产品拆解
     │                                      │ 4. 返回 ParsedRequirement
     │◄─────────────────────────────────────
     │  { success: true, data: { requirement } }
     │
     │  5. POST /api/compliance/check       │
     │  ──────────────────────────────────►│
     │     { products: [...], scene }      │
     │                                      │
     │                                      │ 6. 规则校验 + AI分析
     │                                      │ 7. 返回 ComplianceResult[]
     │◄─────────────────────────────────────
     │
     │  8. POST /api/products/recommend     │
     │  ──────────────────────────────────►│
     │     { categories: [...], scene }     │
     │                                      │
     │                                      │ 9. 评分算法排序
     │                                      │ 10. 返回推荐产品[]
     │◄─────────────────────────────────────
     │
     │  11. POST /api/proposal/generate      │
     │  ──────────────────────────────────►│
     │     { products: [...], scene }       │
     │                                      │
     │                                      │ 12. 计算总价
     │                                      │ 13. 计算合规率
     │                                      │ 14. 返回 Proposal
     │◄─────────────────────────────────────
     │
     ▼
```

---

## 五、Mock数据

### 5.1 产品数据

共计 **20个产品**，涵盖5个品类：

| 品类 | 产品数量 | ID前缀 |
|------|----------|--------|
| 安全帽 (helmet) | 10 | helmet-001 ~ helmet-010 |
| 防护手套 (gloves) | 10 | gloves-001 ~ gloves-010 |

### 5.2 供应商数据

共计 **6家供应商**：

| ID | 名称 | 评分 | 认证 |
|----|------|------|------|
| s001 | 震坤行 | 4.9 | ISO 9001, LA, CE |
| s002 | 江苏安全防护科技有限公司 | 4.8 | ISO 9001, LA, CE |
| s003 | 北京劳保用品集团 | 4.6 | ISO 9001, LA |
| s004 | 上海焊接防护设备有限公司 | 4.9 | ISO 9001, LA, TUV |
| s005 | 广东华南劳保用品有限公司 | 4.5 | ISO 9001, LA |
| s006 | 浙江恒安防护科技股份有限公司 | 4.7 | ISO 9001, LA |

### 5.3 合规规则数据

共计 **10条规则**，覆盖各品类的国家标准要求。

---

## 六、技术选型依据

| 选型 | 技术 | 理由 |
|------|------|------|
| 前端框架 | React 18 | 生态丰富，组件化开发效率高 |
| 构建工具 | Vite 5 | 极速开发体验，热更新快 |
| UI库 | Ant Design 5 | 企业级组件丰富，符合采购系统风格 |
| 状态管理 | Zustand | 轻量级，API简洁，学习成本低 |
| 后端框架 | Express 4 | 成熟稳定，中间件生态丰富 |
| AI服务 | DeepSeek API | 成本效益高，中文理解能力强 |
| 数据存储 | Mock Data | MVP阶段快速验证，后续可替换为真实数据库 |

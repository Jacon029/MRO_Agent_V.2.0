# MRO 合规采购助手

MRO（Maintenance, Repair & Operations）合规采购助手是一款基于AI的劳保用品采购辅助工具，专注于劳保手套和安全帽品类，帮助企业快速完成合规采购方案的生成。

## 产品定位

- **核心价值**：通过AI智能分析，帮助企业快速识别采购需求、校验合规性、推荐合适产品，生成完整采购方案
- **目标用户**：企业采购人员、安全管理人员
- **应用场景**：建筑工地/重体力作业、焊接/热加工作业

## 功能流程

```
需求输入 → AI分析 → 合规校验 → 产品推荐 → 方案生成
```

### 功能模块

1. **需求输入** - 用户自由输入自然语言采购需求
2. **AI分析** - AI自动识别场景、拆解产品需求
3. **合规校验** - 按场景对应的安全标准逐一校验产品合规性
4. **产品推荐** - 基于合规性、价格、供应商资质等维度推荐产品
5. **方案生成** - 汇总选择的产品，计算总价和合规率，生成完整采购方案

## 技术架构

### 前端技术栈
- React 18 + TypeScript
- Vite 5
- Ant Design 5
- Zustand（状态管理）
- Axios（API请求）

### 后端技术栈
- Node.js + TypeScript
- Express 4
- DeepSeek API（AI分析）

## 模块化架构规范

### 架构分层

本项目采用"核心层 + 品类模块层"分层架构：

- **核心层**（`routes/`、`services/`、`repositories/`）：承载与品类无关的通用业务流程，只做协议映射、流程编排和数据访问
- **品类模块层**（`modules/mro/`）：集中承载 MRO（劳保用品）品类的专属业务逻辑

### `modules/mro/` 目录职责

| 文件 | 职责 |
|------|------|
| `modules/mro/index.ts` | `MroModule` 接口定义 + `createMroModule()` 工厂函数（零依赖、零副作用） |
| `modules/mro/scenes.ts` | 高风险场景常量（`HIGH_RISK_SCENES`） |
| `modules/mro/categories.ts` | 合法品类常量（`VALID_CATEGORIES`） |
| `modules/mro/tools.ts` | AI 工具定义（OpenAI Function Calling 格式）+ 类型契约 |

### 核心层禁止事项

**核心层定义**：`routes/`、`services/`、`repositories/` 三个目录

以下行为在核心层被严格禁止：

1. **禁止硬编码品类逻辑**：不得出现 `if (category === 'helmet')` 等品类相关判断
2. **禁止直接 import 模块内部文件**：必须通过 `mroModule` 接口访问（例外：`tools/toolExecutor.ts` 保留 type-only import）
3. **禁止定义品类专属常量**：场景列表、品类列表、工具定义等必须来自 `modules/mro/`

### MroModule 接口契约

核心服务通过 `mroModule` 接口消费 MRO 数据，禁止绕过接口直接访问模块内部：

```typescript
interface MroModule {
  scenes: { HIGH_RISK_SCENES: ReadonlySet<string> }
  categories: { VALID: readonly ProductCategory[] }
  tools: {
    definitions: readonly ToolDefinition[]
    names: { TOOL: typeof TOOL_NAMES; AGENT: typeof AGENT_TOOL_NAMES }
  }
}
```

### 第二品类扩展指引

接入第二品类时，创建独立的 `modules/<new-category>/` 目录，不得污染 `modules/mro/`。详细规范见 [项目架构规范_v1.0.md](docs/项目架构规范_v1.0.md) 第 8 章。

### 项目结构

```
MRO Compliance Purchasing Assistant/
├── backend/          # 后端服务
│   ├── src/
│   │   ├── routes/   # API路由
│   │   ├── services/ # 业务服务
│   │   ├── data/     # Mock数据
│   │   ├── types/    # 类型定义
│   │   ├── app.ts    # Express应用
│   │   └── server.ts # 服务入口
│   └── package.json
├── frontend/         # 前端应用
│   ├── src/
│   │   ├── pages/    # 页面组件
│   │   ├── services/ # API服务
│   │   ├── stores/   # 状态管理
│   │   ├── types/    # 类型定义
│   │   ├── styles/   # 样式文件
│   │   ├── App.tsx   # 应用入口
│   │   └── main.tsx  # 启动文件
│   └── package.json
├── docs/             # 项目文档
└── README.md
```

## 快速开始

### 环境要求
- Node.js >= 18.0.0
- npm >= 9.0.0

### 安装依赖

```bash
# 安装后端依赖
cd backend
npm install

# 安装前端依赖
cd ../frontend
npm install
```

### 启动服务

```bash
# 启动后端服务（端口 3001）
cd backend
npm run dev

# 启动前端服务（端口 5173）
cd ../frontend
npm run dev
```

### 访问应用

打开浏览器访问：http://localhost:5173/

## API接口

| 接口 | 方法 | 说明 |
|------|------|------|
| /api/ | GET | 健康检查 |
| /api/requirement/analyze | POST | 需求分析 |
| /api/compliance/check | POST | 合规校验 |
| /api/products/recommend | POST | 产品推荐 |
| /api/proposal/generate | POST | 方案生成 |

## 合规标准

### 头部防护
- GB 2811-2019 头部防护 安全帽
- GB 3609.1-2016 职业眼面部防护 焊接防护

### 手部防护
- GB 24541-2019 手部防护 机械危害防护手套
- GB 17622-2008 带电作业用绝缘手套

### 足部防护
- GB 21148-2020 足部防护 安全鞋

### 认证要求
- LA劳安认证
- CE认证
- ISO 9001质量管理体系

## 开发规范

参考项目文档：
- [AGENT宪法](AGENTS.md)
- [项目架构规范](docs/项目架构规范_v1.0.md)
- [实施真源文档](docs/实施真源文档V1.0.md)

## MVP阶段功能

- ✅ 需求输入页面
- ✅ AI场景识别与需求拆解
- ✅ 合规规则校验
- ✅ 产品推荐与选择
- ✅ 采购方案生成

## 后续规划

- 阶段一：数据真实化（接入真实供应商和产品数据）
- 阶段二：规则配置化（支持企业自定义合规规则）
- 阶段三：体验升级（PDF导出、用户系统、历史方案）
- 阶段四：商业化（SaaS订阅、供应商入驻）

## License

MIT License
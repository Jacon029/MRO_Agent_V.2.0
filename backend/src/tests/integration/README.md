# 主链路集成测试

## 范围

覆盖 mvp-assessment.md 阶段一第 2 步要求的「需求分析 → 合规校验 → 产品推荐」主链路回归集。

## 运行

```bash
cd backend
npx vitest run src/tests/integration/mainFlow.test.ts
```

## 测试隔离方案

| 维度 | 方案 | 实现 |
|---|---|---|
| 测试策略 | 双轨（Q1=A） | 保留现有 `api.test.ts` 不动，新增本测试 |
| AI mock | vi.mock（Q2=B） | 不修改源码，用 vitest mock 替换 `aiService` 模块 |
| 数据库隔离 | 临时目录 SQLite（Q3=A） | 用 `vi.hoisted()` 在 import 之前设置 `DB_PATH` |
| Mock 数据 | 手写 fixture（Q4=A） | 从 `tests/fixtures/aiResponses.ts` 取数据 |

### 关键实现

1. **`vi.hoisted()` 设置 DB_PATH**：在所有 import 之前创建临时目录并设置 `process.env.DB_PATH`，确保 `database.ts` 初始化单例时读到临时文件路径
2. **`vi.mock()` 替换 aiService**：用 `vi.fn()` 占位，具体返回值在 `beforeEach` 中通过 `mockResolvedValue` 配置
3. **`l3Provider` 注入**：`complianceService.checkProducts` 已有 `l3Provider` 可选参数，测试直接注入确定性 L3 结果，无需 mock
4. **`getProductsByCategory` 避开 LLM**：`productService.scoreWithLLM` 直接 fetch DeepSeek，测试用 `getProductsByCategory`（不调 LLM）验证推荐排序

## 测试用例（17 个）

### Smoke 测试（1 个）
- 主链路三步全部能调用

### 正常路径测试（4 个）
- 建筑工地安全帽采购：AI 解析 → construction 场景 + helmet 品类
- 合规校验建筑场景 helmet 产品：L3 通过 → 最终有效状态
- 产品推荐：建筑场景 helmet 品类按规则评分排序
- 焊接车间手套+面罩采购：AI 解析 → welding 场景 + 多品类

### 异常路径测试（12 个）
- **AI 失败降级**（1 个）：AI 抛异常 → 降级到关键词匹配 → 仍返回有效 ParsedRequirement
  - 注：本测试记录当前实现的缺陷（无法区分 AI 成功与降级），mvp-assessment.md 第三步修复后需更新断言
- **非 MRO 输入**（1 个）：AI 判定非 MRO → 抛 NonMROError
- **合规裁决纯函数 arbitrate**（5 个）：覆盖 baseline=fail/pass/warning × L3 高/低置信 的关键组合
- **合规状态影响推荐分数**（4 个）：覆盖 fail/warning/suspended/pass 四种状态的分数调整
- **L3 低置信触发挂起**（1 个）：L3 置信度低于阈值 → 最终状态为 suspended 或 fail

## 已知非本轮债务

以下测试失败是**预先存在的**（git stash 验证），与本步骤无关：

### `database.test.ts`（8/13 失败）
- 断言期望 20 条产品，实际 202 条（Phase 1 扩展种子数据后断言未更新）
- 断言期望 6 条供应商，实际 8 条
- 断言期望 10 条合规规则，实际 33 条
- 断言期望 `helmet-001` 存在，实际产品 ID 命名已变更

### `api.test.ts`（3/11 失败）
- 合规校验 API 返回 400（输入验证失败，可能请求体格式过时）
- 方案生成 API 返回 totalAmount=0（可能产品推荐为空）

这些失败的修复属于 mvp-assessment.md 后续步骤（P1 修复 / Repository 引入）的范围。

## 文件结构

```
backend/src/tests/
├── integration/
│   ├── mainFlow.test.ts   # 主链路集成测试（本轮新增）
│   └── README.md          # 本文件
├── helpers/               # 测试 helpers（本轮新增）
│   ├── db.ts              # 临时数据库路径管理（已被 vi.hoisted 替代，保留供未来使用）
│   ├── seed.ts            # 测试种子数据初始化
│   └── aiMock.ts          # AI mock 工厂（保留供未来扩展）
├── fixtures/              # 测试 fixture（本轮新增）
│   └── aiResponses.ts     # AI 响应 fixture 数据
├── api.test.ts            # 现有 HTTP 集成测试（未改动）
├── database.test.ts       # 现有数据库测试（未改动，有预先存在失败）
└── validators.test.ts     # 现有输入风控测试（未改动）
```

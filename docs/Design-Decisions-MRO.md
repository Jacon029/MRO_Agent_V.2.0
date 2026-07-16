# MRO 合规采购助手 — 设计决策纪要（三大增强方向）

主理人：齐活林（Qi） | 日期：2026-07-16
基于用户授权"全程设计"，对三大增强方向作出锁定决策，作为架构师产出增量架构设计的输入。

---

## 一、方向2：合规裁决确定性 + AI 建议层边界

### 决策 2.1 — L3 升级权限
- 采用**保守升级**：L3 AI 可将 `pass → warning`（发现风险时降级提示），**绝不**修改 `fail`。
- 理由：合规场景宁错杀（提示）不漏过；但确定性 `fail` 的裁决权不可被非确定层剥夺。

### 决策 2.2 — 置信度门槛
- 阈值**可配置**（`config.ts: COMPLIANCE_CONFIDENCE_THRESHOLD`），**默认 0.85**。
- 理由：采购合规属安全关键，阈值偏高；部署方可按风险偏好下调。

### 决策 2.3 — suspended 处理
- `suspended` 产品**保留在推荐列表**，带"待人工确认"徽标；同时进入**审核队列（待办）**。
- **不计入方案"合规通过"统计**；方案概览显式标注待确认项。
- 理由：透明度优先，且不让 AI 的不确定沉默地变成"通过"或"漏推"。

### 裁决契约（供 T02 实现）
```
baseline = aggregate(L1, L2)        // 确定性, confidence=1.0
if baseline == 'fail':
    status = 'fail'                 // AI 无权翻案
elif L3.confidence >= THRESHOLD:
    status = (L3 flags risk) ? upgrade(baseline, 'warning') : baseline
else:
    status = 'suspended'            // 不确定 → 交人工
```

### 字段变更（供 T02 / schema 实现）
- `ComplianceRule` 增加 `operator`：`contains | notContains | in | eq | gte | lte | matches`
- `ComplianceCheckItem` 增加 `confidence: number`、`layer: 'hard_rule' | 'scene' | 'ai'`
- `ComplianceResult` 增加 `confidence: number`，`status` 允许值增加 `'suspended'`

---

## 二、方向3：信任三件套（置信度门槛 + 异常挂起 + 审计留痕）

### 3.1 置信度门槛
- 复用决策 2.2 的阈值；L3 输出 `confidence`；低于阈值 → 该 check 标记 `low-confidence`。
- 多个 check 中任一 `low-confidence` 且无法被确定性层覆盖 → 整体倾向 `suspended`。

### 3.2 异常挂起（suspended 态）
触发条件（任一即挂起）：
- (a) L3 confidence < 阈值
- (b) 规则矛盾：同一字段既被某规则要求通过、又被另一规则判失败
- (c) AI 识别到高未知风险（riskLevel=high 且无对应规则覆盖）

挂起后进入审核队列，等待人工 `resolve`（approve / reject + 备注 + 审核人）。

### 3.3 审计留痕
- `compliance_check_logs` 增加字段：`confidence`、`layer`、`triggered_by('rule'|'ai'|'human')`、`suspended_by`、`resolved`、`resolved_by`、`resolved_at`、`resolve_note`。
- `tool_call_logs` 记录每次 AI 调用（输入摘要 / 输出 / 耗时 / success）。
- 原则：**任何裁决可回溯到"谁、基于什么输入、用什么规则/模型、得出什么结论、是否被复核"**。

---

## 三、方向1：流程状态机显式化

### 状态集合
```
IDLE → REQUIREMENT_INPUT → REQUIREMENT_ANALYSIS → COMPLIANCE_CHECK
     → SUPPLIER_SCREENING → PRODUCT_RECOMMEND → PROPOSAL_OVERVIEW
```
附加子态：`SUSPENDED`（合规期）、`REVIEW_QUEUE`（挂起待办）。

### 转换与守卫（guards）
- 仅当 `REQUIREMENT_ANALYSIS` 完成，方可进入 `COMPLIANCE_CHECK`。
- 仅当 `COMPLIANCE_CHECK` 无未决 `fail/suspended` 阻塞，方可进入 `PROPOSAL_OVERVIEW`（suspended 允许进入但方案标注）。
- 任意步骤可经 guard 校验回退到前序步骤（可回溯网状）。
- Agent 侧边助手可派发事件（如 `revise_requirement` → 回到 `REQUIREMENT_INPUT`）。

### 实现
- 轻量自研：`flow/stateMachine.ts`（transition table + reducer），前后端同构。
- 后端 `session.context` 持久化当前 `flowState`。
- **不引入 XState 等重依赖**。

---

## 四、对任务基线的影响
- **T01（schema/类型/种子）**：基本不受影响，可继续；种子数据需保证存在"缺认证 / 低置信"样本以验证 `suspended` 路径。
- **T02（合规引擎）**：**re-baseline**，按本纪要裁决契约重写三层 + 仲裁。
- **新增任务**：状态机模块（`flow/`）、信任三件套（审计表 + 审核队列 + 挂起 UI）、规则 `operator` 支持。
- 架构师据此产出**增量设计补丁（delta）** + 重排任务列表。

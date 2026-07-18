/**
 * 项目级常量单一真源（P1 修复，mvp-assessment.md 3.1 节）
 *
 * 仅存放跨模块复用或重复定义的常量。模块内部常量保留在各自模块中。
 *
 * 提取原则（AGENTS.md "抽象只在能减少真实复杂度时引入"）：
 * - 重复定义的常量必须提取（避免不一致）
 * - 跨模块复用的常量可以提取（减少耦合）
 * - 模块内部常量保留在模块内（避免过度集中增加间接性）
 */
import type { SceneType } from '../types/compliance'

/**
 * 场景标签映射（中文显示名）
 *
 * 单一真源：requirementService 和 pdfService 共用，避免重复定义导致内容或类型不一致。
 * 旧实现：requirementService 用 Record<SceneType, string>，pdfService 用 Record<string, string>，
 * 内容相同但类型不统一，新增场景时容易遗漏一处。
 */
export const SCENE_LABELS: Record<SceneType, string> = {
  construction: '建筑工地/重体力作业',
  welding: '焊接/热加工作业'
}

/**
 * Agent 工具调用循环上限
 *
 * 单一真源：aiService.chatWithTools 和 agentService.runAgent 共用。
 * 旧实现：aiService 用 MAX_LOOP_COUNT=5，agentService 用 DEFAULT_MAX_LOOPS=5，
 * 命名不一致且语义相同，修改时容易遗漏一处。
 */
export const AGENT_MAX_LOOPS = 5

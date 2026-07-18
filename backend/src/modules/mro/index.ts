/**
 * MRO 模块对外接口（阶段二步骤 1 + 3）。
 *
 * 职责：
 * - 定义 MroModule interface，作为 MRO 专属业务逻辑对核心服务暴露的契约。
 * - 提供 createMroModule() 工厂函数，零依赖创建模块实例。
 * - 导出模块级默认实例 mroModule，消费者可直接 import。
 *
 * 设计依据：
 * - mvp-assessment.md 4.1 节：MRO 逻辑独立成 modules/mro/ 目录，通过清晰接口暴露。
 * - AGENTS.md 设计规则：共享语义必须单一真源；adapter/controller/UI 只做协议映射，不拥有核心业务语义。
 * - AGENTS.md 禁止过度封装：不引入 SPI/运行时/沙箱，手写工厂函数即可。
 *
 * 步骤演进：
 * - 步骤 1：实现 scenes + categories 部分（纯常量，零依赖）。
 * - 步骤 2：搬迁 MRO 专属工具定义到 modules/mro/tools.ts。
 * - 步骤 3：扩展 interface 包含 tools 部分（definitions + names），完成 interface 完整定义。
 * - 步骤 4：消费者改用 mroModule.tools.definitions 访问工具列表。
 */

import { HIGH_RISK_SCENES } from './scenes'
import { VALID_CATEGORIES, type ProductCategory } from './categories'
import { tools, TOOL_NAMES, type ToolDefinition } from './tools'
import type { SceneType } from '../../types/compliance'

/**
 * MRO 模块对外接口。
 *
 * 核心服务通过此接口访问 MRO 专属逻辑，不直接 import modules/mro/ 内部文件。
 * 步骤 3：interface 完整定义（scenes + categories + tools）。
 *
 * 设计决策：
 * - tools 部分只暴露 definitions + names（静态数据），不暴露 executeTool（行为）。
 *   理由：executeTool 依赖 service 实例，纳入 interface 会破坏零依赖设计；
 *   核心服务只需工具定义列表传给 AI，工具执行仍通过 toolExecutor 直接调用。
 */
export interface MroModule {
  /** MRO 场景相关常量 */
  readonly scenes: {
    /** 高危场景集合（建议规则升级为必需） */
    readonly HIGH_RISK_SCENES: ReadonlySet<SceneType>
  }
  /** MRO 品类相关常量 */
  readonly categories: {
    /** 有效品类枚举（用于参数校验） */
    readonly VALID: readonly ProductCategory[]
  }
  /** MRO Agent 工具定义（符合 OpenAI Function Calling 规范） */
  readonly tools: {
    /** 工具定义列表（传给 AI 的 function 列表） */
    readonly definitions: readonly ToolDefinition[]
    /** 工具名称常量（用于工具调用路由） */
    readonly names: typeof TOOL_NAMES
  }
}

/**
 * 创建 MRO 模块实例。
 *
 * 零依赖工厂函数，符合 mvp-assessment.md 4.2 节"手写 DI，20 行代码零依赖"原则。
 * 步骤 3：聚合 scenes + categories + tools 全部静态数据。
 */
export function createMroModule(): MroModule {
  return {
    scenes: {
      HIGH_RISK_SCENES
    },
    categories: {
      VALID: VALID_CATEGORIES
    },
    tools: {
      definitions: tools,
      names: TOOL_NAMES
    }
  }
}

/**
 * 模块级默认实例。
 *
 * 消费者可从 'modules/mro' 直接 import 此实例，无需调用 createMroModule()。
 * 步骤 4 将引导消费者改用 mroModule.tools.definitions 访问工具列表。
 */
export const mroModule: MroModule = createMroModule()

/**
 * MRO 品类相关常量与类型（阶段二步骤 1）。
 *
 * 步骤 1：从 tools/toolExecutor.ts 复制 VALID_CATEGORIES 定义（零行为变更）。
 * 步骤 2：toolExecutor.ts 改为从此处 import，消除重复定义。
 *
 * ProductCategory 类型真源仍在 types/requirement.ts，此处仅 re-export 方便消费者从单一入口 import。
 */

import type { ProductCategory } from '../../types/requirement'

/**
 * MRO 有效品类枚举。
 * 用于 toolExecutor.validateCategory 校验 AI 工具调用参数。
 */
export const VALID_CATEGORIES: readonly ProductCategory[] = [
  'gloves',
  'helmet',
  'shoes',
  'clothing',
  'accessories'
]

/** re-export 类型，方便消费者从单一入口 import */
export type { ProductCategory }

/**
 * MRO 场景相关常量（阶段二步骤 1）。
 *
 * 步骤 1：从 services/sceneService.ts 复制 HIGH_RISK_SCENES 定义（零行为变更）。
 * 步骤 2：sceneService.ts 改为从此处 import，消除重复定义。
 *
 * 依据：焊接/化工/电气/矿山等场景事故后果严重，建议性防护缺失同样不可接受。
 * 在 sceneService.adaptForScene 中，原 suggestion（建议）规则在此类场景下升级为 required（必需）。
 */

import type { SceneType } from '../../types/compliance'

/**
 * 高危场景集合：在此类场景下，原 suggestion（建议）规则升级为 required（必需）。
 */
export const HIGH_RISK_SCENES: ReadonlySet<SceneType> = new Set<SceneType>([
  'welding',
  'chemical',
  'electrical',
  'mining'
])

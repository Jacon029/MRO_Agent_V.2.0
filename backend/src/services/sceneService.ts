/**
 * 场景适配服务（T02，方向2 第二层 L2）。
 *
 * 职责：
 * - listScenes / getSceneById：场景数据访问（包装 Repository，作为单一可信来源）。
 * - getApplicableRules(category, sceneId)：过滤出适用于「品类 + 场景」的合规规则。
 * - adaptForScene(rules, scene)：场景适配，按场景升降级严重度。
 *   高危场景（welding/chemical/electrical/mining）将 suggestion 规则升级为 required，
 *   使「建议项不达标」在严苛场景下升级为「不合规 fail」。
 *
 * 本服务为纯确定性逻辑（confidence=1.0），不调用 AI。
 *
 * 步骤 5 重构（mvp-assessment.md 4.2 节）：改为 class，构造函数注入 SceneRepository + ComplianceRuleRepository。
 */

import type { ComplianceRule, Scene, SceneType } from '../types/compliance'
import { SceneRepository } from '../repositories/sceneRepository'
import { ComplianceRuleRepository } from '../repositories/complianceRuleRepository'
import { getDb } from '../db/database'

/**
 * 高危场景集合：在此类场景下，原 suggestion（建议）规则升级为 required（必需）。
 * 依据：焊接/化工/电气/矿山等场景事故后果严重，建议性防护缺失同样不可接受。
 */
const HIGH_RISK_SCENES = new Set<SceneType>(['welding', 'chemical', 'electrical', 'mining'])

export class SceneService {
  constructor(
    private sceneRepo: SceneRepository,
    private ruleRepo: ComplianceRuleRepository
  ) {}

  /** 列出全部场景 */
  listScenes(): Scene[] {
    return this.sceneRepo.getAll()
  }

  /** 按 ID 获取场景；不存在返回 null */
  getSceneById(id: SceneType): Scene | null {
    if (!id) return null
    return this.sceneRepo.getById(id)
  }

  /**
   * 获取适用于 (category, scene) 的规则集合。
   * 规则适用条件：
   * - 品类必须匹配
   * - 场景限制为空（全局生效）或正好等于当前场景
   * 注意：场景不匹配的规则不纳入（交由其它场景或全局规则约束）。
   */
  getApplicableRules(category: string, sceneId?: SceneType): ComplianceRule[] {
    const all = this.ruleRepo.getAll().filter((r) => r.category === category)
    if (!sceneId) {
      // 无场景时仅取全局规则
      return all.filter((r) => !r.scene)
    }
    return all.filter((r) => !r.scene || r.scene === sceneId)
  }

  /**
   * 场景适配：高危场景下把 suggestion 规则升级为 required。
   * 返回新数组（不修改入参），升级后的规则保留原 id/name/standard 等，
   * 仅 isRequired 提升，并在 description 追加升级说明，便于审计追溯。
   *
   * @param rules  待适配的规则（通常来自 getApplicableRules）
   * @param scene  当前场景对象（为 null 或不属高危场景时原样返回）
   */
  adaptForScene(rules: ComplianceRule[], scene: Scene | null): ComplianceRule[] {
    if (!scene || !HIGH_RISK_SCENES.has(scene.id)) {
      return rules
    }
    return rules.map((rule) => {
      if (rule.isRequired) return rule
      return {
        ...rule,
        isRequired: true,
        description: `${rule.description}（高危场景「${scene.name}」已升级为必需项）`
      }
    })
  }
}

// 模块级默认实例（步骤 6 将由 ServiceFactory 集中创建）
export const sceneService = new SceneService(
  new SceneRepository(getDb()),
  new ComplianceRuleRepository(getDb())
)

export default sceneService

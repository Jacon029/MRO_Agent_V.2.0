/**
 * 合规引擎服务（T02，核心三层重写）。
 *
 * 三层架构（方向2）：
 * - L1 硬规则层（hard_rule）：对每条适用规则调用 ruleEngine.evaluate 确定性判定。
 *   isRequired 且判定不通过 → 该检查项 fail；否则 pass。confidence=1.0。
 * - L2 场景适配层（scene）：sceneService 过滤适用规则并按场景升降级严重度
 *   （高危场景把 suggestion 升 required）。confidence=1.0。
 * - L3 AI 补充层（ai）：aiService.analyzeCompliance 仅返回 pass/warning + confidence。
 *   绝不返回 fail，绝不降级；只能把 baseline 的 pass 升级为 warning。
 *
 * 裁决（arbitrate，纯函数并导出）：
 * - baseline='fail'（任何 required 规则 L1/L2 不通过）→ 最终 'fail'（AI 不可推翻）。
 * - 否则 baseline='warning'（存在 non-required 不通过/警示）→ 'warning'；否则 'pass'。
 * - 最终：baseline='fail'→'fail'；elif L3 confidence>=阈值 有风险→'warning' 否则 baseline；
 *   else（低置信）→'suspended'。
 *
 * 每次判定后 auditService.logComplianceCheck 落库（suspendedBy='system' 仅当 suspended）。
 *
 * 步骤 5 重构（mvp-assessment.md 4.2 节）：改为 class，构造函数注入 SceneService + AuditService。
 * aiService / ruleEngine 保留模块级 import（前者是 mock 目标需保持对象字面量；后者是纯函数）。
 */

import type {
  ComplianceResult,
  ComplianceStatus,
  ComplianceCheckItem,
  ComplianceLayer,
  TriggeredBy,
  SceneType,
  Scene
} from '../types/compliance'
import type { Product } from '../types/product'
import { evaluate } from './ruleEngine'
import { SceneService, sceneService } from './sceneService'
import { aiService } from './aiService'
import { AuditService, auditService } from './auditService'
import { COMPLIANCE_CONFIDENCE_THRESHOLD } from '../config'
import { logger } from '../utils/logger'

/** L3 分析结果形状（与 aiService.analyzeCompliance 对齐） */
export interface L3Result {
  status: 'pass' | 'warning'
  suggestions: string[]
  confidence: number
}

/** 可被注入的 L3 提供方（默认走 aiService.analyzeCompliance，测试可注入确定性结果） */
export type L3Provider = (
  productName: string,
  sceneLabel: string
) => Promise<L3Result>

/** 计算确定性基线（L1 + L2 聚合） */
function computeBaseline(checks: ComplianceCheckItem[]): ComplianceStatus {
  const hasRequiredFail = checks.some((c) => c.level === 'required' && c.status === 'fail')
  if (hasRequiredFail) return 'fail'

  const hasSuggestionIssue = checks.some(
    (c) => c.level === 'suggestion' && (c.status === 'fail' || c.status === 'warning')
  )
  return hasSuggestionIssue ? 'warning' : 'pass'
}

/**
 * 裁决纯函数（导出，供单测与复用）。
 * @param baseline 确定性基线（L1+L2 聚合）：'pass' | 'warning' | 'fail'
 * @param l3       L3 AI 结果（status 仅 pass/warning，confidence 0~1）
 * @returns 最终合规状态
 */
export function arbitrate(baseline: ComplianceStatus, l3: L3Result): ComplianceStatus {
  // AI 不可推翻确定性 fail
  if (baseline === 'fail') return 'fail'

  // 高置信：有风险（L3 提示 warning）则 warning，否则保持 baseline
  if (l3.confidence >= COMPLIANCE_CONFIDENCE_THRESHOLD) {
    return l3.status === 'warning' ? 'warning' : baseline
  }

  // 低置信：交由人工复核挂起
  return 'suspended'
}

/**
 * 根据最终状态推导审计元数据（主导层 / 置信度 / 触发方 / 挂起方）。
 */
function deriveAuditMeta(
  finalStatus: ComplianceStatus,
  l3Confidence: number
): { layer: ComplianceLayer; confidence: number; triggeredBy: TriggeredBy; suspendedBy: string | null } {
  if (finalStatus === 'fail') {
    // 确定性硬规则导致的不合规
    return { layer: 'hard_rule', confidence: 1.0, triggeredBy: 'rule', suspendedBy: null }
  }
  if (finalStatus === 'suspended') {
    // 低置信挂起：由系统发起，AI 层参与
    return { layer: 'ai', confidence: l3Confidence, triggeredBy: 'ai', suspendedBy: 'system' }
  }
  // pass / warning：L3 AI 参与主导
  return { layer: 'ai', confidence: l3Confidence, triggeredBy: 'ai', suspendedBy: null }
}

export class ComplianceService {
  constructor(
    private sceneService: SceneService,
    private auditService: AuditService
  ) {}

  /**
   * 构建 L1 + L2 检查项集合。
   * - L1：对每条适用规则 evaluate；isRequired 不通过 → fail，否则 pass。
   * - L2：sceneService.adaptForScene 升降级严重度后，按规则场景归属标记 layer。
   */
  private buildChecks(product: Product, scene: Scene | null): ComplianceCheckItem[] {
    const applicable = this.sceneService.getApplicableRules(product.category, scene?.id)
    const adapted = this.sceneService.adaptForScene(applicable, scene)

    const checks: ComplianceCheckItem[] = []
    for (const rule of adapted) {
      const passed = evaluate(rule, product, scene ?? undefined)
      let status: ComplianceStatus
      if (!passed && rule.isRequired) status = 'fail'
      else if (!passed && !rule.isRequired) status = 'warning'
      else status = 'pass'

      checks.push({
        ruleId: rule.id,
        ruleName: rule.name,
        standard: rule.standard,
        status,
        message:
          status === 'pass'
            ? '符合标准要求'
            : `不符合要求：${rule.description}`,
        level: rule.isRequired ? 'required' : 'suggestion',
        confidence: 1.0,
        // 场景专属规则（含高危升级）归 L2 scene 层，全局规则归 L1 hard_rule 层
        layer: rule.scene ? 'scene' : 'hard_rule'
      })
    }
    return checks
  }

  /**
   * 对完整 Product 列表执行三层合规校验。
   * @param products   完整产品对象数组（调用方负责解析为全量 Product）
   * @param scene      场景 ID（SceneType）
   * @param l3Provider 可选 L3 提供方；缺省使用 aiService.analyzeCompliance（真实 AI）
   * @returns 填充 confidence / layer 的 ComplianceResult 数组（每条均落审计库）
   */
  async checkProducts(
    products: Product[],
    scene: SceneType,
    l3Provider?: L3Provider
  ): Promise<ComplianceResult[]> {
    const sceneObj = this.sceneService.getSceneById(scene)
    const results: ComplianceResult[] = []

    for (const product of products) {
      const checks = this.buildChecks(product, sceneObj)

      const l3: L3Result = l3Provider
        ? await l3Provider(product.name, sceneObj?.label ?? scene)
        : await aiService.analyzeCompliance(product.name, sceneObj?.label ?? scene)

      const baseline = computeBaseline(checks)
      const finalStatus = arbitrate(baseline, l3)

      const { layer, confidence, triggeredBy, suspendedBy } = deriveAuditMeta(
        finalStatus,
        l3.confidence
      )

      this.auditService.logComplianceCheck({
        productId: product.id,
        scene: scene ?? '',
        status: finalStatus,
        checks,
        suggestions: l3.suggestions,
        confidence,
        layer,
        triggeredBy,
        suspendedBy
      })

      results.push({
        productId: product.id,
        productName: product.name,
        category: product.category,
        status: finalStatus,
        checks,
        suggestions: l3.suggestions,
        confidence
      })
    }

    return results
  }
}

// 模块级默认实例（步骤 6 将由 ServiceFactory 集中创建）
export const complianceService = new ComplianceService(sceneService, auditService)

export default complianceService

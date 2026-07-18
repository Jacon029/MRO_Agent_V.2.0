/**
 * 审计 / 挂起 / 审核服务（T07，方向3 信任三件套）。
 *
 * - logComplianceCheck：写 compliance_check_logs（审计列全量，默认 resolved=0）。
 * - getReviewQueue：查 status='suspended' AND resolved=0 的待办。
 * - resolveComplianceCheck：approve 保留原结论 / reject 置 'fail'，并写入复核人/时间/备注。
 *
 * 步骤 5 重构（mvp-assessment.md 4.2 节）：改为 class，构造函数注入 ComplianceCheckLogRepository。
 * 委托 Repository 完成 compliance_check_logs 的写入与查询；本服务只承载审计语义。
 */

import type { ComplianceCheckLog, LogComplianceCheckParams } from '../types/compliance'
import { ComplianceCheckLogRepository } from '../repositories/complianceCheckLogRepository'
import { getDb } from '../db/database'
import { COMPLIANCE_LOG_ENABLED } from '../config'
import { logger } from '../utils/logger'

export type ResolveDecision = 'approve' | 'reject'

export class AuditService {
  constructor(private repo: ComplianceCheckLogRepository) {}

  /**
   * 记录一次合规判定到审计日志。
   * @returns 日志 ID；若日志被禁用或写入失败则返回 null。
   */
  logComplianceCheck(params: LogComplianceCheckParams): string | null {
    if (!COMPLIANCE_LOG_ENABLED) {
      logger.warn('合规审计日志已禁用，跳过写入', { productId: params.productId, scene: params.scene })
      return null
    }
    try {
      return this.repo.insert(params)
    } catch (error: any) {
      logger.error('写入合规审计日志失败', { error: error.message, productId: params.productId })
      return null
    }
  }

  /** 获取审核队列（全部 suspended 且未复核的待办） */
  getReviewQueue(): ComplianceCheckLog[] {
    return this.repo.getReviewQueue()
  }

  /**
   * 人工复核一条挂起日志。
   * @param decision 'approve' 保留原结论 / 'reject' 置为 fail
   * @returns 复核后的 { status }；若日志不存在或异常返回 null。
   */
  resolveComplianceCheck(
    id: string,
    decision: ResolveDecision,
    note: string,
    reviewer: string
  ): { status: string } | null {
    try {
      return this.repo.resolve(id, decision, note, reviewer)
    } catch (error: any) {
      logger.error('复核合规日志失败', { error: error.message, id, decision })
      return null
    }
  }
}

// 模块级默认实例（步骤 6 将由 ServiceFactory 集中创建）
export const auditService = new AuditService(new ComplianceCheckLogRepository(getDb()))

export default auditService

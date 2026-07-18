import type { CheckComplianceRequest, CheckComplianceResponse, ResolveComplianceRequest, ResolveComplianceResponse, ReviewQueueResponse } from '../types/api'
import type { Product } from '../types/product'
import { complianceService } from '../services/complianceService'
import { auditService } from '../services/auditService'
import { productService } from '../services/productService'
import { logger } from '../utils/logger'
import { createErrorResponse, createSuccessResponse } from '../middlewares/errorHandler'

export const complianceRoutes = (router: any) => {
  router.post('/compliance/check', async (req: any, res: any) => {
    const startTime = Date.now()
    const clientIp = req.ip || req.connection?.remoteAddress || 'unknown'
    try {
      const { products, scene }: CheckComplianceRequest = req.body

      if (!products || !Array.isArray(products) || products.length === 0) {
        logger.access('合规校验请求 - 产品列表为空', { ip: clientIp, duration: Date.now() - startTime })
        return res.status(400).json(createErrorResponse('INVALID_INPUT', '产品列表不能为空'))
      }

      if (!scene) {
        logger.access('合规校验请求 - 场景为空', { ip: clientIp, duration: Date.now() - startTime })
        return res.status(400).json(createErrorResponse('INVALID_INPUT', '应用场景不能为空'))
      }

      // 按 id 解析完整 Product 对象（checkProducts 需要完整产品字段）
      const fullProducts = (products as Array<{ id: string }>)
        .map((p) => productService.getById(p.id))
        .filter((p): p is Product => p !== null)

      if (fullProducts.length === 0) {
        logger.access('合规校验请求 - 无可解析的产品', { ip: clientIp, requested: products.length, duration: Date.now() - startTime })
        return res.status(400).json(createErrorResponse('INVALID_INPUT', '未找到任何有效产品（请检查产品 id）'))
      }

      const results = await complianceService.checkProducts(fullProducts, scene)

      const duration = Date.now() - startTime
      logger.access('合规校验完成', {
        ip: clientIp,
        scene,
        productCount: fullProducts.length,
        resultsSummary: results.map(r => ({ id: r.productId, status: r.status, checksCount: r.checks.length })),
        duration
      })

      res.json(createSuccessResponse<CheckComplianceResponse>({ results }))
    } catch (error: any) {
      const duration = Date.now() - startTime
      logger.error('合规校验失败', { error: error.message, stack: error.stack, ip: clientIp, duration })
      res.status(500).json(createErrorResponse('INTERNAL_ERROR', error.message || '合规校验失败'))
    }
  })

  // ============================================
  // 方向3：审核队列（suspended 且未复核的待办）
  // ============================================
  router.get('/compliance/review-queue', async (req: any, res: any) => {
    const startTime = Date.now()
    try {
      const items = auditService.getReviewQueue()
      logger.access('获取审核队列', { count: items.length, duration: Date.now() - startTime })
      res.json(createSuccessResponse<ReviewQueueResponse>({ items }))
    } catch (error: any) {
      logger.error('获取审核队列失败', { error: error.message, stack: error.stack })
      res.status(500).json(createErrorResponse('INTERNAL_ERROR', error.message || '获取审核队列失败'))
    }
  })

  // ============================================
  // 方向3：人工复核一条挂起日志
  // ============================================
  router.post('/compliance/resolve', async (req: any, res: any) => {
    const startTime = Date.now()
    try {
      const { checkLogId, decision, note, reviewer }: ResolveComplianceRequest = req.body

      if (!checkLogId || !decision || !reviewer) {
        return res.status(400).json(createErrorResponse('INVALID_INPUT', 'checkLogId / decision / reviewer 均为必填'))
      }

      if (decision !== 'approve' && decision !== 'reject') {
        return res.status(400).json(createErrorResponse('INVALID_INPUT', "decision 必须为 'approve' 或 'reject'"))
      }

      const result = auditService.resolveComplianceCheck(checkLogId, decision, note || '', reviewer)
      if (!result) {
        return res.status(404).json(createErrorResponse('NOT_FOUND', `合规审计日志不存在或复核失败: ${checkLogId}`))
      }

      logger.access('复核合规日志', { checkLogId, decision, reviewer, newStatus: result.status, duration: Date.now() - startTime })
      res.json(createSuccessResponse<ResolveComplianceResponse>({ checkLogId, status: result.status }))
    } catch (error: any) {
      logger.error('复核合规日志失败', { error: error.message, stack: error.stack })
      res.status(500).json(createErrorResponse('INTERNAL_ERROR', error.message || '复核合规日志失败'))
    }
  })

  return router
}

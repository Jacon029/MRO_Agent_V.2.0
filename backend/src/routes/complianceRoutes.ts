import type { ApiResponse, CheckComplianceRequest, CheckComplianceResponse, ResolveComplianceRequest, ResolveComplianceResponse, ReviewQueueResponse } from '../types/api'
import type { Product } from '../types/product'
import { complianceService } from '../services/complianceService'
import { auditService } from '../services/auditService'
import { getProductById } from '../db/database'
import { logger } from '../utils/logger'

export const complianceRoutes = (router: any) => {
  router.post('/compliance/check', async (req: any, res: any) => {
    const startTime = Date.now()
    const clientIp = req.ip || req.connection?.remoteAddress || 'unknown'
    try {
      const { products, scene }: CheckComplianceRequest = req.body

      if (!products || !Array.isArray(products) || products.length === 0) {
        logger.access('合规校验请求 - 产品列表为空', { ip: clientIp, duration: Date.now() - startTime })
        const response: ApiResponse<null> = {
          success: false,
          error: {
            code: 'INVALID_INPUT',
            message: '产品列表不能为空'
          },
          timestamp: new Date().toISOString()
        }
        return res.status(400).json(response)
      }

      if (!scene) {
        logger.access('合规校验请求 - 场景为空', { ip: clientIp, duration: Date.now() - startTime })
        const response: ApiResponse<null> = {
          success: false,
          error: {
            code: 'INVALID_INPUT',
            message: '应用场景不能为空'
          },
          timestamp: new Date().toISOString()
        }
        return res.status(400).json(response)
      }

      // 按 id 解析完整 Product 对象（checkProducts 需要完整产品字段）
      const fullProducts = (products as Array<{ id: string }>)
        .map((p) => getProductById(p.id))
        .filter((p): p is Product => p !== null)

      if (fullProducts.length === 0) {
        logger.access('合规校验请求 - 无可解析的产品', { ip: clientIp, requested: products.length, duration: Date.now() - startTime })
        const response: ApiResponse<null> = {
          success: false,
          error: {
            code: 'INVALID_INPUT',
            message: '未找到任何有效产品（请检查产品 id）'
          },
          timestamp: new Date().toISOString()
        }
        return res.status(400).json(response)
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

      const response: ApiResponse<CheckComplianceResponse> = {
        success: true,
        data: { results },
        timestamp: new Date().toISOString()
      }

      res.json(response)
    } catch (error: any) {
      const duration = Date.now() - startTime
      logger.error('合规校验失败', { error: error.message, stack: error.stack, ip: clientIp, duration })
      const response: ApiResponse<null> = {
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: error.message || '合规校验失败'
        },
        timestamp: new Date().toISOString()
      }
      res.status(500).json(response)
    }
  })

  // ============================================
  // 方向3：审核队列（suspended 且未复核的待办）
  // ============================================
  router.get('/compliance/review-queue', async (req: any, res: any) => {
    const startTime = Date.now()
    try {
      const items = auditService.getReviewQueue()
      const response: ApiResponse<ReviewQueueResponse> = {
        success: true,
        data: { items },
        timestamp: new Date().toISOString()
      }
      logger.access('获取审核队列', { count: items.length, duration: Date.now() - startTime })
      res.json(response)
    } catch (error: any) {
      logger.error('获取审核队列失败', { error: error.message, stack: error.stack })
      const response: ApiResponse<null> = {
        success: false,
        error: { code: 'INTERNAL_ERROR', message: error.message || '获取审核队列失败' },
        timestamp: new Date().toISOString()
      }
      res.status(500).json(response)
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
        const response: ApiResponse<null> = {
          success: false,
          error: { code: 'INVALID_INPUT', message: 'checkLogId / decision / reviewer 均为必填' },
          timestamp: new Date().toISOString()
        }
        return res.status(400).json(response)
      }

      if (decision !== 'approve' && decision !== 'reject') {
        const response: ApiResponse<null> = {
          success: false,
          error: { code: 'INVALID_INPUT', message: "decision 必须为 'approve' 或 'reject'" },
          timestamp: new Date().toISOString()
        }
        return res.status(400).json(response)
      }

      const result = auditService.resolveComplianceCheck(checkLogId, decision, note || '', reviewer)
      if (!result) {
        const response: ApiResponse<null> = {
          success: false,
          error: { code: 'NOT_FOUND', message: `合规审计日志不存在或复核失败: ${checkLogId}` },
          timestamp: new Date().toISOString()
        }
        return res.status(404).json(response)
      }

      const response: ApiResponse<ResolveComplianceResponse> = {
        success: true,
        data: { checkLogId, status: result.status },
        timestamp: new Date().toISOString()
      }
      logger.access('复核合规日志', { checkLogId, decision, reviewer, newStatus: result.status, duration: Date.now() - startTime })
      res.json(response)
    } catch (error: any) {
      logger.error('复核合规日志失败', { error: error.message, stack: error.stack })
      const response: ApiResponse<null> = {
        success: false,
        error: { code: 'INTERNAL_ERROR', message: error.message || '复核合规日志失败' },
        timestamp: new Date().toISOString()
      }
      res.status(500).json(response)
    }
  })

  return router
}

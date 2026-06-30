import type { ApiResponse, CheckComplianceRequest, CheckComplianceResponse } from '../types/api'
import type { ProductCategory } from '../types/requirement'
import { complianceService } from '../services/complianceService'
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

      const results = await complianceService.checkProducts(products, scene)

      const duration = Date.now() - startTime
      logger.access('合规校验完成', {
        ip: clientIp,
        scene,
        productCount: products.length,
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

  return router
}

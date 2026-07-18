import { Router } from 'express'
import { priceComparisonService } from '../services/priceComparisonService'
import type { ProductCategory, SceneType } from '../types/requirement'
import { logger } from '../utils/logger'
import { createErrorResponse, createSuccessResponse } from '../middlewares/errorHandler'

export const priceComparisonRoutes = (router: Router) => {
  const priceRouter = Router()

  /**
   * POST /api/price-comparison/compare
   *
   * 给定产品名+品类，返回内部库 + 联网电商的价格对比
   */
  priceRouter.post('/compare', async (req, res) => {
    try {
      const { productName, category, scene } = req.body

      if (!productName || !productName.trim()) {
        return res.status(400).json(createErrorResponse('INVALID_INPUT', '产品名称不能为空'))
      }

      if (!category) {
        return res.status(400).json(createErrorResponse('INVALID_INPUT', '产品品类不能为空'))
      }

      const result = await priceComparisonService.compare(
        productName.trim(),
        category as ProductCategory,
        (scene as SceneType) || undefined
      )

      res.json(createSuccessResponse(result))
    } catch (error: any) {
      logger.error('比价服务失败', { error: error.message, stack: error.stack })
      res.status(500).json(createErrorResponse('INTERNAL_ERROR', error.message || '比价服务异常'))
    }
  })

  router.use('/price-comparison', priceRouter)
}

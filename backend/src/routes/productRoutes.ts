import type { ProductRecommendRequest, ProductRecommendResponse } from '../types/api'
import type { ProductCategory, SceneType } from '../types/requirement'
import { productService } from '../services/serviceFactory'
import { logger } from '../utils/logger'
import { createErrorResponse, createSuccessResponse } from '../middlewares/errorHandler'

export const productRoutes = (router: any) => {
  router.post('/products/recommend', async (req: any, res: any) => {
    try {
      const { categories, scene }: ProductRecommendRequest = req.body

      if (!categories || !Array.isArray(categories) || categories.length === 0) {
        return res.status(400).json(createErrorResponse('INVALID_INPUT', '品类列表不能为空'))
      }

      if (!scene) {
        return res.status(400).json(createErrorResponse('INVALID_INPUT', '应用场景不能为空'))
      }

      const products = await productService.getRecommendedProducts(
        categories as ProductCategory[],
        scene as SceneType
      )

      res.json(createSuccessResponse<ProductRecommendResponse>({ products }))
    } catch (error: any) {
      logger.error('产品推荐失败', { error: error.message, stack: error.stack })
      res.status(500).json(createErrorResponse('INTERNAL_ERROR', error.message || '获取产品推荐失败'))
    }
  })

  router.get('/products/category/:category', async (req: any, res: any) => {
    try {
      const { category } = req.params
      const { scene } = req.query

      if (!category) {
        return res.status(400).json(createErrorResponse('INVALID_INPUT', '品类不能为空'))
      }

      const products = productService.getProductsByCategory(
        category as ProductCategory,
        (scene as SceneType) || 'construction'
      )

      res.json(createSuccessResponse<{ products: typeof products }>({ products }))
    } catch (error: any) {
      logger.error('按品类获取产品失败', { error: error.message, stack: error.stack })
      res.status(500).json(createErrorResponse('INTERNAL_ERROR', error.message || '获取产品列表失败'))
    }
  })

  return router
}

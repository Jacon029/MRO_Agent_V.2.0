import type { ApiResponse, ProductRecommendRequest, ProductRecommendResponse } from '../types/api'
import type { ProductCategory, SceneType } from '../types/requirement'
import { productService } from '../services/productService'

export const productRoutes = (router: any) => {
  router.post('/products/recommend', async (req: any, res: any) => {
    try {
      const { categories, scene }: ProductRecommendRequest = req.body

      if (!categories || !Array.isArray(categories) || categories.length === 0) {
        const response: ApiResponse<null> = {
          success: false,
          error: {
            code: 'INVALID_INPUT',
            message: '品类列表不能为空'
          },
          timestamp: new Date().toISOString()
        }
        return res.status(400).json(response)
      }

      if (!scene) {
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

      const products = await productService.getRecommendedProducts(
        categories as ProductCategory[],
        scene as SceneType
      )

      const response: ApiResponse<ProductRecommendResponse> = {
        success: true,
        data: { products },
        timestamp: new Date().toISOString()
      }

      res.json(response)
    } catch (error: any) {
      console.error('Product recommend error:', error)
      const response: ApiResponse<null> = {
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: error.message || '获取产品推荐失败'
        },
        timestamp: new Date().toISOString()
      }
      res.status(500).json(response)
    }
  })

  router.get('/products/category/:category', async (req: any, res: any) => {
    try {
      const { category } = req.params
      const { scene } = req.query

      if (!category) {
        const response: ApiResponse<null> = {
          success: false,
          error: {
            code: 'INVALID_INPUT',
            message: '品类不能为空'
          },
          timestamp: new Date().toISOString()
        }
        return res.status(400).json(response)
      }

      const products = productService.getProductsByCategory(
        category as ProductCategory,
        (scene as SceneType) || 'construction'
      )

      const response: ApiResponse<{ products: typeof products }> = {
        success: true,
        data: { products },
        timestamp: new Date().toISOString()
      }

      res.json(response)
    } catch (error: any) {
      console.error('Get products by category error:', error)
      const response: ApiResponse<null> = {
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: error.message || '获取产品列表失败'
        },
        timestamp: new Date().toISOString()
      }
      res.status(500).json(response)
    }
  })

  return router
}

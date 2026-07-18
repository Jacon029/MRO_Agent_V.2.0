import type { Supplier } from '../types/supplier'
import type { ProductCategory } from '../types/requirement'
import { suppliers } from '../data/suppliers'
import { logger } from '../utils/logger'
import { createErrorResponse, createSuccessResponse } from '../middlewares/errorHandler'

export const supplierRoutes = (router: any) => {
  router.get('/suppliers', async (req: any, res: any) => {
    try {
      const { category } = req.query

      let filteredSuppliers = suppliers

      if (category) {
        filteredSuppliers = suppliers.filter(s =>
          s.mainCategories.includes(category as ProductCategory)
        )
      }

      res.json(createSuccessResponse<{ suppliers: Supplier[] }>({ suppliers: filteredSuppliers }))
    } catch (error: any) {
      logger.error('获取供应商列表失败', { error: error.message, stack: error.stack })
      res.status(500).json(createErrorResponse('INTERNAL_ERROR', error.message || '获取供应商列表失败'))
    }
  })

  router.get('/suppliers/:id', async (req: any, res: any) => {
    try {
      const { id } = req.params

      const supplier = suppliers.find(s => s.id === id)

      if (!supplier) {
        return res.status(404).json(createErrorResponse('NOT_FOUND', '供应商不存在'))
      }

      res.json(createSuccessResponse<{ supplier: Supplier }>({ supplier }))
    } catch (error: any) {
      logger.error('获取供应商详情失败', { error: error.message, stack: error.stack })
      res.status(500).json(createErrorResponse('INTERNAL_ERROR', error.message || '获取供应商详情失败'))
    }
  })

  return router
}

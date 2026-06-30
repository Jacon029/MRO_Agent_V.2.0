import type { ApiResponse } from '../types/api'
import type { Supplier } from '../types/supplier'
import type { ProductCategory } from '../types/requirement'
import { suppliers } from '../data/suppliers'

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

      const response: ApiResponse<{ suppliers: Supplier[] }> = {
        success: true,
        data: { suppliers: filteredSuppliers },
        timestamp: new Date().toISOString()
      }

      res.json(response)
    } catch (error: any) {
      console.error('Get suppliers error:', error)
      const response: ApiResponse<null> = {
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: error.message || '获取供应商列表失败'
        },
        timestamp: new Date().toISOString()
      }
      res.status(500).json(response)
    }
  })

  router.get('/suppliers/:id', async (req: any, res: any) => {
    try {
      const { id } = req.params

      const supplier = suppliers.find(s => s.id === id)

      if (!supplier) {
        const response: ApiResponse<null> = {
          success: false,
          error: {
            code: 'NOT_FOUND',
            message: '供应商不存在'
          },
          timestamp: new Date().toISOString()
        }
        return res.status(404).json(response)
      }

      const response: ApiResponse<{ supplier: Supplier }> = {
        success: true,
        data: { supplier },
        timestamp: new Date().toISOString()
      }

      res.json(response)
    } catch (error: any) {
      console.error('Get supplier error:', error)
      const response: ApiResponse<null> = {
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: error.message || '获取供应商详情失败'
        },
        timestamp: new Date().toISOString()
      }
      res.status(500).json(response)
    }
  })

  return router
}
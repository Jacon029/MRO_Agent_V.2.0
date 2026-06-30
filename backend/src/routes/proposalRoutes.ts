import type { ApiResponse, GenerateProposalRequest, GenerateProposalResponse } from '../types/api'
import type { SceneType } from '../types/requirement'
import { proposalService } from '../services/proposalService'
import { logger } from '../utils/logger'
import { pdfService } from '../services/pdfService'

export const proposalRoutes = (router: any) => {
  router.post('/proposal/generate', async (req: any, res: any) => {
    const startTime = Date.now()
    const clientIp = req.ip || req.connection?.remoteAddress || 'unknown'
    try {
      const { products, scene, requirementId }: GenerateProposalRequest = req.body

      if (!products || !Array.isArray(products) || products.length === 0) {
        logger.access('方案生成请求 - 产品列表为空', { ip: clientIp, duration: Date.now() - startTime })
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
        logger.access('方案生成请求 - 场景为空', { ip: clientIp, duration: Date.now() - startTime })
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

      const proposal = proposalService.generate({
        products: products.map(p => ({ id: p.id, quantity: p.quantity })),
        scene: scene as SceneType,
        requirementId
      })

      const duration = Date.now() - startTime
      logger.access('方案生成完成', {
        ip: clientIp,
        scene,
        productCount: products.length,
        totalAmount: proposal.totalAmount,
        complianceRate: proposal.complianceRate,
        requirementId,
        duration
      })

      const response: ApiResponse<GenerateProposalResponse> = {
        success: true,
        data: { proposal },
        timestamp: new Date().toISOString()
      }

      res.json(response)
    } catch (error: any) {
      const duration = Date.now() - startTime
      logger.error('方案生成失败', { error: error.message, stack: error.stack, ip: clientIp, duration })
      const response: ApiResponse<null> = {
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: error.message || '生成方案失败'
        },
        timestamp: new Date().toISOString()
      }
      res.status(500).json(response)
    }
  })

  /**
   * POST /proposal/export-pdf
   * PDF 方案导出（三级降级：PDF → HTML → JSON）
   */
  router.post('/proposal/export-pdf', async (req: any, res: any) => {
    const startTime = Date.now()
    const clientIp = req.ip || req.connection?.remoteAddress || 'unknown'
    try {
      const { proposal, format } = req.body

      if (!proposal) {
        const response: ApiResponse<null> = {
          success: false,
          error: { code: 'INVALID_INPUT', message: '采购方案数据不能为空' },
          timestamp: new Date().toISOString()
        }
        return res.status(400).json(response)
      }

      const result = await pdfService.generate(proposal, format || 'pdf')

      const duration = Date.now() - startTime
      logger.access('PDF 方案导出', {
        ip: clientIp,
        format: result.format,
        filename: result.filename,
        proposalId: proposal.id,
        duration
      })

      // 设置响应头
      res.setHeader('Content-Type', result.mimeType)
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(result.filename)}"`)

      if (result.format === 'pdf') {
        res.send(result.content)
      } else {
        res.send(result.content)
      }
    } catch (error: any) {
      const duration = Date.now() - startTime
      logger.error('PDF 导出失败', { error: error.message, stack: error.stack, ip: clientIp, duration })
      const response: ApiResponse<null> = {
        success: false,
        error: { code: 'EXPORT_ERROR', message: error.message || 'PDF 导出失败' },
        timestamp: new Date().toISOString()
      }
      res.status(500).json(response)
    }
  })

  return router
}
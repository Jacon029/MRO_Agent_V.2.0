import type { ApiResponse, AnalyzeRequirementRequest, AnalyzeRequirementResponse } from '../types/api'
import type { ParsedRequirement } from '../types/requirement'
import { requirementService, NonMROError } from '../services/requirementService'
import { logger } from '../utils/logger'
import { classifyInput, getRejectionResponse } from '../utils/validators'

export const requirementRoutes = (router: any) => {
  router.post('/requirement/analyze', async (req: any, res: any) => {
    const startTime = Date.now()
    const clientIp = req.ip || req.connection?.remoteAddress || 'unknown'
    try {
      const { rawInput }: AnalyzeRequirementRequest = req.body

      if (!rawInput || !rawInput.trim()) {
        logger.access('需求分析请求 - 输入为空', { ip: clientIp, duration: Date.now() - startTime })
        const response: ApiResponse<null> = {
          success: false,
          error: {
            code: 'INVALID_INPUT',
            message: '需求描述不能为空'
          },
          timestamp: new Date().toISOString()
        }
        return res.status(400).json(response)
      }

      // 输入风控 — 分类 + 黑名单
      const validation = classifyInput(rawInput)
      if (!validation.allowed) {
        logger.access('需求分析请求 - 输入被拦截', {
          ip: clientIp,
          category: validation.category,
          reason: validation.reason,
          input: rawInput.substring(0, 100),
          duration: Date.now() - startTime
        })
        const response: ApiResponse<null> = {
          success: false,
          error: {
            code: validation.category === 'classified' ? 'CLASSIFIED' : 'INVALID_INPUT',
            message: getRejectionResponse(validation)
          },
          timestamp: new Date().toISOString()
        }
        return res.status(400).json(response)
      }

      const requirement: ParsedRequirement = await requirementService.analyze(rawInput)

      const duration = Date.now() - startTime
      logger.access('需求分析完成', {
        ip: clientIp,
        input: rawInput.substring(0, 200),
        scene: requirement.scene,
        productCount: requirement.products.length,
        duration
      })

      const response: ApiResponse<AnalyzeRequirementResponse> = {
        success: true,
        data: { requirement },
        timestamp: new Date().toISOString()
      }

      res.json(response)
    } catch (error: any) {
      // 非 MRO 输入 — 返回特定错误码供前端展示
      if (error instanceof NonMROError) {
        const duration = Date.now() - startTime
        logger.access('需求分析请求 - 非MRO输入', {
          ip: clientIp,
          input: req.body?.rawInput?.substring(0, 200),
          duration
        })
        const response: ApiResponse<null> = {
          success: false,
          error: {
            code: 'NON_MRO',
            message: error.message
          },
          timestamp: new Date().toISOString()
        }
        return res.status(400).json(response)
      }

      const duration = Date.now() - startTime
      logger.error('需求分析失败', {
        error: error.message,
        stack: error.stack,
        input: req.body?.rawInput?.substring(0, 200),
        ip: clientIp,
        duration
      })
      const response: ApiResponse<null> = {
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: error.message || '分析失败'
        },
        timestamp: new Date().toISOString()
      }
      res.status(500).json(response)
    }
  })

  return router
}

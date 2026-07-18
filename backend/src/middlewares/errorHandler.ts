import type { ApiResponse } from '../types/api'
import { logger } from '../utils/logger'

/**
 * 构造错误响应对象（P1 修复，mvp-assessment.md 3.1 节）
 *
 * 统一错误响应构造入口，避免 routes 中重复手写 {success, error, timestamp} 结构。
 * 旧实现：每个 route 手写 6-8 行 ApiResponse<null> 对象，timestamp 格式可能不一致。
 *
 * @example
 *   return res.status(400).json(createErrorResponse('INVALID_INPUT', '需求描述不能为空'))
 */
export function createErrorResponse(code: string, message: string): ApiResponse<null> {
  return {
    success: false,
    error: { code, message },
    timestamp: new Date().toISOString()
  }
}

/**
 * 构造成功响应对象
 *
 * @example
 *   res.json(createSuccessResponse({ requirement }))
 */
export function createSuccessResponse<T>(data: T): ApiResponse<T> {
  return {
    success: true,
    data,
    timestamp: new Date().toISOString()
  }
}

export const errorHandler = (error: any, req: any, res: any, next: any) => {
  logger.error('未捕获异常', {
    error: error.message,
    stack: error.stack,
    code: error.code || 'INTERNAL_ERROR',
    url: req.originalUrl || req.url,
    method: req.method,
    ip: req.ip || req.connection?.remoteAddress,
    body: req.body ? JSON.stringify(req.body).substring(0, 500) : undefined
  })

  const response: ApiResponse<null> = {
    success: false,
    error: {
      code: error.code || 'INTERNAL_ERROR',
      message: error.message || '服务器内部错误'
    },
    timestamp: new Date().toISOString()
  }

  const statusCode = error.statusCode || 500
  res.status(statusCode).json(response)
}

export const wrapAsync = (fn: any) => {
  return (req: any, res: any, next: any) => {
    fn(req, res, next).catch(next)
  }
}
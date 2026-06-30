import type { ApiResponse } from '../types/api'
import { logger } from '../utils/logger'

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
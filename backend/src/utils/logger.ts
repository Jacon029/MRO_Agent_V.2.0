/**
 * 操作日志系统 —— Phase 0
 *
 * 四种日志类型，按日期 + 类型分文件存储，JSON 格式，30 天自动清理。
 *
 * 使用方式：
 *   import { logger } from '../utils/logger'
 *   logger.access('用户提交需求分析', { ip, sessionId, input })
 *   logger.ai('DeepSeek API 调用', { model, prompt, response, tokens, duration })
 *   logger.tool('search_products 执行', { params, result, success, duration })
 *   logger.error('AI 调用失败', { error, stack })
 */

import path from 'path'
import winston from 'winston'
import DailyRotateFile from 'winston-daily-rotate-file'

// ============================================================
// 日志根目录
// ============================================================
const LOG_ROOT = path.resolve(__dirname, '../../logs')

// ============================================================
// 通用 JSON 格式化
// ============================================================
const jsonFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
  winston.format.errors({ stack: true }),
  winston.format.json()
)

// ============================================================
// DailyRotateFile 工厂
// ============================================================
function createDailyTransport(category: string): DailyRotateFile {
  return new DailyRotateFile({
    dirname: path.join(LOG_ROOT, category),
    filename: '%DATE%.log',
    datePattern: 'YYYY-MM-DD',
    format: jsonFormat,
    maxFiles: '30d',         // 30 天自动清理
    maxSize: '20m',          // 单文件不超过 20MB
    zippedArchive: false,    // 不压缩，方便直接 grep
    utc: false,              // 使用本地时间
  })
}

// ============================================================
// 四类独立 Logger
// ============================================================

/** 用户操作日志 —— 谁在什么时候做了什么 */
const accessLogger = winston.createLogger({
  transports: [createDailyTransport('access')],
})

/** AI 调用日志 —— prompt / response / token / 耗时 */
const aiLogger = winston.createLogger({
  transports: [createDailyTransport('ai')],
})

/** 工具调用日志 —— 工具名 / 参数 / 结果 / 成功与否 */
const toolLogger = winston.createLogger({
  transports: [createDailyTransport('tool')],
})

/** 错误日志 —— 所有未捕获异常 + 降级事件 */
const errorLogger = winston.createLogger({
  transports: [
    createDailyTransport('error'),
    // 错误日志同时输出到控制台（开发调试用）
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.timestamp({ format: 'HH:mm:ss' }),
        winston.format.colorize(),
        winston.format.printf(({ timestamp, level, message, ...meta }) =>
          `[${timestamp}] ${level}: ${message} ${Object.keys(meta).length ? JSON.stringify(meta) : ''}`
        )
      ),
    }),
  ],
})

// ============================================================
// 对外的统一 Logger 接口
// ============================================================

export const logger = {
  /**
   * 记录用户操作
   *
   * @param action   操作描述，如 "用户提交需求分析"
   * @param meta     附加信息（ip、sessionId、input、duration 等）
   *
   * @example
   *   logger.access('用户提交需求分析', {
   *     ip: '192.168.1.100',
   *     sessionId: 'abc123',
   *     input: '工地50人需要安全帽和手套',
   *     duration: 1200
   *   })
   */
  access(action: string, meta: Record<string, any> = {}) {
    accessLogger.info(action, { type: 'access', action, ...meta })
  },

  /**
   * 记录 AI 调用详情
   *
   * @param action   调用描述，如 "DeepSeek API 调用"
   * @param meta     model / provider / prompt / response / toolCalls / tokens / duration / fallbackUsed
   *
   * @example
   *   logger.ai('requirement-analysis 调用', {
   *     model: 'deepseek-chat',
   *     provider: 'deepseek',
   *     prompt: '...',
   *     response: '...',
   *     toolCalls: [...],
   *     tokens: { prompt: 320, completion: 180, total: 500 },
   *     duration: 2340,
   *     fallbackUsed: false
   *   })
   */
  ai(action: string, meta: Record<string, any> = {}) {
    aiLogger.info(action, { type: 'ai', action, ...meta })
  },

  /**
   * 记录工具调用
   *
   * @param action   工具调用描述，如 "search_products 执行"
   * @param meta     toolName / params / result / success / duration / error
   *
   * @example
   *   logger.tool('search_products 执行', {
   *     toolName: 'search_products',
   *     params: { category: 'gloves', keyword: '焊接' },
   *     result: { total: 5, returned: 5 },
   *     success: true,
   *     duration: 45
   *   })
   */
  tool(action: string, meta: Record<string, any> = {}) {
    toolLogger.info(action, { type: 'tool', action, ...meta })
  },

  /**
   * 记录错误
   *
   * @param action   错误描述，如 "AI 调用失败"
   * @param meta     error (message+stack) / context / severity
   *
   * @example
   *   logger.error('AI API 超时', {
   *     error: err.message,
   *     stack: err.stack,
   *     context: { model: 'deepseek-chat', attempt: 3 },
   *     severity: 'high'
   *   })
   */
  error(action: string, meta: Record<string, any> = {}) {
    errorLogger.error(action, { type: 'error', action, ...meta })
  },

  /**
   * 记录警告（写入 error 日志，level=warn）
   *
   * @example
   *   logger.warn('降级使用本地规则引擎', { reason: 'AI 不可用' })
   */
  warn(action: string, meta: Record<string, any> = {}) {
    errorLogger.warn(action, { type: 'warning', action, ...meta })
  },
}

export default logger

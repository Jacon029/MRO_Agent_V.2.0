/**
 * 集中配置管理 — 所有配置从环境变量读取
 * 启动时调用 validateConfig() 校验必需配置，缺失即报错退出
 */

import path from 'path'

// ============================================
// 从 process.env 读取所有配置
// ============================================

export const PORT = parseInt(process.env.PORT || '3001', 10)

export const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY || ''
export const DEEPSEEK_API_URL = process.env.DEEPSEEK_API_URL || 'https://api.deepseek.com/v1/chat/completions'

export const LOG_LEVEL = process.env.LOG_LEVEL || 'info'

export const DB_PATH = process.env.DB_PATH || path.resolve(__dirname, '../data/mro.db')

// ============================================
// 启动时校验
// ============================================

export function validateConfig(): void {
  const missing: string[] = []

  if (!DEEPSEEK_API_KEY || DEEPSEEK_API_KEY.startsWith('sk-your-')) {
    missing.push('DEEPSEEK_API_KEY — 请在 .env 文件中设置你的 DeepSeek API Key')
  }

  if (missing.length > 0) {
    console.error('[Config] 配置校验失败，缺失以下必需配置：')
    for (const m of missing) {
      console.error(`  - ${m}`)
    }
    console.error('[Config] 提示：复制 .env.example 为 .env 并填入真实值')
    process.exit(1)
  }

  console.log('[Config] 配置校验通过')
  console.log(`[Config] PORT=${PORT}, DEEPSEEK_API_URL=${DEEPSEEK_API_URL}, DB_PATH=${DB_PATH}, LOG_LEVEL=${LOG_LEVEL}`)
}

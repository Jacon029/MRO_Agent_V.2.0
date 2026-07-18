/**
 * 服务入口 — 启动 Express 服务器
 * 在加载任何业务模块前先加载 .env 并校验配置
 */

// ⚠️ 必须在所有 import 之前加载 .env
import dotenv from 'dotenv'
import path from 'path'
dotenv.config({ path: path.resolve(__dirname, '../.env') })

import { validateConfig, PORT } from './config'
import { logger } from './utils/logger'
import app from './app'

// 启动时校验必需配置
validateConfig()

app.listen(PORT, () => {
  logger.access('服务启动', { url: `http://localhost:${PORT}`, healthCheck: `http://localhost:${PORT}/health` })
})

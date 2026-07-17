/**
 * 测试数据库隔离 helper
 *
 * 策略（Q3=A 推荐）：
 * - 在临时目录创建 SQLite 文件，避免污染开发数据库 backend/data/mro.db
 * - 通过 process.env.DB_PATH 在 database.ts 加载前注入路径
 * - 每个测试文件独立临时目录（vitest 默认每个文件独立 worker，模块状态不共享）
 * - afterAll 清理临时目录
 *
 * 注意：
 * - 必须在导入任何会触发 getDb() 的模块之前调用 setupTestDb()
 * - database.ts 的 db 是模块级单例，依赖 vitest worker 隔离实现测试间互不干扰
 */

import fs from 'fs'
import path from 'path'
import os from 'os'

let tempDir: string | null = null

/**
 * 创建临时数据库目录并设置 DB_PATH 环境变量。
 * 返回临时目录路径，供 teardownTestDb 使用。
 *
 * 必须在导入 database 模块之前调用，否则 DB_PATH 不会生效。
 */
export function setupTestDbPath(): string {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mro-test-'))
  process.env.DB_PATH = path.join(tempDir, 'test.db')
  return tempDir
}

/**
 * 清理临时数据库目录。
 * 在 afterAll 中调用。
 */
export function teardownTestDb(): void {
  if (tempDir && fs.existsSync(tempDir)) {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true })
    } catch {
      // Windows 下文件可能被 better-sqlite3 占用，忽略清理失败
      // 临时目录会在系统重启时由 OS 清理
    }
  }
  tempDir = null
}

/**
 * 获取当前测试数据库路径（用于断言/调试）。
 */
export function getTestDbPath(): string {
  if (!tempDir) {
    throw new Error('setupTestDbPath() 必须先调用')
  }
  return path.join(tempDir, 'test.db')
}

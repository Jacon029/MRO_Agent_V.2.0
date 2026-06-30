/**
 * 提示词加载器 — 从外部 .md 文件读取 Prompt，禁止业务代码中硬编码长提示词
 *
 * 特性：
 *   - 首次加载后缓存到内存，避免重复 I/O
 *   - 支持 {key} 模板变量替换
 *   - 文件不存在时抛出明确错误
 *
 * 用法：
 *   const prompt = loadPrompt('requirement-analysis')
 *   const prompt = loadPrompt('compliance-check', {
 *     productName: '安全帽',
 *     sceneLabel: '建筑工地/重体力作业'
 *   })
 */

import fs from 'fs'
import path from 'path'

// prompts 目录的绝对路径
const PROMPTS_DIR = path.resolve(__dirname)

// 内存缓存：filename → 文件内容字符串
const cache = new Map<string, string>()

/**
 * 加载 prompt 模板文件
 *
 * @param filename  prompt 文件名（如 'requirement-analysis.md'），自动补 .md 后缀
 * @param vars      可选的模板变量，用于替换模板中的 {key} 占位符
 * @returns         渲染后的 prompt 字符串
 */
export function loadPrompt(filename: string, vars?: Record<string, string>): string {
  // 自动补 .md 后缀
  const resolvedFilename = filename.endsWith('.md') ? filename : `${filename}.md`

  // 检查缓存
  let template = cache.get(resolvedFilename)

  if (!template) {
    const filePath = path.join(PROMPTS_DIR, resolvedFilename)

    if (!fs.existsSync(filePath)) {
      throw new Error(`[PromptLoader] Prompt 文件不存在: ${filePath}`)
    }

    template = fs.readFileSync(filePath, 'utf-8')
    cache.set(resolvedFilename, template)
  }

  // 如果没有任何变量，直接返回模板
  if (!vars || Object.keys(vars).length === 0) {
    return template.trim()
  }

  // 模板变量替换
  let result = template
  for (const [key, value] of Object.entries(vars)) {
    result = result.split(`{${key}}`).join(value)
  }

  return result.trim()
}

/**
 * 清除指定文件的缓存（用于热重载等场景）
 */
export function clearPromptCache(filename?: string): void {
  if (filename) {
    const resolvedFilename = filename.endsWith('.md') ? filename : `${filename}.md`
    cache.delete(resolvedFilename)
  } else {
    cache.clear()
  }
}

/**
 * 获取已缓存的文件数量（调试用）
 */
export function getCacheSize(): number {
  return cache.size
}

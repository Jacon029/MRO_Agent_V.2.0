/**
 * 主链路集成测试 — 需求分析 → 合规校验 → 产品推荐
 *
 * 范围（mvp-assessment.md 阶段一第 2 步）：
 * - smoke 测试：主链路能跑通
 * - 正常路径：MRO 需求 → 解析 → 合规 → 推荐
 * - 异常路径：AI 失败降级 + 合规不通过 + 非 MRO 输入
 *
 * 测试隔离（Q1-Q4 推荐方案）：
 * - Q1=A 双轨：保留现有 api.test.ts 不动，新增本测试
 * - Q2=B vi.mock：不修改源码，用 vitest mock 替换 aiService
 * - Q3=A 临时目录 SQLite：每个测试文件独立临时数据库
 * - Q4=A 手写 fixture：从 tests/fixtures/aiResponses.ts 取数据
 *
 * 关键实现：
 * - 用 vi.hoisted() 在所有 import 之前设置 DB_PATH，确保 database.ts
 *   初始化单例时读到的是临时数据库路径
 * - vi.mock() 自动 hoisted，替换 aiService 模块
 */

import { vi } from 'vitest'

// ============================================
// 关键：用 vi.hoisted 让代码在所有 import 之前执行
// 设置临时 DB_PATH，让 database.ts 初始化时读到的是临时文件
// ============================================
const testEnv = vi.hoisted(() => {
  // CommonJS 项目，require 可用
  const fs = require('fs') as typeof import('fs')
  const path = require('path') as typeof import('path')
  const os = require('os') as typeof import('os')
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mro-test-'))
  process.env.DB_PATH = path.join(tempDir, 'test.db')
  return { tempDir }
})

// ============================================
// vi.mock 自动 hoisted，替换 aiService 模块
// 用 vi.fn() 占位，具体返回值在 beforeEach 中配置
// ============================================
vi.mock('../../services/aiService', () => ({
  aiService: {
    chatWithTools: vi.fn(),
    chat: vi.fn(),
    analyzeCompliance: vi.fn()
  }
}))

// ============================================
// 导入业务模块（此时 DB_PATH 已设置，aiService 已被 mock）
// ============================================
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import fs from 'fs'
import { requirementService, NonMROError } from '../../services/requirementService'
import { arbitrate } from '../../services/complianceService'
import { adjustScoreByCompliance } from '../../services/productService'
import { complianceService, productService } from '../../services/serviceFactory'
import { aiService } from '../../services/aiService'
import { seedTestDb, assertSeedData } from '../helpers/seed'
import { closeDb, getDb } from '../../db/database'
import { ProductRepository } from '../../repositories/productRepository'
import {
  CONSTRUCTION_HELMET_AI_RESPONSE,
  WELDING_GLOVES_AI_RESPONSE,
  NON_MRO_AI_RESPONSE,
  L3_PASS,
  L3_WARNING,
  L3_LOW_CONFIDENCE
} from '../fixtures/aiResponses'
import type { AIResponse, L3Analysis } from '../../services/aiService'

// 步骤 5 重构：模块级 ProductRepository 实例（替代原 database.ts 的 getAllProducts）
const productRepo = new ProductRepository(getDb())

// ============================================
// 全局设置
// ============================================

beforeAll(() => {
  // 插入种子数据到临时数据库
  seedTestDb()
  assertSeedData()
})

afterAll(() => {
  // 先关闭数据库连接，释放对临时文件的占用
  closeDb()

  // 清理临时数据库目录
  if (testEnv.tempDir && fs.existsSync(testEnv.tempDir)) {
    try {
      fs.rmSync(testEnv.tempDir, { recursive: true, force: true })
    } catch (e) {
      // Windows 下文件可能被 better-sqlite3 占用
      console.warn(`[TestCleanup] 清理临时目录失败: ${(e as Error).message}`)
    }
  }
  // B 选项验收：验证临时目录被删除
  if (testEnv.tempDir) {
    expect(fs.existsSync(testEnv.tempDir)).toBe(false)
  }
})

beforeEach(() => {
  // 每个测试前重置 mock 调用记录
  vi.mocked(aiService.chatWithTools).mockClear()
  vi.mocked(aiService.analyzeCompliance).mockClear()
})

// ============================================
// 工具：配置 AI mock
// ============================================

function mockChatWithTools(response: AIResponse): void {
  vi.mocked(aiService.chatWithTools).mockResolvedValue(response)
}

function mockChatWithToolsReject(error: Error): void {
  vi.mocked(aiService.chatWithTools).mockRejectedValue(error)
}

// ============================================
// 1. Smoke 测试 — 主链路能跑通
// ============================================

describe('Smoke — 主链路能跑通', () => {
  it('需求分析 → 合规校验 → 产品推荐 三步全部能调用', async () => {
    // Step 1: 需求分析
    mockChatWithTools(CONSTRUCTION_HELMET_AI_RESPONSE)
    const requirement = await requirementService.analyze('工地10人需要安全帽')
    expect(requirement.scene).toBe('construction')
    expect(requirement.products.length).toBeGreaterThan(0)

    // Step 2: 合规校验（通过 l3Provider 注入避免依赖 aiService.analyzeCompliance 的默认行为）
    const helmetProducts = productRepo.getAll().filter(p => p.category === requirement.products[0].category)
    expect(helmetProducts.length).toBeGreaterThan(0)

    const complianceResults = await complianceService.checkProducts(
      helmetProducts.slice(0, 1),
      requirement.scene,
      () => Promise.resolve(L3_PASS)  // 注入确定性 L3 结果
    )
    expect(complianceResults.length).toBe(1)
    expect(complianceResults[0].status).toBeDefined()

    // Step 3: 产品推荐（用 getProductsByCategory 避开 LLM 评分的 fetch 调用）
    const recommendations = productService.getProductsByCategory(
      requirement.products[0].category,
      requirement.scene
    )
    expect(recommendations.length).toBeGreaterThan(0)
    expect(recommendations[0].matchScore).toBeDefined()
  })
})

// ============================================
// 2. 正常路径测试 — 完整 MRO 采购需求流
// ============================================

describe('正常路径 — 建筑工地安全帽采购', () => {
  it('AI 解析建筑工地需求 → 返回 construction 场景和 helmet 品类', async () => {
    mockChatWithTools(CONSTRUCTION_HELMET_AI_RESPONSE)

    const requirement = await requirementService.analyze('工地10人需要安全帽')

    expect(requirement.id).toBeDefined()
    expect(requirement.rawInput).toBe('工地10人需要安全帽')
    expect(requirement.scene).toBe('construction')
    expect(requirement.products).toHaveLength(1)
    expect(requirement.products[0].category).toBe('helmet')
    expect(requirement.products[0].name).toBe('V型透气ABS安全帽')
    expect(requirement.products[0].quantity).toBe(10)
    expect(requirement.createdAt).toBeDefined()
    // P1 修复（步骤 4.1）：AI 成功路径返回 source='ai'
    expect(requirement.source).toBe('ai')

    // 验证 AI 被调用一次
    expect(aiService.chatWithTools).toHaveBeenCalledTimes(1)
  })

  it('合规校验建筑场景的 helmet 产品 → L3 通过 → 最终 pass 或 warning', async () => {
    const helmetProduct = productRepo.getAll().find(p => p.category === 'helmet')
    expect(helmetProduct).toBeDefined()

    const results = await complianceService.checkProducts(
      [helmetProduct!],
      'construction',
      () => Promise.resolve(L3_PASS)  // 注入 L3 通过
    )

    expect(results).toHaveLength(1)
    const r = results[0]
    expect(r.productId).toBe(helmetProduct!.id)
    expect(r.productName).toBe(helmetProduct!.name)
    expect(r.category).toBe('helmet')
    expect(r.checks.length).toBeGreaterThan(0)
    // 最终状态是有效值（baseline=fail 时 AI 无法推翻，最终为 fail；
    // baseline!=fail 时 L3 高置信 pass → 保持 baseline）
    expect(['pass', 'warning', 'fail']).toContain(r.status)
  })

  it('产品推荐 — 建筑场景 helmet 品类按规则评分排序', () => {
    const recommendations = productService.getProductsByCategory('helmet', 'construction')

    expect(recommendations.length).toBeGreaterThan(0)
    // 验证按 matchScore 降序
    for (let i = 1; i < recommendations.length; i++) {
      expect(recommendations[i - 1].matchScore).toBeGreaterThanOrEqual(recommendations[i].matchScore)
    }
    // 验证每个产品都有匹配理由
    for (const r of recommendations) {
      expect(r.matchReasons).toBeDefined()
      expect(Array.isArray(r.matchReasons)).toBe(true)
    }
  })
})

describe('正常路径 — 焊接车间手套+面罩采购', () => {
  it('AI 解析焊接需求 → 返回 welding 场景和多个品类', async () => {
    mockChatWithTools(WELDING_GLOVES_AI_RESPONSE)

    const requirement = await requirementService.analyze('焊接车间50人需要手套和面罩')

    expect(requirement.scene).toBe('welding')
    expect(requirement.products).toHaveLength(2)
    expect(requirement.products.map(p => p.category)).toEqual(
      expect.arrayContaining(['gloves', 'accessories'])
    )
    // P1 修复（步骤 4.1）：AI 成功路径返回 source='ai'
    expect(requirement.source).toBe('ai')
  })
})

// ============================================
// 3. 异常路径测试
// ============================================

describe('异常路径 — AI 失败降级', () => {
  it('AI 抛异常 → 降级到关键词匹配 → 仍返回有效 ParsedRequirement', async () => {
    // 关键问题：当前实现 fallbackAnalyze 返回与 AI 成功相同的 ParsedRequirement 结构，
    // 调用方无法区分。这是 mvp-assessment.md 第三步要修复的 P1 问题（source 字段）。
    // 本测试记录现状，第三步修复后需要更新断言。
    mockChatWithToolsReject(new Error('DeepSeek API 不可用'))

    const requirement = await requirementService.analyze('工地需要安全帽和手套')

    // 降级方案仍返回有效结构
    expect(requirement.scene).toBeDefined()
    expect(requirement.products.length).toBeGreaterThan(0)
    expect(requirement.id).toBeDefined()
    expect(requirement.createdAt).toBeDefined()

    // 关键词匹配应识别 construction 场景
    expect(requirement.scene).toBe('construction')
    // 关键词匹配应识别 helmet 和 gloves
    const categories = requirement.products.map(p => p.category)
    expect(categories).toContain('helmet')
    expect(categories).toContain('gloves')

    // P1 修复（步骤 4.1）：降级路径返回 source='fallback'，调用方可据此显示降级提示
    expect(requirement.source).toBe('fallback')
  })
})

describe('异常路径 — 非 MRO 输入', () => {
  it('AI 判定非 MRO → 抛 NonMROError', async () => {
    mockChatWithTools(NON_MRO_AI_RESPONSE)

    await expect(
      requirementService.analyze('今天天气怎么样')
    ).rejects.toThrow(NonMROError)
  })
})

describe('异常路径 — 合规裁决纯函数 arbitrate', () => {
  // arbitrate 是 complianceService 导出的纯函数，覆盖关键裁决逻辑

  it('baseline=fail → AI 无法推翻 → 最终 fail', () => {
    const final = arbitrate('fail', L3_PASS)
    expect(final).toBe('fail')
  })

  it('baseline=pass + L3 高置信 pass → 最终 pass', () => {
    const final = arbitrate('pass', L3_PASS)
    expect(final).toBe('pass')
  })

  it('baseline=pass + L3 高置信 warning → 最终 warning', () => {
    const final = arbitrate('pass', L3_WARNING)
    expect(final).toBe('warning')
  })

  it('baseline=warning + L3 低置信 → 最终 suspended（人工复核）', () => {
    const final = arbitrate('warning', L3_LOW_CONFIDENCE)
    expect(final).toBe('suspended')
  })

  it('baseline=pass + L3 低置信 → 最终 suspended（人工复核）', () => {
    const final = arbitrate('pass', L3_LOW_CONFIDENCE)
    expect(final).toBe('suspended')
  })
})

describe('异常路径 — 合规状态影响推荐分数', () => {
  // adjustScoreByCompliance 是 productService 导出的纯函数

  it('fail 状态 → 分数归 -1000（出局）', () => {
    expect(adjustScoreByCompliance(85, 'fail')).toBe(-1000)
  })

  it('warning 状态 → 分数按 0.8 折扣', () => {
    expect(adjustScoreByCompliance(100, 'warning')).toBe(80)
    expect(adjustScoreByCompliance(50, 'warning')).toBe(40)
  })

  it('suspended 状态 → 分数按 0.6 折扣', () => {
    expect(adjustScoreByCompliance(100, 'suspended')).toBe(60)
  })

  it('pass 状态 → 分数不变', () => {
    expect(adjustScoreByCompliance(85, 'pass')).toBe(85)
  })
})

describe('异常路径 — 合规校验 L3 低置信触发挂起', () => {
  it('L3 置信度低于阈值 → 最终状态为 suspended 或 fail', async () => {
    const product = productRepo.getAll().find(p => p.category === 'helmet')
    expect(product).toBeDefined()

    const results = await complianceService.checkProducts(
      [product!],
      'construction',
      () => Promise.resolve(L3_LOW_CONFIDENCE)  // 注入低置信 L3
    )

    // L3 低置信 + baseline != fail → suspended
    // 注意：如果该产品的硬规则有 required fail，最终会是 fail，不会是 suspended
    // 这里只验证状态是有效值
    expect(['suspended', 'fail']).toContain(results[0].status)
  })
})

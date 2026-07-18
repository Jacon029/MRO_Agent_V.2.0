/**
 * 数据库测试套件 — CRUD + 数据完整性
 *
 * 步骤 5 重构：原直接调用 database.ts 的 CRUD 函数，现改为通过 Repository 访问。
 * 注意：本套件沿用预先存在的断言（含 8/13 已知失败，详见 integration/README.md），
 * 本轮只改 import 与调用方式，不修复断言（与 mvp-assessment.md 后续步骤对齐）。
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { getDb } from '../db/database'
import { ProductRepository } from '../repositories/productRepository'
import { SupplierRepository } from '../repositories/supplierRepository'
import { ComplianceRuleRepository } from '../repositories/complianceRuleRepository'
import { StatsRepository } from '../repositories/statsRepository'

const productRepo = new ProductRepository(getDb())
const supplierRepo = new SupplierRepository(getDb())
const complianceRuleRepo = new ComplianceRuleRepository(getDb())
const statsRepo = new StatsRepository(getDb())

beforeAll(() => {
  // 触发数据库初始化
  getDb()
})

describe('产品 (Products)', () => {
  it('应有 202 条产品', () => {
    const products = productRepo.getAll()
    expect(products).toHaveLength(202)
  })

  it('每条产品都有必要的字段', () => {
    const products = productRepo.getAll()
    for (const p of products) {
      expect(p.id).toBeTruthy()
      expect(p.name).toBeTruthy()
      expect(p.category).toBeTruthy()
      expect(p.price).toBeGreaterThan(0)
      expect(p.supplier).toBeDefined()
      expect(p.supplier.id).toBeTruthy()
      expect(p.supplier.name).toBeTruthy()
      expect(p.supplier.rating).toBeGreaterThan(0)
      // 缺陷样本（helmet-no-cert-001 / gloves-lowconf-001）故意 certifications=[]，
      // 验证字段为数组即可，不强制非空
      expect(Array.isArray(p.certifications)).toBe(true)
    }
  })

  it('按品类筛选正确', () => {
    const helmets = productRepo.getByCategory('helmet')
    expect(helmets).toHaveLength(41) // 40 批量 + 1 缺陷样本
    for (const h of helmets) {
      expect(h.category).toBe('helmet')
    }

    const gloves = productRepo.getByCategory('gloves')
    expect(gloves).toHaveLength(41) // 40 批量 + 1 缺陷样本
  })

  it('按 ID 查询返回正确产品', () => {
    const product = productRepo.getById('helmet-g001')
    expect(product).not.toBeNull()
    expect(product!.name).toBe('安全帽-卓远-ABS工程塑料款1')
    expect(product!.price).toBe(22)
    expect(product!.brand).toBe('卓远')
    expect(product!.supplier.name).toBe('震坤行')
  })

  it('不存在的 ID 返回 null', () => {
    expect(productRepo.getById('nonexistent')).toBeNull()
  })
})

describe('供应商 (Suppliers)', () => {
  it('应有 8 条供应商', () => {
    const suppliers = supplierRepo.getAll()
    expect(suppliers).toHaveLength(8)
  })

  it('按评分降序排列', () => {
    const suppliers = supplierRepo.getAll()
    for (let i = 1; i < suppliers.length; i++) {
      expect(suppliers[i - 1].rating).toBeGreaterThanOrEqual(suppliers[i].rating)
    }
  })

  it('震坤行评分应为 4.9', () => {
    const s = supplierRepo.getById('s001')
    expect(s).not.toBeNull()
    expect(s!.rating).toBe(4.9)
    expect(s!.name).toBe('震坤行')
    expect(s!.certifications).toContain('ISO 9001')
    expect(s!.certifications).toContain('LA劳安认证')
  })

  it('按品类筛选供应商正确', () => {
    const gloveSuppliers = supplierRepo.getByCategory('gloves')
    expect(gloveSuppliers.length).toBe(8) // 全部 8 个供应商都含 gloves 品类
  })
})

describe('合规规则 (Compliance Rules)', () => {
  it('应有 33 条合规规则', () => {
    const rules = complianceRuleRepo.getAll()
    expect(rules).toHaveLength(33)
  })

  it('所有规则都有有效的品类', () => {
    const validCategories = ['gloves', 'helmet', 'shoes', 'clothing', 'accessories']
    const rules = complianceRuleRepo.getAll()
    for (const r of rules) {
      expect(validCategories).toContain(r.category)
      expect(r.id).toBeTruthy()
      expect(r.standard).toBeTruthy()
      expect(r.description).toBeTruthy()
    }
  })

  it('按品类筛选规则正确', () => {
    const helmetRules = complianceRuleRepo.getByCategory('helmet')
    expect(helmetRules.length).toBeGreaterThanOrEqual(2)
    expect(helmetRules.some(r => r.standard === 'GB 2811-2019')).toBe(true)
  })
})

describe('统计 (Stats)', () => {
  it('getStats 返回正确的统计数', () => {
    const stats = statsRepo.get()
    expect(stats.products).toBe(202)
    expect(stats.suppliers).toBe(8)
    expect(stats.rules).toBe(33)
  })
})

/**
 * 数据库测试套件 — CRUD + 数据完整性
 */
import { describe, it, expect, beforeAll } from 'vitest'
import {
  getDb,
  getAllProducts,
  getProductById,
  getProductsByCategory,
  getAllSuppliers,
  getSupplierById,
  getSuppliersByCategory,
  getAllComplianceRules,
  getComplianceRulesByCategory,
  getStats
} from '../db/database'

beforeAll(() => {
  // 触发数据库初始化
  getDb()
})

describe('产品 (Products)', () => {
  it('应有 20 条产品', () => {
    const products = getAllProducts()
    expect(products).toHaveLength(20)
  })

  it('每条产品都有必要的字段', () => {
    const products = getAllProducts()
    for (const p of products) {
      expect(p.id).toBeTruthy()
      expect(p.name).toBeTruthy()
      expect(p.category).toBeTruthy()
      expect(p.price).toBeGreaterThan(0)
      expect(p.supplier).toBeDefined()
      expect(p.supplier.id).toBeTruthy()
      expect(p.supplier.name).toBeTruthy()
      expect(p.supplier.rating).toBeGreaterThan(0)
      expect(p.certifications.length).toBeGreaterThan(0)
    }
  })

  it('按品类筛选正确', () => {
    const helmets = getProductsByCategory('helmet')
    expect(helmets).toHaveLength(10)
    for (const h of helmets) {
      expect(h.category).toBe('helmet')
    }

    const gloves = getProductsByCategory('gloves')
    expect(gloves).toHaveLength(10)
  })

  it('按 ID 查询返回正确产品', () => {
    const product = getProductById('helmet-001')
    expect(product).not.toBeNull()
    expect(product!.name).toBe('V型透气ABS安全帽')
    expect(product!.price).toBe(26)
    expect(product!.brand).toBe('卓远')
    expect(product!.supplier.name).toBe('震坤行')
  })

  it('不存在的 ID 返回 null', () => {
    expect(getProductById('nonexistent')).toBeNull()
  })
})

describe('供应商 (Suppliers)', () => {
  it('应有 6 条供应商', () => {
    const suppliers = getAllSuppliers()
    expect(suppliers).toHaveLength(6)
  })

  it('按评分降序排列', () => {
    const suppliers = getAllSuppliers()
    for (let i = 1; i < suppliers.length; i++) {
      expect(suppliers[i - 1].rating).toBeGreaterThanOrEqual(suppliers[i].rating)
    }
  })

  it('震坤行评分应为 4.9', () => {
    const s = getSupplierById('s001')
    expect(s).not.toBeNull()
    expect(s!.rating).toBe(4.9)
    expect(s!.name).toBe('震坤行')
    expect(s!.certifications).toContain('ISO 9001')
    expect(s!.certifications).toContain('LA劳安认证')
  })

  it('按品类筛选供应商正确', () => {
    const gloveSuppliers = getSuppliersByCategory('gloves')
    expect(gloveSuppliers.length).toBe(6) // all suppliers have gloves
  })
})

describe('合规规则 (Compliance Rules)', () => {
  it('应有 10 条合规规则', () => {
    const rules = getAllComplianceRules()
    expect(rules).toHaveLength(10)
  })

  it('所有规则都有有效的品类', () => {
    const validCategories = ['gloves', 'helmet', 'shoes', 'clothing', 'accessories']
    const rules = getAllComplianceRules()
    for (const r of rules) {
      expect(validCategories).toContain(r.category)
      expect(r.id).toBeTruthy()
      expect(r.standard).toBeTruthy()
      expect(r.description).toBeTruthy()
    }
  })

  it('按品类筛选规则正确', () => {
    const helmetRules = getComplianceRulesByCategory('helmet')
    expect(helmetRules.length).toBeGreaterThanOrEqual(2)
    expect(helmetRules.some(r => r.standard === 'GB 2811-2019')).toBe(true)
  })
})

describe('统计 (Stats)', () => {
  it('getStats 返回正确的统计数', () => {
    const stats = getStats()
    expect(stats.products).toBe(20)
    expect(stats.suppliers).toBe(6)
    expect(stats.rules).toBe(10)
  })
})

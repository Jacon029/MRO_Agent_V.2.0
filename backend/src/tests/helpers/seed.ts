/**
 * 测试种子数据初始化 helper
 *
 * 在临时数据库中插入与生产 seed.ts 相同的种子数据：
 * - scenes（场景）
 * - suppliers（供应商）
 * - compliance_rules（合规规则）
 * - products（产品）
 *
 * 用法：
 *   setupTestDbPath()        // 1. 先设置 DB_PATH
 *   await import('../../db/database')  // 2. 再导入 database 模块（触发 getDb）
 *   seedTestDb()             // 3. 插入种子数据
 *
 * 注意：必须在 setupTestDbPath() 之后、任何业务模块导入之前调用。
 *
 * 步骤 5 重构：改用 Repository 访问数据，与 db/seed.ts 保持一致。
 */

import { getDb } from '../../db/database'
import { SupplierRepository } from '../../repositories/supplierRepository'
import { ProductRepository } from '../../repositories/productRepository'
import { ComplianceRuleRepository } from '../../repositories/complianceRuleRepository'
import { SceneRepository } from '../../repositories/sceneRepository'
import { StatsRepository } from '../../repositories/statsRepository'
import { suppliers } from '../../data/suppliers'
import { products } from '../../data/products'
import { complianceRules } from '../../data/rules'
import { scenes } from '../../data/scenes'

/**
 * 在当前 DB_PATH 指向的数据库中插入全部种子数据（幂等）。
 * 调用前必须已通过 setupTestDbPath() 设置好 DB_PATH 并触发 getDb()。
 */
export function seedTestDb(): void {
  // 确保数据库已初始化，并共享同一连接给所有 Repository
  const db = getDb()
  const supplierRepo = new SupplierRepository(db)
  const productRepo = new ProductRepository(db)
  const complianceRuleRepo = new ComplianceRuleRepository(db)
  const sceneRepo = new SceneRepository(db)

  // 导入种子数据（顺序与 seed.ts 保持一致）
  for (const sc of scenes) {
    sceneRepo.insert(sc)
  }
  for (const s of suppliers) {
    supplierRepo.insert(s)
  }
  for (const r of complianceRules) {
    complianceRuleRepo.insert(r)
  }
  for (const p of products) {
    productRepo.insert(p)
  }
}

/**
 * 断言种子数据已正确导入。
 * 在测试的 beforeAll 中调用，确保数据可用。
 */
export function assertSeedData(): void {
  const statsRepo = new StatsRepository(getDb())
  const stats = statsRepo.get()
  if (stats.scenes === 0) {
    throw new Error('测试数据库未导入场景数据，请检查 seedTestDb() 是否被调用')
  }
  if (stats.products === 0) {
    throw new Error('测试数据库未导入产品数据，请检查 seedTestDb() 是否被调用')
  }
}

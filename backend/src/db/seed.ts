/**
 * 种子数据脚本 — 从现有 TS 数据文件导入到 SQLite
 * 运行方式：npx ts-node src/db/seed.ts
 *
 * Phase 1 增量：新增 scenes 导入；所有导入使用 INSERT OR REPLACE（幂等）。
 *
 * 步骤 5 重构（mvp-assessment.md 4.2 节）：改用 Repository 访问数据，
 * 不再直接调用 database.ts 的 CRUD 函数（已迁移到 repositories/ 层）。
 */

import { getDb } from './database'
import { SupplierRepository } from '../repositories/supplierRepository'
import { ProductRepository } from '../repositories/productRepository'
import { ComplianceRuleRepository } from '../repositories/complianceRuleRepository'
import { SceneRepository } from '../repositories/sceneRepository'
import { StatsRepository } from '../repositories/statsRepository'
import { suppliers } from '../data/suppliers'
import { products } from '../data/products'
import { complianceRules } from '../data/rules'
import { scenes } from '../data/scenes'

// 模块级 Repository 实例（种子脚本独立持有，与 services/ 互不影响）
const db = getDb()
const supplierRepo = new SupplierRepository(db)
const productRepo = new ProductRepository(db)
const complianceRuleRepo = new ComplianceRuleRepository(db)
const sceneRepo = new SceneRepository(db)
const statsRepo = new StatsRepository(db)

console.log('[Seed] 开始导入种子数据...\n')

// 0. 导入场景
console.log(`[Seed] 导入 ${scenes.length} 条场景数据...`)
for (const sc of scenes) {
  sceneRepo.insert(sc)
}
console.log('  ✓ 场景导入完成')

// 1. 导入供应商
console.log(`[Seed] 导入 ${suppliers.length} 条供应商数据...`)
for (const s of suppliers) {
  supplierRepo.insert(s)
}
console.log('  ✓ 供应商导入完成')

// 2. 导入合规规则
console.log(`[Seed] 导入 ${complianceRules.length} 条合规规则...`)
for (const r of complianceRules) {
  complianceRuleRepo.insert(r)
}
console.log('  ✓ 合规规则导入完成')

// 3. 导入产品
console.log(`[Seed] 导入 ${products.length} 条产品数据...`)
for (const p of products) {
  productRepo.insert(p)
}
console.log('  ✓ 产品导入完成')

// 4. 统计
console.log('\n[Seed] 导入完成，数据库统计：')
const stats = statsRepo.get()
console.log(`  场景:   ${stats.scenes}`)
console.log(`  产品:   ${stats.products}`)
console.log(`  供应商: ${stats.suppliers}`)
console.log(`  合规规则: ${stats.rules}`)

// 5. 验证
let failed = false
function assertEqual(label: string, actual: number, expected: number): void {
  if (actual !== expected) {
    console.error(`  ⚠ ${label} 数量不匹配！期望 ${expected}，实际 ${actual}`)
    failed = true
  }
}

assertEqual('场景', stats.scenes, scenes.length)
assertEqual('产品', stats.products, products.length)
assertEqual('供应商', stats.suppliers, suppliers.length)
assertEqual('合规规则', stats.rules, complianceRules.length)

if (failed) {
  process.exit(1)
}

if (stats.products < 200) {
  console.error(`  ⚠ 产品数量不足 200（实际 ${stats.products}），Phase 1 要求 200+`)
  process.exit(1)
}

console.log('  ✅ 所有数据校验通过')

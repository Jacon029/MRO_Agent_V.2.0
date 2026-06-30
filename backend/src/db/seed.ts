/**
 * 种子数据脚本 — 从现有 TS 数据文件导入到 SQLite
 * 运行方式：npx ts-node src/db/seed.ts
 */

import { getDb, insertSupplier, insertProduct, insertComplianceRule, getStats } from './database'
import { suppliers } from '../data/suppliers'
import { products } from '../data/products'
import { complianceRules } from '../data/rules'

console.log('[Seed] 开始导入种子数据...\n')

// 1. 导入供应商
console.log(`[Seed] 导入 ${suppliers.length} 条供应商数据...`)
for (const s of suppliers) {
  insertSupplier(s)
}
console.log('  ✓ 供应商导入完成')

// 2. 导入合规规则
console.log(`[Seed] 导入 ${complianceRules.length} 条合规规则...`)
for (const r of complianceRules) {
  insertComplianceRule(r)
}
console.log('  ✓ 合规规则导入完成')

// 3. 导入产品
console.log(`[Seed] 导入 ${products.length} 条产品数据...`)
for (const p of products) {
  insertProduct(p)
}
console.log('  ✓ 产品导入完成')

// 4. 统计
console.log('\n[Seed] 导入完成，数据库统计：')
const stats = getStats()
console.log(`  产品: ${stats.products}`)
console.log(`  供应商: ${stats.suppliers}`)
console.log(`  合规规则: ${stats.rules}`)

// 5. 验证
if (stats.products !== products.length) {
  console.error(`  ⚠ 产品数量不匹配！期望 ${products.length}，实际 ${stats.products}`)
  process.exit(1)
}
if (stats.suppliers !== suppliers.length) {
  console.error(`  ⚠ 供应商数量不匹配！期望 ${suppliers.length}，实际 ${stats.suppliers}`)
  process.exit(1)
}
if (stats.rules !== complianceRules.length) {
  console.error(`  ⚠ 合规规则数量不匹配！期望 ${complianceRules.length}，实际 ${stats.rules}`)
  process.exit(1)
}

console.log('  ✅ 所有数据校验通过')

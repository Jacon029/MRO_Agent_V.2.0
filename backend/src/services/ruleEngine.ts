/**
 * 规则 operator 引擎（T08，方向2）。
 *
 * 纯函数：evaluate(rule, product, scene) → boolean。
 * 返回 true 表示该规则「要求被满足」（即产品符合要求）；
 * L1 硬规则判定时，若 isRequired 且 evaluate 返回 false → fail。
 *
 * operator 分派：
 * - contains    ：目标值集合包含 requiredValue（忽略大小写）
 * - notContains ：目标值集合不包含 requiredValue
 * - in          ：requiredValue 为逗号分隔枚举，目标值命中任一即满足
 * - eq          ：字符串/数值相等（忽略大小写）
 * - gte         ：数值 >= requiredValue
 * - lte         ：数值 <= requiredValue
 * - matches     ：requiredValue 为正则，目标值通过测试
 */

import type { ComplianceRule, Scene } from '../types/compliance'
import type { Product } from '../types/product'

/** 将目标值统一为字符串数组（便于 contains/notContains/in 判定） */
function asArray(target: unknown): string[] {
  if (Array.isArray(target)) return target.map(String)
  if (typeof target === 'string') return [target]
  if (target === null || target === undefined) return []
  return [String(target)]
}

/** 按 ruleType 从产品中提取待判定的目标值 */
function getTargetValue(rule: ComplianceRule, product: Product): unknown {
  switch (rule.ruleType) {
    case 'certification':
      // 认证为字符串数组
      return product.certifications ?? []
    case 'material': {
      const specs = product.specifications ?? {}
      const material = specs['material']
      if (material) return material // 优先取 material 字段
      return Object.values(specs) // 兜底：扫描所有规格值
    }
    case 'specification':
      // 规格维度：所有规格值参与判定
      return Object.values(product.specifications ?? {})
    case 'brand':
      return product.brand ?? ''
    case 'price':
      return product.price
    case 'scene':
      // 场景维度：sceneTags + applicableScenes
      return [...(product.sceneTags ?? []), ...(product.applicableScenes ?? [])]
    case 'category':
      return product.category
    default:
      return product.certifications ?? []
  }
}

/** 字符串/数值统一转为 number（无法解析返回 NaN） */
function coerceNumber(v: unknown): number {
  if (typeof v === 'number') return v
  const n = parseFloat(String(v))
  return isNaN(n) ? NaN : n
}

export function evaluate(rule: ComplianceRule, product: Product, scene?: Scene): boolean {
  // 场景不匹配时该规则不生效（视为通过，交由其他规则约束）
  if (rule.scene && scene && rule.scene !== scene.id) {
    return true
  }

  const target = getTargetValue(rule, product)
  const required = rule.requiredValue

  switch (rule.operator) {
    case 'contains': {
      const arr = asArray(target)
      const needle = String(required).toLowerCase()
      return arr.some((v) => String(v).toLowerCase().includes(needle))
    }
    case 'notContains': {
      const arr = asArray(target)
      const needle = String(required).toLowerCase()
      return !arr.some((v) => String(v).toLowerCase().includes(needle))
    }
    case 'in': {
      const enumValues = String(required)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
      const arr = asArray(target)
      // 目标值任一命中枚举即视为满足
      return arr.some((v) => enumValues.includes(String(v)))
    }
    case 'eq': {
      return String(target).toLowerCase() === String(required).toLowerCase()
    }
    case 'gte': {
      return coerceNumber(target) >= coerceNumber(required)
    }
    case 'lte': {
      return coerceNumber(target) <= coerceNumber(required)
    }
    case 'matches': {
      try {
        const re = new RegExp(String(required))
        return re.test(String(target))
      } catch {
        // 非法正则：判定不通过（保守）
        return false
      }
    }
    default:
      // 未识别的 operator：保守视为满足，避免误杀
      return true
  }
}

export default evaluate

import type { ApiResponse } from '../types/api'

interface ValidationRule {
  field: string
  required?: boolean
  type?: 'string' | 'number' | 'array' | 'boolean'
  minLength?: number
  maxLength?: number
  min?: number
  max?: number
}

export const validateRequest = (rules: ValidationRule[]) => {
  return (req: any, res: any, next: any) => {
    const errors: string[] = []

    rules.forEach(rule => {
      const value = req.body[rule.field]

      if (rule.required && (value === undefined || value === null)) {
        errors.push(`${rule.field} 不能为空`)
        return
      }

      if (value === undefined || value === null) {
        return
      }

      if (rule.type === 'string' && typeof value !== 'string') {
        errors.push(`${rule.field} 必须是字符串`)
        return
      }

      if (rule.type === 'string' && rule.minLength && value.length < rule.minLength) {
        errors.push(`${rule.field} 长度不能小于 ${rule.minLength}`)
      }

      if (rule.type === 'string' && rule.maxLength && value.length > rule.maxLength) {
        errors.push(`${rule.field} 长度不能大于 ${rule.maxLength}`)
      }

      if (rule.type === 'number' && typeof value !== 'number') {
        errors.push(`${rule.field} 必须是数字`)
      }

      if (rule.type === 'number' && rule.min !== undefined && value < rule.min) {
        errors.push(`${rule.field} 不能小于 ${rule.min}`)
      }

      if (rule.type === 'number' && rule.max !== undefined && value > rule.max) {
        errors.push(`${rule.field} 不能大于 ${rule.max}`)
      }

      if (rule.type === 'array' && !Array.isArray(value)) {
        errors.push(`${rule.field} 必须是数组`)
        return
      }

      if (rule.type === 'array' && rule.minLength && value.length < rule.minLength) {
        errors.push(`${rule.field} 长度不能小于 ${rule.minLength}`)
      }

      if (rule.type === 'boolean' && typeof value !== 'boolean') {
        errors.push(`${rule.field} 必须是布尔值`)
      }
    })

    if (errors.length > 0) {
      const response: ApiResponse<null> = {
        success: false,
        error: {
          code: 'INVALID_INPUT',
          message: errors.join('; ')
        },
        timestamp: new Date().toISOString()
      }
      return res.status(400).json(response)
    }

    next()
  }
}
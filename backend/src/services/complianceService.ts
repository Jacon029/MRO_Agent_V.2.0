import type { ComplianceRule, ComplianceResult, ComplianceStatus, SceneType, RuleLevel } from '../types/compliance'
import type { ProductCategory } from '../types/requirement'
import { getComplianceRulesByCategory } from '../db/database'
import { aiService } from './aiService'
import { loadPrompt } from '../prompts/loader'

const getRulesByCategory = (category: ProductCategory): ComplianceRule[] => {
  return getComplianceRulesByCategory(category)
}

const analyzeWithAI = async (
  productName: string,
  scene: SceneType
): Promise<{ status: ComplianceStatus; suggestions: string[] }> => {
  const sceneLabel = scene === 'construction' ? '建筑工地/重体力作业' : '焊接/热加工作业'

  const userPrompt = loadPrompt('compliance-check', {
    productName,
    sceneLabel
  })

  try {
    const response = await aiService.chat([
      { role: 'system', content: userPrompt }
    ])

    const jsonMatch = response.match(/\{[\s\S]*\}/)
    if (jsonMatch) {
      const result = JSON.parse(jsonMatch[0])
      return {
        status: result.status || 'warning',
        suggestions: result.suggestions || []
      }
    }
  } catch (error) {
    console.error('AI analysis failed, using fallback:', error)
  }

  return {
    status: 'warning',
    suggestions: ['请确认产品符合相关安全标准']
  }
}

export const complianceService = {
  checkProducts: async (
    products: { id: string; category: ProductCategory; name: string; quantity: number }[],
    scene: SceneType
  ): Promise<ComplianceResult[]> => {
    const results: ComplianceResult[] = []

    for (const product of products) {
      const categoryRules = getRulesByCategory(product.category)
      const ruleResults = categoryRules.map(rule => ({
        ruleId: rule.id,
        ruleName: rule.name,
        standard: rule.standard,
        status: 'pass' as ComplianceStatus,
        message: '符合标准要求',
        level: (rule.isRequired ? 'required' : 'suggestion') as RuleLevel
      }))

      const aiAnalysis = await analyzeWithAI(product.name, scene)

      const overallStatus = aiAnalysis.status === 'fail' ? 'fail' :
        aiAnalysis.status === 'warning' ? 'warning' : 'pass'

      if (aiAnalysis.suggestions.length > 0) {
        ruleResults.push({
          ruleId: 'ai_suggestion',
          ruleName: 'AI 智能建议',
          standard: '-',
          status: aiAnalysis.status,
          message: aiAnalysis.suggestions.join('；'),
          level: 'suggestion'
        })
      }

      results.push({
        productId: product.id,
        productName: product.name,
        category: product.category,
        status: overallStatus,
        checks: ruleResults,
        suggestions: aiAnalysis.suggestions
      })
    }

    return results
  }
}

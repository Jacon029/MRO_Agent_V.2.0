/**
 * Agent 服务 - 核心 ReAct 循环实现
 * 基于 Function Calling 的智能助手，支持多轮工具调用和推理
 *
 * T03 增强（方向1 + 方向3 信任三件套）：
 * - 工具回调包裹 executeToolWithAudit，每次工具调用必写 tool_call_logs（triggered_by='ai'）。
 * - 联网搜索经 webSearchService 写入 web_search_cache（24h TTL，命中不重复请求）。
 * - 供应商筛选（screen_suppliers）接入真实逻辑（推荐 + 三层合规 + adjustScoreByCompliance）。
 * - 按 stateMachine 推进 flowState：require requirementAnalysisComplete 方可进合规；
 *   suspended → SUSPENDED 并落审核队列（complianceService 已写）；hasBlockingFail → 阻断方案概览；
 *   flowState 持久化到 chat_sessions.context。
 *
 * 步骤 5 重构（mvp-assessment.md 4.2 节）：改为 class，构造函数注入 ChatSessionRepository。
 * aiService / complianceService / executeToolWithAudit 保留模块级 import：
 * - aiService 是 vi.mock 目标，需保持对象字面量
 * - complianceService 是单例 service（已通过模块级默认实例导出）
 * - executeToolWithAudit 是纯函数（接受 toolName/params/triggeredBy）
 */

import { aiService, AIResponse, Message, ToolDefinition } from './aiService'
import { executeToolWithAudit } from '../tools/toolExecutor'
import { agentTools } from '../tools/agentTools'
import type {
  AgentChatRequest,
  AgentChatResponse,
  ToolCallRecord,
  SessionContext
} from '../types/agent'
import { loadPrompt } from '../prompts/loader'
import type { Product } from '../types/product'
import type { ComplianceResult, SceneType } from '../types/compliance'
import type { ProductCategory } from '../types/requirement'
import type { L3Provider } from './complianceService'
import {
  reducer,
  canEnterCompliance,
  canEnterProposal,
  FlowState,
  FlowContext
} from '../flow/stateMachine'
import { complianceService } from './complianceService'
import { ChatSessionRepository } from '../repositories/chatSessionRepository'
import { getDb } from '../db/database'
import { AGENT_MAX_LOOPS } from '../constants'
import { logger } from '../utils/logger'

// AGENT_MAX_LOOPS 已提取到 constants/index.ts（单一真源，统一为 AGENT_MAX_LOOPS）
// 原在此处定义（=5），与 aiService.ts 的 MAX_LOOP_COUNT 重复

/**
 * System Prompt — 从外部文件加载（缓存避免重复 I/O）
 */
function getReActSystemPrompt(): string {
  return loadPrompt('agent-system')
}

/**
 * 生成唯一 ID
 */
function generateId(): string {
  return `${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
}

/**
 * 生成会话 ID
 */
function generateSessionId(): string {
  return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
}

/**
 * 创建工具调用记录（运行时聚合，区别于落库 ToolCallLog）
 */
function createToolCallRecord(
  toolName: string,
  arguments_: Record<string, any>,
  result: any,
  success: boolean,
  error?: string,
  duration?: number
): ToolCallRecord {
  return {
    id: generateId(),
    toolName,
    arguments: arguments_,
    result: success ? result : undefined,
    success,
    error,
    duration: duration || 0,
    timestamp: new Date().toISOString()
  }
}

/**
 * 解析 AI 返回的内容
 * 尝试提取 JSON 格式的结果
 */
function parseAIResponse(content: string): { reasoning?: string[]; finalResponse?: string } {
  logger.ai('parseAIResponse Content length', { length: content.length })

  try {
    const jsonMatch = content.match(/```json\n?([\s\S]*?)\n?```/) || content.match(/\{[\s\S]*\}/)
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[1] || jsonMatch[0])
      return {
        reasoning: parsed.reasoning,
        finalResponse: parsed.response || parsed.finalResponse || parsed.answer
      }
    }
    return { finalResponse: content }
  } catch (error: any) {
    logger.warn('parseAIResponse JSON parse failed', { error: error.message })
    return { finalResponse: content }
  }
}

/**
 * 格式化工具结果为字符串
 */
function formatToolResult(result: any): string {
  if (typeof result === 'string') {
    return result.length > 2000 ? result.substring(0, 2000) + '...(truncated)' : result
  }
  try {
    const jsonStr = JSON.stringify(result)
    return jsonStr.length > 2000 ? jsonStr.substring(0, 2000) + '...(truncated)' : jsonStr
  } catch {
    return String(result)
  }
}

/**
 * 依据合规结论与流程进展，用 stateMachine 计算下一步 flowState。
 *
 * 规则（决策 方向1 / 决策 3.3）：
 * - 需求分析未完成不可进入合规校验（canEnterCompliance 守卫）。
 * - 合规产出 suspended → SUSPENDED 子态（审核队列由 complianceService 写入）。
 * - 存在未决 fail（hasBlockingFail）→ 阻断方案概览（canEnterProposal=false），停留在 COMPLIANCE_CHECK。
 * - 合规通过且无阻断 → 按 screening/recommend 进展推进至 PROPOSAL_OVERVIEW。
 */
export function computeAgentFlow(
  current: FlowState,
  ctx: {
    requirementAnalysisComplete: boolean
    hasBlockingFail: boolean
    hasSuspended: boolean
    didScreening: boolean
    didRecommend: boolean
  }
): { flowState: FlowState; context: FlowContext } {
  const flowCtx: FlowContext = {
    requirementAnalysisComplete: ctx.requirementAnalysisComplete,
    hasBlockingFail: ctx.hasBlockingFail,
    hasSuspended: ctx.hasSuspended
  }

  let state = current

  // 需求分析完成：从前置态经守卫逐步推进至 COMPLIANCE_CHECK
  if (ctx.requirementAnalysisComplete) {
    let guard = 0
    while (
      state !== 'COMPLIANCE_CHECK' &&
      state !== 'SUSPENDED' &&
      state !== 'PROPOSAL_OVERVIEW' &&
      guard < 10
    ) {
      const next = reducer(state, 'NEXT', flowCtx)
      if (next === state) break
      state = next
      guard++
    }
  }

  if (ctx.hasSuspended) {
    // 挂起：进入 SUSPENDED 子态，等待人工复核（审核队列由 complianceService 写入）
    state = reducer(state, 'SUSPEND', flowCtx)
  } else if (ctx.hasBlockingFail) {
    // 阻断：存在未决 fail，不可进入方案概览，停留在合规校验态
    state = 'COMPLIANCE_CHECK'
  } else if (state === 'COMPLIANCE_CHECK' || state === 'SUPPLIER_SCREENING' || state === 'PRODUCT_RECOMMEND') {
    // 合规通过：按实际完成的步骤推进到对应态
    state = reducer(state, 'NEXT', flowCtx) // → SUPPLIER_SCREENING
    if (ctx.didScreening) state = reducer(state, 'NEXT', flowCtx) // → PRODUCT_RECOMMEND
    if (ctx.didRecommend) state = reducer(state, 'NEXT', flowCtx) // → PROPOSAL_OVERVIEW
  }

  return { flowState: state, context: flowCtx }
}

export class AgentService {
  constructor(private chatSessionRepo: ChatSessionRepository) {}

  /**
   * 核心 ReAct 循环（T03 增强版）。
   * @param message  用户输入消息
   * @param context  可选上下文信息（场景、品类）
   * @param options  可选配置（最大循环次数、是否包含推理过程）
   * @param sessionId 可选会话 ID；不传则新建并持久化 flowState
   * @returns Agent 聊天响应（含 sessionId 与 flowState）
   */
  async chatWithReAct(
    message: string,
    context?: { scene?: string; categories?: string[] },
    options?: { maxLoops?: number; includeReasoning?: boolean },
    sessionId?: string
  ): Promise<AgentChatResponse> {
    const startTime = Date.now()
    const maxLoops = options?.maxLoops || AGENT_MAX_LOOPS
    const includeReasoning = options?.includeReasoning || false

    // ---- 会话与 flowState 持久化 ----
    const resolvedSessionId = sessionId || generateSessionId()
    let session = this.chatSessionRepo.get(resolvedSessionId)
    let currentFlowState: FlowState = 'REQUIREMENT_INPUT'
    if (session) {
      try {
        const parsed = JSON.parse(session.context) as SessionContext
        currentFlowState = parsed.flowState || 'REQUIREMENT_INPUT'
      } catch {
        currentFlowState = 'REQUIREMENT_INPUT'
      }
    } else {
      this.chatSessionRepo.upsert(resolvedSessionId, 'Agent 会话', JSON.stringify({ flowState: currentFlowState } as SessionContext))
    }

    // 需求分析完成：用户已提供场景/品类上下文即视为已完成需求分析
    const requirementAnalysisComplete = !!(context?.scene || (context?.categories && context.categories.length > 0))

    logger.ai('chatWithReAct START', { sessionId: resolvedSessionId, message, context })
    logger.ai('chatWithReAct state', { currentFlowState, requirementAnalysisComplete })

    const messages: Message[] = [
      { role: 'system', content: getReActSystemPrompt() }
    ]

    if (context && (context.scene || context.categories)) {
      const contextInfo = []
      if (context.scene) {
        contextInfo.push(`应用场景：${context.scene === 'construction' ? '建筑工地/重体力作业' : '焊接/热加工作业'}`)
      }
      if (context.categories && context.categories.length > 0) {
        contextInfo.push(`关注品类：${context.categories.join(', ')}`)
      }
      messages.push({
        role: 'user',
        content: `${message}\n\n[上下文信息] ${contextInfo.join('，')}`
      })
    } else {
      messages.push({ role: 'user', content: message })
    }

    const toolCallRecords: ToolCallRecord[] = []
    const reasoningHistory: string[] = []
    let finalResponse = ''
    let errorOccurred = false
    let errorMessage = ''

    // 工具回调中累积的合规结果与步骤标记，用于推进 flowState
    const complianceRunResults: ComplianceResult[] = []
    let didScreening = false
    let didRecommend = false

    let aiResponse: AIResponse | undefined
    try {
      aiResponse = await aiService.chatWithTools(
        messages,
        agentTools as ToolDefinition[],
        async (toolName: string, params: Record<string, any>) => {
          // 工具审计包裹：每次调用必写 tool_call_logs（triggered_by='ai'）
          const result = await executeToolWithAudit(toolName, params, 'ai')

          // 收集合规/筛选结果以推进 flowState
          if (toolName === 'check_compliance' && result.success && (result.data as any)?.results) {
            complianceRunResults.push(...((result.data as any).results as ComplianceResult[]))
          }
          if (toolName === 'screen_suppliers') didScreening = true
          if (toolName === 'recommend_products') didRecommend = true

          return {
            success: result.success,
            data: result.data,
            error: result.error
          }
        }
      )
    } catch (error: any) {
      logger.error('AI call failed', { error: error.message })
      errorOccurred = true
      errorMessage = `AI 调用失败: ${error.message}`
    }

    if (!errorOccurred) {
      if (aiResponse?.maxLoopExceeded) {
        logger.warn('Max loop limit reached by AI')
        finalResponse = aiResponse.content || '已达到最大分析次数，请稍后重试。'
      } else if (aiResponse?.content) {
        finalResponse = aiResponse.content
      }
    }

    // ---- 依据工具结果推进 flowState 并持久化 ----
    let finalFlowState: FlowState = currentFlowState
    if (!errorOccurred) {
      const hasBlockingFail = complianceRunResults.some(r => r.status === 'fail')
      const hasSuspended = complianceRunResults.some(r => r.status === 'suspended')
      const { flowState } = computeAgentFlow(currentFlowState, {
        requirementAnalysisComplete,
        hasBlockingFail,
        hasSuspended,
        didScreening,
        didRecommend
      })
      finalFlowState = flowState
      this.chatSessionRepo.upsert(resolvedSessionId, 'Agent 会话', JSON.stringify({
        flowState: finalFlowState,
        extra: { hasBlockingFail, hasSuspended, requirementAnalysisComplete }
      } as SessionContext))
    }

    const totalDuration = Date.now() - startTime
    logger.ai('chatWithReAct END', { totalDuration, finalFlowState })

    if (errorOccurred) {
      return {
        success: false,
        error: { code: 'AGENT_ERROR', message: errorMessage },
        timestamp: new Date().toISOString()
      }
    }

    return {
      success: true,
      data: {
        response: finalResponse,
        toolCalls: toolCallRecords,
        reasoning: includeReasoning ? reasoningHistory : undefined,
        sessionId: resolvedSessionId,
        flowState: finalFlowState
      },
      timestamp: new Date().toISOString()
    }
  }

  /**
   * 合规结果 → flowState 收口（供 Agent 主流程与验证脚本直接调用，不依赖 AI）。
   *
   * - 若传入 results：直接使用（已裁决的合规结论）。
   * - 否则用 checkProducts(products, scene, l3Provider) 运行三层引擎，
   *   期间 suspended 结论会自动写入审核队列（complianceService → auditService）。
   *
   * 返回计算后的 flowState、guard 上下文与合规结果，并持久化到 chat_sessions.context。
   */
  async applyComplianceOutcome(
    sessionId: string,
    opts: {
      products?: Product[]
      scene?: SceneType
      results?: ComplianceResult[]
      l3Provider?: L3Provider
    }
  ): Promise<{ flowState: FlowState; context: FlowContext; results: ComplianceResult[] }> {
    // 确保会话存在
    if (!this.chatSessionRepo.get(sessionId)) {
      this.chatSessionRepo.upsert(sessionId, 'compliance-flow', JSON.stringify({ flowState: 'COMPLIANCE_CHECK' } as SessionContext))
    }

    let currentFlowState: FlowState = 'COMPLIANCE_CHECK'
    const existing = this.chatSessionRepo.get(sessionId)
    if (existing) {
      try {
        currentFlowState = (JSON.parse(existing.context) as SessionContext).flowState || 'COMPLIANCE_CHECK'
      } catch {
        currentFlowState = 'COMPLIANCE_CHECK'
      }
    }

    let results: ComplianceResult[]
    if (opts.results) {
      results = opts.results
    } else if (opts.products && opts.scene) {
      results = await complianceService.checkProducts(opts.products, opts.scene, opts.l3Provider)
    } else {
      throw new Error('applyComplianceOutcome 需要 results，或 (products + scene)')
    }

    const hasBlockingFail = results.some(r => r.status === 'fail')
    const hasSuspended = results.some(r => r.status === 'suspended')
    const { flowState, context } = computeAgentFlow(currentFlowState, {
      requirementAnalysisComplete: true,
      hasBlockingFail,
      hasSuspended,
      didScreening: false,
      didRecommend: false
    })

    this.chatSessionRepo.upsert(sessionId, 'compliance-flow', JSON.stringify({
      flowState,
      extra: { hasBlockingFail, hasSuspended }
    } as SessionContext))

    return { flowState, context, results }
  }
}

// 模块级默认实例（步骤 6 将由 ServiceFactory 集中创建）
export const agentService = new AgentService(new ChatSessionRepository(getDb()))

export default agentService

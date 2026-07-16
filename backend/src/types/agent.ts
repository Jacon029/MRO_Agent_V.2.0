/**
 * Agent 模块类型定义
 */

import type { ComplianceCheckLog } from './compliance'
import type { FlowState } from '../flow/stateMachine'

// ============================================
// 既有类型（保留，供 Agent 路由/服务使用）
// ============================================

// 用户与 Agent 聊天请求
export interface AgentChatRequest {
  message: string;
  context?: {
    scene?: string;
    categories?: string[];
  };
  options?: {
    maxLoops?: number;
    includeReasoning?: boolean;
  };
}

// 工具调用记录（运行时聚合，区别于落库 ToolCallLog）
export interface ToolCallRecord {
  id: string;
  toolName: string;
  arguments: Record<string, any>;
  result?: any;
  success: boolean;
  error?: string;
  duration: number;
  timestamp: string;
}

// Agent 聊天响应
export interface AgentChatResponse {
  success: boolean;
  data?: {
    response: string;
    toolCalls: ToolCallRecord[];
    reasoning?: string[];
    sessionId: string;
    /** 当前流程状态机状态（方向1，持久化于 chat_sessions.context） */
    flowState?: FlowState;
  };
  error?: {
    code: string;
    message: string;
  };
  timestamp: string;
}

// ============================================
// 方向1/方向3 新增：会话与审计落库类型
// ============================================

/**
 * 工具调用审计日志（对应 tool_call_logs 表，决策 3.3）。
 * 每次 AI/工具调用必写，失败条 success=false 仍留存。
 */
export interface ToolCallLog {
  id: string;
  toolName: string;
  /** 输入摘要（脱敏后的关键参数） */
  inputSummary: string;
  /** 输出（截断后的结果摘要） */
  output: string;
  durationMs: number;
  success: boolean;
  error?: string;
  triggeredBy?: 'rule' | 'ai' | 'human';
  createdAt: string;
}

/**
 * 会话上下文（承载状态机当前态，方向1）。
 */
export interface SessionContext {
  flowState: FlowState;
  extra?: Record<string, any>;
}

/**
 * 聊天会话（对应 chat_sessions 表）。
 */
export interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  context: SessionContext;
}

export interface ChatMessage {
  id?: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp?: string;
}

// 重新导出审计日志类型，便于服务层统一引用
export type { ComplianceCheckLog }

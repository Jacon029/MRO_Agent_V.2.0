/**
 * Agent 模块类型定义
 */

// 用户与 Agent 聊天请求
export interface AgentChatRequest {
  message: string;
  context?: {
    scene?: 'construction' | 'welding';
    categories?: string[];
  };
  options?: {
    maxLoops?: number;
    includeReasoning?: boolean;
  };
}

// 工具调用记录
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
  };
  error?: {
    code: string;
    message: string;
  };
  timestamp: string;
}

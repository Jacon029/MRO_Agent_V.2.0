import api from './api'
import type { AgentChatRequest, AgentChatResponse, ApiResponse } from './types'

export const agentService = {
  chat: async (
    message: string,
    context?: AgentChatRequest['context'],
    options?: AgentChatRequest['options'] & { maxLoops?: number; includeReasoning?: boolean }
  ): Promise<ApiResponse<AgentChatResponse>> => {
    const response = await api.post<ApiResponse<AgentChatResponse>>('/agent/chat', {
      message,
      context,
      options: {
        maxLoops: options?.maxLoops ?? 10,
        includeReasoning: options?.includeReasoning ?? true
      }
    })
    return response.data
  }
}

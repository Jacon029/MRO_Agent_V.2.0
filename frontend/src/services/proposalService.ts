import api from './api'
import type { GenerateProposalRequest, GenerateProposalResponse, ApiResponse } from './types'

export const proposalService = {
  generate: async (data: GenerateProposalRequest): Promise<ApiResponse<GenerateProposalResponse>> => {
    const response = await api.post('/proposal/generate', data)
    return response.data
  }
}
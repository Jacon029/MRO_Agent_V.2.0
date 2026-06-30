import api from './api'
import type { AnalyzeRequirementRequest, AnalyzeRequirementResponse, ApiResponse } from './types'

export const requirementService = {
  analyze: async (data: AnalyzeRequirementRequest): Promise<ApiResponse<AnalyzeRequirementResponse>> => {
    const response = await api.post('/requirement/analyze', data)
    return response.data
  }
}

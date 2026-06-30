import api from './api'
import type { CheckComplianceRequest, CheckComplianceResponse, ApiResponse } from './types'

export const complianceService = {
  check: async (data: CheckComplianceRequest): Promise<ApiResponse<CheckComplianceResponse>> => {
    const response = await api.post('/compliance/check', data)
    return response.data
  }
}

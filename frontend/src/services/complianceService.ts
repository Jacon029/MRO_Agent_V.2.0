import api from './api'
import type { CheckComplianceRequest, CheckComplianceResponse, ApiResponse } from './types'
import type {
  ReviewQueueItem,
  ResolveReviewRequest,
  ResolveReviewResponse,
} from '@/types/compliance'

export const complianceService = {
  check: async (data: CheckComplianceRequest): Promise<ApiResponse<CheckComplianceResponse>> => {
    const response = await api.post('/compliance/check', data)
    return response.data
  },

  /** GET /api/compliance/review-queue → 待人工确认的 suspended 项 */
  getReviewQueue: async (): Promise<ApiResponse<{ items: ReviewQueueItem[] }>> => {
    const response = await api.get('/compliance/review-queue')
    return response.data
  },

  /** POST /api/compliance/resolve → 审核决议（通过/驳回） */
  resolve: async (
    data: ResolveReviewRequest
  ): Promise<ApiResponse<ResolveReviewResponse>> => {
    const response = await api.post('/compliance/resolve', data)
    return response.data
  },
}

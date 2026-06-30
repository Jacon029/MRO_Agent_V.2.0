import api from './api'
import type { ProductRecommendRequest, ProductRecommendResponse, ApiResponse } from './types'

export const productService = {
  getRecommended: async (data: ProductRecommendRequest): Promise<ApiResponse<ProductRecommendResponse>> => {
    const response = await api.post('/products/recommend', data)
    return response.data
  }
}

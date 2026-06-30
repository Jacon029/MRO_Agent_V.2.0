import api from './api'
import type { ApiResponse } from './types'
import type { Supplier } from '@/types/supplier'

export const supplierService = {
  getList: async (category?: string): Promise<ApiResponse<{ suppliers: Supplier[] }>> => {
    const params = category ? { category } : {}
    const response = await api.get('/suppliers', { params })
    return response.data
  },

  getDetail: async (id: string): Promise<ApiResponse<{ supplier: Supplier }>> => {
    const response = await api.get(`/suppliers/${id}`)
    return response.data
  }
}
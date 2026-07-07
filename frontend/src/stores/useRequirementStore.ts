import { create } from 'zustand'
import type { ParsedRequirement, RequirementProduct, QuantitySource } from '@/types/requirement'
import type { Product } from '@/types/product'

interface SelectedProduct extends Product {
  quantity: number
}

interface RequirementState {
  rawInput: string
  parsedRequirement: ParsedRequirement | null
  selectedProducts: SelectedProduct[]

  setRawInput: (input: string) => void
  setParsedRequirement: (data: ParsedRequirement) => void
  removeProduct: (productId: string) => void
  updateProductQuantity: (productId: string, quantity: number) => void
  /** 更新需求分析中任意产品字段（按索引） */
  updateRequirementProduct: (index: number, updates: Partial<RequirementProduct>) => void
  /** 删除需求分析中的产品（按索引） */
  removeRequirementProduct: (index: number) => void
  /** 修改需求分析中的产品数量（按索引，用于分析页表格） */
  updateAnalysisProductQuantity: (index: number, quantity: number) => void
  /** 确认单个产品的数量 */
  confirmProductQuantity: (index: number) => void
  /** 一键确认全部产品数量 */
  confirmAllQuantities: () => void
  reset: () => void
}

/**
 * 规范化产品数量元数据 — 向后兼容旧数据
 */
function normalizeProducts(products: RequirementProduct[]): RequirementProduct[] {
  const validSources: QuantitySource[] = ['explicit', 'inferred', 'fallback', 'unknown']
  return products.map(p => ({
    ...p,
    quantitySource: p.quantitySource && validSources.includes(p.quantitySource)
      ? p.quantitySource
      : (p.quantity > 0 ? 'explicit' : 'unknown'),
    quantityConfirmed: typeof p.quantityConfirmed === 'boolean'
      ? p.quantityConfirmed
      : (p.quantitySource === 'explicit' || (p.quantity > 0 && !p.quantitySource)),
  }))
}

export const useRequirementStore = create<RequirementState>((set) => ({
  rawInput: '',
  parsedRequirement: null,
  selectedProducts: [],

  setRawInput: (input) => set({ rawInput: input }),

  setParsedRequirement: (data) => set({
    parsedRequirement: {
      ...data,
      products: normalizeProducts(data.products),
    }
  }),

  removeProduct: (id) => set((state) => ({
    selectedProducts: state.selectedProducts.filter(p => p.id !== id)
  })),

  updateProductQuantity: (id, quantity) => set((state) => ({
    selectedProducts: state.selectedProducts.map(p =>
      p.id === id ? { ...p, quantity } : p
    )
  })),

  updateRequirementProduct: (index, updates) => set((state) => {
    if (!state.parsedRequirement) return state
    const products = [...state.parsedRequirement.products]
    if (index >= 0 && index < products.length) {
      products[index] = { ...products[index], ...updates }
    }
    return { parsedRequirement: { ...state.parsedRequirement, products } }
  }),

  removeRequirementProduct: (index) => set((state) => {
    if (!state.parsedRequirement) return state
    const products = state.parsedRequirement.products.filter((_, i) => i !== index)
    return { parsedRequirement: { ...state.parsedRequirement, products } }
  }),

  updateAnalysisProductQuantity: (index, quantity) => set((state) => {
    if (!state.parsedRequirement) return state
    const products = [...state.parsedRequirement.products]
    if (index >= 0 && index < products.length) {
      products[index] = {
        ...products[index],
        quantity: quantity || 1,
        quantityConfirmed: true,
        quantitySource: 'explicit' as QuantitySource,
      }
    }
    return {
      parsedRequirement: { ...state.parsedRequirement, products }
    }
  }),

  confirmProductQuantity: (index) => set((state) => {
    if (!state.parsedRequirement) return state
    const products = [...state.parsedRequirement.products]
    if (index >= 0 && index < products.length) {
      products[index] = { ...products[index], quantityConfirmed: true }
    }
    return {
      parsedRequirement: { ...state.parsedRequirement, products }
    }
  }),

  confirmAllQuantities: () => set((state) => {
    if (!state.parsedRequirement) return state
    return {
      parsedRequirement: {
        ...state.parsedRequirement,
        products: state.parsedRequirement.products.map(p => ({
          ...p,
          quantityConfirmed: true,
        }))
      }
    }
  }),

  reset: () => set({
    rawInput: '',
    parsedRequirement: null,
    selectedProducts: []
  })
}))

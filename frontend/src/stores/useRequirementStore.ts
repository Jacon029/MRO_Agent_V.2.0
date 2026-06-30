import { create } from 'zustand'
import type { ParsedRequirement } from '@/types/requirement'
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
  addProduct: (product: Product, quantity: number) => void
  removeProduct: (productId: string) => void
  updateProductQuantity: (productId: string, quantity: number) => void
  reset: () => void
}

export const useRequirementStore = create<RequirementState>((set) => ({
  rawInput: '',
  parsedRequirement: null,
  selectedProducts: [],

  setRawInput: (input) => set({ rawInput: input }),
  setParsedRequirement: (data) => set({ parsedRequirement: data }),
  addProduct: (product, quantity) => set((state) => ({
    selectedProducts: [...state.selectedProducts, { ...product, quantity }]
  })),
  removeProduct: (id) => set((state) => ({
    selectedProducts: state.selectedProducts.filter(p => p.id !== id)
  })),
  updateProductQuantity: (id, quantity) => set((state) => ({
    selectedProducts: state.selectedProducts.map(p =>
      p.id === id ? { ...p, quantity } : p
    )
  })),
  reset: () => set({
    rawInput: '',
    parsedRequirement: null,
    selectedProducts: []
  })
}))

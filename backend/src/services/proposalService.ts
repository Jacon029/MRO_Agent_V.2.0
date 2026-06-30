import type { Proposal, ProposalProduct } from '../types/proposal'
import type { SceneType, ProductCategory } from '../types/requirement'
import type { Supplier } from '../types/supplier'
import type { ComplianceStatus } from '../types/compliance'
import { getProductById } from '../db/database'

interface GenerateProposalInput {
  products: { id: string; quantity: number }[]
  scene: SceneType
  requirementId?: string
}

interface ProductDetail {
  id: string
  name: string
  category: ProductCategory
  price: number
  supplier: Supplier
  complianceStatus: ComplianceStatus
}

const getProductDetail = (productId: string): ProductDetail | null => {
  const product = getProductById(productId)
  if (!product) return null

  return {
    id: product.id,
    name: product.name,
    category: product.category,
    price: product.price,
    supplier: product.supplier,
    complianceStatus: product.complianceStatus || 'pass'
  }
}

export const proposalService = {
  generate: (input: GenerateProposalInput): Proposal => {
    const proposalProducts: ProposalProduct[] = []
    let totalAmount = 0
    let passCount = 0

    for (const item of input.products) {
      const productDetail = getProductDetail(item.id)
      if (!productDetail) continue

      const totalPrice = productDetail.price * item.quantity

      proposalProducts.push({
        productId: productDetail.id,
        productName: productDetail.name,
        category: productDetail.category,
        quantity: item.quantity,
        unitPrice: productDetail.price,
        totalPrice,
        supplier: productDetail.supplier,
        complianceStatus: productDetail.complianceStatus
      })

      totalAmount += totalPrice

      if (productDetail.complianceStatus === 'pass') {
        passCount++
      }
    }

    const complianceRate = proposalProducts.length > 0
      ? Math.round((passCount / proposalProducts.length) * 100)
      : 0

    return {
      id: `proposal_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      requirementId: input.requirementId,
      scene: input.scene,
      products: proposalProducts,
      totalAmount,
      complianceRate,
      createdAt: new Date().toISOString()
    }
  }
}
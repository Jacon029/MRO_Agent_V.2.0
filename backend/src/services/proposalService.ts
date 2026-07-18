import type { Proposal, ProposalProduct } from '../types/proposal'
import type { SceneType, ProductCategory } from '../types/requirement'
import type { Supplier } from '../types/supplier'
import type { ComplianceStatus } from '../types/compliance'
import { ProductRepository } from '../repositories/productRepository'
import { ProposalSequenceRepository } from '../repositories/proposalSequenceRepository'
import { getDb } from '../db/database'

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

/**
 * 方案生成服务（步骤 5 重构：改为 class，构造函数注入 ProductRepository + ProposalSequenceRepository）。
 * 通过 Repository 访问 products 表 + proposal_sequences 表；本服务承载方案生成业务语义。
 */
export class ProposalService {
  constructor(
    private productRepo: ProductRepository,
    private proposalSeqRepo: ProposalSequenceRepository
  ) {}

  private getProductDetail(productId: string): ProductDetail | null {
    const product = this.productRepo.getById(productId)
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

  generate(input: GenerateProposalInput): Proposal {
    const proposalProducts: ProposalProduct[] = []
    let totalAmount = 0
    let passCount = 0

    for (const item of input.products) {
      const productDetail = this.getProductDetail(item.id)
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
      id: this.proposalSeqRepo.getNext(),
      requirementId: input.requirementId,
      scene: input.scene,
      products: proposalProducts,
      totalAmount,
      complianceRate,
      createdAt: new Date().toISOString()
    }
  }
}

// 模块级默认实例（步骤 6 将由 ServiceFactory 集中创建）
export const proposalService = new ProposalService(
  new ProductRepository(getDb()),
  new ProposalSequenceRepository(getDb())
)

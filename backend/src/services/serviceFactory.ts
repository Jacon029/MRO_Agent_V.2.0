/**
 * ServiceFactory — 手写 DI（零依赖）
 *
 * 步骤 6（mvp-assessment.md 4.2 节）：集中所有 class-based service 的实例化逻辑，
 * 作为唯一组装点。消费者（routes/tools/tests）改为从此处 import service 实例，
 * 不再从各 service 模块直接 import 模块级默认实例。
 *
 * 设计要点：
 * - 只管 8 个 class-based services；requirementService / pdfService / aiService
 *   是对象字面量（无构造函数 / aiService 为 vi.mock 目标），保持原模块 export。
 * - createServices(db) 接受 db 参数，便于测试注入；模块级默认实例用 getDb()。
 * - 拓扑序组装：Layer 0（无 service 依赖）→ Layer 1（依赖 Layer 0）。
 * - re-export 各 service 实例，消费者只需改 import 路径，不改使用方式。
 */

import type Database from 'better-sqlite3'
import { getDb } from '../db/database'

// Repositories（仅 import 实际使用的）
import { ProductRepository } from '../repositories/productRepository'
import { SceneRepository } from '../repositories/sceneRepository'
import { ComplianceRuleRepository } from '../repositories/complianceRuleRepository'
import { ComplianceCheckLogRepository } from '../repositories/complianceCheckLogRepository'
import { WebSearchCacheRepository } from '../repositories/webSearchCacheRepository'
import { ChatSessionRepository } from '../repositories/chatSessionRepository'
import { ProposalSequenceRepository } from '../repositories/proposalSequenceRepository'

// Services（仅 class-based）
import { WebSearchService } from './webSearchService'
import { SceneService } from './sceneService'
import { AuditService } from './auditService'
import { ProductService } from './productService'
import { ProposalService } from './proposalService'
import { AgentService } from './agentService'
import { PriceComparisonService } from './priceComparisonService'
import { ComplianceService } from './complianceService'

export interface Services {
  webSearchService: WebSearchService
  sceneService: SceneService
  auditService: AuditService
  productService: ProductService
  proposalService: ProposalService
  agentService: AgentService
  priceComparisonService: PriceComparisonService
  complianceService: ComplianceService
}

/**
 * 组装所有 class-based service 实例。
 * @param db better-sqlite3 数据库连接（测试可传入隔离实例）
 */
export function createServices(db: Database.Database): Services {
  // Layer 0：无 service 依赖（仅依赖 Repository）
  const webSearchService = new WebSearchService(new WebSearchCacheRepository(db))
  const sceneService = new SceneService(new SceneRepository(db), new ComplianceRuleRepository(db))
  const auditService = new AuditService(new ComplianceCheckLogRepository(db))
  const productService = new ProductService(new ProductRepository(db))
  const proposalService = new ProposalService(new ProductRepository(db), new ProposalSequenceRepository(db))

  // Layer 1：依赖 Layer 0 service
  const priceComparisonService = new PriceComparisonService(new ProductRepository(db), webSearchService)
  const complianceService = new ComplianceService(sceneService, auditService)

  // Layer 2：依赖 Layer 1 service
  const agentService = new AgentService(new ChatSessionRepository(db), complianceService)

  return {
    webSearchService,
    sceneService,
    auditService,
    productService,
    proposalService,
    agentService,
    priceComparisonService,
    complianceService
  }
}

// 模块级默认实例 + re-export（消费者只需改 import 路径）
const services = createServices(getDb())
export const {
  webSearchService,
  sceneService,
  auditService,
  productService,
  proposalService,
  agentService,
  priceComparisonService,
  complianceService
} = services

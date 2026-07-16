import { Router } from 'express'
import { requirementRoutes } from './requirementRoutes'
import { complianceRoutes } from './complianceRoutes'
import { productRoutes } from './productRoutes'
import { proposalRoutes } from './proposalRoutes'
import { supplierRoutes } from './supplierRoutes'
import { agentRoutes } from './agentRoutes'
import { flowRoutes } from './flowRoutes'
import { priceComparisonRoutes } from './priceComparisonRoutes'

const router = Router()

router.get('/', (req, res) => {
  res.json({ message: 'MRO API' })
})

requirementRoutes(router)
complianceRoutes(router)
productRoutes(router)
proposalRoutes(router)
supplierRoutes(router)
agentRoutes(router)
flowRoutes(router)
priceComparisonRoutes(router)

export default router

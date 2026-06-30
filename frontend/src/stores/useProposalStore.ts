import { create } from 'zustand'
import type { ComplianceResult } from '@/types/compliance'
import type { Proposal } from '@/types/proposal'

interface ProposalState {
  proposal: Proposal | null
  complianceResults: ComplianceResult[]

  setProposal: (proposal: Proposal) => void
  setComplianceResults: (results: ComplianceResult[]) => void
  reset: () => void
}

export const useProposalStore = create<ProposalState>((set) => ({
  proposal: null,
  complianceResults: [],

  setProposal: (proposal) => set({ proposal }),
  setComplianceResults: (results) => set({ complianceResults: results }),
  reset: () => set({ proposal: null, complianceResults: [] })
}))

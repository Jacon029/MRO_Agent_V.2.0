import { create } from 'zustand'

interface AppState {
  currentStep: number
  isLoading: boolean
  error: string | null

  setCurrentStep: (step: number) => void
  setLoading: (loading: boolean) => void
  setError: (error: string | null) => void
  resetApp: () => void
}

export const useAppStore = create<AppState>((set) => ({
  currentStep: 1,
  isLoading: false,
  error: null,

  setCurrentStep: (step) => set({ currentStep: step }),
  setLoading: (loading) => set({ isLoading: loading }),
  setError: (error) => set({ error }),
  resetApp: () => set({ currentStep: 1, isLoading: false, error: null })
}))

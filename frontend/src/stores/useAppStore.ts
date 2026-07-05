import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type ThemeMode = 'light' | 'dark'

interface AppState {
  currentStep: number
  isLoading: boolean
  error: string | null
  theme: ThemeMode

  setCurrentStep: (step: number) => void
  setLoading: (loading: boolean) => void
  setError: (error: string | null) => void
  toggleTheme: () => void
  resetApp: () => void
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      currentStep: 1,
      isLoading: false,
      error: null,
      theme: 'light',

      setCurrentStep: (step) => set({ currentStep: step }),
      setLoading: (loading) => set({ isLoading: loading }),
      setError: (error) => set({ error }),
      toggleTheme: () => set((s) => ({ theme: s.theme === 'light' ? 'dark' : 'light' })),
      resetApp: () => set({ currentStep: 1, isLoading: false, error: null }),
    }),
    {
      name: 'mro-app-state',
      partialize: (state) => ({ theme: state.theme }),
    }
  )
)

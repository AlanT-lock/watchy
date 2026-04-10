import { create } from 'zustand'
import { StreamingProvider } from '../types'

interface OnboardingState {
  selectedGenres: { id: number; name: string }[]
  mediaPreference: 'movie' | 'tv' | 'both' | null
  selectedPlatforms: StreamingProvider[]
  setSelectedGenres: (genres: { id: number; name: string }[]) => void
  setMediaPreference: (pref: 'movie' | 'tv' | 'both') => void
  setSelectedPlatforms: (platforms: StreamingProvider[]) => void
  reset: () => void
}

export const useOnboardingStore = create<OnboardingState>((set) => ({
  selectedGenres: [],
  mediaPreference: null,
  selectedPlatforms: [],
  setSelectedGenres: (genres) => set({ selectedGenres: genres }),
  setMediaPreference: (pref) => set({ mediaPreference: pref }),
  setSelectedPlatforms: (platforms) => set({ selectedPlatforms: platforms }),
  reset: () => set({ selectedGenres: [], mediaPreference: null, selectedPlatforms: [] }),
}))

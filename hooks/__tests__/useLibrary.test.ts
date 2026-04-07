import { renderHook, waitFor } from '@testing-library/react-native'
import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useLibrary } from '../useLibrary'

const mockEntries = [
  { id: '1', user_id: 'u1', tmdb_id: 550, media_type: 'movie', status: 'to_watch', rating: null, review: null, is_public: true, updated_at: '' },
]

jest.mock('../../lib/supabase', () => ({
  supabase: {
    from: jest.fn(() => ({
      select: jest.fn(() => ({
        eq: jest.fn(() => ({
          order: jest.fn().mockResolvedValue({ data: mockEntries, error: null }),
        })),
      })),
      upsert: jest.fn().mockResolvedValue({ error: null }),
      update: jest.fn(() => ({
        eq: jest.fn().mockResolvedValue({ error: null }),
      })),
    })),
  },
}))

jest.mock('../../store/authStore', () => ({
  useAuthStore: () => ({ user: { id: 'u1' } }),
}))

const wrapper = ({ children }: { children: React.ReactNode }) => (
  React.createElement(QueryClientProvider, { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) }, children)
)

describe('useLibrary', () => {
  it('fetches library entries', async () => {
    const { result } = renderHook(() => useLibrary(), { wrapper })
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.entries).toHaveLength(1)
    expect(result.current.entries[0].tmdb_id).toBe(550)
  })

  it('getLibraryEntry returns entry by tmdb_id', async () => {
    const { result } = renderHook(() => useLibrary(), { wrapper })
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.getLibraryEntry(550)).toBeDefined()
    expect(result.current.getLibraryEntry(999)).toBeUndefined()
  })
})

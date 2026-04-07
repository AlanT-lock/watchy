import React from 'react'
import { renderHook, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useSearch } from '../useSearch'

jest.mock('../../lib/tmdb', () => ({
  tmdb: {
    search: jest.fn().mockResolvedValue({
      results: [
        { id: 1, media_type: 'movie', title: 'Inception', poster_path: null, vote_average: 8.8, release_date: '2010-07-16' },
        { id: 2, media_type: 'tv', name: 'Breaking Bad', poster_path: null, vote_average: 9.5, first_air_date: '2008-01-20' },
        { id: 3, media_type: 'person', name: 'Some Person', poster_path: null },
      ]
    }),
  },
}))

const wrapper = ({ children }: { children: React.ReactNode }) =>
  React.createElement(QueryClientProvider, { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) }, children)

describe('useSearch', () => {
  it('returns only movie and tv results (filters out person)', async () => {
    const { result } = renderHook(() => useSearch('inception'), { wrapper })
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.results).toHaveLength(2)
    expect(result.current.results.every(r => r.media_type === 'movie' || r.media_type === 'tv')).toBe(true)
  })

  it('returns empty array for short query (length <= 1)', () => {
    const { result } = renderHook(() => useSearch('i'), { wrapper })
    expect(result.current.results).toHaveLength(0)
    expect(result.current.isLoading).toBe(false)
  })
})

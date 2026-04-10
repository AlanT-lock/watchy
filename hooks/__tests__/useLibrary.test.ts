import { renderHook, waitFor, act } from '@testing-library/react-native'
import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useLibrary } from '../useLibrary'

const mockEntries = [
  {
    id: '1', user_id: 'u1', tmdb_id: 550, media_type: 'movie',
    status: 'to_watch', rating: null, review: null, is_public: true,
    updated_at: '2026-01-01T00:00:00Z', director: null, cast: null, year: null,
  },
]

const mockMovieDetails = {
  title: 'Fight Club',
  poster_path: '/poster.jpg',
  genres: [{ id: 18, name: 'Drame' }],
  release_date: '1999-10-15',
}

const mockCredits = {
  cast: [
    { name: 'Brad Pitt' },
    { name: 'Edward Norton' },
    { name: 'Helena Bonham Carter' },
    { name: 'Meat Loaf' },
  ],
  crew: [
    { name: 'David Fincher', job: 'Director', department: 'Directing' },
    { name: 'John Smith', job: 'Producer', department: 'Production' },
  ],
}

const mockUpsert = jest.fn().mockResolvedValue({ error: null })
const mockInvalidateQueries = jest.fn()

jest.mock('../../lib/supabase', () => ({
  supabase: {
    from: jest.fn(() => ({
      select: jest.fn(() => ({
        eq: jest.fn(() => ({
          order: jest.fn().mockResolvedValue({ data: mockEntries, error: null }),
        })),
      })),
      upsert: mockUpsert,
      update: jest.fn(() => ({
        eq: jest.fn().mockResolvedValue({ error: null }),
      })),
      delete: jest.fn(() => ({
        eq: jest.fn().mockResolvedValue({ error: null }),
      })),
    })),
  },
}))

jest.mock('../../store/authStore', () => ({
  useAuthStore: () => ({ user: { id: 'u1' } }),
}))

jest.mock('../../lib/tmdb', () => ({
  tmdb: {
    getMovie: jest.fn(),
    getTv: jest.fn(),
    getCredits: jest.fn(),
    getDisplayTitle: jest.fn((data: any) => data.title ?? data.name ?? 'Unknown'),
  },
}))

jest.mock('@tanstack/react-query', () => {
  const actual = jest.requireActual('@tanstack/react-query')
  return {
    ...actual,
    useQueryClient: () => ({ invalidateQueries: mockInvalidateQueries, setQueryData: jest.fn() }),
  }
})

const createWrapper = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: qc }, children)
}

describe('useLibrary', () => {
  beforeEach(() => {
    const { tmdb } = require('../../lib/tmdb')
    tmdb.getMovie.mockResolvedValue(mockMovieDetails)
    tmdb.getTv.mockResolvedValue({ name: 'Breaking Bad', poster_path: '/tv.jpg', genres: [], first_air_date: '2008-01-20' })
    tmdb.getCredits.mockResolvedValue(mockCredits)
    mockUpsert.mockClear()
    mockInvalidateQueries.mockClear()
  })

  it('fetches library entries', async () => {
    const { result } = renderHook(() => useLibrary(), { wrapper: createWrapper() })
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.entries).toHaveLength(1)
    expect(result.current.entries[0].tmdb_id).toBe(550)
  })

  it('getLibraryEntry returns entry by tmdb_id', async () => {
    const { result } = renderHook(() => useLibrary(), { wrapper: createWrapper() })
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.getLibraryEntry(550)).toBeDefined()
    expect(result.current.getLibraryEntry(999)).toBeUndefined()
  })

  it('addToLibrary fetches TMDB credits and stores director, cast and year', async () => {
    const { tmdb } = require('../../lib/tmdb')
    const { result } = renderHook(() => useLibrary(), { wrapper: createWrapper() })
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    await act(async () => {
      await result.current.addToLibrary({ tmdb_id: 550, media_type: 'movie', status: 'to_watch' })
    })

    expect(tmdb.getCredits).toHaveBeenCalledWith('movie', 550)
    expect(mockUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        director: 'David Fincher',
        cast: ['Brad Pitt', 'Edward Norton', 'Helena Bonham Carter'],
        year: '1999',
      }),
      expect.any(Object),
    )
  })

  it('addToLibrary invalidates ai_for_you cache', async () => {
    const { result } = renderHook(() => useLibrary(), { wrapper: createWrapper() })
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    await act(async () => {
      await result.current.addToLibrary({ tmdb_id: 550, media_type: 'movie', status: 'to_watch' })
    })

    expect(mockInvalidateQueries).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: ['ai_for_you'] })
    )
  })

  it('updateRating invalidates ai_for_you cache', async () => {
    const { result } = renderHook(() => useLibrary(), { wrapper: createWrapper() })
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    await act(async () => {
      await result.current.updateRating({ id: '1', rating: 5 })
    })

    expect(mockInvalidateQueries).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: ['ai_for_you'] })
    )
  })

  it('deleteEntry invalidates ai_for_you cache', async () => {
    const { result } = renderHook(() => useLibrary(), { wrapper: createWrapper() })
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    await act(async () => {
      await result.current.deleteEntry('1')
    })

    expect(mockInvalidateQueries).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: ['ai_for_you'] })
    )
  })
})

import { renderHook, waitFor } from '@testing-library/react-native'
import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useGroups } from '../useGroups'

const mockGroups = [
  { id: 'g1', name: 'Cinéphiles', owner_id: 'u1', invite_code: 'ABC123', invite_link: 'uuid-link', avatar_url: null, created_at: '' },
]

const mockRaw = [{ group: mockGroups[0] }]

jest.mock('../../lib/supabase', () => ({
  supabase: {
    from: jest.fn(() => ({
      select: jest.fn(() => ({
        eq: jest.fn().mockResolvedValue({ data: mockRaw, error: null }),
      })),
      insert: jest.fn().mockResolvedValue({ data: mockGroups[0], error: null }),
    })),
  },
}))

jest.mock('../../store/authStore', () => ({
  useAuthStore: () => ({ user: { id: 'u1' } }),
}))

const wrapper = ({ children }: { children: React.ReactNode }) =>
  React.createElement(QueryClientProvider, { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) }, children)

describe('useGroups', () => {
  it('returns user groups', async () => {
    const { result } = renderHook(() => useGroups(), { wrapper })
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.groups).toHaveLength(1)
    expect(result.current.groups[0].name).toBe('Cinéphiles')
  })
})

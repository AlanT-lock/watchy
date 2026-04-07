import { useAuthStore } from '../authStore'

jest.mock('../../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: jest.fn().mockResolvedValue({ data: { session: null } }),
      onAuthStateChange: jest.fn().mockReturnValue({ data: { subscription: { unsubscribe: jest.fn() } } }),
      signOut: jest.fn().mockResolvedValue({}),
    },
  },
}))

describe('authStore', () => {
  it('initializes with null session', () => {
    const { session, user } = useAuthStore.getState()
    expect(session).toBeNull()
    expect(user).toBeNull()
  })

  it('setSession updates session and user', () => {
    const mockSession = { user: { id: 'user-123', email: 'test@test.com' } } as any
    useAuthStore.getState().setSession(mockSession)
    expect(useAuthStore.getState().session).toEqual(mockSession)
    expect(useAuthStore.getState().user).toEqual(mockSession.user)
  })
})

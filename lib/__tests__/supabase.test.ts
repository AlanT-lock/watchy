jest.mock('react-native-url-polyfill/auto', () => {})

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}))

import { supabase } from '../supabase'

describe('supabase client', () => {
  it('is initialized', () => {
    expect(supabase).toBeDefined()
    expect(supabase.auth).toBeDefined()
  })
})

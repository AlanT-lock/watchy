import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { Profile, UserMedia } from '../types'

export function useProfile(userId: string) {
  const profileQuery = useQuery({
    queryKey: ['profile', userId],
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).single()
      if (error) throw error
      return data as Profile
    },
  })

  const mediaQuery = useQuery({
    queryKey: ['public_library', userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('user_media')
        .select('*')
        .eq('user_id', userId)
        .eq('is_public', true)
        .order('updated_at', { ascending: false })
      if (error) throw error
      return data as UserMedia[]
    },
  })

  return {
    profile: profileQuery.data,
    publicMedia: mediaQuery.data ?? [],
    isLoading: profileQuery.isLoading || mediaQuery.isLoading,
  }
}

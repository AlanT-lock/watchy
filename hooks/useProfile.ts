import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { Profile, UserMedia, StreamingProvider } from '../types'

export function useProfile(userId: string) {
  const queryClient = useQueryClient()

  const updateProfileMutation = useMutation({
    mutationFn: async (updates: {
      username?: string
      bio?: string
      avatar_url?: string
      streaming_platforms?: StreamingProvider[]
      favorite_genres?: { id: number; name: string }[]
      media_preference?: 'movie' | 'tv' | 'both'
    }) => {
      const { error } = await supabase.from('profiles').update(updates).eq('id', userId)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['profile', userId] }),
  })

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
    updateProfile: updateProfileMutation.mutateAsync,
  }
}

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useAuthStore } from '../store/authStore'
import { Recommendation, MediaType } from '../types'

export function useGroupFeed(groupId: string) {
  const { user } = useAuthStore()
  const queryClient = useQueryClient()

  const { data: recommendations = [], isLoading } = useQuery({
    queryKey: ['group_feed', groupId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('recommendations')
        .select('*, profile:profiles(username, avatar_url)')
        .eq('group_id', groupId)
        .order('created_at', { ascending: false })
        .limit(50)
      if (error) throw error
      return data as (Recommendation & { profile: { username: string; avatar_url: string | null } })[]
    },
  })

  const { data: members = [] } = useQuery({
    queryKey: ['group_members', groupId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('group_members')
        .select('*, profile:profiles(id, username, avatar_url)')
        .eq('group_id', groupId)
      if (error) throw error
      return data
    },
  })

  const recommendMutation = useMutation({
    mutationFn: async (payload: { tmdb_id: number; media_type: MediaType; message?: string }) => {
      if (!user) throw new Error('Not authenticated')
      const { error } = await supabase.from('recommendations').insert({
        group_id: groupId,
        user_id: user.id,
        ...payload,
      })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['group_feed', groupId] }),
  })

  return { recommendations, members, isLoading, recommend: recommendMutation.mutateAsync }
}

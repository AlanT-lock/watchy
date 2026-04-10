import { useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useAuthStore } from '../store/authStore'
import { MediaType } from '../types'
import { tmdb } from '../lib/tmdb'

export interface GroupRecommendation {
  id: string
  group_id: string
  user_id: string
  tmdb_id: number
  media_type: MediaType
  message: string | null
  created_at: string
  title: string | null
  poster_path: string | null
  vote_average: number | null
  profile: { id: string; username: string; avatar_url: string | null } | null
}

export interface GroupMemberWithProfile {
  group_id: string
  user_id: string
  role: 'admin' | 'member'
  joined_at: string
  profile: { id: string; username: string; avatar_url: string | null } | null
}

export function useGroupFeed(groupId: string) {
  const { user } = useAuthStore()
  const queryClient = useQueryClient()

  const { data: recommendations = [], isLoading } = useQuery({
    queryKey: ['group_feed', groupId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('recommendations')
        .select('*, profile:profiles(id, username, avatar_url)')
        .eq('group_id', groupId)
        .order('created_at', { ascending: false })
        .limit(100)
      if (error) throw error
      return data as GroupRecommendation[]
    },
    enabled: !!groupId,
  })

  const { data: members = [] } = useQuery({
    queryKey: ['group_members', groupId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('group_members')
        .select('*, profile:profiles(id, username, avatar_url)')
        .eq('group_id', groupId)
        .order('joined_at', { ascending: true })
      if (error) throw error
      return data as GroupMemberWithProfile[]
    },
    enabled: !!groupId,
  })

  const recommendMutation = useMutation({
    mutationFn: async (payload: {
      tmdb_id: number
      media_type: MediaType
      message?: string
      title?: string
      poster_path?: string | null
      vote_average?: number | null
    }) => {
      if (!user) throw new Error('Not authenticated')

      // Fetch TMDB metadata if not provided
      let title = payload.title ?? null
      let poster_path = payload.poster_path ?? null
      let vote_average = payload.vote_average ?? null

      if (!title) {
        try {
          const data = payload.media_type === 'movie'
            ? await tmdb.getMovie(payload.tmdb_id)
            : await tmdb.getTv(payload.tmdb_id)
          title = tmdb.getDisplayTitle(data)
          poster_path = data.poster_path ?? null
          vote_average = data.vote_average ?? null
        } catch {}
      }

      const { error } = await supabase.from('recommendations').insert({
        group_id: groupId,
        user_id: user.id,
        tmdb_id: payload.tmdb_id,
        media_type: payload.media_type,
        message: payload.message ?? null,
        title,
        poster_path,
        vote_average,
      })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['group_feed', groupId] }),
  })

  // Realtime — rafraîchit automatiquement quand une reco est ajoutée
  useEffect(() => {
    if (!groupId) return

    const channel = supabase
      .channel(`group_feed_${groupId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'recommendations', filter: `group_id=eq.${groupId}` },
        () => queryClient.invalidateQueries({ queryKey: ['group_feed', groupId] })
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'group_members', filter: `group_id=eq.${groupId}` },
        () => queryClient.invalidateQueries({ queryKey: ['group_members', groupId] })
      )
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [groupId, queryClient])

  return {
    recommendations,
    members,
    isLoading,
    recommend: recommendMutation.mutateAsync,
    isRecommending: recommendMutation.isPending,
  }
}

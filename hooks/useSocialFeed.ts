import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useAuthStore } from '../store/authStore'

export interface ActivityItem {
  key:        string
  userId:     string
  username:   string
  avatarUrl:  string | null
  title:      string
  posterPath: string | null
  mediaType:  'movie' | 'tv'
  rating:     number | null
  updatedAt:  string
}

export function useSocialFeed() {
  const { user } = useAuthStore()

  return useQuery({
    queryKey: ['social_feed'],
    queryFn: async () => {
      // Activité des 7 derniers jours, hors utilisateur courant
      const since = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString()

      const { data: mediaRows, error: mediaError } = await supabase
        .from('user_media')
        .select('id, user_id, title, poster_path, media_type, rating, updated_at')
        .neq('user_id', user?.id ?? '')
        .gte('updated_at', since)
        .order('updated_at', { ascending: false })
        .limit(30)

      if (mediaError) throw mediaError
      if (!mediaRows || mediaRows.length === 0) return []

      // Récupère les profils associés
      const userIds = [...new Set(mediaRows.map((r) => r.user_id))]
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, username, avatar_url')
        .in('id', userIds)

      const profileMap: Record<string, { username: string; avatar_url: string | null }> = {}
      for (const p of profiles ?? []) {
        profileMap[p.id] = { username: p.username, avatar_url: p.avatar_url }
      }

      return mediaRows
        .filter((r) => profileMap[r.user_id] && r.title)
        .map((r) => ({
          key:        r.id,
          userId:     r.user_id,
          username:   profileMap[r.user_id].username,
          avatarUrl:  profileMap[r.user_id].avatar_url,
          title:      r.title ?? '',
          posterPath: r.poster_path,
          mediaType:  r.media_type as 'movie' | 'tv',
          rating:     r.rating,
          updatedAt:  r.updated_at,
        })) as ActivityItem[]
    },
    staleTime: 5 * 60 * 1000,
  })
}

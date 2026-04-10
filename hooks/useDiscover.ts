import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useAuthStore } from '../store/authStore'

export interface DiscoverProfile {
  id:              string
  username:        string
  avatar_url:      string | null
  bio:             string | null
  is_verified:     boolean
  favorite_genres: { id: number; name: string }[]
  media_count:     number
  last_activity:   {
    title:       string | null
    poster_path: string | null
    media_type:  'movie' | 'tv'
    rating:      number | null
    updated_at:  string
  } | null
  compatibility:   number  // % de genres en commun avec l'utilisateur courant
}

export function useDiscover(query: string, myGenres: string[] = []) {
  const { user } = useAuthStore()

  return useQuery({
    queryKey: ['discover', query, myGenres.join(',')],
    queryFn: async () => {
      // 1. Profils
      let q = supabase
        .from('profiles')
        .select('id, username, avatar_url, bio, is_verified, favorite_genres')
        .neq('id', user?.id ?? '')
        .limit(50)

      if (query.length > 1) {
        q = q.ilike('username', `%${query}%`)
      } else {
        q = q.order('is_verified', { ascending: false }).order('username', { ascending: true })
      }

      const { data: profiles, error } = await q
      if (error) throw error
      if (!profiles || profiles.length === 0) return []

      const profileIds = profiles.map((p) => p.id)

      // 2. Dernière activité + nombre de médias par profil
      const { data: mediaRows } = await supabase
        .from('user_media')
        .select('user_id, title, poster_path, media_type, rating, updated_at')
        .in('user_id', profileIds)
        .order('updated_at', { ascending: false })
        .limit(profileIds.length * 3)

      // Dernière activité et compteur par user_id
      const lastByUser: Record<string, DiscoverProfile['last_activity']> = {}
      const countByUser: Record<string, number> = {}
      for (const row of mediaRows ?? []) {
        if (!lastByUser[row.user_id]) {
          lastByUser[row.user_id] = {
            title:       row.title,
            poster_path: row.poster_path,
            media_type:  row.media_type,
            rating:      row.rating,
            updated_at:  row.updated_at,
          }
        }
        countByUser[row.user_id] = (countByUser[row.user_id] ?? 0) + 1
      }

      // 3. Calcul de compatibilité (genres en commun)
      return profiles.map((p) => {
        const theirGenres = ((p.favorite_genres as { id: number; name: string }[] | null) ?? []).map((g) => g.name)
        const common = myGenres.filter((g) => theirGenres.includes(g)).length
        const compatibility = myGenres.length && theirGenres.length
          ? Math.round((common / Math.max(myGenres.length, theirGenres.length)) * 100)
          : 0

        return {
          id:              p.id,
          username:        p.username,
          avatar_url:      p.avatar_url,
          bio:             p.bio,
          is_verified:     p.is_verified ?? false,
          favorite_genres: (p.favorite_genres as { id: number; name: string }[] | null) ?? [],
          media_count:     countByUser[p.id] ?? 0,
          last_activity:   lastByUser[p.id] ?? null,
          compatibility,
        } as DiscoverProfile
      })
    },
    staleTime: 5 * 60 * 1000,
  })
}

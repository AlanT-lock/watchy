// hooks/useSwipeFeed.ts
import { useState, useEffect } from 'react'
import * as SecureStore from 'expo-secure-store'
import { supabase } from '../lib/supabase'
import { useAuthStore } from '../store/authStore'
import { useProfile } from './useProfile'
import { tmdb } from '../lib/tmdb'
import { AIFilm } from './useAIRecommendations'

export interface SwipeItem {
  tmdbId:      number
  title:       string
  posterPath:  string | null
  mediaType:   'movie' | 'tv'
  year:        string
  voteAverage: number
}

// Shuffle array without modifying the original
function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function toSwipeItem(r: any, type: 'movie' | 'tv'): SwipeItem {
  return {
    tmdbId:      r.id,
    title:       r.title ?? r.name ?? '',
    posterPath:  r.poster_path ?? null,
    mediaType:   type,
    year:        (r.release_date ?? r.first_air_date ?? '').slice(0, 4),
    voteAverage: r.vote_average ?? 0,
  }
}

export function useSwipeFeed() {
  const { user }    = useAuthStore()
  const { profile } = useProfile(user?.id ?? '')
  const [items, setItems]         = useState<SwipeItem[]>([])
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    if (!user || !profile) {
      setIsLoading(false)
      return
    }
    let cancelled = false

    async function load() {
      setIsLoading(true)
      try {
        const genreIds = (
          (profile?.favorite_genres as { id: number; name: string }[] | null) ?? []
        ).map((g) => g.id)

        // 1 & 2. Both library queries in parallel
        const [{ data: existing }, { data: ratedFilms }] = await Promise.all([
          supabase
            .from('user_media')
            .select('tmdb_id, media_type, status, rejected_until')
            .eq('user_id', user!.id),
          supabase
            .from('user_media')
            .select('tmdb_id, media_type')
            .eq('user_id', user!.id)
            .eq('status', 'done')
            .not('rating', 'is', null)
            .order('rating', { ascending: false })
            .limit(3),
        ])

        const now = new Date().toISOString()
        const existingIds = new Set(
          (existing ?? [])
            .filter((e: any) =>
              e.status !== 'rejected' || e.rejected_until === null || new Date(e.rejected_until) > new Date(now)
            )
            .map((e: any) => `${e.media_type}-${e.tmdb_id}`)
        )

        // 3. TMDB fetches in parallel
        const [movies1, movies2, tv1, tv2, trending] = await Promise.all([
          tmdb.discoverMovies(genreIds, 1),
          tmdb.discoverMovies(genreIds, 2),
          tmdb.discoverTv(genreIds, 1),
          tmdb.discoverTv(genreIds, 2),
          tmdb.getTrending('all'),
        ])

        // 4. Similar films to the user's top rated
        const similarResults = await Promise.all(
          (ratedFilms ?? []).map((f: any) =>
            tmdb.getSimilar(f.media_type as 'movie' | 'tv', f.tmdb_id)
          )
        )
        const similarRaw = similarResults.flatMap((r) => r.results)

        // 5. AI cache from SecureStore
        let aiItems: AIFilm[] = []
        try {
          const raw = await SecureStore.getItemAsync(`ai_reco_v1_${user!.id}`)
          if (raw) {
            const parsed = JSON.parse(raw) as { date: string; results: AIFilm[] }
            const today = new Date().toISOString().slice(0, 10)
            if (parsed.date === today) {
              aiItems = parsed.results ?? []
            }
          }
        } catch { /* ignore */ }

        // 6. Normalize all to SwipeItem
        const allItems: SwipeItem[] = [
          ...movies1.results.map((r: any) => toSwipeItem(r, 'movie')),
          ...movies2.results.map((r: any) => toSwipeItem(r, 'movie')),
          ...tv1.results.map((r: any) => toSwipeItem(r, 'tv')),
          ...tv2.results.map((r: any) => toSwipeItem(r, 'tv')),
          ...similarRaw.map((r: any) =>
            toSwipeItem(r, r.first_air_date !== undefined ? 'tv' : 'movie')
          ),
          ...trending.results.map((r: any) =>
            toSwipeItem(r, r.media_type === 'tv' ? 'tv' : 'movie')
          ),
          ...aiItems.map((f): SwipeItem => ({
            tmdbId:      f.id,
            title:       f.title,
            posterPath:  f.poster_path,
            mediaType:   f.media_type,
            year:        f.year ?? '',
            voteAverage: f.vote_average,
          })),
        ]

        // 7. Deduplicate by (mediaType, tmdbId) and filter existing library entries
        const seen = new Set<string>()
        const feed: SwipeItem[] = []
        for (const item of allItems) {
          const key = `${item.mediaType}-${item.tmdbId}`
          if (!seen.has(key) && !existingIds.has(key) && item.title) {
            seen.add(key)
            feed.push(item)
          }
        }

        if (!cancelled) setItems(shuffle(feed))
      } catch (e) {
        if (!cancelled) console.error('[useSwipeFeed]', e)
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    load()
    return () => { cancelled = true }
  }, [user?.id, profile?.id])

  return { items, isLoading }
}

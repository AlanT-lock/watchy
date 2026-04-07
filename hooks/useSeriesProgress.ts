import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { tmdb } from '../lib/tmdb'
import { TvProgress } from '../types'

export function useSeriesProgress(tmdbId: number, userMediaId: string) {
  const queryClient = useQueryClient()

  const { data: progress = [] } = useQuery({
    queryKey: ['tv_progress', userMediaId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('tv_progress')
        .select('*')
        .eq('user_media_id', userMediaId)
      if (error) throw error
      return data as TvProgress[]
    },
    enabled: !!userMediaId,
  })

  const { data: tvDetails } = useQuery({
    queryKey: ['tv_seasons', tmdbId],
    queryFn: () => tmdb.getTv(tmdbId),
    staleTime: 30 * 60_000,
    enabled: !!tmdbId,
  })

  const markEpisodeMutation = useMutation({
    mutationFn: async ({ season, episode, watched }: { season: number; episode: number; watched: boolean }) => {
      if (watched) {
        const { error } = await supabase.from('tv_progress').upsert({
          user_media_id: userMediaId,
          season_number: season,
          episode_number: episode,
          watched_at: new Date().toISOString(),
        }, { onConflict: 'user_media_id,season_number,episode_number' })
        if (error) throw error
      } else {
        const { error } = await supabase
          .from('tv_progress')
          .delete()
          .eq('user_media_id', userMediaId)
          .eq('season_number', season)
          .eq('episode_number', episode)
        if (error) throw error
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tv_progress', userMediaId] }),
  })

  const markSeasonMutation = useMutation({
    mutationFn: async ({ season, episodeCount, watched }: { season: number; episodeCount: number; watched: boolean }) => {
      if (watched) {
        const rows = Array.from({ length: episodeCount }, (_, i) => ({
          user_media_id: userMediaId,
          season_number: season,
          episode_number: i + 1,
          watched_at: new Date().toISOString(),
        }))
        const { error } = await supabase.from('tv_progress').upsert(rows, {
          onConflict: 'user_media_id,season_number,episode_number',
        })
        if (error) throw error
      } else {
        const { error } = await supabase
          .from('tv_progress')
          .delete()
          .eq('user_media_id', userMediaId)
          .eq('season_number', season)
        if (error) throw error
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tv_progress', userMediaId] }),
  })

  const isEpisodeWatched = (season: number, episode: number) =>
    progress.some((p) => p.season_number === season && p.episode_number === episode)

  const getNextEpisode = (): { season: number; episode: number } | null => {
    if (!tvDetails?.seasons) return null
    const seasons = tvDetails.seasons.filter((s: any) => s.season_number > 0)
    for (const s of seasons) {
      for (let e = 1; e <= s.episode_count; e++) {
        if (!isEpisodeWatched(s.season_number, e)) {
          return { season: s.season_number, episode: e }
        }
      }
    }
    return null
  }

  return {
    progress,
    tvDetails,
    isEpisodeWatched,
    markEpisode: markEpisodeMutation.mutateAsync,
    markSeason: markSeasonMutation.mutateAsync,
    getNextEpisode,
  }
}

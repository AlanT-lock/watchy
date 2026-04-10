import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useAuthStore } from '../store/authStore'
import { UserMedia, MediaType, MediaStatus } from '../types'
import { tmdb } from '../lib/tmdb'

export function useLibrary() {
  const { user } = useAuthStore()
  const queryClient = useQueryClient()

  const { data: entries = [], isLoading } = useQuery({
    queryKey: ['library', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('user_media')
        .select('*')
        .eq('user_id', user!.id)
        .order('updated_at', { ascending: false })
      if (error) throw error
      return data as UserMedia[]
    },
    enabled: !!user,
  })

  const addMutation = useMutation({
    mutationFn: async (payload: {
      tmdb_id: number
      media_type: MediaType
      status: MediaStatus
      title?: string
      poster_path?: string | null
      genres?: { id: number; name: string }[]
    }) => {
      let { title, poster_path, genres } = payload
      let director: string | null = null
      let cast: string[] | null = null
      let year: string | null = null

      let detailResult: any = null
      let creditsResult: any = null

      try {
        const [d, c] = await Promise.all([
          payload.media_type === 'movie'
            ? tmdb.getMovie(payload.tmdb_id)
            : tmdb.getTv(payload.tmdb_id),
          tmdb.getCredits(payload.media_type, payload.tmdb_id),
        ])
        detailResult  = d
        creditsResult = c
      } catch { /* ignore */ }

      if (detailResult) {
        title       = title ?? tmdb.getDisplayTitle(detailResult)
        poster_path = poster_path ?? detailResult.poster_path ?? null
        genres      = genres ?? detailResult.genres ?? []
        const dateStr: string = detailResult.release_date ?? detailResult.first_air_date ?? ''
        year = dateStr ? dateStr.slice(0, 4) : null
      }

      if (creditsResult) {
        if (payload.media_type === 'movie') {
          const dirEntry = creditsResult.crew?.find((c: any) => c.job === 'Director')
          director = dirEntry?.name ?? null
        } else {
          director = detailResult?.created_by?.[0]?.name
            ?? creditsResult.crew?.find((c: any) => c.department === 'Directing')?.name
            ?? null
        }
        cast = creditsResult.cast?.slice(0, 3).map((c: any) => c.name as string) ?? null
      }

      const { error } = await supabase.from('user_media').upsert({
        user_id: user!.id,
        ...payload,
        title,
        poster_path,
        genres,
        director,
        cast,
        year,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id,tmdb_id' })
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['library', user?.id] })
    },
  })

  const updateStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: MediaStatus }) => {
      const { error } = await supabase
        .from('user_media')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['library', user?.id] }),
  })

  const updateRatingMutation = useMutation({
    mutationFn: async ({ id, rating, review }: { id: string; rating: number; review?: string }) => {
      const { error } = await supabase
        .from('user_media')
        .update({ rating, review, updated_at: new Date().toISOString() })
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['library', user?.id] })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('user_media')
        .delete()
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['library', user?.id] })
    },
  })

  const getLibraryEntry = (tmdbId: number) => entries.find((e) => e.tmdb_id === tmdbId)

  return {
    entries,
    isLoading,
    addToLibrary:  addMutation.mutateAsync,
    updateStatus:  updateStatusMutation.mutateAsync,
    updateRating:  updateRatingMutation.mutateAsync,
    deleteEntry:   deleteMutation.mutateAsync,
    getLibraryEntry,
  }
}

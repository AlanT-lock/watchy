import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useAuthStore } from '../store/authStore'
import { UserMedia, MediaType, MediaStatus } from '../types'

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
      const { error } = await supabase.from('user_media').upsert({
        user_id: user!.id,
        ...payload,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id,tmdb_id' })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['library', user?.id] }),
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
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['library', user?.id] }),
  })

  const getLibraryEntry = (tmdbId: number) => entries.find((e) => e.tmdb_id === tmdbId)

  return {
    entries,
    isLoading,
    addToLibrary: addMutation.mutateAsync,
    updateStatus: updateStatusMutation.mutateAsync,
    updateRating: updateRatingMutation.mutateAsync,
    getLibraryEntry,
  }
}

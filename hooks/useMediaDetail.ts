import { useQuery } from '@tanstack/react-query'
import { tmdb } from '../lib/tmdb'
import { MediaType } from '../types'

export function useMediaDetail(id: number, type: MediaType) {
  return useQuery({
    queryKey: ['media', type, id],
    queryFn: () => type === 'movie' ? tmdb.getMovie(id) : tmdb.getTv(id),
    staleTime: 10 * 60_000,
    enabled: !!id,
  })
}

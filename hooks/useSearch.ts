import { useQuery } from '@tanstack/react-query'
import { tmdb } from '../lib/tmdb'
import { TmdbSearchResult } from '../types'

export function useSearch(query: string) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['search', query],
    queryFn: () => tmdb.search(query),
    enabled: query.length > 1,
    staleTime: 60_000,
  })

  const results: TmdbSearchResult[] = (data?.results ?? []).filter(
    (r: any) => r.media_type === 'movie' || r.media_type === 'tv'
  )

  return { results, isLoading, error }
}

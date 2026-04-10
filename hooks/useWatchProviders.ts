import { useQuery } from '@tanstack/react-query'
import { tmdb } from '../lib/tmdb'
import { StreamingProvider } from '../types'

export function useWatchProviders(type: 'movie' | 'tv', id: number) {
  return useQuery({
    queryKey: ['watch_providers', type, id],
    queryFn: async () => {
      const { results } = await tmdb.getWatchProviders(type, id)
      const fr = results['FR']
      if (!fr) return []
      // flatrate = streaming inclus dans l'abo (Netflix, Disney+, etc.)
      const providers: StreamingProvider[] = (fr.flatrate ?? []).map((p: any) => ({
        provider_id: p.provider_id,
        provider_name: p.provider_name,
        logo_path: p.logo_path,
      }))
      return providers
    },
    staleTime: 60 * 60 * 1000,
  })
}

const BASE_URL = 'https://api.themoviedb.org/3'
const IMAGE_BASE = 'https://image.tmdb.org/t/p'
const API_KEY = process.env.EXPO_PUBLIC_TMDB_API_KEY!

async function request<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const url = new URL(`${BASE_URL}${path}`)
  url.searchParams.set('api_key', API_KEY)
  url.searchParams.set('language', 'fr-FR')
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v))
  const res = await fetch(url.toString())
  if (!res.ok) throw new Error(`TMDB error: ${res.status}`)
  return res.json()
}

export const tmdb = {
  getPosterUrl: (path: string | null): string | null =>
    path ? `${IMAGE_BASE}/w500${path}` : null,

  getBackdropUrl: (path: string | null): string | null =>
    path ? `${IMAGE_BASE}/w1280${path}` : null,

  getDisplayTitle: (item: { title?: string; name?: string }): string =>
    item.title ?? item.name ?? 'Titre inconnu',

  search: (query: string) =>
    request<{ results: any[] }>('/search/multi', { query, include_adult: 'false' }),

  getMovie: (id: number) =>
    request<any>(`/movie/${id}`),

  getTv: (id: number) =>
    request<any>(`/tv/${id}`),

  getTvSeason: (tvId: number, seasonNumber: number) =>
    request<any>(`/tv/${tvId}/season/${seasonNumber}`),
}

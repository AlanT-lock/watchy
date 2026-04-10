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

  getMovieGenres: () =>
    request<{ genres: { id: number; name: string }[] }>('/genre/movie/list'),

  getTvGenres: () =>
    request<{ genres: { id: number; name: string }[] }>('/genre/tv/list'),

  discoverMovies: (genreIds: number[], page = 1, extra: Record<string, string> = {}) => {
    const params: Record<string, string> = {
      sort_by: 'popularity.desc',
      'vote_count.gte': '200',
      'vote_average.gte': '6',
      page: String(page),
      ...extra,
    }
    if (genreIds.length > 0) params.with_genres = genreIds.join('|')
    return request<{ results: any[] }>('/discover/movie', params)
  },

  discoverTv: (genreIds: number[], page = 1, extra: Record<string, string> = {}) => {
    const params: Record<string, string> = {
      sort_by: 'popularity.desc',
      'vote_count.gte': '100',
      'vote_average.gte': '6',
      page: String(page),
      ...extra,
    }
    if (genreIds.length > 0) params.with_genres = genreIds.join('|')
    return request<{ results: any[] }>('/discover/tv', params)
  },

  getTrending: (type: 'movie' | 'tv' | 'all' = 'all') =>
    request<{ results: any[] }>(`/trending/${type}/week`),

  getSimilar: (type: 'movie' | 'tv', id: number) =>
    request<{ results: any[] }>(`/${type}/${id}/recommendations`),

  getAvailableProviders: (type: 'movie' | 'tv') =>
    request<{ results: any[] }>(`/watch/providers/${type}`, { watch_region: 'FR' }),

  getWatchProviders: (type: 'movie' | 'tv', id: number) =>
    request<{ results: Record<string, any> }>(`/${type}/${id}/watch/providers`),

  getCredits: (type: 'movie' | 'tv', id: number) =>
    request<{ cast: any[]; crew: any[] }>(`/${type}/${id}/credits`),

  // TMDB's own recommendation engine (cast + crew + keywords + genres)
  getRecommendations: (type: 'movie' | 'tv', id: number) =>
    request<{ results: any[] }>(`/${type}/${id}/recommendations`),

  // Thematic keywords for a film/series
  getKeywords: async (type: 'movie' | 'tv', id: number): Promise<{ id: number; name: string }[]> => {
    const data = await request<any>(`/${type}/${id}/keywords`)
    // Movies → data.keywords, TV → data.results
    return (data.keywords ?? data.results ?? []) as { id: number; name: string }[]
  },

  getTrendingMovies: (page = 1) =>
    request<{ results: any[] }>('/trending/movie/week', { page: String(page) }),

  getTrendingTv: (page = 1) =>
    request<{ results: any[] }>('/trending/tv/week', { page: String(page) }),

  getProviderLogoUrl: (logoPath: string) =>
    `${IMAGE_BASE}/original${logoPath}`,
}

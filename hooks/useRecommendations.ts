import { useState, useCallback } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { tmdb } from '../lib/tmdb'
import { useLibrary } from './useLibrary'
import { useProfile } from './useProfile'
import { useAuthStore } from '../store/authStore'
import { StreamingProvider } from '../types'

export interface RecoItem {
  id: number
  title: string
  poster_path: string | null
  media_type: 'movie' | 'tv'
  vote_average: number
}

function normalize(item: any, media_type: 'movie' | 'tv'): RecoItem {
  return {
    id: item.id,
    title: item.title ?? item.name ?? 'Titre inconnu',
    poster_path: item.poster_path ?? null,
    media_type: item.media_type ?? media_type,
    vote_average: item.vote_average ?? 0,
  }
}

function randomPage(): number {
  return Math.floor(Math.random() * 5) + 1
}

export function useRecommendations() {
  const { user }    = useAuthStore()
  const { entries } = useLibrary()
  const { profile } = useProfile(user?.id ?? '')
  const queryClient = useQueryClient()

  const [page, setPage] = useState(1)

  const libraryIds = new Set(entries.map((e) => e.tmdb_id))

  const genres    = (profile?.favorite_genres as { id: number; name: string }[] | null) ?? []
  const genreIds  = genres.map((g) => g.id)
  const pref      = profile?.media_preference ?? 'both'

  const platforms    = (profile?.streaming_platforms as StreamingProvider[] | null) ?? []
  const providerIds  = platforms.map((p) => p.provider_id)
  const hasPlatforms = providerIds.length > 0

  const platformParams = hasPlatforms
    ? { with_watch_providers: providerIds.join('|'), watch_region: 'FR' }
    : {}

  // ── Sélection de 3-4 films "done" pour les recos similaires ────────────────
  // Rotation basée sur `page` : change à chaque pull-to-refresh (ou toutes les 10 min)
  const doneEntries = entries.filter((e) => e.status === 'done')
  const selectedFilms = (() => {
    if (doneEntries.length === 0) return []
    const offset = (page - 1) % doneEntries.length
    const rotated = [...doneEntries.slice(offset), ...doneEntries.slice(0, offset)]
    return rotated.slice(0, 4)
  })()

  // ── "Pour toi" — discover par genres favoris + plateformes ──────────────────
  // Le genre-discover est le bon outil ici : on ne cherche pas un film précis
  // mais un catalogue large filtré par goûts de l'utilisateur.
  const forYouQuery = useQuery({
    queryKey: ['reco_for_you', genreIds, pref, providerIds, page],
    queryFn: async () => {
      if (genreIds.length === 0) return []
      const [movies, tv] = await Promise.all([
        pref !== 'tv'
          ? tmdb.discoverMovies(genreIds, page, platformParams)
          : Promise.resolve({ results: [] }),
        pref !== 'movie'
          ? tmdb.discoverTv(genreIds, page, platformParams)
          : Promise.resolve({ results: [] }),
      ])
      return [
        ...movies.results.map((r) => normalize(r, 'movie')),
        ...tv.results.map((r) => normalize(r, 'tv')),
      ]
    },
    enabled: genreIds.length > 0,
    staleTime: 10 * 60 * 1000,
  })

  // ── "Parce que tu as regardé" — recos de 3-4 films, résultats mélangés ──────
  // Pour chaque film sélectionné :
  //   1. Mots-clés TMDB → discover filtré par mots-clés + plateformes
  //   2. Fallback : /recommendations TMDB (cast+crew+genres)
  // Les résultats sont entrelacés (un film de chaque source à tour de rôle).
  const similarQuery = useQuery({
    queryKey: ['reco_similar', selectedFilms.map((f) => f.tmdb_id), providerIds, page],
    queryFn: async () => {
      if (selectedFilms.length === 0) return { items: [], titles: [] }

      const perFilm = await Promise.all(
        selectedFilms.map(async (film) => {
          const keywords  = await tmdb.getKeywords(film.media_type, film.tmdb_id)
          const keywordIds = keywords.slice(0, 6).map((k: any) => k.id)

          if (keywordIds.length > 0) {
            const extra: Record<string, string> = {
              with_keywords:    keywordIds.join('|'),
              sort_by:          'vote_average.desc',
              'vote_count.gte': '80',
              ...platformParams,
            }
            const { results } = film.media_type === 'movie'
              ? await tmdb.discoverMovies([], 1, extra)
              : await tmdb.discoverTv([], 1, extra)
            const filtered = results.filter((r: any) => r.id !== film.tmdb_id)
            if (filtered.length >= 3) {
              return filtered.slice(0, 8).map((r: any) => normalize(r, film.media_type))
            }
          }

          // Fallback — algo TMDB /recommendations
          const { results } = await tmdb.getRecommendations(film.media_type, film.tmdb_id)
          return results
            .filter((r: any) => r.id !== film.tmdb_id)
            .slice(0, 8)
            .map((r: any) => normalize(r, film.media_type))
        }),
      )

      // Entrelacement : 1 résultat de chaque film à tour de rôle
      const maxLen = Math.max(...perFilm.map((r) => r.length))
      const interleaved: RecoItem[] = []
      for (let i = 0; i < maxLen; i++) {
        for (const filmResults of perFilm) {
          if (filmResults[i]) interleaved.push(filmResults[i])
        }
      }

      return {
        items:  interleaved,
        titles: selectedFilms.map((f) => f.title).filter(Boolean) as string[],
      }
    },
    enabled: selectedFilms.length > 0,
    staleTime: 10 * 60 * 1000,
  })

  // ── Tendances — vrai trending hebdo TMDB ────────────────────────────────────
  // /trending/week utilise les pics de recherche + visionnage réels, pas juste
  // popularity.desc. Filtre plateforme via discover post-processing :
  // trending ne supporte pas with_watch_providers donc on croise avec discover.
  const trendingQuery = useQuery({
    queryKey: ['reco_trending', pref, providerIds, page],
    queryFn: async () => {
      // Si plateformes définies : discover récent trié par popularité + filtre
      // (trending ne supporte pas with_watch_providers)
      if (hasPlatforms) {
        const recentMovie = { 'primary_release_date.gte': '2021-01-01', ...platformParams }
        const recentTv    = { 'first_air_date.gte': '2021-01-01', ...platformParams }
        const [movies, tv] = await Promise.all([
          pref !== 'tv'
            ? tmdb.discoverMovies([], page, {
                sort_by: 'popularity.desc',
                'vote_count.gte': '200',
                'vote_average.gte': '6',
                ...recentMovie,
              })
            : Promise.resolve({ results: [] }),
          pref !== 'movie'
            ? tmdb.discoverTv([], page, {
                sort_by: 'popularity.desc',
                'vote_count.gte': '100',
                'vote_average.gte': '6',
                ...recentTv,
              })
            : Promise.resolve({ results: [] }),
        ])
        return [
          ...movies.results.map((r) => normalize(r, 'movie')),
          ...tv.results.map((r) => normalize(r, 'tv')),
        ]
      }

      // Sans filtre plateforme : vrai trending TMDB
      const [movies, tv] = await Promise.all([
        pref !== 'tv'
          ? tmdb.getTrendingMovies(page)
          : Promise.resolve({ results: [] }),
        pref !== 'movie'
          ? tmdb.getTrendingTv(page)
          : Promise.resolve({ results: [] }),
      ])
      return [
        ...movies.results.map((r) => normalize(r, 'movie')),
        ...tv.results.map((r) => normalize(r, 'tv')),
      ]
    },
    staleTime: 10 * 60 * 1000,
  })

  // ── Films courts — durée ≤ 90 min ────────────────────────────────────────────
  // with_runtime.lte=90 + gte=60 pour exclure courts-métrages et durées non renseignées
  const shortMoviesQuery = useQuery({
    queryKey: ['reco_short_movies', providerIds, page],
    queryFn: async () => {
      if (pref === 'tv') return []
      const { results } = await tmdb.discoverMovies([], page, {
        'with_runtime.lte': '90',
        'with_runtime.gte': '60',
        sort_by:            'vote_average.desc',
        'vote_count.gte':   '300',
        'vote_average.gte': '6.5',
        ...platformParams,
      })
      return results.map((r: any) => normalize(r, 'movie'))
    },
    staleTime: 10 * 60 * 1000,
  })

  const filterLibrary = (items: RecoItem[]) =>
    items.filter((r) => !libraryIds.has(r.id)).slice(0, 20)

  const refresh = useCallback(async () => {
    const newPage = randomPage()
    setPage(newPage)
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['reco_for_you'] }),
      queryClient.invalidateQueries({ queryKey: ['reco_trending'] }),
      queryClient.invalidateQueries({ queryKey: ['reco_similar'] }),
      queryClient.invalidateQueries({ queryKey: ['reco_short_movies'] }),
      queryClient.invalidateQueries({ queryKey: ['library'] }),
    ])
  }, [queryClient])

  return {
    forYou:           filterLibrary(forYouQuery.data ?? []),
    forYouLoading:    forYouQuery.isLoading,
    similar:          filterLibrary(similarQuery.data?.items ?? []),
    similarLoading:   similarQuery.isLoading,
    similarTitles:    similarQuery.data?.titles ?? [],
    trending:         filterLibrary(trendingQuery.data ?? []),
    trendingLoading:  trendingQuery.isLoading,
    shortMovies:      filterLibrary(shortMoviesQuery.data ?? []),
    shortMoviesLoading: shortMoviesQuery.isLoading,
    hasPlatforms,
    platforms,
    refresh,
    isRefreshing: forYouQuery.isFetching || trendingQuery.isFetching,
  }
}

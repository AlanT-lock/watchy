# AI Recommendations Algorithm — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remplacer le prompt basique de l'edge function `ai-recommendations` par un algorithme personnalisé basé sur un fingerprint de goût calculé, un système anti-répétition à 90 jours et une diversification dynamique par seed aléatoire.

**Architecture:** L'edge function Supabase calcule un fingerprint (genres pondérés, réalisateurs/acteurs affins, distribution d'époque, calibration de notation, humeur récente) avant d'appeler Claude Haiku. Les films déjà proposés sont stockés dans une nouvelle table `ai_recommendations_shown` et exclus des prochains appels (fenêtre 90 jours). Un seed aléatoire 0–9999 force un angle de diversité différent à chaque appel. Le hook `useLibrary` est étendu pour stocker réalisateur, casting et année à l'ajout d'un film.

**Tech Stack:** Supabase (PostgreSQL + Edge Functions Deno), Claude Haiku (`claude-haiku-4-5-20251001`), TMDB API, React Query v5, Jest + @testing-library/react-native.

---

## Fichiers touchés

| Action | Fichier | Responsabilité |
|--------|---------|----------------|
| Créer | `supabase/migrations/009_ai_recommendations_shown.sql` | Table anti-répétition |
| Créer | `supabase/migrations/010_add_director_cast_year_to_user_media.sql` | Nouvelles colonnes |
| Modifier | `lib/tmdb.ts` | Type de retour `getCredits` |
| Modifier | `types/index.ts` | Champs `director`, `cast`, `year` sur `UserMedia` |
| Modifier | `hooks/useLibrary.ts` | Fetch credits+year à l'ajout + invalidations `ai_for_you` |
| Modifier | `hooks/__tests__/useLibrary.test.ts` | Tests pour les nouveaux champs |
| Modifier | `supabase/functions/ai-recommendations/index.ts` | Fingerprint + anti-répétition + nouveau prompt |

---

## Task 1 : Migrations SQL

**Files:**
- Create: `supabase/migrations/009_ai_recommendations_shown.sql`
- Create: `supabase/migrations/010_add_director_cast_year_to_user_media.sql`

- [ ] **Step 1 : Créer la migration `009_ai_recommendations_shown.sql`**

```sql
-- Table pour tracker les films déjà proposés à chaque utilisateur (anti-répétition 90 jours)
CREATE TABLE IF NOT EXISTS public.ai_recommendations_shown (
  user_id    uuid    NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  tmdb_id    integer NOT NULL,
  media_type text    NOT NULL CHECK (media_type IN ('movie', 'tv')),
  shown_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, tmdb_id, media_type)
);

ALTER TABLE public.ai_recommendations_shown ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users see own shown films"
  ON public.ai_recommendations_shown
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_ai_shown_user_date
  ON public.ai_recommendations_shown (user_id, shown_at DESC);
```

- [ ] **Step 2 : Créer la migration `010_add_director_cast_year_to_user_media.sql`**

```sql
-- Stocke réalisateur, casting (top 3) et année de sortie sur chaque entrée de bibliothèque
ALTER TABLE public.user_media
  ADD COLUMN IF NOT EXISTS director text,
  ADD COLUMN IF NOT EXISTS cast     jsonb,
  ADD COLUMN IF NOT EXISTS year     text;
```

- [ ] **Step 3 : Appliquer les migrations**

```bash
cd /Users/alantouati/movie-tracker
supabase db push
```

Expected output:
```
Applying migration 009_ai_recommendations_shown.sql...ok
Applying migration 010_add_director_cast_year_to_user_media.sql...ok
```

- [ ] **Step 4 : Commit**

```bash
git add supabase/migrations/009_ai_recommendations_shown.sql
git add supabase/migrations/010_add_director_cast_year_to_user_media.sql
git commit -m "feat: add ai_recommendations_shown table and director/cast/year columns"
```

---

## Task 2 : Mise à jour des types TypeScript

**Files:**
- Modify: `lib/tmdb.ts:79`
- Modify: `types/index.ts`

- [ ] **Step 1 : Mettre à jour le type de retour de `getCredits` dans `lib/tmdb.ts`**

Ligne 79–80, remplacer :
```typescript
getCredits: (type: 'movie' | 'tv', id: number) =>
  request<{ cast: any[] }>(`/${type}/${id}/credits`),
```
Par :
```typescript
getCredits: (type: 'movie' | 'tv', id: number) =>
  request<{ cast: any[]; crew: any[] }>(`/${type}/${id}/credits`),
```

- [ ] **Step 2 : Ajouter `director`, `cast`, `year` à l'interface `UserMedia` dans `types/index.ts`**

Trouver l'interface `UserMedia` et ajouter les trois champs optionnels :
```typescript
export interface UserMedia {
  id:           string
  user_id:      string
  tmdb_id:      number
  media_type:   MediaType
  status:       MediaStatus
  title:        string | null
  poster_path:  string | null
  genres:       { id: number; name: string }[] | null
  rating:       number | null
  review:       string | null
  is_public:    boolean
  updated_at:   string
  director:     string | null        // ← nouveau
  cast:         string[] | null      // ← nouveau — top 3 acteurs
  year:         string | null        // ← nouveau — ex: "2010"
}
```

- [ ] **Step 3 : Commit**

```bash
git add lib/tmdb.ts types/index.ts
git commit -m "feat: extend UserMedia type and getCredits return type with crew"
```

---

## Task 3 : Mise à jour de `useLibrary` — credits + année + invalidations

**Files:**
- Modify: `hooks/useLibrary.ts`
- Modify: `hooks/__tests__/useLibrary.test.ts`

- [ ] **Step 1 : Écrire les tests qui échoueront**

Remplacer le contenu de `hooks/__tests__/useLibrary.test.ts` par :

```typescript
import { renderHook, waitFor, act } from '@testing-library/react-native'
import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useLibrary } from '../useLibrary'

const mockEntries = [
  {
    id: '1', user_id: 'u1', tmdb_id: 550, media_type: 'movie',
    status: 'to_watch', rating: null, review: null, is_public: true,
    updated_at: '2026-01-01T00:00:00Z', director: null, cast: null, year: null,
  },
]

const mockMovieDetails = {
  title: 'Fight Club',
  poster_path: '/poster.jpg',
  genres: [{ id: 18, name: 'Drame' }],
  release_date: '1999-10-15',
}

const mockCredits = {
  cast: [
    { name: 'Brad Pitt' },
    { name: 'Edward Norton' },
    { name: 'Helena Bonham Carter' },
    { name: 'Meat Loaf' },
  ],
  crew: [
    { name: 'David Fincher', job: 'Director', department: 'Directing' },
    { name: 'John Smith', job: 'Producer', department: 'Production' },
  ],
}

const mockUpsert = jest.fn().mockResolvedValue({ error: null })
const mockInvalidateQueries = jest.fn()

jest.mock('../../lib/supabase', () => ({
  supabase: {
    from: jest.fn(() => ({
      select: jest.fn(() => ({
        eq: jest.fn(() => ({
          order: jest.fn().mockResolvedValue({ data: mockEntries, error: null }),
        })),
      })),
      upsert: mockUpsert,
      update: jest.fn(() => ({
        eq: jest.fn().mockResolvedValue({ error: null }),
      })),
      delete: jest.fn(() => ({
        eq: jest.fn().mockResolvedValue({ error: null }),
      })),
    })),
  },
}))

jest.mock('../../store/authStore', () => ({
  useAuthStore: () => ({ user: { id: 'u1' } }),
}))

jest.mock('../../lib/tmdb', () => ({
  tmdb: {
    getMovie: jest.fn().mockResolvedValue(mockMovieDetails),
    getTv: jest.fn().mockResolvedValue({ name: 'Breaking Bad', poster_path: '/tv.jpg', genres: [], first_air_date: '2008-01-20' }),
    getCredits: jest.fn().mockResolvedValue(mockCredits),
    getDisplayTitle: jest.fn((data) => data.title ?? data.name ?? 'Unknown'),
  },
}))

jest.mock('@tanstack/react-query', () => {
  const actual = jest.requireActual('@tanstack/react-query')
  return {
    ...actual,
    useQueryClient: () => ({ invalidateQueries: mockInvalidateQueries, setQueryData: jest.fn() }),
  }
})

const createWrapper = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: qc }, children)
}

describe('useLibrary', () => {
  beforeEach(() => {
    mockUpsert.mockClear()
    mockInvalidateQueries.mockClear()
  })

  it('fetches library entries', async () => {
    const { result } = renderHook(() => useLibrary(), { wrapper: createWrapper() })
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.entries).toHaveLength(1)
    expect(result.current.entries[0].tmdb_id).toBe(550)
  })

  it('getLibraryEntry returns entry by tmdb_id', async () => {
    const { result } = renderHook(() => useLibrary(), { wrapper: createWrapper() })
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.getLibraryEntry(550)).toBeDefined()
    expect(result.current.getLibraryEntry(999)).toBeUndefined()
  })

  it('addToLibrary fetches TMDB credits and stores director, cast and year', async () => {
    const { tmdb } = require('../../lib/tmdb')
    const { result } = renderHook(() => useLibrary(), { wrapper: createWrapper() })
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    await act(async () => {
      await result.current.addToLibrary({ tmdb_id: 550, media_type: 'movie', status: 'to_watch' })
    })

    expect(tmdb.getCredits).toHaveBeenCalledWith('movie', 550)
    expect(mockUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        director: 'David Fincher',
        cast: ['Brad Pitt', 'Edward Norton', 'Helena Bonham Carter'],
        year: '1999',
      }),
      expect.any(Object),
    )
  })

  it('addToLibrary invalidates ai_for_you cache', async () => {
    const { result } = renderHook(() => useLibrary(), { wrapper: createWrapper() })
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    await act(async () => {
      await result.current.addToLibrary({ tmdb_id: 550, media_type: 'movie', status: 'to_watch' })
    })

    expect(mockInvalidateQueries).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: ['ai_for_you'] })
    )
  })

  it('updateRating invalidates ai_for_you cache', async () => {
    const { result } = renderHook(() => useLibrary(), { wrapper: createWrapper() })
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    await act(async () => {
      await result.current.updateRating({ id: '1', rating: 5 })
    })

    expect(mockInvalidateQueries).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: ['ai_for_you'] })
    )
  })

  it('deleteEntry invalidates ai_for_you cache', async () => {
    const { result } = renderHook(() => useLibrary(), { wrapper: createWrapper() })
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    await act(async () => {
      await result.current.deleteEntry('1')
    })

    expect(mockInvalidateQueries).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: ['ai_for_you'] })
    )
  })
})
```

- [ ] **Step 2 : Vérifier que les tests échouent**

```bash
cd /Users/alantouati/movie-tracker
npx jest hooks/__tests__/useLibrary.test.ts --no-coverage 2>&1 | tail -20
```

Expected: tests `addToLibrary fetches TMDB credits...`, `addToLibrary invalidates...`, `updateRating invalidates...`, `deleteEntry invalidates...` → FAIL.

- [ ] **Step 3 : Mettre à jour `hooks/useLibrary.ts`**

Remplacer le contenu complet du fichier par :

```typescript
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

      try {
        // Fetch TMDB details + credits in parallel
        const [detailData, creditsData] = await Promise.all([
          payload.media_type === 'movie'
            ? tmdb.getMovie(payload.tmdb_id)
            : tmdb.getTv(payload.tmdb_id),
          tmdb.getCredits(payload.media_type, payload.tmdb_id),
        ])

        // Fill missing fields from TMDB details
        title       = title ?? tmdb.getDisplayTitle(detailData)
        poster_path = poster_path ?? detailData.poster_path ?? null
        genres      = genres ?? detailData.genres ?? []

        // Extract year from release_date (movies) or first_air_date (TV)
        const dateStr: string = detailData.release_date ?? detailData.first_air_date ?? ''
        year = dateStr ? dateStr.slice(0, 4) : null

        // Extract director: job=Director for movies, created_by[0] for TV
        if (payload.media_type === 'movie') {
          const dirEntry = creditsData.crew?.find((c: any) => c.job === 'Director')
          director = dirEntry?.name ?? null
        } else {
          // TV: use created_by from detail, fallback to first Directing crew
          director = detailData.created_by?.[0]?.name
            ?? creditsData.crew?.find((c: any) => c.department === 'Directing')?.name
            ?? null
        }

        // Top 3 actors
        cast = creditsData.cast?.slice(0, 3).map((c: any) => c.name as string) ?? null

      } catch {
        // Credits/details fetch failed — upsert with partial data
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
      queryClient.invalidateQueries({ queryKey: ['ai_for_you'] })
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
      queryClient.invalidateQueries({ queryKey: ['ai_for_you'] })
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
      queryClient.invalidateQueries({ queryKey: ['ai_for_you'] })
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
```

- [ ] **Step 4 : Vérifier que les tests passent**

```bash
npx jest hooks/__tests__/useLibrary.test.ts --no-coverage 2>&1 | tail -10
```

Expected:
```
Tests: 5 passed, 5 total
```

- [ ] **Step 5 : Commit**

```bash
git add hooks/useLibrary.ts hooks/__tests__/useLibrary.test.ts
git commit -m "feat: fetch director/cast/year on addToLibrary, invalidate ai_for_you on mutations"
```

---

## Task 4 : Réécriture de l'edge function `ai-recommendations`

**Files:**
- Modify: `supabase/functions/ai-recommendations/index.ts`

Cette task remplace entièrement le fichier. Pas de tests unitaires Jest (runtime Deno) — la validation se fait via le Supabase dashboard après déploiement.

- [ ] **Step 1 : Remplacer le contenu de `supabase/functions/ai-recommendations/index.ts`**

```typescript
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// ─── Env ──────────────────────────────────────────────────────────────────────
const SUPABASE_URL     = Deno.env.get('SUPABASE_URL')!
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const ANTHROPIC_KEY    = Deno.env.get('ANTHROPIC_API_KEY')!
const TMDB_KEY         = Deno.env.get('TMDB_API_KEY')!
const TMDB_BASE        = 'https://api.themoviedb.org/3'

// ─── Types ────────────────────────────────────────────────────────────────────
interface LibraryEntry {
  tmdb_id:    number
  title:      string | null
  media_type: 'movie' | 'tv'
  status:     'to_watch' | 'watching' | 'done'
  rating:     number | null
  genres:     { id: number; name: string }[] | null
  director:   string | null
  cast:       string[] | null
  updated_at: string
  year:       string | null
}

interface AISuggestion {
  title:     string
  year:      number
  mediaType: 'movie' | 'tv'
}

interface EnrichedFilm {
  id:           number
  title:        string
  poster_path:  string | null
  vote_average: number
  media_type:   'movie' | 'tv'
  year:         string
}

interface TasteFingerprint {
  genreScores:     Record<string, number>
  topDirectors:    string[]
  topActors:       string[]
  eraDistribution: Record<string, number>
  ratingProfile:   { avg: number; label: string }
  recentTitles:    string[]
}

// ─── TMDB — recherche par titre ───────────────────────────────────────────────
async function tmdbSearch(
  title: string,
  year: number,
  type: 'movie' | 'tv',
): Promise<EnrichedFilm | null> {
  const endpoint  = type === 'movie' ? '/search/movie' : '/search/tv'
  const yearParam = type === 'movie' ? `&year=${year}` : `&first_air_date_year=${year}`
  const url = `${TMDB_BASE}${endpoint}?api_key=${TMDB_KEY}&language=fr-FR&query=${encodeURIComponent(title)}${yearParam}`
  try {
    const res = await fetch(url)
    if (!res.ok) return null
    const data = await res.json()
    const top = data.results?.[0]
    if (!top) return null
    return {
      id:           top.id,
      title:        top.title ?? top.name ?? title,
      poster_path:  top.poster_path ?? null,
      vote_average: top.vote_average ?? 0,
      media_type:   type,
      year:         String(year),
    }
  } catch {
    return null
  }
}

// ─── TMDB — providers France ───────────────────────────────────────────────────
// null = erreur réseau (on garde le film), [] = pas dispo en France (on exclut)
async function getProviderIds(type: 'movie' | 'tv', id: number): Promise<number[] | null> {
  const url = `${TMDB_BASE}/${type}/${id}/watch/providers?api_key=${TMDB_KEY}`
  try {
    const res = await fetch(url)
    if (!res.ok) return null
    const data = await res.json()
    const fr = data.results?.FR
    if (!fr) return []
    return (fr.flatrate ?? []).map((p: any) => p.provider_id as number)
  } catch {
    return null
  }
}

// ─── Claude Haiku ─────────────────────────────────────────────────────────────
async function callClaude(prompt: string): Promise<string> {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key':         ANTHROPIC_KEY,
      'anthropic-version': '2023-06-01',
      'content-type':      'application/json',
    },
    body: JSON.stringify({
      model:      'claude-haiku-4-5-20251001',
      max_tokens: 1000,
      system: `Tu es un expert en recommandations cinématographiques.
Tu réponds UNIQUEMENT avec un tableau JSON valide, sans aucun texte avant ou après.
Format strict : [{"title":"...","year":2019,"mediaType":"movie"},...]
"mediaType" vaut soit "movie" soit "tv".`,
      messages: [{ role: 'user', content: prompt }],
    }),
  })
  if (!res.ok) throw new Error(`Anthropic error: ${res.status}`)
  const data = await res.json()
  return data.content?.[0]?.text ?? '[]'
}

// ─── Fingerprint — genres pondérés (temporal × rating) ───────────────────────
function computeGenreScores(library: LibraryEntry[]): Record<string, number> {
  const now = Date.now()
  const raw: Record<string, number> = {}

  for (const e of library) {
    if (!e.rating || !e.genres) continue
    const ageMs = now - new Date(e.updated_at).getTime()
    const tw = ageMs < 30 * 24 * 3600 * 1000 ? 2.0 : 1.0
    for (const g of e.genres) {
      raw[g.name] = (raw[g.name] ?? 0) + e.rating * tw
    }
  }

  const total = Object.values(raw).reduce((a, b) => a + b, 0)
  if (total === 0) return {}

  return Object.fromEntries(
    Object.entries(raw)
      .map(([g, s]) => [g, Math.round((s / total) * 100)])
      .sort((a, b) => (b[1] as number) - (a[1] as number))
      .slice(0, 6),
  )
}

// ─── Fingerprint — réalisateurs affins ────────────────────────────────────────
function computeTopDirectors(library: LibraryEntry[]): string[] {
  const map: Record<string, { total: number; count: number }> = {}
  for (const e of library) {
    if (!e.director || !e.rating) continue
    map[e.director] ??= { total: 0, count: 0 }
    map[e.director].total += e.rating
    map[e.director].count += 1
  }
  return Object.entries(map)
    .filter(([, v]) => v.count >= 2 && v.total / v.count >= 4.0)
    .sort((a, b) => b[1].total / b[1].count - a[1].total / a[1].count)
    .map(([name]) => name)
    .slice(0, 5)
}

// ─── Fingerprint — acteurs affins ─────────────────────────────────────────────
function computeTopActors(library: LibraryEntry[]): string[] {
  const map: Record<string, { total: number; count: number }> = {}
  for (const e of library) {
    if (!e.cast || !e.rating) continue
    for (const actor of e.cast) {
      map[actor] ??= { total: 0, count: 0 }
      map[actor].total += e.rating
      map[actor].count += 1
    }
  }
  return Object.entries(map)
    .filter(([, v]) => v.count >= 3 && v.total / v.count >= 4.0)
    .sort((a, b) => b[1].count - a[1].count)
    .map(([name]) => name)
    .slice(0, 6)
}

// ─── Fingerprint — distribution par décennie ──────────────────────────────────
function computeEraDistribution(library: LibraryEntry[]): Record<string, number> {
  const raw: Record<string, number> = {}
  for (const e of library) {
    if (!e.year || !e.rating) continue
    const yr = parseInt(e.year)
    if (isNaN(yr)) continue
    const decade = `${Math.floor(yr / 10) * 10}s`
    raw[decade] = (raw[decade] ?? 0) + e.rating
  }
  const total = Object.values(raw).reduce((a, b) => a + b, 0)
  if (total === 0) return {}
  return Object.fromEntries(
    Object.entries(raw)
      .map(([d, s]) => [d, Math.round((s / total) * 100)])
      .sort((a, b) => (b[1] as number) - (a[1] as number)),
  )
}

// ─── Fingerprint — calibration de notation ────────────────────────────────────
function computeRatingProfile(library: LibraryEntry[]): { avg: number; label: string } {
  const rated = library.filter((e) => e.rating !== null)
  if (rated.length === 0) return { avg: 3.5, label: 'équilibré' }
  const avg = rated.reduce((s, e) => s + e.rating!, 0) / rated.length
  const r   = Math.round(avg * 10) / 10
  const label = r < 2.8 ? 'très exigeant' : r < 3.5 ? 'exigeant' : r < 4.2 ? 'équilibré' : 'enthousiaste'
  return { avg: r, label }
}

// ─── Fingerprint — humeur récente (30 derniers jours) ────────────────────────
function getRecentMood(library: LibraryEntry[]): string[] {
  const now = Date.now()
  return library
    .filter((e) => e.title && now - new Date(e.updated_at).getTime() < 30 * 24 * 3600 * 1000)
    .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
    .slice(0, 5)
    .map((e) => e.title!)
}

// ─── Angle de diversité selon seed aléatoire 0–9999 ──────────────────────────
function getDiversityAngle(seed: number): string {
  if (seed < 2000) return "Privilégie le cinéma non-anglophone (Europe, Asie, Amérique Latine, cinéma du monde)"
  if (seed < 4000) return "Privilégie les films et séries sortis avant 1990 (classiques, cultes, années 70-80)"
  if (seed < 6000) return "Privilégie les pépites méconnues (moins de 50 000 votes TMDB, films indépendants)"
  if (seed < 8000) return "Privilégie les œuvres moins connues des réalisateurs et acteurs affins de l'utilisateur"
  return "Mix équilibré — représente chaque genre dominant avec des films de différentes époques et pays"
}

// ─── Prompt personnalisé (type=recommendations) ───────────────────────────────
function buildPersonalizedPrompt(
  fingerprint: TasteFingerprint,
  mediaPreference: 'movie' | 'tv' | 'both',
  favoriteGenres: string[],
  alreadySeen: string[],
  alreadyShown: string[],
  seed: number,
): string {
  const { genreScores, topDirectors, topActors, eraDistribution, ratingProfile, recentTitles } = fingerprint

  const genreStr = Object.entries(genreScores).map(([g, p]) => `${g} (${p}%)`).join(', ')
    || favoriteGenres.join(', ') || 'non renseigné'
  const dirStr   = topDirectors.length ? topDirectors.join(', ') : 'non renseigné'
  const actStr   = topActors.length   ? topActors.join(', ')    : 'non renseigné'
  const eraStr   = Object.entries(eraDistribution).map(([d, p]) => `${d} (${p}%)`).join(', ') || 'non renseigné'
  const moodStr  = recentTitles.length ? recentTitles.join(', ') : 'non renseigné'

  const typeLabel = mediaPreference === 'movie' ? 'films uniquement'
                  : mediaPreference === 'tv'    ? 'séries uniquement'
                  : 'films et séries (mixte)'

  return `PROFIL DE GOÛT CALCULÉ :
- Genres dominants : ${genreStr}
- Réalisateurs préférés : ${dirStr}
- Acteurs récurrents : ${actStr}
- Époque préférée : ${eraStr}
- Profil de notation : ${ratingProfile.label} (moyenne ${ratingProfile.avg}/5)
- Humeur récente (30 derniers jours) : ${moodStr}
- Préférence : ${typeLabel}

ANGLE DE DIVERSITÉ (seed ${seed}) :
→ ${getDiversityAngle(seed)}

EXCLUSIONS — déjà proposé récemment (ne jamais répéter) :
${alreadyShown.length ? alreadyShown.join(', ') : 'aucun'}

DÉJÀ VU — à ne jamais recommander :
${alreadySeen.slice(0, 40).join(', ')}

RÈGLES :
1. Analyse les patterns du profil : ton émotionnel, ambiances, thèmes profonds récurrents
2. Applique l'angle de diversité pour ce seed
3. Calibre la qualité minimale sur le profil de notation (${ratingProfile.label} → exige davantage)
4. Varie les pays et les époques même si le profil est concentré
5. Propose 18 résultats (certains seront filtrés par disponibilité plateforme)
6. Respecte la préférence film/série

Retourne UNIQUEMENT le JSON, rien d'autre.`
}

// ─── Prompt "films similaires" (type=similar) — inchangé ─────────────────────
function buildSimilarPrompt(
  mediaTitle: string,
  mediaYear: string,
  mediaType: 'movie' | 'tv',
  genres: string[],
  synopsis: string,
  library: LibraryEntry[],
): string {
  const loved    = library.filter((e) => e.rating && e.rating >= 4).map((e) => `${e.title} (${e.rating}★)`).slice(0, 8)
  const disliked = library.filter((e) => e.rating && e.rating <= 2).map((e) => e.title).slice(0, 5)

  return `Je cherche 12 ${mediaType === 'movie' ? 'films' : 'séries'} vraiment similaires à :

TITRE : ${mediaTitle} (${mediaYear})
GENRES : ${genres.join(', ')}
SYNOPSIS : ${synopsis}

GOÛTS DE L'UTILISATEUR :
- Adora : ${loved.length ? loved.join(', ') : 'non renseigné'}
- N'aime pas : ${disliked.length ? disliked.join(', ') : 'non renseigné'}

RÈGLES STRICTES :
1. Similarité THÉMATIQUE avant tout : même ton, mêmes thèmes, même atmosphère
2. Varie les époques et les pays
3. Inclus au moins 3 pépites moins connues
4. Évite les titres déjà cités dans les goûts
5. Note minimale TMDB implicite : 6.5+, au moins 500 votes
6. Si c'est un film, propose des films. Si c'est une série, propose des séries.
7. Propose 12 résultats (on en filtrera certains)

Retourne UNIQUEMENT le JSON, rien d'autre.`
}

// ─── Main handler ─────────────────────────────────────────────────────────────
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', {
      headers: {
        'Access-Control-Allow-Origin':  '*',
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
      },
    })
  }

  const headers = {
    'Content-Type':                 'application/json',
    'Access-Control-Allow-Origin':  '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  }

  try {
    // ── Auth ──────────────────────────────────────────────────────────────────
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers })
    }

    const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY)
    const token    = authHeader.replace('Bearer ', '')

    const { data: { user }, error: authError } = await supabase.auth.getUser(token)
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers })
    }

    const body = await req.json()
    const { type } = body

    // ── Fetch bibliothèque + profil + films déjà montrés en parallèle ─────────
    const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 3600 * 1000).toISOString()

    const [libResult, profileResult, shownResult] = await Promise.all([
      supabase
        .from('user_media')
        .select('tmdb_id, title, media_type, status, rating, genres, director, cast, updated_at, year')
        .eq('user_id', user.id)
        .order('updated_at', { ascending: false }),
      supabase
        .from('profiles')
        .select('streaming_platforms, favorite_genres, media_preference')
        .eq('id', user.id)
        .single(),
      supabase
        .from('ai_recommendations_shown')
        .select('tmdb_id, media_type')
        .eq('user_id', user.id)
        .gte('shown_at', ninetyDaysAgo),
    ])

    if (libResult.error) throw libResult.error
    const library: LibraryEntry[] = (libResult.data ?? []) as LibraryEntry[]

    // IDs des plateformes de l'utilisateur
    const streamingPlatforms = profileResult.data?.streaming_platforms as { provider_id: number }[] | null
    const userProviderIds: number[] = (streamingPlatforms ?? []).map((p) => p.provider_id)
    const hasPlatforms = userProviderIds.length > 0

    // Films déjà montrés (exclusion)
    const shownSet = new Set<string>(
      (shownResult.data ?? []).map((r) => `${r.media_type}-${r.tmdb_id}`)
    )
    const shownTitles = library
      .filter((e) => shownSet.has(`${e.media_type}-${e.tmdb_id}`))
      .map((e) => e.title)
      .filter(Boolean) as string[]

    console.log(`[ai-reco] user=${user.id} platforms=${userProviderIds} shown=${shownSet.size}`)

    // ── Prompt ────────────────────────────────────────────────────────────────
    let prompt: string
    let requestedCount: number

    if (type === 'similar') {
      const { mediaTitle, mediaYear, mediaType, genres, synopsis } = body
      if (!mediaTitle) {
        return new Response(JSON.stringify({ error: 'mediaTitle required' }), { status: 400, headers })
      }
      prompt = buildSimilarPrompt(mediaTitle, mediaYear ?? '', mediaType ?? 'movie', genres ?? [], synopsis ?? '', library)
      requestedCount = 12

    } else {
      // type === 'recommendations' — algorithme personnalisé avec fingerprint
      const done = library.filter((e) => e.status === 'done')

      const fingerprint: TasteFingerprint = {
        genreScores:     computeGenreScores(done),
        topDirectors:    computeTopDirectors(done),
        topActors:       computeTopActors(done),
        eraDistribution: computeEraDistribution(done),
        ratingProfile:   computeRatingProfile(done),
        recentTitles:    getRecentMood(library),
      }

      const favoriteGenres = ((profileResult.data?.favorite_genres as { id: number; name: string }[] | null) ?? [])
        .map((g) => g.name)
      const mediaPreference = (profileResult.data?.media_preference as 'movie' | 'tv' | 'both') ?? 'both'
      const alreadySeen = library.map((e) => e.title).filter(Boolean) as string[]
      const seed = Math.floor(Math.random() * 10000)

      console.log(`[ai-reco] fingerprint genres=${JSON.stringify(fingerprint.genreScores)} seed=${seed}`)

      prompt = buildPersonalizedPrompt(fingerprint, mediaPreference, favoriteGenres, alreadySeen, shownTitles, seed)
      requestedCount = 18
    }

    // ── Claude ────────────────────────────────────────────────────────────────
    const raw = await callClaude(prompt)
    console.log('[ai-reco] Claude raw:', raw.slice(0, 200))

    const jsonMatch = raw.match(/\[[\s\S]*\]/)
    if (!jsonMatch) throw new Error('Invalid JSON from Claude')
    const suggestions: AISuggestion[] = JSON.parse(jsonMatch[0])
    console.log(`[ai-reco] ${suggestions.length}/${requestedCount} suggestions from Claude`)

    // ── Enrichissement TMDB ───────────────────────────────────────────────────
    const enriched = (
      await Promise.all(suggestions.map((s) => tmdbSearch(s.title, s.year, s.mediaType)))
    ).filter(Boolean) as EnrichedFilm[]

    console.log(`[ai-reco] ${enriched.length} films trouvés sur TMDB`)

    // ── Filtre plateforme ─────────────────────────────────────────────────────
    let results: EnrichedFilm[]

    if (hasPlatforms) {
      const providerChecks = await Promise.all(
        enriched.map(async (film) => {
          const filmProviderIds = await getProviderIds(film.media_type, film.id)
          if (filmProviderIds === null) return film       // erreur réseau → on garde
          if (filmProviderIds.length === 0) return null   // pas dispo en France → on exclut
          return filmProviderIds.some((pid) => userProviderIds.includes(pid)) ? film : null
        }),
      )
      results = providerChecks.filter(Boolean) as EnrichedFilm[]
      console.log(`[ai-reco] ${results.length} films après filtre plateforme`)
    } else {
      results = enriched
    }

    // ── Déduplication + retrait biblio + retrait shown ────────────────────────
    const libraryIds = new Set(library.map((e) => e.tmdb_id))
    const seenIds    = new Set<number>()
    const finalResults: EnrichedFilm[] = []

    for (const film of results) {
      const isInLibrary = type !== 'similar' && libraryIds.has(film.id)
      const isShown     = type !== 'similar' && shownSet.has(`${film.media_type}-${film.id}`)
      if (!seenIds.has(film.id) && !isInLibrary && !isShown) {
        seenIds.add(film.id)
        finalResults.push(film)
        if (finalResults.length >= (type === 'similar' ? 10 : 12)) break
      }
    }

    console.log(`[ai-reco] ${finalResults.length} résultats finaux`)

    // ── Stocker les films affichés (anti-répétition) ──────────────────────────
    if (type !== 'similar' && finalResults.length > 0) {
      await supabase.from('ai_recommendations_shown').upsert(
        finalResults.map((f) => ({
          user_id:    user.id,
          tmdb_id:    f.id,
          media_type: f.media_type,
        })),
        { onConflict: 'user_id,tmdb_id,media_type', ignoreDuplicates: true },
      )
    }

    return new Response(JSON.stringify({ results: finalResults }), { headers })

  } catch (err: any) {
    console.error('[ai-reco] Erreur:', err?.message ?? err)
    return new Response(
      JSON.stringify({ error: err.message ?? 'Internal error' }),
      { status: 500, headers },
    )
  }
})
```

- [ ] **Step 2 : Déployer l'edge function**

```bash
cd /Users/alantouati/movie-tracker
supabase functions deploy ai-recommendations
```

Expected:
```
Deploying function ai-recommendations...
Done.
```

- [ ] **Step 3 : Tester via le dashboard Supabase**

Dans le dashboard → Edge Functions → `ai-recommendations` → Test, envoyer :

```json
{
  "type": "recommendations",
  "favoriteGenres": ["Action", "Thriller"],
  "mediaPreference": "movie"
}
```

Header : `Authorization: Bearer <ton_jwt_token>`

Expected : réponse `{ "results": [...] }` avec des films enrichis (id, title, poster_path, vote_average, media_type, year).

Vérifier dans les logs :
- `[ai-reco] fingerprint genres=...` → le fingerprint est calculé
- `[ai-reco] 18/18 suggestions from Claude`
- `[ai-reco] X films après filtre plateforme`

- [ ] **Step 4 : Commit**

```bash
git add supabase/functions/ai-recommendations/index.ts
git commit -m "feat: AI recommendations with taste fingerprint, anti-repetition, and diversity seed"
```

---

## Vérification finale

- [ ] Ouvrir l'app en dev (`npx expo start`)
- [ ] Ajouter un film depuis la recherche → vérifier dans Supabase Studio que `director`, `cast`, `year` sont bien renseignés dans `user_media`
- [ ] Sur l'accueil, la section "✦ Sélection pour toi" charge des films correspondant au profil
- [ ] Forcer un refresh (pull-to-refresh) → les films changent (seed différent)
- [ ] Vérifier dans la table `ai_recommendations_shown` que les films proposés ont été insérés

```bash
npx jest --no-coverage 2>&1 | tail -5
```

Expected: tous les tests passent.

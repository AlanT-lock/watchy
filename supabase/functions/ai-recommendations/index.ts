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
  tvAffinity:      'high' | 'medium' | 'none'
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

// ─── Fingerprint — affinité séries TV (proxy mini-séries) ────────────────────
// On ne stocke pas le type de série en base, donc on utilise un proxy :
// si l'utilisateur a des séries TV bien notées, on lui propose des mini-séries.
function computeTvAffinity(library: LibraryEntry[]): 'high' | 'medium' | 'none' {
  const tvDone = library.filter((e) => e.media_type === 'tv' && e.status === 'done' && e.rating !== null)
  if (tvDone.length === 0) return 'none'
  const avg = tvDone.reduce((s, e) => s + e.rating!, 0) / tvDone.length
  if (avg >= 4.0 && tvDone.length >= 3) return 'high'
  if (avg >= 3.0 && tvDone.length >= 2) return 'medium'
  return 'none'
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
// L'angle pré-1990 n'est proposé que si l'utilisateur regarde effectivement de vieux films
function getDiversityAngle(seed: number, watchesOldFilms: boolean): string {
  if (seed < 2000) return "Privilégie le cinéma non-anglophone (Europe, Asie, Amérique Latine, cinéma du monde)"
  if (seed < 4000) {
    if (watchesOldFilms) return "Inclus quelques classiques pré-1990 (années 70-80) en complément de films récents"
    return "Privilégie les pépites méconnues récentes (depuis 2000, moins de 100 000 votes TMDB)"
  }
  if (seed < 6000) return "Privilégie les pépites méconnues (moins de 100 000 votes TMDB, films indépendants)"
  if (seed < 8000) return "Privilégie les œuvres moins connues des réalisateurs et acteurs affins de l'utilisateur"
  return "Mix équilibré — représente chaque genre dominant avec des films de différentes époques et pays"
}

// ─── Calcule si l'utilisateur regarde des vieux films ─────────────────────────
function userWatchesOldFilms(eraDistribution: Record<string, number>): boolean {
  // Considéré comme "vieux films" : décennies 1980s et antérieures
  const oldEras = ['1920s', '1930s', '1940s', '1950s', '1960s', '1970s', '1980s']
  const oldShare = oldEras.reduce((sum, era) => sum + (eraDistribution[era] ?? 0), 0)
  return oldShare >= 20 // au moins 20% de la bibliothèque = vieux films
}

// ─── Prompt personnalisé (type=recommendations) ───────────────────────────────
function buildPersonalizedPrompt(
  fingerprint: TasteFingerprint,
  mediaPreference: 'movie' | 'tv' | 'both',
  favoriteGenres: string[],
  alreadySeen: string[],
  alreadyShown: string[],
  seed: number,
  libraryTitles: string[],
): string {
  const { genreScores, topDirectors, topActors, eraDistribution, ratingProfile, recentTitles, tvAffinity } = fingerprint

  const currentYear = new Date().getFullYear()
  const hasEraData  = Object.keys(eraDistribution).length > 0
  const watchesOld  = userWatchesOldFilms(eraDistribution)

  const genreStr = Object.entries(genreScores).map(([g, p]) => `${g} (${p}%)`).join(', ')
    || favoriteGenres.join(', ') || 'non renseigné'
  const dirStr   = topDirectors.length ? topDirectors.join(', ') : 'non renseigné'
  const actStr   = topActors.length   ? topActors.join(', ')    : 'non renseigné'
  const eraStr   = hasEraData
    ? Object.entries(eraDistribution).map(([d, p]) => `${d} (${p}%)`).join(', ')
    : `non calculé — bibliothèque récente (${currentYear})`
  const moodStr  = recentTitles.length ? recentTitles.join(', ') : 'non renseigné'
  const libStr   = libraryTitles.slice(0, 20).join(', ') || 'aucun'

  const typeLabel = mediaPreference === 'movie' ? 'films uniquement'
                  : mediaPreference === 'tv'    ? 'séries uniquement'
                  : 'films et séries (mixte)'

  const miniSeriesHint = tvAffinity === 'high'
    ? "MINI-SÉRIES : l'utilisateur apprécie beaucoup les séries TV. Inclus 2-3 mini-séries (histoires complètes en 1 saison courte : Chernobyl, The Last of Us, Squid Game, etc.) parmi les recommandations."
    : tvAffinity === 'medium'
    ? "MINI-SÉRIES : l'utilisateur regarde des séries TV. Tu peux inclure 1 mini-série si elle correspond parfaitement à son profil de goût."
    : ""

  // Règle d'époque par défaut : si pas de signal "vieux films", rester sur du récent
  const eraRule = watchesOld
    ? "Mixe les époques selon la distribution ci-dessus, avec une légère ouverture vers des classiques si pertinent"
    : `Par défaut, concentre-toi sur des films de 1990 à ${currentYear}. Tu peux exceptionnellement inclure 1-2 classiques pré-1990 uniquement si très emblématiques et cohérents avec les genres`

  return `Nous sommes en ${currentYear}. Tu recommandes des films/séries à un utilisateur.

BIBLIOTHÈQUE DE L'UTILISATEUR (ce qu'il a déjà ajouté) :
${libStr}

PROFIL DE GOÛT CALCULÉ :
- Genres dominants : ${genreStr}
- Réalisateurs préférés : ${dirStr}
- Acteurs récurrents : ${actStr}
- Répartition par époque : ${eraStr}
- Profil de notation : ${ratingProfile.label} (moyenne ${ratingProfile.avg}/5)
- Humeur récente (30 derniers jours) : ${moodStr}
- Préférence : ${typeLabel}

RÈGLE ÉPOQUE :
${eraRule}
${miniSeriesHint ? `\n${miniSeriesHint}` : ''}
ANGLE DE DIVERSITÉ (seed ${seed}) :
→ ${getDiversityAngle(seed, watchesOld)}

EXCLUSIONS — déjà proposé récemment (ne jamais répéter) :
${alreadyShown.length ? alreadyShown.join(', ') : 'aucun'}

DÉJÀ VU — à ne jamais recommander :
${alreadySeen.slice(0, 40).join(', ')}

RÈGLES :
1. Analyse les patterns du profil : ton émotionnel, ambiances, thèmes profonds récurrents
2. Respecte la RÈGLE ÉPOQUE ci-dessus — c'est la contrainte prioritaire
3. Applique l'angle de diversité pour ce seed
4. Calibre la qualité minimale sur le profil de notation (${ratingProfile.label} → exige davantage)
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
        tvAffinity:      computeTvAffinity(library),
      }

      const favoriteGenres = ((profileResult.data?.favorite_genres as { id: number; name: string }[] | null) ?? [])
        .map((g) => g.name)
      const mediaPreference = (profileResult.data?.media_preference as 'movie' | 'tv' | 'both') ?? 'both'
      const alreadySeen = library.map((e) => e.title).filter(Boolean) as string[]
      const seed = Math.floor(Math.random() * 10000)

      console.log(`[ai-reco] fingerprint genres=${JSON.stringify(fingerprint.genreScores)} seed=${seed}`)

      prompt = buildPersonalizedPrompt(fingerprint, mediaPreference, favoriteGenres, alreadySeen, shownTitles, seed, alreadySeen)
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

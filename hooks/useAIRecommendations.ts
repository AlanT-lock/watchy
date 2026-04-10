import { useQuery } from '@tanstack/react-query'
import * as SecureStore from 'expo-secure-store'
import { supabase } from '../lib/supabase'
import { useAuthStore } from '../store/authStore'
import { useProfile } from './useProfile'

export interface AIFilm {
  id: number
  title: string
  poster_path: string | null
  vote_average: number
  media_type: 'movie' | 'tv'
  year: string
}

interface DailyCache {
  date:    string    // YYYY-MM-DD
  results: AIFilm[]
}

const CACHE_KEY = (userId: string) => `ai_reco_v1_${userId}`
const today = () => new Date().toISOString().slice(0, 10)

// ─── Cache journalier via SecureStore ────────────────────────────────────────
async function loadCache(userId: string): Promise<DailyCache | null> {
  try {
    const raw = await SecureStore.getItemAsync(CACHE_KEY(userId))
    if (!raw) return null
    return JSON.parse(raw) as DailyCache
  } catch {
    return null
  }
}

async function saveCache(userId: string, results: AIFilm[]): Promise<void> {
  try {
    const payload: DailyCache = { date: today(), results }
    await SecureStore.setItemAsync(CACHE_KEY(userId), JSON.stringify(payload))
  } catch {
    // Silencieux si trop volumineux — React Query garde les données en mémoire
  }
}

// ─── Appel Edge Function ──────────────────────────────────────────────────────
async function invoke(body: Record<string, unknown>): Promise<AIFilm[]> {
  console.log('[AI] Appel edge function →', body.type)
  const { data, error } = await supabase.functions.invoke('ai-recommendations', { body })
  if (error) throw error
  console.log('[AI] Réponse reçue :', data?.results?.length, 'résultats')
  return (data?.results ?? []) as AIFilm[]
}

// ─── Fetch avec cache journalier + retry si < 5 résultats ────────────────────
async function fetchWithDailyCache(
  body: Record<string, unknown>,
  userId: string,
): Promise<AIFilm[]> {
  // 1. Cache du jour : si valide et ≥ 5 résultats, on retourne directement
  const cached = await loadCache(userId)
  if (cached && cached.date === today() && cached.results.length >= 5) {
    console.log('[AI] Cache journalier utilisé :', cached.results.length, 'résultats')
    return cached.results
  }

  // 2. Appel edge function
  let results = await invoke(body)

  // 3. Retry si < 5 résultats pour compléter la liste
  if (results.length < 5) {
    console.log('[AI] Moins de 5 résultats (', results.length, '), nouvelle tentative...')
    try {
      const more = await invoke(body)
      const existingIds = new Set(results.map((f) => `${f.media_type}-${f.id}`))
      const newOnes = more.filter((f) => !existingIds.has(`${f.media_type}-${f.id}`))
      results = [...results, ...newOnes]
      console.log('[AI] Après retry :', results.length, 'résultats')
    } catch {
      // On garde les résultats partiels si le retry échoue
    }
  }

  // 4. Sauvegarde dans le cache journalier
  await saveCache(userId, results)

  return results
}

// ─── Recommandations personnalisées — page d'accueil ─────────────────────────
export function useAIForYou() {
  const { user }    = useAuthStore()
  const { profile } = useProfile(user?.id ?? '')

  const favoriteGenres  = ((profile?.favorite_genres as { id: number; name: string }[] | null) ?? []).map((g) => g.name)
  const mediaPreference = (profile?.media_preference as 'movie' | 'tv' | 'both') ?? 'both'

  const ready = !!user && !!profile

  return useQuery({
    // La clé n'inclut PAS les préférences : une seule requête par jour par utilisateur
    queryKey: ['ai_for_you', user?.id],
    queryFn:  () => fetchWithDailyCache(
      { type: 'recommendations', favoriteGenres, mediaPreference },
      user!.id,
    ),
    staleTime:           24 * 60 * 60 * 1000,  // 24h — jamais revalidé dans la session
    gcTime:              24 * 60 * 60 * 1000,
    retry:               1,
    retryDelay:          2000,
    refetchOnMount:      false,  // Pas de refetch au montage — on utilise le cache
    refetchOnWindowFocus: false,
    enabled: ready,
  })
}

// ─── Films similaires IA — fiche film/série ───────────────────────────────────
export function useAISimilar(params: {
  mediaId:    number
  mediaType:  'movie' | 'tv'
  mediaTitle: string
  mediaYear:  string
  genres:     string[]
  synopsis:   string
  enabled:    boolean
}) {
  const { user } = useAuthStore()

  return useQuery({
    queryKey: ['ai_similar', params.mediaType, params.mediaId],
    queryFn:  () => invoke({
      type:       'similar',
      mediaTitle: params.mediaTitle,
      mediaYear:  params.mediaYear,
      mediaType:  params.mediaType,
      genres:     params.genres,
      synopsis:   params.synopsis,
    }),
    staleTime: 60 * 60 * 1000,
    gcTime:    2 * 60 * 60 * 1000,
    retry: 2,
    retryDelay: 1000,
    enabled: params.enabled && !!user && !!params.mediaTitle,
  })
}

# Swipe Mode (Tinder Films) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ajouter un mode "Tinder de films" sur la page d'accueil : un bouton ouvre un Modal plein écran avec un stack de cartes swipables — droite = à voir, gauche = pas intéressé 90j, étoiles = déjà vu + note.

**Architecture:** Le swipe mode est un `Modal` RN plein écran déclenché depuis `index.tsx`. Les gestes utilisent `PanResponder` + `Animated` de React Native (pas de dépendance nouvelle). Les données viennent d'un hook `useSwipeFeed` qui agrège TMDB Discover (genres) + TMDB Similar (top films notés) + TMDB Trending + cache IA SecureStore, en filtrant les films déjà en bibliothèque.

**Tech Stack:** React Native (PanResponder, Animated, Modal), Expo, Supabase, TMDB API, React Query, expo-secure-store

---

## Fichiers

| Fichier | Action |
|---------|--------|
| `supabase/migrations/011_swipe_rejected.sql` | Créer |
| `types/index.ts` | Modifier |
| `hooks/useSwipeFeed.ts` | Créer |
| `components/swipe/SwipeCard.tsx` | Créer |
| `components/swipe/SwipeDeck.tsx` | Créer |
| `app/(tabs)/index.tsx` | Modifier |

---

### Task 1 : Migration SQL + Types TypeScript

**Files:**
- Create: `supabase/migrations/011_swipe_rejected.sql`
- Modify: `types/index.ts`

- [ ] **Step 1 : Créer la migration**

```sql
-- supabase/migrations/011_swipe_rejected.sql

-- 1. Supprimer l'ancienne contrainte de statut
ALTER TABLE public.user_media DROP CONSTRAINT IF EXISTS user_media_status_check;

-- 2. Ajouter 'rejected' aux statuts valides
ALTER TABLE public.user_media
  ADD CONSTRAINT user_media_status_check
  CHECK (status IN ('to_watch', 'watching', 'done', 'rejected'));

-- 3. Ajouter la colonne rejected_until (nullable)
ALTER TABLE public.user_media
  ADD COLUMN IF NOT EXISTS rejected_until timestamptz;

-- 4. Index pour filtrer rapidement les rejets actifs
CREATE INDEX IF NOT EXISTS idx_user_media_rejected
  ON public.user_media (user_id, rejected_until)
  WHERE status = 'rejected';
```

- [ ] **Step 2 : Appliquer la migration**

Ouvre le dashboard Supabase → SQL Editor → colle et exécute la migration.

Vérification : dans Table Editor → user_media, confirme que la colonne `rejected_until` apparaît.

- [ ] **Step 3 : Mettre à jour `types/index.ts`**

Remplace la ligne :
```typescript
export type MediaStatus = 'to_watch' | 'watching' | 'done'
```

Par :
```typescript
export type MediaStatus = 'to_watch' | 'watching' | 'done' | 'rejected'
```

Et ajoute `rejected_until` à l'interface `UserMedia` (après `year`) :
```typescript
export interface UserMedia {
  id: string
  user_id: string
  tmdb_id: number
  media_type: MediaType
  status: MediaStatus
  rating: number | null
  review: string | null
  is_public: boolean
  updated_at: string
  title: string | null
  poster_path: string | null
  genres: { id: number; name: string }[] | null
  director: string | null
  cast: string[] | null
  year: string | null
  rejected_until: string | null   // ← nouveau
}
```

- [ ] **Step 4 : Commit**

```bash
git add supabase/migrations/011_swipe_rejected.sql types/index.ts
git commit -m "feat: add rejected status + rejected_until to user_media"
```

---

### Task 2 : `hooks/useSwipeFeed.ts`

**Files:**
- Create: `hooks/useSwipeFeed.ts`

Ce hook charge ~80-100 films/séries depuis TMDB + le cache IA, filtre ceux déjà en bibliothèque, et retourne un tableau mélangé prêt pour le swiper.

- [ ] **Step 1 : Créer le fichier**

```typescript
// hooks/useSwipeFeed.ts
import { useState, useEffect } from 'react'
import * as SecureStore from 'expo-secure-store'
import { supabase } from '../lib/supabase'
import { useAuthStore } from '../store/authStore'
import { useProfile } from './useProfile'
import { tmdb } from '../lib/tmdb'
import { AIFilm } from './useAIRecommendations'

export interface SwipeItem {
  tmdbId:      number
  title:       string
  posterPath:  string | null
  mediaType:   'movie' | 'tv'
  year:        string
  voteAverage: number
}

// Mélange un tableau sans modifier l'original
function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function toSwipeItem(r: any, type: 'movie' | 'tv'): SwipeItem {
  return {
    tmdbId:      r.id,
    title:       r.title ?? r.name ?? '',
    posterPath:  r.poster_path ?? null,
    mediaType:   type,
    year:        (r.release_date ?? r.first_air_date ?? '').slice(0, 4),
    voteAverage: r.vote_average ?? 0,
  }
}

export function useSwipeFeed() {
  const { user }    = useAuthStore()
  const { profile } = useProfile(user?.id ?? '')
  const [items, setItems]       = useState<SwipeItem[]>([])
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    if (!user || !profile) return

    async function load() {
      setIsLoading(true)
      try {
        const genreIds = (
          (profile?.favorite_genres as { id: number; name: string }[] | null) ?? []
        ).map((g) => g.id)

        // 1. Récupère les tmdb_ids déjà en bibliothèque (tous statuts)
        const { data: existing } = await supabase
          .from('user_media')
          .select('tmdb_id')
          .eq('user_id', user!.id)
        const existingIds = new Set((existing ?? []).map((e: any) => e.tmdb_id))

        // 2. Top 3 films notés pour "films similaires"
        const { data: ratedFilms } = await supabase
          .from('user_media')
          .select('tmdb_id, media_type')
          .eq('user_id', user!.id)
          .eq('status', 'done')
          .not('rating', 'is', null)
          .order('rating', { ascending: false })
          .limit(3)

        // 3. Fetches TMDB en parallèle
        const [movies1, movies2, tv1, tv2, trending] = await Promise.all([
          tmdb.discoverMovies(genreIds, 1),
          tmdb.discoverMovies(genreIds, 2),
          tmdb.discoverTv(genreIds, 1),
          tmdb.discoverTv(genreIds, 2),
          tmdb.getTrending('all'),
        ])

        // 4. Films similaires aux films les mieux notés
        const similarResults = await Promise.all(
          (ratedFilms ?? []).map((f: any) =>
            tmdb.getSimilar(f.media_type as 'movie' | 'tv', f.tmdb_id)
          )
        )
        const similarRaw = similarResults.flatMap((r) => r.results)

        // 5. Cache IA SecureStore
        let aiItems: AIFilm[] = []
        try {
          const raw = await SecureStore.getItemAsync(`ai_reco_v1_${user!.id}`)
          if (raw) {
            const parsed = JSON.parse(raw) as { date: string; results: AIFilm[] }
            aiItems = parsed.results ?? []
          }
        } catch { /* ignore */ }

        // 6. Normalise tout en SwipeItem
        const allItems: SwipeItem[] = [
          ...movies1.results.map((r: any) => toSwipeItem(r, 'movie')),
          ...movies2.results.map((r: any) => toSwipeItem(r, 'movie')),
          ...tv1.results.map((r: any) => toSwipeItem(r, 'tv')),
          ...tv2.results.map((r: any) => toSwipeItem(r, 'tv')),
          ...similarRaw.map((r: any) =>
            toSwipeItem(r, r.first_air_date !== undefined ? 'tv' : 'movie')
          ),
          ...trending.results.map((r: any) =>
            toSwipeItem(r, r.media_type === 'tv' ? 'tv' : 'movie')
          ),
          ...aiItems.map((f): SwipeItem => ({
            tmdbId:      f.id,
            title:       f.title,
            posterPath:  f.poster_path,
            mediaType:   f.media_type,
            year:        f.year ?? '',
            voteAverage: f.vote_average,
          })),
        ]

        // 7. Déduplique + filtre bibliothèque existante
        const seen = new Set<string>()
        const feed: SwipeItem[] = []
        for (const item of allItems) {
          const key = `${item.mediaType}-${item.tmdbId}`
          if (!seen.has(key) && !existingIds.has(item.tmdbId) && item.title) {
            seen.add(key)
            feed.push(item)
          }
        }

        setItems(shuffle(feed))
      } catch (e) {
        console.error('[useSwipeFeed]', e)
      } finally {
        setIsLoading(false)
      }
    }

    load()
  }, [user?.id, profile?.id])

  return { items, isLoading }
}
```

- [ ] **Step 2 : Vérification manuelle**

Lance l'app et dans la console vérifie qu'aucune erreur `[useSwipeFeed]` n'apparaît. Le hook n'est pas encore connecté à l'UI — c'est normal, on vérifiera à la Task 5.

- [ ] **Step 3 : Commit**

```bash
git add hooks/useSwipeFeed.ts
git commit -m "feat: add useSwipeFeed hook (TMDB + AI cache + filter library)"
```

---

### Task 3 : `components/swipe/SwipeCard.tsx`

**Files:**
- Create: `components/swipe/SwipeCard.tsx`

Composant pur d'affichage : poster + infos + étoiles. Pas de geste ici, géré par SwipeDeck.

- [ ] **Step 1 : Créer le dossier et le fichier**

```bash
mkdir -p /path/to/movie-tracker/components/swipe
```

```typescript
// components/swipe/SwipeCard.tsx
import { View, Text, Image, TouchableOpacity, StyleSheet } from 'react-native'
import { tmdb } from '../../lib/tmdb'
import { SwipeItem } from '../../hooks/useSwipeFeed'

interface Props {
  item:         SwipeItem
  overlayState: 'none' | 'yes' | 'no'
  onStar:       (rating: number) => void
}

export function SwipeCard({ item, overlayState, onStar }: Props) {
  const posterUrl = tmdb.getPosterUrl(item.posterPath)

  return (
    <View style={styles.card}>
      {/* Poster */}
      {posterUrl ? (
        <Image source={{ uri: posterUrl }} style={styles.poster} resizeMode="cover" />
      ) : (
        <View style={[styles.poster, styles.posterPlaceholder]}>
          <Text style={styles.placeholderEmoji}>🎬</Text>
        </View>
      )}

      {/* Badge type média */}
      <View style={styles.badge}>
        <Text style={styles.badgeText}>
          {item.mediaType === 'movie' ? '🎬 Film' : '📺 Série'}
        </Text>
      </View>

      {/* Overlay swipe droite */}
      {overlayState === 'yes' && (
        <View style={[styles.overlay, styles.overlayYes]}>
          <Text style={styles.overlayText}>✅ À VOIR</Text>
        </View>
      )}

      {/* Overlay swipe gauche */}
      {overlayState === 'no' && (
        <View style={[styles.overlay, styles.overlayNo]}>
          <Text style={styles.overlayText}>❌ PAS INTÉRESSÉ</Text>
        </View>
      )}

      {/* Dégradé bas + infos */}
      <View style={styles.infoGradient}>
        <Text style={styles.title} numberOfLines={2}>{item.title}</Text>
        <View style={styles.metaRow}>
          {item.year ? <Text style={styles.year}>{item.year}</Text> : null}
          {item.voteAverage > 0 && (
            <Text style={styles.rating}>⭐ {item.voteAverage.toFixed(1)}</Text>
          )}
        </View>
      </View>

      {/* Étoiles "Déjà vu ?" */}
      <View style={styles.starsRow}>
        <Text style={styles.starsLabel}>Déjà vu ?</Text>
        {[1, 2, 3, 4, 5].map((n) => (
          <TouchableOpacity key={n} onPress={() => onStar(n)} hitSlop={10} activeOpacity={0.7}>
            <Text style={styles.star}>★</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: '#0f1a2e',
    borderRadius: 24,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 10,
  },

  poster: {
    width: '100%',
    flex: 1,
  },
  posterPlaceholder: {
    backgroundColor: '#1e293b',
    justifyContent: 'center',
    alignItems: 'center',
  },
  placeholderEmoji: { fontSize: 56 },

  badge: {
    position: 'absolute',
    top: 14,
    left: 14,
    backgroundColor: 'rgba(0,0,0,0.65)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: { color: '#fff', fontSize: 12, fontWeight: '700' },

  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'flex-start',
    alignItems: 'flex-start',
    padding: 20,
    paddingTop: 30,
  },
  overlayYes: { backgroundColor: 'rgba(16,185,129,0.25)' },
  overlayNo:  { backgroundColor: 'rgba(239,68,68,0.25)' },
  overlayText: {
    fontSize: 22,
    fontWeight: '900',
    color: '#fff',
    borderWidth: 3,
    borderColor: '#fff',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 4,
    overflow: 'hidden',
  },

  infoGradient: {
    position: 'absolute',
    bottom: 68,    // juste au-dessus des étoiles
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingTop: 40,
    paddingBottom: 12,
    backgroundColor: 'rgba(0,0,0,0.7)',
  },
  title: { color: '#fff', fontSize: 20, fontWeight: '800', marginBottom: 4 },
  metaRow: { flexDirection: 'row', gap: 12 },
  year:    { color: '#94a3b8', fontSize: 14 },
  rating:  { color: '#fbbf24', fontSize: 14 },

  starsRow: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(7,13,26,0.95)',
    paddingHorizontal: 16,
  },
  starsLabel: { color: '#64748b', fontSize: 13, fontWeight: '600', marginRight: 4 },
  star:       { color: '#f59e0b', fontSize: 28 },
})
```

- [ ] **Step 2 : Vérification**

Le composant est pur (pas d'effets), pas de test automatique nécessaire. On le verra à la Task 4.

- [ ] **Step 3 : Commit**

```bash
git add components/swipe/SwipeCard.tsx
git commit -m "feat: add SwipeCard component"
```

---

### Task 4 : `components/swipe/SwipeDeck.tsx`

**Files:**
- Create: `components/swipe/SwipeDeck.tsx`

Gère le stack de 3 cartes, les gestes PanResponder, les saves Supabase, et le bouton undo.

- [ ] **Step 1 : Créer le fichier**

```typescript
// components/swipe/SwipeDeck.tsx
import { useRef, useState, useCallback, useEffect } from 'react'
import {
  View, Text, Animated, PanResponder, TouchableOpacity,
  StyleSheet, ActivityIndicator,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { useAuthStore } from '../../store/authStore'
import { useSwipeFeed, SwipeItem } from '../../hooks/useSwipeFeed'
import { SwipeCard } from './SwipeCard'

const SWIPE_THRESHOLD = 100  // px de déplacement pour déclencher le swipe

interface LastAction {
  tmdbId:    number
  mediaType: 'movie' | 'tv'
}

interface Props {
  onClose: () => void
}

export function SwipeDeck({ onClose }: Props) {
  const insets      = useSafeAreaInsets()
  const { user }    = useAuthStore()
  const queryClient = useQueryClient()
  const { items, isLoading } = useSwipeFeed()

  const [index, setIndex]               = useState(0)
  const [lastAction, setLastAction]     = useState<LastAction | null>(null)
  const [overlayState, setOverlayState] = useState<'none' | 'yes' | 'no'>('none')
  const [saving, setSaving]             = useState(false)

  // Position de la carte du dessus
  const position = useRef(new Animated.ValueXY()).current

  // Réinitialise la position après chaque carte
  useEffect(() => {
    position.setValue({ x: 0, y: 0 })
    setOverlayState('none')
  }, [index])

  const current = items[index]
  const next    = items[index + 1]
  const after   = items[index + 2]

  // ── Save vers Supabase ──────────────────────────────────────────────────────
  const saveAndAdvance = useCallback(async (
    item: SwipeItem,
    action: 'right' | 'left' | 'star',
    rating?: number,
  ) => {
    if (!user || saving) return
    setSaving(true)
    try {
      if (action === 'right') {
        await supabase.from('user_media').upsert({
          user_id:    user.id,
          tmdb_id:    item.tmdbId,
          media_type: item.mediaType,
          status:     'to_watch',
          title:      item.title,
          poster_path: item.posterPath,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'user_id,tmdb_id' })
      } else if (action === 'left') {
        const rejectedUntil = new Date(Date.now() + 90 * 24 * 3600 * 1000).toISOString()
        await supabase.from('user_media').upsert({
          user_id:        user.id,
          tmdb_id:        item.tmdbId,
          media_type:     item.mediaType,
          status:         'rejected',
          rejected_until: rejectedUntil,
          title:          item.title,
          poster_path:    item.posterPath,
          updated_at:     new Date().toISOString(),
        }, { onConflict: 'user_id,tmdb_id' })
      } else {
        await supabase.from('user_media').upsert({
          user_id:    user.id,
          tmdb_id:    item.tmdbId,
          media_type: item.mediaType,
          status:     'done',
          rating,
          title:      item.title,
          poster_path: item.posterPath,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'user_id,tmdb_id' })
      }
      setLastAction({ tmdbId: item.tmdbId, mediaType: item.mediaType })
      queryClient.invalidateQueries({ queryKey: ['library', user.id] })
      setIndex((i) => i + 1)
    } catch (e) {
      console.error('[SwipeDeck] save error', e)
    } finally {
      setSaving(false)
    }
  }, [user, saving, queryClient])

  // ── Undo ────────────────────────────────────────────────────────────────────
  const handleUndo = useCallback(async () => {
    if (!lastAction || !user) return
    await supabase.from('user_media')
      .delete()
      .eq('user_id', user.id)
      .eq('tmdb_id', lastAction.tmdbId)
    queryClient.invalidateQueries({ queryKey: ['library', user.id] })
    setIndex((i) => Math.max(0, i - 1))
    setLastAction(null)
  }, [lastAction, user, queryClient])

  // ── PanResponder ────────────────────────────────────────────────────────────
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderMove: (_, g) => {
        position.setValue({ x: g.dx, y: g.dy * 0.15 })
        if (g.dx > 40)       setOverlayState('yes')
        else if (g.dx < -40) setOverlayState('no')
        else                  setOverlayState('none')
      },
      onPanResponderRelease: (_, g) => {
        if (g.dx > SWIPE_THRESHOLD) {
          Animated.spring(position, {
            toValue: { x: 600, y: 0 }, useNativeDriver: true,
          }).start(() => {
            // current est capturé dans la closure, on lit items[index] via ref
            swipeRightRef.current?.()
          })
        } else if (g.dx < -SWIPE_THRESHOLD) {
          Animated.spring(position, {
            toValue: { x: -600, y: 0 }, useNativeDriver: true,
          }).start(() => {
            swipeLeftRef.current?.()
          })
        } else {
          Animated.spring(position, {
            toValue: { x: 0, y: 0 }, useNativeDriver: true,
          }).start()
          setOverlayState('none')
        }
      },
    })
  ).current

  // Refs pour éviter les closures périmées dans le PanResponder
  const currentRef    = useRef<SwipeItem | undefined>(current)
  const swipeRightRef = useRef<(() => void) | undefined>(undefined)
  const swipeLeftRef  = useRef<(() => void) | undefined>(undefined)

  useEffect(() => { currentRef.current = current }, [current])

  useEffect(() => {
    swipeRightRef.current = () => {
      if (currentRef.current) saveAndAdvance(currentRef.current, 'right')
    }
    swipeLeftRef.current = () => {
      if (currentRef.current) saveAndAdvance(currentRef.current, 'left')
    }
  }, [saveAndAdvance])

  // ── Rotation interpolée ─────────────────────────────────────────────────────
  const rotate = position.x.interpolate({
    inputRange: [-300, 0, 300],
    outputRange: ['-20deg', '0deg', '20deg'],
    extrapolate: 'clamp',
  })
  const cardStyle = {
    transform: [
      { translateX: position.x },
      { translateY: position.y },
      { rotate },
    ],
  }

  // ── Render ──────────────────────────────────────────────────────────────────
  const remaining = items.length - index

  if (isLoading) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <View style={styles.topbar}>
          <TouchableOpacity onPress={onClose} style={styles.backBtn} hitSlop={8}>
            <Text style={styles.backBtnText}>‹</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.center}>
          <ActivityIndicator color="#6366f1" size="large" />
          <Text style={styles.loadingText}>Chargement...</Text>
        </View>
      </View>
    )
  }

  if (!current) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <View style={styles.topbar}>
          <TouchableOpacity onPress={onClose} style={styles.backBtn} hitSlop={8}>
            <Text style={styles.backBtnText}>‹</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.center}>
          <Text style={styles.doneEmoji}>🎉</Text>
          <Text style={styles.doneTitle}>C'est tout pour l'instant !</Text>
          <Text style={styles.doneText}>Reviens demain pour plus de découvertes</Text>
          <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
            <Text style={styles.closeBtnText}>Retour à l'accueil</Text>
          </TouchableOpacity>
        </View>
      </View>
    )
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      {/* Topbar */}
      <View style={styles.topbar}>
        <TouchableOpacity onPress={onClose} style={styles.backBtn} hitSlop={8}>
          <Text style={styles.backBtnText}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.counter}>{remaining} à découvrir</Text>
        {lastAction ? (
          <TouchableOpacity onPress={handleUndo} style={styles.undoBtn} hitSlop={8}>
            <Text style={styles.undoBtnText}>↩ Annuler</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.undoBtnPlaceholder} />
        )}
      </View>

      {/* Stack de cartes */}
      <View style={styles.deckArea}>
        {/* Carte d'arrière-plan 2 (la plus enfoncée) */}
        {after && (
          <View style={[styles.cardWrap, styles.cardBack2]} pointerEvents="none">
            <SwipeCard item={after} overlayState="none" onStar={() => {}} />
          </View>
        )}

        {/* Carte d'arrière-plan 1 */}
        {next && (
          <View style={[styles.cardWrap, styles.cardBack1]} pointerEvents="none">
            <SwipeCard item={next} overlayState="none" onStar={() => {}} />
          </View>
        )}

        {/* Carte du dessus — avec geste */}
        <Animated.View style={[styles.cardWrap, cardStyle]} {...panResponder.panHandlers}>
          <SwipeCard
            item={current}
            overlayState={overlayState}
            onStar={(rating) => saveAndAdvance(current, 'star', rating)}
          />
        </Animated.View>
      </View>

      {/* Boutons d'action */}
      <View style={[styles.actionRow, { paddingBottom: insets.bottom + 16 }]}>
        <TouchableOpacity
          style={[styles.actionBtn, styles.actionNope]}
          onPress={() => {
            Animated.spring(position, { toValue: { x: -600, y: 0 }, useNativeDriver: true })
              .start(() => saveAndAdvance(current, 'left'))
          }}
          activeOpacity={0.8}
        >
          <Text style={styles.actionBtnText}>❌</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionBtn, styles.actionWatch]}
          onPress={() => {
            Animated.spring(position, { toValue: { x: 600, y: 0 }, useNativeDriver: true })
              .start(() => saveAndAdvance(current, 'right'))
          }}
          activeOpacity={0.8}
        >
          <Text style={styles.actionBtnText}>✅</Text>
        </TouchableOpacity>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: '#070d1a' },
  center:  { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },

  topbar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 10,
  },
  backBtn:     { width: 36, height: 36, borderRadius: 18, backgroundColor: '#1e293b', alignItems: 'center', justifyContent: 'center' },
  backBtnText: { color: '#94a3b8', fontSize: 26, fontWeight: '300', lineHeight: 30, marginTop: -2 },
  counter:     { color: '#475569', fontSize: 13, fontWeight: '600' },
  undoBtn:             { backgroundColor: 'rgba(99,102,241,0.15)', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5 },
  undoBtnText:         { color: '#818cf8', fontSize: 13, fontWeight: '700' },
  undoBtnPlaceholder:  { width: 70 },

  deckArea: {
    flex: 1,
    marginHorizontal: 16,
    marginBottom: 8,
    position: 'relative',
  },
  cardWrap: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    borderRadius: 24,
  },
  cardBack1: { transform: [{ scale: 0.95 }, { translateY: 10 }] },
  cardBack2: { transform: [{ scale: 0.90 }, { translateY: 20 }] },

  actionRow: {
    flexDirection: 'row', justifyContent: 'center', gap: 32,
    paddingHorizontal: 32, paddingTop: 8,
  },
  actionBtn:   { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  actionNope:  { backgroundColor: 'rgba(239,68,68,0.15)', borderWidth: 2, borderColor: 'rgba(239,68,68,0.4)' },
  actionWatch: { backgroundColor: 'rgba(16,185,129,0.15)', borderWidth: 2, borderColor: 'rgba(16,185,129,0.4)' },
  actionBtnText: { fontSize: 26 },

  loadingText: { color: '#475569', marginTop: 16, fontSize: 15 },
  doneEmoji:   { fontSize: 56, marginBottom: 16 },
  doneTitle:   { color: '#fff', fontSize: 22, fontWeight: '800', marginBottom: 8 },
  doneText:    { color: '#64748b', fontSize: 15, textAlign: 'center', marginBottom: 32 },
  closeBtn:    { backgroundColor: '#6366f1', borderRadius: 16, paddingHorizontal: 28, paddingVertical: 14 },
  closeBtnText:{ color: '#fff', fontWeight: '700', fontSize: 16 },
})
```

- [ ] **Step 2 : Vérification manuelle**

Le composant ne peut pas être testé isolément sans l'intégration dans `index.tsx`. Passe à la Task 5.

- [ ] **Step 3 : Commit**

```bash
git add components/swipe/SwipeDeck.tsx
git commit -m "feat: add SwipeDeck with PanResponder, undo, Supabase save"
```

---

### Task 5 : Intégration dans `app/(tabs)/index.tsx`

**Files:**
- Modify: `app/(tabs)/index.tsx`

Ajoute le bouton "Mode Swipe" dans le header et le `Modal` plein écran qui contient `SwipeDeck`.

- [ ] **Step 1 : Ajouter les imports**

En haut de `app/(tabs)/index.tsx`, ajoute après les imports existants :
```typescript
import { useState } from 'react'   // déjà présent, ne pas dupliquer
import { Modal } from 'react-native'
import { SwipeDeck } from '../../components/swipe/SwipeDeck'
```

> Note : `useState` est déjà importé dans le fichier. N'ajoute pas de doublon.

- [ ] **Step 2 : Ajouter l'état swipeMode**

Dans `HomeScreen()`, après la ligne `const [platformPickerOpen, setplatformPickerOpen] = useState(false)`, ajoute :
```typescript
const [swipeMode, setSwipeMode] = useState(false)
```

- [ ] **Step 3 : Modifier le header pour ajouter le bouton "Mode Swipe"**

Remplace le bloc `{/* Header */}` (lignes 134–142 dans le fichier original) par :

```tsx
{/* Header */}
<View style={[styles.header, { paddingTop: insets.top + 8 }]}>
  <Text style={styles.greeting}>{getGreeting()}</Text>
  <View style={{ flexDirection: 'row', gap: 8 }}>
    <TouchableOpacity
      onPress={() => setSwipeMode(true)}
      style={styles.swipeModeBtn}
      activeOpacity={0.85}
    >
      <Text style={styles.swipeModeBtnText}>🃏 Swipe</Text>
    </TouchableOpacity>
    <TouchableOpacity
      onPress={() => router.push('/(tabs)/search')}
      style={styles.searchBtn}
    >
      <Text style={styles.searchIcon}>🔍</Text>
    </TouchableOpacity>
  </View>
</View>
```

- [ ] **Step 4 : Ajouter le Modal juste avant la fermeture du `<View style={styles.root}>`**

Juste avant la dernière `</View>` de `HomeScreen` (après `<PlatformPickerModal ... />`), ajoute :

```tsx
<Modal
  visible={swipeMode}
  animationType="slide"
  presentationStyle="fullScreen"
  onRequestClose={() => setSwipeMode(false)}
>
  <SwipeDeck onClose={() => setSwipeMode(false)} />
</Modal>
```

- [ ] **Step 5 : Ajouter les styles manquants**

Dans `StyleSheet.create({...})` de `index.tsx`, ajoute après `searchIcon` :

```typescript
swipeModeBtn: {
  backgroundColor: '#6366f1',
  borderRadius: 20,
  paddingHorizontal: 14,
  paddingVertical: 8,
  justifyContent: 'center',
  alignItems: 'center',
},
swipeModeBtnText: {
  color: '#fff',
  fontSize: 13,
  fontWeight: '700',
},
```

- [ ] **Step 6 : Test manuel complet**

Lance l'app (`expo start`) et vérifie :

1. Le bouton "🃏 Swipe" est visible dans le header de l'accueil
2. Un tap ouvre le modal plein écran (tab bar cachée)
3. Des cartes s'affichent avec poster + titre + étoiles
4. Swipe à droite → carte disparaît vers la droite, overlay vert "✅ À VOIR"
5. Swipe à gauche → carte disparaît vers la gauche, overlay rouge "❌ PAS INTÉRESSÉ"
6. Tap sur une étoile → carte disparaît, note enregistrée
7. Bouton "↩ Annuler" apparaît après la première action, fonctionne
8. Bouton "‹" en haut → ferme le modal, retour à l'accueil
9. Dans Supabase Table Editor → user_media : les lignes créées ont les bons statuts

- [ ] **Step 7 : Commit final**

```bash
git add app/(tabs)/index.tsx
git commit -m "feat: swipe mode – Tinder de films depuis l'accueil"
```

---

## Self-Review

**Spec coverage :**
- ✅ Bouton sur l'accueil → swipe mode
- ✅ Swipe droite = `to_watch`
- ✅ Swipe gauche = `rejected` + `rejected_until = +90j`
- ✅ Étoiles = `done` + `rating`
- ✅ Undo (1 niveau)
- ✅ Navbar cachée (Modal fullScreen)
- ✅ Feed : TMDB discover + similar + trending + AI cache
- ✅ Filtre films déjà en bibliothèque
- ✅ Zéro nouvelle dépendance npm

**Type consistency :**
- `SwipeItem` défini dans `useSwipeFeed.ts`, réimporté dans `SwipeCard.tsx` et `SwipeDeck.tsx` ✅
- `saveAndAdvance` signature identique partout ✅
- `overlayState: 'none' | 'yes' | 'no'` cohérent entre SwipeDeck et SwipeCard ✅

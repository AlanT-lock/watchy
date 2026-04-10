import { useRef, useState } from 'react'
import {
  View, Text, Image, ScrollView, TouchableOpacity,
  StyleSheet, ActivityIndicator, Alert, Dimensions, NativeScrollEvent,
  NativeSyntheticEvent,
} from 'react-native'
import { useLocalSearchParams, router } from 'expo-router'
import { LinearGradient } from 'expo-linear-gradient'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQuery } from '@tanstack/react-query'
import { useMediaDetail } from '../../hooks/useMediaDetail'
import { useLibrary } from '../../hooks/useLibrary'
import { useWatchProviders } from '../../hooks/useWatchProviders'
import { useProfile } from '../../hooks/useProfile'
import { useAuthStore } from '../../store/authStore'
import { useAISimilar } from '../../hooks/useAIRecommendations'
import { tmdb } from '../../lib/tmdb'
import { MediaType, MediaStatus, StreamingProvider } from '../../types'

const { height: SCREEN_HEIGHT } = Dimensions.get('window')
const BACKDROP_HEIGHT = SCREEN_HEIGHT * 0.45

// ─── Helpers ──────────────────────────────────────────────────────────────────
function formatRuntime(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m}min`
  if (m === 0) return `${h}h`
  return `${h}h ${m}min`
}

function formatVoteCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${Math.round(n / 1_000)}k`
  return String(n)
}

function ratingColor(score: number): string {
  if (score < 5) return '#ef4444'
  if (score < 7) return '#f97316'
  if (score < 8.5) return '#22c55e'
  return '#3b82f6'
}

// ─── Sub-components ───────────────────────────────────────────────────────────
function Overview({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false)
  return (
    <TouchableOpacity onPress={() => setExpanded((v) => !v)} activeOpacity={0.8}>
      <Text style={styles.overview} numberOfLines={expanded ? undefined : 3}>
        {text}
      </Text>
      <Text style={styles.overviewToggle}>{expanded ? 'Voir moins ↑' : 'Voir plus ↓'}</Text>
    </TouchableOpacity>
  )
}

function SectionTitle({ children }: { children: string }) {
  return <Text style={styles.sectionTitle}>{children}</Text>
}

// ─── Main screen ──────────────────────────────────────────────────────────────
export default function MediaDetailScreen() {
  const { id, type } = useLocalSearchParams<{ id: string; type: MediaType }>()
  const numId = Number(id)

  const { data: media, isLoading } = useMediaDetail(numId, type)
  const { addToLibrary, updateStatus, getLibraryEntry } = useLibrary()
  const entry = getLibraryEntry(numId)
  const { data: providers = [] } = useWatchProviders(type, numId)
  const { user } = useAuthStore()
  const { profile } = useProfile(user?.id ?? '')
  const insets = useSafeAreaInsets()
  const scrollY = useRef(0)

  // Platefomes utilisateur
  const platforms = (profile?.streaming_platforms as StreamingProvider[] | null) ?? []
  const providerIds = platforms.map((p) => p.provider_id)
  const hasPlatforms = providerIds.length > 0

  // Genres du media courant (dispo dès que media est chargé)
  const genres: { id: number; name: string }[] = (media as any)?.genres ?? []
  const genreIds = genres.map((g) => g.id)

  // Casting
  const { data: credits } = useQuery({
    queryKey: ['credits', type, id],
    queryFn: () => tmdb.getCredits(type, numId),
    staleTime: 30 * 60_000,
    enabled: !!id,
  })
  const cast = (credits?.cast ?? []).slice(0, 12)

  // Contenu similaire — algo TMDB /recommendations (cast + crew + keywords + genres)
  // Bien plus précis que le genre-discover. Pour enrichir avec filtre plateforme,
  // on croise aussi avec keywords + discover si plateformes définies.
  const { data: similarItems = [] } = useQuery({
    queryKey: ['similar_detail', type, id, hasPlatforms ? providerIds : []],
    queryFn: async () => {
      // Source primaire : algo TMDB recommendations
      const [recoRes, similarRes] = await Promise.all([
        tmdb.getRecommendations(type, numId),
        tmdb.getSimilar(type, numId),
      ])

      // Fusion + dédupliq des deux sources
      const seen = new Set<number>([numId])
      const merged: any[] = []
      for (const r of [...recoRes.results, ...similarRes.results]) {
        if (!seen.has(r.id) && (r.vote_count ?? 0) >= 30 && (r.vote_average ?? 0) >= 5) {
          seen.add(r.id)
          merged.push(r)
        }
      }

      // Si plateformes définies, on filtre par keywords pour avoir les résultats
      // les plus pertinents ET disponibles sur les plateformes
      if (hasPlatforms && genreIds.length > 0) {
        try {
          const keywords = await tmdb.getKeywords(type, numId)
          const kwIds = keywords.slice(0, 5).map((k) => k.id)
          if (kwIds.length > 0) {
            const extra: Record<string, string> = {
              with_keywords: kwIds.join('|'),
              sort_by: 'vote_average.desc',
              'vote_count.gte': '50',
              with_watch_providers: providerIds.join('|'),
              watch_region: 'FR',
            }
            const { results: kwResults } = type === 'movie'
              ? await tmdb.discoverMovies([], 1, extra)
              : await tmdb.discoverTv([], 1, extra)

            for (const r of kwResults) {
              if (!seen.has(r.id)) {
                seen.add(r.id)
                merged.unshift(r) // priorité aux résultats sur plateforme
              }
            }
          }
        } catch { /* keywords optionnel */ }
      }

      return merged.slice(0, 18).map((r: any) => ({
        id: r.id,
        title: r.title ?? r.name ?? '',
        poster_path: r.poster_path ?? null,
        vote_average: r.vote_average ?? 0,
      }))
    },
    enabled: !isLoading && !!id,
    staleTime: 10 * 60_000,
  })

  // Similaires IA — données extraites de media une fois chargé (ou chaînes vides)
  const aiTitle    = !isLoading && media ? (type === 'movie' ? (media as any).title : (media as any).name) ?? '' : ''
  const aiYear     = !isLoading && media ? ((type === 'movie' ? (media as any).release_date : (media as any).first_air_date) ?? '').slice(0, 4) : ''
  const aiGenres   = !isLoading && media ? ((media as any).genres ?? []).map((g: any) => g.name) : []
  const aiSynopsis = !isLoading && media ? ((media as any).overview ?? '') : ''

  const { data: aiSimilar = [], isLoading: aiSimilarLoading } = useAISimilar({
    mediaId:    numId,
    mediaType:  type,
    mediaTitle: aiTitle,
    mediaYear:  aiYear,
    genres:     aiGenres,
    synopsis:   aiSynopsis,
    enabled:    !isLoading && !!media,
  })

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollY.current = e.nativeEvent.contentOffset.y
  }

  const handleScrollEndDrag = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetY = e.nativeEvent.contentOffset.y
    const velocityY = e.nativeEvent.velocity?.y ?? 0
    if (offsetY <= 0 && velocityY < -0.5) router.back()
  }

  if (isLoading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color="#6366f1" size="large" />
      </View>
    )
  }
  if (!media) return null

  const title = type === 'movie' ? (media as any).title : (media as any).name
  const date = (type === 'movie' ? (media as any).release_date : (media as any).first_air_date)?.slice(0, 4)
  const backdrop = tmdb.getBackdropUrl(media.backdrop_path)

  const communityScore: number = media.vote_average ?? 0
  const communityVotes: number = (media as any).vote_count ?? 0

  const runtime: string | null = type === 'movie' && (media as any).runtime
    ? formatRuntime((media as any).runtime) : null
  const episodeRunTime: number | null = type === 'tv'
    ? ((media as any).episode_run_time?.[0] ?? null) : null
  const numberOfSeasons: number | null = type === 'tv'
    ? ((media as any).number_of_seasons ?? null) : null

  const STATUS_LABELS: Record<MediaStatus, string> = {
    to_watch: '📌 À voir',
    watching: '▶ En cours',
    done: '✓ Terminé',
    rejected: '',
  }

  const handleAdd = async (status: MediaStatus) => {
    try {
      await addToLibrary({
        tmdb_id: numId,
        media_type: type,
        status,
        title,
        poster_path: media.poster_path,
        genres: genres.length > 0 ? genres : undefined,
      })
    } catch (e: any) {
      Alert.alert('Erreur', e.message)
    }
  }

  const handleUpdateStatus = async (status: MediaStatus) => {
    if (!entry) return
    try {
      await updateStatus({ id: entry.id, status })
    } catch (e: any) {
      Alert.alert('Erreur', e.message)
    }
  }

  const userStars = entry?.rating
    ? '★'.repeat(entry.rating) + '☆'.repeat(5 - entry.rating)
    : null

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scroll}
        scrollEventThrottle={16}
        onScroll={handleScroll}
        onScrollEndDrag={handleScrollEndDrag}
        bounces
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
      >
        {/* Backdrop */}
        <View style={{ height: BACKDROP_HEIGHT }}>
          {backdrop ? (
            <Image source={{ uri: backdrop }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          ) : (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: '#1e293b' }]} />
          )}
          <LinearGradient
            colors={['transparent', 'rgba(15,23,42,0.6)', '#0f172a']}
            locations={[0, 0.6, 1]}
            style={StyleSheet.absoluteFill}
          />
        </View>

        {/* Content */}
        <View style={styles.content}>
          {/* Title + meta */}
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.meta}>{type === 'movie' ? 'Film' : 'Série'} · {date}</Text>

          {/* Info chips */}
          {(runtime || episodeRunTime || numberOfSeasons) && (
            <View style={styles.chips}>
              {runtime && (
                <View style={styles.chip}><Text style={styles.chipText}>🕐 {runtime}</Text></View>
              )}
              {episodeRunTime && (
                <View style={styles.chip}><Text style={styles.chipText}>🕐 ~{episodeRunTime}min / ép.</Text></View>
              )}
              {numberOfSeasons && (
                <View style={styles.chip}>
                  <Text style={styles.chipText}>📺 {numberOfSeasons} saison{numberOfSeasons > 1 ? 's' : ''}</Text>
                </View>
              )}
            </View>
          )}

          {/* ── Ratings ── */}
          <View style={styles.ratingsCard}>
            {/* Community */}
            <View style={styles.ratingBlock}>
              <Text style={styles.ratingBlockLabel}>Note communauté</Text>
              <View style={styles.ratingRow}>
                <Text style={[styles.ratingScore, { color: ratingColor(communityScore) }]}>
                  {communityScore.toFixed(1)}
                </Text>
                <Text style={styles.ratingMax}>/10</Text>
              </View>
              {communityVotes > 0 && (
                <Text style={styles.ratingVotes}>{formatVoteCount(communityVotes)} votes</Text>
              )}
            </View>

            {/* User rating (if exists) */}
            {userStars && (
              <>
                <View style={styles.ratingsDivider} />
                <View style={styles.ratingBlock}>
                  <Text style={styles.ratingBlockLabel}>Ma note</Text>
                  <Text style={styles.ratingStars}>{userStars}</Text>
                  <Text style={styles.ratingVotes}>{entry!.rating}/5</Text>
                </View>
              </>
            )}
          </View>

          {/* Genres */}
          {genres.length > 0 && (
            <View style={styles.chips}>
              {genres.map((g) => (
                <View key={g.id} style={styles.genreChip}>
                  <Text style={styles.genreChipText}>{g.name}</Text>
                </View>
              ))}
            </View>
          )}

          {/* Providers */}
          {providers.length > 0 && (
            <View style={styles.providers}>
              {providers.map((p) => (
                <Image
                  key={p.provider_id}
                  source={{ uri: tmdb.getProviderLogoUrl(p.logo_path) }}
                  style={styles.providerLogo}
                />
              ))}
              <Text style={styles.providersLabel}>Disponible en streaming</Text>
            </View>
          )}

          {/* Overview */}
          {media.overview ? <Overview text={media.overview} /> : null}

          {/* ── Action buttons ── */}
          {!entry ? (
            <View style={styles.addRow}>
              <TouchableOpacity style={[styles.addBtn, styles.addBtnWatch]} onPress={() => handleAdd('to_watch')} activeOpacity={0.85}>
                <Text style={styles.addBtnText}>📌 À voir</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.addBtn, styles.addBtnWatching]} onPress={() => handleAdd('watching')} activeOpacity={0.85}>
                <Text style={styles.addBtnText}>▶ En cours</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.addBtn, styles.addBtnDone]} onPress={() => handleAdd('done')} activeOpacity={0.85}>
                <Text style={styles.addBtnText}>✓ Terminé</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.libraryActions}>
              <Text style={styles.inLibrary}>✓ Dans ta bibliothèque</Text>
              <View style={styles.statusRow}>
                {(['to_watch', 'watching', 'done'] as MediaStatus[]).map((s) => (
                  <TouchableOpacity
                    key={s}
                    style={[styles.statusChip, entry.status === s && styles.statusChipActive]}
                    onPress={() => handleUpdateStatus(s)}
                  >
                    <Text style={[styles.statusChipText, entry.status === s && styles.statusChipTextActive]}>
                      {STATUS_LABELS[s]}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={styles.libraryBtns}>
                {type === 'tv' && (
                  <TouchableOpacity
                    style={styles.libraryBtn}
                    onPress={() => router.push(`/series/${id}/progress?userMediaId=${entry.id}`)}
                  >
                    <Text style={styles.libraryBtnText}>📺 Suivre les épisodes</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={[styles.libraryBtn, styles.libraryBtnReview]}
                  onPress={() => router.push(`/review/${id}?type=${type}`)}
                >
                  <Text style={styles.libraryBtnText}>
                    ⭐ {entry.rating ? `Ma note : ${entry.rating}/5 · Modifier` : 'Noter & critiquer'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* ── Casting ── */}
          {cast.length > 0 && (
            <View style={styles.section}>
              <SectionTitle>Casting</SectionTitle>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.castList}>
                {cast.map((actor: any) => (
                  <View key={actor.id} style={styles.actorCard}>
                    {actor.profile_path ? (
                      <Image
                        source={{ uri: `https://image.tmdb.org/t/p/w185${actor.profile_path}` }}
                        style={styles.actorPhoto}
                      />
                    ) : (
                      <View style={[styles.actorPhoto, styles.actorPhotoEmpty]}>
                        <Text style={{ fontSize: 26 }}>👤</Text>
                      </View>
                    )}
                    <Text style={styles.actorName} numberOfLines={2}>{actor.name}</Text>
                    {actor.character ? (
                      <Text style={styles.actorRole} numberOfLines={1}>{actor.character}</Text>
                    ) : null}
                  </View>
                ))}
              </ScrollView>
            </View>
          )}

          {/* ── Similaires TMDB ── */}
          {similarItems.length > 0 && (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <SectionTitle>{type === 'movie' ? 'Films similaires' : 'Séries similaires'}</SectionTitle>
                {hasPlatforms && (
                  <Text style={styles.sectionBadge}>📺 tes plateformes</Text>
                )}
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.similarList}>
                {similarItems.map((item: any) => (
                  <TouchableOpacity
                    key={item.id}
                    style={styles.similarCard}
                    onPress={() => router.push(`/media/${item.id}?type=${type}`)}
                    activeOpacity={0.85}
                  >
                    {item.poster_path ? (
                      <Image
                        source={{ uri: tmdb.getPosterUrl(item.poster_path)! }}
                        style={styles.similarPoster}
                      />
                    ) : (
                      <View style={[styles.similarPoster, styles.similarPosterEmpty]}>
                        <Text style={styles.similarPosterEmptyText} numberOfLines={3}>{item.title}</Text>
                      </View>
                    )}
                    {item.vote_average > 0 && (
                      <View style={styles.similarRatingBadge}>
                        <Text style={[styles.similarRatingText, { color: ratingColor(item.vote_average) }]}>
                          ★ {item.vote_average.toFixed(1)}
                        </Text>
                      </View>
                    )}
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          )}

          {/* ── Similaires IA ── */}
          {(aiSimilarLoading || aiSimilar.length > 0) && (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <SectionTitle>✦ Sélection IA</SectionTitle>
                <Text style={styles.sectionBadge}>Recommandé par l'IA</Text>
              </View>
              {aiSimilarLoading ? (
                <ActivityIndicator color="#6366f1" style={{ marginVertical: 16 }} />
              ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.similarList}>
                  {aiSimilar.map((item) => (
                    <TouchableOpacity
                      key={item.id}
                      style={styles.similarCard}
                      onPress={() => router.push(`/media/${item.id}?type=${item.media_type}`)}
                      activeOpacity={0.85}
                    >
                      {item.poster_path ? (
                        <Image
                          source={{ uri: tmdb.getPosterUrl(item.poster_path)! }}
                          style={styles.similarPoster}
                        />
                      ) : (
                        <View style={[styles.similarPoster, styles.similarPosterEmpty]}>
                          <Text style={styles.similarPosterEmptyText} numberOfLines={3}>{item.title}</Text>
                        </View>
                      )}
                      {item.vote_average > 0 && (
                        <View style={styles.similarRatingBadge}>
                          <Text style={[styles.similarRatingText, { color: ratingColor(item.vote_average) }]}>
                            ★ {item.vote_average.toFixed(1)}
                          </Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Floating header */}
      <View style={[styles.floatingHeader, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backIcon}>‹</Text>
        </TouchableOpacity>
        <View style={styles.pill} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  scroll: { flex: 1 },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f172a' },

  floatingHeader: {
    position: 'absolute', top: 0, left: 0, right: 0,
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 16, paddingBottom: 12,
  },
  backBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center', justifyContent: 'center',
  },
  backIcon: { color: '#fff', fontSize: 28, fontWeight: '300', lineHeight: 32, marginTop: -2 },
  pill: {
    position: 'absolute', top: 10,
    alignSelf: 'center', left: '50%', marginLeft: -20,
    width: 40, height: 4, borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.35)',
  },

  content: { paddingHorizontal: 16, marginTop: -24 },
  title: { color: '#fff', fontSize: 24, fontWeight: '800', marginBottom: 4 },
  meta: { color: '#64748b', fontSize: 14, marginBottom: 10 },

  // Info chips + genre chips shared
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  chip: {
    backgroundColor: '#1e293b', borderRadius: 10,
    paddingHorizontal: 10, paddingVertical: 5,
    borderWidth: 1, borderColor: '#334155',
  },
  chipText: { color: '#cbd5e1', fontSize: 13, fontWeight: '600' },
  genreChip: {
    paddingHorizontal: 10, paddingVertical: 4,
    borderRadius: 12, backgroundColor: '#1e293b',
    borderWidth: 1, borderColor: '#334155',
  },
  genreChipText: { color: '#94a3b8', fontSize: 12 },

  // Ratings card
  ratingsCard: {
    flexDirection: 'row',
    backgroundColor: '#1e293b', borderRadius: 16,
    padding: 14, marginBottom: 14,
    borderWidth: 1, borderColor: '#334155',
  },
  ratingBlock: { flex: 1, alignItems: 'center' },
  ratingBlockLabel: { color: '#64748b', fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 },
  ratingRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 2 },
  ratingScore: { fontSize: 26, fontWeight: '800' },
  ratingMax: { color: '#475569', fontSize: 14, marginBottom: 3 },
  ratingVotes: { color: '#475569', fontSize: 11, marginTop: 3 },
  ratingStars: { color: '#f59e0b', fontSize: 18, letterSpacing: 1, marginVertical: 2 },
  ratingsDivider: { width: 1, backgroundColor: '#334155', marginVertical: 4 },

  // Providers
  providers: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  providerLogo: { width: 36, height: 36, borderRadius: 8 },
  providersLabel: { color: '#64748b', fontSize: 12, marginLeft: 2 },

  // Overview
  overview: { color: '#94a3b8', fontSize: 15, lineHeight: 22, marginBottom: 6 },
  overviewToggle: { color: '#6366f1', fontSize: 14, fontWeight: '600', marginBottom: 20 },

  // Add buttons row (3 côte à côte)
  addRow: { flexDirection: 'row', gap: 8, marginBottom: 28 },
  addBtn: { flex: 1, borderRadius: 12, paddingVertical: 13, alignItems: 'center', justifyContent: 'center' },
  addBtnWatch: { backgroundColor: '#3b82f6' },
  addBtnWatching: { backgroundColor: '#f59e0b' },
  addBtnDone: { backgroundColor: '#22c55e' },
  addBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },

  // Already in library
  libraryActions: { gap: 10, marginBottom: 28 },
  inLibrary: { color: '#22c55e', fontSize: 15, fontWeight: '600' },
  statusRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  statusChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: '#1e293b' },
  statusChipActive: { backgroundColor: '#3b82f6' },
  statusChipText: { color: '#64748b', fontSize: 13 },
  statusChipTextActive: { color: '#fff', fontWeight: '600' },
  libraryBtns: { gap: 8 },
  libraryBtn: { backgroundColor: '#3b82f6', borderRadius: 10, padding: 13, alignItems: 'center' },
  libraryBtnReview: { backgroundColor: '#6d28d9' },
  libraryBtnText: { color: '#fff', fontWeight: '600', fontSize: 14 },

  // Sections
  section: { marginBottom: 28 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  sectionTitle: { color: '#fff', fontSize: 17, fontWeight: '800', marginBottom: 12 },
  sectionBadge: { color: '#6366f1', fontSize: 12, fontWeight: '600' },

  // Cast
  castList: { gap: 12, paddingRight: 16 },
  actorCard: { width: 80, alignItems: 'center' },
  actorPhoto: { width: 72, height: 72, borderRadius: 36, marginBottom: 6, backgroundColor: '#1e293b' },
  actorPhotoEmpty: { justifyContent: 'center', alignItems: 'center' },
  actorName: { color: '#e2e8f0', fontSize: 11, fontWeight: '700', textAlign: 'center' },
  actorRole: { color: '#64748b', fontSize: 10, textAlign: 'center', marginTop: 1 },

  // Similar
  similarList: { gap: 10, paddingRight: 16 },
  similarCard: { width: 110, borderRadius: 10, overflow: 'hidden' },
  similarPoster: { width: 110, height: 165, borderRadius: 10, backgroundColor: '#1e293b' },
  similarPosterEmpty: { justifyContent: 'center', alignItems: 'center', padding: 8 },
  similarPosterEmptyText: { color: '#475569', fontSize: 10, textAlign: 'center' },
  similarRatingBadge: {
    position: 'absolute', top: 5, left: 5,
    backgroundColor: 'rgba(0,0,0,0.82)', borderRadius: 6,
    paddingHorizontal: 5, paddingVertical: 2,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
  },
  similarRatingText: { fontSize: 10, fontWeight: '800' },
})

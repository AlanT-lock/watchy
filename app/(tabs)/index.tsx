import { useRef, useState, useEffect } from 'react'
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, Image, Modal } from 'react-native'
import { SwipeDeck } from '../../components/swipe/SwipeDeck'
import Animated, {
  useSharedValue,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  interpolate,
  withSpring,
  runOnJS,
  Extrapolation,
} from 'react-native-reanimated'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { tmdb } from '../../lib/tmdb'
import { useLibrary } from '../../hooks/useLibrary'
import { useRecommendations } from '../../hooks/useRecommendations'
import { useAIForYou } from '../../hooks/useAIRecommendations'
import { MediaCard } from '../../components/media/MediaCard'
import { PosterRow } from '../../components/media/PosterRow'
import { PlatformPickerModal } from '../../components/PlatformPickerModal'
import { PullToRefreshIndicator } from '../../components/PullToRefreshIndicator'
import { StreamingProvider } from '../../types'

// Pull threshold in px before refresh fires
const PULL_THRESHOLD = 80

function getGreeting() {
  const h = new Date().getHours()
  if (h < 6) return 'Encore debout ? 🌙'
  if (h < 12) return 'Bonjour ☀️'
  if (h < 18) return 'Bonne après-midi 🎬'
  return 'Bonsoir 🍿'
}

export default function HomeScreen() {
  const insets = useSafeAreaInsets()
  const { entries, isLoading } = useLibrary()
  const {
    forYou, forYouLoading, similar, similarLoading, similarTitles,
    trending, trendingLoading,
    shortMovies, shortMoviesLoading,
    hasPlatforms, platforms, refresh, isRefreshing,
  } = useRecommendations()

  const [platformPickerOpen, setPlatformPickerOpen] = useState(false)
  const [swipeMode, setSwipeMode] = useState(false)
  // ── Recommandations IA ───────────────────────────────────────────────────────
  const { data: aiFilms = [], isLoading: aiLoading, error: aiError } = useAIForYou()

  // Log d'erreur visible en dev
  useEffect(() => {
    if (aiError) console.error('[HomeScreen] AI error:', aiError)
  }, [aiError])

  // ── Pull-to-refresh ──────────────────────────────────────────────────────────
  const pullY       = useSharedValue(0)   // raw overscroll distance (px)
  const pullProgress = useSharedValue(0)  // normalised [0, 1]
  const triggered   = useRef(false)

  const triggerRefresh = () => {
    if (!isRefreshing && !triggered.current) {
      triggered.current = true
      refresh().finally(() => { triggered.current = false })
    }
  }

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (e) => {
      const y = e.contentOffset.y
      if (y < 0) {
        pullY.value = -y
        pullProgress.value = interpolate(-y, [0, PULL_THRESHOLD], [0, 1], Extrapolation.CLAMP)
      } else {
        pullY.value = 0
        pullProgress.value = 0
      }
    },
    onEndDrag: (e) => {
      const y = e.contentOffset.y
      if (y <= -PULL_THRESHOLD) {
        runOnJS(triggerRefresh)()
      }
      pullProgress.value = withSpring(0, { damping: 20, stiffness: 200 })
      pullY.value = withSpring(0, { damping: 20, stiffness: 200 })
    },
  })

  // Indicator sits at the top, just below the notch
  const indicatorStyle = useAnimatedStyle(() => ({
    opacity: interpolate(pullProgress.value, [0.05, 0.25], [0, 1], Extrapolation.CLAMP),
    transform: [{
      translateY: interpolate(
        pullProgress.value,
        [0, 1],
        [-32, 0],
        Extrapolation.CLAMP,
      ),
    }],
  }))

  // ── Content ─────────────────────────────────────────────────────────────────
  const watching  = entries.filter((e) => e.status === 'watching')
  const toWatch   = entries.filter((e) => e.status === 'to_watch').slice(0, 5)
  const hasLibrary = entries.length > 0
  const hasRecos   = forYou.length > 0 || similar.length > 0 || trending.length > 0

  if (isLoading) return <ActivityIndicator style={{ flex: 1 }} color="#6366f1" />

  return (
    <View style={styles.root}>
      {/* Custom pull-to-refresh indicator (fixed overlay) */}
      <Animated.View
        style={[
          styles.indicatorWrap,
          { top: insets.top + 10 },
          indicatorStyle,
        ]}
        pointerEvents="none"
      >
        <PullToRefreshIndicator pullProgress={pullProgress} isRefreshing={isRefreshing} />
      </Animated.View>

      <Animated.ScrollView
        style={styles.container}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        showsVerticalScrollIndicator={false}
        bounces
        onScroll={scrollHandler}
        scrollEventThrottle={16}
      >
        {/* Extra space at top so indicator isn't immediately hidden by content */}
        {isRefreshing && <View style={styles.refreshSpacer} />}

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

        {/* Platform bar */}
        <PlatformBar
          hasPlatforms={hasPlatforms}
          platforms={platforms}
          onOpenPicker={() => setPlatformPickerOpen(true)}
        />

        {/* En cours */}
        {watching.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>▶ Continuer</Text>
            {watching.slice(0, 3).map((item) => (
              <MediaCard
                key={item.id}
                item={item}
                title={item.title ?? undefined}
                posterPath={item.poster_path}
              />
            ))}
          </View>
        )}

        {/* Featured reco */}
        {forYou.length > 0 && !forYouLoading && (
          <FeaturedCard item={forYou[0]} />
        )}

        {/* Pour toi */}
        <PosterRow
          title="Pour toi"
          subtitle="D'après tes genres et préférences"
          items={forYou.slice(1)}
          loading={forYouLoading}
        />

        {/* Sélection IA personnalisée */}
        {(aiLoading || aiFilms.length > 0) && (
          <PosterRow
            title="✦ Sélection pour toi"
            subtitle="Recommandé par l'IA selon tes goûts"
            items={aiFilms.map((f) => ({
              id:           f.id,
              title:        f.title,
              poster_path:  f.poster_path,
              media_type:   f.media_type,
              vote_average: f.vote_average,
            }))}
            loading={aiLoading}
          />
        )}

        {/* Parce que tu as regardé */}
        {(similarLoading || similar.length > 0) && (
          <PosterRow
            title="Parce que tu as regardé"
            subtitle={similarTitles.length > 0 ? similarTitles.join(', ') : undefined}
            items={similar}
            loading={similarLoading}
          />
        )}

        {/* Films courts */}
        <PosterRow
          title="Films de moins de 90 min"
          subtitle="Du cinéma sans prise de tête"
          items={shortMovies}
          loading={shortMoviesLoading}
        />

        {/* Tendances */}
        <PosterRow
          title="Tendances cette semaine"
          items={trending}
          loading={trendingLoading}
        />

        {/* À voir */}
        {toWatch.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>📌 À voir ensuite</Text>
            {toWatch.map((item) => (
              <MediaCard
                key={item.id}
                item={item}
                title={item.title ?? undefined}
                posterPath={item.poster_path}
              />
            ))}
          </View>
        )}

        {/* Empty state */}
        {!hasLibrary && !hasRecos && (
          <View style={styles.empty}>
            <Text style={styles.emptyEmoji}>🎬</Text>
            <Text style={styles.emptyTitle}>Commence ton aventure</Text>
            <Text style={styles.emptyText}>
              Recherche un film ou une série pour démarrer ta bibliothèque.
            </Text>
            <TouchableOpacity
              style={styles.cta}
              onPress={() => router.push('/(tabs)/search')}
            >
              <Text style={styles.ctaText}>Explorer</Text>
            </TouchableOpacity>
          </View>
        )}
      </Animated.ScrollView>

      <PlatformPickerModal
        visible={platformPickerOpen}
        onClose={() => setPlatformPickerOpen(false)}
      />

      <Modal
        visible={swipeMode}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setSwipeMode(false)}
      >
        <SwipeDeck onClose={() => setSwipeMode(false)} />
      </Modal>
    </View>
  )
}

// ─── Platform bar ──────────────────────────────────────────────────────────────
function PlatformBar({
  hasPlatforms,
  platforms,
  onOpenPicker,
}: {
  hasPlatforms: boolean
  platforms: StreamingProvider[]
  onOpenPicker: () => void
}) {
  if (hasPlatforms) {
    const visible = platforms.slice(0, 4)
    const extra   = platforms.length - 4
    return (
      <TouchableOpacity
        style={styles.platformBar}
        onPress={onOpenPicker}
        activeOpacity={0.8}
      >
        <View style={styles.platformLogos}>
          {visible.map((p) => (
            <Image
              key={p.provider_id}
              source={{ uri: tmdb.getProviderLogoUrl(p.logo_path) }}
              style={styles.platformLogoImg}
            />
          ))}
          {extra > 0 && (
            <View style={styles.platformExtra}>
              <Text style={styles.platformExtraText}>+{extra}</Text>
            </View>
          )}
        </View>
        <Text style={styles.platformBarLabel}>Sur tes plateformes</Text>
        <Text style={styles.platformBarEdit}>Modifier ›</Text>
      </TouchableOpacity>
    )
  }
  return (
    <TouchableOpacity
      style={styles.platformSetupBar}
      onPress={onOpenPicker}
      activeOpacity={0.8}
    >
      <Text style={styles.platformSetupText}>
        📺 Ajoute tes plateformes pour personnaliser tes recos
      </Text>
      <Text style={styles.platformSetupArrow}>›</Text>
    </TouchableOpacity>
  )
}

// ─── Featured card ─────────────────────────────────────────────────────────────
function FeaturedCard({
  item,
}: {
  item: {
    id: number
    title: string
    poster_path: string | null
    media_type: 'movie' | 'tv'
    vote_average: number
  }
}) {
  const backdropUrl = item.poster_path
    ? `https://image.tmdb.org/t/p/w780${item.poster_path}`
    : null

  return (
    <TouchableOpacity
      style={styles.featured}
      activeOpacity={0.9}
      onPress={() => router.push(`/media/${item.id}?type=${item.media_type}`)}
    >
      {backdropUrl ? (
        <Image source={{ uri: backdropUrl }} style={styles.featuredImage} />
      ) : (
        <View style={[styles.featuredImage, { backgroundColor: '#1e293b' }]} />
      )}
      <View style={styles.featuredOverlay}>
        <View style={styles.featuredBadge}>
          <Text style={styles.featuredBadgeText}>
            {item.media_type === 'movie' ? 'Film' : 'Série'}
          </Text>
        </View>
        <Text style={styles.featuredTitle} numberOfLines={2}>
          {item.title}
        </Text>
        <Text style={styles.featuredMeta}>
          ⭐ {item.vote_average.toFixed(1)} · Recommandé pour toi
        </Text>
        <View style={styles.featuredBtn}>
          <Text style={styles.featuredBtnText}>Voir le détail →</Text>
        </View>
      </View>
    </TouchableOpacity>
  )
}

// ─── Styles ────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0f172a' },
  container: { flex: 1 },

  // Pull-to-refresh indicator overlay
  indicatorWrap: {
    position: 'absolute',
    left: 0, right: 0,
    alignItems: 'center',
    zIndex: 10,
  },
  // Extra padding pushed down when refreshing so spinner doesn't overlap header
  refreshSpacer: { height: 56 },

  header: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16, marginBottom: 20,
  },
  greeting: { color: '#fff', fontSize: 24, fontWeight: '800' },
  searchBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: '#1e293b',
    justifyContent: 'center', alignItems: 'center',
  },
  searchIcon: { fontSize: 18 },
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

  section: { marginBottom: 28, paddingHorizontal: 16 },
  sectionTitle: { color: '#fff', fontSize: 16, fontWeight: '700', marginBottom: 12 },

  // Featured
  featured: {
    marginHorizontal: 16, marginBottom: 32,
    borderRadius: 20, overflow: 'hidden', height: 220,
  },
  featuredImage: {
    ...StyleSheet.absoluteFillObject as any,
    width: '100%', height: '100%',
  },
  featuredOverlay: {
    flex: 1, justifyContent: 'flex-end', padding: 16,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  featuredBadge: {
    alignSelf: 'flex-start', backgroundColor: '#6366f1',
    borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, marginBottom: 8,
  },
  featuredBadgeText: {
    color: '#fff', fontSize: 11, fontWeight: '700', textTransform: 'uppercase',
  },
  featuredTitle: { color: '#fff', fontSize: 22, fontWeight: '800', marginBottom: 4 },
  featuredMeta: { color: 'rgba(255,255,255,0.7)', fontSize: 13, marginBottom: 12 },
  featuredBtn: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 20, paddingHorizontal: 14, paddingVertical: 7,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)',
  },
  featuredBtnText: { color: '#fff', fontSize: 13, fontWeight: '600' },

  // Platform bar
  platformBar: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    marginHorizontal: 16, marginBottom: 20,
    backgroundColor: '#1e293b', borderRadius: 14,
    paddingHorizontal: 14, paddingVertical: 10,
  },
  platformLogos: { flexDirection: 'row', gap: 4 },
  platformLogoImg: { width: 22, height: 22, borderRadius: 6 },
  platformExtra: {
    width: 22, height: 22, borderRadius: 6,
    backgroundColor: '#334155', justifyContent: 'center', alignItems: 'center',
  },
  platformExtraText: { color: '#94a3b8', fontSize: 9, fontWeight: '700' },
  platformBarLabel: { flex: 1, color: '#94a3b8', fontSize: 13 },
  platformBarEdit: { color: '#6366f1', fontSize: 13, fontWeight: '600' },

  platformSetupBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginHorizontal: 16, marginBottom: 20,
    backgroundColor: '#1e1b4b', borderRadius: 14,
    paddingHorizontal: 14, paddingVertical: 12,
    borderWidth: 1, borderColor: '#3730a3',
  },
  platformSetupText: { flex: 1, color: '#a5b4fc', fontSize: 13 },
  platformSetupArrow: { color: '#6366f1', fontSize: 20, marginLeft: 8 },

  // Empty
  empty: { alignItems: 'center', marginTop: 80, paddingHorizontal: 32 },
  emptyEmoji: { fontSize: 56, marginBottom: 16 },
  emptyTitle: { color: '#fff', fontSize: 20, fontWeight: '800', marginBottom: 8 },
  emptyText: {
    color: '#64748b', fontSize: 15, textAlign: 'center',
    lineHeight: 22, marginBottom: 24,
  },
  cta: {
    backgroundColor: '#6366f1', borderRadius: 14,
    paddingHorizontal: 32, paddingVertical: 14,
  },
  ctaText: { color: '#fff', fontWeight: '700', fontSize: 16 },
})

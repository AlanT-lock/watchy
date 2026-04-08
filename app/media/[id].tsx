import { useRef } from 'react'
import {
  View, Text, Image, ScrollView, TouchableOpacity,
  StyleSheet, ActivityIndicator, Alert, Dimensions, NativeScrollEvent,
  NativeSyntheticEvent, Platform,
} from 'react-native'
import { useLocalSearchParams, router } from 'expo-router'
import { LinearGradient } from 'expo-linear-gradient'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useMediaDetail } from '../../hooks/useMediaDetail'
import { useLibrary } from '../../hooks/useLibrary'
import { tmdb } from '../../lib/tmdb'
import { MediaType, MediaStatus } from '../../types'

const { height: SCREEN_HEIGHT } = Dimensions.get('window')
const BACKDROP_HEIGHT = SCREEN_HEIGHT * 0.45
const DISMISS_THRESHOLD = SCREEN_HEIGHT * 0.25

export default function MediaDetailScreen() {
  const { id, type } = useLocalSearchParams<{ id: string; type: MediaType }>()
  const { data: media, isLoading } = useMediaDetail(Number(id), type)
  const { addToLibrary, updateStatus, getLibraryEntry } = useLibrary()
  const entry = getLibraryEntry(Number(id))
  const insets = useSafeAreaInsets()
  const scrollY = useRef(0)

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollY.current = e.nativeEvent.contentOffset.y
  }

  const handleScrollEndDrag = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetY = e.nativeEvent.contentOffset.y
    const velocityY = e.nativeEvent.velocity?.y ?? 0
    // Dismiss si on est dans le quart supérieur ET qu'on tire vers le bas
    if (offsetY <= 0 && velocityY < -0.5) {
      router.back()
    }
  }

  if (isLoading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color="#3b82f6" size="large" />
      </View>
    )
  }

  if (!media) return null

  const title = type === 'movie' ? (media as any).title : (media as any).name
  const date = (type === 'movie' ? (media as any).release_date : (media as any).first_air_date)?.slice(0, 4)
  const backdrop = tmdb.getBackdropUrl(media.backdrop_path)
  const genres: { id: number; name: string }[] = (media as any).genres ?? []

  const handleAdd = async (status: MediaStatus) => {
    try {
      await addToLibrary({
        tmdb_id: Number(id),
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

  const STATUS_LABELS: Record<MediaStatus, string> = {
    to_watch: 'À voir',
    watching: 'En cours',
    done: 'Terminé',
  }

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scroll}
        scrollEventThrottle={16}
        onScroll={handleScroll}
        onScrollEndDrag={handleScrollEndDrag}
        bounces={true}
        showsVerticalScrollIndicator={false}
      >
        {/* Backdrop + gradient */}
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

        {/* Contenu */}
        <View style={styles.content}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.meta}>
            {type === 'movie' ? 'Film' : 'Série'} · {date} · ⭐ {media.vote_average?.toFixed(1)}
          </Text>
          {genres.length > 0 && (
            <View style={styles.genres}>
              {genres.map((g) => (
                <View key={g.id} style={styles.genreChip}>
                  <Text style={styles.genreText}>{g.name}</Text>
                </View>
              ))}
            </View>
          )}
          {media.overview ? (
            <Text style={styles.overview}>{media.overview}</Text>
          ) : null}

          {!entry ? (
            <View style={styles.actions}>
              <Text style={styles.actionsLabel}>Ajouter à ta bibliothèque</Text>
              <TouchableOpacity style={styles.btn} onPress={() => handleAdd('to_watch')}>
                <Text style={styles.btnText}>+ À voir</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btn, styles.btnWatching]} onPress={() => handleAdd('watching')}>
                <Text style={styles.btnText}>En cours</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btn, styles.btnDone]} onPress={() => handleAdd('done')}>
                <Text style={styles.btnText}>Terminé</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.actions}>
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
              {type === 'tv' && (
                <TouchableOpacity
                  style={[styles.btn, { marginTop: 12 }]}
                  onPress={() => router.push(`/series/${id}/progress?userMediaId=${entry.id}`)}
                >
                  <Text style={styles.btnText}>📺 Suivre les épisodes</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={[styles.btn, styles.btnReview, { marginTop: 8 }]}
                onPress={() => router.push(`/review/${id}?type=${type}`)}
              >
                <Text style={styles.btnText}>⭐ {entry.rating ? `Ma note : ${entry.rating}/5` : 'Noter & critiquer'}</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Header flottant */}
      <View style={[styles.floatingHeader, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backIcon}>‹</Text>
        </TouchableOpacity>
        {/* Indicateur swipe-down */}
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
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backIcon: { color: '#fff', fontSize: 28, fontWeight: '300', lineHeight: 32, marginTop: -2 },
  pill: {
    position: 'absolute',
    top: 10,
    alignSelf: 'center',
    left: '50%',
    marginLeft: -20,
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.35)',
  },

  content: { paddingHorizontal: 16, paddingBottom: 40, marginTop: -24 },
  title: { color: '#fff', fontSize: 24, fontWeight: 'bold', marginBottom: 6 },
  meta: { color: '#64748b', fontSize: 14, marginBottom: 12 },
  genres: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  genreChip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: '#1e293b', borderWidth: 1, borderColor: '#334155' },
  genreText: { color: '#94a3b8', fontSize: 12 },
  overview: { color: '#94a3b8', fontSize: 15, lineHeight: 22, marginBottom: 20 },
  actions: { gap: 10 },
  actionsLabel: { color: '#64748b', fontSize: 13, marginBottom: 4 },
  btn: { backgroundColor: '#3b82f6', borderRadius: 8, padding: 14, alignItems: 'center' },
  btnWatching: { backgroundColor: '#f59e0b' },
  btnDone: { backgroundColor: '#22c55e' },
  btnReview: { backgroundColor: '#6d28d9' },
  btnText: { color: '#fff', fontWeight: '600', fontSize: 15 },
  inLibrary: { color: '#22c55e', fontSize: 15, fontWeight: '600' },
  statusRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  statusChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: '#1e293b' },
  statusChipActive: { backgroundColor: '#3b82f6' },
  statusChipText: { color: '#64748b', fontSize: 13 },
  statusChipTextActive: { color: '#fff', fontWeight: '600' },
})

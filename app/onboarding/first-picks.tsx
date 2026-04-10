import { useEffect, useState } from 'react'
import { View, Text, TouchableOpacity, StyleSheet, FlatList, Image, ActivityIndicator, Alert } from 'react-native'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { tmdb } from '../../lib/tmdb'
import { useOnboardingStore } from '../../store/onboardingStore'
import { useOnboarding } from '../../hooks/useOnboarding'

interface PickItem {
  id: number
  title: string
  poster_path: string | null
  mediaType: 'movie' | 'tv'
}

export default function FirstPicksScreen() {
  const insets = useSafeAreaInsets()
  const { selectedGenres, mediaPreference } = useOnboardingStore()
  const { saveOnboarding, addFirstPick } = useOnboarding()
  const [items, setItems] = useState<PickItem[]>([])
  const [picked, setPicked] = useState<Set<number>>(new Set())
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const genreIds = selectedGenres.slice(0, 5).map((g) => g.id)
    const fetchMovies = mediaPreference !== 'tv'
    const fetchTv = mediaPreference !== 'movie'

    Promise.all([
      fetchMovies ? tmdb.discoverMovies(genreIds) : Promise.resolve({ results: [] }),
      fetchTv ? tmdb.discoverTv(genreIds) : Promise.resolve({ results: [] }),
    ]).then(([movies, tv]) => {
      const movieItems: PickItem[] = movies.results.slice(0, 10).map((m: any) => ({
        id: m.id,
        title: m.title ?? m.name ?? '',
        poster_path: m.poster_path,
        mediaType: 'movie' as const,
      }))
      const tvItems: PickItem[] = tv.results.slice(0, 10).map((t: any) => ({
        id: t.id,
        title: t.name ?? t.title ?? '',
        poster_path: t.poster_path,
        mediaType: 'tv' as const,
      }))
      // Interleave movies and TV shows
      const merged: PickItem[] = []
      const max = Math.max(movieItems.length, tvItems.length)
      for (let i = 0; i < max; i++) {
        if (movieItems[i]) merged.push(movieItems[i])
        if (tvItems[i]) merged.push(tvItems[i])
      }
      setItems(merged.slice(0, 20))
      setLoading(false)
    })
  }, [])

  const togglePick = (id: number) => {
    setPicked((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleFinish = async () => {
    setSaving(true)
    try {
      await saveOnboarding()
      // Save picked items
      const pickedItems = items.filter((item) => picked.has(item.id))
      await Promise.all(
        pickedItems.map((item) => addFirstPick(item.id, item.mediaType, item.title, item.poster_path))
      )
      router.replace('/(tabs)')
    } catch (e: any) {
      Alert.alert('Erreur', e.message)
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator color="#6366f1" size="large" />
        <Text style={styles.loadingText}>On prépare ta sélection...</Text>
      </View>
    )
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top + 20 }]}>
      <View style={styles.header}>
        <Text style={styles.title}>Déjà vu ?</Text>
        <Text style={styles.subtitle}>Marque ce que tu as déjà regardé pour affiner tes recommandations</Text>
        {picked.size > 0 && (
          <Text style={styles.counter}>{picked.size} marqué{picked.size > 1 ? 's' : ''}</Text>
        )}
      </View>

      <FlatList
        data={items}
        keyExtractor={(item) => `${item.mediaType}-${item.id}`}
        numColumns={3}
        contentContainerStyle={styles.grid}
        columnWrapperStyle={styles.row}
        renderItem={({ item }) => {
          const isPicked = picked.has(item.id)
          const posterUrl = tmdb.getPosterUrl(item.poster_path)
          return (
            <TouchableOpacity style={styles.posterWrap} onPress={() => togglePick(item.id)} activeOpacity={0.8}>
              {posterUrl ? (
                <Image source={{ uri: posterUrl }} style={styles.poster} />
              ) : (
                <View style={[styles.poster, styles.posterPlaceholder]}>
                  <Text style={{ color: '#475569', fontSize: 12, textAlign: 'center' }}>{item.title}</Text>
                </View>
              )}
              {isPicked && (
                <View style={styles.overlay}>
                  <Text style={styles.overlayCheck}>✓</Text>
                </View>
              )}
              <Text style={styles.posterTitle} numberOfLines={1}>{item.title}</Text>
            </TouchableOpacity>
          )
        }}
      />

      <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
        <TouchableOpacity style={styles.button} onPress={handleFinish} disabled={saving} activeOpacity={0.85}>
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>
              {picked.size === 0 ? 'Passer cette étape' : `C'est parti ! 🎉`}
            </Text>
          )}
        </TouchableOpacity>
        <Text style={styles.steps}>Étape 4 sur 4</Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  header: { paddingHorizontal: 24, paddingBottom: 16 },
  title: { fontSize: 28, fontWeight: '800', color: '#fff', marginBottom: 6 },
  subtitle: { fontSize: 14, color: '#94a3b8', lineHeight: 20 },
  counter: { marginTop: 8, fontSize: 14, color: '#6366f1', fontWeight: '600' },
  loadingText: { color: '#94a3b8', marginTop: 16, fontSize: 15 },
  grid: { paddingHorizontal: 12, paddingBottom: 12 },
  row: { gap: 8, marginBottom: 8 },
  posterWrap: { flex: 1, maxWidth: '32%' },
  poster: { width: '100%', aspectRatio: 2 / 3, borderRadius: 10, backgroundColor: '#1e293b' },
  posterPlaceholder: { justifyContent: 'center', alignItems: 'center', padding: 8 },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(99,102,241,0.75)',
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  overlayCheck: { color: '#fff', fontSize: 36, fontWeight: '800' },
  posterTitle: { color: '#94a3b8', fontSize: 11, marginTop: 4, textAlign: 'center' },
  footer: { padding: 24, paddingTop: 12 },
  button: { backgroundColor: '#6366f1', borderRadius: 16, paddingVertical: 16, alignItems: 'center' },
  buttonText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  steps: { color: '#475569', textAlign: 'center', marginTop: 10, fontSize: 13 },
})

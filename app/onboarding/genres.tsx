import { useEffect, useState } from 'react'
import { View, Text, TouchableOpacity, StyleSheet, FlatList, ActivityIndicator, Alert } from 'react-native'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { tmdb } from '../../lib/tmdb'
import { useOnboardingStore } from '../../store/onboardingStore'

const GENRE_EMOJIS: Record<number, string> = {
  28: '💥', 12: '🗺️', 16: '🎨', 35: '😂', 80: '🔫', 99: '🎙️',
  18: '🎭', 10751: '👨‍👩‍👧', 14: '🧙', 36: '📜', 27: '👻', 10402: '🎵',
  9648: '🔍', 10749: '💕', 878: '🚀', 10770: '📺', 53: '😰', 10752: '⚔️',
  37: '🤠', 10759: '🏃', 10762: '🧸', 10763: '📰', 10764: '🎪', 10765: '✨',
  10766: '🎬', 10767: '🎤', 10768: '🎖️',
}

const MIN_SELECTED = 3

export default function GenresScreen() {
  const insets = useSafeAreaInsets()
  const [genres, setGenres] = useState<{ id: number; name: string }[]>([])
  const [loading, setLoading] = useState(true)
  const { selectedGenres, setSelectedGenres } = useOnboardingStore()

  useEffect(() => {
    Promise.all([tmdb.getMovieGenres(), tmdb.getTvGenres()]).then(([movies, tv]) => {
      const map = new Map<number, string>()
      ;[...movies.genres, ...tv.genres].forEach((g) => map.set(g.id, g.name))
      setGenres(Array.from(map.entries()).map(([id, name]) => ({ id, name })))
      setLoading(false)
    })
  }, [])

  const toggleGenre = (genre: { id: number; name: string }) => {
    const exists = selectedGenres.find((g) => g.id === genre.id)
    if (exists) {
      setSelectedGenres(selectedGenres.filter((g) => g.id !== genre.id))
    } else {
      setSelectedGenres([...selectedGenres, genre])
    }
  }

  const handleNext = () => {
    if (selectedGenres.length < MIN_SELECTED) {
      Alert.alert('Encore un peu !', `Choisis au moins ${MIN_SELECTED} genres pour qu'on te connaisse mieux.`)
      return
    }
    router.push('/onboarding/media-type')
  }

  if (loading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator color="#6366f1" />
      </View>
    )
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top + 20 }]}>
      <View style={styles.header}>
        <Text style={styles.title}>Tes genres préférés</Text>
        <Text style={styles.subtitle}>Choisis au moins {MIN_SELECTED} genres qui te font vibrer</Text>
        <Text style={styles.counter}>{selectedGenres.length} sélectionné{selectedGenres.length > 1 ? 's' : ''}</Text>
      </View>

      <FlatList
        data={genres}
        keyExtractor={(item) => String(item.id)}
        numColumns={2}
        contentContainerStyle={styles.grid}
        columnWrapperStyle={styles.row}
        renderItem={({ item }) => {
          const selected = !!selectedGenres.find((g) => g.id === item.id)
          return (
            <TouchableOpacity
              style={[styles.chip, selected && styles.chipSelected]}
              onPress={() => toggleGenre(item)}
              activeOpacity={0.8}
            >
              <Text style={styles.chipEmoji}>{GENRE_EMOJIS[item.id] ?? '🎬'}</Text>
              <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{item.name}</Text>
            </TouchableOpacity>
          )
        }}
      />

      <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
        <TouchableOpacity
          style={[styles.button, selectedGenres.length < MIN_SELECTED && styles.buttonDisabled]}
          onPress={handleNext}
          activeOpacity={0.85}
        >
          <Text style={styles.buttonText}>Suivant →</Text>
        </TouchableOpacity>
        <Text style={styles.steps}>Étape 1 sur 4</Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  header: { paddingHorizontal: 24, paddingBottom: 16 },
  title: { fontSize: 28, fontWeight: '800', color: '#fff', marginBottom: 6 },
  subtitle: { fontSize: 15, color: '#94a3b8', lineHeight: 22 },
  counter: { marginTop: 10, fontSize: 14, color: '#6366f1', fontWeight: '600' },
  grid: { paddingHorizontal: 16, paddingBottom: 16 },
  row: { gap: 12, marginBottom: 12 },
  chip: {
    flex: 1, backgroundColor: '#1e293b', borderRadius: 14, padding: 16,
    alignItems: 'center', borderWidth: 2, borderColor: 'transparent',
  },
  chipSelected: { backgroundColor: '#312e81', borderColor: '#6366f1' },
  chipEmoji: { fontSize: 28, marginBottom: 6 },
  chipText: { color: '#94a3b8', fontSize: 13, fontWeight: '500', textAlign: 'center' },
  chipTextSelected: { color: '#e0e7ff', fontWeight: '700' },
  footer: { padding: 24, paddingTop: 12 },
  button: { backgroundColor: '#6366f1', borderRadius: 16, paddingVertical: 16, alignItems: 'center' },
  buttonDisabled: { opacity: 0.4 },
  buttonText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  steps: { color: '#475569', textAlign: 'center', marginTop: 10, fontSize: 13 },
})

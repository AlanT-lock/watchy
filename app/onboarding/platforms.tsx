import { useEffect, useState } from 'react'
import { View, Text, TouchableOpacity, StyleSheet, FlatList, Image, ActivityIndicator } from 'react-native'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { tmdb } from '../../lib/tmdb'
import { useOnboardingStore } from '../../store/onboardingStore'
import { StreamingProvider } from '../../types'

// Plateformes prioritaires à afficher en premier (IDs TMDB)
const PRIORITY_IDS = [8, 119, 337, 350, 531, 56, 283, 1899, 11, 63, 234, 1754]

export default function PlatformsScreen() {
  const insets = useSafeAreaInsets()
  const [providers, setProviders] = useState<StreamingProvider[]>([])
  const [loading, setLoading] = useState(true)
  const { selectedPlatforms, setSelectedPlatforms } = useOnboardingStore()

  useEffect(() => {
    Promise.all([
      tmdb.getAvailableProviders('movie'),
      tmdb.getAvailableProviders('tv'),
    ]).then(([movies, tv]) => {
      const map = new Map<number, StreamingProvider>()
      ;[...movies.results, ...tv.results].forEach((p) => {
        if (!map.has(p.provider_id)) {
          map.set(p.provider_id, {
            provider_id: p.provider_id,
            provider_name: p.provider_name,
            logo_path: p.logo_path,
          })
        }
      })
      // Priority platforms first, then rest alphabetically
      const priority = PRIORITY_IDS
        .map((id) => map.get(id))
        .filter(Boolean) as StreamingProvider[]
      const rest = Array.from(map.values())
        .filter((p) => !PRIORITY_IDS.includes(p.provider_id))
        .sort((a, b) => a.provider_name.localeCompare(b.provider_name))
      setProviders([...priority, ...rest])
      setLoading(false)
    })
  }, [])

  const toggle = (provider: StreamingProvider) => {
    const exists = selectedPlatforms.find((p) => p.provider_id === provider.provider_id)
    if (exists) {
      setSelectedPlatforms(selectedPlatforms.filter((p) => p.provider_id !== provider.provider_id))
    } else {
      setSelectedPlatforms([...selectedPlatforms, provider])
    }
  }

  const handleNext = () => router.push('/onboarding/first-picks')

  if (loading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator color="#6366f1" size="large" />
      </View>
    )
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top + 20 }]}>
      <View style={styles.header}>
        <Text style={styles.title}>Tes plateformes</Text>
        <Text style={styles.subtitle}>
          Sélectionne les services auxquels tu es abonné — on filtre les recommandations en fonction.
        </Text>
        {selectedPlatforms.length > 0 && (
          <Text style={styles.counter}>{selectedPlatforms.length} sélectionnée{selectedPlatforms.length > 1 ? 's' : ''}</Text>
        )}
      </View>

      <FlatList
        data={providers}
        keyExtractor={(p) => String(p.provider_id)}
        numColumns={3}
        contentContainerStyle={styles.grid}
        columnWrapperStyle={styles.row}
        renderItem={({ item }) => {
          const selected = !!selectedPlatforms.find((p) => p.provider_id === item.provider_id)
          const logoUrl = tmdb.getProviderLogoUrl(item.logo_path)
          return (
            <TouchableOpacity
              style={[styles.card, selected && styles.cardSelected]}
              onPress={() => toggle(item)}
              activeOpacity={0.8}
            >
              <Image source={{ uri: logoUrl }} style={styles.logo} />
              <Text style={[styles.cardName, selected && styles.cardNameSelected]} numberOfLines={2}>
                {item.provider_name}
              </Text>
              {selected && <View style={styles.checkBadge}><Text style={styles.checkText}>✓</Text></View>}
            </TouchableOpacity>
          )
        }}
      />

      <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
        <TouchableOpacity style={styles.button} onPress={handleNext} activeOpacity={0.85}>
          <Text style={styles.buttonText}>
            {selectedPlatforms.length === 0 ? 'Passer cette étape' : 'Suivant →'}
          </Text>
        </TouchableOpacity>
        <Text style={styles.steps}>Étape 3 sur 4</Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  header: { paddingHorizontal: 24, paddingBottom: 16 },
  title: { fontSize: 28, fontWeight: '800', color: '#fff', marginBottom: 6 },
  subtitle: { fontSize: 14, color: '#94a3b8', lineHeight: 20 },
  counter: { marginTop: 10, fontSize: 14, color: '#6366f1', fontWeight: '600' },
  grid: { paddingHorizontal: 12, paddingBottom: 12 },
  row: { gap: 10, marginBottom: 10 },
  card: {
    flex: 1, backgroundColor: '#1e293b', borderRadius: 14,
    padding: 12, alignItems: 'center', gap: 8,
    borderWidth: 2, borderColor: 'transparent',
  },
  cardSelected: { backgroundColor: '#1e1b4b', borderColor: '#6366f1' },
  logo: { width: 52, height: 52, borderRadius: 12 },
  cardName: { color: '#64748b', fontSize: 11, textAlign: 'center', fontWeight: '500' },
  cardNameSelected: { color: '#e0e7ff', fontWeight: '700' },
  checkBadge: {
    position: 'absolute', top: 6, right: 6,
    width: 18, height: 18, borderRadius: 9,
    backgroundColor: '#6366f1', justifyContent: 'center', alignItems: 'center',
  },
  checkText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  footer: { padding: 24, paddingTop: 12 },
  button: { backgroundColor: '#6366f1', borderRadius: 16, paddingVertical: 16, alignItems: 'center' },
  buttonText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  steps: { color: '#475569', textAlign: 'center', marginTop: 10, fontSize: 13 },
})

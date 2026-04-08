import { ScrollView, View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native'
import { router } from 'expo-router'
import { useLibrary } from '../../hooks/useLibrary'
import { MediaCard } from '../../components/media/MediaCard'

export default function HomeScreen() {
  const { entries, isLoading } = useLibrary()

  if (isLoading) return <ActivityIndicator style={{ flex: 1 }} color="#3b82f6" />

  const watching = entries.filter((e) => e.status === 'watching')
  const toWatch = entries.filter((e) => e.status === 'to_watch').slice(0, 5)

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16 }}>
      <Text style={styles.greeting}>Bonsoir 👋</Text>

      {watching.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Continuer à regarder</Text>
          {watching.slice(0, 3).map((item) => (
            <MediaCard key={item.id} item={item} title={item.title ?? undefined} posterPath={item.poster_path} />
          ))}
        </View>
      )}

      {toWatch.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>À voir ensuite</Text>
          {toWatch.map((item) => (
            <MediaCard key={item.id} item={item} title={item.title ?? undefined} posterPath={item.poster_path} />
          ))}
        </View>
      )}

      {entries.length === 0 && (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>Ta bibliothèque est vide</Text>
          <TouchableOpacity style={styles.cta} onPress={() => router.push('/(tabs)/search')}>
            <Text style={styles.ctaText}>Rechercher un film ou une série</Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  greeting: { color: '#fff', fontSize: 22, fontWeight: 'bold', marginBottom: 24 },
  section: { marginBottom: 28 },
  sectionTitle: { color: '#94a3b8', fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 12 },
  empty: { flex: 1, alignItems: 'center', marginTop: 80 },
  emptyText: { color: '#475569', fontSize: 16, marginBottom: 20 },
  cta: { backgroundColor: '#3b82f6', borderRadius: 8, paddingHorizontal: 20, paddingVertical: 12 },
  ctaText: { color: '#fff', fontWeight: '600' },
})

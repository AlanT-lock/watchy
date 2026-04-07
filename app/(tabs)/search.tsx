import { useState } from 'react'
import { View, Text, TextInput, FlatList, TouchableOpacity, Image, StyleSheet, ActivityIndicator } from 'react-native'
import { router } from 'expo-router'
import { useSearch } from '../../hooks/useSearch'
import { tmdb } from '../../lib/tmdb'
import { TmdbSearchResult } from '../../types'

export default function SearchScreen() {
  const [query, setQuery] = useState('')
  const { results, isLoading } = useSearch(query)

  const renderItem = ({ item }: { item: TmdbSearchResult }) => (
    <TouchableOpacity
      style={styles.item}
      onPress={() => router.push(`/media/${item.id}?type=${item.media_type}`)}
    >
      {item.poster_path ? (
        <Image source={{ uri: tmdb.getPosterUrl(item.poster_path)! }} style={styles.poster} />
      ) : (
        <View style={[styles.poster, styles.posterPlaceholder]} />
      )}
      <View style={styles.info}>
        <Text style={styles.title} numberOfLines={2}>{tmdb.getDisplayTitle(item)}</Text>
        <Text style={styles.meta}>
          {item.media_type === 'movie' ? 'Film' : 'Série'} · {(item.release_date ?? item.first_air_date ?? '').slice(0, 4)}
        </Text>
        <Text style={styles.rating}>⭐ {item.vote_average.toFixed(1)}</Text>
      </View>
    </TouchableOpacity>
  )

  return (
    <View style={styles.container}>
      <TextInput
        style={styles.input}
        placeholder="Rechercher un film ou une série..."
        placeholderTextColor="#475569"
        value={query}
        onChangeText={setQuery}
      />
      {isLoading && <ActivityIndicator color="#3b82f6" style={{ marginTop: 20 }} />}
      {!isLoading && query.length > 1 && results.length === 0 && (
        <Text style={styles.empty}>Aucun résultat pour "{query}"</Text>
      )}
      <FlatList
        data={results}
        keyExtractor={(item) => `${item.media_type}-${item.id}`}
        renderItem={renderItem}
        contentContainerStyle={{ paddingBottom: 20 }}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a', padding: 16 },
  input: {
    backgroundColor: '#1e293b',
    color: '#fff',
    borderRadius: 10,
    padding: 14,
    fontSize: 16,
    marginBottom: 16,
  },
  item: { flexDirection: 'row', marginBottom: 16, gap: 12 },
  poster: { width: 60, height: 90, borderRadius: 6 },
  posterPlaceholder: { backgroundColor: '#1e293b' },
  info: { flex: 1, justifyContent: 'center' },
  title: { color: '#fff', fontSize: 15, fontWeight: '600' },
  meta: { color: '#64748b', fontSize: 13, marginTop: 2 },
  rating: { color: '#f59e0b', fontSize: 13, marginTop: 4 },
  empty: { color: '#64748b', textAlign: 'center', marginTop: 40, fontSize: 15 },
})

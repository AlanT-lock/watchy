import { TouchableOpacity, View, Image, Text, StyleSheet } from 'react-native'
import { router } from 'expo-router'
import { tmdb } from '../../lib/tmdb'
import { StatusBadge } from './StatusBadge'
import { UserMedia } from '../../types'

interface Props {
  item: UserMedia
  posterPath?: string | null
  title?: string
}

export function MediaCard({ item, posterPath, title }: Props) {
  return (
    <TouchableOpacity
      style={styles.container}
      onPress={() => router.push(`/media/${item.tmdb_id}?type=${item.media_type}`)}
    >
      <View>
        {posterPath ? (
          <Image source={{ uri: tmdb.getPosterUrl(posterPath)! }} style={styles.poster} />
        ) : (
          <View style={[styles.poster, styles.posterPlaceholder]}>
            <Text style={styles.placeholderText}>{item.media_type === 'movie' ? '🎬' : '📺'}</Text>
          </View>
        )}
        <View style={styles.typeTag}>
          <Text style={styles.typeTagText}>{item.media_type === 'movie' ? '🎬' : '📺'}</Text>
        </View>
      </View>
      <View style={styles.info}>
        <Text style={styles.title} numberOfLines={2}>
          {title ?? `#${item.tmdb_id}`}
        </Text>
        <Text style={styles.type}>{item.media_type === 'movie' ? 'Film' : 'Série'}</Text>
        <StatusBadge status={item.status} />
        {item.rating != null && (
          <Text style={styles.rating}>{'⭐'.repeat(item.rating)}</Text>
        )}
      </View>
    </TouchableOpacity>
  )
}

const styles = StyleSheet.create({
  container: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  poster: { width: 60, height: 90, borderRadius: 6 },
  posterPlaceholder: { backgroundColor: '#1e293b', justifyContent: 'center', alignItems: 'center' },
  placeholderText: { fontSize: 20 },
  typeTag: {
    position: 'absolute', bottom: 3, right: 3,
    backgroundColor: 'rgba(0,0,0,0.65)', borderRadius: 5, padding: 2,
  },
  typeTagText: { fontSize: 9 },
  info: { flex: 1, justifyContent: 'center', gap: 4 },
  title: { color: '#fff', fontSize: 15, fontWeight: '600' },
  type: { color: '#64748b', fontSize: 12 },
  rating: { fontSize: 13 },
})

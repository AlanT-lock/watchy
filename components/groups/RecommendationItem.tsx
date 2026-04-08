import { View, Text, TouchableOpacity, StyleSheet } from 'react-native'
import { router } from 'expo-router'
import { Recommendation } from '../../types'

interface Props {
  item: Recommendation & { profile?: { username: string; avatar_url: string | null } | null }
}

export function RecommendationItem({ item }: Props) {
  return (
    <TouchableOpacity style={styles.card} onPress={() => router.push(`/media/${item.tmdb_id}?type=${item.media_type}`)}>
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{(item.profile?.username ?? '?').charAt(0).toUpperCase()}</Text>
        </View>
        <View>
          <Text style={styles.username}>@{item.profile?.username ?? 'Utilisateur'}</Text>
          <Text style={styles.date}>{new Date(item.created_at).toLocaleDateString('fr-FR')}</Text>
        </View>
      </View>
      <Text style={styles.type}>{item.media_type === 'movie' ? '🎬 Film' : '📺 Série'} · TMDB #{item.tmdb_id}</Text>
      {item.message && <Text style={styles.message}>"{item.message}"</Text>}
    </TouchableOpacity>
  )
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#1e293b', borderRadius: 12, padding: 14, marginBottom: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#3b82f6', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#fff', fontWeight: 'bold' },
  username: { color: '#fff', fontSize: 14, fontWeight: '600' },
  date: { color: '#64748b', fontSize: 12 },
  type: { color: '#94a3b8', fontSize: 13, marginBottom: 6 },
  message: { color: '#e2e8f0', fontSize: 14, fontStyle: 'italic' },
})

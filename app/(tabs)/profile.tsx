import { View, Text, TouchableOpacity, FlatList, StyleSheet, ActivityIndicator } from 'react-native'
import { useAuthStore } from '../../store/authStore'
import { useProfile } from '../../hooks/useProfile'
import { supabase } from '../../lib/supabase'
import { MediaCard } from '../../components/media/MediaCard'

export default function ProfileScreen() {
  const { user } = useAuthStore()
  const { profile, publicMedia, isLoading } = useProfile(user?.id ?? '')
  const handleSignOut = () => supabase.auth.signOut()

  if (!user || isLoading) return <ActivityIndicator style={{ flex: 1 }} color="#3b82f6" />

  const stats = {
    total: publicMedia.length,
    done: publicMedia.filter((m) => m.status === 'done').length,
    rated: publicMedia.filter((m) => m.rating != null).length,
  }

  return (
    <FlatList
      style={styles.container}
      data={publicMedia.filter((m) => m.review)}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => <MediaCard item={item} title={item.title ?? undefined} posterPath={item.poster_path} />}
      ListHeaderComponent={
        <View>
          <Text style={styles.username}>@{profile?.username}</Text>
          {profile?.bio && <Text style={styles.bio}>{profile.bio}</Text>}
          <View style={styles.stats}>
            <View style={styles.stat}><Text style={styles.statNum}>{stats.total}</Text><Text style={styles.statLabel}>Dans la biblio</Text></View>
            <View style={styles.stat}><Text style={styles.statNum}>{stats.done}</Text><Text style={styles.statLabel}>Terminés</Text></View>
            <View style={styles.stat}><Text style={styles.statNum}>{stats.rated}</Text><Text style={styles.statLabel}>Notés</Text></View>
          </View>
          <Text style={styles.section}>Critiques publiques</Text>
        </View>
      }
      ListFooterComponent={
        <TouchableOpacity style={styles.signOutBtn} onPress={handleSignOut}>
          <Text style={styles.signOutText}>Se déconnecter</Text>
        </TouchableOpacity>
      }
      contentContainerStyle={{ padding: 16 }}
    />
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  username: { color: '#fff', fontSize: 22, fontWeight: 'bold', marginBottom: 6 },
  bio: { color: '#94a3b8', fontSize: 15, marginBottom: 16 },
  stats: { flexDirection: 'row', gap: 24, marginBottom: 24 },
  stat: { alignItems: 'center' },
  statNum: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  statLabel: { color: '#64748b', fontSize: 12, marginTop: 2 },
  section: { color: '#fff', fontSize: 16, fontWeight: '600', marginBottom: 12 },
  signOutBtn: { marginTop: 40, padding: 14, alignItems: 'center' },
  signOutText: { color: '#ef4444', fontSize: 15 },
})

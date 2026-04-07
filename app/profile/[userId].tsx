import { View, Text, FlatList, StyleSheet, ActivityIndicator } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { useProfile } from '../../hooks/useProfile'
import { MediaCard } from '../../components/media/MediaCard'

export default function PublicProfileScreen() {
  const params = useLocalSearchParams<{ userId: string }>()
  const userId = (Array.isArray(params.userId) ? params.userId[0] : params.userId) ?? ''
  const { profile, publicMedia, isLoading } = useProfile(userId)

  if (!userId || isLoading) return <ActivityIndicator style={{ flex: 1 }} color="#3b82f6" />

  return (
    <FlatList
      style={styles.container}
      data={publicMedia}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => <MediaCard item={item} />}
      ListHeaderComponent={
        <View style={styles.header}>
          <Text style={styles.username}>@{profile?.username}</Text>
          {profile?.bio && <Text style={styles.bio}>{profile.bio}</Text>}
          <Text style={styles.section}>Bibliothèque publique</Text>
        </View>
      }
      contentContainerStyle={{ padding: 16 }}
    />
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  header: { marginBottom: 16 },
  username: { color: '#fff', fontSize: 22, fontWeight: 'bold', marginBottom: 6 },
  bio: { color: '#94a3b8', fontSize: 15, marginBottom: 16 },
  section: { color: '#94a3b8', fontSize: 14, marginBottom: 12 },
})

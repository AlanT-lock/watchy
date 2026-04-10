import { View, Text, FlatList, StyleSheet, ActivityIndicator, TouchableOpacity, Image } from 'react-native'
import { useLocalSearchParams, router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useProfile } from '../../hooks/useProfile'
import { useFollow } from '../../hooks/useFollow'
import { useAuthStore } from '../../store/authStore'
import { MediaCard } from '../../components/media/MediaCard'

const AVATAR_COLORS = ['#6366f1', '#3b82f6', '#ec4899', '#f59e0b', '#10b981', '#8b5cf6']

export default function PublicProfileScreen() {
  const params  = useLocalSearchParams<{ userId: string }>()
  const userId  = (Array.isArray(params.userId) ? params.userId[0] : params.userId) ?? ''
  const insets  = useSafeAreaInsets()
  const { user } = useAuthStore()

  const { profile, publicMedia, isLoading } = useProfile(userId)
  const { isFollowing, followers, following, follow, unfollow, isLoading: followLoading, isSelf } = useFollow(userId)

  if (!userId || isLoading) return <ActivityIndicator style={{ flex: 1 }} color="#6366f1" />

  const safe  = profile?.username || 'U'
  const color = AVATAR_COLORS[safe.charCodeAt(0) % AVATAR_COLORS.length]

  const stats = {
    films:   publicMedia.filter((m) => m.media_type === 'movie' && m.status === 'done').length,
    series:  publicMedia.filter((m) => m.media_type === 'tv'    && m.status === 'done').length,
    rated:   publicMedia.filter((m) => m.rating != null).length,
  }

  const mediaLabel = profile?.media_preference === 'movie'
    ? '🎥 Cinéphile' : profile?.media_preference === 'tv'
    ? '📺 Sériephile' : profile?.media_preference === 'both'
    ? '🎭 Binge-Master' : null

  const genres = (profile?.favorite_genres as { id: number; name: string }[] | null) ?? []

  return (
    <FlatList
      style={styles.container}
      contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
      data={publicMedia}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => (
        <View style={styles.cardWrap}>
          <MediaCard item={item} title={item.title ?? undefined} posterPath={item.poster_path} />
        </View>
      )}
      ListHeaderComponent={
        <View>
          {/* ── Back button ── */}
          <View style={[styles.navBar, { paddingTop: insets.top + 8 }]}>
            <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
              <Text style={styles.backBtnText}>‹</Text>
            </TouchableOpacity>
          </View>

          {/* ── Avatar + identity ── */}
          <View style={styles.header}>
            {profile?.avatar_url ? (
              <Image source={{ uri: profile.avatar_url }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatar, { backgroundColor: color }]}>
                <Text style={styles.avatarText}>{safe[0].toUpperCase()}</Text>
              </View>
            )}

            <View style={styles.nameRow}>
              <Text style={styles.username}>@{profile?.username}</Text>
              {profile?.is_verified && (
                <View style={styles.verifiedBadge}>
                  <Text style={styles.verifiedText}>✓</Text>
                </View>
              )}
            </View>

            {profile?.bio
              ? <Text style={styles.bio}>{profile.bio}</Text>
              : null
            }

            {mediaLabel && <Text style={styles.mediaLabel}>{mediaLabel}</Text>}

            {/* Follow button */}
            {!isSelf && (
              <TouchableOpacity
                style={[styles.followBtn, isFollowing && styles.followBtnActive]}
                onPress={() => isFollowing ? unfollow() : follow()}
                disabled={followLoading}
                activeOpacity={0.85}
              >
                {followLoading
                  ? <ActivityIndicator color={isFollowing ? '#94a3b8' : '#fff'} />
                  : <Text style={[styles.followBtnText, isFollowing && styles.followBtnTextActive]}>
                      {isFollowing ? '✓  Abonné' : '+ Suivre'}
                    </Text>
                }
              </TouchableOpacity>
            )}
          </View>

          {/* ── Follow counts ── */}
          <View style={styles.countsRow}>
            <View style={styles.countItem}>
              <Text style={styles.countNum}>{followers}</Text>
              <Text style={styles.countLabel}>Abonnés</Text>
            </View>
            <View style={styles.countDivider} />
            <View style={styles.countItem}>
              <Text style={styles.countNum}>{following}</Text>
              <Text style={styles.countLabel}>Abonnements</Text>
            </View>
            <View style={styles.countDivider} />
            <View style={styles.countItem}>
              <Text style={styles.countNum}>{stats.films}</Text>
              <Text style={styles.countLabel}>Films</Text>
            </View>
            <View style={styles.countDivider} />
            <View style={styles.countItem}>
              <Text style={styles.countNum}>{stats.series}</Text>
              <Text style={styles.countLabel}>Séries</Text>
            </View>
          </View>

          {/* ── Genres ── */}
          {genres.length > 0 && (
            <View style={styles.genresRow}>
              {genres.map((g) => (
                <View key={g.id} style={styles.genreChip}>
                  <Text style={styles.genreChipText}>{g.name}</Text>
                </View>
              ))}
            </View>
          )}

          {/* ── Library header ── */}
          {publicMedia.length > 0 && (
            <Text style={styles.sectionTitle}>Bibliothèque publique</Text>
          )}
        </View>
      }
      ListEmptyComponent={
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyEmoji}>🎬</Text>
          <Text style={styles.emptyText}>Aucun contenu public pour l'instant</Text>
        </View>
      }
    />
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },

  navBar: { paddingHorizontal: 16, paddingBottom: 8 },
  backBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: '#1e293b',
    alignItems: 'center', justifyContent: 'center',
  },
  backBtnText: { color: '#94a3b8', fontSize: 26, fontWeight: '300', lineHeight: 30, marginTop: -2 },

  header: { alignItems: 'center', paddingHorizontal: 24, paddingBottom: 16 },
  cardWrap: { paddingHorizontal: 16 },
  avatar: { width: 88, height: 88, borderRadius: 44, justifyContent: 'center', alignItems: 'center', marginBottom: 14 },
  avatarText: { color: '#fff', fontSize: 36, fontWeight: '800' },

  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  username: { color: '#fff', fontSize: 22, fontWeight: '800' },
  verifiedBadge: {
    backgroundColor: '#6366f1', borderRadius: 12,
    paddingHorizontal: 7, paddingVertical: 2,
  },
  verifiedText: { color: '#fff', fontSize: 11, fontWeight: '800' },

  bio: { color: '#94a3b8', fontSize: 15, textAlign: 'center', lineHeight: 22, marginBottom: 8 },
  mediaLabel: { color: '#64748b', fontSize: 14, marginBottom: 14 },

  followBtn: {
    backgroundColor: '#6366f1', borderRadius: 22,
    paddingHorizontal: 28, paddingVertical: 10, marginTop: 6,
  },
  followBtnActive: { backgroundColor: '#1e293b', borderWidth: 1, borderColor: '#334155' },
  followBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  followBtnTextActive: { color: '#94a3b8' },

  countsRow: {
    flexDirection: 'row', marginHorizontal: 16, marginBottom: 16,
    backgroundColor: '#1e293b', borderRadius: 20, padding: 16,
  },
  countItem: { flex: 1, alignItems: 'center' },
  countNum: { color: '#fff', fontSize: 20, fontWeight: '800' },
  countLabel: { color: '#64748b', fontSize: 11, marginTop: 2, textAlign: 'center' },
  countDivider: { width: 1, backgroundColor: '#334155', marginVertical: 4 },

  genresRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, marginBottom: 16 },
  genreChip: {
    backgroundColor: '#1e293b', borderRadius: 20,
    paddingHorizontal: 12, paddingVertical: 6,
    borderWidth: 1, borderColor: '#334155',
  },
  genreChipText: { color: '#94a3b8', fontSize: 13, fontWeight: '600' },

  sectionTitle: {
    color: '#64748b', fontSize: 11, fontWeight: '700',
    letterSpacing: 1, textTransform: 'uppercase',
    marginHorizontal: 16, marginBottom: 12,
  },

  emptyWrap: { alignItems: 'center', marginTop: 40, paddingHorizontal: 32 },
  emptyEmoji: { fontSize: 40, marginBottom: 12 },
  emptyText: { color: '#64748b', fontSize: 15, textAlign: 'center' },
})

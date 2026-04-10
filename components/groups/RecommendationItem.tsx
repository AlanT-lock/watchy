import { useState } from 'react'
import { View, Text, Image, TouchableOpacity, StyleSheet, Alert, ActivityIndicator } from 'react-native'
import { router } from 'expo-router'
import { GroupRecommendation } from '../../hooks/useGroupFeed'
import { useLibrary } from '../../hooks/useLibrary'
import { tmdb } from '../../lib/tmdb'

const AVATAR_COLORS = ['#6366f1', '#3b82f6', '#ec4899', '#f59e0b', '#10b981', '#8b5cf6']

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 60) return `il y a ${mins}m`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `il y a ${hours}h`
  const days = Math.floor(hours / 24)
  if (days < 7) return `il y a ${days}j`
  return new Date(dateStr).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
}

interface Props {
  item: GroupRecommendation
}

export function RecommendationItem({ item }: Props) {
  const { entries, add } = useLibrary()
  const [adding, setAdding] = useState(false)

  const posterUrl = item.poster_path ? tmdb.getPosterUrl(item.poster_path) : null
  const username = item.profile?.username ?? 'Utilisateur'
  const avatarUrl = item.profile?.avatar_url
  const colorIdx = username.charCodeAt(0) % AVATAR_COLORS.length
  const avatarColor = AVATAR_COLORS[colorIdx]

  const isInLibrary = entries.some(
    (e) => e.tmdb_id === item.tmdb_id && e.media_type === item.media_type
  )

  const handleAdd = async () => {
    if (isInLibrary) {
      router.push(`/media/${item.tmdb_id}?type=${item.media_type}`)
      return
    }
    setAdding(true)
    try {
      await add({
        tmdb_id: item.tmdb_id,
        media_type: item.media_type,
        status: 'to_watch',
        title: item.title ?? undefined,
        poster_path: item.poster_path,
      })
    } catch (e: any) {
      Alert.alert('Erreur', e.message)
    } finally {
      setAdding(false)
    }
  }

  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.85}
      onPress={() => router.push(`/media/${item.tmdb_id}?type=${item.media_type}`)}
    >
      {/* Who recommended */}
      <View style={styles.recommenderRow}>
        {avatarUrl ? (
          <Image source={{ uri: avatarUrl }} style={styles.recommenderAvatar} />
        ) : (
          <View style={[styles.recommenderAvatar, { backgroundColor: avatarColor }]}>
            <Text style={styles.recommenderAvatarText}>{username[0].toUpperCase()}</Text>
          </View>
        )}
        <View style={styles.recommenderInfo}>
          <Text style={styles.recommenderName}>@{username}</Text>
          <Text style={styles.recommenderTime}>{timeAgo(item.created_at)}</Text>
        </View>
        <View style={styles.typeBadge}>
          <Text style={styles.typeBadgeText}>
            {item.media_type === 'movie' ? '🎬' : '📺'}
          </Text>
        </View>
      </View>

      {/* Media card */}
      <View style={styles.mediaRow}>
        {posterUrl ? (
          <Image source={{ uri: posterUrl }} style={styles.poster} />
        ) : (
          <View style={[styles.poster, styles.posterPlaceholder]}>
            <Text style={styles.posterPlaceholderText}>
              {item.media_type === 'movie' ? '🎬' : '📺'}
            </Text>
          </View>
        )}

        <View style={styles.mediaInfo}>
          <Text style={styles.mediaTitle} numberOfLines={2}>
            {item.title ?? `TMDB #${item.tmdb_id}`}
          </Text>

          {item.vote_average != null && item.vote_average > 0 && (
            <View style={styles.ratingRow}>
              <Text style={styles.ratingStar}>★</Text>
              <Text style={styles.ratingValue}>{Number(item.vote_average).toFixed(1)}</Text>
              <Text style={styles.ratingMax}>/10</Text>
            </View>
          )}

          <TouchableOpacity
            style={[styles.addBtn, isInLibrary && styles.addBtnDone]}
            onPress={handleAdd}
            disabled={adding}
            activeOpacity={0.8}
          >
            {adding ? (
              <ActivityIndicator size="small" color="#6366f1" />
            ) : (
              <Text style={[styles.addBtnText, isInLibrary && styles.addBtnTextDone]}>
                {isInLibrary ? '✓ Dans ma liste' : '+ Ajouter'}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Message */}
      {item.message ? (
        <View style={styles.messageBox}>
          <Text style={styles.messageQuote}>"</Text>
          <Text style={styles.messageText}>{item.message}</Text>
        </View>
      ) : null}
    </TouchableOpacity>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#1e293b',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    gap: 12,
  },

  recommenderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  recommenderAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  recommenderAvatarText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  recommenderInfo: { flex: 1 },
  recommenderName: { color: '#e2e8f0', fontSize: 14, fontWeight: '700' },
  recommenderTime: { color: '#64748b', fontSize: 12, marginTop: 1 },
  typeBadge: {
    backgroundColor: '#0f172a',
    borderRadius: 8,
    width: 32,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
  typeBadgeText: { fontSize: 16 },

  mediaRow: { flexDirection: 'row', gap: 12 },
  poster: {
    width: 80,
    height: 120,
    borderRadius: 10,
    backgroundColor: '#0f172a',
  },
  posterPlaceholder: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  posterPlaceholderText: { fontSize: 28 },

  mediaInfo: { flex: 1, justifyContent: 'space-between' },
  mediaTitle: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '800',
    lineHeight: 22,
  },
  ratingRow: { flexDirection: 'row', alignItems: 'baseline', gap: 2, marginTop: 4 },
  ratingStar: { color: '#f59e0b', fontSize: 14 },
  ratingValue: { color: '#fff', fontSize: 15, fontWeight: '700' },
  ratingMax: { color: '#64748b', fontSize: 12 },

  addBtn: {
    marginTop: 8,
    backgroundColor: '#1e3a5f',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 14,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: '#6366f1',
    minWidth: 100,
    alignItems: 'center',
  },
  addBtnDone: {
    backgroundColor: '#0f2d1a',
    borderColor: '#10b981',
  },
  addBtnText: { color: '#6366f1', fontSize: 13, fontWeight: '700' },
  addBtnTextDone: { color: '#10b981' },

  messageBox: {
    backgroundColor: '#0f172a',
    borderRadius: 10,
    padding: 12,
    flexDirection: 'row',
    gap: 6,
  },
  messageQuote: { color: '#6366f1', fontSize: 20, fontWeight: '800', lineHeight: 22 },
  messageText: { color: '#94a3b8', fontSize: 14, lineHeight: 20, flex: 1, fontStyle: 'italic' },
})

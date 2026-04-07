import { View, Text, Image, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator, Alert } from 'react-native'
import { useLocalSearchParams, router } from 'expo-router'
import { useMediaDetail } from '../../hooks/useMediaDetail'
import { useLibrary } from '../../hooks/useLibrary'
import { tmdb } from '../../lib/tmdb'
import { MediaType, MediaStatus } from '../../types'

export default function MediaDetailScreen() {
  const { id, type } = useLocalSearchParams<{ id: string; type: MediaType }>()
  const { data: media, isLoading } = useMediaDetail(Number(id), type)
  const { addToLibrary, updateStatus, getLibraryEntry } = useLibrary()
  const entry = getLibraryEntry(Number(id))

  if (isLoading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color="#3b82f6" size="large" />
      </View>
    )
  }

  if (!media) return null

  const title = type === 'movie' ? media.title : media.name
  const date = (type === 'movie' ? media.release_date : media.first_air_date)?.slice(0, 4)
  const backdrop = tmdb.getBackdropUrl(media.backdrop_path)

  const handleAdd = async (status: MediaStatus) => {
    try {
      await addToLibrary({ tmdb_id: Number(id), media_type: type, status })
    } catch (e: any) {
      Alert.alert('Erreur', e.message)
    }
  }

  const handleUpdateStatus = async (status: MediaStatus) => {
    if (!entry) return
    try {
      await updateStatus({ id: entry.id, status })
    } catch (e: any) {
      Alert.alert('Erreur', e.message)
    }
  }

  const STATUS_LABELS: Record<MediaStatus, string> = {
    to_watch: 'À voir',
    watching: 'En cours',
    done: 'Terminé',
  }

  return (
    <ScrollView style={styles.container}>
      {backdrop && (
        <Image source={{ uri: backdrop }} style={styles.backdrop} resizeMode="cover" />
      )}
      <View style={styles.content}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.meta}>
          {type === 'movie' ? 'Film' : 'Série'} · {date} · ⭐ {media.vote_average?.toFixed(1)}
        </Text>
        {media.overview ? (
          <Text style={styles.overview}>{media.overview}</Text>
        ) : null}

        {!entry ? (
          <View style={styles.actions}>
            <Text style={styles.actionsLabel}>Ajouter à ta bibliothèque</Text>
            <TouchableOpacity style={styles.btn} onPress={() => handleAdd('to_watch')}>
              <Text style={styles.btnText}>+ À voir</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.btn, styles.btnWatching]} onPress={() => handleAdd('watching')}>
              <Text style={styles.btnText}>En cours</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.btn, styles.btnDone]} onPress={() => handleAdd('done')}>
              <Text style={styles.btnText}>Terminé</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.actions}>
            <Text style={styles.inLibrary}>✓ Dans ta bibliothèque</Text>
            <View style={styles.statusRow}>
              {(['to_watch', 'watching', 'done'] as MediaStatus[]).map((s) => (
                <TouchableOpacity
                  key={s}
                  style={[styles.statusChip, entry.status === s && styles.statusChipActive]}
                  onPress={() => handleUpdateStatus(s)}
                >
                  <Text style={[styles.statusChipText, entry.status === s && styles.statusChipTextActive]}>
                    {STATUS_LABELS[s]}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            {type === 'tv' && (
              <TouchableOpacity
                style={[styles.btn, { marginTop: 12 }]}
                onPress={() => router.push(`/series/${id}/progress?userMediaId=${entry.id}`)}
              >
                <Text style={styles.btnText}>📺 Suivre les épisodes</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[styles.btn, styles.btnReview, { marginTop: 8 }]}
              onPress={() => router.push(`/review/${id}?type=${type}`)}
            >
              <Text style={styles.btnText}>⭐ {entry.rating ? `Ma note : ${entry.rating}/5` : 'Noter & critiquer'}</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f172a' },
  backdrop: { width: '100%', height: 220 },
  content: { padding: 16 },
  title: { color: '#fff', fontSize: 22, fontWeight: 'bold', marginBottom: 6 },
  meta: { color: '#64748b', fontSize: 14, marginBottom: 12 },
  overview: { color: '#94a3b8', fontSize: 15, lineHeight: 22, marginBottom: 20 },
  actions: { gap: 10 },
  actionsLabel: { color: '#64748b', fontSize: 13, marginBottom: 4 },
  btn: { backgroundColor: '#3b82f6', borderRadius: 8, padding: 14, alignItems: 'center' },
  btnWatching: { backgroundColor: '#f59e0b' },
  btnDone: { backgroundColor: '#22c55e' },
  btnReview: { backgroundColor: '#6d28d9' },
  btnText: { color: '#fff', fontWeight: '600', fontSize: 15 },
  inLibrary: { color: '#22c55e', fontSize: 15, fontWeight: '600' },
  statusRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  statusChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: '#1e293b' },
  statusChipActive: { backgroundColor: '#3b82f6' },
  statusChipText: { color: '#64748b', fontSize: 13 },
  statusChipTextActive: { color: '#fff', fontWeight: '600' },
})

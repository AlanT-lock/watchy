import { View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { useSeriesProgress } from '../../../hooks/useSeriesProgress'
import { EpisodeRow } from '../../../components/series/EpisodeRow'

export default function SeriesProgressScreen() {
  const { id, userMediaId } = useLocalSearchParams<{ id: string; userMediaId: string }>()
  const tmdbId = Number(id)
  const { tvDetails, isEpisodeWatched, markEpisode, markSeason } = useSeriesProgress(tmdbId, userMediaId)

  if (!tvDetails) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color="#3b82f6" size="large" />
      </View>
    )
  }

  const seasons = (tvDetails.seasons ?? []).filter((s: any) => s.season_number > 0)

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16 }}>
      <Text style={styles.title}>{tvDetails.name}</Text>

      {seasons.map((season: any) => {
        const watchedCount = Array.from({ length: season.episode_count }, (_, i) => i + 1)
          .filter((ep) => isEpisodeWatched(season.season_number, ep)).length
        const allWatched = watchedCount === season.episode_count

        return (
          <View key={season.season_number} style={styles.season}>
            <TouchableOpacity
              style={styles.seasonHeader}
              onPress={() =>
                markSeason({
                  season: season.season_number,
                  episodeCount: season.episode_count,
                  watched: !allWatched,
                })
              }
            >
              <View>
                <Text style={styles.seasonTitle}>Saison {season.season_number}</Text>
                <Text style={styles.seasonProgress}>
                  {watchedCount}/{season.episode_count} épisodes
                </Text>
              </View>
              <Text style={[styles.seasonCheck, allWatched && styles.seasonCheckDone]}>
                {allWatched ? '✓ Tout vu' : 'Tout marquer'}
              </Text>
            </TouchableOpacity>

            {Array.from({ length: season.episode_count }, (_, i) => i + 1).map((ep) => (
              <EpisodeRow
                key={ep}
                episode={ep}
                name={`Épisode ${ep}`}
                watched={isEpisodeWatched(season.season_number, ep)}
                onToggle={() =>
                  markEpisode({
                    season: season.season_number,
                    episode: ep,
                    watched: !isEpisodeWatched(season.season_number, ep),
                  })
                }
              />
            ))}
          </View>
        )
      })}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f172a' },
  title: { color: '#fff', fontSize: 20, fontWeight: 'bold', marginBottom: 20 },
  season: { marginBottom: 24 },
  seasonHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
    marginBottom: 8,
  },
  seasonTitle: { color: '#fff', fontSize: 16, fontWeight: '600' },
  seasonProgress: { color: '#64748b', fontSize: 12, marginTop: 2 },
  seasonCheck: { color: '#64748b', fontSize: 13 },
  seasonCheckDone: { color: '#22c55e', fontWeight: '600' },
})

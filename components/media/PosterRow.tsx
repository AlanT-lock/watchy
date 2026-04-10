import { FlatList, View, Text, Image, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native'
import { router } from 'expo-router'
import { tmdb } from '../../lib/tmdb'
import { RecoItem } from '../../hooks/useRecommendations'

function ratingColor(score: number): string {
  if (score < 3) return '#ef4444'
  if (score < 5) return '#f97316'
  if (score < 8) return '#22c55e'
  return '#3b82f6'
}

interface Props {
  title: string
  subtitle?: string
  items: RecoItem[]
  loading?: boolean
}

export function PosterRow({ title, subtitle, items, loading }: Props) {
  if (!loading && items.length === 0) return null

  return (
    <View style={s.section}>
      <View style={s.header}>
        <Text style={s.title}>{title}</Text>
        {subtitle ? <Text style={s.subtitle}>{subtitle}</Text> : null}
      </View>

      {loading ? (
        <View style={s.loadingWrap}>
          <ActivityIndicator color="#6366f1" />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => `${item.media_type}-${item.id}`}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.list}
          renderItem={({ item }) => {
            const posterUrl = tmdb.getPosterUrl(item.poster_path)
            return (
              <TouchableOpacity
                style={s.card}
                activeOpacity={0.8}
                onPress={() => router.push(`/media/${item.id}?type=${item.media_type}`)}
              >
                {posterUrl ? (
                  <Image source={{ uri: posterUrl }} style={s.poster} />
                ) : (
                  <View style={[s.poster, s.posterPlaceholder]}>
                    <Text style={s.placeholderEmoji}>{item.media_type === 'movie' ? '🎬' : '📺'}</Text>
                  </View>
                )}
                {item.vote_average > 0 && (
                  <View style={[s.badge, { borderColor: ratingColor(item.vote_average) }]}>
                    <Text style={[s.badgeText, { color: ratingColor(item.vote_average) }]}>
                      ★ {item.vote_average.toFixed(1)}
                    </Text>
                  </View>
                )}
                <View style={s.typeTag}>
                  <Text style={s.typeTagText}>{item.media_type === 'movie' ? '🎬' : '📺'}</Text>
                </View>
                <Text style={s.cardTitle} numberOfLines={2}>{item.title}</Text>
              </TouchableOpacity>
            )
          }}
        />
      )}
    </View>
  )
}

const POSTER_WIDTH = 110

const s = StyleSheet.create({
  section: { marginBottom: 32 },
  header: { paddingHorizontal: 16, marginBottom: 12 },
  title: { color: '#fff', fontSize: 18, fontWeight: '700' },
  subtitle: { color: '#64748b', fontSize: 13, marginTop: 2 },
  loadingWrap: { height: 180, justifyContent: 'center', alignItems: 'center' },
  list: { paddingHorizontal: 16, gap: 12 },
  card: { width: POSTER_WIDTH },
  poster: { width: POSTER_WIDTH, height: POSTER_WIDTH * 1.5, borderRadius: 10, backgroundColor: '#1e293b' },
  posterPlaceholder: { justifyContent: 'center', alignItems: 'center' },
  placeholderEmoji: { fontSize: 32 },
  badge: {
    position: 'absolute', top: 6, right: 4,
    backgroundColor: 'rgba(0,0,0,0.82)', borderRadius: 8,
    paddingHorizontal: 6, paddingVertical: 3,
    borderWidth: 1,
  },
  badgeText: { fontSize: 11, fontWeight: '800' },
  typeTag: {
    position: 'absolute', bottom: 28, right: 4,
    backgroundColor: 'rgba(0,0,0,0.65)', borderRadius: 6, padding: 3,
  },
  typeTagText: { fontSize: 10 },
  cardTitle: { color: '#94a3b8', fontSize: 12, marginTop: 6, lineHeight: 16 },
})

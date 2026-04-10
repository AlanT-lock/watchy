import { View, Text, Image, TouchableOpacity, StyleSheet } from 'react-native'
import { tmdb } from '../../lib/tmdb'
import { SwipeItem } from '../../hooks/useSwipeFeed'

interface Props {
  item:         SwipeItem
  overlayState: 'none' | 'yes' | 'no'
  onStar:       (rating: number) => void
}

export function SwipeCard({ item, overlayState, onStar }: Props) {
  const posterUrl = tmdb.getPosterUrl(item.posterPath)

  return (
    <View style={styles.card}>
      {/* Poster */}
      {posterUrl ? (
        <Image source={{ uri: posterUrl }} style={styles.poster} resizeMode="cover" />
      ) : (
        <View style={[styles.poster, styles.posterPlaceholder]}>
          <Text style={styles.placeholderEmoji}>🎬</Text>
        </View>
      )}

      {/* Media type badge */}
      <View style={styles.badge}>
        <Text style={styles.badgeText}>
          {item.mediaType === 'movie' ? '🎬 Film' : '📺 Série'}
        </Text>
      </View>

      {/* Swipe right overlay */}
      {overlayState === 'yes' && (
        <View style={[styles.overlay, styles.overlayYes]}>
          <Text style={styles.overlayText}>✅ À VOIR</Text>
        </View>
      )}

      {/* Swipe left overlay */}
      {overlayState === 'no' && (
        <View style={[styles.overlay, styles.overlayNo]}>
          <Text style={styles.overlayText}>❌ PAS INTÉRESSÉ</Text>
        </View>
      )}

      {/* Gradient info area */}
      <View style={styles.infoGradient}>
        <Text style={styles.title} numberOfLines={2}>{item.title}</Text>
        <View style={styles.metaRow}>
          {item.year ? <Text style={styles.year}>{item.year}</Text> : null}
          {item.voteAverage > 0 && (
            <Text style={styles.rating}>⭐ {item.voteAverage.toFixed(1)}</Text>
          )}
        </View>
      </View>

      {/* Stars "Déjà vu ?" */}
      <View style={styles.starsRow}>
        <Text style={styles.starsLabel}>Déjà vu ?</Text>
        {[1, 2, 3, 4, 5].map((n) => (
          <TouchableOpacity key={n} onPress={() => onStar(n)} hitSlop={10} activeOpacity={0.7}>
            <Text style={styles.star}>★</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: '#0f1a2e',
    borderRadius: 24,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 10,
  },

  poster: {
    width: '100%',
    flex: 1,
  },
  posterPlaceholder: {
    backgroundColor: '#1e293b',
    justifyContent: 'center',
    alignItems: 'center',
  },
  placeholderEmoji: { fontSize: 56 },

  badge: {
    position: 'absolute',
    top: 14,
    left: 14,
    backgroundColor: 'rgba(0,0,0,0.65)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: { color: '#fff', fontSize: 12, fontWeight: '700' },

  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'flex-start',
    alignItems: 'flex-start',
    padding: 20,
    paddingTop: 30,
  },
  overlayYes: { backgroundColor: 'rgba(16,185,129,0.25)' },
  overlayNo:  { backgroundColor: 'rgba(239,68,68,0.25)' },
  overlayText: {
    fontSize: 22,
    fontWeight: '900',
    color: '#fff',
    borderWidth: 3,
    borderColor: '#fff',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 4,
    overflow: 'hidden',
  },

  infoGradient: {
    position: 'absolute',
    bottom: 68,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingTop: 40,
    paddingBottom: 12,
    backgroundColor: 'rgba(0,0,0,0.7)',
  },
  title: { color: '#fff', fontSize: 20, fontWeight: '800', marginBottom: 4 },
  metaRow: { flexDirection: 'row', gap: 12 },
  year:    { color: '#94a3b8', fontSize: 14 },
  rating:  { color: '#fbbf24', fontSize: 14 },

  starsRow: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(7,13,26,0.95)',
    paddingHorizontal: 16,
  },
  starsLabel: { color: '#64748b', fontSize: 13, fontWeight: '600', marginRight: 4 },
  star:       { color: '#f59e0b', fontSize: 28 },
})

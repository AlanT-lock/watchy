import { useState } from 'react'
import { View, FlatList, TouchableOpacity, Text, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useLibrary } from '../../hooks/useLibrary'
import { MediaCard } from '../../components/media/MediaCard'
import { SwipeableRow } from '../../components/SwipeableRow'
import { MediaStatus, MediaType } from '../../types'

const STATUS_TABS: { label: string; value: MediaStatus }[] = [
  { label: 'À voir',   value: 'to_watch' },
  { label: 'En cours', value: 'watching' },
  { label: 'Terminé',  value: 'done'     },
]

export default function LibraryScreen() {
  const insets = useSafeAreaInsets()
  const [status,     setStatus]     = useState<MediaStatus>('watching')
  const [typeFilter, setTypeFilter] = useState<MediaType | 'all'>('all')
  const { entries, isLoading, deleteEntry } = useLibrary()

  const filtered = entries.filter(
    (e) => e.status === status && (typeFilter === 'all' || e.media_type === typeFilter),
  )

  return (
    <View style={styles.container}>
      {/* Status tabs — padded for notch */}
      <View style={[styles.tabs, { paddingTop: insets.top }]}>
        {STATUS_TABS.map((tab) => (
          <TouchableOpacity
            key={tab.value}
            style={[styles.tab, status === tab.value && styles.tabActive]}
            onPress={() => setStatus(tab.value)}
          >
            <Text style={[styles.tabText, status === tab.value && styles.tabTextActive]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Type filter */}
      <View style={styles.typeFilters}>
        {(['all', 'movie', 'tv'] as const).map((t) => (
          <TouchableOpacity
            key={t}
            style={[styles.chip, typeFilter === t && styles.chipActive]}
            onPress={() => setTypeFilter(t)}
          >
            <Text style={[styles.chipText, typeFilter === t && styles.chipTextActive]}>
              {t === 'all' ? 'Tout' : t === 'movie' ? 'Films' : 'Séries'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <SwipeableRow
            itemTitle={item.title ?? undefined}
            onDelete={() => deleteEntry(item.id)}
          >
            <MediaCard
              item={item}
              title={item.title ?? undefined}
              posterPath={item.poster_path}
            />
          </SwipeableRow>
        )}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {isLoading ? 'Chargement…' : 'Aucun contenu ici'}
          </Text>
        }
        contentContainerStyle={{ padding: 16, flexGrow: 1 }}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  container:   { flex: 1, backgroundColor: '#0f172a' },

  tabs:        { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#1e293b' },
  tab:         { flex: 1, paddingVertical: 14, alignItems: 'center' },
  tabActive:   { borderBottomWidth: 2, borderBottomColor: '#3b82f6' },
  tabText:     { color: '#64748b', fontSize: 14 },
  tabTextActive: { color: '#3b82f6', fontWeight: '600' },

  typeFilters: { flexDirection: 'row', gap: 8, padding: 12 },
  chip:        { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, backgroundColor: '#1e293b' },
  chipActive:  { backgroundColor: '#3b82f6' },
  chipText:    { color: '#64748b', fontSize: 13 },
  chipTextActive: { color: '#fff' },

  empty: { color: '#475569', textAlign: 'center', marginTop: 60, fontSize: 15 },
})

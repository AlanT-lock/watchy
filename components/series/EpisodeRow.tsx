import { TouchableOpacity, Text, View, StyleSheet } from 'react-native'

interface Props {
  episode: number
  name: string
  watched: boolean
  onToggle: () => void
}

export function EpisodeRow({ episode, name, watched, onToggle }: Props) {
  return (
    <TouchableOpacity style={styles.row} onPress={onToggle} activeOpacity={0.7}>
      <View style={[styles.check, watched && styles.checkActive]}>
        {watched && <Text style={styles.checkMark}>✓</Text>}
      </View>
      <Text style={styles.number}>E{episode}</Text>
      <Text style={styles.name} numberOfLines={1}>{name}</Text>
    </TouchableOpacity>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 12 },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkActive: { backgroundColor: '#22c55e', borderColor: '#22c55e' },
  checkMark: { color: '#fff', fontSize: 12, fontWeight: 'bold' },
  number: { color: '#64748b', fontSize: 13, width: 32 },
  name: { color: '#e2e8f0', fontSize: 14, flex: 1 },
})

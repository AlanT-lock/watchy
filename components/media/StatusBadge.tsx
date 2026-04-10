import { View, Text, StyleSheet } from 'react-native'
import { MediaStatus } from '../../types'

const labels: Record<MediaStatus, string> = {
  to_watch: 'À voir',
  watching: 'En cours',
  done: 'Terminé',
  rejected: '',
}

const colors: Record<MediaStatus, string> = {
  to_watch: '#475569',
  watching: '#f59e0b',
  done: '#22c55e',
  rejected: '#475569',
}

export function StatusBadge({ status }: { status: MediaStatus }) {
  if (!labels[status]) return null
  return (
    <View style={[styles.badge, { backgroundColor: colors[status] + '33' }]}>
      <Text style={[styles.text, { color: colors[status] }]}>{labels[status]}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  badge: { borderRadius: 4, paddingHorizontal: 8, paddingVertical: 2, alignSelf: 'flex-start' },
  text: { fontSize: 11, fontWeight: '600' },
})

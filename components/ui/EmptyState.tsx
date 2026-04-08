import { View, Text, StyleSheet } from 'react-native'
interface Props { icon?: string; message: string; sub?: string }
export function EmptyState({ icon = '🎬', message, sub }: Props) {
  return (
    <View style={styles.c}>
      <Text style={styles.icon}>{icon}</Text>
      <Text style={styles.msg}>{message}</Text>
      {sub && <Text style={styles.sub}>{sub}</Text>}
    </View>
  )
}
const styles = StyleSheet.create({
  c: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 40 },
  icon: { fontSize: 48, marginBottom: 16 },
  msg: { color: '#94a3b8', fontSize: 17, fontWeight: '600', textAlign: 'center' },
  sub: { color: '#475569', fontSize: 14, textAlign: 'center', marginTop: 8 },
})

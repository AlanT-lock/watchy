import { View, Text, TouchableOpacity, StyleSheet } from 'react-native'
interface Props { message: string; onRetry?: () => void }
export function ErrorMessage({ message, onRetry }: Props) {
  return (
    <View style={styles.c}>
      <Text style={styles.msg}>⚠️ {message}</Text>
      {onRetry && <TouchableOpacity onPress={onRetry}><Text style={styles.retry}>Réessayer</Text></TouchableOpacity>}
    </View>
  )
}
const styles = StyleSheet.create({
  c: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 40 },
  msg: { color: '#f87171', fontSize: 15, textAlign: 'center', marginBottom: 12 },
  retry: { color: '#3b82f6', fontSize: 15 },
})

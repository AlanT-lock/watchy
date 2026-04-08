import { ActivityIndicator, View, StyleSheet } from 'react-native'
export function LoadingSpinner() {
  return <View style={styles.c}><ActivityIndicator color="#3b82f6" size="large" /></View>
}
const styles = StyleSheet.create({ c: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f172a' } })

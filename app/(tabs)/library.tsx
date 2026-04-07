import { View, Text, StyleSheet } from 'react-native'
export default function LibraryScreen() {
  return <View style={s.c}><Text style={s.t}>Bibliothèque</Text></View>
}
const s = StyleSheet.create({ c: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f172a' }, t: { color: '#fff', fontSize: 18 } })

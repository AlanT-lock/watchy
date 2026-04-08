import { TouchableOpacity, Text, View, StyleSheet } from 'react-native'
import { router } from 'expo-router'
import { Group } from '../../types'

export function GroupCard({ group }: { group: Group }) {
  return (
    <TouchableOpacity style={styles.card} onPress={() => router.push(`/groups/${group.id}`)}>
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{(group.name ?? '?').charAt(0).toUpperCase()}</Text>
      </View>
      <View>
        <Text style={styles.name}>{group.name}</Text>
        <Text style={styles.code}>Code : {group.invite_code}</Text>
      </View>
    </TouchableOpacity>
  )
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, backgroundColor: '#1e293b', borderRadius: 12, marginBottom: 12 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#3b82f6', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  name: { color: '#fff', fontSize: 16, fontWeight: '600' },
  code: { color: '#64748b', fontSize: 12, marginTop: 2 },
})

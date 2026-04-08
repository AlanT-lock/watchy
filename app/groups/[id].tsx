import { useState } from 'react'
import { View, Text, FlatList, TouchableOpacity, TextInput, Modal, StyleSheet, Share, Alert } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { useGroupFeed } from '../../hooks/useGroupFeed'
import { useGroups } from '../../hooks/useGroups'
import { RecommendationItem } from '../../components/groups/RecommendationItem'

export default function GroupDetailScreen() {
  const params = useLocalSearchParams<{ id: string }>()
  const id = (Array.isArray(params.id) ? params.id[0] : params.id) ?? ''
  const { recommendations, members, isLoading, recommend } = useGroupFeed(id)
  const { groups } = useGroups()
  const group = groups.find((g) => g.id === id)
  const [showReco, setShowReco] = useState(false)
  const [tmdbInput, setTmdbInput] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)

  const handleShare = () => {
    if (!group) return
    Share.share({
      message: `Rejoins mon groupe "${group.name}" sur Movie Tracker ! Code : ${group.invite_code}`,
    })
  }

  const handleRecommend = async () => {
    if (!tmdbInput) return
    setLoading(true)
    try {
      await recommend({ tmdb_id: Number(tmdbInput), media_type: 'movie', message: message || undefined })
      setTmdbInput('')
      setMessage('')
      setShowReco(false)
    } catch (e: any) {
      Alert.alert('Erreur', e.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.groupName}>{group?.name}</Text>
        <View style={styles.headerActions}>
          <TouchableOpacity style={styles.smallBtn} onPress={handleShare}>
            <Text style={styles.smallBtnText}>Partager</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.smallBtn, styles.smallBtnPrimary]} onPress={() => setShowReco(true)}>
            <Text style={styles.smallBtnText}>+ Reco</Text>
          </TouchableOpacity>
        </View>
      </View>

      <Text style={styles.membersCount}>{members.length} membre{members.length > 1 ? 's' : ''}</Text>

      <FlatList
        data={recommendations}
        keyExtractor={(r) => r.id}
        renderItem={({ item }) => <RecommendationItem item={item} />}
        ListEmptyComponent={<Text style={styles.empty}>Pas encore de recommandations</Text>}
        contentContainerStyle={{ padding: 16 }}
      />

      <Modal visible={showReco} transparent animationType="slide" onRequestClose={() => setShowReco(false)}>
        <View style={styles.modal}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Recommander</Text>
            <TextInput style={styles.input} placeholder="TMDB ID (depuis la fiche détail)" placeholderTextColor="#475569" value={tmdbInput} onChangeText={setTmdbInput} keyboardType="numeric" />
            <TextInput style={styles.input} placeholder="Message (optionnel)" placeholderTextColor="#475569" value={message} onChangeText={setMessage} />
            <TouchableOpacity style={styles.btn} onPress={handleRecommend} disabled={loading}>
              <Text style={styles.btnText}>{loading ? 'Envoi...' : 'Recommander'}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setShowReco(false)}>
              <Text style={styles.cancel}>Annuler</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: '#1e293b' },
  groupName: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  headerActions: { flexDirection: 'row', gap: 8 },
  smallBtn: { backgroundColor: '#1e293b', borderRadius: 6, paddingHorizontal: 12, paddingVertical: 6 },
  smallBtnPrimary: { backgroundColor: '#3b82f6' },
  smallBtnText: { color: '#fff', fontSize: 13 },
  membersCount: { color: '#64748b', fontSize: 13, paddingHorizontal: 16, paddingTop: 10 },
  empty: { color: '#475569', textAlign: 'center', marginTop: 60 },
  modal: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#00000088' },
  modalContent: { backgroundColor: '#1e293b', padding: 24, borderTopLeftRadius: 20, borderTopRightRadius: 20, gap: 12 },
  modalTitle: { color: '#fff', fontSize: 18, fontWeight: 'bold', marginBottom: 8 },
  input: { backgroundColor: '#0f172a', color: '#fff', borderRadius: 8, padding: 14, fontSize: 16 },
  btn: { backgroundColor: '#3b82f6', borderRadius: 8, padding: 14, alignItems: 'center' },
  btnText: { color: '#fff', fontWeight: '600' },
  cancel: { color: '#64748b', textAlign: 'center', padding: 8 },
})

import { useState } from 'react'
import { View, Text, FlatList, TouchableOpacity, TextInput, Modal, StyleSheet, Alert, KeyboardAvoidingView, Platform, TouchableWithoutFeedback, Keyboard } from 'react-native'
import { useGroups } from '../../hooks/useGroups'
import { GroupCard } from '../../components/groups/GroupCard'

export default function GroupsScreen() {
  const { groups, isLoading, createGroup, joinByCode } = useGroups()
  const [showCreate, setShowCreate] = useState(false)
  const [showJoin, setShowJoin] = useState(false)
  const [groupName, setGroupName] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [loading, setLoading] = useState(false)

  const handleCreate = async () => {
    if (!groupName.trim()) return
    setLoading(true)
    try {
      await createGroup(groupName.trim())
      setGroupName('')
      setShowCreate(false)
    } catch (e: any) {
      Alert.alert('Erreur', e.message)
    } finally {
      setLoading(false)
    }
  }

  const handleJoin = async () => {
    if (inviteCode.length < 6) return
    setLoading(true)
    try {
      await joinByCode(inviteCode)
      setInviteCode('')
      setShowJoin(false)
    } catch (e: any) {
      Alert.alert('Erreur', e.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.actions}>
        <TouchableOpacity style={styles.btn} onPress={() => setShowCreate(true)} disabled={loading}>
          <Text style={styles.btnText}>+ Créer un groupe</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.btn, styles.btnSecondary]} onPress={() => setShowJoin(true)} disabled={loading}>
          <Text style={styles.btnText}>Rejoindre</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={groups}
        keyExtractor={(g) => g.id}
        renderItem={({ item }) => <GroupCard group={item} />}
        ListEmptyComponent={<Text style={styles.empty}>Tu n'as pas encore de groupe</Text>}
        contentContainerStyle={{ padding: 16 }}
      />

      {/* Create modal */}
      <Modal visible={showCreate} transparent animationType="slide" onRequestClose={() => { Keyboard.dismiss(); setShowCreate(false) }}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <TouchableWithoutFeedback onPress={() => { Keyboard.dismiss(); setShowCreate(false) }}>
            <View style={styles.modal}>
              <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
                <View style={styles.modalContent}>
                  <Text style={styles.modalTitle}>Créer un groupe</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Nom du groupe"
                    placeholderTextColor="#475569"
                    value={groupName}
                    onChangeText={setGroupName}
                    autoFocus
                    returnKeyType="done"
                    onSubmitEditing={handleCreate}
                  />
                  <TouchableOpacity style={styles.btn} onPress={handleCreate} disabled={loading}>
                    <Text style={styles.btnText}>{loading ? 'Création...' : 'Créer'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => { Keyboard.dismiss(); setShowCreate(false) }}>
                    <Text style={styles.cancel}>Annuler</Text>
                  </TouchableOpacity>
                </View>
              </TouchableWithoutFeedback>
            </View>
          </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
      </Modal>

      {/* Join modal */}
      <Modal visible={showJoin} transparent animationType="slide" onRequestClose={() => { Keyboard.dismiss(); setShowJoin(false) }}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <TouchableWithoutFeedback onPress={() => { Keyboard.dismiss(); setShowJoin(false) }}>
            <View style={styles.modal}>
              <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
                <View style={styles.modalContent}>
                  <Text style={styles.modalTitle}>Rejoindre un groupe</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Code d'invitation (6 chars)"
                    placeholderTextColor="#475569"
                    value={inviteCode}
                    onChangeText={setInviteCode}
                    autoCapitalize="characters"
                    maxLength={6}
                    autoFocus
                    returnKeyType="done"
                    onSubmitEditing={handleJoin}
                  />
                  <TouchableOpacity style={styles.btn} onPress={handleJoin} disabled={loading}>
                    <Text style={styles.btnText}>{loading ? 'Rejoindre...' : 'Rejoindre'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => { Keyboard.dismiss(); setShowJoin(false) }}>
                    <Text style={styles.cancel}>Annuler</Text>
                  </TouchableOpacity>
                </View>
              </TouchableWithoutFeedback>
            </View>
          </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  actions: { flexDirection: 'row', gap: 12, padding: 16 },
  btn: { flex: 1, backgroundColor: '#3b82f6', borderRadius: 8, padding: 12, alignItems: 'center' },
  btnSecondary: { backgroundColor: '#1e293b' },
  btnText: { color: '#fff', fontWeight: '600' },
  empty: { color: '#475569', textAlign: 'center', marginTop: 60 },
  modal: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#00000088' },
  modalContent: { backgroundColor: '#1e293b', padding: 24, borderTopLeftRadius: 20, borderTopRightRadius: 20, gap: 12 },
  modalTitle: { color: '#fff', fontSize: 18, fontWeight: 'bold', marginBottom: 8 },
  input: { backgroundColor: '#0f172a', color: '#fff', borderRadius: 8, padding: 14, fontSize: 16 },
  cancel: { color: '#64748b', textAlign: 'center', padding: 8 },
})

import { useState } from 'react'
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, ScrollView } from 'react-native'
import { useLocalSearchParams, router } from 'expo-router'
import { StarRating } from '../../components/ui/StarRating'
import { useLibrary } from '../../hooks/useLibrary'
import { MediaType } from '../../types'

export default function ReviewScreen() {
  const { id, type } = useLocalSearchParams<{ id: string; type: MediaType }>()
  const { getLibraryEntry, updateRating } = useLibrary()
  const entry = getLibraryEntry(Number(id))

  const [rating, setRating] = useState(entry?.rating ?? 0)
  const [review, setReview] = useState(entry?.review ?? '')
  const [loading, setLoading] = useState(false)

  if (!entry) {
    return (
      <View style={styles.container}>
        <Text style={styles.error}>Ajoute ce contenu à ta bibliothèque d'abord.</Text>
      </View>
    )
  }

  const handleSave = async () => {
    if (rating === 0) {
      Alert.alert('Note requise', 'Choisis au moins 1 étoile.')
      return
    }
    setLoading(true)
    try {
      await updateRating({ id: entry.id, rating, review: review.trim() || undefined })
      router.back()
    } catch (e: any) {
      Alert.alert('Erreur', e.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 24 }}>
      <Text style={styles.title}>
        {type === 'movie' ? '🎬' : '📺'} Ma note
      </Text>

      <Text style={styles.label}>Note</Text>
      <StarRating rating={rating} onRate={setRating} size={40} />

      <Text style={[styles.label, { marginTop: 28 }]}>Critique (optionnel)</Text>
      <TextInput
        style={styles.textarea}
        multiline
        numberOfLines={6}
        placeholder="Qu'est-ce que tu en as pensé ?"
        placeholderTextColor="#475569"
        value={review}
        onChangeText={setReview}
        textAlignVertical="top"
      />

      <TouchableOpacity
        style={[styles.button, loading && styles.buttonDisabled]}
        onPress={handleSave}
        disabled={loading}
      >
        <Text style={styles.buttonText}>
          {loading ? 'Enregistrement...' : 'Enregistrer'}
        </Text>
      </TouchableOpacity>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  title: { color: '#fff', fontSize: 22, fontWeight: 'bold', marginBottom: 24 },
  label: { color: '#94a3b8', fontSize: 14, marginBottom: 12 },
  textarea: {
    backgroundColor: '#1e293b',
    color: '#fff',
    borderRadius: 10,
    padding: 14,
    fontSize: 15,
    minHeight: 120,
    marginBottom: 24,
  },
  button: { backgroundColor: '#3b82f6', borderRadius: 8, padding: 14, alignItems: 'center' },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: '#fff', fontWeight: '600', fontSize: 16 },
  error: { color: '#f87171', fontSize: 15, textAlign: 'center', marginTop: 40 },
})

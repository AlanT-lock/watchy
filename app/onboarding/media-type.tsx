import { useState } from 'react'
import { View, Text, TouchableOpacity, StyleSheet, Animated } from 'react-native'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useOnboardingStore } from '../../store/onboardingStore'

const OPTIONS: { value: 'movie' | 'tv' | 'both'; emoji: string; title: string; tagline: string; desc: string }[] = [
  {
    value: 'movie',
    emoji: '🎥',
    title: 'Cinéphile',
    tagline: 'Le grand écran, toujours.',
    desc: "Tu ne rates aucune sortie, les Oscars c'est ton Super Bowl.",
  },
  {
    value: 'tv',
    emoji: '📺',
    title: 'Sériephile',
    tagline: 'Encore un épisode... ou dix.',
    desc: 'Tu parles en saisons, tu vis en cliffhangers.',
  },
  {
    value: 'both',
    emoji: '🎭',
    title: 'Binge-Master',
    tagline: 'Tout. Maintenant. Toujours.',
    desc: 'Films, séries, peu importe — pourvu que ça soit sur un écran.',
  },
]

export default function MediaTypeScreen() {
  const insets = useSafeAreaInsets()
  const { setMediaPreference } = useOnboardingStore()
  const [selected, setSelected] = useState<'movie' | 'tv' | 'both' | null>(null)

  const handleSelect = (value: 'movie' | 'tv' | 'both') => {
    setSelected(value)
    setMediaPreference(value)
  }

  const handleNext = () => {
    if (!selected) return
    router.push('/onboarding/platforms')
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top + 20 }]}>
      <View style={styles.header}>
        <Text style={styles.title}>Tu es plutôt...</Text>
        <Text style={styles.subtitle}>Choisis ton profil de spectateur</Text>
      </View>

      <View style={styles.options}>
        {OPTIONS.map((opt) => {
          const isSelected = selected === opt.value
          return (
            <TouchableOpacity
              key={opt.value}
              style={[styles.card, isSelected && styles.cardSelected]}
              onPress={() => handleSelect(opt.value)}
              activeOpacity={0.85}
            >
              <Text style={styles.cardEmoji}>{opt.emoji}</Text>
              <View style={styles.cardContent}>
                <Text style={[styles.cardTitle, isSelected && styles.cardTitleSelected]}>{opt.title}</Text>
                <Text style={[styles.cardTagline, isSelected && styles.cardTaglineSelected]}>{opt.tagline}</Text>
                <Text style={styles.cardDesc}>{opt.desc}</Text>
              </View>
              {isSelected && <Text style={styles.check}>✓</Text>}
            </TouchableOpacity>
          )
        })}
      </View>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
        <TouchableOpacity
          style={[styles.button, !selected && styles.buttonDisabled]}
          onPress={handleNext}
          activeOpacity={0.85}
        >
          <Text style={styles.buttonText}>Voir mes premiers picks 🍿</Text>
        </TouchableOpacity>
        <Text style={styles.steps}>Étape 2 sur 4</Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  header: { paddingHorizontal: 24, paddingBottom: 24 },
  title: { fontSize: 28, fontWeight: '800', color: '#fff', marginBottom: 6 },
  subtitle: { fontSize: 15, color: '#94a3b8' },
  options: { flex: 1, paddingHorizontal: 20, gap: 14 },
  card: {
    flexDirection: 'row', alignItems: 'center', gap: 16,
    backgroundColor: '#1e293b', borderRadius: 20, padding: 20,
    borderWidth: 2, borderColor: 'transparent',
  },
  cardSelected: { backgroundColor: '#1e1b4b', borderColor: '#6366f1' },
  cardEmoji: { fontSize: 36 },
  cardContent: { flex: 1 },
  cardTitle: { fontSize: 20, fontWeight: '800', color: '#94a3b8', marginBottom: 2 },
  cardTitleSelected: { color: '#fff' },
  cardTagline: { fontSize: 14, fontWeight: '600', color: '#475569', marginBottom: 4 },
  cardTaglineSelected: { color: '#a5b4fc' },
  cardDesc: { fontSize: 13, color: '#475569', lineHeight: 18 },
  check: { fontSize: 22, color: '#6366f1', fontWeight: '800' },
  footer: { padding: 24, paddingTop: 16 },
  button: { backgroundColor: '#6366f1', borderRadius: 16, paddingVertical: 16, alignItems: 'center' },
  buttonDisabled: { opacity: 0.4 },
  buttonText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  steps: { color: '#475569', textAlign: 'center', marginTop: 10, fontSize: 13 },
})

import { useState, useEffect, useRef } from 'react'
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ActivityIndicator, Animated,
} from 'react-native'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { supabase } from '../../lib/supabase'
import { useAuthStore } from '../../store/authStore'

const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,20}$/

type Status = 'idle' | 'checking' | 'available' | 'taken' | 'invalid'

export default function UsernameScreen() {
  const insets = useSafeAreaInsets()
  const { session } = useAuthStore()
  const [username, setUsername] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [saving, setSaving] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const shakeAnim = useRef(new Animated.Value(0)).current

  // Pre-fill if they already have a non-generated username
  useEffect(() => {
    if (!session?.user) return
    supabase
      .from('profiles')
      .select('username')
      .eq('id', session.user.id)
      .single()
      .then(({ data }) => {
        if (data?.username && !data.username.startsWith('user_')) {
          setUsername(data.username)
        }
      })
  }, [])

  const shake = () => {
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 6, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 60, useNativeDriver: true }),
    ]).start()
  }

  const checkUsername = (value: string) => {
    setUsername(value)
    if (debounceRef.current) clearTimeout(debounceRef.current)

    if (value.length < 3) {
      setStatus(value.length === 0 ? 'idle' : 'invalid')
      return
    }
    if (!USERNAME_REGEX.test(value)) {
      setStatus('invalid')
      return
    }

    setStatus('checking')
    debounceRef.current = setTimeout(async () => {
      const { data } = await supabase
        .from('profiles')
        .select('id')
        .eq('username', value.toLowerCase())
        .neq('id', session?.user?.id ?? '')
        .maybeSingle()
      setStatus(data ? 'taken' : 'available')
    }, 500)
  }

  const handleSubmit = async () => {
    if (status !== 'available' && status !== 'idle') {
      shake()
      return
    }
    if (!USERNAME_REGEX.test(username)) {
      shake()
      return
    }
    setSaving(true)
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ username: username.toLowerCase() })
        .eq('id', session!.user.id)
      if (error) {
        if (error.code === '23505') setStatus('taken')
        shake()
        return
      }
      router.replace('/onboarding/welcome')
    } catch {
      shake()
    } finally {
      setSaving(false)
    }
  }

  const statusColor = {
    idle: '#475569',
    checking: '#94a3b8',
    available: '#22c55e',
    taken: '#ef4444',
    invalid: '#f59e0b',
  }[status]

  const statusMessage = {
    idle: 'Entre entre 3 et 20 caractères (lettres, chiffres, _)',
    checking: 'Vérification...',
    available: '✓ Disponible !',
    taken: '✗ Ce pseudo est déjà pris',
    invalid: 'Uniquement lettres, chiffres et _ (3-20 caractères)',
  }[status]

  const canSubmit = status === 'available' && !saving

  return (
    <View style={[styles.container, { paddingTop: insets.top + 40 }]}>
      <Text style={styles.emoji}>✍️</Text>
      <Text style={styles.title}>Choisis ton pseudo</Text>
      <Text style={styles.subtitle}>
        C'est comme ça que tes amis te retrouveront sur Watchy. Il est unique et définit ton identité.
      </Text>

      <Animated.View style={[styles.inputWrap, { transform: [{ translateX: shakeAnim }] }]}>
        <Text style={styles.at}>@</Text>
        <TextInput
          style={styles.input}
          value={username}
          onChangeText={checkUsername}
          placeholder="ton_pseudo"
          placeholderTextColor="#334155"
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus
          maxLength={20}
          returnKeyType="done"
          onSubmitEditing={handleSubmit}
        />
        {status === 'checking' && <ActivityIndicator color="#6366f1" style={styles.inputIcon} />}
        {status === 'available' && <Text style={[styles.inputIcon, { color: '#22c55e' }]}>✓</Text>}
        {status === 'taken' && <Text style={[styles.inputIcon, { color: '#ef4444' }]}>✗</Text>}
      </Animated.View>

      <Text style={[styles.hint, { color: statusColor }]}>{statusMessage}</Text>

      <View style={styles.rules}>
        {[
          { label: '3 à 20 caractères', ok: username.length >= 3 && username.length <= 20 },
          { label: 'Lettres, chiffres, _', ok: /^[a-zA-Z0-9_]+$/.test(username) && username.length > 0 },
          { label: 'Unique sur Watchy', ok: status === 'available' },
        ].map((rule) => (
          <View key={rule.label} style={styles.ruleRow}>
            <Text style={[styles.ruleDot, rule.ok && styles.ruleDotOk]}>●</Text>
            <Text style={[styles.ruleLabel, rule.ok && styles.ruleLabelOk]}>{rule.label}</Text>
          </View>
        ))}
      </View>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
        <TouchableOpacity
          style={[styles.button, !canSubmit && styles.buttonDisabled]}
          onPress={handleSubmit}
          disabled={!canSubmit}
          activeOpacity={0.85}
        >
          {saving
            ? <ActivityIndicator color="#fff" />
            : <Text style={styles.buttonText}>Choisir ce pseudo →</Text>
          }
        </TouchableOpacity>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a', paddingHorizontal: 24 },
  emoji: { fontSize: 48, marginBottom: 16 },
  title: { fontSize: 28, fontWeight: '800', color: '#fff', marginBottom: 10 },
  subtitle: { fontSize: 15, color: '#64748b', lineHeight: 22, marginBottom: 32 },

  inputWrap: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#1e293b', borderRadius: 16,
    paddingHorizontal: 16, borderWidth: 2, borderColor: '#334155',
    marginBottom: 10,
  },
  at: { color: '#6366f1', fontSize: 22, fontWeight: '800', marginRight: 4 },
  input: { flex: 1, color: '#fff', fontSize: 22, fontWeight: '700', paddingVertical: 16 },
  inputIcon: { fontSize: 18, fontWeight: '800', marginLeft: 8 },

  hint: { fontSize: 13, marginBottom: 24 },

  rules: { gap: 10 },
  ruleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  ruleDot: { color: '#334155', fontSize: 10 },
  ruleDotOk: { color: '#22c55e' },
  ruleLabel: { color: '#475569', fontSize: 14 },
  ruleLabelOk: { color: '#22c55e' },

  footer: { position: 'absolute', bottom: 0, left: 24, right: 24 },
  button: { backgroundColor: '#6366f1', borderRadius: 16, paddingVertical: 16, alignItems: 'center' },
  buttonDisabled: { opacity: 0.35 },
  buttonText: { color: '#fff', fontSize: 17, fontWeight: '700' },
})

import { useEffect, useRef } from 'react'
import { View, Text, TouchableOpacity, StyleSheet, Animated, Dimensions } from 'react-native'
import { router } from 'expo-router'
import { LinearGradient } from 'expo-linear-gradient'
import { useAuthStore } from '../../store/authStore'
import { supabase } from '../../lib/supabase'
import { useState } from 'react'

const { width } = Dimensions.get('window')

export default function WelcomeScreen() {
  const { session } = useAuthStore()
  const [username, setUsername] = useState('')

  const fadeAnim = useRef(new Animated.Value(0)).current
  const slideAnim = useRef(new Animated.Value(40)).current
  const scaleAnim = useRef(new Animated.Value(0.8)).current
  const buttonAnim = useRef(new Animated.Value(0)).current

  useEffect(() => {
    if (session?.user) {
      supabase
        .from('profiles')
        .select('username')
        .eq('id', session.user.id)
        .single()
        .then(({ data }) => {
          if (data?.username) setUsername(data.username)
        })
    }

    Animated.sequence([
      Animated.parallel([
        Animated.timing(fadeAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
        Animated.spring(slideAnim, { toValue: 0, tension: 60, friction: 8, useNativeDriver: true }),
        Animated.spring(scaleAnim, { toValue: 1, tension: 60, friction: 8, useNativeDriver: true }),
      ]),
      Animated.delay(400),
      Animated.timing(buttonAnim, { toValue: 1, duration: 600, useNativeDriver: true }),
    ]).start()
  }, [])

  return (
    <LinearGradient colors={['#0f172a', '#1e1b4b', '#312e81']} style={styles.container}>
      <View style={styles.content}>
        <Animated.View style={[styles.emojiWrap, { opacity: fadeAnim, transform: [{ scale: scaleAnim }] }]}>
          <Text style={styles.emoji}>🎬</Text>
        </Animated.View>

        <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
          <Text style={styles.greeting}>Bienvenue,</Text>
          <Text style={styles.username}>{username || 'cinéphile'} !</Text>
          <Text style={styles.subtitle}>
            Avant de plonger dans le grand bain,{'\n'}
            dis-nous ce qui te fait vibrer.{'\n'}
            On s'occupe du reste. 🍿
          </Text>
        </Animated.View>

        <Animated.View style={[styles.features, { opacity: fadeAnim }]}>
          {[
            { emoji: '🎯', text: 'Recommandations ultra-personnalisées' },
            { emoji: '👥', text: 'Découvertes avec tes amis' },
            { emoji: '🌍', text: 'Tendances de la communauté' },
          ].map((item) => (
            <View key={item.text} style={styles.featureRow}>
              <Text style={styles.featureEmoji}>{item.emoji}</Text>
              <Text style={styles.featureText}>{item.text}</Text>
            </View>
          ))}
        </Animated.View>
      </View>

      <Animated.View style={[styles.buttonWrap, { opacity: buttonAnim }]}>
        <TouchableOpacity style={styles.button} onPress={() => router.push('/onboarding/genres')} activeOpacity={0.85}>
          <Text style={styles.buttonText}>C'est parti ! 🚀</Text>
        </TouchableOpacity>
        <Text style={styles.steps}>Étape 1 sur 3</Text>
      </Animated.View>
    </LinearGradient>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 32 },
  emojiWrap: { marginBottom: 24 },
  emoji: { fontSize: 72 },
  greeting: { fontSize: 32, color: '#c7d2fe', fontWeight: '300', textAlign: 'center' },
  username: { fontSize: 36, color: '#fff', fontWeight: '800', textAlign: 'center', marginBottom: 20 },
  subtitle: { fontSize: 16, color: '#a5b4fc', textAlign: 'center', lineHeight: 26 },
  features: { marginTop: 40, gap: 16, width: '100%' },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: 'rgba(255,255,255,0.07)', borderRadius: 12, padding: 14 },
  featureEmoji: { fontSize: 24 },
  featureText: { color: '#e0e7ff', fontSize: 15, flex: 1 },
  buttonWrap: { padding: 32, paddingTop: 0, alignItems: 'center' },
  button: { backgroundColor: '#6366f1', borderRadius: 16, paddingVertical: 16, paddingHorizontal: 48, width: '100%', alignItems: 'center' },
  buttonText: { color: '#fff', fontSize: 18, fontWeight: '700' },
  steps: { color: '#6366f1', marginTop: 12, fontSize: 13 },
})

import { useState } from 'react'
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert } from 'react-native'
import { router } from 'expo-router'
import * as AppleAuthentication from 'expo-apple-authentication'
import { useAuth } from '../../hooks/useAuth'

export default function RegisterScreen() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [username, setUsername] = useState('')
  const [loading, setLoading] = useState(false)
  const { signUpWithEmail, signInWithApple, signInWithGoogle } = useAuth()

  const handleRegister = async () => {
    if (!username.trim()) { Alert.alert('Erreur', 'Choisis un pseudo'); return }
    setLoading(true)
    try {
      await signUpWithEmail(email, password, username)
      Alert.alert('Compte créé', 'Vérifie ton email pour confirmer ton compte.')
      router.back()
    } catch (e: any) {
      Alert.alert('Erreur', e.message)
    } finally {
      setLoading(false)
    }
  }

  const handleApple = async () => {
    try {
      await signInWithApple()
      router.replace('/(tabs)')
    } catch (e: any) {
      if (e.code !== 'ERR_REQUEST_CANCELED') Alert.alert('Erreur', e.message)
    }
  }

  const handleGoogle = async () => {
    try {
      await signInWithGoogle()
      router.replace('/(tabs)')
    } catch (e: any) {
      Alert.alert('Erreur', e.message)
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Créer un compte</Text>

      {/* Social auth */}
      <AppleAuthentication.AppleAuthenticationButton
        buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_UP}
        buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
        cornerRadius={8}
        style={styles.appleButton}
        onPress={handleApple}
      />
      <TouchableOpacity style={[styles.button, styles.googleButton]} onPress={handleGoogle}>
        <Text style={[styles.buttonText, { color: '#1e293b' }]}>Continuer avec Google</Text>
      </TouchableOpacity>

      <View style={styles.divider}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>ou</Text>
        <View style={styles.dividerLine} />
      </View>

      {/* Email auth */}
      <TextInput style={styles.input} placeholder="Pseudo" placeholderTextColor="#475569" value={username} onChangeText={setUsername} autoCapitalize="none" />
      <TextInput style={styles.input} placeholder="Email" placeholderTextColor="#475569" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
      <TextInput style={styles.input} placeholder="Mot de passe (8 caractères min.)" placeholderTextColor="#475569" value={password} onChangeText={setPassword} secureTextEntry />

      <TouchableOpacity style={styles.button} onPress={handleRegister} disabled={loading}>
        <Text style={styles.buttonText}>{loading ? 'Création...' : "S'inscrire par email"}</Text>
      </TouchableOpacity>

      <TouchableOpacity onPress={() => router.back()}>
        <Text style={styles.link}>Déjà un compte ? Se connecter</Text>
      </TouchableOpacity>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#0f172a' },
  title: { fontSize: 28, fontWeight: 'bold', color: '#fff', textAlign: 'center', marginBottom: 32 },
  appleButton: { width: '100%', height: 50, marginBottom: 12 },
  googleButton: { backgroundColor: '#fff' },
  divider: { flexDirection: 'row', alignItems: 'center', marginVertical: 20, gap: 12 },
  dividerLine: { flex: 1, height: 1, backgroundColor: '#1e293b' },
  dividerText: { color: '#475569', fontSize: 13 },
  input: { backgroundColor: '#1e293b', color: '#fff', borderRadius: 8, padding: 14, marginBottom: 12, fontSize: 16 },
  button: { backgroundColor: '#3b82f6', borderRadius: 8, padding: 14, alignItems: 'center', marginBottom: 12 },
  buttonText: { color: '#fff', fontWeight: '600', fontSize: 16 },
  link: { color: '#94a3b8', textAlign: 'center', marginTop: 16 },
})

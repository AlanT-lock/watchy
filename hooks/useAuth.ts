import { useEffect } from 'react'
import * as AppleAuthentication from 'expo-apple-authentication'
import * as WebBrowser from 'expo-web-browser'
import { makeRedirectUri } from 'expo-auth-session'
import { supabase } from '../lib/supabase'
import { useAuthStore } from '../store/authStore'

WebBrowser.maybeCompleteAuthSession()

export function useAuth() {
  const { setSession, setInitialized } = useAuthStore()

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setInitialized(true)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
    })

    return () => subscription.unsubscribe()
  }, [])

  const signInWithEmail = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
  }

  const signUpWithEmail = async (email: string, password: string, username: string) => {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { username } },
    })
    if (error) throw error
  }

  const signInWithApple = async () => {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
    })
    const { error } = await supabase.auth.signInWithIdToken({
      provider: 'apple',
      token: credential.identityToken!,
    })
    if (error) throw error
  }

  const signInWithGoogle = async () => {
    const redirectUrl = makeRedirectUri({ scheme: 'movietracker' })
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: redirectUrl, skipBrowserRedirect: true },
    })
    if (error) throw error
    const result = await WebBrowser.openAuthSessionAsync(data.url!, redirectUrl)
    if (result.type === 'success') {
      // Avec PKCE, Supabase renvoie un code à échanger — pas un token direct
      await supabase.auth.exchangeCodeForSession(result.url)
    }
  }

  const signOut = async () => {
    await supabase.auth.signOut()
  }

  return { signInWithEmail, signUpWithEmail, signInWithApple, signInWithGoogle, signOut }
}

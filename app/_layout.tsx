import { useEffect, useState, useRef } from 'react'
import { Stack, router } from 'expo-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useAuth } from '../hooks/useAuth'
import { useAuthStore } from '../store/authStore'
import { registerPushToken } from '../lib/notifications'
import { supabase } from '../lib/supabase'
import SplashAnimation from '../components/SplashAnimation'

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 5 * 60 * 1000 } },
})

const darkHeader = {
  headerStyle: { backgroundColor: '#0f172a' },
  headerTintColor: '#fff',
  headerBackTitle: '',
}

function RootLayoutNav() {
  useAuth()
  const { initialized, session } = useAuthStore()
  const [showSplash, setShowSplash] = useState(true)
  // Track which user ID we've already checked — évite les re-checks pendant l'onboarding
  const checkedUserId = useRef<string | null>(null)

  useEffect(() => {
    if (!initialized) return

    if (!session) {
      checkedUserId.current = null
      router.replace('/(auth)/login')
      return
    }

    // Ne vérifier qu'une seule fois par session user (pas à chaque refresh de token)
    if (checkedUserId.current === session.user.id) return
    checkedUserId.current = session.user.id

    supabase
      .from('profiles')
      .select('username, onboarded')
      .eq('id', session.user.id)
      .single()
      .then(({ data }) => {
        if (!data) return
        const hasRealUsername = data.username && !data.username.startsWith('user_')
        if (!hasRealUsername) {
          router.replace('/onboarding/username')
        } else if (!data.onboarded) {
          router.replace('/onboarding/welcome')
        }
      })
  }, [initialized, session?.user.id])

  useEffect(() => {
    if (session?.user) {
      registerPushToken(session.user.id)
    }
  }, [session?.user?.id])

  return (
    <>
      {showSplash && <SplashAnimation onFinish={() => setShowSplash(false)} />}
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="media/[id]" options={{ presentation: 'fullScreenModal', headerShown: false }} />
        <Stack.Screen name="series/[id]/progress" options={{ ...darkHeader, headerShown: true, title: 'Épisodes' }} />
        <Stack.Screen name="review/[id]" options={{ ...darkHeader, headerShown: true, title: 'Ma critique' }} />
        <Stack.Screen name="profile/[userId]" options={{ ...darkHeader, headerShown: true, title: '' }} />
        <Stack.Screen name="groups/[id]" options={{ ...darkHeader, headerShown: true, title: '' }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false }} />
      </Stack>
    </>
  )
}

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <RootLayoutNav />
    </QueryClientProvider>
  )
}

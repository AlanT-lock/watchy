import { useEffect } from 'react'
import { Stack, router } from 'expo-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useAuth } from '../hooks/useAuth'
import { useAuthStore } from '../store/authStore'
import { registerPushToken } from '../lib/notifications'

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

  useEffect(() => {
    if (!initialized) return
    if (!session) {
      router.replace('/(auth)/login')
    }
  }, [initialized, session])

  useEffect(() => {
    if (session?.user) {
      registerPushToken(session.user.id)
    }
  }, [session?.user?.id])

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      <Stack.Screen name="media/[id]" options={{ presentation: 'fullScreenModal', headerShown: false }} />
      <Stack.Screen name="series/[id]/progress" options={{ ...darkHeader, headerShown: true, title: 'Épisodes' }} />
      <Stack.Screen name="review/[id]" options={{ ...darkHeader, headerShown: true, title: 'Ma critique' }} />
      <Stack.Screen name="profile/[userId]" options={{ ...darkHeader, headerShown: true, title: '' }} />
      <Stack.Screen name="groups/[id]" options={{ ...darkHeader, headerShown: true, title: '' }} />
    </Stack>
  )
}

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <RootLayoutNav />
    </QueryClientProvider>
  )
}

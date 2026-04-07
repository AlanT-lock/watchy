import { useEffect } from 'react'
import { Slot, router } from 'expo-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useAuth } from '../hooks/useAuth'
import { useAuthStore } from '../store/authStore'

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 5 * 60 * 1000 } },
})

function RootLayoutNav() {
  useAuth()
  const { initialized, session } = useAuthStore()

  useEffect(() => {
    if (!initialized) return
    if (!session) {
      router.replace('/(auth)/login')
    }
  }, [initialized, session])

  return <Slot />
}

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <RootLayoutNav />
    </QueryClientProvider>
  )
}

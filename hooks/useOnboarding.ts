import { supabase } from '../lib/supabase'
import { useAuthStore } from '../store/authStore'
import { useOnboardingStore } from '../store/onboardingStore'

export function useOnboarding() {
  const { session } = useAuthStore()
  const { selectedGenres, mediaPreference, selectedPlatforms } = useOnboardingStore()

  const saveOnboarding = async () => {
    if (!session?.user) throw new Error('Non connecté')
    const { error } = await supabase
      .from('profiles')
      .update({
        onboarded: true,
        favorite_genres: selectedGenres,
        media_preference: mediaPreference,
        streaming_platforms: selectedPlatforms,
      })
      .eq('id', session.user.id)
    if (error) throw error
  }

  const addFirstPick = async (tmdbId: number, mediaType: 'movie' | 'tv', title: string, posterPath: string | null) => {
    if (!session?.user) return
    await supabase.from('user_media').upsert({
      user_id: session.user.id,
      tmdb_id: tmdbId,
      media_type: mediaType,
      status: 'done',
      title,
      poster_path: posterPath,
    }, { onConflict: 'user_id,tmdb_id' })
  }

  return { saveOnboarding, addFirstPick }
}

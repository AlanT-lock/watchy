import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

const TMDB_KEY = Deno.env.get('TMDB_API_KEY')!
const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send'
const BATCH_SIZE = 50

async function getTmdbLastEpisode(tmdbId: number) {
  const res = await fetch(
    `https://api.themoviedb.org/3/tv/${tmdbId}?api_key=${TMDB_KEY}&language=fr-FR`
  )
  if (!res.ok) return null
  const data = await res.json()
  return data.last_episode_to_air as { season_number: number; episode_number: number; air_date: string } | null
}

async function sendPushNotifications(tokens: string[], body: string) {
  const messages = tokens.map((token) => ({
    to: token,
    sound: 'default',
    body,
    data: {},
  }))

  // Expo batch: max 100 per request
  for (let i = 0; i < messages.length; i += 100) {
    await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(messages.slice(i, i + 100)),
    })
  }
}

Deno.serve(async () => {
  try {
    // 1. Get all tracked TV series with users and their push tokens
    const { data: tracked, error } = await supabase
      .from('user_media')
      .select('tmdb_id, profiles!user_media_user_id_fkey(push_token)')
      .eq('media_type', 'tv')
      .in('status', ['watching', 'to_watch'])
      .not('profiles.push_token', 'is', null)

    if (error) throw error

    // 2. Group tokens by tmdb_id
    const seriesMap = new Map<number, string[]>()
    for (const row of tracked ?? []) {
      const token = (row.profiles as any)?.push_token
      if (!token) continue
      if (!seriesMap.has(row.tmdb_id)) seriesMap.set(row.tmdb_id, [])
      seriesMap.get(row.tmdb_id)!.push(token)
    }

    const tmdbIds = Array.from(seriesMap.keys())
    let notified = 0

    // 3. Process in batches of BATCH_SIZE
    for (let i = 0; i < tmdbIds.length; i += BATCH_SIZE) {
      const batch = tmdbIds.slice(i, i + BATCH_SIZE)

      await Promise.all(batch.map(async (tmdbId) => {
        const lastEpisode = await getTmdbLastEpisode(tmdbId)
        if (!lastEpisode) return

        // 4. Check against cache
        const { data: cached } = await supabase
          .from('tv_episodes_cache')
          .select('last_episode_season, last_episode_number')
          .eq('tmdb_id', tmdbId)
          .single()

        const isNew = !cached ||
          lastEpisode.season_number > cached.last_episode_season ||
          (lastEpisode.season_number === cached.last_episode_season &&
           lastEpisode.episode_number > cached.last_episode_number)

        if (isNew) {
          const tokens = seriesMap.get(tmdbId)!
          const isNewSeason = cached && lastEpisode.season_number > cached.last_episode_season
          const body = isNewSeason
            ? `Nouvelle saison disponible ! Saison ${lastEpisode.season_number}`
            : `Nouvel épisode : S${lastEpisode.season_number}E${lastEpisode.episode_number}`

          await sendPushNotifications(tokens, body)
          notified++
        }

        // 5. Update cache
        await supabase.from('tv_episodes_cache').upsert({
          tmdb_id: tmdbId,
          last_episode_season: lastEpisode.season_number,
          last_episode_number: lastEpisode.episode_number,
          last_air_date: lastEpisode.air_date,
          checked_at: new Date().toISOString(),
        })
      }))
    }

    return new Response(JSON.stringify({ ok: true, checked: tmdbIds.length, notified }), {
      headers: { 'Content-Type': 'application/json' },
    })
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), { status: 500 })
  }
})

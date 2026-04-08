export type MediaType = 'movie' | 'tv'
export type MediaStatus = 'to_watch' | 'watching' | 'done'
export type GroupRole = 'admin' | 'member'
export type NotificationType = 'new_episode' | 'new_season'

export interface Profile {
  id: string
  username: string
  avatar_url: string | null
  bio: string | null
  push_token: string | null
  created_at: string
}

export interface UserMedia {
  id: string
  user_id: string
  tmdb_id: number
  media_type: MediaType
  status: MediaStatus
  rating: number | null
  review: string | null
  is_public: boolean
  updated_at: string
  title: string | null
  poster_path: string | null
  genres: { id: number; name: string }[] | null
}

export interface TvProgress {
  id: string
  user_media_id: string
  season_number: number
  episode_number: number
  watched_at: string
}

export interface Group {
  id: string
  name: string
  owner_id: string
  invite_code: string
  invite_link: string
  avatar_url: string | null
  created_at: string
}

export interface GroupMember {
  group_id: string
  user_id: string
  role: GroupRole
  joined_at: string
}

export interface Recommendation {
  id: string
  group_id: string
  user_id: string
  tmdb_id: number
  media_type: MediaType
  message: string | null
  created_at: string
}

// TMDB types (from API, never stored in DB)
export interface TmdbMovie {
  id: number
  title: string
  overview: string
  poster_path: string | null
  backdrop_path: string | null
  release_date: string
  vote_average: number
  genre_ids?: number[]
  genres?: { id: number; name: string }[]
}

export interface TmdbTvShow {
  id: number
  name: string
  overview: string
  poster_path: string | null
  backdrop_path: string | null
  first_air_date: string
  vote_average: number
  number_of_seasons: number
  number_of_episodes: number
  status: string
  genres?: { id: number; name: string }[]
  last_episode_to_air: {
    season_number: number
    episode_number: number
    air_date: string
  } | null
}

export interface TmdbSeason {
  season_number: number
  episode_count: number
  name: string
  poster_path: string | null
  episodes: TmdbEpisode[]
}

export interface TmdbEpisode {
  episode_number: number
  name: string
  overview: string
  air_date: string
  still_path: string | null
}

export interface TmdbSearchResult {
  id: number
  media_type: MediaType
  title?: string   // movies
  name?: string    // tv
  poster_path: string | null
  release_date?: string
  first_air_date?: string
  vote_average: number
}

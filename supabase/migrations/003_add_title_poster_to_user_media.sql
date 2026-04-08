-- Add title, poster_path and genres to user_media
-- title/poster_path: display without extra TMDB API calls
-- genres: stored as [{id, name}] for future preference analysis and recommendations
ALTER TABLE user_media ADD COLUMN IF NOT EXISTS title text;
ALTER TABLE user_media ADD COLUMN IF NOT EXISTS poster_path text;
ALTER TABLE user_media ADD COLUMN IF NOT EXISTS genres jsonb;

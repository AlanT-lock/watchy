-- Add title and poster_path to user_media so they can be displayed without TMDB API calls
ALTER TABLE user_media ADD COLUMN IF NOT EXISTS title text;
ALTER TABLE user_media ADD COLUMN IF NOT EXISTS poster_path text;

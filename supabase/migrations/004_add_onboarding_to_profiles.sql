-- Onboarding preferences stored on the profile
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS onboarded boolean DEFAULT false;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS favorite_genres jsonb;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS media_preference text CHECK (media_preference IN ('movie', 'tv', 'both'));

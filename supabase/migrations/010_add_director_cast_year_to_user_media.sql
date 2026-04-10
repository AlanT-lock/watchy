-- Stocke réalisateur, casting (top 3) et année de sortie sur chaque entrée de bibliothèque
ALTER TABLE public.user_media
  ADD COLUMN IF NOT EXISTS director text,
  ADD COLUMN IF NOT EXISTS "cast"   jsonb,
  ADD COLUMN IF NOT EXISTS year     text;

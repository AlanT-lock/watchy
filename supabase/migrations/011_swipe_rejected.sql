-- 1. Supprimer l'ancienne contrainte de statut
ALTER TABLE public.user_media DROP CONSTRAINT IF EXISTS user_media_status_check;

-- 2. Ajouter 'rejected' aux statuts valides
ALTER TABLE public.user_media
  ADD CONSTRAINT user_media_status_check
  CHECK (status IN ('to_watch', 'watching', 'done', 'rejected'));

-- 3. Ajouter la colonne rejected_until (nullable)
ALTER TABLE public.user_media
  ADD COLUMN IF NOT EXISTS rejected_until timestamptz;

-- 4. Index pour filtrer rapidement les rejets actifs
CREATE INDEX IF NOT EXISTS idx_user_media_rejected
  ON public.user_media (user_id, rejected_until)
  WHERE status = 'rejected';

-- Table pour tracker les films déjà proposés à chaque utilisateur (anti-répétition 90 jours)
CREATE TABLE IF NOT EXISTS public.ai_recommendations_shown (
  user_id    uuid    NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  tmdb_id    integer NOT NULL,
  media_type text    NOT NULL CHECK (media_type IN ('movie', 'tv')),
  shown_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, tmdb_id, media_type)
);

ALTER TABLE public.ai_recommendations_shown ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'ai_recommendations_shown'
      AND policyname = 'Users see own shown films'
  ) THEN
    CREATE POLICY "Users see own shown films"
      ON public.ai_recommendations_shown
      FOR ALL
      USING (auth.uid() = user_id)
      WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_ai_shown_user_date
  ON public.ai_recommendations_shown (user_id, shown_at DESC);

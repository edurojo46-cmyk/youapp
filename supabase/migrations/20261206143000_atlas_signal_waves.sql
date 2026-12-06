-- YOUAPP TV — «Lanzar tu Onda» + «Mi Onda» (Visitas, Compartidos y Seguidores reales · US$ 0)
-- Additive migration: tabla liviana de ondas identificables + función atómica de conteo.

CREATE TABLE IF NOT EXISTS public.atlas_signal_waves (
  wave_id TEXT PRIMARY KEY,
  signal_id TEXT NOT NULL,
  signal_name TEXT NOT NULL,
  creator_name TEXT NOT NULL DEFAULT 'Creador YOUAPP',
  owner_key TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL DEFAULT 'share',
  visits_count INTEGER NOT NULL DEFAULT 0,
  shares_count INTEGER NOT NULL DEFAULT 0,
  followers_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_activity_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS atlas_signal_waves_owner_idx
  ON public.atlas_signal_waves (owner_key, last_activity_at DESC);

CREATE INDEX IF NOT EXISTS atlas_signal_waves_signal_idx
  ON public.atlas_signal_waves (signal_id, last_activity_at DESC);

ALTER TABLE public.atlas_signal_waves ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'atlas_signal_waves' AND policyname = 'atlas_signal_waves_select_all'
  ) THEN
    CREATE POLICY atlas_signal_waves_select_all
      ON public.atlas_signal_waves
      FOR SELECT
      TO anon, authenticated
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'atlas_signal_waves' AND policyname = 'atlas_signal_waves_insert_all'
  ) THEN
    CREATE POLICY atlas_signal_waves_insert_all
      ON public.atlas_signal_waves
      FOR INSERT
      TO anon, authenticated
      WITH CHECK (char_length(wave_id) >= 5 AND char_length(wave_id) <= 32);
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.increment_atlas_signal_wave(
  p_wave_id TEXT,
  p_metric TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_metric = 'visit' THEN
    UPDATE public.atlas_signal_waves
      SET visits_count = visits_count + 1,
          last_activity_at = now()
      WHERE wave_id = p_wave_id;
  ELSIF p_metric = 'share' THEN
    UPDATE public.atlas_signal_waves
      SET shares_count = shares_count + 1,
          last_activity_at = now()
      WHERE wave_id = p_wave_id;
  ELSIF p_metric = 'follow' THEN
    UPDATE public.atlas_signal_waves
      SET followers_count = followers_count + 1,
          last_activity_at = now()
      WHERE wave_id = p_wave_id;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.increment_atlas_signal_wave(TEXT, TEXT) TO anon, authenticated;

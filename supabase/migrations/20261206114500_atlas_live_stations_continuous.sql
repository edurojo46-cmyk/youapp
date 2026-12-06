-- YOUAPP TV — Emisora Continua 24/7 (Reloj de Emisión Virtual, US$ 0)
-- Additive migration: permite que la emisora siga sincronizada aunque el Director cierre o bloquee el celular.

ALTER TABLE public.atlas_live_stations
  ADD COLUMN IF NOT EXISTS is_continuous BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS schedule_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '24 hours');

CREATE INDEX IF NOT EXISTS atlas_live_stations_continuous_idx
  ON public.atlas_live_stations (is_public, is_continuous, expires_at DESC);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'atlas_live_stations' AND policyname = 'atlas_live_stations_select_by_room_continuous'
  ) THEN
    CREATE POLICY atlas_live_stations_select_by_room_continuous
      ON public.atlas_live_stations
      FOR SELECT
      TO anon, authenticated
      USING (is_continuous = true);
  END IF;
END
$$;

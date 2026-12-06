-- YOUAPP TV — Emisoras en Sincronía Real + Mapa GEO (US$ 0 con Supabase Realtime)
-- Additive migration: registro efímero de emisoras públicas activas en vivo (ubicadas por barrio/ciudad).

CREATE TABLE IF NOT EXISTS public.atlas_live_stations (
  room_id TEXT PRIMARY KEY,
  station_name TEXT NOT NULL,
  host_name TEXT NOT NULL DEFAULT 'Director YOUAPP',
  city_label TEXT NOT NULL DEFAULT 'Buenos Aires',
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  current_video_id TEXT NOT NULL DEFAULT '',
  current_title TEXT NOT NULL DEFAULT '',
  thumbnail_url TEXT NOT NULL DEFAULT '',
  share_url TEXT NOT NULL DEFAULT '',
  listeners_count INTEGER NOT NULL DEFAULT 1,
  is_public BOOLEAN NOT NULL DEFAULT true,
  last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS atlas_live_stations_heartbeat_idx
  ON public.atlas_live_stations (is_public, last_heartbeat_at DESC);

ALTER TABLE public.atlas_live_stations ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'atlas_live_stations' AND policyname = 'atlas_live_stations_select_public'
  ) THEN
    CREATE POLICY atlas_live_stations_select_public
      ON public.atlas_live_stations
      FOR SELECT
      TO anon, authenticated
      USING (is_public = true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'atlas_live_stations' AND policyname = 'atlas_live_stations_upsert_live'
  ) THEN
    CREATE POLICY atlas_live_stations_upsert_live
      ON public.atlas_live_stations
      FOR INSERT
      TO anon, authenticated
      WITH CHECK (char_length(room_id) >= 6 AND char_length(room_id) <= 40);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'atlas_live_stations' AND policyname = 'atlas_live_stations_update_live'
  ) THEN
    CREATE POLICY atlas_live_stations_update_live
      ON public.atlas_live_stations
      FOR UPDATE
      TO anon, authenticated
      USING (char_length(room_id) >= 6)
      WITH CHECK (char_length(room_id) >= 6);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'atlas_live_stations' AND policyname = 'atlas_live_stations_delete_live'
  ) THEN
    CREATE POLICY atlas_live_stations_delete_live
      ON public.atlas_live_stations
      FOR DELETE
      TO anon, authenticated
      USING (char_length(room_id) >= 6);
  END IF;
END
$$;

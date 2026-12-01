-- YOUAPP Administrador 1 — Registro liviano y anónimo de aperturas (US$ 0 · sin IP ni PII)

CREATE TABLE IF NOT EXISTS public.page_visits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  path text NOT NULL,
  signal_id text,
  country_code text NOT NULL DEFAULT 'AR',
  country_name text NOT NULL DEFAULT '',
  city_zone text NOT NULL DEFAULT '',
  device_type text NOT NULL DEFAULT 'PC',
  referrer_source text NOT NULL DEFAULT 'Directo',
  visitor_hash text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_page_visits_created_at
  ON public.page_visits (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_page_visits_country_created
  ON public.page_visits (country_code, created_at DESC);

ALTER TABLE public.page_visits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "page_visits_public_insert" ON public.page_visits;
CREATE POLICY "page_visits_public_insert"
  ON public.page_visits
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (length(path) <= 200);

DROP POLICY IF EXISTS "page_visits_auth_read" ON public.page_visits;
CREATE POLICY "page_visits_auth_read"
  ON public.page_visits
  FOR SELECT
  TO authenticated
  USING (true);

-- YOUAPP Promociones V1 (Eventos Culturales y Solidarios · US$ 0)
-- Tarjeta independiente fuera del reproductor, con vencimiento a 7 días y conteo real.

CREATE TABLE IF NOT EXISTS public.signal_promos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  signal_id text NOT NULL,
  owner_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  organizer_name text NOT NULL DEFAULT '',
  category_tag text NOT NULL DEFAULT 'Evento cultural',
  title text NOT NULL,
  message text NOT NULL DEFAULT '',
  url text NOT NULL,
  cta_label text NOT NULL DEFAULT 'Conocer más',
  image_url text,
  event_date text,
  location_text text,
  share_with_repeaters boolean NOT NULL DEFAULT true,
  views integer NOT NULL DEFAULT 0,
  clicks integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days')
);

CREATE INDEX IF NOT EXISTS idx_signal_promos_signal_exp
  ON public.signal_promos (signal_id, expires_at DESC);

CREATE INDEX IF NOT EXISTS idx_signal_promos_repeaters_exp
  ON public.signal_promos (share_with_repeaters, expires_at DESC);

ALTER TABLE public.signal_promos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "signal_promos_public_read_active" ON public.signal_promos;
CREATE POLICY "signal_promos_public_read_active"
  ON public.signal_promos
  FOR SELECT
  TO anon, authenticated
  USING (expires_at > now());

DROP POLICY IF EXISTS "signal_promos_owner_insert" ON public.signal_promos;
CREATE POLICY "signal_promos_owner_insert"
  ON public.signal_promos
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = owner_user_id);

DROP POLICY IF EXISTS "signal_promos_owner_update" ON public.signal_promos;
CREATE POLICY "signal_promos_owner_update"
  ON public.signal_promos
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = owner_user_id)
  WITH CHECK (auth.uid() = owner_user_id);

DROP POLICY IF EXISTS "signal_promos_owner_delete" ON public.signal_promos;
CREATE POLICY "signal_promos_owner_delete"
  ON public.signal_promos
  FOR DELETE
  TO authenticated
  USING (auth.uid() = owner_user_id);

CREATE OR REPLACE FUNCTION public.increment_signal_promo_counter(
  p_promo_id uuid,
  p_field text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_field = 'views' THEN
    UPDATE public.signal_promos
    SET views = views + 1
    WHERE id = p_promo_id AND expires_at > now();
  ELSIF p_field = 'clicks' THEN
    UPDATE public.signal_promos
    SET clicks = clicks + 1
    WHERE id = p_promo_id AND expires_at > now();
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.increment_signal_promo_counter(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.increment_signal_promo_counter(uuid, text) TO anon, authenticated;

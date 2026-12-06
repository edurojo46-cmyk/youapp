-- YOUAPP TV — Autocuración pasiva de videos con Error 100/101/150 en youapp_index (US$ 0)
-- Additive migration: RPC estrecho que solo permite marcar embeddable=false para un video_id YouTube válido.

CREATE OR REPLACE FUNCTION public.flag_youapp_video_unplayable(p_video_id TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_video_id ~ '^[A-Za-z0-9_-]{11}$' THEN
    UPDATE public.youapp_index
      SET embeddable = false
      WHERE provider = 'youtube'
        AND video_id = p_video_id
        AND embeddable IS DISTINCT FROM false;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.flag_youapp_video_unplayable(TEXT) TO anon, authenticated;

-- ============================================================================
-- ATLAS Semantic Search V1 (US$ 0 — reutiliza índices pg_trgm + GIN existentes)
-- Combina tolerancia a errores de tipeo (pg_trgm) + raíces lingüísticas en
-- español (tsvector 'spanish') + filtro editorial de duración sobre youapp_index.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.atlas_semantic_search_v1(
  p_query text,
  p_limit int DEFAULT 36,
  p_min_sec int DEFAULT NULL,
  p_max_sec int DEFAULT NULL,
  p_require_spanish boolean DEFAULT false
)
RETURNS TABLE (
  video_id text,
  title text,
  creator_name text,
  thumbnail_url text,
  duration_text text,
  duration_seconds int,
  views bigint,
  published_at timestamptz,
  created_at timestamptz,
  language text,
  tags text[],
  semantic_score real
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_clean text := trim(regexp_replace(coalesce(p_query, ''), '\s+', ' ', 'g'));
  v_anchor text;
  v_tsq tsquery;
BEGIN
  IF length(v_clean) < 2 THEN
    RETURN;
  END IF;

  -- Palabra ancla (>= 4 letras) para activar el índice GIN pg_trgm existente en milisegundos
  SELECT w INTO v_anchor
  FROM regexp_split_to_table(v_clean, '\s+') AS w
  WHERE length(w) >= 4
    AND lower(w) NOT IN ('para', 'como', 'sobre', 'entre', 'desde', 'hasta', 'todo', 'todos', 'esta', 'este', 'unos', 'unas', 'videos', 'video')
  ORDER BY length(w) DESC
  LIMIT 1;

  IF v_anchor IS NULL THEN
    v_anchor := split_part(v_clean, ' ', 1);
  END IF;

  BEGIN
    v_tsq := websearch_to_tsquery('spanish', v_clean);
  EXCEPTION WHEN OTHERS THEN
    v_tsq := plainto_tsquery('spanish', v_clean);
  END;

  RETURN QUERY
  WITH prefiltered AS (
    SELECT
      yi.video_id,
      yi.title,
      yi.creator_name,
      COALESCE(yi.thumbnail_url, yi.thumbnail) AS thumbnail_url,
      yi.duration_text,
      yi.duration_seconds,
      COALESCE(yi.views, 0)::bigint AS views,
      yi.published_at,
      yi.created_at,
      yi.language,
      yi.tags
    FROM public.youapp_index yi
    WHERE yi.provider = 'youtube'
      AND yi.embeddable IS NOT FALSE
      AND (
        yi.title ILIKE '%' || v_anchor || '%'
        OR yi.creator_name ILIKE '%' || v_anchor || '%'
      )
      AND (p_min_sec IS NULL OR COALESCE(yi.duration_seconds, 0) >= p_min_sec)
      AND (p_max_sec IS NULL OR yi.duration_seconds IS NULL OR yi.duration_seconds <= p_max_sec)
      AND (NOT p_require_spanish OR yi.language IS NULL OR yi.language = 'es')
    LIMIT 450
  )
  SELECT
    p.video_id,
    p.title,
    p.creator_name,
    p.thumbnail_url,
    p.duration_text,
    p.duration_seconds,
    p.views,
    p.published_at,
    p.created_at,
    p.language,
    p.tags,
    (
      COALESCE(
        ts_rank_cd(
          to_tsvector('spanish', COALESCE(p.title, '') || ' ' || COALESCE(p.creator_name, '')),
          v_tsq
        ),
        0
      ) * 100.0
      + GREATEST(
        similarity(lower(COALESCE(p.title, '')), lower(v_clean)),
        similarity(lower(COALESCE(p.creator_name, '')), lower(v_clean)) * 0.85
      ) * 60.0
      + CASE WHEN p.language = 'es' THEN 12.0 ELSE 0.0 END
    )::real AS semantic_score
  FROM prefiltered p
  WHERE
    to_tsvector('spanish', COALESCE(p.title, '') || ' ' || COALESCE(p.creator_name, '')) @@ v_tsq
    OR similarity(lower(COALESCE(p.title, '')), lower(v_clean)) >= 0.16
    OR similarity(lower(COALESCE(p.creator_name, '')), lower(v_clean)) >= 0.22
  ORDER BY semantic_score DESC, COALESCE(p.published_at, p.created_at) DESC NULLS LAST
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 36), 1), 100);
END;
$$;

GRANT EXECUTE ON FUNCTION public.atlas_semantic_search_v1(text, int, int, int, boolean) TO anon, authenticated;

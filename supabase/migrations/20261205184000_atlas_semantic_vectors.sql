-- YOUAPP TV — Motor Vectorial Semántico con Aprendizaje Automático de ATLAS (US$ 0)
-- Migración aditiva: no modifica ninguna tabla ni migración congelada.

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS public.atlas_semantic_vectors (
  video_id text PRIMARY KEY,
  title text NOT NULL,
  creator_name text NOT NULL DEFAULT 'YouTube',
  thumbnail_url text NOT NULL DEFAULT '',
  duration_seconds integer NOT NULL DEFAULT 240,
  views bigint NOT NULL DEFAULT 0,
  tags text[] NOT NULL DEFAULT ARRAY[]::text[],
  semantic_text text NOT NULL DEFAULT '',
  embedding vector(768) NOT NULL,
  atlas_score double precision NOT NULL DEFAULT 0,
  plays_completed integer NOT NULL DEFAULT 0,
  likes integer NOT NULL DEFAULT 0,
  skips integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS atlas_semantic_vectors_embedding_hnsw_idx
  ON public.atlas_semantic_vectors
  USING hnsw (embedding vector_cosine_ops);

ALTER TABLE public.atlas_semantic_vectors ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'atlas_semantic_vectors'
      AND policyname = 'atlas_semantic_vectors_public_read'
  ) THEN
    CREATE POLICY atlas_semantic_vectors_public_read
      ON public.atlas_semantic_vectors
      FOR SELECT
      USING (true);
  END IF;
END $$;

-- Búsqueda vectorial semántica que combina cercanía de significado + puntaje aprendido por ATLAS
CREATE OR REPLACE FUNCTION public.match_atlas_semantic_vectors(
  query_embedding vector(768),
  match_count integer DEFAULT 16,
  min_similarity double precision DEFAULT 0.35
)
RETURNS TABLE (
  video_id text,
  title text,
  creator_name text,
  thumbnail_url text,
  duration_seconds integer,
  views bigint,
  tags text[],
  atlas_score double precision,
  similarity double precision,
  final_rank double precision
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    v.video_id,
    v.title,
    v.creator_name,
    v.thumbnail_url,
    v.duration_seconds,
    v.views,
    v.tags,
    v.atlas_score,
    (1 - (v.embedding <=> query_embedding))::double precision AS similarity,
    ((1 - (v.embedding <=> query_embedding)) + LEAST(0.25, GREATEST(-0.25, v.atlas_score * 0.03)))::double precision AS final_rank
  FROM public.atlas_semantic_vectors v
  WHERE (1 - (v.embedding <=> query_embedding)) >= min_similarity
  ORDER BY final_rank DESC
  LIMIT LEAST(GREATEST(match_count, 1), 60);
$$;

-- Bucle de aprendizaje cerrado: ATLAS ajusta el puntaje real del video según likes, escuchas completas o skips
CREATE OR REPLACE FUNCTION public.record_atlas_vector_feedback(
  p_video_id text,
  p_event text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF p_event = 'like' THEN
    UPDATE public.atlas_semantic_vectors
    SET
      likes = likes + 1,
      atlas_score = LEAST(25, atlas_score + 1.5),
      updated_at = now()
    WHERE video_id = p_video_id;
  ELSIF p_event = 'complete' THEN
    UPDATE public.atlas_semantic_vectors
    SET
      plays_completed = plays_completed + 1,
      atlas_score = LEAST(25, atlas_score + 0.5),
      updated_at = now()
    WHERE video_id = p_video_id;
  ELSIF p_event = 'skip' THEN
    UPDATE public.atlas_semantic_vectors
    SET
      skips = skips + 1,
      atlas_score = GREATEST(-15, atlas_score - 0.8),
      updated_at = now()
    WHERE video_id = p_video_id;
  END IF;
END;
$$;

-- ATLAS Learned Knowledge (AI -> ATLAS Self-Learning Semantic Memory, US$ 0)
-- Additive migration: stores durable knowledge distilled from Gemini into pgvector
-- so ATLAS recalls answers on its own in ~150ms without calling external LLMs again.

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS public.atlas_learned_knowledge (
  id BIGSERIAL PRIMARY KEY,
  prompt_norm TEXT NOT NULL,
  prompt_sample TEXT NOT NULL,
  context TEXT NOT NULL DEFAULT 'home',
  reply TEXT NOT NULL,
  action TEXT NOT NULL DEFAULT 'chat',
  topic TEXT NOT NULL DEFAULT '',
  style TEXT NOT NULL DEFAULT 'general',
  theme TEXT NOT NULL DEFAULT '',
  minutes INTEGER NOT NULL DEFAULT 0,
  command TEXT NOT NULL DEFAULT '',
  embedding vector(768) NOT NULL,
  hit_count INTEGER NOT NULL DEFAULT 1,
  confidence_score REAL NOT NULL DEFAULT 1.0,
  source_model TEXT NOT NULL DEFAULT 'gemini-2.5-flash',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS atlas_learned_knowledge_prompt_ctx_uidx
  ON public.atlas_learned_knowledge (prompt_norm, context);

CREATE INDEX IF NOT EXISTS atlas_learned_knowledge_embedding_hnsw_idx
  ON public.atlas_learned_knowledge
  USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

ALTER TABLE public.atlas_learned_knowledge ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'atlas_learned_knowledge'
      AND policyname = 'atlas_learned_knowledge_read_public'
  ) THEN
    CREATE POLICY atlas_learned_knowledge_read_public
      ON public.atlas_learned_knowledge
      FOR SELECT
      TO anon, authenticated
      USING (true);
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.match_atlas_learned_knowledge(
  query_embedding vector(768),
  p_context TEXT DEFAULT 'home',
  min_similarity FLOAT DEFAULT 0.88,
  match_count INT DEFAULT 3
)
RETURNS TABLE (
  id BIGINT,
  prompt_sample TEXT,
  reply TEXT,
  action TEXT,
  topic TEXT,
  style TEXT,
  theme TEXT,
  minutes INTEGER,
  command TEXT,
  hit_count INTEGER,
  confidence_score REAL,
  similarity FLOAT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    k.id,
    k.prompt_sample,
    k.reply,
    k.action,
    k.topic,
    k.style,
    k.theme,
    k.minutes,
    k.command,
    k.hit_count,
    k.confidence_score,
    (1 - (k.embedding <=> query_embedding))::FLOAT AS similarity
  FROM public.atlas_learned_knowledge k
  WHERE k.context = p_context
    AND k.confidence_score >= 0.4
    AND (1 - (k.embedding <=> query_embedding)) >= min_similarity
  ORDER BY
    (1 - (k.embedding <=> query_embedding)) + LEAST(0.05, LN(GREATEST(1, k.hit_count)) * 0.015) DESC
  LIMIT GREATEST(1, LEAST(match_count, 5));
$$;

CREATE OR REPLACE FUNCTION public.touch_atlas_learned_knowledge(
  p_id BIGINT,
  p_delta REAL DEFAULT 0.1
)
RETURNS VOID
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.atlas_learned_knowledge
  SET
    hit_count = hit_count + 1,
    confidence_score = GREATEST(0.0, LEAST(5.0, confidence_score + p_delta)),
    last_used_at = now()
  WHERE id = p_id;
$$;

GRANT EXECUTE ON FUNCTION public.match_atlas_learned_knowledge(vector(768), TEXT, FLOAT, INT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.touch_atlas_learned_knowledge(BIGINT, REAL) TO service_role;

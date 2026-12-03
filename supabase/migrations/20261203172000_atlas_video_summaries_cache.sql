-- Caché permanente de resúmenes de 1 minuto (Avatar / YOU Trailer) para servir en < 50 ms a US$ 0
create table if not exists public.atlas_video_summaries (
  video_id text primary key,
  title text,
  provider text default 'youtube',
  source text default 'gemini',
  beats jsonb not null,
  scenes jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.atlas_video_summaries enable row level security;

drop policy if exists "Public reads atlas video summaries" on public.atlas_video_summaries;
create policy "Public reads atlas video summaries"
  on public.atlas_video_summaries
  for select
  using (true);

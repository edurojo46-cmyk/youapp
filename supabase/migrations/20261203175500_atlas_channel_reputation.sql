-- Memoria viva de reputación de canales aprendida por ATLAS (Gemini como maestro -> ATLAS hereda y escala a US$ 0)
create table if not exists public.atlas_channel_reputation (
  channel_key text primary key,
  channel_name text not null,
  tier text not null check (tier in ('oro', 'normal', 'spam')),
  category text,
  audience text,
  source text not null default 'gemini_teacher',
  updated_at timestamptz not null default now()
);

create index if not exists idx_atlas_channel_reputation_tier
  on public.atlas_channel_reputation (tier);

alter table public.atlas_channel_reputation enable row level security;

drop policy if exists "Public reads atlas channel reputation" on public.atlas_channel_reputation;
create policy "Public reads atlas channel reputation"
  on public.atlas_channel_reputation
  for select
  using (true);

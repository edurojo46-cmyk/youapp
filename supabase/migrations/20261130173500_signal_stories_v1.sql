-- YOUAPP · HISTORIAS CON SEÑAL V1 ("Una historia para todos. Una señal para vos.")
-- Capa pública: public.signal_stories (24 hs o permanente).
-- Capa privada: public.private_signal_drops vinculada por story_id (RLS + SHA-256, jamás visible para otros ni repetidoras).

create table if not exists public.signal_stories (
  id uuid primary key default gen_random_uuid(),
  author_user_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null default 'Creador YOUAPP',
  signal_id text not null default 'justicia-social-signal-1',
  signal_name text not null default 'Mi Señal',
  media_type text not null default 'photo' check (media_type in ('photo', 'video', 'music', 'text')),
  media_url text,
  caption text,
  bg_gradient text,
  is_permanent boolean not null default false,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_signal_stories_active
  on public.signal_stories (created_at desc);

create index if not exists idx_signal_stories_signal
  on public.signal_stories (signal_id, created_at desc);

alter table public.private_signal_drops
  add column if not exists story_id uuid references public.signal_stories(id) on delete cascade;

create index if not exists idx_private_signal_drops_story
  on public.private_signal_drops (story_id, recipient_key_hash);

alter table public.signal_stories enable row level security;

-- Cualquiera puede ver historias públicas vigentes (permanentes o dentro de las 24 hs)
drop policy if exists "Public reads active signal stories" on public.signal_stories;
create policy "Public reads active signal stories"
  on public.signal_stories
  for select
  using (is_permanent = true or expires_at is null or expires_at > now());

-- Solo el autor crea, edita o elimina sus historias
drop policy if exists "Author manages own signal stories" on public.signal_stories;
create policy "Author manages own signal stories"
  on public.signal_stories
  for all
  to authenticated
  using (auth.uid() = author_user_id)
  with check (auth.uid() = author_user_id);

-- Bucket público liviano para fotos de historias (máx 8 MB)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'signal-story-media',
  'signal-story-media',
  true,
  8388608,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
  set public = true,
      file_size_limit = 8388608,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

drop policy if exists "Public reads signal story media" on storage.objects;
create policy "Public reads signal story media"
  on storage.objects
  for select
  using (bucket_id = 'signal-story-media');

drop policy if exists "Author uploads own signal story media" on storage.objects;
create policy "Author uploads own signal story media"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'signal-story-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Author deletes own signal story media" on storage.objects;
create policy "Author deletes own signal story media"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'signal-story-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- RPC: descubrir la capa privada ("Hay algo más para vos") SOLO si el usuario autenticado coincide con la llave de esa historia
create or replace function public.discover_my_story_signal(p_story_id uuid)
returns table (
  id uuid,
  story_id uuid,
  signal_id text,
  signal_name text,
  drop_mode text,
  teaser_phrase text,
  unlock_at timestamptz,
  is_locked_by_date boolean,
  saved_for_later boolean,
  title text,
  message text,
  attached_media_url text,
  video_storage_path text,
  sender_display_name text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  v_hash text;
begin
  if v_uid is null or v_email = '' or p_story_id is null then
    return;
  end if;

  v_hash := encode(digest(v_email, 'sha256'), 'hex');

  return query
  select
    d.id,
    d.story_id,
    d.signal_id,
    d.signal_name,
    d.drop_mode,
    d.teaser_phrase,
    d.unlock_at,
    (d.unlock_at is not null and d.unlock_at > now()) as is_locked_by_date,
    d.saved_for_later,
    case when d.unlock_at is not null and d.unlock_at > now() then 'Cápsula temporal reservada' else d.title end as title,
    case when d.unlock_at is not null and d.unlock_at > now() then '' else d.message end as message,
    case when d.unlock_at is not null and d.unlock_at > now() then null else d.attached_media_url end as attached_media_url,
    case when d.unlock_at is not null and d.unlock_at > now() then null else d.video_storage_path end as video_storage_path,
    d.sender_display_name,
    d.created_at
  from public.private_signal_drops d
  where d.story_id = p_story_id
    and d.recipient_key_type = 'email_identity'
    and d.recipient_key_hash = v_hash
    and d.dismissed_by_recipient = false
    and not exists (
      select 1
      from public.private_signal_blocks b
      where b.blocker_user_id = v_uid
        and b.blocked_sender_id = d.sender_user_id
    )
  limit 1;
end;
$$;

-- RPC rápida: devuelve solo los IDs de historias donde el usuario actual tiene una señal privada (para mostrar el brillo sutil solo a ella)
create or replace function public.list_story_ids_with_signal_for_me()
returns table (story_id uuid)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  v_hash text;
begin
  if v_uid is null or v_email = '' then
    return;
  end if;

  v_hash := encode(digest(v_email, 'sha256'), 'hex');

  return query
  select distinct d.story_id
  from public.private_signal_drops d
  where d.story_id is not null
    and d.recipient_key_type = 'email_identity'
    and d.recipient_key_hash = v_hash
    and d.dismissed_by_recipient = false
    and not exists (
      select 1
      from public.private_signal_blocks b
      where b.blocker_user_id = v_uid
        and b.blocked_sender_id = d.sender_user_id
    );
end;
$$;

grant execute on function public.discover_my_story_signal(uuid) to authenticated;
grant execute on function public.list_story_ids_with_signal_for_me() to authenticated;

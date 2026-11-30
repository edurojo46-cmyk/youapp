-- YOUAPP · DEJÁ UNA SEÑAL V2: Video (15-60s), Palabras, Sorpresa + Cápsula Temporal (unlock_at) + Guardar para después

alter table public.private_signal_drops
  add column if not exists drop_mode text not null default 'sorpresa'
    check (drop_mode in ('video', 'palabras', 'sorpresa')),
  add column if not exists teaser_phrase text,
  add column if not exists unlock_at timestamptz,
  add column if not exists video_storage_path text,
  add column if not exists saved_for_later boolean not null default false;

-- Bucket privado para videos cortos (15-60s, máx 15 MB)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'private-signal-videos',
  'private-signal-videos',
  false,
  15728640,
  array['video/webm', 'video/mp4', 'video/quicktime']
)
on conflict (id) do update
  set public = false,
      file_size_limit = 15728640,
      allowed_mime_types = array['video/webm', 'video/mp4', 'video/quicktime'];

-- RLS en storage.objects: solo el remitente sube/borra en su carpeta <uid>/...
drop policy if exists "Sender uploads own private signal videos" on storage.objects;
create policy "Sender uploads own private signal videos"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'private-signal-videos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Sender deletes own private signal videos" on storage.objects;
create policy "Sender deletes own private signal videos"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'private-signal-videos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Lectura/firma de video SOLO para el remitente o el destinatario verificado (y solo cuando unlock_at ya llegó)
drop policy if exists "Verified recipient or sender reads private signal video" on storage.objects;
create policy "Verified recipient or sender reads private signal video"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'private-signal-videos'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or exists (
        select 1
        from public.private_signal_drops d
        where d.video_storage_path = storage.objects.name
          and d.recipient_key_type = 'email_identity'
          and d.recipient_key_hash = encode(extensions.digest(lower(trim(coalesce(auth.jwt() ->> 'email', ''))), 'sha256'), 'hex')
          and d.dismissed_by_recipient = false
          and (d.unlock_at is null or d.unlock_at <= now())
          and not exists (
            select 1
            from public.private_signal_blocks b
            where b.blocker_user_id = auth.uid()
              and b.blocked_sender_id = d.sender_user_id
          )
      )
    )
  );

-- Actualizar RPC discover_my_private_signals con 2 tiempos + cápsula temporal (nunca filtra contenido antes de unlock_at)
drop function if exists public.discover_my_private_signals(text);
create or replace function public.discover_my_private_signals(p_signal_id text default null)
returns table (
  id uuid,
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
  attached_media_title text,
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
  if v_uid is null or v_email = '' then
    return;
  end if;

  v_hash := encode(digest(v_email, 'sha256'), 'hex');

  return query
  select
    d.id,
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
    case when d.unlock_at is not null and d.unlock_at > now() then null else d.attached_media_title end as attached_media_title,
    case when d.unlock_at is not null and d.unlock_at > now() then null else d.video_storage_path end as video_storage_path,
    d.sender_display_name,
    d.created_at
  from public.private_signal_drops d
  where d.recipient_key_type = 'email_identity'
    and d.recipient_key_hash = v_hash
    and d.dismissed_by_recipient = false
    and (p_signal_id is null or d.signal_id = p_signal_id)
    and not exists (
      select 1
      from public.private_signal_blocks b
      where b.blocker_user_id = v_uid
        and b.blocked_sender_id = d.sender_user_id
    )
  order by d.saved_for_later asc, d.created_at desc
  limit 30;
end;
$$;

-- Actualizar RPC unlock_memory_signal_drop con cápsula temporal
drop function if exists public.unlock_memory_signal_drop(uuid, text);
create or replace function public.unlock_memory_signal_drop(
  p_drop_id uuid,
  p_answer_hash text
)
returns table (
  id uuid,
  signal_id text,
  signal_name text,
  drop_mode text,
  teaser_phrase text,
  unlock_at timestamptz,
  is_locked_by_date boolean,
  title text,
  message text,
  attached_media_url text,
  attached_media_title text,
  video_storage_path text,
  sender_display_name text,
  created_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select
    d.id,
    d.signal_id,
    d.signal_name,
    d.drop_mode,
    d.teaser_phrase,
    d.unlock_at,
    (d.unlock_at is not null and d.unlock_at > now()) as is_locked_by_date,
    case when d.unlock_at is not null and d.unlock_at > now() then 'Cápsula temporal reservada' else d.title end as title,
    case when d.unlock_at is not null and d.unlock_at > now() then '' else d.message end as message,
    case when d.unlock_at is not null and d.unlock_at > now() then null else d.attached_media_url end as attached_media_url,
    case when d.unlock_at is not null and d.unlock_at > now() then null else d.attached_media_title end as attached_media_title,
    case when d.unlock_at is not null and d.unlock_at > now() then null else d.video_storage_path end as video_storage_path,
    d.sender_display_name,
    d.created_at
  from public.private_signal_drops d
  where d.id = p_drop_id
    and d.recipient_key_type = 'memory_key'
    and d.recipient_key_hash = lower(trim(p_answer_hash))
    and d.dismissed_by_recipient = false
  limit 1;
$$;

-- RPC Guardar para después
create or replace function public.set_signal_drop_saved_for_later(
  p_drop_id uuid,
  p_saved boolean default true
)
returns boolean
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
    return false;
  end if;

  v_hash := encode(digest(v_email, 'sha256'), 'hex');

  update public.private_signal_drops
     set saved_for_later = p_saved
   where id = p_drop_id
     and recipient_key_type = 'email_identity'
     and recipient_key_hash = v_hash;

  return found;
end;
$$;

grant execute on function public.discover_my_private_signals(text) to authenticated;
grant execute on function public.unlock_memory_signal_drop(uuid, text) to anon, authenticated;
grant execute on function public.set_signal_drop_saved_for_later(uuid, boolean) to authenticated;

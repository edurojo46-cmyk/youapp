-- YOUAPP · DEJÁ UNA SEÑAL V1 (Perfil Llave + Recuerdo Llave)
-- Privacidad estricta: las repetidoras jamás ven ni distribuyen estos mensajes.
-- El contenido solo se entrega vía RPC verificada con auth.jwt()->>'email' o hash de Recuerdo Llave.

create extension if not exists pgcrypto;

create table if not exists public.private_signal_drops (
  id uuid primary key default gen_random_uuid(),
  sender_user_id uuid not null references auth.users(id) on delete cascade,
  signal_id text not null,
  signal_name text not null default 'Mi Señal',
  recipient_key_type text not null check (recipient_key_type in ('email_identity', 'memory_key')),
  recipient_key_hash text not null,
  memory_question text,
  title text not null,
  message text not null,
  attached_media_url text,
  attached_media_title text,
  sender_display_name text,
  dismissed_by_recipient boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_private_signal_drops_signal_key
  on public.private_signal_drops (signal_id, recipient_key_type, recipient_key_hash);

create index if not exists idx_private_signal_drops_sender
  on public.private_signal_drops (sender_user_id, created_at desc);

create table if not exists public.private_signal_blocks (
  blocker_user_id uuid not null references auth.users(id) on delete cascade,
  blocked_sender_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (blocker_user_id, blocked_sender_id)
);

alter table public.private_signal_drops enable row level security;
alter table public.private_signal_blocks enable row level security;

-- Solo el remitente puede ver, crear o borrar sus propias señales dejadas
drop policy if exists "Sender manages own private signal drops" on public.private_signal_drops;
create policy "Sender manages own private signal drops"
  on public.private_signal_drops
  for all
  using (auth.uid() = sender_user_id)
  with check (auth.uid() = sender_user_id);

-- Cada usuario gestiona sus propios bloqueos
drop policy if exists "User manages own signal blocks" on public.private_signal_blocks;
create policy "User manages own signal blocks"
  on public.private_signal_blocks
  for all
  using (auth.uid() = blocker_user_id)
  with check (auth.uid() = blocker_user_id);

-- RPC 1: Descubrir señales privadas para la identidad verificada del usuario autenticado (Google / Email)
create or replace function public.discover_my_private_signals(p_signal_id text default null)
returns table (
  id uuid,
  signal_id text,
  signal_name text,
  title text,
  message text,
  attached_media_url text,
  attached_media_title text,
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
    d.title,
    d.message,
    d.attached_media_url,
    d.attached_media_title,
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
  order by d.created_at desc
  limit 30;
end;
$$;

-- RPC 2: Listar solo las preguntas (nunca el mensaje ni el hash) de Recuerdo Llave en una señal
create or replace function public.list_memory_questions_for_signal(p_signal_id text)
returns table (
  id uuid,
  signal_id text,
  signal_name text,
  memory_question text,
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
    d.memory_question,
    d.created_at
  from public.private_signal_drops d
  where d.signal_id = p_signal_id
    and d.recipient_key_type = 'memory_key'
    and d.dismissed_by_recipient = false
    and coalesce(trim(d.memory_question), '') <> ''
  order by d.created_at desc
  limit 10;
$$;

-- RPC 3: Desbloquear una señal por Recuerdo Llave validando el hash SHA-256 en el servidor
create or replace function public.unlock_memory_signal_drop(
  p_drop_id uuid,
  p_answer_hash text
)
returns table (
  id uuid,
  signal_id text,
  signal_name text,
  title text,
  message text,
  attached_media_url text,
  attached_media_title text,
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
    d.title,
    d.message,
    d.attached_media_url,
    d.attached_media_title,
    d.sender_display_name,
    d.created_at
  from public.private_signal_drops d
  where d.id = p_drop_id
    and d.recipient_key_type = 'memory_key'
    and d.recipient_key_hash = lower(trim(p_answer_hash))
    and d.dismissed_by_recipient = false
  limit 1;
$$;

-- RPC 4: Ignorar o bloquear al remitente (solo si el usuario verificado es el destinatario)
create or replace function public.dismiss_or_block_signal_drop(
  p_drop_id uuid,
  p_block_sender boolean default false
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
  v_sender uuid;
begin
  if v_uid is null or v_email = '' then
    return false;
  end if;

  v_hash := encode(digest(v_email, 'sha256'), 'hex');

  select d.sender_user_id
    into v_sender
  from public.private_signal_drops d
  where d.id = p_drop_id
    and d.recipient_key_type = 'email_identity'
    and d.recipient_key_hash = v_hash
  limit 1;

  if v_sender is null then
    return false;
  end if;

  update public.private_signal_drops
     set dismissed_by_recipient = true
   where id = p_drop_id;

  if p_block_sender then
    insert into public.private_signal_blocks (blocker_user_id, blocked_sender_id)
    values (v_uid, v_sender)
    on conflict do nothing;
  end if;

  return true;
end;
$$;

grant execute on function public.discover_my_private_signals(text) to authenticated;
grant execute on function public.list_memory_questions_for_signal(text) to anon, authenticated;
grant execute on function public.unlock_memory_signal_drop(uuid, text) to anon, authenticated;
grant execute on function public.dismiss_or_block_signal_drop(uuid, boolean) to authenticated;

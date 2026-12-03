-- Bucket público liviano para mensajes de audio compartidos (máx 1 MB, solo audio)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'youapp-voice-notes',
  'youapp-voice-notes',
  true,
  1048576,
  array['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/aac', 'audio/wav', 'audio/x-m4a']
)
on conflict (id) do update
  set public = true,
      file_size_limit = 1048576,
      allowed_mime_types = array['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/aac', 'audio/wav', 'audio/x-m4a'];

drop policy if exists "Public reads youapp voice notes" on storage.objects;
create policy "Public reads youapp voice notes"
  on storage.objects
  for select
  using (bucket_id = 'youapp-voice-notes');

drop policy if exists "Anyone uploads short youapp voice notes" on storage.objects;
create policy "Anyone uploads short youapp voice notes"
  on storage.objects
  for insert
  to anon, authenticated
  with check (
    bucket_id = 'youapp-voice-notes'
    and name ~ '^v_[a-f0-9]{12}\.(webm|m4a|ogg|mp3|wav)$'
  );

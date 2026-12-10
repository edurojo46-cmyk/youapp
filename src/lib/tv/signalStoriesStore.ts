import { supabase } from '../supabase';
import {
  normalizeSecretKey,
  sha256Hex,
  type PrivateSignalDrop
} from './leaveSignalStore';

export type SignalStoryMediaType = 'photo' | 'video' | 'music' | 'text';

export interface SignalStoryItem {
  id: string;
  authorUserId: string;
  authorName: string;
  signalId: string;
  signalName: string;
  mediaType: SignalStoryMediaType;
  mediaUrl?: string | null;
  caption?: string | null;
  bgGradient?: string | null;
  isPermanent: boolean;
  expiresAt?: string | null;
  createdAt: string;
  isLocalOnly?: boolean;
}

export interface CreateSignalStoryInput {
  signalId: string;
  signalName: string;
  mediaType: SignalStoryMediaType;
  mediaFile?: File | null;
  mediaUrl?: string;
  caption?: string;
  bgGradient?: string;
  isPermanent: boolean;
  // Capa privada opcional ("Algo especial para alguien")
  hasPrivateSignal: boolean;
  recipientEmail?: string;
  privateTeaser?: string;
  privateMessage?: string;
  privateVideoBlob?: Blob | null;
  privateUnlockDate?: string;
}

const STORY_MEDIA_BUCKET = 'signal-story-media';
const PRIVATE_VIDEO_BUCKET = 'private-signal-videos';
const LOCAL_STORIES_KEY = 'youapp_signal_stories_local_v1';

export const STORY_GRADIENT_PRESETS = [
  'linear-gradient(145deg, #1d4ed8 0%, #0f172a 100%)',
  'linear-gradient(145deg, #9d174d 0%, #1e1b4b 100%)',
  'linear-gradient(145deg, #047857 0%, #0f172a 100%)',
  'linear-gradient(145deg, #b45309 0%, #1c1917 100%)',
  'linear-gradient(145deg, #4338ca 0%, #020617 100%)'
];

export function extractYoutubeIdFromStoryUrl(raw?: string | null): string | null {
  const clean = String(raw || '').trim();
  if (!clean) return null;
  if (/^[A-Za-z0-9_-]{11}$/.test(clean)) return clean;
  const m = clean.match(/(?:v=|youtu\.be\/|embed\/|shorts\/|\/vi\/)([A-Za-z0-9_-]{11})/);
  return m?.[1] || null;
}

function readLocalStories(): SignalStoryItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LOCAL_STORIES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    return parsed.filter(
      (s: SignalStoryItem) => s.isPermanent || !s.expiresAt || Date.parse(s.expiresAt) > now
    );
  } catch {
    return [];
  }
}

function writeLocalStories(list: SignalStoryItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_STORIES_KEY, JSON.stringify(list.slice(0, 30)));
  } catch {
    // ignore quota errors
  }
}

export async function listActiveSignalStories(signalId?: string | null): Promise<SignalStoryItem[]> {
  const out: SignalStoryItem[] = [];
  try {
    let query = supabase
      .from('signal_stories')
      .select(
        'id, author_user_id, author_name, signal_id, signal_name, media_type, media_url, caption, bg_gradient, is_permanent, expires_at, created_at'
      )
      .neq('signal_id', '__youapp_profile_meta__')
      .neq('signal_id', '__youapp_user_follow__')
      .neq('signal_id', '__youapp_signal_like__')
      .neq('signal_id', '__youapp_signal_comment__')
      .neq('signal_id', '__youapp_daily_music_seen__')
      .neq('signal_id', '__youapp_saved_content__')
      .order('created_at', { ascending: false })
      .limit(30);

    if (signalId) {
      query = query.eq('signal_id', signalId);
    }

    const { data, error } = await query;
    if (!error && Array.isArray(data)) {
      for (const r of data) {
        out.push({
          id: r.id,
          authorUserId: r.author_user_id,
          authorName: r.author_name,
          signalId: r.signal_id,
          signalName: r.signal_name,
          mediaType: r.media_type as SignalStoryMediaType,
          mediaUrl: r.media_url,
          caption: r.caption,
          bgGradient: r.bg_gradient,
          isPermanent: Boolean(r.is_permanent),
          expiresAt: r.expires_at,
          createdAt: r.created_at
        });
      }
    }
  } catch {
    // silent
  }

  for (const loc of readLocalStories()) {
    if (signalId && loc.signalId !== signalId) continue;
    if (!out.some((x) => x.id === loc.id)) out.push(loc);
  }

  return out;
}

export async function listStoryIdsWithSignalForMe(): Promise<string[]> {
  const { data: userData } = await supabase.auth.getUser();
  const user = userData?.user;
  if (!user || user.is_anonymous || !user.email) return [];

  const { data, error } = await supabase.rpc('list_story_ids_with_signal_for_me');
  if (error || !Array.isArray(data)) return [];
  return data.map((r: any) => String(r.story_id)).filter(Boolean);
}

export async function discoverPrivateLayerForStory(
  storyId: string
): Promise<PrivateSignalDrop | null> {
  if (!storyId || storyId.startsWith('local-story-')) return null;
  const { data: userData } = await supabase.auth.getUser();
  const user = userData?.user;
  if (!user || user.is_anonymous || !user.email) return null;

  const { data, error } = await supabase.rpc('discover_my_story_signal', {
    p_story_id: storyId
  });
  if (error || !Array.isArray(data) || data.length === 0) return null;
  const r = data[0];
  return {
    id: r.id,
    signalId: r.signal_id,
    signalName: r.signal_name,
    keyType: 'email_identity',
    dropMode: r.drop_mode || 'sorpresa',
    teaserPhrase: r.teaser_phrase,
    unlockAt: r.unlock_at,
    isLockedByDate: Boolean(r.is_locked_by_date),
    savedForLater: Boolean(r.saved_for_later),
    title: r.title,
    message: r.message || '',
    attachedMediaUrl: r.attached_media_url,
    videoStoragePath: r.video_storage_path,
    senderDisplayName: r.sender_display_name,
    createdAt: r.created_at
  };
}

export async function createSignalStory(
  input: CreateSignalStoryInput
): Promise<{ ok: boolean; error?: string; mode?: 'cloud' | 'local' }> {
  if (input.mediaType === 'text' && !input.caption?.trim()) {
    return { ok: false, error: 'Escribí un texto para tu historia.' };
  }
  if ((input.mediaType === 'video' || input.mediaType === 'music') && !input.mediaUrl?.trim()) {
    return { ok: false, error: 'Pegá el enlace de YouTube o canción para tu historia.' };
  }
  if (input.mediaType === 'photo' && !input.mediaFile && !input.mediaUrl?.trim()) {
    return { ok: false, error: 'Elegí una foto o pegá una imagen para tu historia.' };
  }

  if (input.hasPrivateSignal) {
    const emailNorm = normalizeSecretKey(input.recipientEmail || '', 'email_identity');
    if (!emailNorm || !emailNorm.includes('@')) {
      return { ok: false, error: 'Ingresá el correo de la cuenta autorizada para «Algo especial para alguien».' };
    }
    if (!input.privateMessage?.trim() && !input.privateVideoBlob) {
      return { ok: false, error: 'Escribí un mensaje privado o grabá un video corto para la persona elegida.' };
    }
  }

  const { data: userData } = await supabase.auth.getUser();
  const user = userData?.user;
  const authorName =
    (user?.user_metadata?.full_name as string) ||
    (user?.email ? user.email.split('@')[0] : 'Mi Señal');
  const expiresAt = input.isPermanent
    ? null
    : new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  if (user && !user.is_anonymous) {
    let publicMediaUrl = input.mediaUrl?.trim() || null;

    if (input.mediaType === 'photo' && input.mediaFile) {
      const ext = (input.mediaFile.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
      const filePath = `${user.id}/story-${Date.now().toString(36)}.${ext || 'jpg'}`;
      const { error: upErr } = await supabase.storage
        .from(STORY_MEDIA_BUCKET)
        .upload(filePath, input.mediaFile, {
          contentType: input.mediaFile.type || 'image/jpeg',
          upsert: false
        });
      if (upErr) {
        return { ok: false, error: `No se pudo subir la foto (${upErr.message}).` };
      }
      const { data: pubData } = supabase.storage.from(STORY_MEDIA_BUCKET).getPublicUrl(filePath);
      publicMediaUrl = pubData.publicUrl;
    }

    const { data: storyRow, error: storyErr } = await supabase
      .from('signal_stories')
      .insert({
        author_user_id: user.id,
        author_name: authorName,
        signal_id: input.signalId,
        signal_name: input.signalName || 'Mi Señal',
        media_type: input.mediaType,
        media_url: publicMediaUrl,
        caption: input.caption?.trim() || null,
        bg_gradient: input.bgGradient || STORY_GRADIENT_PRESETS[0],
        is_permanent: input.isPermanent,
        expires_at: expiresAt
      })
      .select('id')
      .single();

    if (storyErr || !storyRow?.id) {
      return { ok: false, error: storyErr?.message || 'No se pudo publicar la historia.' };
    }

    if (input.hasPrivateSignal && input.recipientEmail) {
      const emailNorm = normalizeSecretKey(input.recipientEmail, 'email_identity');
      const emailHash = await sha256Hex(emailNorm);
      let privateVideoPath: string | null = null;

      if (input.privateVideoBlob) {
        const ext = input.privateVideoBlob.type.includes('mp4') ? 'mp4' : 'webm';
        const vPath = `${user.id}/story-priv-${Date.now().toString(36)}.${ext}`;
        const { error: pvErr } = await supabase.storage
          .from(PRIVATE_VIDEO_BUCKET)
          .upload(vPath, input.privateVideoBlob, {
            contentType: input.privateVideoBlob.type || 'video/webm',
            upsert: false
          });
        if (!pvErr) privateVideoPath = vPath;
      }

      const unlockIso = input.privateUnlockDate
        ? new Date(`${input.privateUnlockDate}T00:00:00`).toISOString()
        : null;

      await supabase.from('private_signal_drops').insert({
        sender_user_id: user.id,
        story_id: storyRow.id,
        signal_id: input.signalId,
        signal_name: input.signalName || 'Mi Señal',
        recipient_key_type: 'email_identity',
        recipient_key_hash: emailHash,
        drop_mode: privateVideoPath ? 'video' : 'sorpresa',
        teaser_phrase: input.privateTeaser?.trim() || null,
        unlock_at: unlockIso,
        video_storage_path: privateVideoPath,
        title: input.privateTeaser?.trim() || 'Una señal para vos',
        message: input.privateMessage?.trim() || '',
        sender_display_name: authorName
      });
    }

    return { ok: true, mode: 'cloud' };
  }

  // Modo local si todavía no inició sesión
  if (input.hasPrivateSignal) {
    return {
      ok: false,
      error: 'Iniciá sesión con tu cuenta en YOUAPP para activar «Algo especial para alguien» con llave verificada.'
    };
  }

  const localStory: SignalStoryItem = {
    id: `local-story-${Date.now().toString(36)}`,
    authorUserId: 'local',
    authorName,
    signalId: input.signalId,
    signalName: input.signalName || 'Mi Señal',
    mediaType: input.mediaType,
    mediaUrl: input.mediaUrl?.trim() || null,
    caption: input.caption?.trim() || null,
    bgGradient: input.bgGradient || STORY_GRADIENT_PRESETS[0],
    isPermanent: input.isPermanent,
    expiresAt,
    createdAt: new Date().toISOString(),
    isLocalOnly: true
  };
  writeLocalStories([localStory, ...readLocalStories()]);
  return { ok: true, mode: 'local' };
}

export async function deleteSignalStory(story: SignalStoryItem): Promise<boolean> {
  if (story.isLocalOnly || story.id.startsWith('local-story-')) {
    writeLocalStories(readLocalStories().filter((s) => s.id !== story.id));
    return true;
  }
  const { error } = await supabase.from('signal_stories').delete().eq('id', story.id);
  return !error;
}

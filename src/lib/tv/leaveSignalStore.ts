import { supabase } from '../supabase';

export type LeaveSignalKeyType = 'email_identity' | 'memory_key';
export type LeaveSignalMode = 'video' | 'palabras' | 'sorpresa';

export interface PrivateSignalDrop {
  id: string;
  signalId: string;
  signalName: string;
  keyType: LeaveSignalKeyType;
  dropMode: LeaveSignalMode;
  teaserPhrase?: string | null;
  unlockAt?: string | null;
  isLockedByDate?: boolean;
  savedForLater?: boolean;
  memoryQuestion?: string | null;
  title: string;
  message: string;
  attachedMediaUrl?: string | null;
  attachedMediaTitle?: string | null;
  videoStoragePath?: string | null;
  senderDisplayName?: string | null;
  createdAt: string;
  isLocalOnly?: boolean;
}

export interface MemoryQuestionPrompt {
  id: string;
  signalId: string;
  signalName: string;
  memoryQuestion: string;
  createdAt: string;
}

export interface CreateLeaveSignalInput {
  signalId: string;
  signalName: string;
  keyType: LeaveSignalKeyType;
  dropMode: LeaveSignalMode;
  teaserPhrase?: string;
  /** Fecha opcional ISO (YYYY-MM-DD) a partir de la cual se puede descubrir */
  unlockDate?: string;
  /** Correo electrónico (Google / YOUAPP) o respuesta secreta del Recuerdo Llave */
  secretKeyRaw: string;
  memoryQuestion?: string;
  title: string;
  message?: string;
  attachedMediaUrl?: string;
  attachedMediaTitle?: string;
  /** Video corto (15-60s) grabado desde la cámara del navegador */
  videoBlob?: Blob | null;
  senderDisplayName?: string;
}

const LOCAL_DROPS_KEY = 'youapp_leave_signal_local_v1';
const PRIVATE_VIDEO_BUCKET = 'private-signal-videos';

interface LocalDropRecord extends PrivateSignalDrop {
  recipientKeyHash: string;
}

export function normalizeSecretKey(raw: string, keyType: LeaveSignalKeyType): string {
  const base = String(raw || '').trim().toLowerCase();
  if (keyType === 'email_identity') return base;
  return base
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

export async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const hashBuf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function readLocalDrops(): LocalDropRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LOCAL_DROPS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalDrops(list: LocalDropRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_DROPS_KEY, JSON.stringify(list.slice(0, 40)));
  } catch {
    // ignore quota errors
  }
}

function toUnlockAtIso(dateStr?: string): string | null {
  const clean = String(dateStr || '').trim();
  if (!clean) return null;
  // Interpretar como medianoche local del día elegido
  const parsed = new Date(`${clean}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

export async function createPrivateSignalDrop(
  input: CreateLeaveSignalInput
): Promise<{ ok: boolean; mode: 'cloud' | 'local'; error?: string }> {
  const normalized = normalizeSecretKey(input.secretKeyRaw, input.keyType);
  if (!normalized) {
    return {
      ok: false,
      mode: 'local',
      error:
        input.keyType === 'email_identity'
          ? 'Ingresá el correo de la cuenta autorizada.'
          : 'Ingresá la respuesta secreta del Recuerdo Llave.'
    };
  }
  const title = input.title.trim() || (input.dropMode === 'video' ? 'Señal en video' : 'Señal privada');
  const message = String(input.message || '').trim();
  const hasVideo = Boolean(input.videoBlob || input.attachedMediaUrl?.trim());

  if (input.dropMode === 'palabras' && !message) {
    return { ok: false, mode: 'local', error: 'Escribí tu carta o mensaje.' };
  }
  if (input.dropMode === 'video' && !hasVideo) {
    return {
      ok: false,
      mode: 'local',
      error: 'Grabá un video corto (15–60s) o pegá un enlace de video para esta señal.'
    };
  }
  if (input.dropMode === 'sorpresa' && !message && !hasVideo) {
    return {
      ok: false,
      mode: 'local',
      error: 'Sumá una carta o un video (grabado o por enlace) para revelar al abrir.'
    };
  }
  if (input.keyType === 'memory_key' && !input.memoryQuestion?.trim()) {
    return { ok: false, mode: 'local', error: 'Escribí la pregunta pista para el Recuerdo Llave.' };
  }

  const hash = await sha256Hex(normalized);
  const unlockAtIso = toUnlockAtIso(input.unlockDate);
  const { data: userData } = await supabase.auth.getUser();
  const user = userData?.user;
  const senderName =
    input.senderDisplayName?.trim() ||
    (user?.user_metadata?.full_name as string) ||
    (user?.email ? user.email.split('@')[0] : 'Alguien en YOUAPP');

  if (user && !user.is_anonymous) {
    let uploadedVideoPath: string | null = null;
    if (input.videoBlob) {
      const ext = input.videoBlob.type.includes('mp4') ? 'mp4' : 'webm';
      const storagePath = `${user.id}/drop-${Date.now().toString(36)}.${ext}`;
      const { error: uploadErr } = await supabase.storage
        .from(PRIVATE_VIDEO_BUCKET)
        .upload(storagePath, input.videoBlob, {
          contentType: input.videoBlob.type || 'video/webm',
          upsert: false
        });
      if (uploadErr) {
        return {
          ok: false,
          mode: 'cloud',
          error: `No se pudo subir el video grabado (${uploadErr.message}). Probá grabar menos segundos o pegar un link.`
        };
      }
      uploadedVideoPath = storagePath;
    }

    const { error } = await supabase.from('private_signal_drops').insert({
      sender_user_id: user.id,
      signal_id: input.signalId,
      signal_name: input.signalName || 'Mi Señal',
      recipient_key_type: input.keyType,
      recipient_key_hash: hash,
      drop_mode: input.dropMode,
      teaser_phrase: input.teaserPhrase?.trim() || null,
      unlock_at: unlockAtIso,
      video_storage_path: uploadedVideoPath,
      memory_question: input.keyType === 'memory_key' ? input.memoryQuestion?.trim() || null : null,
      title,
      message,
      attached_media_url: input.attachedMediaUrl?.trim() || null,
      attached_media_title: input.attachedMediaTitle?.trim() || null,
      sender_display_name: senderName
    });
    if (!error) {
      return { ok: true, mode: 'cloud' };
    }
    return { ok: false, mode: 'cloud', error: error.message };
  }

  if (input.videoBlob) {
    return {
      ok: false,
      mode: 'local',
      error: 'Iniciá sesión en YOUAPP para subir un video privado grabado a la nube cifrada.'
    };
  }

  // Respaldo local (si aún no inició sesión con cuenta registrada)
  const localRecord: LocalDropRecord = {
    id: `local-drop-${Date.now().toString(36)}`,
    signalId: input.signalId,
    signalName: input.signalName || 'Mi Señal',
    keyType: input.keyType,
    dropMode: input.dropMode,
    teaserPhrase: input.teaserPhrase?.trim() || null,
    unlockAt: unlockAtIso,
    recipientKeyHash: hash,
    memoryQuestion: input.keyType === 'memory_key' ? input.memoryQuestion?.trim() || null : null,
    title,
    message,
    attachedMediaUrl: input.attachedMediaUrl?.trim() || null,
    attachedMediaTitle: input.attachedMediaTitle?.trim() || null,
    senderDisplayName: senderName,
    createdAt: new Date().toISOString(),
    isLocalOnly: true
  };
  writeLocalDrops([localRecord, ...readLocalDrops()]);
  return { ok: true, mode: 'local' };
}

export async function getSignedPrivateVideoUrl(storagePath: string): Promise<string | null> {
  if (!storagePath) return null;
  const { data, error } = await supabase.storage
    .from(PRIVATE_VIDEO_BUCKET)
    .createSignedUrl(storagePath, 600);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

export async function listMySentPrivateSignals(): Promise<PrivateSignalDrop[]> {
  const out: PrivateSignalDrop[] = [];
  const { data: userData } = await supabase.auth.getUser();
  const user = userData?.user;

  if (user && !user.is_anonymous) {
    const { data, error } = await supabase
      .from('private_signal_drops')
      .select(
        'id, signal_id, signal_name, recipient_key_type, drop_mode, teaser_phrase, unlock_at, video_storage_path, memory_question, title, message, attached_media_url, attached_media_title, sender_display_name, created_at'
      )
      .eq('sender_user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(30);

    if (!error && Array.isArray(data)) {
      for (const r of data) {
        out.push({
          id: r.id,
          signalId: r.signal_id,
          signalName: r.signal_name,
          keyType: r.recipient_key_type as LeaveSignalKeyType,
          dropMode: (r.drop_mode || 'sorpresa') as LeaveSignalMode,
          teaserPhrase: r.teaser_phrase,
          unlockAt: r.unlock_at,
          videoStoragePath: r.video_storage_path,
          memoryQuestion: r.memory_question,
          title: r.title,
          message: r.message,
          attachedMediaUrl: r.attached_media_url,
          attachedMediaTitle: r.attached_media_title,
          senderDisplayName: r.sender_display_name,
          createdAt: r.created_at
        });
      }
    }
  }

  for (const loc of readLocalDrops()) {
    out.push({
      id: loc.id,
      signalId: loc.signalId,
      signalName: loc.signalName,
      keyType: loc.keyType,
      dropMode: loc.dropMode || 'sorpresa',
      teaserPhrase: loc.teaserPhrase,
      unlockAt: loc.unlockAt,
      memoryQuestion: loc.memoryQuestion,
      title: loc.title,
      message: loc.message,
      attachedMediaUrl: loc.attachedMediaUrl,
      attachedMediaTitle: loc.attachedMediaTitle,
      senderDisplayName: loc.senderDisplayName,
      createdAt: loc.createdAt,
      isLocalOnly: true
    });
  }

  return out;
}

export async function deleteMySentPrivateSignal(
  dropId: string,
  isLocalOnly?: boolean,
  videoStoragePath?: string | null
): Promise<boolean> {
  if (isLocalOnly || dropId.startsWith('local-drop-')) {
    writeLocalDrops(readLocalDrops().filter((d) => d.id !== dropId));
    return true;
  }
  if (videoStoragePath) {
    await supabase.storage.from(PRIVATE_VIDEO_BUCKET).remove([videoStoragePath]).catch(() => {});
  }
  const { error } = await supabase.from('private_signal_drops').delete().eq('id', dropId);
  return !error;
}

export async function discoverPrivateSignalsForMe(signalId?: string | null): Promise<PrivateSignalDrop[]> {
  const { data: userData } = await supabase.auth.getUser();
  const user = userData?.user;
  if (!user || user.is_anonymous || !user.email) return [];

  const { data, error } = await supabase.rpc('discover_my_private_signals', {
    p_signal_id: signalId || null
  });
  if (error || !Array.isArray(data)) return [];

  return data.map((r: any) => ({
    id: r.id,
    signalId: r.signal_id,
    signalName: r.signal_name,
    keyType: 'email_identity',
    dropMode: (r.drop_mode || 'sorpresa') as LeaveSignalMode,
    teaserPhrase: r.teaser_phrase,
    unlockAt: r.unlock_at,
    isLockedByDate: Boolean(r.is_locked_by_date),
    savedForLater: Boolean(r.saved_for_later),
    title: r.title,
    message: r.message || '',
    attachedMediaUrl: r.attached_media_url,
    attachedMediaTitle: r.attached_media_title,
    videoStoragePath: r.video_storage_path,
    senderDisplayName: r.sender_display_name,
    createdAt: r.created_at
  }));
}

export async function listMemoryQuestionsForSignal(signalId: string): Promise<MemoryQuestionPrompt[]> {
  if (!signalId) return [];
  const out: MemoryQuestionPrompt[] = [];
  try {
    const { data, error } = await supabase.rpc('list_memory_questions_for_signal', {
      p_signal_id: signalId
    });
    if (!error && Array.isArray(data)) {
      for (const r of data) {
        out.push({
          id: r.id,
          signalId: r.signal_id,
          signalName: r.signal_name,
          memoryQuestion: r.memory_question,
          createdAt: r.created_at
        });
      }
    }
  } catch {
    // silent
  }
  for (const loc of readLocalDrops()) {
    if (loc.signalId === signalId && loc.keyType === 'memory_key' && loc.memoryQuestion) {
      out.push({
        id: loc.id,
        signalId: loc.signalId,
        signalName: loc.signalName,
        memoryQuestion: loc.memoryQuestion,
        createdAt: loc.createdAt
      });
    }
  }
  return out;
}

export async function unlockMemorySignalDrop(
  dropId: string,
  answerRaw: string
): Promise<PrivateSignalDrop | null> {
  const normalized = normalizeSecretKey(answerRaw, 'memory_key');
  if (!normalized) return null;
  const hash = await sha256Hex(normalized);

  if (dropId.startsWith('local-drop-')) {
    const found = readLocalDrops().find(
      (d) => d.id === dropId && d.keyType === 'memory_key' && d.recipientKeyHash === hash
    );
    if (!found) return null;
    const lockedByDate = Boolean(found.unlockAt && Date.parse(found.unlockAt) > Date.now());
    return {
      ...found,
      isLockedByDate: lockedByDate,
      message: lockedByDate ? '' : found.message,
      attachedMediaUrl: lockedByDate ? null : found.attachedMediaUrl
    };
  }

  const { data, error } = await supabase.rpc('unlock_memory_signal_drop', {
    p_drop_id: dropId,
    p_answer_hash: hash
  });
  if (error || !Array.isArray(data) || data.length === 0) return null;
  const r = data[0];
  return {
    id: r.id,
    signalId: r.signal_id,
    signalName: r.signal_name,
    keyType: 'memory_key',
    dropMode: (r.drop_mode || 'sorpresa') as LeaveSignalMode,
    teaserPhrase: r.teaser_phrase,
    unlockAt: r.unlock_at,
    isLockedByDate: Boolean(r.is_locked_by_date),
    title: r.title,
    message: r.message || '',
    attachedMediaUrl: r.attached_media_url,
    attachedMediaTitle: r.attached_media_title,
    videoStoragePath: r.video_storage_path,
    senderDisplayName: r.sender_display_name,
    createdAt: r.created_at
  };
}

export async function setSignalDropSavedForLater(
  dropId: string,
  saved = true
): Promise<boolean> {
  const { data, error } = await supabase.rpc('set_signal_drop_saved_for_later', {
    p_drop_id: dropId,
    p_saved: saved
  });
  return !error && Boolean(data);
}

export async function dismissOrBlockSignalDrop(
  dropId: string,
  blockSender = false
): Promise<boolean> {
  const { data, error } = await supabase.rpc('dismiss_or_block_signal_drop', {
    p_drop_id: dropId,
    p_block_sender: blockSender
  });
  return !error && Boolean(data);
}

import { supabase, supabaseAnonKey, supabaseUrl } from '../supabase';

export const PROFILE_META_TOPIC = '__youapp_profile_meta__';
const PROFILE_MEDIA_BUCKET = 'signal-story-media';

export interface CloudProfileSignalCard {
  id: string;
  category: 'tv' | 'musica' | 'reels' | 'lecturas';
  name: string;
  subtitle: string;
  thumb: string;
  thumbs?: string[];
  isFav?: boolean;
  route: string;
  shareUrl: string;
}

export interface CloudProfileMood {
  kind: 'mirando' | 'escuchando' | 'leyendo' | 'pensando';
  text: string;
  url?: string;
  thumbnailUrl?: string;
}

export interface CloudPublicProfileSnapshot {
  v: 1;
  bio?: string;
  avatarUrl?: string;
  coverUrl?: string;
  mood?: CloudProfileMood | null;
  pinnedSignalId?: string | null;
  signals?: CloudProfileSignalCard[];
  updatedAt?: string;
}

export interface LoadedExternalProfile {
  id: string;
  username: string;
  avatarUrl?: string;
  coverUrl?: string;
  bio?: string;
  mood?: CloudProfileMood | null;
  pinnedSignalId?: string | null;
  signals: CloudProfileSignalCard[];
  channels: Array<{ id: string; name: string; slug?: string | null; category?: string | null }>;
  loading: boolean;
}

/**
 * Generates a deterministic valid UUID (v4-shaped) from namespace + key
 * so any local signal or profile-meta key satisfies `custom_signals.client_signal_id uuid`.
 */
export function deterministicUuid(namespace: string, key: string): string {
  const input = `${namespace}::${key}`;
  const seeds = [0x811c9dc5, 0x9e3779b1, 0x85ebca6b, 0xc2b2ae35];
  const parts = seeds.map((seed, idx) => {
    let h = seed >>> 0;
    for (let i = 0; i < input.length; i++) {
      h ^= input.charCodeAt(i) + idx * 31;
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    h ^= h >>> 16;
    h = Math.imul(h, 0x7feb352d) >>> 0;
    h ^= h >>> 15;
    h = Math.imul(h, 0x846ca68b) >>> 0;
    h ^= h >>> 16;
    return (h >>> 0).toString(16).padStart(8, '0');
  });
  const hex = parts.join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

async function compressImageToJpegBlob(
  source: File | string,
  maxWidth: number,
  maxHeight: number,
  quality: number
): Promise<Blob | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  let objectUrl: string | null = null;
  try {
    const imgSrc =
      typeof source === 'string'
        ? source
        : ((objectUrl = URL.createObjectURL(source)), objectUrl);

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      if (!imgSrc.startsWith('data:') && !imgSrc.startsWith('blob:')) {
        el.crossOrigin = 'anonymous';
      }
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image load failed'));
      el.src = imgSrc;
    });

    const natW = img.naturalWidth || img.width || maxWidth;
    const natH = img.naturalHeight || img.height || maxHeight;
    const scale = Math.min(1, maxWidth / natW, maxHeight / natH);
    const outW = Math.max(1, Math.round(natW * scale));
    const outH = Math.max(1, Math.round(natH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, outW, outH);

    return await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((blob) => resolve(blob), 'image/jpeg', quality);
    });
  } catch {
    return null;
  } finally {
    if (objectUrl) {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // noop
      }
    }
  }
}

/**
 * Uploads compressed avatar or cover image to the existing public bucket `signal-story-media`
 * under `${userId}/profile-${kind}.jpg`.
 */
export async function uploadProfileMediaToCloud(
  userId: string,
  kind: 'avatar' | 'cover',
  source: File | string
): Promise<string | null> {
  if (!userId || !supabaseUrl) return null;
  const maxW = kind === 'avatar' ? 420 : 1280;
  const maxH = kind === 'avatar' ? 420 : 540;
  const quality = kind === 'avatar' ? 0.84 : 0.82;
  let blob = await compressImageToJpegBlob(source, maxW, maxH, quality);
  if (!blob && typeof source === 'string' && source.startsWith('data:image/')) {
    try {
      blob = await (await fetch(source)).blob();
    } catch {
      blob = null;
    }
  }
  if (!blob) return null;

  const path = `${userId}/profile-${kind}.jpg`;
  try {
    // Bucket RLS allows INSERT & DELETE for auth.uid() folder (not UPDATE), so remove before upload
    await supabase.storage.from(PROFILE_MEDIA_BUCKET).remove([path]).catch(() => undefined);
    const { error } = await supabase.storage.from(PROFILE_MEDIA_BUCKET).upload(path, blob, {
      contentType: 'image/jpeg',
      cacheControl: '60',
      upsert: false
    });
    if (error) {
      console.warn(`[PublicProfileSync] Upload ${kind} failed:`, error.message);
      return null;
    }
    const base = String(supabaseUrl).trim().replace(/\/+$/, '');
    const publicUrl = `${base}/storage/v1/object/public/${PROFILE_MEDIA_BUCKET}/${path}?v=${Date.now()}`;
    if (kind === 'avatar') {
      void supabase.auth.updateUser({ data: { avatar_url: publicUrl } }).catch(() => undefined);
    }
    return publicUrl;
  } catch (err) {
    console.warn(`[PublicProfileSync] Upload ${kind} exception:`, err);
    return null;
  }
}

/**
 * Persists the owner's public profile snapshot (bio, avatar, cover, mood, pinned signal,
 * and public signal cards) into `custom_signals` (visibility='public') so any visitor
 * sees the exact same profile as "Ver como visitante".
 */
export async function savePublicProfileSnapshotToCloud(
  userId: string,
  snapshot: CloudPublicProfileSnapshot
): Promise<{ ok: boolean; error?: string }> {
  if (!userId) return { ok: false, error: 'Sin usuario' };
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const activeUid = sessionData.session?.user?.id;
    if (!activeUid || activeUid !== userId) {
      return { ok: false, error: 'Sesión aún no activa en Supabase' };
    }

    const cleanSignals = (snapshot.signals || []).slice(0, 40).map((s) => ({
      id: String(s.id || '').slice(0, 120),
      category: s.category,
      name: String(s.name || 'Señal').slice(0, 120),
      subtitle: String(s.subtitle || '').slice(0, 140),
      thumb: /^https?:\/\//i.test(String(s.thumb || '')) ? s.thumb : '',
      thumbs: Array.isArray(s.thumbs)
        ? s.thumbs.filter((u) => /^https?:\/\//i.test(String(u || ''))).slice(0, 3)
        : undefined,
      isFav: Boolean(s.isFav),
      route: String(s.route || '/misenal1').slice(0, 500),
      shareUrl: String(s.shareUrl || '').slice(0, 1200)
    }));

    const rawAvatar = String(snapshot.avatarUrl || '').trim();
    const safeAvatar =
      /^https?:\/\//i.test(rawAvatar) || (rawAvatar.startsWith('data:image/') && rawAvatar.length <= 90000)
        ? rawAvatar
        : '';
    const rawCover = String(snapshot.coverUrl || '').trim();
    const safeCover = /^https?:\/\//i.test(rawCover) ? rawCover : '';

    const payload: CloudPublicProfileSnapshot = {
      v: 1,
      bio: snapshot.bio ? String(snapshot.bio).slice(0, 200) : '',
      avatarUrl: safeAvatar,
      coverUrl: safeCover,
      mood: snapshot.mood
        ? {
            kind: snapshot.mood.kind,
            text: String(snapshot.mood.text || '').slice(0, 140),
            url: snapshot.mood.url && /^https?:\/\//i.test(snapshot.mood.url) ? snapshot.mood.url : undefined,
            thumbnailUrl:
              snapshot.mood.thumbnailUrl && /^https?:\/\//i.test(snapshot.mood.thumbnailUrl)
                ? snapshot.mood.thumbnailUrl
                : undefined
          }
        : null,
      pinnedSignalId: snapshot.pinnedSignalId || null,
      signals: cleanSignals,
      updatedAt: new Date().toISOString()
    };

    const serialized = JSON.stringify(payload);
    const { data: existingRows } = await supabase
      .from('signal_stories')
      .select('id')
      .eq('author_user_id', userId)
      .eq('signal_id', PROFILE_META_TOPIC)
      .order('created_at', { ascending: false })
      .limit(1);

    const existingId = Array.isArray(existingRows) && existingRows[0]?.id ? String(existingRows[0].id) : '';
    const { error } = existingId
      ? await supabase
          .from('signal_stories')
          .update({
            media_url: payload.avatarUrl || null,
            caption: serialized,
            is_permanent: true
          })
          .eq('id', existingId)
          .eq('author_user_id', userId)
      : await supabase.from('signal_stories').insert({
          author_user_id: userId,
          author_name: 'Perfil YOUAPP',
          signal_id: PROFILE_META_TOPIC,
          signal_name: PROFILE_META_TOPIC,
          media_type: 'text',
          media_url: payload.avatarUrl || null,
          caption: serialized,
          is_permanent: true
        });
    if (error) {
      console.warn('[PublicProfileSync] Snapshot save failed:', error.message);
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err: any) {
    console.warn('[PublicProfileSync] Snapshot upsert exception:', err);
    return { ok: false, error: err?.message || 'Error de red' };
  }
}

/**
 * Loads a public user profile (avatar, cover, bio, mood, pinned signal, signals, channels)
 * from Supabase using public read access so any visitor or logged-in user can view it.
 */
export async function loadPublicProfileFromCloud(
  targetUid: string,
  targetUsername: string
): Promise<LoadedExternalProfile> {
  const base = String(supabaseUrl || '').trim().replace(/\/+$/, '');
  const headers = {
    apikey: supabaseAnonKey,
    Authorization: `Bearer ${supabaseAnonKey}`,
    Accept: 'application/json'
  };

  let resolvedId = String(targetUid || '').trim();
  let resolvedName = String(targetUsername || '').trim();

  if (!resolvedId && resolvedName) {
    const pr = await fetch(
      `${base}/rest/v1/profiles?select=id,username&username=ilike.${encodeURIComponent(resolvedName)}&limit=1`,
      { headers }
    );
    const rows = pr.ok ? await pr.json() : [];
    if (Array.isArray(rows) && rows[0]) {
      resolvedId = String(rows[0].id);
      resolvedName = String(rows[0].username || resolvedName).trim();
    }
  } else if (resolvedId && !resolvedName) {
    const pr = await fetch(
      `${base}/rest/v1/profiles?select=id,username&id=eq.${encodeURIComponent(resolvedId)}&limit=1`,
      { headers }
    );
    const rows = pr.ok ? await pr.json() : [];
    if (Array.isArray(rows) && rows[0]) {
      resolvedName = String(rows[0].username || 'Usuario').trim();
    }
  }

  if (!resolvedId) {
    return {
      id: '',
      username: resolvedName || 'Usuario',
      signals: [],
      channels: [],
      loading: false
    };
  }

  const [chRes, sigRes, metaRes] = await Promise.all([
    fetch(
      `${base}/rest/v1/channels?select=id,name,slug,category&is_public=eq.true&user_id=eq.${encodeURIComponent(resolvedId)}&limit=20`,
      { headers }
    ),
    fetch(
      `${base}/rest/v1/custom_signals?select=id,client_signal_id,name,prompt,main_topic&user_id=eq.${encodeURIComponent(resolvedId)}&visibility=eq.public&limit=40`,
      { headers }
    ),
    fetch(
      `${base}/rest/v1/signal_stories?select=id,caption,media_url,created_at&author_user_id=eq.${encodeURIComponent(resolvedId)}&signal_id=eq.${encodeURIComponent(PROFILE_META_TOPIC)}&order=created_at.desc&limit=1`,
      { headers }
    )
  ]);

  const chRows = chRes.ok ? await chRes.json() : [];
  const sigRows = sigRes.ok ? await sigRes.json() : [];
  const metaRows = metaRes.ok ? await metaRes.json() : [];

  let snapshot: CloudPublicProfileSnapshot | null = null;
  if (Array.isArray(metaRows) && metaRows[0]?.caption) {
    try {
      const parsed = JSON.parse(String(metaRows[0].caption));
      if (parsed && typeof parsed === 'object') {
        snapshot = parsed as CloudPublicProfileSnapshot;
      }
    } catch {
      // ignore malformed json
    }
  }
  const realSignalRows: any[] = [];
  for (const row of Array.isArray(sigRows) ? sigRows : []) {
    if (row?.main_topic === PROFILE_META_TOPIC || row?.name === PROFILE_META_TOPIC) {
      if (!snapshot) {
        try {
          const parsed = JSON.parse(String(row.prompt || '{}'));
          if (parsed && typeof parsed === 'object') {
            snapshot = parsed as CloudPublicProfileSnapshot;
          }
        } catch {
          // ignore malformed json
        }
      }
    } else {
      realSignalRows.push(row);
    }
  }

  // Cargar items de señales públicas reales (usando la columna correcta `provider_content_id`)
  const sigDbIds = realSignalRows.map((s) => String(s.id)).filter(Boolean);
  const itemsBySignal = new Map<string, { videoIds: string[]; firstThumb?: string }>();
  if (sigDbIds.length > 0) {
    try {
      const itRes = await fetch(
        `${base}/rest/v1/signal_schedule_items?select=signal_id,provider_content_id,thumbnail_url,position&signal_id=in.(${sigDbIds.join(',')})&order=position.asc&limit=100`,
        { headers }
      );
      const itRows = itRes.ok ? await itRes.json() : [];
      for (const it of Array.isArray(itRows) ? itRows : []) {
        const sid = String(it?.signal_id || '');
        const vid = String(it?.provider_content_id || '').trim();
        if (!sid) continue;
        const entry = itemsBySignal.get(sid) || { videoIds: [] };
        if (/^[A-Za-z0-9_-]{11}$/.test(vid) && !entry.videoIds.includes(vid)) {
          entry.videoIds.push(vid);
        }
        if (!entry.firstThumb && it?.thumbnail_url && /^https?:\/\//i.test(String(it.thumbnail_url))) {
          entry.firstThumb = String(it.thumbnail_url);
        }
        itemsBySignal.set(sid, entry);
      }
    } catch {
      // noop
    }
  }

  const mergedSignals: CloudProfileSignalCard[] = [];
  const seenIds = new Set<string>();

  // 1. Señales del snapshot sincronizado del perfil (exactas a "Ver como visitante")
  if (Array.isArray(snapshot?.signals)) {
    for (const s of snapshot.signals) {
      if (!s?.id || seenIds.has(s.id)) continue;
      seenIds.add(s.id);
      mergedSignals.push(s);
    }
  }

  // 2. Cualquier señal pública en custom_signals que no esté en el snapshot
  for (const row of realSignalRows) {
    const sigId = String(row.client_signal_id || row.id);
    if (!sigId || seenIds.has(sigId)) continue;
    seenIds.add(sigId);
    const info = itemsBySignal.get(String(row.id)) || { videoIds: [] };
    const vids = info.videoIds.slice(0, 12);
    const thumb =
      info.firstThumb || (vids[0] ? `https://i.ytimg.com/vi/${vids[0]}/hqdefault.jpg` : '');
    const idsPart = vids.length ? `&ids=${encodeURIComponent(vids.join(','))}` : '';
    const playRoute = `/misenal1?signal=${encodeURIComponent(sigId)}&sharedSignal=1${idsPart}&name=${encodeURIComponent(String(row.name || 'Señal'))}&autoplay=1`;
    mergedSignals.push({
      id: sigId,
      category: /m[uú]sica|rock|jazz|tango|folklore|pop|radio|joya|diamante|oro|platino/i.test(String(row.name || ''))
        ? 'musica'
        : 'tv',
      name: String(row.name || 'Señal'),
      subtitle: row.main_topic || (vids.length ? `${vids.length} videos` : 'Señal pública'),
      thumb,
      thumbs: vids.slice(0, 3).map((v) => `https://i.ytimg.com/vi/${v}/hqdefault.jpg`),
      route: playRoute,
      shareUrl:
        typeof window !== 'undefined' ? `${window.location.origin}${playRoute}` : playRoute
    });
  }

  const fallbackCover = mergedSignals.find((s) => s.thumb)?.thumb || '';

  return {
    id: resolvedId,
    username: resolvedName || 'Usuario',
    avatarUrl: snapshot?.avatarUrl || undefined,
    coverUrl: snapshot?.coverUrl || fallbackCover || undefined,
    bio: snapshot?.bio || undefined,
    mood: snapshot?.mood || null,
    pinnedSignalId: snapshot?.pinnedSignalId || null,
    signals: mergedSignals,
    channels: Array.isArray(chRows)
      ? chRows.map((c: any) => ({
          id: String(c.id),
          name: String(c.name || 'Canal'),
          slug: c.slug || null,
          category: c.category || null
        }))
      : [],
    loading: false
  };
}

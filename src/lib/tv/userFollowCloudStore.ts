import { supabase, supabaseAnonKey, supabaseUrl } from '../supabase';

export const USER_FOLLOW_SIGNAL_ID = '__youapp_user_follow__';
export const SIGNAL_LIKE_EVENT_ID = '__youapp_signal_like__';
export const SIGNAL_COMMENT_EVENT_ID = '__youapp_signal_comment__';
export const FOLLOWED_USERS_KEY = 'youapp_followed_users_v1';
export const USER_FOLLOWS_CHANGED_EVENT = 'youapp:user-follows-changed';

export interface CloudFollowRecord {
  id: string;
  followerId: string;
  followerName: string;
  targetId: string;
  targetName: string;
  createdAt: string;
}

export interface CloudSocialInteraction {
  id: string;
  kind: 'like' | 'comment';
  actorId: string;
  actorName: string;
  targetUserId: string;
  signalId: string;
  signalName: string;
  signalThumb?: string;
  signalRoute?: string;
  commentText?: string;
  createdAt: string;
}

export function readLocalFollowedUserIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(FOLLOWED_USERS_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr.map(String) : []);
  } catch {
    return new Set();
  }
}

export function writeLocalFollowedUserIds(ids: Set<string>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FOLLOWED_USERS_KEY, JSON.stringify(Array.from(ids)));
    window.dispatchEvent(new CustomEvent(USER_FOLLOWS_CHANGED_EVENT));
  } catch {
    // noop
  }
}

function parseFollowRow(row: any): CloudFollowRecord | null {
  if (!row?.id || !row?.author_user_id || !row?.signal_name) return null;
  let parsed: any = {};
  try {
    parsed = row.caption ? JSON.parse(String(row.caption)) : {};
  } catch {
    parsed = {};
  }
  return {
    id: String(row.id),
    followerId: String(parsed.followerId || row.author_user_id),
    followerName: String(parsed.followerName || row.author_name || 'Usuario').trim(),
    targetId: String(parsed.targetId || row.signal_name),
    targetName: String(parsed.targetName || 'Usuario').trim(),
    createdAt: String(parsed.createdAt || row.created_at || new Date().toISOString())
  };
}

export async function followUserInCloud(
  follower: { id: string; name: string },
  target: { id: string; name: string }
): Promise<{ ok: boolean; error?: string }> {
  if (!follower.id || !target.id || follower.id === target.id) {
    return { ok: false, error: 'Usuario inválido' };
  }

  // Actualizar estado local inmediatamente para respuesta instantánea
  const local = readLocalFollowedUserIds();
  local.add(target.id);
  writeLocalFollowedUserIds(local);

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const activeUid = sessionData.session?.user?.id;
    if (!activeUid || activeUid !== follower.id) {
      return { ok: false, error: 'Iniciá sesión para guardar en la nube' };
    }

    const { data: existing } = await supabase
      .from('signal_stories')
      .select('id')
      .eq('author_user_id', follower.id)
      .eq('signal_id', USER_FOLLOW_SIGNAL_ID)
      .eq('signal_name', target.id)
      .limit(1);

    if (Array.isArray(existing) && existing.length > 0) {
      return { ok: true };
    }

    const payload = {
      followerId: follower.id,
      followerName: follower.name.trim() || 'Usuario',
      targetId: target.id,
      targetName: target.name.trim() || 'Usuario',
      createdAt: new Date().toISOString()
    };

    const { error } = await supabase.from('signal_stories').insert({
      author_user_id: follower.id,
      author_name: payload.followerName,
      signal_id: USER_FOLLOW_SIGNAL_ID,
      signal_name: target.id,
      media_type: 'text',
      caption: JSON.stringify(payload),
      is_permanent: true
    });

    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Error de red' };
  }
}

export async function unfollowUserInCloud(
  followerId: string,
  targetId: string
): Promise<{ ok: boolean; error?: string }> {
  if (!followerId || !targetId) return { ok: false, error: 'Usuario inválido' };

  const local = readLocalFollowedUserIds();
  local.delete(targetId);
  writeLocalFollowedUserIds(local);

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const activeUid = sessionData.session?.user?.id;
    if (!activeUid || activeUid !== followerId) {
      return { ok: true };
    }

    const { error } = await supabase
      .from('signal_stories')
      .delete()
      .eq('author_user_id', followerId)
      .eq('signal_id', USER_FOLLOW_SIGNAL_ID)
      .eq('signal_name', targetId);

    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Error de red' };
  }
}

export async function loadUserFollowGraphFromCloud(userId: string): Promise<{
  followers: CloudFollowRecord[];
  following: CloudFollowRecord[];
}> {
  if (!userId || !supabaseUrl || !supabaseAnonKey) {
    return { followers: [], following: [] };
  }
  const base = String(supabaseUrl).trim().replace(/\/+$/, '');
  const headers = {
    apikey: supabaseAnonKey,
    Authorization: `Bearer ${supabaseAnonKey}`,
    Accept: 'application/json'
  };

  try {
    const [followersRes, followingRes] = await Promise.all([
      fetch(
        `${base}/rest/v1/signal_stories?select=id,author_user_id,author_name,signal_name,caption,created_at&signal_id=eq.${encodeURIComponent(USER_FOLLOW_SIGNAL_ID)}&signal_name=eq.${encodeURIComponent(userId)}&order=created_at.desc&limit=50`,
        { headers }
      ),
      fetch(
        `${base}/rest/v1/signal_stories?select=id,author_user_id,author_name,signal_name,caption,created_at&signal_id=eq.${encodeURIComponent(USER_FOLLOW_SIGNAL_ID)}&author_user_id=eq.${encodeURIComponent(userId)}&order=created_at.desc&limit=50`,
        { headers }
      )
    ]);

    const rawFollowers = followersRes.ok ? await followersRes.json() : [];
    const rawFollowing = followingRes.ok ? await followingRes.json() : [];

    const dedupeBy = (rows: any[], keyFn: (r: CloudFollowRecord) => string): CloudFollowRecord[] => {
      const seen = new Set<string>();
      const out: CloudFollowRecord[] = [];
      for (const raw of Array.isArray(rows) ? rows : []) {
        const rec = parseFollowRow(raw);
        if (!rec) continue;
        const k = keyFn(rec);
        if (seen.has(k)) continue;
        seen.add(k);
        out.push(rec);
      }
      return out;
    };

    const followers = dedupeBy(rawFollowers, (r) => r.followerId);
    const following = dedupeBy(rawFollowing, (r) => r.targetId);
    return { followers, following };
  } catch {
    return { followers: [], following: [] };
  }
}

function parseInteractionRow(row: any, kind: 'like' | 'comment'): CloudSocialInteraction | null {
  if (!row?.id || !row?.author_user_id || !row?.signal_name) return null;
  let parsed: any = {};
  try {
    parsed = row.caption ? JSON.parse(String(row.caption)) : {};
  } catch {
    parsed = {};
  }
  return {
    id: String(row.id),
    kind,
    actorId: String(parsed.actorId || row.author_user_id),
    actorName: String(parsed.actorName || row.author_name || 'Usuario').trim(),
    targetUserId: String(parsed.targetUserId || row.signal_name),
    signalId: String(parsed.signalId || ''),
    signalName: String(parsed.signalName || 'Mi Señal'),
    signalThumb: parsed.signalThumb || undefined,
    signalRoute: parsed.signalRoute || undefined,
    commentText: parsed.commentText || undefined,
    createdAt: String(parsed.createdAt || row.created_at || new Date().toISOString())
  };
}

export async function toggleSignalLikeInCloud(
  actor: { id: string; name: string },
  targetUserId: string,
  signal: { id: string; name: string; thumb?: string; route?: string },
  liked: boolean
): Promise<{ ok: boolean }> {
  if (!actor.id || !targetUserId || !signal.id) return { ok: false };
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const activeUid = sessionData.session?.user?.id;
    if (!activeUid || activeUid !== actor.id) return { ok: false };

    const { data: existingRows } = await supabase
      .from('signal_stories')
      .select('id, caption')
      .eq('author_user_id', actor.id)
      .eq('signal_id', SIGNAL_LIKE_EVENT_ID)
      .eq('signal_name', targetUserId)
      .limit(50);

    const matchIds = (Array.isArray(existingRows) ? existingRows : [])
      .filter((r: any) => {
        try {
          const p = JSON.parse(String(r.caption || '{}'));
          return p?.signalId === signal.id;
        } catch {
          return false;
        }
      })
      .map((r: any) => String(r.id));

    if (!liked) {
      if (matchIds.length > 0) {
        await supabase.from('signal_stories').delete().in('id', matchIds);
      }
      return { ok: true };
    }

    if (matchIds.length > 0) return { ok: true };

    const payload = {
      actorId: actor.id,
      actorName: actor.name.trim() || 'Usuario',
      targetUserId,
      signalId: signal.id,
      signalName: signal.name.slice(0, 120),
      signalThumb: signal.thumb && /^https?:\/\//i.test(signal.thumb) ? signal.thumb : undefined,
      signalRoute: signal.route ? signal.route.slice(0, 400) : undefined,
      createdAt: new Date().toISOString()
    };

    const { error } = await supabase.from('signal_stories').insert({
      author_user_id: actor.id,
      author_name: payload.actorName,
      signal_id: SIGNAL_LIKE_EVENT_ID,
      signal_name: targetUserId,
      media_type: 'text',
      caption: JSON.stringify(payload),
      is_permanent: true
    });
    return { ok: !error };
  } catch {
    return { ok: false };
  }
}

export async function addSignalCommentInCloud(
  actor: { id: string; name: string },
  targetUserId: string,
  signal: { id: string; name: string; thumb?: string; route?: string },
  commentText: string
): Promise<{ ok: boolean }> {
  const clean = commentText.trim().slice(0, 320);
  if (!actor.id || !targetUserId || !signal.id || !clean) return { ok: false };
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const activeUid = sessionData.session?.user?.id;
    if (!activeUid || activeUid !== actor.id) return { ok: false };

    const payload = {
      actorId: actor.id,
      actorName: actor.name.trim() || 'Usuario',
      targetUserId,
      signalId: signal.id,
      signalName: signal.name.slice(0, 120),
      signalThumb: signal.thumb && /^https?:\/\//i.test(signal.thumb) ? signal.thumb : undefined,
      signalRoute: signal.route ? signal.route.slice(0, 400) : undefined,
      commentText: clean,
      createdAt: new Date().toISOString()
    };

    const { error } = await supabase.from('signal_stories').insert({
      author_user_id: actor.id,
      author_name: payload.actorName,
      signal_id: SIGNAL_COMMENT_EVENT_ID,
      signal_name: targetUserId,
      media_type: 'text',
      caption: JSON.stringify(payload),
      is_permanent: true
    });
    return { ok: !error };
  } catch {
    return { ok: false };
  }
}

export async function loadSocialInteractionsForUser(
  targetUserId: string
): Promise<CloudSocialInteraction[]> {
  if (!targetUserId || !supabaseUrl || !supabaseAnonKey) return [];
  const base = String(supabaseUrl).trim().replace(/\/+$/, '');
  const headers = {
    apikey: supabaseAnonKey,
    Authorization: `Bearer ${supabaseAnonKey}`,
    Accept: 'application/json'
  };
  try {
    const [likesRes, commentsRes] = await Promise.all([
      fetch(
        `${base}/rest/v1/signal_stories?select=id,author_user_id,author_name,signal_name,caption,created_at&signal_id=eq.${encodeURIComponent(SIGNAL_LIKE_EVENT_ID)}&signal_name=eq.${encodeURIComponent(targetUserId)}&order=created_at.desc&limit=60`,
        { headers }
      ),
      fetch(
        `${base}/rest/v1/signal_stories?select=id,author_user_id,author_name,signal_name,caption,created_at&signal_id=eq.${encodeURIComponent(SIGNAL_COMMENT_EVENT_ID)}&signal_name=eq.${encodeURIComponent(targetUserId)}&order=created_at.desc&limit=60`,
        { headers }
      )
    ]);
    const rawLikes = likesRes.ok ? await likesRes.json() : [];
    const rawComments = commentsRes.ok ? await commentsRes.json() : [];
    const out: CloudSocialInteraction[] = [];
    for (const r of Array.isArray(rawLikes) ? rawLikes : []) {
      const parsed = parseInteractionRow(r, 'like');
      if (parsed) out.push(parsed);
    }
    for (const r of Array.isArray(rawComments) ? rawComments : []) {
      const parsed = parseInteractionRow(r, 'comment');
      if (parsed) out.push(parsed);
    }
    return out.sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));
  } catch {
    return [];
  }
}

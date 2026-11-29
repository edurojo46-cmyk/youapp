// ============================================================================
// ATLAS AUDIENCE BRIDGE V1 — Medición real de procedencia y conversión (US$ 0)
// - Etiqueta enlaces por red (?src=instagram|tiktok|youtube|facebook|x|whatsapp)
// - Registra visitas y seguidores nuevos reales sin inflar ni inventar métricas.
// ============================================================================

const STORAGE_KEY = 'youapp_audience_bridge_v1';

export type AudienceSourceKey =
  | 'instagram'
  | 'tiktok'
  | 'youtube'
  | 'facebook'
  | 'x'
  | 'whatsapp'
  | 'repetidora'
  | 'direct';

export const AUDIENCE_SOURCES: { key: AudienceSourceKey; label: string }[] = [
  { key: 'instagram', label: 'Instagram' },
  { key: 'tiktok', label: 'TikTok' },
  { key: 'youtube', label: 'YouTube' },
  { key: 'facebook', label: 'Facebook' },
  { key: 'x', label: 'X (Twitter)' },
  { key: 'whatsapp', label: 'WhatsApp' },
  { key: 'repetidora', label: 'Repetidoras' },
  { key: 'direct', label: 'Enlaces compartidos' }
];

export interface SourceStats {
  visits: number;
  follows: number;
}

export interface ReferrerSignalStats {
  fromSignalId: string;
  fromSignalName?: string;
  visits: number;
  follows: number;
  returns?: number;
  lastVisitDay?: string;
  lastAt: string;
}

export interface CreatorYtSubClickStats {
  channelKey: string;
  channelName: string;
  clicks: number;
  lastAt: string;
}

export interface CreatorPlaybackContributionStats {
  channelKey: string;
  channelName: string;
  plays: number;
  watchedSec: number;
  lastAt: string;
}

export interface SignalBridgeRecord {
  bySource: Record<AudienceSourceKey, SourceStats>;
  byReferrerSignal?: Record<string, ReferrerSignalStats>;
  byCreatorYtSub?: Record<string, CreatorYtSubClickStats>;
  byCreatorPlayback?: Record<string, CreatorPlaybackContributionStats>;
  returns: number;
  lastVisitDay?: string;
  updatedAt: string;
}

export function normalizeAudienceSource(raw: string | null | undefined): AudienceSourceKey {
  const clean = (raw || '').trim().toLowerCase();
  if (
    clean === 'instagram' ||
    clean === 'tiktok' ||
    clean === 'youtube' ||
    clean === 'facebook' ||
    clean === 'x' ||
    clean === 'whatsapp' ||
    clean === 'repetidora'
  ) {
    return clean;
  }
  return 'direct';
}

function emptyRecord(): SignalBridgeRecord {
  return {
    bySource: {
      instagram: { visits: 0, follows: 0 },
      tiktok: { visits: 0, follows: 0 },
      youtube: { visits: 0, follows: 0 },
      facebook: { visits: 0, follows: 0 },
      x: { visits: 0, follows: 0 },
      whatsapp: { visits: 0, follows: 0 },
      repetidora: { visits: 0, follows: 0 },
      direct: { visits: 0, follows: 0 }
    },
    returns: 0,
    updatedAt: new Date().toISOString()
  };
}

function readAll(): Record<string, SignalBridgeRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeAll(map: Record<string, SignalBridgeRecord>): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota
  }
}

export function recordBridgeVisit(
  signalId: string,
  rawSource?: string | null,
  fromSignalId?: string | null,
  fromSignalName?: string | null
): void {
  if (typeof window === 'undefined' || !signalId) return;
  const src = normalizeAudienceSource(rawSource);
  const refId = String(fromSignalId || '').trim();
  const sessKey = `youapp_bridge_visit_${signalId}_${src}_${refId || 'none'}`;
  try {
    if (sessionStorage.getItem(sessKey)) return;
    sessionStorage.setItem(sessKey, '1');
  } catch {
    // ignore
  }
  const all = readAll();
  const rec = all[signalId] || emptyRecord();
  const prev = rec.bySource[src] || { visits: 0, follows: 0 };
  rec.bySource[src] = { ...prev, visits: prev.visits + 1 };
  const today = new Date().toISOString().slice(0, 10);
  if (refId && refId !== signalId) {
    const byRef = rec.byReferrerSignal || {};
    const prevRef = byRef[refId] || {
      fromSignalId: refId,
      fromSignalName: fromSignalName || undefined,
      visits: 0,
      follows: 0,
      returns: 0,
      lastAt: new Date().toISOString()
    };
    const isReturnVisit = Boolean(prevRef.lastVisitDay && prevRef.lastVisitDay !== today);
    byRef[refId] = {
      ...prevRef,
      fromSignalName: fromSignalName || prevRef.fromSignalName,
      visits: prevRef.visits + 1,
      returns: (prevRef.returns || 0) + (isReturnVisit ? 1 : 0),
      lastVisitDay: today,
      lastAt: new Date().toISOString()
    };
    rec.byReferrerSignal = byRef;
  }
  if (rec.lastVisitDay && rec.lastVisitDay !== today) {
    rec.returns = (rec.returns || 0) + 1;
  }
  rec.lastVisitDay = today;
  rec.updatedAt = new Date().toISOString();
  all[signalId] = rec;
  writeAll(all);
}

export function recordBridgeFollow(
  signalId: string,
  rawSource?: string | null,
  fromSignalId?: string | null,
  fromSignalName?: string | null
): void {
  if (typeof window === 'undefined' || !signalId) return;
  const src = normalizeAudienceSource(rawSource);
  const refId = String(fromSignalId || '').trim();
  const sessKey = `youapp_bridge_follow_${signalId}_${src}_${refId || 'none'}`;
  try {
    if (sessionStorage.getItem(sessKey)) return;
    sessionStorage.setItem(sessKey, '1');
  } catch {
    // ignore
  }
  const all = readAll();
  const rec = all[signalId] || emptyRecord();
  const prev = rec.bySource[src] || { visits: 0, follows: 0 };
  rec.bySource[src] = {
    visits: Math.max(prev.visits, prev.follows + 1),
    follows: prev.follows + 1
  };
  if (refId && refId !== signalId) {
    const byRef = rec.byReferrerSignal || {};
    const prevRef = byRef[refId] || {
      fromSignalId: refId,
      fromSignalName: fromSignalName || undefined,
      visits: 0,
      follows: 0,
      lastAt: new Date().toISOString()
    };
    byRef[refId] = {
      ...prevRef,
      fromSignalName: fromSignalName || prevRef.fromSignalName,
      visits: Math.max(prevRef.visits, prevRef.follows + 1),
      follows: prevRef.follows + 1,
      lastAt: new Date().toISOString()
    };
    rec.byReferrerSignal = byRef;
  }
  rec.updatedAt = new Date().toISOString();
  all[signalId] = rec;
  writeAll(all);
}

export function readRepeaterAttribution(signalId?: string | null): ReferrerSignalStats[] {
  const all = readAll();
  const merged: Record<string, ReferrerSignalStats> = {};
  const records = signalId ? (all[signalId] ? [all[signalId]] : []) : Object.values(all);
  for (const rec of records) {
    const byRef = rec?.byReferrerSignal || {};
    for (const [refId, st] of Object.entries(byRef)) {
      const prev = merged[refId];
      if (!prev) {
        merged[refId] = { ...st };
      } else {
        merged[refId] = {
          fromSignalId: refId,
          fromSignalName: st.fromSignalName || prev.fromSignalName,
          visits: prev.visits + st.visits,
          follows: prev.follows + st.follows,
          returns: (prev.returns || 0) + (st.returns || 0),
          lastVisitDay: st.lastVisitDay || prev.lastVisitDay,
          lastAt: st.lastAt > prev.lastAt ? st.lastAt : prev.lastAt
        };
      }
    }
  }
  return Object.values(merged).sort((a, b) => b.follows - a.follows || b.visits - a.visits);
}

export function recordYouTubeSubscribeClick(
  signalId: string,
  channelKey: string,
  channelName: string
): void {
  if (typeof window === 'undefined' || !signalId) return;
  const cleanKey = String(channelKey || channelName || '').trim().toLowerCase();
  if (!cleanKey) return;
  const all = readAll();
  const rec = all[signalId] || emptyRecord();
  const map = rec.byCreatorYtSub || {};
  const prev = map[cleanKey] || {
    channelKey: cleanKey,
    channelName: channelName || cleanKey,
    clicks: 0,
    lastAt: new Date().toISOString()
  };
  map[cleanKey] = {
    channelKey: cleanKey,
    channelName: channelName || prev.channelName,
    clicks: prev.clicks + 1,
    lastAt: new Date().toISOString()
  };
  rec.byCreatorYtSub = map;
  rec.updatedAt = new Date().toISOString();
  all[signalId] = rec;
  writeAll(all);
}

export function readYouTubeSubscribeClicks(signalId?: string | null): CreatorYtSubClickStats[] {
  const all = readAll();
  const merged: Record<string, CreatorYtSubClickStats> = {};
  const records = signalId ? (all[signalId] ? [all[signalId]] : []) : Object.values(all);
  for (const rec of records) {
    const byCreator = rec?.byCreatorYtSub || {};
    for (const [k, st] of Object.entries(byCreator)) {
      const prev = merged[k];
      if (!prev) {
        merged[k] = { ...st };
      } else {
        merged[k] = {
          channelKey: k,
          channelName: st.channelName || prev.channelName,
          clicks: prev.clicks + st.clicks,
          lastAt: st.lastAt > prev.lastAt ? st.lastAt : prev.lastAt
        };
      }
    }
  }
  return Object.values(merged).sort((a, b) => b.clicks - a.clicks);
}

/**
 * Registra 1 reproducción iniciada real para un creador (deduplicada por sesión y video).
 */
export function recordCreatorPlayStart(
  signalId: string,
  channelKey: string,
  channelName: string,
  videoId: string
): void {
  if (typeof window === 'undefined' || !signalId || !videoId) return;
  const cleanKey = String(channelKey || channelName || '').trim().toLowerCase();
  if (!cleanKey) return;
  const sessKey = `youapp_creator_play_${signalId}_${videoId}`;
  try {
    if (sessionStorage.getItem(sessKey)) return;
    sessionStorage.setItem(sessKey, '1');
  } catch {
    // ignore
  }
  const all = readAll();
  const rec = all[signalId] || emptyRecord();
  const map = rec.byCreatorPlayback || {};
  const prev = map[cleanKey] || {
    channelKey: cleanKey,
    channelName: channelName || cleanKey,
    plays: 0,
    watchedSec: 0,
    lastAt: new Date().toISOString()
  };
  map[cleanKey] = {
    channelKey: cleanKey,
    channelName: channelName || prev.channelName,
    plays: prev.plays + 1,
    watchedSec: prev.watchedSec,
    lastAt: new Date().toISOString()
  };
  rec.byCreatorPlayback = map;
  rec.updatedAt = new Date().toISOString();
  all[signalId] = rec;
  writeAll(all);
}

/**
 * Suma segundos reales de reproducción activa aportados a un creador (1..60s por pulso).
 */
export function recordCreatorWatchTime(
  signalId: string,
  channelKey: string,
  channelName: string,
  deltaSec: number
): void {
  if (typeof window === 'undefined' || !signalId) return;
  const sec = Math.round(Number(deltaSec) || 0);
  if (sec <= 0 || sec > 60) return;
  const cleanKey = String(channelKey || channelName || '').trim().toLowerCase();
  if (!cleanKey) return;
  const all = readAll();
  const rec = all[signalId] || emptyRecord();
  const map = rec.byCreatorPlayback || {};
  const prev = map[cleanKey] || {
    channelKey: cleanKey,
    channelName: channelName || cleanKey,
    plays: 1,
    watchedSec: 0,
    lastAt: new Date().toISOString()
  };
  map[cleanKey] = {
    channelKey: cleanKey,
    channelName: channelName || prev.channelName,
    plays: Math.max(1, prev.plays),
    watchedSec: prev.watchedSec + sec,
    lastAt: new Date().toISOString()
  };
  rec.byCreatorPlayback = map;
  rec.updatedAt = new Date().toISOString();
  all[signalId] = rec;
  writeAll(all);
}

export function readCreatorPlaybackContribution(
  signalId?: string | null
): CreatorPlaybackContributionStats[] {
  const all = readAll();
  const merged: Record<string, CreatorPlaybackContributionStats> = {};
  const records = signalId ? (all[signalId] ? [all[signalId]] : []) : Object.values(all);
  for (const rec of records) {
    const byCreator = rec?.byCreatorPlayback || {};
    for (const [k, st] of Object.entries(byCreator)) {
      const prev = merged[k];
      if (!prev) {
        merged[k] = { ...st };
      } else {
        merged[k] = {
          channelKey: k,
          channelName: st.channelName || prev.channelName,
          plays: prev.plays + st.plays,
          watchedSec: prev.watchedSec + st.watchedSec,
          lastAt: st.lastAt > prev.lastAt ? st.lastAt : prev.lastAt
        };
      }
    }
  }
  return Object.values(merged).sort((a, b) => b.watchedSec - a.watchedSec || b.plays - a.plays);
}

export function readBridgeMetrics(signalId: string): {
  totalVisits: number;
  totalFollows: number;
  totalReturns: number;
  conversionPct: number | null;
  maxSourceVisits: number;
  sources: { key: AudienceSourceKey; label: string; visits: number; follows: number }[];
} {
  const all = readAll();
  const rec = all[signalId] || emptyRecord();
  let totalVisits = 0;
  let totalFollows = 0;
  let maxSourceVisits = 0;

  const sources = AUDIENCE_SOURCES.map((s) => {
    const st = rec.bySource?.[s.key] || { visits: 0, follows: 0 };
    totalVisits += st.visits;
    totalFollows += st.follows;
    if (st.visits > maxSourceVisits) maxSourceVisits = st.visits;
    return { key: s.key, label: s.label, visits: st.visits, follows: st.follows };
  });

  const conversionPct =
    totalVisits > 0 ? Math.min(100, Math.round((totalFollows / totalVisits) * 100)) : null;

  return {
    totalVisits,
    totalFollows,
    totalReturns: rec.returns || 0,
    conversionPct,
    maxSourceVisits,
    sources
  };
}

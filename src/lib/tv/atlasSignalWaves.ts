/**
 * ATLAS SIGNAL WAVES V1 — «Lanzar tu Onda» + «Mi Onda» (100 % Real · US$ 0)
 *
 * Mide con enlaces identificables (?onda=w-xxxxxx) cuántas Visitas, Compartidos
 * (realizados desde YOUAPP) y Seguidores reales genera cada Onda lanzada por el usuario.
 * Usa REST público con `supabaseAnonKey` + RPC atómico para evitar bloqueos por JWT vencido.
 */
import { supabaseAnonKey, supabaseUrl } from '../supabase';

export interface SignalWaveRow {
  wave_id: string;
  signal_id: string;
  signal_name: string;
  creator_name: string;
  owner_key: string;
  mode: 'share' | 'live';
  visits_count: number;
  shares_count: number;
  followers_count: number;
  created_at: string;
  last_activity_at: string;
}

export interface SignalWaveSummary {
  totalWaves: number;
  totalVisits: number;
  totalShares: number;
  totalFollowers: number;
  waves: SignalWaveRow[];
}

const LOCAL_OWNER_KEY_STORAGE = 'youapp_wave_owner_key_v1';

function generateWaveId(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let out = 'w-';
  for (let i = 0; i < 6; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function getWaveOwnerKey(userId?: string | null): string {
  const cleanUid = String(userId || '').trim();
  if (cleanUid) return `u:${cleanUid}`;
  try {
    const existing = localStorage.getItem(LOCAL_OWNER_KEY_STORAGE);
    if (existing) return existing;
    const fresh = `d:${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    localStorage.setItem(LOCAL_OWNER_KEY_STORAGE, fresh);
    return fresh;
  } catch {
    return 'd:anon';
  }
}

export function getAllWaveOwnerKeys(userId?: string | null): string[] {
  const keys = new Set<string>();
  const cleanUid = String(userId || '').trim();
  if (cleanUid) keys.add(`u:${cleanUid}`);
  try {
    const localKey = localStorage.getItem(LOCAL_OWNER_KEY_STORAGE);
    if (localKey) keys.add(localKey);
  } catch {
    // ignore
  }
  return Array.from(keys);
}

export async function createSignalWave(params: {
  signalId: string;
  signalName: string;
  creatorName?: string;
  userId?: string | null;
  mode?: 'share' | 'live';
}): Promise<string | null> {
  const waveId = generateWaveId();
  const ownerKey = getWaveOwnerKey(params.userId);
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/atlas_signal_waves`, {
      method: 'POST',
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${supabaseAnonKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal'
      },
      body: JSON.stringify({
        wave_id: waveId,
        signal_id: String(params.signalId || 'mi-senal').slice(0, 120),
        signal_name: String(params.signalName || 'Mi Señal YOUAPP').slice(0, 80),
        creator_name: String(params.creatorName || 'Creador YOUAPP').slice(0, 50),
        owner_key: ownerKey,
        mode: params.mode === 'live' ? 'live' : 'share'
      })
    });
    if (!res.ok) return null;
    return waveId;
  } catch {
    return null;
  }
}

export async function recordWaveMetric(
  waveId: string | null | undefined,
  metric: 'visit' | 'share' | 'follow'
): Promise<void> {
  const cleanId = String(waveId || '').trim();
  if (!/^w-[a-z0-9]{4,16}$/i.test(cleanId)) return;

  // Deduplicar visitas y follows dentro de la misma sesión para conteos 100 % honestos
  if (metric === 'visit' || metric === 'follow') {
    const dedupeKey = `youapp_wave_${metric}_${cleanId}`;
    try {
      if (sessionStorage.getItem(dedupeKey) === '1') return;
      sessionStorage.setItem(dedupeKey, '1');
    } catch {
      // ignore
    }
  }

  try {
    await fetch(`${supabaseUrl}/rest/v1/rpc/increment_atlas_signal_wave`, {
      method: 'POST',
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${supabaseAnonKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        p_wave_id: cleanId,
        p_metric: metric
      })
    });
  } catch {
    // non-blocking
  }
}

export function appendWaveParamToUrl(rawUrl: string, waveId: string): string {
  if (!waveId) return rawUrl;
  try {
    const u = new URL(rawUrl, typeof window !== 'undefined' ? window.location.origin : 'https://youapptv.com');
    u.searchParams.set('onda', waveId);
    return u.toString().replace(/%2C/gi, ',');
  } catch {
    const sep = rawUrl.includes('?') ? '&' : '?';
    return `${rawUrl}${sep}onda=${encodeURIComponent(waveId)}`;
  }
}

function summarizeWaves(rows: SignalWaveRow[]): SignalWaveSummary {
  let totalVisits = 0;
  let totalShares = 0;
  let totalFollowers = 0;
  for (const r of rows) {
    totalVisits += Number(r.visits_count || 0);
    totalShares += Number(r.shares_count || 0);
    totalFollowers += Number(r.followers_count || 0);
  }
  return {
    totalWaves: rows.length,
    totalVisits,
    totalShares,
    totalFollowers,
    waves: rows
  };
}

export async function fetchMySignalWaves(userId?: string | null): Promise<SignalWaveSummary> {
  const keys = getAllWaveOwnerKeys(userId);
  if (keys.length === 0) {
    return { totalWaves: 0, totalVisits: 0, totalShares: 0, totalFollowers: 0, waves: [] };
  }
  try {
    const inList = keys.map((k) => `"${k.replace(/"/g, '')}"`).join(',');
    const res = await fetch(
      `${supabaseUrl}/rest/v1/atlas_signal_waves?owner_key=in.(${encodeURIComponent(
        inList
      )})&order=last_activity_at.desc&limit=30`,
      {
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`
        }
      }
    );
    if (!res.ok) return { totalWaves: 0, totalVisits: 0, totalShares: 0, totalFollowers: 0, waves: [] };
    const rows = (await res.json()) as SignalWaveRow[];
    return summarizeWaves(Array.isArray(rows) ? rows : []);
  } catch {
    return { totalWaves: 0, totalVisits: 0, totalShares: 0, totalFollowers: 0, waves: [] };
  }
}

export async function fetchWavesForSignal(signalId: string): Promise<SignalWaveSummary> {
  const cleanId = String(signalId || '').trim();
  if (!cleanId) {
    return { totalWaves: 0, totalVisits: 0, totalShares: 0, totalFollowers: 0, waves: [] };
  }
  try {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/atlas_signal_waves?signal_id=eq.${encodeURIComponent(
        cleanId
      )}&order=last_activity_at.desc&limit=20`,
      {
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`
        }
      }
    );
    if (!res.ok) return { totalWaves: 0, totalVisits: 0, totalShares: 0, totalFollowers: 0, waves: [] };
    const rows = (await res.json()) as SignalWaveRow[];
    return summarizeWaves(Array.isArray(rows) ? rows : []);
  } catch {
    return { totalWaves: 0, totalVisits: 0, totalShares: 0, totalFollowers: 0, waves: [] };
  }
}

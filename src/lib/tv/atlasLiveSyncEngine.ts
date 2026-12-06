/**
 * ATLAS LIVE SYNC ENGINE V2 — Emisora en Sincronía Real + Reloj Virtual 24/7 + Radar GEO (100 % US$ 0)
 *
 * Usa Supabase Realtime (Broadcast + Presence) + tabla efímera `atlas_live_stations`:
 * - Cuando el Director está conectado, sus cambios de video/segundo se transmiten en tiempo real.
 * - En modo 24/7 (activado por defecto), si el Director cierra o bloquea el celular,
 *   el Reloj de Emisión Virtual (`started_at` + `schedule_json`) mantiene a todos los oyentes
 *   y al Mapa GEO sincronizados en el mismo video y segundo exacto durante 24 hs sin costo.
 */
import { supabase, supabaseAnonKey, supabaseUrl } from '../supabase';

/**
 * Llamada REST directa a `atlas_live_stations` usando `supabaseAnonKey`.
 * Evita que un JWT de sesión vencido en el celular bloquee con 401 la creación
 * o actualización de salas públicas en vivo (/vivo/:roomId).
 */
export async function liveStationRest(
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  query: string,
  body?: unknown,
  extraHeaders?: Record<string, string>
): Promise<{ ok: boolean; status: number; data: any; errorText?: string }> {
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/atlas_live_stations${query}`, {
      method,
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${supabaseAnonKey}`,
        'Content-Type': 'application/json',
        ...(extraHeaders || {})
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {})
    });
    const text = await res.text();
    let parsed: any = null;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = text;
      }
    }
    return {
      ok: res.ok,
      status: res.status,
      data: parsed,
      errorText: res.ok ? undefined : typeof parsed === 'string' ? parsed : parsed?.message || `HTTP ${res.status}`
    };
  } catch (err: any) {
    return { ok: false, status: 0, data: null, errorText: err?.message || 'Error de red' };
  }
}

export interface ContinuousScheduleItem {
  videoId: string;
  title: string;
  durationSec: number;
}

export interface LiveSyncPayload {
  videoId: string;
  blockIndex: number;
  title: string;
  currentTime: number;
  isPlaying: boolean;
  sentAt: number;
  stationName?: string;
  hostName?: string;
  source?: 'live-host' | 'virtual-247';
}

export interface GeoLiveStationRow {
  room_id: string;
  station_name: string;
  host_name: string;
  city_label: string;
  lat: number | null;
  lng: number | null;
  current_video_id: string;
  current_title: string;
  thumbnail_url: string;
  share_url: string;
  listeners_count: number;
  is_public: boolean;
  is_continuous?: boolean;
  schedule_json?: ContinuousScheduleItem[];
  started_at?: string;
  expires_at?: string;
  last_heartbeat_at: string;
}

export interface HostStationHandle {
  roomId: string;
  broadcast: (state: Omit<LiveSyncPayload, 'sentAt'>) => void;
  setPublicGeo: (
    isPublic: boolean,
    geo?: { cityLabel?: string; lat?: number | null; lng?: number | null; shareUrl?: string }
  ) => void;
  setContinuous: (isContinuous: boolean) => void;
  /** deleteStation=true cuando el Director toca "Detener"; false al cerrar pestaña/celular (sigue 24/7). */
  stop: (deleteStation?: boolean) => Promise<void>;
}

export interface ListenerStationHandle {
  roomId: string;
  requestSyncNow: () => void;
  leave: () => Promise<void>;
}

function randomRoomId(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let out = 'live-';
  for (let i = 0; i < 6; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

/**
 * Redondea coordenadas a ~2 km (2 decimales) para mostrar barrio/ciudad en el Mapa GEO
 * sin exponer jamás la dirección exacta de la persona.
 */
export function roundApproxGeo(
  lat?: number | null,
  lng?: number | null
): { lat: number | null; lng: number | null } {
  if (
    typeof lat !== 'number' ||
    typeof lng !== 'number' ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng)
  ) {
    return { lat: null, lng: null };
  }
  return {
    lat: Math.round(lat * 100) / 100,
    lng: Math.round(lng * 100) / 100
  };
}

function normalizeScheduleItems(items?: ContinuousScheduleItem[]): ContinuousScheduleItem[] {
  if (!Array.isArray(items)) return [];
  const seen = new Set<string>();
  const out: ContinuousScheduleItem[] = [];
  for (const raw of items) {
    const vid = String(raw?.videoId || '').trim();
    if (!/^[A-Za-z0-9_-]{11}$/.test(vid) || seen.has(vid)) continue;
    seen.add(vid);
    const dur = Number(raw?.durationSec || 240);
    out.push({
      videoId: vid,
      title: String(raw?.title || 'En vivo en YOUAPP').slice(0, 90),
      durationSec: Number.isFinite(dur) ? Math.max(30, Math.min(7200, Math.round(dur))) : 240
    });
    if (out.length >= 30) break;
  }
  return out;
}

/**
 * Reloj de Emisión Virtual determinístico (estilo TV real 24/7).
 * Con solo `schedule_json` y `started_at`, todos los dispositivos calculan
 * el mismo video y segundo exacto aunque el celular del Director esté apagado.
 */
export function computeVirtualLivePosition(
  schedule: ContinuousScheduleItem[],
  startedAtIso: string,
  nowMs = Date.now()
): { videoId: string; title: string; blockIndex: number; currentTime: number } | null {
  const items = normalizeScheduleItems(schedule);
  if (items.length === 0) return null;
  const startedMs = Date.parse(startedAtIso || '');
  if (!Number.isFinite(startedMs)) {
    return {
      videoId: items[0].videoId,
      title: items[0].title,
      blockIndex: 0,
      currentTime: 0
    };
  }
  const totalSec = items.reduce((acc, it) => acc + it.durationSec, 0);
  if (totalSec <= 0) return null;
  const elapsedSec = Math.max(0, (nowMs - startedMs) / 1000) % totalSec;
  let cursor = 0;
  for (let i = 0; i < items.length; i += 1) {
    const it = items[i];
    if (elapsedSec < cursor + it.durationSec || i === items.length - 1) {
      return {
        videoId: it.videoId,
        title: it.title,
        blockIndex: i,
        currentTime: Math.max(0, elapsedSec - cursor)
      };
    }
    cursor += it.durationSec;
  }
  return {
    videoId: items[0].videoId,
    title: items[0].title,
    blockIndex: 0,
    currentTime: 0
  };
}

/**
 * Calcula un `started_at` anclado al video y segundo actual del Director para que
 * el Reloj Virtual 24/7 continúe exactamente desde ahí si cierra el celular.
 */
export function computeAlignedStartedAtIso(
  schedule: ContinuousScheduleItem[],
  activeVideoId: string,
  currentTimeSec: number,
  nowMs = Date.now()
): string {
  const items = normalizeScheduleItems(schedule);
  if (items.length === 0) return new Date(nowMs).toISOString();
  const idx = items.findIndex((it) => it.videoId === activeVideoId);
  let offsetBefore = 0;
  if (idx > 0) {
    for (let i = 0; i < idx; i += 1) {
      offsetBefore += items[i].durationSec;
    }
  }
  const safeSec = Math.max(0, Number(currentTimeSec || 0));
  return new Date(nowMs - (offsetBefore + safeSec) * 1000).toISOString();
}

export async function fetchLiveStationByRoomId(roomId: string): Promise<GeoLiveStationRow | null> {
  const cleanId = String(roomId || '').trim();
  if (!cleanId) return null;
  const r = await liveStationRest(
    'GET',
    `?room_id=eq.${encodeURIComponent(cleanId)}&select=*&limit=1`
  );
  if (!r.ok || !Array.isArray(r.data) || r.data.length === 0) return null;
  return r.data[0] as GeoLiveStationRow;
}

export function startHostLiveStation(opts: {
  stationName: string;
  hostName: string;
  isPublicGeo: boolean;
  isContinuous?: boolean;
  scheduleItems?: ContinuousScheduleItem[];
  cityLabel?: string;
  lat?: number | null;
  lng?: number | null;
  shareUrl?: string;
  onListenersChange?: (count: number) => void;
  getLatestState?: () => Omit<LiveSyncPayload, 'sentAt'> | null;
}): HostStationHandle {
  const roomId = randomRoomId();
  const peerId = `host-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  let isPublic = opts.isPublicGeo;
  let isContinuous = opts.isContinuous !== false;
  let scheduleItems = normalizeScheduleItems(opts.scheduleItems);
  let cityLabel = opts.cityLabel || 'Buenos Aires';
  let approx = roundApproxGeo(opts.lat, opts.lng);
  let shareUrl = opts.shareUrl || '';
  let listenersCount = 1;
  let lastDbHeartbeatMs = 0;
  let lastState: Omit<LiveSyncPayload, 'sentAt'> | null = null;
  let anchoredStartedAtIso = new Date().toISOString();

  const channel = supabase.channel(`youapp-live-${roomId}`, {
    config: {
      broadcast: { self: false },
      presence: { key: peerId }
    }
  });

  const pushDbHeartbeat = async (force = false, reanchorClock = false) => {
    if (!isPublic && !isContinuous) return;
    const now = Date.now();
    if (!force && now - lastDbHeartbeatMs < 12000) return;
    lastDbHeartbeatMs = now;
    const st = lastState || opts.getLatestState?.() || null;

    if (st?.videoId && /^[A-Za-z0-9_-]{11}$/.test(st.videoId)) {
      const safeSec = Math.max(0, Number(st.currentTime || 0));
      const existingIdx = scheduleItems.findIndex((it) => it.videoId === st.videoId);
      if (existingIdx === -1) {
        scheduleItems = [
          {
            videoId: st.videoId,
            title: String(st.title || opts.stationName).slice(0, 90),
            durationSec: Math.max(240, Math.ceil(safeSec) + 180)
          },
          ...scheduleItems.slice(0, 29)
        ];
      } else if (scheduleItems[existingIdx].durationSec < Math.ceil(safeSec) + 60) {
        // Evitar que un video largo sin duración real salte al siguiente por defecto de 240s
        scheduleItems = scheduleItems.map((it, i) =>
          i === existingIdx
            ? { ...it, durationSec: Math.min(7200, Math.ceil(safeSec) + 180) }
            : it
        );
      }
    }
    if (reanchorClock && st?.videoId) {
      anchoredStartedAtIso = computeAlignedStartedAtIso(
        scheduleItems,
        st.videoId,
        Number(st.currentTime || 0),
        now
      );
    }

    const expiresAtIso = new Date(now + 24 * 60 * 60 * 1000).toISOString();
    try {
      const { error } = await supabase.from('atlas_live_stations').upsert(
        {
          room_id: roomId,
          station_name: opts.stationName.slice(0, 80),
          host_name: (opts.hostName || 'Director YOUAPP').slice(0, 40),
          city_label: cityLabel.slice(0, 48),
          lat: approx.lat,
          lng: approx.lng,
          current_video_id: st?.videoId || '',
          current_title: (st?.title || opts.stationName).slice(0, 120),
          thumbnail_url: st?.videoId ? `https://i.ytimg.com/vi/${st.videoId}/hqdefault.jpg` : '',
          share_url: shareUrl,
          listeners_count: Math.max(1, listenersCount),
          is_public: isPublic,
          is_continuous: isContinuous,
          schedule_json: scheduleItems,
          started_at: anchoredStartedAtIso,
          expires_at: expiresAtIso,
          last_heartbeat_at: new Date(now).toISOString()
        },
        { onConflict: 'room_id' }
      );
      if (error) {
        console.warn('[LiveSync] atlas_live_stations upsert error:', error.message);
      }
    } catch (err) {
      console.warn('[LiveSync] atlas_live_stations upsert exception:', err);
    }
  };

  // Persistir inmediatamente al iniciar (sin esperar al callback de subscribe Realtime)
  if (isPublic || isContinuous) {
    void pushDbHeartbeat(true, true);
  }

  channel
    .on('presence', { event: 'sync' }, () => {
      try {
        const state = channel.presenceState();
        const count = Math.max(1, Object.keys(state || {}).length);
        listenersCount = count;
        opts.onListenersChange?.(count);
      } catch {
        // ignore
      }
    })
    .on('broadcast', { event: 'request_sync' }, () => {
      const latest = opts.getLatestState?.() || lastState;
      if (latest) {
        void channel.send({
          type: 'broadcast',
          event: 'sync_state',
          payload: {
            ...latest,
            stationName: opts.stationName,
            hostName: opts.hostName,
            source: 'live-host',
            sentAt: Date.now()
          }
        });
      }
    })
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await channel.track({ role: 'host', joinedAt: Date.now() });
        if (isPublic || isContinuous) void pushDbHeartbeat(true, true);
      }
    });

  const heartbeatTimer = window.setInterval(() => {
    const latest = opts.getLatestState?.() || lastState;
    if (latest) {
      void channel.send({
        type: 'broadcast',
        event: 'sync_state',
        payload: {
          ...latest,
          stationName: opts.stationName,
          hostName: opts.hostName,
          source: 'live-host',
          sentAt: Date.now()
        }
      });
    }
    if (isPublic || isContinuous) void pushDbHeartbeat(false, false);
  }, 3000);

  return {
    roomId,
    broadcast: (state) => {
      const changedVideo = Boolean(lastState?.videoId && lastState.videoId !== state.videoId);
      lastState = state;
      void channel.send({
        type: 'broadcast',
        event: 'sync_state',
        payload: {
          ...state,
          stationName: opts.stationName,
          hostName: opts.hostName,
          source: 'live-host',
          sentAt: Date.now()
        }
      });
      if (isPublic || isContinuous) {
        void pushDbHeartbeat(changedVideo, changedVideo || !lastDbHeartbeatMs);
      }
    },
    setPublicGeo: (nextPublic, geo) => {
      isPublic = nextPublic;
      if (geo?.cityLabel) cityLabel = geo.cityLabel;
      if (geo?.lat !== undefined || geo?.lng !== undefined) approx = roundApproxGeo(geo.lat, geo.lng);
      if (geo?.shareUrl) shareUrl = geo.shareUrl;
      if (isPublic || isContinuous) {
        void pushDbHeartbeat(true, true);
      } else {
        void supabase.from('atlas_live_stations').delete().eq('room_id', roomId);
      }
    },
    setContinuous: (nextContinuous) => {
      isContinuous = nextContinuous;
      if (isPublic || isContinuous) {
        void pushDbHeartbeat(true, true);
      } else {
        void supabase.from('atlas_live_stations').delete().eq('room_id', roomId);
      }
    },
    stop: async (deleteStation = true) => {
      window.clearInterval(heartbeatTimer);
      if (deleteStation || !isContinuous) {
        try {
          await supabase.from('atlas_live_stations').delete().eq('room_id', roomId);
        } catch {
          // ignore
        }
      } else {
        // El usuario cerró pestaña/celular con 24/7 activo: anclar el reloj antes de desconectar
        await pushDbHeartbeat(true, true);
      }
      try {
        await supabase.removeChannel(channel);
      } catch {
        // ignore
      }
    }
  };
}

export function joinListenerLiveStation(
  roomId: string,
  callbacks: {
    onSyncState: (state: LiveSyncPayload & { compensatedTime: number }) => void;
    onListenersChange?: (count: number) => void;
    onSyncModeChange?: (mode: 'live-host' | 'virtual-247') => void;
  }
): ListenerStationHandle {
  const peerId = `listener-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  let lastLiveHostMsgAt = 0;
  let lastDbFetchAt = 0;
  let cachedStation: GeoLiveStationRow | null = null;
  let virtualTimer: number | null = null;

  const channel = supabase.channel(`youapp-live-${roomId}`, {
    config: {
      broadcast: { self: false },
      presence: { key: peerId }
    }
  });

  const emitVirtualClockIfHostOffline = async () => {
    // Si el Director está en vivo (< 8s desde su último latido), manda el Director
    if (Date.now() - lastLiveHostMsgAt < 8000) return;

    // Refrescar fila de Supabase si no la tenemos o tiene más de 25s (por si el Director cambió de tema antes de cerrar)
    if (!cachedStation || Date.now() - lastDbFetchAt > 25000) {
      lastDbFetchAt = Date.now();
      const fresh = await fetchLiveStationByRoomId(roomId);
      if (fresh) cachedStation = fresh;
    }

    if (!cachedStation || !cachedStation.is_continuous) {
      // Incluso si no llegó la fila a DB, pasar a modo autónomo 24/7 para que la PC NO se detenga
      callbacks.onSyncModeChange?.('virtual-247');
      return;
    }
    const pos = computeVirtualLivePosition(
      cachedStation.schedule_json || [],
      cachedStation.started_at || cachedStation.created_at || new Date().toISOString()
    );
    if (!pos) {
      callbacks.onSyncModeChange?.('virtual-247');
      return;
    }
    callbacks.onSyncModeChange?.('virtual-247');
    callbacks.onSyncState({
      videoId: pos.videoId,
      blockIndex: pos.blockIndex,
      title: pos.title,
      currentTime: pos.currentTime,
      compensatedTime: pos.currentTime,
      isPlaying: true,
      sentAt: Date.now(),
      stationName: cachedStation.station_name,
      hostName: cachedStation.host_name,
      source: 'virtual-247'
    });
  };

  const requestSyncNow = () => {
    void channel.send({
      type: 'broadcast',
      event: 'request_sync',
      payload: { peerId, at: Date.now() }
    });
    window.setTimeout(() => {
      if (Date.now() - lastLiveHostMsgAt >= 1500) {
        void fetchLiveStationByRoomId(roomId).then((row) => {
          if (row) {
            cachedStation = row;
            emitVirtualClockIfHostOffline();
          }
        });
      }
    }, 1600);
  };

  channel
    .on('presence', { event: 'sync' }, () => {
      try {
        const state = channel.presenceState();
        callbacks.onListenersChange?.(Math.max(1, Object.keys(state || {}).length));
      } catch {
        // ignore
      }
    })
    .on('broadcast', { event: 'sync_state' }, ({ payload }) => {
      if (!payload || typeof payload !== 'object') return;
      lastLiveHostMsgAt = Date.now();
      callbacks.onSyncModeChange?.('live-host');
      const p = payload as LiveSyncPayload;
      const latencySec =
        p.isPlaying && p.sentAt ? Math.max(0, Math.min(6, (Date.now() - p.sentAt) / 1000)) : 0;
      callbacks.onSyncState({
        ...p,
        source: 'live-host',
        compensatedTime: Math.max(0, Number(p.currentTime || 0) + latencySec)
      });
    })
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await channel.track({ role: 'listener', joinedAt: Date.now() });
        window.setTimeout(requestSyncNow, 250);
      }
    });

  // Precargar metadatos de la emisora 24/7 por si el celular del Director está cerrado
  void fetchLiveStationByRoomId(roomId).then((row) => {
    lastDbFetchAt = Date.now();
    if (row) cachedStation = row;
    window.setTimeout(() => void emitVirtualClockIfHostOffline(), 1800);
  });

  // Latido suave del Reloj Virtual 24/7 cada 8s (solo actúa si el Director no está conectado)
  virtualTimer = window.setInterval(() => void emitVirtualClockIfHostOffline(), 8000);

  return {
    roomId,
    requestSyncNow,
    leave: async () => {
      if (virtualTimer) {
        window.clearInterval(virtualTimer);
        virtualTimer = null;
      }
      try {
        await supabase.removeChannel(channel);
      } catch {
        // ignore
      }
    }
  };
}

export async function fetchActiveGeoLiveStations(): Promise<GeoLiveStationRow[]> {
  try {
    const nowMs = Date.now();
    const cutoffIso = new Date(nowMs - 2 * 60 * 1000).toISOString();
    const nowIso = new Date(nowMs).toISOString();
    const orFilter = encodeURIComponent(
      `(last_heartbeat_at.gte.${cutoffIso},and(is_continuous.eq.true,expires_at.gt.${nowIso}))`
    );
    const res = await liveStationRest(
      'GET',
      `?select=*&is_public=eq.true&or=${orFilter}&order=listeners_count.desc&limit=40`
    );
    const data = res.ok && Array.isArray(res.data) ? res.data : [];
    if (data.length === 0) return [];

    return (data as GeoLiveStationRow[]).map((row) => {
      const lastHbMs = Date.parse(row.last_heartbeat_at || '') || 0;
      const hostOffline = nowMs - lastHbMs > 15000;
      if (hostOffline && row.is_continuous && Array.isArray(row.schedule_json) && row.schedule_json.length > 0) {
        const pos = computeVirtualLivePosition(
          row.schedule_json,
          row.started_at || row.last_heartbeat_at || nowIso,
          nowMs
        );
        if (pos) {
          return {
            ...row,
            current_video_id: pos.videoId,
            current_title: pos.title,
            thumbnail_url: `https://i.ytimg.com/vi/${pos.videoId}/hqdefault.jpg`
          };
        }
      }
      return row;
    });
  } catch {
    return [];
  }
}

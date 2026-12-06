/**
 * ATLAS LIVE SYNC ENGINE V1 — Emisora en Sincronía Real + Radar GEO (100 % US$ 0)
 *
 * Usa Supabase Realtime (Broadcast + Presence) para que:
 * - El Director emita su señal en vivo y todos los oyentes se sincronicen al mismo video y segundo exacto.
 * - Opcionalmente, la emisora aparezca en el Mapa GEO / Onda Viva (solo por ciudad/barrio aproximado).
 */
import { supabase } from '../supabase';

export interface LiveSyncPayload {
  videoId: string;
  blockIndex: number;
  title: string;
  currentTime: number;
  isPlaying: boolean;
  sentAt: number;
  stationName?: string;
  hostName?: string;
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
  last_heartbeat_at: string;
}

export interface HostStationHandle {
  roomId: string;
  broadcast: (state: Omit<LiveSyncPayload, 'sentAt'>) => void;
  setPublicGeo: (isPublic: boolean, geo?: { cityLabel?: string; lat?: number | null; lng?: number | null; shareUrl?: string }) => void;
  stop: () => Promise<void>;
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
export function roundApproxGeo(lat?: number | null, lng?: number | null): { lat: number | null; lng: number | null } {
  if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { lat: null, lng: null };
  }
  return {
    lat: Math.round(lat * 100) / 100,
    lng: Math.round(lng * 100) / 100
  };
}

export function startHostLiveStation(opts: {
  stationName: string;
  hostName: string;
  isPublicGeo: boolean;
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
  let cityLabel = opts.cityLabel || 'Buenos Aires';
  let approx = roundApproxGeo(opts.lat, opts.lng);
  let shareUrl = opts.shareUrl || '';
  let listenersCount = 1;
  let lastDbHeartbeatMs = 0;
  let lastState: Omit<LiveSyncPayload, 'sentAt'> | null = null;

  const channel = supabase.channel(`youapp-live-${roomId}`, {
    config: {
      broadcast: { self: false },
      presence: { key: peerId }
    }
  });

  const pushDbHeartbeat = async (force = false) => {
    if (!isPublic) return;
    const now = Date.now();
    if (!force && now - lastDbHeartbeatMs < 12000) return;
    lastDbHeartbeatMs = now;
    const st = lastState || opts.getLatestState?.() || null;
    try {
      await supabase.from('atlas_live_stations').upsert(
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
          is_public: true,
          last_heartbeat_at: new Date().toISOString()
        },
        { onConflict: 'room_id' }
      );
    } catch {
      // non-blocking
    }
  };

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
            sentAt: Date.now()
          }
        });
      }
    })
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await channel.track({ role: 'host', joinedAt: Date.now() });
        if (isPublic) void pushDbHeartbeat(true);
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
          sentAt: Date.now()
        }
      });
    }
    if (isPublic) void pushDbHeartbeat(false);
  }, 3000);

  return {
    roomId,
    broadcast: (state) => {
      lastState = state;
      void channel.send({
        type: 'broadcast',
        event: 'sync_state',
        payload: {
          ...state,
          stationName: opts.stationName,
          hostName: opts.hostName,
          sentAt: Date.now()
        }
      });
      if (isPublic) void pushDbHeartbeat(false);
    },
    setPublicGeo: (nextPublic, geo) => {
      isPublic = nextPublic;
      if (geo?.cityLabel) cityLabel = geo.cityLabel;
      if (geo?.lat !== undefined || geo?.lng !== undefined) approx = roundApproxGeo(geo.lat, geo.lng);
      if (geo?.shareUrl) shareUrl = geo.shareUrl;
      if (isPublic) {
        void pushDbHeartbeat(true);
      } else {
        void supabase.from('atlas_live_stations').delete().eq('room_id', roomId);
      }
    },
    stop: async () => {
      window.clearInterval(heartbeatTimer);
      try {
        await supabase.from('atlas_live_stations').delete().eq('room_id', roomId);
      } catch {
        // ignore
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
  }
): ListenerStationHandle {
  const peerId = `listener-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const channel = supabase.channel(`youapp-live-${roomId}`, {
    config: {
      broadcast: { self: false },
      presence: { key: peerId }
    }
  });

  const requestSyncNow = () => {
    void channel.send({
      type: 'broadcast',
      event: 'request_sync',
      payload: { peerId, at: Date.now() }
    });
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
      const p = payload as LiveSyncPayload;
      const latencySec = p.isPlaying && p.sentAt ? Math.max(0, Math.min(6, (Date.now() - p.sentAt) / 1000)) : 0;
      callbacks.onSyncState({
        ...p,
        compensatedTime: Math.max(0, Number(p.currentTime || 0) + latencySec)
      });
    })
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await channel.track({ role: 'listener', joinedAt: Date.now() });
        window.setTimeout(requestSyncNow, 250);
      }
    });

  return {
    roomId,
    requestSyncNow,
    leave: async () => {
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
    const cutoffIso = new Date(Date.now() - 2 * 60 * 1000).toISOString();
    const { data, error } = await supabase
      .from('atlas_live_stations')
      .select('*')
      .eq('is_public', true)
      .gte('last_heartbeat_at', cutoffIso)
      .order('listeners_count', { ascending: false })
      .limit(40);
    if (error || !Array.isArray(data)) return [];
    return data as GeoLiveStationRow[];
  } catch {
    return [];
  }
}

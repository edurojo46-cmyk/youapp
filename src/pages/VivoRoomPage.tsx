import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Globe,
  Headphones,
  MessageSquare,
  Play,
  Radio,
  RefreshCw,
  Share2,
  Square,
  Users
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  computeAlignedStartedAtIso,
  computeVirtualLivePosition,
  fetchLiveStationByRoomId,
  liveStationRest,
  type ContinuousScheduleItem,
  type GeoLiveStationRow
} from '../lib/tv/atlasLiveSyncEngine';
import { shareContentUniversal } from '../components/ui/GlobalShareSheet';
import { openSpotifyAudioDrawer } from '../components/player/SpotifyAudioBar';
import LiveChat from '../components/LiveChat';

const HOST_FLAG_PREFIX = 'youapp_vivo_host_';

export function markVivoRoomAsHost(roomId: string): void {
  try {
    sessionStorage.setItem(`${HOST_FLAG_PREFIX}${roomId}`, '1');
    localStorage.setItem(`${HOST_FLAG_PREFIX}${roomId}`, '1');
  } catch {
    // ignore storage errors
  }
}

function isLocalHostOfRoom(roomId: string): boolean {
  try {
    return (
      sessionStorage.getItem(`${HOST_FLAG_PREFIX}${roomId}`) === '1' ||
      localStorage.getItem(`${HOST_FLAG_PREFIX}${roomId}`) === '1'
    );
  } catch {
    return false;
  }
}

export default function VivoRoomPage() {
  const { roomId = '' } = useParams<{ roomId: string }>();
  const navigate = useNavigate();

  const [station, setStation] = useState<GeoLiveStationRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [isHost, setIsHost] = useState<boolean>(() => isLocalHostOfRoom(roomId));
  const [listenersCount, setListenersCount] = useState<number>(1);
  const [isPublicGeo, setIsPublicGeo] = useState<boolean>(true);
  const [chatOpen, setChatOpen] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);

  // Única fuente de verdad del reproductor (sin localStorage ni stores cruzados)
  const [activeVideoId, setActiveVideoId] = useState<string>('');
  const [activeTitle, setActiveTitle] = useState<string>('');
  const [embedStartSec, setEmbedStartSec] = useState<number>(0);
  const [embedNonce, setEmbedNonce] = useState<number>(0);
  const [hostOnline, setHostOnline] = useState<boolean>(false);

  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const stationRef = useRef<GeoLiveStationRow | null>(null);
  stationRef.current = station;
  const activeVideoRef = useRef<string>('');
  activeVideoRef.current = activeVideoId;

  const schedule: ContinuousScheduleItem[] = useMemo(() => {
    if (!station?.schedule_json || !Array.isArray(station.schedule_json)) return [];
    return station.schedule_json.filter((it) => /^[A-Za-z0-9_-]{11}$/.test(String(it?.videoId || '')));
  }, [station]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  // 1. Cargar la emisora desde Supabase (única fuente de verdad)
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setNotFound(false);
    setIsHost(isLocalHostOfRoom(roomId));

    void fetchLiveStationByRoomId(roomId).then((row) => {
      if (!alive) return;
      if (!row) {
        setNotFound(true);
        setLoading(false);
        return;
      }
      setStation(row);
      setIsPublicGeo(Boolean(row.is_public));

      const pos = computeVirtualLivePosition(
        row.schedule_json || [],
        row.started_at || row.created_at || new Date().toISOString()
      );
      if (pos) {
        setActiveVideoId(pos.videoId);
        setActiveTitle(pos.title);
        setEmbedStartSec(Math.floor(pos.currentTime));
      } else if (row.current_video_id) {
        setActiveVideoId(row.current_video_id);
        setActiveTitle(row.current_title || row.station_name);
        setEmbedStartSec(0);
      }
      setLoading(false);
    });

    return () => {
      alive = false;
    };
  }, [roomId]);

  // 2. Canal Realtime limpio: Presence + evento único 'switch' cuando el Director cambia de video
  useEffect(() => {
    if (!roomId || notFound) return;
    const peerId = `${isHost ? 'host' : 'listener'}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const ch = supabase.channel(`youapp-vivo-${roomId}`, {
      config: {
        broadcast: { self: false },
        presence: { key: peerId }
      }
    });

    ch.on('presence', { event: 'sync' }, () => {
      try {
        const pres = ch.presenceState();
        const keys = Object.keys(pres || {});
        setListenersCount(Math.max(1, keys.length));
        setHostOnline(keys.some((k) => k.startsWith('host-')));
      } catch {
        // ignore
      }
    })
      .on('broadcast', { event: 'switch' }, ({ payload }) => {
        if (!payload || typeof payload !== 'object') return;
        const vid = String((payload as any).videoId || '').trim();
        const title = String((payload as any).title || '').trim();
        const startedAt = String((payload as any).startedAt || '').trim();
        if (!/^[A-Za-z0-9_-]{11}$/.test(vid)) return;

        // Actualizar started_at local para mantener el reloj 24/7 alineado si luego cierra el celular
        if (startedAt) {
          setStation((prev) =>
            prev
              ? {
                  ...prev,
                  current_video_id: vid,
                  current_title: title || prev.current_title,
                  started_at: startedAt
                }
              : prev
          );
        }
        if (vid !== activeVideoRef.current) {
          setActiveVideoId(vid);
          setActiveTitle(title || 'En vivo en YOUAPP');
          setEmbedStartSec(0);
          setEmbedNonce((n) => n + 1);
        }
      })
      .on('broadcast', { event: 'ended' }, () => {
        if (!isHost) {
          showToast('El Director finalizó la transmisión en vivo.');
        }
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await ch.track({ role: isHost ? 'host' : 'listener', joinedAt: Date.now() });
        }
      });

    channelRef.current = ch;
    return () => {
      channelRef.current = null;
      void supabase.removeChannel(ch);
    };
  }, [roomId, isHost, notFound]);

  // 3. Reloj virtual 24/7 suave (solo cambia de video cuando el reloj real cruza al siguiente tema)
  useEffect(() => {
    if (!station?.is_continuous || schedule.length <= 1) return;
    const timer = window.setInterval(() => {
      const cur = stationRef.current;
      if (!cur) return;
      const pos = computeVirtualLivePosition(
        cur.schedule_json || [],
        cur.started_at || cur.created_at || new Date().toISOString()
      );
      if (pos && pos.videoId !== activeVideoRef.current) {
        setActiveVideoId(pos.videoId);
        setActiveTitle(pos.title);
        setEmbedStartSec(Math.floor(pos.currentTime));
        setEmbedNonce((n) => n + 1);
      }
    }, 15000);
    return () => window.clearInterval(timer);
  }, [station?.is_continuous, schedule.length]);

  // Acción del Director: cambiar de video para TODOS en < 200ms + anclar reloj 24/7 en DB
  const handleHostSelectVideo = async (item: ContinuousScheduleItem) => {
    if (!station) return;
    const nowMs = Date.now();
    const nextStartedAt = computeAlignedStartedAtIso(schedule, item.videoId, 0, nowMs);

    setActiveVideoId(item.videoId);
    setActiveTitle(item.title);
    setEmbedStartSec(0);
    setEmbedNonce((n) => n + 1);
    setStation((prev) =>
      prev
        ? {
            ...prev,
            current_video_id: item.videoId,
            current_title: item.title,
            thumbnail_url: `https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg`,
            started_at: nextStartedAt,
            last_heartbeat_at: new Date(nowMs).toISOString()
          }
        : prev
    );

    if (channelRef.current) {
      void channelRef.current.send({
        type: 'broadcast',
        event: 'switch',
        payload: {
          videoId: item.videoId,
          title: item.title,
          startedAt: nextStartedAt
        }
      });
    }

    await liveStationRest('PATCH', `?room_id=eq.${encodeURIComponent(station.room_id)}`, {
      current_video_id: item.videoId,
      current_title: item.title.slice(0, 120),
      thumbnail_url: `https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg`,
      started_at: nextStartedAt,
      last_heartbeat_at: new Date(nowMs).toISOString(),
      expires_at: new Date(nowMs + 24 * 60 * 60 * 1000).toISOString()
    });
  };

  // Acción del Oyente: resincronizar manualmente al reloj exacto
  const handleManualResync = async () => {
    const fresh = await fetchLiveStationByRoomId(roomId);
    if (!fresh) {
      showToast('Esta emisora ya finalizó.');
      return;
    }
    setStation(fresh);
    const pos = computeVirtualLivePosition(
      fresh.schedule_json || [],
      fresh.started_at || fresh.created_at || new Date().toISOString()
    );
    if (pos) {
      setActiveVideoId(pos.videoId);
      setActiveTitle(pos.title);
      setEmbedStartSec(Math.floor(pos.currentTime));
      setEmbedNonce((n) => n + 1);
      showToast('Sincronizado al segundo exacto.');
    }
  };

  const handleToggleGeo = async () => {
    if (!station) return;
    const next = !isPublicGeo;
    setIsPublicGeo(next);
    await liveStationRest('PATCH', `?room_id=eq.${encodeURIComponent(station.room_id)}`, {
      is_public: next
    });
    showToast(next ? '🌍 Emisora visible en el Mapa GEO.' : '🔒 Emisora privada (solo con tu link).');
  };

  const handleShare = () => {
    const cleanUrl = `${window.location.origin}/vivo/${encodeURIComponent(roomId)}`;
    void shareContentUniversal({
      title: `🔴 En vivo ahora · ${station?.station_name || 'Emisora YOUAPP'}`,
      text: `Sintonizá mi emisora en sincronía real en YOUAPP TV`,
      url: cleanUrl,
      thumbnailUrl: activeVideoId ? `https://i.ytimg.com/vi/${activeVideoId}/hqdefault.jpg` : undefined
    });
  };

  const handleEndBroadcast = async () => {
    if (!station) return;
    if (channelRef.current) {
      void channelRef.current.send({ type: 'broadcast', event: 'ended', payload: {} });
    }
    await liveStationRest('DELETE', `?room_id=eq.${encodeURIComponent(station.room_id)}`);
    try {
      sessionStorage.removeItem(`${HOST_FLAG_PREFIX}${roomId}`);
      localStorage.removeItem(`${HOST_FLAG_PREFIX}${roomId}`);
    } catch {
      // ignore
    }
    navigate('/misenal1');
  };

  const embedUrl = activeVideoId
    ? `https://www.youtube.com/embed/${encodeURIComponent(activeVideoId)}?autoplay=1&start=${Math.max(
        0,
        embedStartSec
      )}&rel=0&modestbranding=1&playsinline=1`
    : '';

  return (
    <div className="vivo-page">
      <header className="vivo-top">
        <button type="button" className="vivo-back" onClick={() => navigate('/misenal1')}>
          <ArrowLeft size={16} />
          <span>Volver</span>
        </button>
        <div className="vivo-brand">
          <span className="vivo-dot" />
          <strong>{station?.station_name || 'Sala en Vivo YOUAPP'}</strong>
          <span className="vivo-pill-live">
            {isHost ? 'DIRECTOR' : hostOnline ? 'EN VIVO' : '24/7'}
          </span>
          <span className="vivo-pill-users">
            <Users size={12} /> {listenersCount}
          </span>
        </div>
        <div className="vivo-top-actions">
          <button
            type="button"
            className="vivo-btn"
            onClick={() => setChatOpen((prev) => !prev)}
            style={chatOpen ? { borderColor: 'rgba(56,189,248,0.55)', color: '#7dd3fc' } : undefined}
          >
            <MessageSquare size={13} />
            <span>Chat</span>
          </button>
          <button type="button" className="vivo-btn" onClick={openSpotifyAudioDrawer}>
            <Headphones size={13} />
            <span>Audio 24/7</span>
          </button>
          <button type="button" className="vivo-btn is-primary" onClick={handleShare}>
            <Share2 size={13} />
            <span>Compartir link</span>
          </button>
        </div>
      </header>

      {toast && (
        <div className="vivo-toast" role="status">
          {toast}
        </div>
      )}

      {loading ? (
        <div className="vivo-center">Conectando a la sala en vivo…</div>
      ) : notFound ? (
        <div className="vivo-center">
          <Radio size={36} color="#f87171" />
          <h2>Esta transmisión ya finalizó</h2>
          <p>El Director cerró la sala o pasaron más de 24 horas.</p>
          <button type="button" className="vivo-btn is-primary" onClick={() => navigate('/')}>
            Ir al inicio de YOUAPP
          </button>
        </div>
      ) : (
        <main className="vivo-grid">
          <section className="vivo-stage-col">
            <div className="vivo-player-wrap">
              {embedUrl ? (
                <iframe
                  key={`${activeVideoId}-${embedNonce}`}
                  src={embedUrl}
                  title={activeTitle || 'Transmisión en vivo YOUAPP'}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                  allowFullScreen
                />
              ) : (
                <div className="vivo-center">Sin video activo</div>
              )}
            </div>

            <div className="vivo-meta-bar">
              <div className="vivo-meta-text">
                <h1>{activeTitle || station?.station_name}</h1>
                <span>
                  Emite: <strong>{station?.host_name || 'Director YOUAPP'}</strong> ·{' '}
                  {station?.city_label || 'Buenos Aires'} · Sigue 24/7 aunque cierre el celular
                </span>
              </div>
              <div className="vivo-meta-actions">
                {!isHost && (
                  <button type="button" className="vivo-btn" onClick={() => void handleManualResync()}>
                    <RefreshCw size={13} />
                    <span>Sincronizar</span>
                  </button>
                )}
                {isHost && (
                  <>
                    <button type="button" className="vivo-btn" onClick={() => void handleToggleGeo()}>
                      <Globe size={13} />
                      <span>{isPublicGeo ? 'En Mapa GEO' : 'Privada'}</span>
                    </button>
                    <button
                      type="button"
                      className="vivo-btn is-danger"
                      onClick={() => void handleEndBroadcast()}
                    >
                      <Square size={12} />
                      <span>Finalizar</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </section>

          <aside className="vivo-list-col">
            <div className="vivo-list-head">
              <strong>Programación de la sala ({schedule.length})</strong>
              <span>{isHost ? 'Tocá cualquier tema para cambiar a todos' : 'En sincronía con la sala'}</span>
            </div>
            <div className="vivo-list">
              {schedule.map((item, idx) => {
                const isCurrent = item.videoId === activeVideoId;
                return (
                  <button
                    key={`${item.videoId}-${idx}`}
                    type="button"
                    disabled={!isHost}
                    onClick={() => isHost && void handleHostSelectVideo(item)}
                    className={`vivo-item ${isCurrent ? 'is-current' : ''} ${isHost ? 'is-clickable' : ''}`}
                  >
                    <img
                      src={`https://i.ytimg.com/vi/${item.videoId}/mqdefault.jpg`}
                      alt=""
                      loading="lazy"
                    />
                    <div className="vivo-item-info">
                      <strong>{item.title}</strong>
                      <span>
                        {isCurrent ? '🔴 SONANDO AHORA' : `Tema #${idx + 1}`}
                      </span>
                    </div>
                    {isHost && !isCurrent && <Play size={14} color="#94a3b8" />}
                  </button>
                );
              })}
            </div>
          </aside>
        </main>
      )}

      {!loading && !notFound && roomId && (
        <LiveChat
          channelId={`vivo-${roomId}`}
          channelName={station?.station_name || 'Sala en Vivo YOUAPP'}
          isOpen={chatOpen}
          onClose={() => setChatOpen(false)}
        />
      )}

      <style>{`
        .vivo-page {
          min-height: 100vh;
          background: radial-gradient(circle at 20% 0%, #172033 0%, #070a12 65%);
          color: #f8fafc;
          display: flex;
          flex-direction: column;
        }
        .vivo-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 10px;
          padding: 12px 18px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
          background: rgba(8, 12, 22, 0.85);
          backdrop-filter: blur(14px);
        }
        .vivo-back {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 6px 12px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.06);
          color: #e2e8f0;
          font-size: 12.5px;
          cursor: pointer;
        }
        .vivo-brand {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 14px;
        }
        .vivo-dot {
          width: 9px;
          height: 9px;
          border-radius: 999px;
          background: #ef4444;
          box-shadow: 0 0 10px #ef4444;
        }
        .vivo-pill-live {
          padding: 2px 8px;
          border-radius: 999px;
          background: rgba(239, 68, 68, 0.24);
          border: 1px solid rgba(248, 113, 113, 0.5);
          color: #fecaca;
          font-size: 10.5px;
          font-weight: 700;
        }
        .vivo-pill-users {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 2px 8px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.08);
          font-size: 11.5px;
          color: #cbd5e1;
        }
        .vivo-top-actions {
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .vivo-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 7px 13px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.18);
          background: rgba(255, 255, 255, 0.08);
          color: #f8fafc;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
        }
        .vivo-btn.is-primary {
          border-color: rgba(56, 189, 248, 0.55);
          background: rgba(14, 165, 233, 0.24);
          color: #e0f2fe;
        }
        .vivo-btn.is-danger {
          border-color: rgba(248, 113, 113, 0.55);
          background: rgba(220, 38, 38, 0.26);
          color: #fecaca;
        }
        .vivo-toast {
          margin: 10px auto 0;
          padding: 8px 14px;
          border-radius: 999px;
          background: rgba(16, 185, 129, 0.2);
          border: 1px solid rgba(52, 211, 153, 0.45);
          color: #d1fae5;
          font-size: 12.5px;
        }
        .vivo-center {
          flex: 1;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 12px;
          padding: 40px 20px;
          text-align: center;
          color: #cbd5e1;
        }
        .vivo-grid {
          width: 100%;
          max-width: 1280px;
          margin: 0 auto;
          padding: 18px;
          display: grid;
          grid-template-columns: 1fr;
          gap: 18px;
        }
        @media (min-width: 960px) {
          .vivo-grid {
            grid-template-columns: minmax(0, 1.65fr) minmax(300px, 0.9fr);
          }
        }
        .vivo-player-wrap {
          width: 100%;
          aspect-ratio: 16 / 9;
          border-radius: 16px;
          overflow: hidden;
          background: #000;
          border: 1px solid rgba(255, 255, 255, 0.14);
          box-shadow: 0 20px 50px rgba(0, 0, 0, 0.55);
        }
        .vivo-player-wrap iframe {
          width: 100%;
          height: 100%;
          border: 0;
          display: block;
        }
        .vivo-meta-bar {
          margin-top: 12px;
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 12px;
          padding: 12px 14px;
          border-radius: 14px;
          background: rgba(15, 23, 42, 0.65);
          border: 1px solid rgba(255, 255, 255, 0.1);
        }
        .vivo-meta-text h1 {
          margin: 0 0 4px;
          font-size: 17px;
          font-weight: 650;
          color: #f8fafc;
        }
        .vivo-meta-text span {
          font-size: 12px;
          color: #94a3b8;
        }
        .vivo-meta-actions {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }
        .vivo-list-col {
          display: flex;
          flex-direction: column;
          gap: 10px;
          padding: 14px;
          border-radius: 16px;
          background: rgba(15, 23, 42, 0.65);
          border: 1px solid rgba(255, 255, 255, 0.1);
          max-height: 75vh;
        }
        .vivo-list-head {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .vivo-list-head strong {
          font-size: 13.5px;
        }
        .vivo-list-head span {
          font-size: 11.5px;
          color: #94a3b8;
        }
        .vivo-list {
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 8px;
          padding-right: 4px;
        }
        .vivo-item {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 7px;
          border-radius: 11px;
          border: 1px solid rgba(255, 255, 255, 0.08);
          background: rgba(255, 255, 255, 0.03);
          color: #f8fafc;
          text-align: left;
        }
        .vivo-item.is-clickable {
          cursor: pointer;
        }
        .vivo-item.is-clickable:hover {
          background: rgba(255, 255, 255, 0.08);
        }
        .vivo-item.is-current {
          border-color: rgba(248, 113, 113, 0.55);
          background: rgba(220, 38, 38, 0.16);
        }
        .vivo-item img {
          width: 72px;
          height: 42px;
          border-radius: 7px;
          object-fit: cover;
          flex-shrink: 0;
        }
        .vivo-item-info {
          min-width: 0;
          flex: 1;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .vivo-item-info strong {
          font-size: 12.5px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .vivo-item-info span {
          font-size: 11px;
          color: #94a3b8;
        }
      `}</style>
    </div>
  );
}

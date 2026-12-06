import React, { useEffect, useRef, useState } from 'react';
import { Globe, Headphones, Radio, RefreshCw, Share2, Square, Users } from 'lucide-react';
import { openSpotifyAudioDrawer } from '../player/SpotifyAudioBar';
import {
  joinListenerLiveStation,
  startHostLiveStation,
  type ContinuousScheduleItem,
  type HostStationHandle,
  type ListenerStationHandle,
  type LiveSyncPayload
} from '../../lib/tv/atlasLiveSyncEngine';
import { shareContentUniversal } from '../ui/GlobalShareSheet';
import { loadPiperProfileConfig } from '../../lib/audio/piperProfileConfig';

interface LiveSyncStationBarProps {
  stationName: string;
  incomingSyncRoomId?: string | null;
  currentVideoId: string;
  currentBlockIndex: number;
  currentTitle: string;
  isPlaying: boolean;
  scheduleItems?: ContinuousScheduleItem[];
  getCurrentTime: () => number;
  buildBaseShareUrl: () => string;
  onRemoteSync: (state: LiveSyncPayload & { compensatedTime: number }) => void;
  onListeningChange?: (listening: boolean, mode?: 'live-host' | 'virtual-247') => void;
  onToast?: (msg: string) => void;
}

export const LiveSyncStationBar: React.FC<LiveSyncStationBarProps> = ({
  stationName,
  incomingSyncRoomId,
  currentVideoId,
  currentBlockIndex,
  currentTitle,
  isPlaying,
  scheduleItems,
  getCurrentTime,
  buildBaseShareUrl,
  onRemoteSync,
  onListeningChange,
  onToast
}) => {
  const hostRef = useRef<HostStationHandle | null>(null);
  const listenerRef = useRef<ListenerStationHandle | null>(null);

  const [isHosting, setIsHosting] = useState(false);
  const [hostRoomId, setHostRoomId] = useState<string | null>(null);
  const [isPublicGeo, setIsPublicGeo] = useState(true);
  const [isContinuous247, setIsContinuous247] = useState(true);
  const [cityLabel, setCityLabel] = useState('Buenos Aires');
  const [listenersCount, setListenersCount] = useState(1);

  const [isListeningRoom, setIsListeningRoom] = useState<string | null>(
    () => (incomingSyncRoomId ? incomingSyncRoomId.trim() : null)
  );
  const [remoteHostName, setRemoteHostName] = useState<string>('Director YOUAPP');
  const [listenerSyncMode, setListenerSyncMode] = useState<'live-host' | 'virtual-247'>('live-host');

  const latestPropsRef = useRef({
    currentVideoId,
    currentBlockIndex,
    currentTitle,
    isPlaying,
    getCurrentTime,
    onRemoteSync
  });
  latestPropsRef.current = {
    currentVideoId,
    currentBlockIndex,
    currentTitle,
    isPlaying,
    getCurrentTime,
    onRemoteSync
  };

  // Si llega un nuevo ?sync= por navegación/link compartido, activar modo oyente
  useEffect(() => {
    const nextRoom = incomingSyncRoomId ? incomingSyncRoomId.trim() : null;
    if (nextRoom && !isHosting) {
      setIsListeningRoom(nextRoom);
    }
  }, [incomingSyncRoomId, isHosting]);

  // Modo Oyente Sincronizado (?sync=live-xxxxxx)
  useEffect(() => {
    const activeListener = Boolean(isListeningRoom && !isHosting);
    onListeningChange?.(activeListener, listenerSyncMode);
    if (!activeListener || !isListeningRoom) return;
    const handle = joinListenerLiveStation(isListeningRoom, {
      onListenersChange: (cnt) => setListenersCount(cnt),
      onSyncModeChange: (mode) => {
        setListenerSyncMode(mode);
        onListeningChange?.(true, mode);
      },
      onSyncState: (st) => {
        if (st.hostName) setRemoteHostName(st.hostName);
        latestPropsRef.current.onRemoteSync(st);
      }
    });
    listenerRef.current = handle;
    return () => {
      void handle.leave();
      listenerRef.current = null;
    };
  }, [isListeningRoom, isHosting]);

  const lastHostVideoChangeRef = useRef<{ videoId: string; at: number }>({
    videoId: currentVideoId,
    at: 0
  });

  const getSafeHostCurrentTime = () => {
    const raw = Number(latestPropsRef.current.getCurrentTime() || 0);
    const { videoId, at } = lastHostVideoChangeRef.current;
    // Durante los primeros 2.5s tras cambiar de video, usePlayerStore puede traer todavía
    // el segundo viejo del video anterior: enviar 0 para no forzar un seek fuera de rango en los oyentes.
    if (videoId === latestPropsRef.current.currentVideoId && Date.now() - at < 2500 && raw > 6) {
      return 0;
    }
    return Math.max(0, raw);
  };

  // Al cambiar de tema o play/pause siendo Director, emitir inmediato a todos los oyentes
  useEffect(() => {
    if (currentVideoId && lastHostVideoChangeRef.current.videoId !== currentVideoId) {
      lastHostVideoChangeRef.current = { videoId: currentVideoId, at: Date.now() };
    }
    if (!isHosting || !hostRef.current || !currentVideoId) return;
    hostRef.current.broadcast({
      videoId: currentVideoId,
      blockIndex: currentBlockIndex,
      title: currentTitle,
      currentTime: getSafeHostCurrentTime(),
      isPlaying
    });
  }, [isHosting, currentVideoId, currentBlockIndex, currentTitle, isPlaying]);

  // Limpiar al desmontar (si 24/7 está activo, NO borra la emisora al cerrar el celu)
  useEffect(() => {
    return () => {
      if (hostRef.current) void hostRef.current.stop(false);
      if (listenerRef.current) void listenerRef.current.leave();
    };
  }, []);

  const buildSyncedShareUrl = (roomId: string) => {
    const base = buildBaseShareUrl();
    const sep = base.includes('?') ? '&' : '?';
    return `${base}${sep}sync=${encodeURIComponent(roomId)}`;
  };

  const handleStartHosting = () => {
    const hostName = loadPiperProfileConfig().userName || 'Director YOUAPP';
    const handle = startHostLiveStation({
      stationName: stationName || 'Mi Emisora YOUAPP',
      hostName,
      isPublicGeo,
      isContinuous: isContinuous247,
      scheduleItems,
      cityLabel,
      shareUrl: '',
      onListenersChange: (cnt) => setListenersCount(cnt),
      getLatestState: () => {
        const p = latestPropsRef.current;
        if (!p.currentVideoId) return null;
        return {
          videoId: p.currentVideoId,
          blockIndex: p.currentBlockIndex,
          title: p.currentTitle,
          currentTime: getSafeHostCurrentTime(),
          isPlaying: p.isPlaying
        };
      }
    });
    hostRef.current = handle;
    setHostRoomId(handle.roomId);
    setIsHosting(true);
    setIsListeningRoom(null);

    const shareUrl = buildSyncedShareUrl(handle.roomId);
    handle.setPublicGeo(isPublicGeo, { cityLabel, shareUrl });

    // Si hay permiso de GPS, actualizar coordenadas aproximadas (~2 km) para el Mapa GEO
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          handle.setPublicGeo(isPublicGeo, {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            cityLabel,
            shareUrl
          });
        },
        () => {},
        { enableHighAccuracy: false, timeout: 4500, maximumAge: 300000 }
      );
    }

    onToast?.('🔴 Emisora 24/7 activa: sigue sincronizada incluso si cerrás o bloqueás el celular.');
  };

  const handleStopHosting = async () => {
    if (hostRef.current) {
      await hostRef.current.stop(true);
      hostRef.current = null;
    }
    setIsHosting(false);
    setHostRoomId(null);
    setListenersCount(1);
    onToast?.('Emisión en sincronía finalizada.');
  };

  const handleToggleContinuous247 = () => {
    const next = !isContinuous247;
    setIsContinuous247(next);
    if (hostRef.current) {
      hostRef.current.setContinuous(next);
    }
    onToast?.(
      next
        ? '⏰ Modo 24/7 activo: tu señal sigue sincronizada aunque cierres el celular.'
        : '📱 Modo solo en vivo: la emisora se detiene al cerrar el celular.'
    );
  };

  const handleToggleGeo = () => {
    const next = !isPublicGeo;
    setIsPublicGeo(next);
    if (hostRef.current && hostRoomId) {
      hostRef.current.setPublicGeo(next, {
        cityLabel,
        shareUrl: buildSyncedShareUrl(hostRoomId)
      });
    }
    onToast?.(next ? '🌍 Tu emisora ahora aparece en el Mapa GEO de Onda Viva.' : '🔒 Emisora en modo privado (solo con tu link).');
  };

  const handleShareSyncLink = () => {
    if (!hostRoomId) return;
    const url = buildSyncedShareUrl(hostRoomId);
    void shareContentUniversal({
      title: `🔴 En vivo ahora · ${stationName}`,
      text: `Sintonizá mi emisora en sincronía real en YOUAPP TV (${stationName})`,
      url
    });
  };

  // MODO OYENTE
  if (isListeningRoom && !isHosting) {
    return (
      <div
        role="region"
        aria-label="Sintonizando emisora en vivo"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px',
          padding: '9px 14px',
          marginBottom: '10px',
          borderRadius: '14px',
          background: 'linear-gradient(135deg, rgba(220, 38, 38, 0.22), rgba(15, 23, 42, 0.78))',
          border: '1px solid rgba(248, 113, 113, 0.45)',
          backdropFilter: 'blur(14px)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', color: '#fef2f2' }}>
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: '999px',
              background: '#ef4444',
              boxShadow: '0 0 10px #ef4444'
            }}
          />
          <strong>
            {listenerSyncMode === 'virtual-247'
              ? `24/7 EN VIVO · ${remoteHostName.toUpperCase()}`
              : `EN VIVO CON ${remoteHostName.toUpperCase()}`}
          </strong>
          <span style={{ opacity: 0.8 }}>·</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#fecaca' }}>
            <Users size={13} /> {listenersCount} en sincronía
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            onClick={() => listenerRef.current?.requestSyncNow()}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '5px 10px',
              borderRadius: '999px',
              border: '1px solid rgba(255,255,255,0.22)',
              background: 'rgba(255,255,255,0.1)',
              color: '#fff',
              fontSize: '11.5px',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            <RefreshCw size={12} /> Sincronizar
          </button>
          <button
            type="button"
            onClick={() => {
              void listenerRef.current?.leave();
              setIsListeningRoom(null);
            }}
            style={{
              padding: '5px 10px',
              borderRadius: '999px',
              border: '1px solid rgba(255,255,255,0.18)',
              background: 'transparent',
              color: '#cbd5e1',
              fontSize: '11.5px',
              cursor: 'pointer'
            }}
          >
            Salir del vivo
          </button>
        </div>
      </div>
    );
  }

  // MODO DIRECTOR (inactivo -> botón compacto / activo -> barra en vivo)
  if (!isHosting) {
    return (
      <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
        <button
          type="button"
          onClick={openSpotifyAudioDrawer}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '7px 13px',
            borderRadius: '999px',
            border: '1px solid rgba(52, 211, 153, 0.4)',
            background: 'rgba(15, 23, 42, 0.62)',
            backdropFilter: 'blur(14px)',
            color: '#a7f3d0',
            fontSize: '12px',
            fontWeight: 600,
            cursor: 'pointer'
          }}
          title="Audio en segundo plano 24/7 (sigue sonando con la pantalla apagada)"
        >
          <Headphones size={13} color="#34d399" />
          <span>Audio 24/7</span>
        </button>
        <button
          type="button"
          onClick={handleStartHosting}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '7px',
            padding: '7px 14px',
            borderRadius: '999px',
            border: '1px solid rgba(248, 113, 113, 0.45)',
            background: 'rgba(15, 23, 42, 0.62)',
            backdropFilter: 'blur(14px)',
            color: '#fecaca',
            fontSize: '12px',
            fontWeight: 650,
            cursor: 'pointer'
          }}
          title="Emití esta señal en sincronía real para tus amigos o en el Mapa GEO"
        >
          <Radio size={13} color="#f87171" />
          <span>Emitir en Sincronía</span>
        </button>
      </div>
    );
  }

  return (
    <div
      role="region"
      aria-label="Emisora en sincronía activa"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '10px',
        padding: '10px 14px',
        marginBottom: '10px',
        borderRadius: '14px',
        background: 'linear-gradient(135deg, rgba(220, 38, 38, 0.26), rgba(15, 23, 42, 0.86))',
        border: '1px solid rgba(248, 113, 113, 0.55)',
        backdropFilter: 'blur(16px)'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '9px', fontSize: '12.5px', color: '#fff' }}>
        <span
          style={{
            width: 9,
            height: 9,
            borderRadius: '999px',
            background: '#ef4444',
            boxShadow: '0 0 12px #ef4444'
          }}
        />
        <strong>AL AIRE EN SINCRONÍA</strong>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#fecaca' }}>
          <Users size={13} /> {listenersCount} {listenersCount === 1 ? 'oyente' : 'oyentes'}
        </span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '7px' }}>
        <input
          type="text"
          value={cityLabel}
          onChange={(e) => setCityLabel(e.target.value)}
          placeholder="Barrio / Ciudad"
          aria-label="Barrio o ciudad para el Mapa GEO"
          style={{
            width: '125px',
            padding: '4px 9px',
            borderRadius: '999px',
            border: '1px solid rgba(255,255,255,0.2)',
            background: 'rgba(15,23,42,0.55)',
            color: '#f8fafc',
            fontSize: '11.5px',
            outline: 'none'
          }}
        />
        <button
          type="button"
          onClick={handleToggleGeo}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            padding: '5px 10px',
            borderRadius: '999px',
            border: isPublicGeo
              ? '1px solid rgba(52, 211, 153, 0.55)'
              : '1px solid rgba(148, 163, 184, 0.35)',
            background: isPublicGeo ? 'rgba(16, 185, 129, 0.2)' : 'rgba(30, 41, 59, 0.6)',
            color: isPublicGeo ? '#d1fae5' : '#cbd5e1',
            fontSize: '11.5px',
            fontWeight: 600,
            cursor: 'pointer'
          }}
        >
          <Globe size={12} /> {isPublicGeo ? 'En Mapa GEO' : 'Privado'}
        </button>
        <button
          type="button"
          onClick={handleToggleContinuous247}
          title="Si está activo, tu emisora sigue en sincronía aunque cierres o bloquees el celular"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            padding: '5px 10px',
            borderRadius: '999px',
            border: isContinuous247
              ? '1px solid rgba(96, 165, 250, 0.6)'
              : '1px solid rgba(148, 163, 184, 0.35)',
            background: isContinuous247 ? 'rgba(59, 130, 246, 0.24)' : 'rgba(30, 41, 59, 0.6)',
            color: isContinuous247 ? '#dbeafe' : '#cbd5e1',
            fontSize: '11.5px',
            fontWeight: 600,
            cursor: 'pointer'
          }}
        >
          {isContinuous247 ? '24/7 Activa' : 'Solo celu abierto'}
        </button>
        <button
          type="button"
          onClick={handleShareSyncLink}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            padding: '5px 11px',
            borderRadius: '999px',
            border: '1px solid rgba(56, 189, 248, 0.55)',
            background: 'rgba(56, 189, 248, 0.22)',
            color: '#e0f2fe',
            fontSize: '11.5px',
            fontWeight: 650,
            cursor: 'pointer'
          }}
        >
          <Share2 size={12} /> Invitar
        </button>
        <button
          type="button"
          onClick={() => void handleStopHosting()}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '5px 10px',
            borderRadius: '999px',
            border: '1px solid rgba(248, 113, 113, 0.45)',
            background: 'rgba(127, 29, 29, 0.55)',
            color: '#fecaca',
            fontSize: '11.5px',
            fontWeight: 600,
            cursor: 'pointer'
          }}
        >
          <Square size={11} /> Finalizar
        </button>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Headphones, Loader2, Waves } from 'lucide-react';
import {
  computeAlignedStartedAtIso,
  liveStationRest,
  roundApproxGeo,
  type ContinuousScheduleItem,
  type LiveSyncPayload
} from '../../lib/tv/atlasLiveSyncEngine';
import { loadPiperProfileConfig } from '../../lib/audio/piperProfileConfig';
import { openSpotifyAudioDrawer } from '../player/SpotifyAudioBar';
import { markVivoRoomAsHost } from '../../pages/VivoRoomPage';
import { LaunchWaveModal } from './LaunchWaveModal';

interface LiveSyncStationBarProps {
  signalId?: string;
  stationName: string;
  incomingSyncRoomId?: string | null;
  incomingWaveId?: string | null;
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

function generateCleanRoomId(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let out = 'live-';
  for (let i = 0; i < 6; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export const LiveSyncStationBar: React.FC<LiveSyncStationBarProps> = ({
  signalId,
  stationName,
  incomingSyncRoomId,
  incomingWaveId,
  currentVideoId,
  currentTitle,
  scheduleItems,
  buildBaseShareUrl,
  onToast
}) => {
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const [waveModalOpen, setWaveModalOpen] = useState(false);

  // Si llega por un link viejo con ?sync=live-xxxxxx, redirigir a la sala limpia /vivo/live-xxxxxx
  useEffect(() => {
    const cleanRoom = incomingSyncRoomId ? incomingSyncRoomId.trim() : '';
    if (cleanRoom) {
      navigate(`/vivo/${encodeURIComponent(cleanRoom)}`, { replace: true });
    }
  }, [incomingSyncRoomId, navigate]);

  const handleLaunchCleanVivoRoom = async () => {
    if (creating) return;
    setCreating(true);
    try {
      const roomId = generateCleanRoomId();
      const hostName = loadPiperProfileConfig().userName || 'Director YOUAPP';
      const nowMs = Date.now();

      const cleanVid = String(currentVideoId || '').trim();
      const seen = new Set<string>();
      const ordered: ContinuousScheduleItem[] = [];

      if (/^[A-Za-z0-9_-]{11}$/.test(cleanVid)) {
        seen.add(cleanVid);
        ordered.push({
          videoId: cleanVid,
          title: String(currentTitle || stationName || 'En vivo en YOUAPP').slice(0, 90),
          durationSec: 240
        });
      }
      for (const raw of scheduleItems || []) {
        const vid = String(raw?.videoId || '').trim();
        if (!/^[A-Za-z0-9_-]{11}$/.test(vid) || seen.has(vid)) continue;
        seen.add(vid);
        const dur = Number(raw?.durationSec || 240);
        ordered.push({
          videoId: vid,
          title: String(raw?.title || stationName || 'En vivo').slice(0, 90),
          durationSec: Number.isFinite(dur) ? Math.max(60, Math.min(7200, Math.round(dur))) : 240
        });
        if (ordered.length >= 25) break;
      }

      if (ordered.length === 0) {
        onToast?.('Cargá al menos un video en tu señal antes de abrir una Onda en vivo.');
        setCreating(false);
        return;
      }

      const first = ordered[0];
      const startedAtIso = computeAlignedStartedAtIso(ordered, first.videoId, 0, nowMs);
      const expiresAtIso = new Date(nowMs + 24 * 60 * 60 * 1000).toISOString();
      const shareUrl = `https://youapptv.com/vivo/${roomId}`;
      const approx = roundApproxGeo(null, null);

      const res = await liveStationRest(
        'POST',
        '?on_conflict=room_id',
        {
          room_id: roomId,
          station_name: (stationName || 'Mi Emisora YOUAPP').slice(0, 80),
          host_name: hostName.slice(0, 40),
          city_label: 'Buenos Aires',
          lat: approx.lat,
          lng: approx.lng,
          current_video_id: first.videoId,
          current_title: first.title.slice(0, 120),
          thumbnail_url: `https://i.ytimg.com/vi/${first.videoId}/hqdefault.jpg`,
          share_url: shareUrl,
          listeners_count: 1,
          is_public: true,
          is_continuous: true,
          schedule_json: ordered,
          started_at: startedAtIso,
          expires_at: expiresAtIso,
          last_heartbeat_at: new Date(nowMs).toISOString()
        },
        { Prefer: 'resolution=merge-duplicates' }
      );

      if (!res.ok) {
        onToast?.(`No se pudo crear la sala (${res.errorText || res.status}).`);
        setCreating(false);
        return;
      }

      markVivoRoomAsHost(roomId);
      navigate(`/vivo/${roomId}`);
    } catch {
      onToast?.('No se pudo crear la sala en vivo.');
      setCreating(false);
    }
  };

  return (
    <>
      <div
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          alignItems: 'center',
          gap: '8px',
          flexWrap: 'wrap',
          marginBottom: '8px'
        }}
      >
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
          disabled={creating}
          onClick={() => setWaveModalOpen(true)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '7px',
            padding: '7px 15px',
            borderRadius: '999px',
            border: '1px solid rgba(56, 189, 248, 0.55)',
            background: 'linear-gradient(135deg, rgba(14, 165, 233, 0.28), rgba(15, 23, 42, 0.78))',
            backdropFilter: 'blur(14px)',
            color: '#e0f2fe',
            fontSize: '12px',
            fontWeight: 700,
            cursor: creating ? 'wait' : 'pointer',
            opacity: creating ? 0.75 : 1
          }}
          title="Lanzá tu Onda por WhatsApp, Instagram o en vivo para difundir esta señal"
        >
          {creating ? <Loader2 size={13} color="#38bdf8" /> : <Waves size={13} color="#38bdf8" />}
          <span>{creating ? 'Abriendo Onda…' : 'Lanzar tu Onda'}</span>
        </button>
      </div>

      <LaunchWaveModal
        isOpen={waveModalOpen}
        onClose={() => setWaveModalOpen(false)}
        signalId={signalId || 'mi-senal'}
        signalName={stationName || 'Mi Señal YOUAPP'}
        activeVideoId={currentVideoId}
        incomingWaveId={incomingWaveId}
        buildShareUrl={buildBaseShareUrl}
        onLaunchLiveRoom={handleLaunchCleanVivoRoom}
        onToast={onToast}
      />
    </>
  );
};

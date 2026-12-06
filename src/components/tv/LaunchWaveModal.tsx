import React, { useEffect, useState } from 'react';
import { Eye, Loader2, Radio, Share2, Users, Waves, X } from 'lucide-react';
import {
  appendWaveParamToUrl,
  createSignalWave,
  fetchWavesForSignal,
  recordWaveMetric,
  type SignalWaveSummary
} from '../../lib/tv/atlasSignalWaves';
import { shareContentUniversal } from '../ui/GlobalShareSheet';
import { useStore } from '../../store/useStore';
import { loadPiperProfileConfig } from '../../lib/audio/piperProfileConfig';

interface LaunchWaveModalProps {
  isOpen: boolean;
  onClose: () => void;
  signalId: string;
  signalName: string;
  activeVideoId?: string;
  incomingWaveId?: string | null;
  buildShareUrl: () => string;
  onLaunchLiveRoom?: () => Promise<void> | void;
  onToast?: (msg: string) => void;
}

export const LaunchWaveModal: React.FC<LaunchWaveModalProps> = ({
  isOpen,
  onClose,
  signalId,
  signalName,
  activeVideoId,
  incomingWaveId,
  buildShareUrl,
  onLaunchLiveRoom,
  onToast
}) => {
  const user = useStore((s) => s.user);
  const [summary, setSummary] = useState<SignalWaveSummary | null>(null);
  const [busyMode, setBusyMode] = useState<'share' | 'live' | null>(null);

  useEffect(() => {
    if (!isOpen || !signalId) return;
    let alive = true;
    void fetchWavesForSignal(signalId).then((res) => {
      if (alive) setSummary(res);
    });
    return () => {
      alive = false;
    };
  }, [isOpen, signalId]);

  if (!isOpen) return null;

  const handleLaunchShareWave = async () => {
    if (busyMode) return;
    setBusyMode('share');
    try {
      const creatorName =
        loadPiperProfileConfig().userName ||
        (user?.user_metadata as any)?.full_name ||
        user?.email?.split('@')[0] ||
        'Creador YOUAPP';

      // Si el visitante llegó por una Onda existente y la re-comparte, sumar +1 Compartido a esa Onda
      let waveId = incomingWaveId || null;
      if (waveId) {
        await recordWaveMetric(waveId, 'share');
      } else {
        waveId = await createSignalWave({
          signalId,
          signalName,
          creatorName,
          userId: user?.id,
          mode: 'share'
        });
      }

      const baseUrl = buildShareUrl();
      const finalUrl = waveId ? appendWaveParamToUrl(baseUrl, waveId) : baseUrl;

      onClose();
      await shareContentUniversal({
        title: `🌊 ${signalName} · Mi Onda en YOUAPP`,
        text: `Lancé mi Onda «${signalName}» en YOUAPP TV. Entrá a mirarla y compartila con quien quieras:`,
        url: finalUrl,
        thumbnailUrl:
          activeVideoId && /^[A-Za-z0-9_-]{11}$/.test(activeVideoId)
            ? `https://i.ytimg.com/vi/${activeVideoId}/hqdefault.jpg`
            : undefined,
        badge: 'MI ONDA · YOUAPP TV'
      });
      onToast?.('🌊 ¡Onda lista! Cuando la abran o compartan, lo vas a ver en Mi Onda.');
    } finally {
      setBusyMode(null);
    }
  };

  const handleLaunchLiveWave = async () => {
    if (busyMode || !onLaunchLiveRoom) return;
    setBusyMode('live');
    try {
      const creatorName =
        loadPiperProfileConfig().userName ||
        (user?.user_metadata as any)?.full_name ||
        'Director YOUAPP';
      await createSignalWave({
        signalId,
        signalName,
        creatorName,
        userId: user?.id,
        mode: 'live'
      });
      onClose();
      await onLaunchLiveRoom();
    } finally {
      setBusyMode(null);
    }
  };

  return (
    <div
      className="ya-wave-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Lanzar una Onda en YOUAPP"
      onClick={onClose}
    >
      <div className="ya-wave-modal" onClick={(e) => e.stopPropagation()}>
        <div className="ya-wave-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="ya-wave-icon">
              <Waves size={18} color="#38bdf8" />
            </span>
            <div>
              <h3>Lanzá tu Onda</h3>
              <p>Creá tu Señal · Lanzá tu Onda · Compartí tu mundo</p>
            </div>
          </div>
          <button type="button" className="ya-wave-close" onClick={onClose} aria-label="Cerrar">
            <X size={16} />
          </button>
        </div>

        <div className="ya-wave-signal-pill">
          <strong>{signalName}</strong>
          <span>Invitá a tus contactos por WhatsApp, Instagram o enlace</span>
        </div>

        {/* Métricas reales de «Mi Onda» para esta señal */}
        <div className="ya-wave-stats" aria-label="Propagación de esta Onda">
          <div className="ya-wave-stat">
            <Eye size={14} color="#38bdf8" />
            <strong>{summary?.totalVisits ?? 0}</strong>
            <span>Visitas</span>
          </div>
          <div className="ya-wave-stat">
            <Share2 size={14} color="#34d399" />
            <strong>{summary?.totalShares ?? 0}</strong>
            <span>Compartidos</span>
          </div>
          <div className="ya-wave-stat">
            <Users size={14} color="#f472b6" />
            <strong>{summary?.totalFollowers ?? 0}</strong>
            <span>Seguidores</span>
          </div>
        </div>

        <div className="ya-wave-options">
          <button
            type="button"
            className="ya-wave-opt is-primary"
            disabled={busyMode !== null}
            onClick={() => void handleLaunchShareWave()}
          >
            <div className="ya-wave-opt-icon">
              {busyMode === 'share' ? <Loader2 size={18} /> : <Share2 size={18} color="#38bdf8" />}
            </div>
            <div className="ya-wave-opt-body">
              <strong>Onda para compartir (WhatsApp · Instagram · Link)</strong>
              <span>Cada persona entra cuando quiere y puede volver a propagarla.</span>
            </div>
          </button>

          {onLaunchLiveRoom && (
            <button
              type="button"
              className="ya-wave-opt"
              disabled={busyMode !== null}
              onClick={() => void handleLaunchLiveWave()}
            >
              <div className="ya-wave-opt-icon is-live">
                {busyMode === 'live' ? <Loader2 size={18} /> : <Radio size={18} color="#f87171" />}
              </div>
              <div className="ya-wave-opt-body">
                <strong>Onda en vivo (Sala sincronizada 24/7)</strong>
                <span>Todos sintonizan el mismo video al mismo tiempo en /vivo/…</span>
              </div>
            </button>
          )}
        </div>
      </div>

      <style>{`
        .ya-wave-backdrop {
          position: fixed;
          inset: 0;
          z-index: 99996;
          background: rgba(2, 6, 14, 0.76);
          backdrop-filter: blur(12px);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 16px;
        }
        .ya-wave-modal {
          width: 100%;
          max-width: 460px;
          border-radius: 20px;
          padding: 18px;
          background: rgba(12, 17, 29, 0.97);
          border: 1px solid rgba(56, 189, 248, 0.28);
          box-shadow: 0 24px 64px rgba(0, 0, 0, 0.72);
          color: #f8fafc;
          display: flex;
          flex-direction: column;
          gap: 14px;
        }
        .ya-wave-head {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 10px;
        }
        .ya-wave-icon {
          width: 38px;
          height: 38px;
          border-radius: 12px;
          background: rgba(56, 189, 248, 0.16);
          border: 1px solid rgba(56, 189, 248, 0.35);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .ya-wave-head h3 {
          margin: 0;
          font-size: 16px;
          font-weight: 700;
        }
        .ya-wave-head p {
          margin: 2px 0 0;
          font-size: 11.5px;
          color: #94a3b8;
        }
        .ya-wave-close {
          width: 30px;
          height: 30px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.06);
          color: #cbd5e1;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
        }
        .ya-wave-signal-pill {
          padding: 10px 12px;
          border-radius: 12px;
          background: rgba(255, 255, 255, 0.04);
          border: 1px solid rgba(255, 255, 255, 0.08);
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .ya-wave-signal-pill strong {
          font-size: 13.5px;
          color: #f8fafc;
        }
        .ya-wave-signal-pill span {
          font-size: 11.5px;
          color: #94a3b8;
        }
        .ya-wave-stats {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 8px;
        }
        .ya-wave-stat {
          padding: 10px 8px;
          border-radius: 12px;
          background: rgba(255, 255, 255, 0.04);
          border: 1px solid rgba(255, 255, 255, 0.08);
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 3px;
        }
        .ya-wave-stat strong {
          font-size: 18px;
          font-weight: 700;
          color: #f8fafc;
        }
        .ya-wave-stat span {
          font-size: 11px;
          color: #94a3b8;
        }
        .ya-wave-options {
          display: flex;
          flex-direction: column;
          gap: 9px;
        }
        .ya-wave-opt {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 12px 13px;
          border-radius: 14px;
          border: 1px solid rgba(255, 255, 255, 0.12);
          background: rgba(255, 255, 255, 0.04);
          color: #f8fafc;
          text-align: left;
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .ya-wave-opt.is-primary {
          border-color: rgba(56, 189, 248, 0.5);
          background: linear-gradient(135deg, rgba(14, 165, 233, 0.2), rgba(15, 23, 42, 0.7));
        }
        .ya-wave-opt:hover {
          transform: translateY(-1px);
          border-color: rgba(56, 189, 248, 0.65);
        }
        .ya-wave-opt-icon {
          width: 38px;
          height: 38px;
          border-radius: 11px;
          background: rgba(56, 189, 248, 0.16);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .ya-wave-opt-icon.is-live {
          background: rgba(239, 68, 68, 0.18);
        }
        .ya-wave-opt-body {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .ya-wave-opt-body strong {
          font-size: 13px;
          font-weight: 650;
        }
        .ya-wave-opt-body span {
          font-size: 11.5px;
          color: #94a3b8;
        }
      `}</style>
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';

function postYouTubeRetroCommand(func: string, args: unknown[] = []): void {
  try {
    const frames = document.querySelectorAll('iframe');
    for (const f of Array.from(frames)) {
      const src = String(f.getAttribute('src') || '');
      if (!src.includes('youtube.com') && !src.includes('youtube-nocookie.com')) continue;
      f.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
    }
  } catch {
    // ignore cross-origin edge cases
  }
}

let sharedRetroAudioCtx: AudioContext | null = null;

export function playRetroTvFx(withStatic: boolean, volumePct = 70): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedRetroAudioCtx) sharedRetroAudioCtx = new AudioCtx();
    if (sharedRetroAudioCtx.state === 'suspended') void sharedRetroAudioCtx.resume();
    const now = sharedRetroAudioCtx.currentTime;

    // Clic mecánico de perilla / botón
    const osc = sharedRetroAudioCtx.createOscillator();
    const clickGain = sharedRetroAudioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(46, now + 0.042);
    clickGain.gain.setValueAtTime(0.22, now);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.048);
    osc.connect(clickGain).connect(sharedRetroAudioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.052);

    // Lluvia/estática CRT corta al cambiar de canal
    if (withStatic) {
      const dur = 0.26;
      const len = Math.floor(sharedRetroAudioCtx.sampleRate * dur);
      const buf = sharedRetroAudioCtx.createBuffer(1, len, sharedRetroAudioCtx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.16;
      }
      const src = sharedRetroAudioCtx.createBufferSource();
      src.buffer = buf;
      const gain = sharedRetroAudioCtx.createGain();
      const gainLevel = Math.max(0.06, Math.min(0.36, (volumePct / 100) * 0.34));
      gain.gain.setValueAtTime(gainLevel, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(gain).connect(sharedRetroAudioCtx.destination);
      src.start(now);
    }
  } catch {
    // Web Audio unavailable
  }
}

export interface RetroTvScreenOverlayProps {
  channelNumber: number;
  signalName: string;
  isBw: boolean;
  isPowerOff: boolean;
  volumePct: number;
  staticPulse: number;
}

/**
 * Capa visual CRT 100% no intrusiva (pointer-events: none) sobre el reproductor real.
 * Nunca desmonta ni reinicia el iframe de YouTube.
 */
export const RetroTvScreenOverlay: React.FC<RetroTvScreenOverlayProps> = ({
  channelNumber,
  signalName,
  isBw,
  isPowerOff,
  volumePct,
  staticPulse
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [showStatic, setShowStatic] = useState(false);
  const [showOsd, setShowOsd] = useState(true);

  useEffect(() => {
    setShowOsd(true);
    const t = window.setTimeout(() => setShowOsd(false), 3200);
    return () => window.clearTimeout(t);
  }, [channelNumber, isBw, volumePct, isPowerOff, staticPulse]);

  useEffect(() => {
    if (staticPulse <= 0) return;
    setShowStatic(true);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas) {
      canvas.width = 160;
      canvas.height = 96;
    }
    let frames = 0;
    const interval = window.setInterval(() => {
      if (ctx) {
        const img = ctx.createImageData(160, 96);
        for (let i = 0; i < img.data.length; i += 4) {
          const v = Math.random() * 255;
          img.data[i] = v;
          img.data[i + 1] = v;
          img.data[i + 2] = v;
          img.data[i + 3] = 240;
        }
        ctx.putImageData(img, 0, 0);
      }
      frames++;
      if (frames >= 8) {
        window.clearInterval(interval);
        setShowStatic(false);
      }
    }, 34);
    return () => window.clearInterval(interval);
  }, [staticPulse]);

  const chLabel = `CH ${String(Math.max(1, channelNumber)).padStart(2, '0')}`;

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 24,
        pointerEvents: 'none',
        borderRadius: 14,
        overflow: 'hidden',
        boxShadow:
          'inset 0 0 0 7px #3c2112, inset 0 0 0 11px #14161a, inset 0 0 36px rgba(0,0,0,0.82)',
        backdropFilter: isBw ? 'grayscale(1) contrast(1.16) brightness(1.03)' : undefined,
        WebkitBackdropFilter: isBw ? 'grayscale(1) contrast(1.16) brightness(1.03)' : undefined
      }}
    >
      {/* Líneas suaves de tubo CRT */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'repeating-linear-gradient(0deg, rgba(0,0,0,0.22) 0px, rgba(0,0,0,0.22) 1px, transparent 1px, transparent 3px)'
        }}
      />

      {/* Reflejo curvo de vidrio CRT */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(ellipse at 22% 16%, rgba(255,255,255,0.13) 0%, rgba(255,255,255,0.02) 34%, transparent 62%)'
        }}
      />

      {/* Lluvia/estática CRT al cambiar de canal */}
      <canvas
        ref={canvasRef}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          opacity: showStatic ? 0.92 : 0,
          transition: 'opacity 140ms ease'
        }}
      />

      {/* Cortina de apagado de tubo CRT */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: '#050608',
          opacity: isPowerOff ? 0.98 : 0,
          transition: 'opacity 260ms ease',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center'
        }}
      >
        {isPowerOff && (
          <div
            style={{
              width: 10,
              height: 10,
              borderRadius: '50%',
              background: 'rgba(255,255,255,0.22)',
              boxShadow: '0 0 18px rgba(255,255,255,0.35)'
            }}
          />
        )}
      </div>

      {/* OSD verde clásico arriba derecha */}
      <div
        style={{
          position: 'absolute',
          top: 16,
          right: 18,
          textAlign: 'right',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
          opacity: showOsd && !isPowerOff ? 1 : 0,
          transition: 'opacity 320ms ease',
          textShadow: '0 2px 8px rgba(0,0,0,0.95)'
        }}
      >
        <div
          style={{
            color: '#34d399',
            fontWeight: 800,
            fontSize: 16,
            letterSpacing: '0.12em',
            lineHeight: 1.15
          }}
        >
          {chLabel}
        </div>
        <div style={{ color: 'rgba(167,243,208,0.9)', fontSize: 10, fontWeight: 700 }}>
          {isBw ? 'B&N · MONO' : 'COLOR · STEREO'} · VOL {volumePct}%
        </div>
        {signalName && (
          <div
            style={{
              color: 'rgba(253,230,138,0.88)',
              fontSize: 10,
              marginTop: 2,
              maxWidth: 180,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            }}
          >
            {signalName}
          </div>
        )}
      </div>
    </div>
  );
};

export interface RetroTvControlConsoleProps {
  channelNumber: number;
  totalChannels: number;
  signalName: string;
  currentTitle: string;
  isBw: boolean;
  isPowerOff: boolean;
  volumePct: number;
  onPrevChannel: () => void;
  onNextChannel: () => void;
  onToggleBw: () => void;
  onTogglePower: () => void;
  onChangeVolume: (nextVol: number) => void;
  onClose: () => void;
  headerSlot?: React.ReactNode;
  footerSlot?: React.ReactNode;
}

/**
 * Consola física retro de madera + metal cepillado con perillas giratorias y botones mecánicos.
 * Se renderiza 100% aislada debajo del reproductor (igual que VinylTurntableDeck).
 */
export const RetroTvControlConsole: React.FC<RetroTvControlConsoleProps> = ({
  channelNumber,
  totalChannels,
  signalName,
  currentTitle,
  isBw,
  isPowerOff,
  volumePct,
  onPrevChannel,
  onNextChannel,
  onToggleBw,
  onTogglePower,
  onChangeVolume,
  onClose,
  headerSlot,
  footerSlot
}) => {
  const [knobAngle, setKnobAngle] = useState(0);

  const handleZap = (dir: -1 | 1) => {
    if (isPowerOff) return;
    setKnobAngle((a) => a + dir * 36);
    playRetroTvFx(true, volumePct);
    if (dir > 0) onNextChannel();
    else onPrevChannel();
  };

  const handleVolumeStep = () => {
    if (isPowerOff) return;
    const nextVol = volumePct >= 100 ? 25 : volumePct + 25;
    playRetroTvFx(false, nextVol);
    onChangeVolume(nextVol);
    usePlayerStore.getState().setIsMuted(false, true);
    postYouTubeRetroCommand('unMute');
    postYouTubeRetroCommand('setVolume', [nextVol]);
  };

  const handlePowerClick = () => {
    playRetroTvFx(false, volumePct);
    const nextOff = !isPowerOff;
    onTogglePower();
    if (nextOff) {
      postYouTubeRetroCommand('pauseVideo');
      usePlayerStore.getState().setIsPlaying(false);
    } else {
      postYouTubeRetroCommand('playVideo');
      usePlayerStore.getState().setIsPlaying(true);
    }
  };

  const handleBwClick = () => {
    if (isPowerOff) return;
    playRetroTvFx(false, volumePct);
    onToggleBw();
  };

  const chBadge = `CH ${String(Math.max(1, channelNumber)).padStart(2, '0')}/${String(Math.max(1, totalChannels)).padStart(2, '0')}`;

  return (
    <div
      style={{
        margin: '10px auto 12px',
        width: '100%',
        maxWidth: 680,
        boxSizing: 'border-box',
        overflow: 'hidden',
        borderRadius: 18,
        padding: '12px 12px',
        background:
          'repeating-linear-gradient(92deg, rgba(255,195,130,0.04) 0px, rgba(255,195,130,0.04) 2px, rgba(0,0,0,0.10) 2px, rgba(0,0,0,0.10) 5px), linear-gradient(155deg, #5a351e 0%, #3a2011 50%, #24130a 100%)',
        border: '1px solid rgba(251, 191, 36, 0.24)',
        boxShadow:
          'inset 0 2px 3px rgba(255,220,180,0.22), inset 0 -4px 8px rgba(0,0,0,0.65), 0 14px 28px rgba(0,0,0,0.55)',
        color: '#f8fafc',
        userSelect: 'none'
      }}
    >
      {/* Cabecera de placa metálica */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          marginBottom: 10
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <span
            style={{
              width: 9,
              height: 9,
              borderRadius: '50%',
              flexShrink: 0,
              background: isPowerOff ? '#ef4444' : '#34d399',
              boxShadow: isPowerOff ? '0 0 8px rgba(239,68,68,0.75)' : '0 0 9px rgba(52,211,153,0.9)'
            }}
          />
          <span
            style={{
              fontSize: 11,
              fontWeight: 800,
              letterSpacing: '0.18em',
              color: 'rgba(254, 243, 199, 0.85)',
              textTransform: 'uppercase',
              whiteSpace: 'nowrap'
            }}
          >
            YOUAPP TV · CRT-78
          </span>
          <span
            style={{
              fontSize: 11,
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
              color: '#34d399',
              background: 'rgba(0,0,0,0.45)',
              padding: '2px 7px',
              borderRadius: 6,
              border: '1px solid rgba(52,211,153,0.3)'
            }}
          >
            {chBadge}
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          title="Salir del Modo TV Retro"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            height: 26,
            padding: '0 9px',
            borderRadius: 999,
            border: '1px solid rgba(255,255,255,0.2)',
            background: 'rgba(0,0,0,0.38)',
            color: '#e2e8f0',
            fontSize: 11,
            fontWeight: 700,
            cursor: 'pointer'
          }}
        >
          <X size={12} />
          <span>Salir</span>
        </button>
      </div>

      {/* Panel de metal cepillado con perillas y botonera */}
      {headerSlot && (
        <div style={{ marginBottom: 10 }}>
          {headerSlot}
        </div>
      )}
      <div
        style={{
          borderRadius: 13,
          padding: '10px 12px',
          background:
            'repeating-linear-gradient(0deg, rgba(255,255,255,0.03) 0px, rgba(255,255,255,0.03) 1px, transparent 1px, transparent 3px), linear-gradient(180deg, #32363e 0%, #1d2026 55%, #13161b 100%)',
          border: '1px solid rgba(255,255,255,0.1)',
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.14), inset 0 -2px 6px rgba(0,0,0,0.7)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12
        }}
      >
        {/* Perillas giratorias CANAL y VOL */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
            <button
              type="button"
              onClick={() => handleZap(1)}
              title="Girar dial para cambiar de canal"
              style={{
                width: 48,
                height: 48,
                borderRadius: '50%',
                position: 'relative',
                cursor: 'pointer',
                border: '1px solid rgba(255,255,255,0.24)',
                background: 'radial-gradient(circle at 32% 28%, #525763 0%, #242830 58%, #101216 100%)',
                boxShadow:
                  '0 6px 12px rgba(0,0,0,0.7), inset 0 1px 2px rgba(255,255,255,0.35), inset 0 -2px 4px rgba(0,0,0,0.8)',
                transform: `rotate(${knobAngle}deg)`,
                transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)'
              }}
            >
              <span
                style={{
                  position: 'absolute',
                  top: 6,
                  left: '50%',
                  transform: 'translateX(-50%)',
                  width: 4,
                  height: 15,
                  borderRadius: 99,
                  background: '#fbbf24',
                  boxShadow: '0 0 6px #fbbf24'
                }}
              />
            </button>
            <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.16em', color: '#cbd5e1' }}>
              CANAL
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
            <button
              type="button"
              onClick={handleVolumeStep}
              title={`Volumen ${volumePct}% (tocá para subir/ciclar)`}
              style={{
                width: 42,
                height: 42,
                borderRadius: '50%',
                position: 'relative',
                cursor: 'pointer',
                border: '1px solid rgba(255,255,255,0.22)',
                background: 'radial-gradient(circle at 32% 28%, #525763 0%, #242830 58%, #101216 100%)',
                boxShadow:
                  '0 5px 10px rgba(0,0,0,0.68), inset 0 1px 2px rgba(255,255,255,0.3), inset 0 -2px 4px rgba(0,0,0,0.8)',
                transform: `rotate(${(volumePct - 50) * 2.2}deg)`,
                transition: 'transform 200ms ease'
              }}
            >
              <span
                style={{
                  position: 'absolute',
                  top: 5,
                  left: '50%',
                  transform: 'translateX(-50%)',
                  width: 3.5,
                  height: 12,
                  borderRadius: 99,
                  background: '#34d399'
                }}
              />
            </button>
            <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.12em', color: '#cbd5e1' }}>
              VOL {volumePct}%
            </span>
          </div>
        </div>

        {/* Botonera mecánica táctil */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
          {[
            { label: 'CH -', onClick: () => handleZap(-1), active: false, danger: false },
            { label: 'CH +', onClick: () => handleZap(1), active: false, danger: false },
            { label: isBw ? 'COLOR' : 'B&N', onClick: handleBwClick, active: isBw, danger: false },
            { label: isPowerOff ? 'ENCENDER' : 'PWR', onClick: handlePowerClick, active: false, danger: true }
          ].map((btn) => (
            <button
              key={btn.label}
              type="button"
              onClick={btn.onClick}
              style={{
                minWidth: 54,
                height: 34,
                padding: '0 10px',
                borderRadius: 7,
                border: btn.danger
                  ? '1px solid rgba(244,63,94,0.4)'
                  : btn.active
                    ? '1px solid rgba(251,191,36,0.65)'
                    : '1px solid rgba(255,255,255,0.14)',
                background: btn.active
                  ? 'linear-gradient(180deg, #78350f 0%, #451a03 100%)'
                  : 'linear-gradient(180deg, #3e434e 0%, #22262e 100%)',
                boxShadow:
                  '0 3px 0 #0f1115, 0 5px 8px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.22)',
                color: btn.danger ? '#fda4af' : btn.active ? '#fde68a' : '#f1f5f9',
                fontSize: 11,
                fontWeight: 800,
                letterSpacing: '0.06em',
                cursor: 'pointer'
              }}
            >
              {btn.label}
            </button>
          ))}
        </div>

        {/* Rejilla vintage + título en emisión */}
        <div
          style={{
            flex: '1 1 160px',
            minWidth: 140,
            display: 'flex',
            flexDirection: 'column',
            gap: 4
          }}
        >
          <div
            style={{
              fontSize: 11,
              fontWeight: 700,
              color: '#fef3c7',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            }}
            title={currentTitle}
          >
            {isPowerOff ? 'Tubo CRT apagado · Tocá ENCENDER' : currentTitle || signalName}
          </div>
          <div
            style={{
              height: 16,
              borderRadius: 5,
              border: '1px solid rgba(0,0,0,0.6)',
              backgroundImage: 'radial-gradient(#090a0c 1.25px, transparent 1.25px)',
              backgroundSize: '5px 5px',
              opacity: 0.85
            }}
          />
        </div>
      </div>

      {footerSlot && (
        <div
          style={{
            marginTop: 10,
            paddingTop: 9,
            borderTop: '1px solid rgba(255, 255, 255, 0.12)'
          }}
        >
          {footerSlot}
        </div>
      )}
    </div>
  );
};

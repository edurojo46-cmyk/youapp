import React, { useEffect, useRef, useState } from 'react';
import { Gift, SkipForward, Sparkles, Volume2, VolumeX } from 'lucide-react';
import type { ScheduleBlock } from '../../lib/tv/signalTypes';
import { getWaveThoughtData } from '../../lib/tv/waveThoughtTemplates';
import {
  normalizeSpanishForSpeech,
  speakPiperHostLine,
  stopPiperHostLine
} from '../../lib/audio/piperBrowserTts';

/**
 * Cortina musical cinematográfica cálida (acordes suaves tipo piano eléctrico / pad FM)
 * generada en tiempo real con Web Audio API (0 ms, US$ 0, 100 % libre de derechos).
 * Acompaña la foto y la dedicatoria con volumen suave (ducking si habla ATLAS) y fade-out limpio.
 */
function startWaveThoughtAmbientBed(duckForVoice: boolean): () => void {
  if (typeof window === 'undefined') return () => {};
  const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
  if (!AudioCtx) return () => {};

  let ctx: AudioContext | null = null;
  let stopped = false;
  let chordTimer: number | null = null;
  const activeOscs: OscillatorNode[] = [];

  try {
    ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const master = ctx.createGain();
    const targetGain = duckForVoice ? 0.065 : 0.12;
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(targetGain, ctx.currentTime + 1.1);

    // Filtro pasa-bajos cálido (suaviza armónicos, cero sonido metálico)
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(920, ctx.currentTime);
    filter.Q.setValueAtTime(0.7, ctx.currentTime);

    filter.connect(master);
    master.connect(ctx.destination);

    // Progresión cálida cinematográfica: Fmaj7 -> Cmaj7 -> Am7 -> G6
    const chords: number[][] = [
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [130.81, 196.0, 246.94, 329.63], // Cmaj7
      [110.0, 196.0, 261.63, 329.63],  // Am7
      [196.0, 246.94, 293.66, 329.63]  // G6
    ];

    let step = 0;
    const playChord = () => {
      if (stopped || !ctx) return;
      const now = ctx.currentTime;
      const notes = chords[step % chords.length];
      step += 1;

      for (const freq of notes) {
        const osc = ctx.createOscillator();
        const noteGain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        // Envolvente suave de piano eléctrico / pad (3.4 s)
        noteGain.gain.setValueAtTime(0.0001, now);
        noteGain.gain.linearRampToValueAtTime(0.24 / notes.length, now + 0.55);
        noteGain.gain.exponentialRampToValueAtTime(0.0001, now + 3.5);

        osc.connect(noteGain);
        noteGain.connect(filter);
        osc.start(now);
        osc.stop(now + 3.6);
        activeOscs.push(osc);
      }
    };

    playChord();
    chordTimer = window.setInterval(playChord, 3100);

    return () => {
      if (stopped) return;
      stopped = true;
      if (chordTimer !== null) window.clearInterval(chordTimer);
      try {
        if (ctx && ctx.state !== 'closed') {
          const now = ctx.currentTime;
          master.gain.cancelScheduledValues(now);
          master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
          master.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
          const ctxRef = ctx;
          window.setTimeout(() => {
            for (const o of activeOscs) {
              try {
                o.stop();
              } catch {
                // ignore
              }
            }
            void ctxRef.close().catch(() => {});
          }, 500);
        }
      } catch {
        // ignore
      }
    };
  } catch {
    return () => {};
  }
}

interface WaveThoughtPlayerCardProps {
  block: ScheduleBlock;
  onComplete: () => void;
}

export const WaveThoughtPlayerCard: React.FC<WaveThoughtPlayerCardProps> = ({ block, onComplete }) => {
  const data = getWaveThoughtData(block);
  const [progress, setProgress] = useState(0);
  const [musicMuted, setMusicMuted] = useState(false);
  const stopMusicRef = useRef<(() => void) | null>(null);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (!data) return;
    if (musicMuted) {
      stopMusicRef.current?.();
      stopMusicRef.current = null;
      return;
    }
    const stopBed = startWaveThoughtAmbientBed(Boolean(data.speakWithAntonia));
    stopMusicRef.current = stopBed;
    return () => {
      stopBed();
      if (stopMusicRef.current === stopBed) stopMusicRef.current = null;
    };
  }, [block.id, musicMuted, data?.speakWithAntonia]);

  useEffect(() => {
    if (!data) return;
    completedRef.current = false;
    setProgress(0);
    const totalMs = data.durationSec * 1000;
    const startedAt = Date.now();

    const finishOnce = () => {
      if (completedRef.current) return;
      completedRef.current = true;
      stopMusicRef.current?.();
      stopMusicRef.current = null;
      stopPiperHostLine();
      onCompleteRef.current();
    };

    const tick = window.setInterval(() => {
      const pct = Math.min(100, ((Date.now() - startedAt) / totalMs) * 100);
      setProgress(pct);
    }, 80);

    let fallbackTimer = window.setTimeout(finishOnce, totalMs);

    if (data.speakWithAntonia && data.text) {
      // Dar margen extra por si la frase tarda unos segundos más en leerse
      window.clearTimeout(fallbackTimer);
      fallbackTimer = window.setTimeout(finishOnce, Math.max(totalMs, 18000));
      const cleanRecipient = data.dedicatedTo
        ? normalizeSpanishForSpeech(data.dedicatedTo).replace(/[.!?…\s]+$/g, '')
        : '';
      const cleanBody = normalizeSpanishForSpeech(data.text).replace(/[.!?…\s]+$/g, '');
      const spokenLine = cleanRecipient
        ? cleanBody
          ? `Esta Onda es para ${cleanRecipient}. ${cleanBody}. Seguimos al aire.`
          : `Esta Onda es para ${cleanRecipient}. Seguimos al aire.`
        : cleanBody
          ? `${cleanBody}. Seguimos al aire.`
          : 'Seguimos al aire.';
      void speakPiperHostLine(spokenLine, true).then(() => {
        window.setTimeout(finishOnce, 700);
      });
    }

    return () => {
      window.clearInterval(tick);
      window.clearTimeout(fallbackTimer);
      stopPiperHostLine();
    };
  }, [block.id, data?.text, data?.durationSec, data?.speakWithAntonia]);

  if (!data) return null;
  const { template, text, authorName, dedicatedTo, photoUrl } = data;
  const effectiveTextColor = photoUrl ? '#f8fafc' : template.textColor;
  const effectiveAccentColor = photoUrl ? '#fde68a' : template.accentColor;
  const effectiveBorderColor = photoUrl ? 'rgba(255, 255, 255, 0.32)' : template.borderColor;

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 25,
        background: template.background,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '28px 24px',
        textAlign: 'center',
        overflow: 'hidden'
      }}
      role="region"
      aria-label="Tu Onda en Escrita"
    >
      {photoUrl && (
        <>
          <img
            src={photoUrl}
            alt={dedicatedTo ? `Dedicatoria para ${dedicatedTo}` : 'Foto de Tu Onda en Escrita'}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              transform: 'scale(1.04)',
              zIndex: 0
            }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background:
                'linear-gradient(180deg, rgba(2, 6, 23, 0.44) 0%, rgba(2, 6, 23, 0.68) 55%, rgba(2, 6, 23, 0.84) 100%)',
              zIndex: 1
            }}
          />
        </>
      )}

      <div
        style={{
          position: 'relative',
          zIndex: 2,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          padding: '4px 12px',
          borderRadius: 999,
          border: `1px solid ${effectiveBorderColor}`,
          background: photoUrl ? 'rgba(0, 0, 0, 0.38)' : 'rgba(0, 0, 0, 0.16)',
          color: effectiveAccentColor,
          fontSize: '11px',
          fontWeight: 800,
          letterSpacing: '0.08em',
          marginBottom: '16px'
        }}
      >
        {dedicatedTo ? <Gift size={13} /> : <Sparkles size={12} />}
        <span>{dedicatedTo ? `ONDA DEDICADA · PARA ${dedicatedTo.toUpperCase()}` : 'TU ONDA EN ESCRITA'}</span>
      </div>

      <blockquote
        style={{
          position: 'relative',
          zIndex: 2,
          margin: 0,
          maxWidth: '680px',
          color: effectiveTextColor,
          fontFamily: template.fontFamily,
          fontSize: text.length > 100 ? 'clamp(18px, 3vw, 26px)' : 'clamp(22px, 3.8vw, 34px)',
          fontWeight: 700,
          lineHeight: 1.32,
          textShadow: photoUrl
            ? '0 2px 20px rgba(0, 0, 0, 0.82)'
            : template.id === 'papel'
              ? 'none'
              : '0 2px 18px rgba(0, 0, 0, 0.35)'
        }}
      >
        «{text}»
      </blockquote>

      <div
        style={{
          position: 'relative',
          zIndex: 2,
          marginTop: '18px',
          fontSize: '13px',
          fontWeight: 700,
          color: effectiveAccentColor,
          letterSpacing: '0.03em',
          textShadow: photoUrl ? '0 1px 10px rgba(0, 0, 0, 0.78)' : 'none'
        }}
      >
        — {authorName}
      </div>

      <button
        type="button"
        onClick={() => setMusicMuted((m) => !m)}
        aria-label={musicMuted ? 'Activar música de fondo' : 'Silenciar música de fondo'}
        title={musicMuted ? 'Activar música suave' : 'Silenciar música suave'}
        style={{
          position: 'absolute',
          zIndex: 3,
          left: '14px',
          bottom: '16px',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 5,
          padding: '6px 11px',
          borderRadius: 999,
          border: `1px solid ${effectiveBorderColor}`,
          background: 'rgba(0, 0, 0, 0.42)',
          color: effectiveTextColor,
          fontSize: '11.5px',
          fontWeight: 700,
          cursor: 'pointer'
        }}
      >
        {musicMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
        <span>{musicMuted ? 'Sin música' : 'Música'}</span>
      </button>

      <button
        type="button"
        onClick={() => {
          if (completedRef.current) return;
          completedRef.current = true;
          stopMusicRef.current?.();
          stopMusicRef.current = null;
          stopPiperHostLine();
          onCompleteRef.current();
        }}
        style={{
          position: 'absolute',
          zIndex: 3,
          right: '14px',
          bottom: '16px',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 5,
          padding: '6px 12px',
          borderRadius: 999,
          border: `1px solid ${effectiveBorderColor}`,
          background: 'rgba(0, 0, 0, 0.42)',
          color: effectiveTextColor,
          fontSize: '11.5px',
          fontWeight: 700,
          cursor: 'pointer'
        }}
      >
        <span>Siguiente</span>
        <SkipForward size={13} />
      </button>

      {/* Barra de progreso suave en el borde inferior */}
      <div
        style={{
          position: 'absolute',
          zIndex: 3,
          left: 0,
          right: 0,
          bottom: 0,
          height: '4px',
          background: 'rgba(255, 255, 255, 0.16)'
        }}
      >
        <div
          style={{
            width: `${progress}%`,
            height: '100%',
            background: effectiveAccentColor,
            transition: 'width 80ms linear'
          }}
        />
      </div>
    </div>
  );
};

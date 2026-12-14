import React, { useEffect, useRef, useState } from 'react';
import { Gift, SkipForward, Sparkles } from 'lucide-react';
import type { ScheduleBlock } from '../../lib/tv/signalTypes';
import { getWaveThoughtData } from '../../lib/tv/waveThoughtTemplates';
import {
  normalizeSpanishForSpeech,
  speakPiperHostLine,
  stopPiperHostLine
} from '../../lib/audio/piperBrowserTts';

interface WaveThoughtPlayerCardProps {
  block: ScheduleBlock;
  onComplete: () => void;
}

export const WaveThoughtPlayerCard: React.FC<WaveThoughtPlayerCardProps> = ({ block, onComplete }) => {
  const data = getWaveThoughtData(block);
  const [progress, setProgress] = useState(0);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (!data) return;
    completedRef.current = false;
    setProgress(0);
    const totalMs = data.durationSec * 1000;
    const startedAt = Date.now();

    const finishOnce = () => {
      if (completedRef.current) return;
      completedRef.current = true;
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
  const { template, text, authorName, dedicatedTo } = data;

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
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          padding: '4px 12px',
          borderRadius: 999,
          border: `1px solid ${template.borderColor}`,
          background: 'rgba(0, 0, 0, 0.16)',
          color: template.accentColor,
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
          margin: 0,
          maxWidth: '680px',
          color: template.textColor,
          fontFamily: template.fontFamily,
          fontSize: text.length > 100 ? 'clamp(18px, 3vw, 26px)' : 'clamp(22px, 3.8vw, 34px)',
          fontWeight: 700,
          lineHeight: 1.32,
          textShadow: template.id === 'papel' ? 'none' : '0 2px 18px rgba(0, 0, 0, 0.35)'
        }}
      >
        «{text}»
      </blockquote>

      <div
        style={{
          marginTop: '18px',
          fontSize: '13px',
          fontWeight: 700,
          color: template.accentColor,
          letterSpacing: '0.03em'
        }}
      >
        — {authorName}
      </div>

      <button
        type="button"
        onClick={() => {
          if (completedRef.current) return;
          completedRef.current = true;
          stopPiperHostLine();
          onCompleteRef.current();
        }}
        style={{
          position: 'absolute',
          right: '14px',
          bottom: '16px',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 5,
          padding: '6px 12px',
          borderRadius: 999,
          border: `1px solid ${template.borderColor}`,
          background: 'rgba(0, 0, 0, 0.28)',
          color: template.textColor,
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
            background: template.accentColor,
            transition: 'width 80ms linear'
          }}
        />
      </div>
    </div>
  );
};

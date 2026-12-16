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
  actionLabel?: string;
}

export const WaveThoughtPlayerCard: React.FC<WaveThoughtPlayerCardProps> = ({
  block,
  onComplete,
  actionLabel = 'Siguiente'
}) => {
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

    if (data.speakWithAntonia && (data.text || data.dedicatedTo)) {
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

  const hasText = Boolean(text && text.trim().length > 0);
  const photoOnly = Boolean(photoUrl && !hasText);

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 25,
        background: 'rgba(2, 6, 23, 0.56)',
        backdropFilter: 'blur(4px)',
        WebkitBackdropFilter: 'blur(4px)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px 18px',
        textAlign: 'center',
        overflow: 'hidden'
      }}
      role="region"
      aria-label="Tu Onda en Escrita"
    >
      {/* Tarjeta editorial centrada (deja visible el video de YouTube sonando detrás) */}
      <div
        style={{
          position: 'relative',
          width: photoUrl ? 'min(94%, 660px)' : 'min(92%, 640px)',
          height: photoUrl ? 'min(84%, 380px)' : undefined,
          minHeight: photoUrl ? '230px' : undefined,
          borderRadius: '22px',
          background: photoUrl ? '#050814' : template.background,
          border: `1px solid ${effectiveBorderColor}`,
          boxShadow: '0 22px 54px rgba(0, 0, 0, 0.58)',
          padding: photoUrl ? '14px 18px 16px' : '26px 24px 24px',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: photoUrl ? 'space-between' : 'center'
        }}
      >
        {photoUrl && (
          <>
            {/* Capa 1: Fondo ambiental suavemente desenfocado (rellena bordes sin franjas negras) */}
            <img
              src={photoUrl}
              alt=""
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                transform: 'scale(1.14)',
                filter: 'blur(22px) brightness(0.42) saturate(1.15)',
                zIndex: 0
              }}
            />
            {/* Capa 2: Foto protagonista 100 % entera y nítida (nunca recorta cabezas ni deforma) */}
            <img
              src={photoUrl}
              alt={dedicatedTo ? `Dedicatoria para ${dedicatedTo}` : 'Foto de Tu Onda en Escrita'}
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'contain',
                objectPosition: 'center center',
                zIndex: 1
              }}
            />
            {/* Velo suave solo en el tercio inferior para que el texto se lea sin tapar rostros */}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: photoOnly
                  ? 'linear-gradient(180deg, rgba(2, 6, 23, 0.24) 0%, rgba(2, 6, 23, 0) 28%, rgba(2, 6, 23, 0) 72%, rgba(2, 6, 23, 0.52) 100%)'
                  : 'linear-gradient(180deg, rgba(2, 6, 23, 0.28) 0%, rgba(2, 6, 23, 0.04) 36%, rgba(2, 6, 23, 0.56) 72%, rgba(2, 6, 23, 0.86) 100%)',
                zIndex: 2
              }}
            />
          </>
        )}

        {dedicatedTo ? (
          <div
            style={{
              position: 'relative',
              zIndex: 3,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '4px 12px',
              borderRadius: 999,
              border: `1px solid ${effectiveBorderColor}`,
              background: photoUrl ? 'rgba(2, 6, 23, 0.52)' : 'rgba(0, 0, 0, 0.18)',
              backdropFilter: photoUrl ? 'blur(8px)' : undefined,
              color: effectiveAccentColor,
              fontSize: '11px',
              fontWeight: 800,
              letterSpacing: '0.08em',
              marginBottom: photoUrl ? 0 : '14px'
            }}
          >
            <Gift size={13} />
            <span>{`PARA ${dedicatedTo.toUpperCase()}`}</span>
          </div>
        ) : (
          <div aria-hidden="true" />
        )}

        <div
          style={{
            position: 'relative',
            zIndex: 3,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: hasText ? '8px' : 0,
            width: '100%'
          }}
        >
          {hasText && (
            <blockquote
              style={{
                margin: 0,
                maxWidth: '580px',
                color: effectiveTextColor,
                fontFamily: template.fontFamily,
                fontSize: photoUrl
                  ? text.length > 90
                    ? 'clamp(14px, 2.2vw, 18px)'
                    : 'clamp(16px, 2.6vw, 22px)'
                  : text.length > 100
                    ? 'clamp(17px, 2.7vw, 24px)'
                    : 'clamp(20px, 3.4vw, 30px)',
                fontWeight: 700,
                lineHeight: 1.3,
                textShadow: photoUrl
                  ? '0 2px 16px rgba(0, 0, 0, 0.92)'
                  : template.id === 'papel'
                    ? 'none'
                    : '0 2px 18px rgba(0, 0, 0, 0.35)'
              }}
            >
              «{text}»
            </blockquote>
          )}

          <div
            style={{
              marginTop: photoUrl ? 0 : '14px',
              fontSize: '12.5px',
              fontWeight: 700,
              color: effectiveAccentColor,
              letterSpacing: '0.03em',
              textShadow: photoUrl ? '0 1px 10px rgba(0, 0, 0, 0.9)' : 'none'
            }}
          >
            — {authorName}
          </div>
        </div>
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
          zIndex: 3,
          right: '14px',
          bottom: '16px',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 5,
          padding: '6px 12px',
          borderRadius: 999,
          border: `1px solid ${effectiveBorderColor}`,
          background: 'rgba(0, 0, 0, 0.48)',
          color: effectiveTextColor,
          fontSize: '11.5px',
          fontWeight: 700,
          cursor: 'pointer'
        }}
      >
        <span>{actionLabel}</span>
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

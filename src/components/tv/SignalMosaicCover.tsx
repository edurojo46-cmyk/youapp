import type { CSSProperties, SyntheticEvent } from 'react';

interface SignalMosaicCoverProps {
  thumbs: string[];
  alt: string;
}

/**
 * Normaliza miniaturas de YouTube a mqdefault.jpg (16:9 puro SIN barras negras
 * y sin variantes custom que YouTube bloquea con ERR_BLOCKED_BY_ORB).
 */
function toBorderlessThumb(url: string): string {
  const ytCustom = url.match(/https?:\/\/i\.ytimg\.com\/vi(?:_webp)?\/([A-Za-z0-9_-]{11})\/(?:hq720_custom|hqdefault|sddefault|maxresdefault)[^"'\s]*/i);
  if (ytCustom?.[1]) {
    return `https://i.ytimg.com/vi/${ytCustom[1]}/mqdefault.jpg`;
  }
  return url.replace(/\/hqdefault\.jpg(\?.*)?$/i, '/mqdefault.jpg$1');
}

function handleMosaicImgError(e: SyntheticEvent<HTMLImageElement>) {
  const img = e.currentTarget;
  const stage = img.dataset.fbStage || '0';
  if (stage === '0') {
    img.dataset.fbStage = '1';
    const m = img.src.match(/\/vi(?:_webp)?\/([A-Za-z0-9_-]{11})\//);
    if (m?.[1]) {
      img.src = `https://i.ytimg.com/vi/${m[1]}/hqdefault.jpg`;
      return;
    }
  }
  img.style.visibility = 'hidden';
}

export function extractSignalScheduleThumbs(
  schedule?: Array<{ contentItem?: Record<string, unknown> }> | null,
  max = 3
): string[] {
  if (!Array.isArray(schedule) || schedule.length === 0) return [];
  const out: string[] = [];
  const seen = new Set<string>();

  for (const blk of schedule) {
    if (out.length >= max) break;
    const item = blk?.contentItem as
      | { thumbnailUrl?: string; thumbnail?: string; providerId?: string; id?: string }
      | undefined;
    if (!item) continue;
    const ytId = String(item.providerId || item.id || '').trim();
    const rawUrl =
      (typeof item.thumbnailUrl === 'string' && item.thumbnailUrl.trim()) ||
      (typeof item.thumbnail === 'string' && item.thumbnail.trim()) ||
      (/^[A-Za-z0-9_-]{11}$/.test(ytId) ? `https://i.ytimg.com/vi/${ytId}/mqdefault.jpg` : '');
    const url = rawUrl ? toBorderlessThumb(rawUrl) : '';
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push(url);
  }
  return out;
}

const imgStyle: CSSProperties = {
  width: '100%',
  height: '100%',
  objectFit: 'cover',
  objectPosition: 'center center',
  transform: 'scale(1.04)',
  display: 'block'
};

/**
 * Portada editorial tipo "Mosaico de Señal" sin barras negras:
 * - Usa mqdefault.jpg (16:9 real de YouTube sin letterbox) y divisores finos de vidrio (1px).
 * - 1 miniatura: portada clásica completa.
 * - 2 miniaturas: división 58% izquierda + 42% derecha.
 * - 3+ miniaturas: 62% izquierda (video principal) + 38% derecha con 2 miniaturas apiladas.
 */
export function SignalMosaicCover({ thumbs, alt }: SignalMosaicCoverProps) {
  const clean = thumbs.filter(Boolean).map(toBorderlessThumb);
  if (clean.length === 0) return null;

  if (clean.length === 1) {
    return <img src={clean[0]} alt={alt} loading="lazy" referrerPolicy="no-referrer" style={imgStyle} onError={handleMosaicImgError} />;
  }

  if (clean.length === 2) {
    return (
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'grid',
          gridTemplateColumns: '58fr 42fr',
          gap: 0,
          overflow: 'hidden'
        }}
      >
        <div
          style={{
            overflow: 'hidden',
            width: '100%',
            height: '100%',
            borderRight: '1px solid rgba(255, 255, 255, 0.24)'
          }}
        >
          <img src={clean[0]} alt={alt} loading="lazy" referrerPolicy="no-referrer" style={imgStyle} onError={handleMosaicImgError} />
        </div>
        <div style={{ overflow: 'hidden', width: '100%', height: '100%' }}>
          <img src={clean[1]} alt="" loading="lazy" referrerPolicy="no-referrer" style={imgStyle} onError={handleMosaicImgError} />
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        display: 'grid',
        gridTemplateColumns: '62fr 38fr',
        gap: 0,
        overflow: 'hidden'
      }}
    >
      <div
        style={{
          overflow: 'hidden',
          width: '100%',
          height: '100%',
          borderRight: '1px solid rgba(255, 255, 255, 0.24)'
        }}
      >
        <img src={clean[0]} alt={alt} loading="lazy" referrerPolicy="no-referrer" style={imgStyle} onError={handleMosaicImgError} />
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateRows: '1fr 1fr',
          gap: 0,
          width: '100%',
          height: '100%',
          overflow: 'hidden'
        }}
      >
        <div
          style={{
            overflow: 'hidden',
            width: '100%',
            height: '100%',
            borderBottom: '1px solid rgba(255, 255, 255, 0.24)'
          }}
        >
          <img src={clean[1]} alt="" loading="lazy" referrerPolicy="no-referrer" style={imgStyle} onError={handleMosaicImgError} />
        </div>
        <div style={{ overflow: 'hidden', width: '100%', height: '100%' }}>
          <img src={clean[2]} alt="" loading="lazy" referrerPolicy="no-referrer" style={imgStyle} onError={handleMosaicImgError} />
        </div>
      </div>
    </div>
  );
}

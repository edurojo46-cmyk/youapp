import type { CSSProperties } from 'react';

interface SignalMosaicCoverProps {
  thumbs: string[];
  alt: string;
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
    const url =
      (typeof item.thumbnailUrl === 'string' && item.thumbnailUrl.trim()) ||
      (typeof item.thumbnail === 'string' && item.thumbnail.trim()) ||
      (/^[A-Za-z0-9_-]{11}$/.test(ytId) ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : '');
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
  display: 'block'
};

/**
 * Portada editorial tipo "Mosaico de Señal":
 * - 1 miniatura: portada clásica completa.
 * - 2 miniaturas: división 58% izquierda + 42% derecha.
 * - 3+ miniaturas: 60% izquierda (video principal) + 40% derecha con 2 miniaturas apiladas.
 */
export function SignalMosaicCover({ thumbs, alt }: SignalMosaicCoverProps) {
  const clean = thumbs.filter(Boolean);
  if (clean.length === 0) return null;

  if (clean.length === 1) {
    return <img src={clean[0]} alt={alt} loading="lazy" referrerPolicy="no-referrer" style={imgStyle} />;
  }

  if (clean.length === 2) {
    return (
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'grid',
          gridTemplateColumns: '58fr 42fr',
          gap: 2,
          background: '#050811'
        }}
      >
        <div style={{ overflow: 'hidden', width: '100%', height: '100%' }}>
          <img src={clean[0]} alt={alt} loading="lazy" referrerPolicy="no-referrer" style={imgStyle} />
        </div>
        <div style={{ overflow: 'hidden', width: '100%', height: '100%' }}>
          <img src={clean[1]} alt="" loading="lazy" referrerPolicy="no-referrer" style={imgStyle} />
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
        gridTemplateColumns: '60fr 40fr',
        gap: 2,
        background: '#050811'
      }}
    >
      <div style={{ overflow: 'hidden', width: '100%', height: '100%' }}>
        <img src={clean[0]} alt={alt} loading="lazy" referrerPolicy="no-referrer" style={imgStyle} />
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateRows: '1fr 1fr',
          gap: 2,
          width: '100%',
          height: '100%',
          overflow: 'hidden'
        }}
      >
        <div style={{ overflow: 'hidden', width: '100%', height: '100%' }}>
          <img src={clean[1]} alt="" loading="lazy" referrerPolicy="no-referrer" style={imgStyle} />
        </div>
        <div style={{ overflow: 'hidden', width: '100%', height: '100%' }}>
          <img src={clean[2]} alt="" loading="lazy" referrerPolicy="no-referrer" style={imgStyle} />
        </div>
      </div>
    </div>
  );
}

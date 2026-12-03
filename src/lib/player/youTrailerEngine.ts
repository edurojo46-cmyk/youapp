import { getMomentsForVideo } from '../moments/momentEngine';

export interface YouTrailerScene {
  start: number;
  end: number;
  label: string;
}

const TRAILER_LABELS_5 = ['Gancho', 'Contexto', 'Clave', 'Clímax', 'Cierre'];
const TRAILER_LABELS_4 = ['Gancho', 'Desarrollo', 'Clímax', 'Cierre'];
const TRAILER_LABELS_3 = ['Inicio', 'Clave', 'Final'];

/**
 * Genera un "YOU Trailer" de ~2 minutos (120 s) con 3 a 5 escenas esenciales
 * usando momentos semánticos existentes en Supabase (`video_moments`) o,
 * si el video todavía no fue analizado, una curva narrativa de 5 actos.
 */
export async function generateYouTrailerScenes(params: {
  videoId: string;
  durationSec: number;
  provider?: 'youtube' | 'vimeo' | 'archive';
  title?: string;
}): Promise<{ scenes: YouTrailerScene[]; totalSec: number; source: 'semantic' | 'narrative' }> {
  const safeDur = Math.max(60, Math.floor(params.durationSec || 600));
  const prov = params.provider || 'youtube';

  // 1. Intentar momentos semánticos reales si el video es largo (>= 4 min)
  if (params.videoId && safeDur >= 240) {
    try {
      const res = await getMomentsForVideo({
        blockId: `trailer-${params.videoId}`,
        provider: prov,
        providerContentId: params.videoId,
        title: params.title || 'Video',
        durationSec: safeDur,
        autoplay: false
      });
      if (!res.isFallback && res.moments.length >= 3) {
        const count = Math.min(5, res.moments.length);
        const segLen = Math.max(18, Math.min(30, Math.round(120 / count)));
        const scenes: YouTrailerScene[] = [];
        for (let i = 0; i < count; i += 1) {
          const m = res.moments[i];
          const s = Math.max(0, Math.min(safeDur - 12, Math.floor(m.startSec || 0)));
          const e = Math.min(safeDur - 2, s + segLen);
          if (e > s + 5) {
            scenes.push({
              start: s,
              end: e,
              label: (m.title || TRAILER_LABELS_5[i] || `Escena ${i + 1}`).slice(0, 22)
            });
          }
        }
        if (scenes.length >= 3) {
          const totalSec = scenes.reduce((acc, sc) => acc + (sc.end - sc.start), 0);
          return { scenes, totalSec, source: 'semantic' };
        }
      }
    } catch {
      // fallback a estructura narrativa
    }
  }

  // 2. Estructura narrativa automática de 2 minutos (120 s) sin solapamientos
  if (safeDur >= 240) {
    // 5 escenas x 24 s = 120 s exactos
    const segLen = 24;
    const anchors = [
      Math.min(18, Math.floor(safeDur * 0.03)),
      Math.floor(safeDur * 0.24),
      Math.floor(safeDur * 0.48),
      Math.floor(safeDur * 0.72),
      Math.min(safeDur - segLen - 3, Math.floor(safeDur * 0.88))
    ];
    const scenes: YouTrailerScene[] = [];
    let lastEnd = -1;
    anchors.forEach((rawStart, idx) => {
      const s = Math.max(lastEnd + 2, Math.min(safeDur - 10, rawStart));
      const e = Math.min(safeDur - 2, s + segLen);
      if (e > s + 5) {
        scenes.push({ start: s, end: e, label: TRAILER_LABELS_5[idx] || `Escena ${idx + 1}` });
        lastEnd = e;
      }
    });
    const totalSec = scenes.reduce((acc, sc) => acc + (sc.end - sc.start), 0);
    return { scenes, totalSec, source: 'narrative' };
  }

  if (safeDur >= 140) {
    // 4 escenas x 22 s = ~88 s
    const segLen = 22;
    const anchors = [
      6,
      Math.floor(safeDur * 0.28),
      Math.floor(safeDur * 0.56),
      Math.max(0, safeDur - segLen - 4)
    ];
    const scenes: YouTrailerScene[] = [];
    let lastEnd = -1;
    anchors.forEach((rawStart, idx) => {
      const s = Math.max(lastEnd + 2, Math.min(safeDur - 8, rawStart));
      const e = Math.min(safeDur - 2, s + segLen);
      if (e > s + 4) {
        scenes.push({ start: s, end: e, label: TRAILER_LABELS_4[idx] || `Escena ${idx + 1}` });
        lastEnd = e;
      }
    });
    const totalSec = scenes.reduce((acc, sc) => acc + (sc.end - sc.start), 0);
    return { scenes, totalSec, source: 'narrative' };
  }

  // Video corto (< 2:20): 3 escenas rápidas
  const segLen = Math.max(10, Math.floor(safeDur / 5));
  const anchors = [2, Math.floor(safeDur * 0.42), Math.max(0, safeDur - segLen - 2)];
  const scenes: YouTrailerScene[] = [];
  let lastEnd = -1;
  anchors.forEach((rawStart, idx) => {
    const s = Math.max(lastEnd + 1, Math.min(safeDur - 6, rawStart));
    const e = Math.min(safeDur - 1, s + segLen);
    if (e > s + 3) {
      scenes.push({ start: s, end: e, label: TRAILER_LABELS_3[idx] || `Escena ${idx + 1}` });
      lastEnd = e;
    }
  });
  const totalSec = scenes.reduce((acc, sc) => acc + (sc.end - sc.start), 0);
  return { scenes, totalSec, source: 'narrative' };
}

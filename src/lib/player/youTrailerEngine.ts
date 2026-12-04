import { getMomentsForVideo } from '../moments/momentEngine';
import { supabaseAnonKey, supabaseUrl } from '../supabase';

export interface YouTrailerScene {
  start: number;
  end: number;
  label: string;
}

export type YouTrailerPresetSec = 60 | 120 | 240;

const TRAILER_LABELS_5 = ['Gancho', 'Contexto', 'Clave', 'Clímax', 'Cierre'];
const TRAILER_LABELS_4 = ['Gancho', 'Desarrollo', 'Clímax', 'Cierre'];
const TRAILER_LABELS_3 = ['Inicio', 'Clave', 'Final'];

/**
 * Genera un "YOU Trailer" de 1 min (60 s), 2 min (120 s) o 4 min (240 s)
 * con 3 a 5 escenas esenciales usando momentos semánticos de `video_moments`
 * o la curva narrativa automática de 5 actos.
 */
export async function generateYouTrailerScenes(params: {
  videoId: string;
  durationSec: number;
  targetSeconds?: YouTrailerPresetSec;
  provider?: 'youtube' | 'vimeo' | 'archive';
  title?: string;
}): Promise<{ scenes: YouTrailerScene[]; totalSec: number; source: 'semantic' | 'narrative' }> {
  const safeDur = Math.max(60, Math.floor(params.durationSec || 600));
  const targetSec = Math.min(Math.floor(safeDur * 0.72), params.targetSeconds || 120);
  const prov = params.provider || 'youtube';

  // 0. Consultar capítulos/transcripción real desde `video-smart-summary` (US$ 0, timeout 2.2s para no frenar nunca)
  if (prov === 'youtube' && /^[A-Za-z0-9_-]{11}$/.test(params.videoId || '')) {
    try {
      const smartRes = await fetch(`${supabaseUrl}/functions/v1/video-smart-summary`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`
        },
        body: JSON.stringify({
          videoId: params.videoId,
          title: params.title || '',
          durationSec: safeDur
        }),
        signal: AbortSignal.timeout(2200)
      });
      if (smartRes.ok) {
        const smart = await smartRes.json().catch(() => null);
        if (
          smart?.ok &&
          (smart.source === 'gemini' || smart.source === 'transcript' || smart.source === 'chapters') &&
          Array.isArray(smart.scenes) &&
          smart.scenes.length >= 3
        ) {
          const segLen = Math.max(12, Math.min(52, Math.round(targetSec / smart.scenes.length)));
          const scenes: YouTrailerScene[] = smart.scenes.slice(0, 5).map((sc: any, idx: number) => {
            const s = Math.max(0, Math.min(safeDur - 10, Math.floor(Number(sc.start) || 0)));
            const e = Math.min(safeDur - 2, s + segLen);
            return {
              start: s,
              end: e > s + 4 ? e : Math.min(safeDur - 1, s + 15),
              label: String(sc.label || TRAILER_LABELS_5[idx] || `Escena ${idx + 1}`).slice(0, 22)
            };
          });
          const totalSec = scenes.reduce((acc, sc) => acc + (sc.end - sc.start), 0);
          return { scenes, totalSec, source: 'semantic' };
        }
      }
    } catch {
      // fallback local
    }
  }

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
        const segLen = Math.max(12, Math.min(55, Math.round(targetSec / count)));
        const scenes: YouTrailerScene[] = [];
        let lastEnd = -1;
        for (let i = 0; i < count; i += 1) {
          const m = res.moments[i];
          const s = Math.max(lastEnd + 2, Math.min(safeDur - 10, Math.floor(m.startSec || 0)));
          const e = Math.min(safeDur - 2, s + segLen);
          if (e > s + 5) {
            scenes.push({
              start: s,
              end: e,
              label: (m.title || TRAILER_LABELS_5[i] || `Escena ${i + 1}`).slice(0, 22)
            });
            lastEnd = e;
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

  // 2. Estructura narrativa automática de 5 actos (1m = 5x12s, 2m = 5x24s, 4m = 5x48s)
  if (safeDur >= 220) {
    const segLen = Math.max(12, Math.min(52, Math.round(targetSec / 5)));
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

  if (safeDur >= 130) {
    const segLen = Math.max(12, Math.min(28, Math.round(targetSec / 4)));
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

  const segLen = Math.max(8, Math.floor(targetSec / 3));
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

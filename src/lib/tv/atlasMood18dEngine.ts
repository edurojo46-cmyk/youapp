// ============================================================================
// ATLAS MOOD 18D ENGINE V1 — Ondas por Clima, Momento, Energía y Textura (US$ 0)
// - Aprovecha las 9.882+ joyas Diamante ya entendidas en 18D en `youapp_index`
// - Secuencia con arco narrativo real: apertura -> corazón/puente -> cierre
// - Soporta curva de energía ascendente ("que arranque suave y vaya subiendo")
// - Pasa siempre por `finalizeMusicWave` (cero repeticiones < 500 temas)
// ============================================================================

import { supabaseAnonKey, supabaseUrl } from '../supabase';
import type { CustomSignal, ScheduleBlock } from './signalTypes';
import { finalizeMusicWave } from './atlasMusicWaveFinalizer';

export interface AtlasMood18dIntent {
  label: string;
  spokenIntro: string;
  requiredTags: string[];
  preferredTags: string[];
  ascendingEnergy?: boolean;
}

/** Construye un AtlasMood18dIntent directamente desde la interpretación semántica libre de ATLAS IA */
export function buildMood18dIntentFromAi(params: {
  topic?: string;
  reply?: string;
  momento?: string;
  mood?: string;
  textura?: string;
  energia?: number;
  ascendingEnergy?: boolean;
}): AtlasMood18dIntent {
  const requiredTags = ['indice:diamante'];
  const preferredTags: string[] = [];
  if (params.momento) requiredTags.push(`momento:${params.momento}`);
  if (params.mood) {
    if (requiredTags.length < 2) requiredTags.push(`mood:${params.mood}`);
    else preferredTags.push(`mood:${params.mood}`);
  }
  if (params.textura) preferredTags.push(`textura:${params.textura}`);
  if (params.energia && params.energia >= 1 && params.energia <= 5) {
    preferredTags.push(`energia:${params.energia}`);
  }
  const cleanTitle = String(params.topic || '').trim();
  return {
    label: cleanTitle ? `Onda ATLAS · ${cleanTitle}` : 'Onda ATLAS a tu medida',
    spokenIntro: String(params.reply || 'Ahí te armé una onda justa para este momento.').trim(),
    requiredTags,
    preferredTags,
    ascendingEnergy: Boolean(params.ascendingEnergy)
  };
}

const SPECIFIC_GENRE_OR_VAULT_RE =
  /\b(tango|cumbia|cuarteto|salsa|folklore|folclore|bolero|jazz|blues|reggae|bossa|rock\s+nacional|rock\s+clasico|metal|trap|rap|reggaeton|diamante|platino|oro|joyas|cine|pelicula|documental|noticia|noticias|tiny\s+desk|kexp)\b/i;

/**
 * Detecta si el pedido humano describe un CLIMA, MOMENTO, ENERGÍA o TEXTURA
 * (en lugar de un género o artista específico).
 */
export function detectAtlasMood18dIntent(rawQuery: string): AtlasMood18dIntent | null {
  const q = String(rawQuery || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  if (q.length < 4) return null;
  if (SPECIFIC_GENRE_OR_VAULT_RE.test(q)) return null;

  const ascendingEnergy = /\b(vaya\s+subiendo|subiendo\s+(la\s+)?energia|de\s+menor\s+a\s+mayor|arran(ca|que)\s+(tranquil|suav))\b/i.test(q);

  if (ascendingEnergy) {
    return {
      label: 'Onda 18D · Energía en Ascenso',
      spokenIntro: 'Armando una onda que arranca suave y va subiendo la energía.',
      requiredTags: ['indice:diamante'],
      preferredTags: ['rol:apertura', 'rol:corazon', 'rol:cierre'],
      ascendingEnergy: true
    };
  }
  if (/\b(estudiar|concentr|trabajar|foco|leer|lectura|oficina)\b/i.test(q)) {
    return {
      label: 'Onda 18D · Foco & Concentración',
      spokenIntro: 'Te armé una onda tranquila para concentrarte sin distracciones.',
      requiredTags: ['indice:diamante', 'momento:foco'],
      preferredTags: ['mood:calma', 'textura:acustico', 'energia:1', 'energia:2', 'audio-ok']
    };
  }
  if (/\b(noche|nocturn|madrugada|manejar\s+de\s+noche|bajar\s+un\s+cambio|dormir|descansar|relax|relajar)\b/i.test(q)) {
    return {
      label: 'Onda 18D · Noche & Calma',
      spokenIntro: 'Ahí va una onda nocturna y cálida para bajar un cambio.',
      requiredTags: ['indice:diamante', 'momento:noche'],
      preferredTags: ['mood:calma', 'mood:intimo', 'textura:calido', 'energia:1', 'energia:2']
    };
  }
  if (/\b(manana|desayun|arrancar\s+el\s+dia|buen\s+dia|despertar)\b/i.test(q)) {
    return {
      label: 'Onda 18D · Mañana Luminosa',
      spokenIntro: 'Arrancamos la mañana con buena energía y canciones cálidas.',
      requiredTags: ['indice:diamante', 'momento:manana'],
      preferredTags: ['mood:alegre', 'mood:luminoso', 'energia:2', 'energia:3']
    };
  }
  if (/\b(entrenar|correr|running|gimnasio|gym|cardio|arriba\s+el\s+animo|alta\s+energia|fiesta)\b/i.test(q)) {
    return {
      label: 'Onda 18D · Energía Arriba',
      spokenIntro: 'Subimos la energía al máximo con esta onda.',
      requiredTags: ['indice:diamante', 'momento:entrenar'],
      preferredTags: ['energia:4', 'energia:5', 'mood:energetico', 'mood:epico']
    };
  }
  if (/\b(acustic|calid|cocinar|vino|cena|sobremesa|intimo|intima|fog[oó]n)\b/i.test(q)) {
    return {
      label: 'Onda 18D · Acústico & Cálido',
      spokenIntro: 'Te preparé una onda acústica y cálida para disfrutar sin apuro.',
      requiredTags: ['indice:diamante', 'textura:acustico'],
      preferredTags: ['textura:calido', 'mood:intimo', 'energia:2', 'energia:3']
    };
  }
  if (/\b(melancol|lluvia|nostalg|triste|pensar|reflexion)\b/i.test(q)) {
    return {
      label: 'Onda 18D · Melancolía & Nostalgia',
      spokenIntro: 'Una onda íntima de melancolía y buenas letras para acompañar el momento.',
      requiredTags: ['indice:diamante', 'mood:melancolico'],
      preferredTags: ['mood:nostalgico', 'textura:calido', 'energia:1', 'energia:2']
    };
  }
  if (/\b(pantalla\s+apagada|solo\s+audio|para\s+escuchar\s+sin\s+mirar)\b/i.test(q)) {
    return {
      label: 'Onda 18D · Audio Puro',
      spokenIntro: 'Listo, una selección pensada para disfrutar con la pantalla apagada.',
      requiredTags: ['indice:diamante', 'audio-ok'],
      preferredTags: ['mood:calma', 'textura:calido', 'energia:2', 'energia:3']
    };
  }
  return null;
}

function extractEnergy(tags: string[]): number {
  const t = tags.find((x) => /^energia:[1-5]$/.test(x));
  return t ? Number(t.split(':')[1]) : 3;
}

export async function buildAtlasMood18dSignal(
  intent: AtlasMood18dIntent,
  targetCount = 12
): Promise<CustomSignal | null> {
  if (!supabaseUrl || !supabaseAnonKey) return null;
  const base = String(supabaseUrl).replace(/\/+$/, '');
  const encTags = encodeURIComponent(`{${intent.requiredTags.map((t) => `"${t}"`).join(',')}}`);

  try {
    const res = await fetch(
      `${base}/rest/v1/youapp_index?select=video_id,title,creator_name,description,thumbnail_url,duration_seconds,views,tags&provider=eq.youtube&embeddable=eq.true&duration_seconds=gte.110&duration_seconds=lte.660&tags=cs.${encTags}&order=views.desc.nullslast&limit=260`,
      {
        headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${supabaseAnonKey}` },
        signal: AbortSignal.timeout(6500)
      }
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as any[];
    if (!Array.isArray(rows) || rows.length === 0) return null;

    // Puntuar cada candidato según coincidencia con las dimensiones 18D preferidas + frescura
    const scored = rows
      .filter((r) => r?.video_id && /^[A-Za-z0-9_-]{11}$/.test(String(r.video_id)))
      .map((r) => {
        const tags: string[] = Array.isArray(r.tags) ? r.tags : [];
        let score = Math.random() * 14;
        for (const pref of intent.preferredTags) {
          if (tags.includes(pref)) score += 18;
        }
        if (tags.includes('calidad:oro')) score += 10;
        const energy = extractEnergy(tags);
        const role = tags.includes('rol:apertura')
          ? 'apertura'
          : tags.includes('rol:cierre')
            ? 'cierre'
            : tags.includes('rol:puente')
              ? 'puente'
              : 'corazon';
        return { r, tags, score, energy, role };
      })
      .sort((a, b) => b.score - a.score);

    // Arco narrativo 18D: Apertura #1 -> Corazón/Puente -> Cierre #12 (o energía ascendente)
    let ordered = scored.slice(0, 48);
    if (intent.ascendingEnergy) {
      ordered = [...ordered].sort((a, b) => a.energy - b.energy);
    } else {
      const opener = ordered.find((x) => x.role === 'apertura');
      const closer = ordered.find((x) => x.role === 'cierre' && x !== opener);
      const middle = ordered.filter((x) => x !== opener && x !== closer);
      ordered = [
        ...(opener ? [opener] : []),
        ...middle,
        ...(closer ? [closer] : [])
      ];
    }

    // Embudo único anti-repetición (< 500 temas) y diversidad de canales
    const waveInput = ordered.map(({ r }) => ({
      videoId: String(r.video_id),
      title: String(r.title || 'Joya ATLAS 18D'),
      channelName: String(r.creator_name || 'ATLAS 18D'),
      channelTitle: String(r.creator_name || 'ATLAS 18D'),
      description: String(r.description || ''),
      thumbnailUrl: String(r.thumbnail_url || `https://i.ytimg.com/vi/${r.video_id}/hqdefault.jpg`),
      durationSec: Number(r.duration_seconds || 240),
      views: Number(r.views || 0),
      tags: Array.isArray(r.tags) ? r.tags : []
    }));

    const finalized = finalizeMusicWave(waveInput, {
      targetCount,
      recordServed: true
    });
    if (finalized.length === 0) return null;

    const nowIso = new Date().toISOString();
    const sigId = `atlas-mood18d-${Date.now().toString(36)}`;
    const schedule: ScheduleBlock[] = finalized.map((item, idx) => ({
      id: `blk-m18-${idx}-${item.videoId}`,
      slotIndex: idx,
      startTime: `${String(idx).padStart(2, '0')}:00`,
      durationSec: item.durationSec || 240,
      title: item.title,
      contentItem: {
        id: item.videoId,
        providerId: item.videoId,
        provider: 'youtube',
        type: 'video',
        title: item.title,
        channelName: item.channelName,
        channelTitle: item.channelTitle,
        description: item.description,
        thumbnailUrl: item.thumbnailUrl,
        videoUrl: `https://www.youtube.com/watch?v=${item.videoId}`,
        durationSec: item.durationSec,
        views: item.views
      } as any
    }));

    return {
      id: sigId,
      name: intent.label,
      description: intent.spokenIntro,
      schedule,
      created_at: nowIso,
      updated_at: nowIso
    } as CustomSignal;
  } catch {
    return null;
  }
}

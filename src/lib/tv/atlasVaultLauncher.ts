/**
 * ATLAS Curated Vault Launcher (0 IA · US$ 0)
 * Reconoce por voz/texto cualquier Bóveda Curada de YOUAPP (Diamante, Platino, Oro, Joyas,
 * Cine Diamante/Oro, Documentales, Cumbia Santafesina/Villera/Colombiana/Chicha, Cuarteto, Trap, Rap, Urbano)
 * y arma una Onda 100 % fresca con ventana aleatoria, ley de 3 días sin repetir y cero duplicados.
 */
import { supabaseAnonKey, supabaseUrl } from '../supabase';
import { finalizeMusicWave } from './atlasMusicWaveFinalizer';
import { isSpanishOrSubtitledFilm } from './atlasCineOroEngine';
import {
  getTodayServedMusicState,
  isTrackServedToday,
  recordTodayServedTracks,
  syncTodayServedMusicFromCloud
} from './dailyServedMusicTracker';
import { selectWithGenerationalCountryBridge } from './generationalBridgeSequencer';
import { interleaveRepeaterPodcasts12x1 } from './podcastRepeaterBridge';
import type { CustomSignal, ScheduleBlock } from './signalTypes';

export interface CuratedVaultSpec {
  id: string;
  label: string;
  tag: string;
  maxOffset: number;
  minDurSec?: number;
  isMusic: boolean;
}

export function matchVaultFromSpokenText(raw: string): CuratedVaultSpec | null {
  const s = String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) return null;

  // Cine primero (para que "cine diamante" / "cine oro" no caigan en música)
  if (/\b(cine|pelicula|peliculas)\b/.test(s) && /\bdiamante\b/.test(s)) {
    return { id: 'cine-diamante', label: 'Cine Diamante', tag: 'cine-diamante', maxOffset: 480, minDurSec: 3600, isMusic: false };
  }
  if (/\b(cine|pelicula|peliculas)\b/.test(s) && /\boro\b/.test(s)) {
    return { id: 'cine-oro', label: 'Cine Oro', tag: 'cine-oro', maxOffset: 2600, minDurSec: 3600, isMusic: false };
  }
  if (/^(documental|documentales)$/.test(s)) {
    return { id: 'documentales', label: 'Documentales', tag: 'documental', maxOffset: 450, minDurSec: 1200, isMusic: false };
  }

  // Élite Musical
  if (/\bdiamante\b/.test(s) && s.split(' ').length <= 3) {
    return { id: 'diamante', label: 'Música Diamante', tag: 'indice:diamante', maxOffset: 20200, isMusic: true };
  }
  if (/\bplatino\b/.test(s) && s.split(' ').length <= 3) {
    return { id: 'platino', label: 'Música Platino', tag: 'musica-platino', maxOffset: 9500, isMusic: true };
  }
  if (/\boro\b/.test(s) && s.split(' ').length <= 3) {
    return { id: 'oro', label: 'Música Oro', tag: 'musica-oro', maxOffset: 15000, isMusic: true };
  }
  if (/\b(joya|joyas)\b/.test(s) && s.split(' ').length <= 3) {
    return { id: 'joyas', label: 'Joyas Ocultas', tag: 'joya-oculta', maxOffset: 16500, isMusic: true };
  }

  // Sub-bóvedas HD Cumbia / Cuarteto / Urbano
  if (/\bcumbia\s+santafesina\b/.test(s)) {
    return { id: 'cumbia-santafesina', label: 'Cumbia Santafesina', tag: 'cumbia-santafesina', maxOffset: 0, isMusic: true };
  }
  if (/\bcumbia\s+villera\b/.test(s)) {
    return { id: 'cumbia-villera', label: 'Cumbia Villera', tag: 'cumbia-villera', maxOffset: 0, isMusic: true };
  }
  if (/\bcumbia\s+colombiana\b/.test(s)) {
    return { id: 'cumbia-colombiana', label: 'Cumbia Colombiana', tag: 'cumbia-colombiana', maxOffset: 0, isMusic: true };
  }
  if (/\bcumbia\s+chicha\b/.test(s)) {
    return { id: 'cumbia-chicha', label: 'Cumbia Chicha', tag: 'cumbia-chicha', maxOffset: 0, isMusic: true };
  }
  if (/\bcuarteto\b/.test(s) && s.split(' ').length <= 3) {
    return { id: 'cuarteto', label: 'Cuarteto Cordobés', tag: 'cuarteto-cordobes', maxOffset: 0, isMusic: true };
  }
  if (/\btrap\b/.test(s) && s.split(' ').length <= 4) {
    return { id: 'trap', label: 'Trap Argentino', tag: 'trap-argentino', maxOffset: 0, isMusic: true };
  }
  if (/\b(urbano\s+oro|musica\s+urbana|urbano|urbana)\b/.test(s) && !/\brap\b/.test(s) && s.split(' ').length <= 4) {
    return { id: 'urbano', label: 'Urbano Oro', tag: 'urbano-oro', maxOffset: 0, isMusic: true };
  }

  return null;
}

export async function buildCuratedVaultSignal(
  vault: CuratedVaultSpec,
  opts?: { targetCount?: number }
): Promise<CustomSignal | null> {
  // Sincronizar historial de 3 días en segundo plano sin frenar el arranque de la Onda
  void syncTodayServedMusicFromCloud().catch(() => undefined);
  const served3d = getTodayServedMusicState();

  const base = String(supabaseUrl || '').trim().replace(/\/+$/, '');
  if (!base || !supabaseAnonKey) return null;

  const encTag = encodeURIComponent(`{"${vault.tag}"}`);
  const durFilter = vault.minDurSec
    ? `&duration_seconds=gte.${vault.minDurSec}`
    : vault.isMusic
      ? '&duration_seconds=gte.90&duration_seconds=lte.660'
      : '';
  const explicitCount =
    opts?.targetCount && Number.isFinite(opts.targetCount)
      ? Math.max(1, Math.min(25, Math.round(opts.targetCount)))
      : null;
  const targetLen = explicitCount ?? 12;

  const fetchVaultPage = async (offset: number, limit = 250) => {
    const res = await fetch(
      `${base}/rest/v1/youapp_index?select=video_id,provider_content_id,title,creator_name,description,thumbnail_url,duration_seconds,views,likes,published_at,tags&provider=eq.youtube&embeddable=eq.true&tags=cs.${encTag}${durFilter}&order=views.desc.nullslast&offset=${offset}&limit=${limit}`,
      {
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
          Accept: 'application/json'
        },
        signal: AbortSignal.timeout(7000)
      }
    );
    return res.ok ? await res.json().catch(() => []) : [];
  };

  const offset1 = vault.maxOffset > 0 ? Math.floor(Math.random() * vault.maxOffset) : 0;
  let rows: any[] = await fetchVaultPage(offset1, 250);
  if (!Array.isArray(rows) || rows.length < targetLen) {
    rows = await fetchVaultPage(0, 250);
  }

  const HARD_NON_MUSIC_TAGS = new Set([
    'hablado-excluido',
    'gemini-rechazado-v1',
    'pelicula',
    'pelicula-espanol',
    'pelicula-verificada',
    'cine',
    'cine-oro',
    'cine-diamante',
    'noticias',
    'cable-noticias'
  ]);
  const SOFT_DOC_TAGS = new Set(['documental', 'documentales', 'historia', 'ciencia']);
  const SPOKEN_NON_MUSIC_RE =
    /\b(entrevista|interview|reportaje|charla|conversatorio|homenaje\s+a|festeja\s+\d+|volver\s+tango|argentin[ií]sima|boutique\s+del\s+tango|programa\s+completo|documental(?:es)?|pel[ií]cula\s+completa|biograf[ií]a|podcast|rese[ñn]a|masterclass|clase\s+magistral|hitler|segunda\s+guerra)\b/i;
  const toClean = (list: any[]) =>
    (Array.isArray(list) ? list : []).filter((x: any) => {
      const vid = String(x?.provider_content_id || x?.video_id || '').trim();
      if (!/^[A-Za-z0-9_-]{11}$/.test(vid) || !x?.title) return false;
      if (vault.isMusic) {
        const tags: string[] = Array.isArray(x?.tags) ? x.tags.map((t: any) => String(t).toLowerCase()) : [];
        if (tags.some((t) => HARD_NON_MUSIC_TAGS.has(t))) return false;
        const isConfirmedMusicVault = tags.includes('joya-oculta') || tags.includes('musica-oro') || tags.includes('musica-platino');
        if (!isConfirmedMusicVault && tags.some((t) => SOFT_DOC_TAGS.has(t))) return false;
        if (SPOKEN_NON_MUSIC_RE.test(String(x.title))) return false;
      } else if (vault.id.startsWith('cine')) {
        if (!isSpanishOrSubtitledFilm(x)) return false;
      }
      return true;
    });

  let clean = toClean(rows);
  const countFresh = (list: any[]) =>
    list.filter((x: any) => {
      const vid = String(x.provider_content_id || x.video_id || '').trim();
      return !isTrackServedToday(vid, x.title, served3d, x.creator_name);
    });

  let fresh = countFresh(clean);
  if (fresh.length < targetLen && vault.maxOffset > 0) {
    const offset2 = (offset1 + Math.floor(vault.maxOffset * 0.45) + 180) % vault.maxOffset;
    const moreRows = await fetchVaultPage(offset2, 250);
    const mergedById = new Map<string, any>();
    for (const item of [...clean, ...toClean(moreRows)]) {
      const vid = String(item.provider_content_id || item.video_id).trim();
      if (!mergedById.has(vid)) mergedById.set(vid, item);
    }
    clean = Array.from(mergedById.values());
    fresh = countFresh(clean);
  }

  if (clean.length === 0) return null;

  const pool = fresh.length >= Math.min(8, targetLen) ? fresh : [...fresh, ...clean];
  // Ampliar ventana de pre-selección a 44 candidatos en música para que el Reglamento DJ V1
  // elija los mejores 12 (Apertura #1 VEVO/Oficial, Cierre #12 memorable, >70% Oficial HD, 0 doble Nivel 3)
  const preselectCount = vault.isMusic ? Math.min(44, Math.max(targetLen, 36), pool.length) : targetLen;
  const chosen = selectWithGenerationalCountryBridge(pool, preselectCount, {
    isMusic: vault.isMusic
  });

  if (chosen.length === 0) return null;

  let offsetSec = 0;
  let schedule: ScheduleBlock[] = chosen.map((item, idx) => {
    const vid = String(item.provider_content_id || item.video_id).trim();
    const dur = Number(item.duration_seconds || (vault.minDurSec || 240));
    const meta = item._bridgeMeta;
    const blk: ScheduleBlock = {
      id: `vault-${vault.id}-${vid}-${idx}`,
      position: idx,
      startOffsetSec: offsetSec,
      durationSec: dur,
      topic: vault.isMusic && meta ? `${meta.eraBadge} · ${item.creator_name || vault.label}` : undefined,
      role: 'main',
      contentItem: {
        id: vid,
        provider: 'youtube',
        providerId: vid,
        title: String(item.title || vault.label),
        channelTitle: String(item.creator_name || vault.label),
        thumbnailUrl: item.thumbnail_url || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
        durationSec: dur,
        views: Number(item.views || 0) || undefined,
        likes: Number(item.likes || 0) || undefined,
        tags: Array.isArray(item.tags) ? item.tags : undefined,
        description: String(item.description || '').trim() || undefined,
        publishedAt: item.published_at || undefined,
        djReason: vault.isMusic && meta ? meta.djReason : undefined
      } as any
    };
    offsetSec += dur;
    return blk;
  });

  if (vault.isMusic) {
    // Embudo único ATLAS: pureza + 500 temas sin repetir + Reglamento DJ V1 + registro atómico
    schedule = finalizeMusicWave(schedule, {
      explicitTopic: `${vault.id} ${vault.label}`,
      targetCount: targetLen,
      recordServed: true
    });
    if (!explicitCount) {
      schedule = await interleaveRepeaterPodcasts12x1(schedule, {
        signalName: vault.label,
        prompt: vault.label
      });
    } else if (schedule.length > explicitCount) {
      schedule = schedule.slice(0, explicitCount).map((b, i) => ({ ...b, position: i }));
    }
  } else {
    recordTodayServedTracks(
      chosen.map((c) => ({
        videoId: String(c.provider_content_id || c.video_id),
        title: String(c.title || '')
      }))
    );
  }

  const nowIso = new Date().toISOString();
  return {
    id: `atlas-vault-${vault.id}-${Date.now().toString(36)}`,
    name: vault.label,
    prompt: `Bóveda curada ATLAS · ${vault.label}`,
    visibility: 'public',
    created_at: nowIso,
    updated_at: nowIso,
    schedule
  } as CustomSignal;
}

const SPANISH_COUNT_WORDS: Record<string, number> = {
  un: 1,
  uno: 1,
  una: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  nueve: 9,
  diez: 10,
  once: 11,
  doce: 12,
  trece: 13,
  catorce: 14,
  quince: 15,
  dieciseis: 16,
  diecisiete: 17,
  dieciocho: 18,
  diecinueve: 19,
  veinte: 20,
  veinticinco: 25
};

const COUNT_TOKEN_PATTERN =
  '(\\d{1,2}|un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|dieciseis|diecisiete|dieciocho|diecinueve|veinte|veinticinco)';

/**
 * Reconoce órdenes rápidas con cantidad exacta de temas u ondas:
 *  - "tirame 3 ondas" / "tirame tres ondas" -> { count: 3 }
 *  - "poneme 2 temas" / "dame diez canciones" -> { count: 2 / 10 }
 *  - "tirame 5 ondas de jazz" / "armame una onda de 4 temas de rock nacional" -> { count: 5 / 4, topic }
 */
export function parseQuickCountWaveOrder(raw: string): { count: number; topic?: string } | null {
  const norm = String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[¿?¡!.,;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!norm) return null;

  // Evitar falsos positivos con alarmas ("a las 18"), temporizadores ("en 10 minutos") o décadas ("de los 80")
  if (/\b(alarma|recorda|agenda|apagate|minutos?|horas?)\b/.test(norm)) return null;

  const unitRe = '(?:ondas?|temas?|temazos?|canciones|cancion|videos?)';
  const patterns = [
    new RegExp(
      `^(?:hola\\s+atlas\\s+|atlas\\s+|che\\s+atlas\\s+)?(?:tirame|tira|poneme|ponme|pone|poner|dame|armame|arma|haceme|hace|hazme|haz|traeme|trae|lanzame|lanza|pasame|pasa|mandame|manda|quiero|escuchar)\\s+(?:una?\\s+onda\\s+de\\s+|una?\\s+tanda\\s+de\\s+|una?\\s+lista\\s+de\\s+)?${COUNT_TOKEN_PATTERN}\\s+${unitRe}(?:\\s+(?:de|con|sobre|estilo|tipo)\\s+(.+))?$`,
      'i'
    ),
    new RegExp(
      `^(?:hola\\s+atlas\\s+|atlas\\s+)?${COUNT_TOKEN_PATTERN}\\s+${unitRe}(?:\\s+(?:de|con|sobre|estilo|tipo)\\s+(.+))?$`,
      'i'
    )
  ];

  for (const re of patterns) {
    const m = norm.match(re);
    if (!m) continue;
    const rawNum = String(m[1] || '').toLowerCase();
    const parsed = /^\d+$/.test(rawNum) ? Number(rawNum) : SPANISH_COUNT_WORDS[rawNum];
    if (!parsed || parsed < 1 || parsed > 25) continue;

    // Ignorar "una onda" genérica (sin cantidad explícita mayor a 1) cuando dice "una onda" / "1 onda"
    if (parsed === 1 && /\buna?\s+onda\b/.test(norm) && !/\btema|cancion|video\b/.test(norm)) {
      continue;
    }

    const rawTopic = String(m[2] || '')
      .replace(/\b(por favor|gracias|rapido|nom[aá]s|nomas|para mi)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();

    return {
      count: parsed,
      ...(rawTopic.length >= 2 ? { topic: rawTopic } : {})
    };
  }
  return null;
}

/**
 * Construye una mini-Onda (o Onda larga) con la cantidad EXACTA de temas pedida (1..25),
 * usando Bóveda Diamante por defecto o el género/tema indicado por el usuario.
 */
export async function buildQuickCountWaveSignal(
  order: { count: number; topic?: string },
  buildTopicFallback?: (topic: string) => Promise<CustomSignal | null>
): Promise<CustomSignal | null> {
  const count = Math.max(1, Math.min(25, Math.round(order.count || 3)));
  const cleanTopic = String(order.topic || '').trim();
  let sig: CustomSignal | null = null;

  if (cleanTopic) {
    const matchedVault = matchVaultFromSpokenText(cleanTopic);
    if (matchedVault) {
      sig = await buildCuratedVaultSignal(matchedVault, { targetCount: count });
    } else if (buildTopicFallback) {
      sig = await buildTopicFallback(cleanTopic);
    }
  }

  if (!sig) {
    sig = await buildCuratedVaultSignal(
      { id: 'diamante', label: 'Música Diamante', tag: 'indice:diamante', maxOffset: 18200, isMusic: true },
      { targetCount: count }
    );
  }
  if (!sig || !Array.isArray(sig.schedule) || sig.schedule.length === 0) return null;

  const trimmed = sig.schedule.slice(0, count).map((blk, idx) => ({
    ...blk,
    position: idx
  }));

  const topicLabel = cleanTopic
    ? cleanTopic.charAt(0).toUpperCase() + cleanTopic.slice(1)
    : 'Diamante';

  return {
    ...sig,
    id: `atlas-quick-${count}-${Date.now().toString(36)}`,
    name: `⚡ ${trimmed.length} ${trimmed.length === 1 ? 'tema' : 'temas'} · ${topicLabel}`,
    prompt: cleanTopic ? `${trimmed.length} temas de ${cleanTopic}` : `${trimmed.length} temas Diamante`,
    schedule: trimmed
  };
}

export interface MultiCountWaveSegment {
  count: number;
  topic: string;
}

/**
 * Reconoce pedidos Rokola multi-artista o multi-género en una sola frase hablada (con o sin comas):
 *  - "dame 2 temas de leon gieco 2 de charli garcia y dos de pugliese"
 *  - "tirame 3 de soda stereo y 3 de cerati"
 *  - "poneme 2 de tango, 2 de jazz y 2 de bossa nova"
 */
export function parseMultiCountWaveOrder(raw: string): MultiCountWaveSegment[] | null {
  const norm = String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[¿?¡!.;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!norm) return null;
  if (/\b(alarma|recorda|agenda|apagate|minutos?|horas?)\b/.test(norm)) return null;

  const body = norm
    .replace(
      /^(?:hola\s+atlas\s+|atlas\s+|che\s+atlas\s+)?(?:tirame|tira|poneme|ponme|pone|poner|dame|armame|arma|haceme|hace|hazme|haz|traeme|trae|lanzame|lanza|pasame|pasa|mandame|manda|quiero|escuchar)\s+(?:una?\s+(?:onda|mezcla|rokola|lista|tanda)\s+(?:de|con)\s+)?/i,
      ''
    )
    .trim();

  const segStarterRe = new RegExp(
    `(?:^|[\\s,]+(?:y\\s+|e\\s+)?)${COUNT_TOKEN_PATTERN}\\s+(?:(?:ondas?|temas?|temazos?|canciones|cancion|videos?)\\s+)?(?:de|del|con|sobre|estilo|tipo)\\s+`,
    'gi'
  );

  const matches = Array.from(body.matchAll(segStarterRe));
  if (matches.length < 2) return null;

  const segments: MultiCountWaveSegment[] = [];
  for (let i = 0; i < matches.length && segments.length < 6; i++) {
    const m = matches[i];
    const rawNum = String(m[1] || '').toLowerCase();
    const count = /^\d+$/.test(rawNum) ? Number(rawNum) : SPANISH_COUNT_WORDS[rawNum];
    if (!count || count < 1 || count > 15) continue;

    const topicStart = (m.index ?? 0) + m[0].length;
    const topicEnd = i + 1 < matches.length ? (matches[i + 1].index ?? body.length) : body.length;
    const topic = body
      .slice(topicStart, topicEnd)
      .replace(/[,]+$/g, '')
      .replace(/\b(?:por favor|gracias|rapido|nomas|para mi)\b$/gi, '')
      .replace(/\s+(?:y|e)$/i, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (topic.length >= 2) {
      segments.push({ count, topic });
    }
  }

  return segments.length >= 2 ? segments : null;
}

/**
 * Construye una Onda Rokola a medida combinando exactamente `N` temas de cada artista/género pedido
 * en el orden solicitado (ej: 2 de León Gieco + 2 de Charly García + 2 de Pugliese).
 */
export async function buildMultiCountWaveSignal(
  segments: MultiCountWaveSegment[],
  buildTopicFallback: (topic: string, count: number) => Promise<CustomSignal | null>
): Promise<CustomSignal | null> {
  if (!Array.isArray(segments) || segments.length === 0) return null;

  const resolvedList = await Promise.all(
    segments.map(async (seg) => {
      const vault = matchVaultFromSpokenText(seg.topic);
      const sig = vault
        ? await buildCuratedVaultSignal(vault, { targetCount: Math.max(seg.count + 2, 4) })
        : await buildTopicFallback(seg.topic, Math.max(seg.count + 2, 6));
      return { seg, sig };
    })
  );

  const combined: ScheduleBlock[] = [];
  const usedIds = new Set<string>();

  for (const { seg, sig } of resolvedList) {
    if (!sig?.schedule?.length) continue;
    let picked = 0;
    for (const blk of sig.schedule) {
      if (picked >= seg.count) break;
      const vid = String(blk.contentItem?.providerId || blk.contentItem?.id || '').trim();
      if (!vid || usedIds.has(vid)) continue;
      usedIds.add(vid);
      combined.push({
        ...blk,
        id: `rokola-mix-${combined.length}-${vid}`,
        position: combined.length
      });
      picked++;
    }
  }

  if (combined.length === 0) return null;

  const cap = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());
  const summaryLabel = segments.map((s) => `${cap(s.topic)} ×${s.count}`).join(' · ');
  const nowIso = new Date().toISOString();

  return {
    id: `atlas-rokola-mix-${Date.now().toString(36)}`,
    name: `🎛️ ${summaryLabel}`.slice(0, 72),
    prompt: segments.map((s) => `${s.count} de ${s.topic}`).join(', '),
    visibility: 'public',
    created_at: nowIso,
    updated_at: nowIso,
    schedule: combined
  } as CustomSignal;
}

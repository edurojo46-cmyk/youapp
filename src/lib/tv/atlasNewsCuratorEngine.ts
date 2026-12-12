/**
 * ATLAS NEWS CURATOR ENGINE V1 — Noticiero Curado con Ritmo de TV (US$ 0 · < 0.4s)
 *
 * - Lee noticias frescas vía REST público anti-JWT vencido desde `youapp_index`.
 * - Aplica filtro editorial «Cero Relleno» (descarta farándula, virales blandos, horóscopos, recetas).
 * - Deduplica temas repetidos entre distintos canales (Jaccard sobre tokens clave).
 * - Aplica pluralidad estricta (nunca 2 videos seguidos del mismo canal si hay otro disponible).
 * - Secuencia con «Ritmo de Noticiero»:
 *   🔴 Portada/Política -> 💵 Economía -> 🏙️ Sociedad/Argentina -> 🌍 Mundo -> ⚽ Deportes.
 */

import { supabaseAnonKey, supabaseUrl } from '../supabase';
import { isVideoMarkedUnplayable } from '../player/videoResilience';
import { convertAtlasDraftToCustomSignal, type AtlasDraftSignal } from './atlasSignalBuilder';
import type { CustomSignal } from './signalTypes';

export type NewsSectionId = 'all' | 'portada' | 'economia' | 'sociedad' | 'mundo' | 'deportes';

export interface CuratedNewsSignalResult {
  signal: CustomSignal;
  videoCount: number;
  curatorIntro: string;
  sectionCounts: Record<string, number>;
}

const SECTION_LABELS: Record<Exclude<NewsSectionId, 'all'>, string> = {
  portada: '🔴 Portada',
  economia: '💵 Economía',
  sociedad: '🏙️ Sociedad',
  mundo: '🌍 Mundo',
  deportes: '⚽ Deportes'
};

const FLUFF_REJECT_RE =
  /\b(hor[oó]scopo|astrolog[ií]a|receta|cocina|chisme|far[aá]ndula|gran hermano|bailando|masterchef|embaraz[oa]|espera su (primer|segundo|tercer) hijo|en pareja|cl[ií]nica de mu[nñ]ecas|restaura juguetes|velocidad de la moda|look de|alfombra roja|viral de tiktok|reto viral|signo del zod[ií]aco|test de personalidad|tutorial de maquillaje|#shorts)\b/i;

// Descartar transmisiones en vivo / directos programados (YouTube muestra placa gris "This live event has not yet started" o queda clavado en un stream 24h)
const LIVE_STREAM_REJECT_RE =
  /(?:^|[\s|🔴⚡🌍🚨🟡🟢•\-–—])(?:directo\b|en directo\b|live\s*(?:\||now\b|stream\b)|en vivo\s*(?:las\s*24|24\s*(?:hs|horas)|ahora|gratis|hd|\||$)|\|\s*en vivo\b|24\/7|transmisi[oó]n en vivo|se[nñ]al en vivo|streaming en vivo)/i;

const AR_OUTLET_RE =
  /todo noticias|\btn\b|c5n|la naci[oó]n|ln\+|a24|infobae|cr[oó]nica|telefe|canal 26|eltrece|clar[ií]n|el destape|tv p[uú]blica|argentina|buenos aires|milei|caba|rosario|c[oó]rdoba/i;

const SEEN_NEWS_TODAY_KEY = 'youapp_seen_news_today_v1';
const MAX_FRESH_INDEX_AGE_MS = 3 * 60 * 60 * 1000; // 3 h: si es más viejo, sincronizar RSS antes de abrir
const BACKGROUND_REFRESH_AGE_MS = 45 * 60 * 1000; // 45 min: refrescar RSS en segundo plano sin trabar el botón
let lastBgRssRefreshAt = 0;

function triggerBackgroundRssRefresh(countryCode: string): void {
  if (!supabaseUrl || !supabaseAnonKey) return;
  const now = Date.now();
  if (now - lastBgRssRefreshAt < 15 * 60 * 1000) return;
  lastBgRssRefreshAt = now;
  void fetch(`${supabaseUrl}/functions/v1/live-tv-rss-sync`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: supabaseAnonKey,
      Authorization: `Bearer ${supabaseAnonKey}`
    },
    body: JSON.stringify({
      force: true,
      category: countryCode === 'AR' ? 'Cable & Noticias' : 'Internacional'
    }),
    signal: AbortSignal.timeout(14000)
  }).catch(() => {
    // silencioso en segundo plano
  });
}

function getLocalTodayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function getSeenNewsIdsToday(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(SEEN_NEWS_TODAY_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as { date?: string; ids?: string[] } | null;
    if (!parsed || parsed.date !== getLocalTodayKey() || !Array.isArray(parsed.ids)) return new Set();
    return new Set(parsed.ids.map(String).filter(Boolean));
  } catch {
    return new Set();
  }
}

export function recordSeenNewsIdsToday(videoIds: string[]): void {
  if (typeof window === 'undefined' || !videoIds.length) return;
  try {
    const today = getLocalTodayKey();
    const prev = getSeenNewsIdsToday();
    for (const id of videoIds) {
      const clean = String(id || '').trim();
      if (clean) prev.add(clean);
    }
    window.localStorage.setItem(
      SEEN_NEWS_TODAY_KEY,
      JSON.stringify({ date: today, ids: Array.from(prev).slice(-200) })
    );
  } catch {
    // ignore storage errors
  }
}

interface RawNewsRow {
  video_id: string;
  title?: string;
  creator_name?: string;
  duration_seconds?: number;
  thumbnail_url?: string;
  published_at?: string;
  tags?: string[];
}

function detectSection(row: RawNewsRow): Exclude<NewsSectionId, 'all'> {
  const tags = Array.isArray(row.tags) ? row.tags.map((t) => String(t).toLowerCase()) : [];
  if (tags.includes('news-economia')) return 'economia';
  if (tags.includes('news-deportes')) return 'deportes';
  if (tags.includes('news-mundo')) return 'mundo';
  if (tags.includes('news-portada')) return 'portada';
  if (tags.includes('news-sociedad')) return 'sociedad';

  const t = `${row.title || ''} ${row.creator_name || ''}`;
  if (/\b(d[oó]lar|inflaci[oó]n|bcra|reservas|tarifas|salarios|jubilaciones|impuestos|fmi|mercados|econom[ií]a|precios|caputo)\b/i.test(t)) {
    return 'economia';
  }
  if (/\b(f[uú]tbol|selecci[oó]n|messi|river|boca|racing|independiente|libertadores|champions|colapinto|tenis|deportes)\b/i.test(t)) {
    return 'deportes';
  }
  if (/france 24|dw espa|bbc|cnn en espa|\b(trump|ee\.?uu\.?|rusia|ucrania|israel|gaza|ir[aá]n|china|europa|venezuela|maduro)\b/i.test(t)) {
    return 'mundo';
  }
  if (/\b(milei|gobierno|congreso|senado|diputados|decreto|ley|corte suprema|justicia|elecciones|ministro|pol[ií]tica|paro|cgt)\b/i.test(t)) {
    return 'portada';
  }
  return 'sociedad';
}

function formatAgeEs(iso?: string): string {
  if (!iso) return 'Hoy';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Hoy';
  const diffMin = Math.max(1, Math.floor((Date.now() - ms) / 60000));
  if (diffMin < 60) return `hace ${diffMin} min`;
  const hrs = Math.floor(diffMin / 60);
  if (hrs < 24) return `hace ${hrs} h`;
  const days = Math.floor(hrs / 24);
  return days === 1 ? 'ayer' : `hace ${days} d`;
}

function titleTokens(title: string): Set<string> {
  const stop = new Set(['para', 'como', 'sobre', 'entre', 'desde', 'hasta', 'esta', 'este', 'todo', 'noticias', 'vivo', 'ahora', 'hoy', 'ultimo', 'momento']);
  return new Set(
    String(title || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !stop.has(w))
  );
}

function isDuplicateTopic(titleA: string, pickedTitles: string[]): boolean {
  const tokA = titleTokens(titleA);
  if (tokA.size < 2) return false;
  for (const prev of pickedTitles) {
    const tokB = titleTokens(prev);
    if (tokB.size < 2) continue;
    let overlap = 0;
    for (const w of tokA) if (tokB.has(w)) overlap += 1;
    const jaccard = overlap / (tokA.size + tokB.size - overlap);
    if (jaccard >= 0.48 || overlap >= 4) return true;
  }
  return false;
}

export async function buildCuratedNewsSignal(opts?: {
  countryCode?: string;
  countryName?: string;
  countryKeywords?: string[];
  section?: NewsSectionId;
  targetCount?: number;
  allowStaleFallback?: boolean;
}): Promise<CuratedNewsSignalResult | null> {
  if (!supabaseUrl || !supabaseAnonKey) return null;
  const countryCode = opts?.countryCode || 'AR';
  const countryName = opts?.countryName || 'Argentina';
  const section = opts?.section || 'all';
  const targetCount = opts?.targetCount ?? 12;
  const allowStaleFallback = Boolean(opts?.allowStaleFallback);

  try {
    const qs = new URLSearchParams({
      select: 'video_id,title,creator_name,duration_seconds,thumbnail_url,published_at,tags',
      tags: 'ov.{noticias,livecat-cable-noticias,livecat-tv-de-aire,livecat-internacional}',
      embeddable: 'eq.true',
      order: 'published_at.desc.nullslast',
      limit: '120'
    });
    const resp = await fetch(`${supabaseUrl}/rest/v1/youapp_index?${qs.toString()}`, {
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${supabaseAnonKey}`
      }
    });
    if (!resp.ok) return null;
    const rawRows = (await resp.json()) as RawNewsRow[];
    if (!Array.isArray(rawRows) || rawRows.length < 3) return null;

    // Compuerta de frescura real: si la noticia más nueva en youapp_index tiene > 3 horas,
    // devolver null para que se sincronice el RSS en vivo (salvo fallback explícito).
    // Si tiene entre 45 min y 3 horas, abrir al instante y refrescar el RSS en segundo plano.
    const newestMs = rawRows.reduce((max, r) => {
      const ms = r?.published_at ? Date.parse(r.published_at) : 0;
      return Number.isFinite(ms) && ms > max ? ms : max;
    }, 0);
    const newestAgeMs = newestMs ? Date.now() - newestMs : Number.POSITIVE_INFINITY;
    if (!allowStaleFallback && newestAgeMs > MAX_FRESH_INDEX_AGE_MS) {
      return null;
    }
    if (newestAgeMs > BACKGROUND_REFRESH_AGE_MS) {
      triggerBackgroundRssRefresh(countryCode);
    }

    const seenToday = getSeenNewsIdsToday();
    const nowMs = Date.now();
    const kwLow = (opts?.countryKeywords || []).map((k) => k.toLowerCase()).filter(Boolean);
    const cleanRows = rawRows.filter((r) => {
      const vid = String(r?.video_id || '').trim();
      const title = String(r?.title || '').trim();
      if (!vid || !title) return false;
      if (isVideoMarkedUnplayable(vid)) return false;
      if (FLUFF_REJECT_RE.test(title)) return false;
      if (LIVE_STREAM_REJECT_RE.test(title)) return false;
      const dur = Number(r.duration_seconds || 270);
      if (dur < 60 || dur > 7200) return false;
      if (!allowStaleFallback) {
        const pubMs = r?.published_at ? Date.parse(r.published_at) : 0;
        if (!Number.isFinite(pubMs) || pubMs <= 0 || nowMs - pubMs > 24 * 60 * 60 * 1000) {
          return false;
        }
      }
      return true;
    });

    if (cleanRows.length < 3) return null;

    // Anti-repetición diaria de noticias: priorizar las que todavía no viste hoy
    const unseenCleanRows = cleanRows.filter((r) => !seenToday.has(String(r.video_id || '').trim()));
    const prioritizedRows = unseenCleanRows.length >= 6 ? unseenCleanRows : cleanRows;

    const enriched = prioritizedRows.map((row) => {
      const hay = `${row.creator_name || ''} ${row.title || ''}`;
      const isLocal =
        countryCode === 'AR'
          ? AR_OUTLET_RE.test(hay) || (Array.isArray(row.tags) && row.tags.includes('news-ar'))
          : hay.toLowerCase().includes(countryName.toLowerCase()) || kwLow.some((k) => hay.toLowerCase().includes(k));
      return {
        row,
        sec: detectSection(row),
        isLocal,
        creatorKey: String(row.creator_name || 'noticias').trim().toLowerCase()
      };
    });

    const pool =
      section === 'all'
        ? enriched
        : enriched.filter((e) => e.sec === section);

    const activePool = pool.length >= 4 ? pool : enriched;

    // Priorizar locales primero dentro de cada sección, manteniendo orden cronológico descendente
    const orderedBuckets: Record<Exclude<NewsSectionId, 'all'>, typeof activePool> = {
      portada: [],
      economia: [],
      sociedad: [],
      mundo: [],
      deportes: []
    };
    for (const item of activePool) {
      orderedBuckets[item.sec].push(item);
    }
    for (const key of Object.keys(orderedBuckets) as Array<Exclude<NewsSectionId, 'all'>>) {
      if (key !== 'mundo') {
        orderedBuckets[key].sort((a, b) => Number(b.isLocal) - Number(a.isLocal));
      }
    }

    // Ritmo de Noticiero de TV: Portada -> Economía -> Sociedad -> Portada -> Economía -> Sociedad -> Mundo -> Deportes
    const rhythmOrder: Array<Exclude<NewsSectionId, 'all'>> =
      section === 'all'
        ? ['portada', 'economia', 'sociedad', 'portada', 'economia', 'sociedad', 'mundo', 'deportes', 'portada', 'economia', 'mundo', 'sociedad']
        : Array.from({ length: targetCount }, () => section);

    const picked: typeof activePool = [];
    const seenIds = new Set<string>();
    const pickedTitles: string[] = [];

    const takeFrom = (sec: Exclude<NewsSectionId, 'all'>, lastCreator: string): (typeof activePool)[number] | null => {
      const list = orderedBuckets[sec];
      // Preferir canal distinto al anterior (pluralidad) y tema no duplicado
      const bestIdx = list.findIndex(
        (x) =>
          !seenIds.has(x.row.video_id) &&
          x.creatorKey !== lastCreator &&
          !isDuplicateTopic(String(x.row.title || ''), pickedTitles)
      );
      if (bestIdx >= 0) return list.splice(bestIdx, 1)[0];
      const fallbackIdx = list.findIndex(
        (x) => !seenIds.has(x.row.video_id) && !isDuplicateTopic(String(x.row.title || ''), pickedTitles)
      );
      if (fallbackIdx >= 0) return list.splice(fallbackIdx, 1)[0];
      return null;
    };

    for (const sec of rhythmOrder) {
      if (picked.length >= targetCount) break;
      const lastCreator = picked.length > 0 ? picked[picked.length - 1].creatorKey : '';
      const hit = takeFrom(sec, lastCreator);
      if (hit) {
        seenIds.add(hit.row.video_id);
        pickedTitles.push(String(hit.row.title || ''));
        picked.push(hit);
      }
    }

    // Completar si faltan slots respetando locales primero y cero duplicados
    if (picked.length < targetCount) {
      const remaining = [...activePool].sort((a, b) => Number(b.isLocal) - Number(a.isLocal));
      for (const item of remaining) {
        if (picked.length >= targetCount) break;
        if (seenIds.has(item.row.video_id)) continue;
        if (isDuplicateTopic(String(item.row.title || ''), pickedTitles)) continue;
        seenIds.add(item.row.video_id);
        pickedTitles.push(String(item.row.title || ''));
        picked.push(item);
      }
    }

    if (picked.length < 3) return null;

    const sectionCounts: Record<string, number> = {};
    const videos: AtlasDraftSignal['videos'] = picked.map((item, idx) => {
      sectionCounts[item.sec] = (sectionCounts[item.sec] || 0) + 1;
      const vid = String(item.row.video_id);
      return {
        videoId: vid,
        provider: 'youtube',
        title: String(item.row.title || 'Últimas noticias').trim(),
        channelName: String(item.row.creator_name || 'Noticias').trim(),
        thumbnailUrl:
          String(item.row.thumbnail_url || '') || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
        durationSec: Number(item.row.duration_seconds || 270),
        role: idx === 0 ? 'intro' : idx === picked.length - 1 ? 'outro' : 'explainer'
      };
    });

    const signalTitle =
      section === 'all'
        ? `📰 Noticiero ATLAS · ${countryName}`
        : `📰 ${SECTION_LABELS[section]} · ${countryName}`;

    const draftStub: AtlasDraftSignal = {
      id: `atlas-news-${Date.now()}`,
      title: signalTitle,
      subtitle: `Curado por ATLAS · Portada, Economía, Sociedad, Mundo y Deportes`,
      topic: `noticias ${countryName} hoy`,
      style: 'noticias',
      videos
    } as AtlasDraftSignal;

    const baseSignal = convertAtlasDraftToCustomSignal(draftStub, signalTitle, {
      subtitle: `Curado por ATLAS · ${countryName}`,
      visibility: 'public',
      autoRefreshLive: true
    });

    // Etiquetar cada bloque con su sección real + antigüedad ("🔴 Portada · hace 2 h")
    const signal: CustomSignal = {
      ...baseSignal,
      schedule: (baseSignal.schedule || []).map((blk, idx) => {
        const meta = picked[idx];
        const secLabel = meta ? SECTION_LABELS[meta.sec] : '📰 Noticias';
        const ageLabel = meta ? formatAgeEs(meta.row.published_at) : 'Hoy';
        return {
          ...blk,
          topic: `${secLabel} · ${ageLabel}`
        };
      })
    };

    const topHeadline = String(picked[0]?.row.title || '').slice(0, 72);
    const curatorIntro = topHeadline
      ? `Abriendo tu Noticiero ATLAS de ${countryName}. Arrancamos con: ${topHeadline}.`
      : `Abriendo tu Noticiero ATLAS curado con lo último de hoy en ${countryName}.`;

    recordSeenNewsIdsToday(videos.map((v) => v.videoId));

    return {
      signal,
      videoCount: videos.length,
      curatorIntro,
      sectionCounts
    };
  } catch {
    return null;
  }
}

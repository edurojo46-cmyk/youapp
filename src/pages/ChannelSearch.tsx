/**
 * ChannelSearch (/search) — Buscador Rápido de YOUAPP TV (Base Nube 181.730+ videos YouTube · 0 Cuota)
 *
 * - Consulta primero en <150 ms a tu base real `youapp_index` en Supabase (100 % YouTube, 0 cuota).
 * - Solo si encuentra menos de 12 resultados, completa automáticamente con `searchYouTubeVideos`.
 * - Previsualización instantánea arriba sin perder la lista + botones 1-clic `+ Mi Señal` y `+ YOU MUSIC`.
 * - Estética Apple Glass oscuro unificada + barra superior en mayúsculas.
 */
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Search,
  X,
  Mic,
  MicOff,
  Loader2,
  Plus,
  Music,
  Radio,
  Tv,
  Film,
  Landmark,
  Flame,
  ArrowLeft,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Check,
  Play,
  BookmarkPlus,
  Trash2,
  Cast,
  Volume2,
  VolumeX,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Heart,
  Sparkles,
  Settings2,
  List,
  UserPlus,
  UserCheck,
  EyeOff,
  PictureInPicture2,
  RotateCcw,
  Share2,
  MoreHorizontal
} from 'lucide-react';
import { fetchYouTubeAutocomplete } from '../lib/search/queryEngine';
import { searchYouTubeVideos } from '../lib/youtubeChannelSearch';
import { supabase, supabaseAnonKey, supabaseUrl } from '../lib/supabase';
import { YouAppOfficialLogo } from '../components/ui/YouAppOfficialLogo';
import { TvUserSessionMenu } from '../components/tv/TvUserSessionMenu';
import { CountrySelectorPill } from '../components/ui/CountrySelectorPill';
import { getActiveCountryProfile } from '../lib/geo/userCountry';
import { useSignalStore } from '../lib/tv/signalStore';
import { persistSignal } from '../lib/tv/signalPersistence';
import { SIGNALS_100_CATALOG } from '../lib/tv/signals100Catalog';
import { resolveSemanticDisambiguation } from '../lib/tv/atlasSignalBuilder';
import {
  getUserTasteSummary,
  isChannelMutedByUser,
  recordUserTasteEvent,
  resetUserTasteProfile,
  scoreCandidateForUserTaste,
  setUserPreferredDuration,
  type DurationPreferenceBucket
} from '../lib/tv/userTasteProfile';
import {
  SOCIAL_GRAPH_CHANGED_EVENT,
  buildYouTubeSubscribeUrl,
  clearHiddenChannelsInGraph,
  fetchYouTubeVideoMeta,
  formatCompactViews,
  formatPublishedDateEs,
  hideChannelInGraph,
  isChannelHiddenInGraph,
  loadSocialGraph,
  unhideChannelInGraph,
  toggleFollowCreatorWithMeta,
  toggleLikeVideoWithMeta,
  type VideoPublicMeta,
  type YouAppSocialGraph
} from '../lib/tv/youappSocialStore';
import { passesCategoryGate } from '../lib/search/categoryGate';
import { SmartBar } from '../components/smartbar/SmartBar';
import { PlayerControlsDrawer } from '../components/player/PlayerControlsDrawer';
import { SwipePageTurnStage } from '../components/player/SwipePageTurnStage';
import { useLandscapeAutoFullscreen } from '../hooks/useLandscapeAutoFullscreen';
import { MosaicPlayerGrid } from '../components/player/MosaicPlayerGrid';
import { DailymotionOfficialPlayer } from '../components/player/DailymotionOfficialPlayer';
import { setGlobalMiniVideo } from '../components/player/GlobalMiniPlayer';
import { shareContentUniversal } from '../components/ui/GlobalShareSheet';
import {
  canAutoSkip,
  isUnplayableYouTubeError,
  isVideoMarkedUnplayable,
  reportUnplayableYouTubeVideo,
  resetAutoSkip
} from '../lib/player/videoResilience';
import type { ScheduleBlock } from '../lib/tv/signalTypes';
import { usePlayerStore } from '../store/usePlayerStore';
import {
  useStore,
  defaultRules,
  normalizeTopicMixTo100,
  type AlgorithmProfile,
  type AlgorithmTopicKey
} from '../store/useStore';
import { useWatchContinuityStore } from '../lib/tv/watchContinuityStore';
import { getMomentsForVideo } from '../lib/moments/momentEngine';
import type { VideoMoment } from '../lib/moments/momentTypes';
import atlasMusicCatalog from '../data/atlasMusicChannels.json';

const HIST_KEY = 'youapp_chsearch_v4';
const ENABLED_SOURCES_KEY = 'youapp_enabled_sources_v1';
const ALL_SEARCH_SOURCES = [
  { id: 'youtube', label: 'YouTube' },
  { id: 'peertube', label: 'PeerTube' },
  { id: 'archive', label: 'Archive' },
  { id: 'vimeo', label: 'Vimeo' },
  { id: 'dailymotion', label: 'Dailymotion' }
] as const;
type SearchSourceId = (typeof ALL_SEARCH_SOURCES)[number]['id'];

const loadEnabledSources = (): SearchSourceId[] => {
  try {
    const raw = localStorage.getItem(ENABLED_SOURCES_KEY);
    if (!raw) return ALL_SEARCH_SOURCES.map((s) => s.id);
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return ALL_SEARCH_SOURCES.map((s) => s.id);
    const valid = parsed.filter((id): id is SearchSourceId =>
      ALL_SEARCH_SOURCES.some((s) => s.id === id)
    );
    return valid.length > 0 ? valid : ALL_SEARCH_SOURCES.map((s) => s.id);
  } catch {
    return ALL_SEARCH_SOURCES.map((s) => s.id);
  }
};
const LEARNED_POINTERS_KEY = 'youapp_atlas_learned_pointers_v1';
const SEARCH_RAM_CACHE = new Map<string, { items: SearchVideoItem[]; hasMore: boolean; expires: number }>();
const SEARCH_CACHE_TTL_MS = 5 * 60 * 1000;

const getHist = (): string[] => {
  try {
    const parsed = JSON.parse(localStorage.getItem(HIST_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const saveHist = (q: string) => {
  const h = getHist().filter((x) => x !== q);
  localStorage.setItem(HIST_KEY, JSON.stringify([q, ...h].slice(0, 12)));
};

const readLearnedPointers = (): SearchVideoItem[] => {
  try {
    const parsed = JSON.parse(localStorage.getItem(LEARNED_POINTERS_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const saveLearnedPointersLocal = (items: SearchVideoItem[]) => {
  if (items.length === 0) return;
  try {
    const prev = readLearnedPointers();
    const map = new Map<string, SearchVideoItem>();
    for (const it of items) {
      map.set(it.videoId, { ...it, sourceLabel: 'Base ATLAS (0 cuota)' });
    }
    for (const old of prev) {
      if (!map.has(old.videoId)) map.set(old.videoId, old);
    }
    localStorage.setItem(LEARNED_POINTERS_KEY, JSON.stringify(Array.from(map.values()).slice(0, 600)));
  } catch {
    // ignore quota errors
  }
};

async function absorbYouTubePointersToAtlas(
  ytItems: SearchVideoItem[],
  categoryTag: string | null,
  extraTags: string[] = []
): Promise<number> {
  if (ytItems.length === 0) return 0;
  saveLearnedPointersLocal(ytItems);

  try {
    const ids = ytItems.map((i) => i.videoId);
    const { data: existing, error: selErr } = await supabase
      .from('youapp_index')
      .select('video_id')
      .in('video_id', ids);
    if (selErr) return 0;

    const existingSet = new Set((existing || []).map((r: any) => String(r?.video_id || '')));
    const fresh = ytItems.filter((i) => !existingSet.has(i.videoId));
    if (fresh.length === 0) return 0;

    const nowIso = new Date().toISOString();
    const tagsBase = Array.from(
      new Set(['atlas-pointer-compact', 'search-learned', ...(categoryTag ? [categoryTag] : []), ...extraTags])
    );

    const rows = fresh.map((it) => ({
      video_id: it.videoId,
      provider_content_id: it.videoId,
      url: it.watchUrl,
      canonical_url: it.watchUrl,
      embed_url: `https://www.youtube.com/embed/${it.videoId}`,
      title: it.title.slice(0, 240),
      description: `${it.channelName} · Puntero compactado aprendido por ATLAS Search`,
      thumbnail: it.thumbnail,
      thumbnail_url: it.thumbnail,
      provider: 'youtube',
      creator_id: it.channelId || '',
      creator_name: it.channelName.slice(0, 120),
      tags: tagsBase,
      duration_text: it.duration || '',
      duration_seconds: parseDurationToSeconds(it.duration, it.durationSeconds),
      views: parseViewsToNumber(it.views),
      likes: 0,
      language: 'es',
      content_state: 'discovered',
      embeddable: true,
      metadata_completeness: 80,
      metadata_readiness: 85,
      metadata_provenance: 'unknown',
      source_verified: true,
      source: 'atlas',
      content_format: 'longform',
      updated_at: nowIso
    }));

    const { error: insErr } = await supabase.from('youapp_index').insert(rows);
    return insErr ? 0 : fresh.length;
  } catch {
    return 0;
  }
}

type SearchVideoItem = {
  videoId: string;
  title: string;
  channelName: string;
  channelId?: string;
  thumbnail: string;
  watchUrl: string;
  embedUrl?: string;
  duration?: string;
  durationSeconds?: number;
  views?: number | string;
  publishedAt?: string;
  provider?: 'youtube' | 'dailymotion' | 'vimeo' | 'peertube' | 'archive' | 'odysee' | 'twitch';
  sourceLabel:
    | 'Base ATLAS (0 cuota)'
    | 'Catálogo Musical'
    | 'YouTube'
    | 'Dailymotion'
    | 'Vimeo'
    | 'PeerTube'
    | 'Archive'
    | 'Odysee'
    | 'Twitch';
  tags?: string[];
};

function parseDurationToSeconds(durationText?: string, durationSeconds?: number): number {
  const sec = Number(durationSeconds || 0);
  if (Number.isFinite(sec) && sec > 0) return Math.floor(sec);
  const txt = String(durationText || '').trim();
  if (!txt || txt === '0' || txt === '0:00') return 0;
  const parts = txt.split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}

function parseViewsToNumber(views?: number | string): number {
  if (typeof views === 'number' && Number.isFinite(views)) return views;
  const raw = String(views || '').toLowerCase().trim();
  if (!raw) return 0;
  const numMatch = raw.replace(/\./g, '').replace(',', '.').match(/(\d+(?:\.\d+)?)/);
  if (!numMatch) return 0;
  const base = Number(numMatch[1]);
  if (!Number.isFinite(base)) return 0;
  if (raw.includes('m')) return Math.round(base * 1_000_000);
  if (raw.includes('k') || raw.includes('mil')) return Math.round(base * 1_000);
  return Math.round(base);
}

function formatDurationLabel(durationText?: string, durationSeconds?: number): string | undefined {
  const txt = String(durationText || '').trim();
  if (txt && txt !== '0' && txt !== '0:00') return txt;
  const sec = Number(durationSeconds || 0);
  if (!Number.isFinite(sec) || sec <= 0) return undefined;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatViewsLabel(views?: number | string): string | null {
  if (views === undefined || views === null || views === '') return null;
  if (typeof views === 'string') {
    const cleaned = views.trim();
    if (!cleaned || cleaned === '0') return null;
    if (/[a-zA-Z]/.test(cleaned)) return cleaned.toLowerCase().includes('vista') ? cleaned : `${cleaned} vistas`;
  }
  const n = Number(views);
  if (!Number.isFinite(n) || n <= 0) return null;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')} M vistas`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')} mil vistas`;
  return `${n.toLocaleString('es-AR')} vistas`;
}

function formatPublishedLabel(raw?: string): string | null {
  const s = String(raw || '').trim();
  if (!s) return null;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return s;
  return d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });
}

type AtlasCatalogChannel = {
  channelId: string;
  name: string;
  artistLabel: string;
  genre: string;
  videos: Array<{
    videoId: string;
    title: string;
    publishedAt?: string;
    thumbnail?: string;
    watchUrl?: string;
  }>;
};

const ATLAS_VERIFIED_MUSIC: AtlasCatalogChannel[] = Array.isArray(atlasMusicCatalog?.channels)
  ? (atlasMusicCatalog.channels as AtlasCatalogChannel[])
  : [];

type UserRegionCode = 'AR' | 'MX' | 'ES' | 'US' | 'LATAM';

function detectUserRegion(): UserRegionCode {
  try {
    const tz = String(Intl.DateTimeFormat().resolvedOptions().timeZone || '').toLowerCase();
    const lang = String(navigator.language || '').toLowerCase();
    if (tz.includes('argentina') || tz.includes('buenos_aires') || tz.includes('cordoba') || tz.includes('mendoza') || tz.includes('salta') || tz.includes('tucuman') || lang === 'es-ar') {
      return 'AR';
    }
    if (tz.includes('mexico') || tz.includes('monterrey') || tz.includes('tijuana') || tz.includes('cancun') || lang === 'es-mx') {
      return 'MX';
    }
    if (tz.includes('madrid') || tz.includes('canary') || lang === 'es-es') {
      return 'ES';
    }
    if (
      tz.includes('new_york') ||
      tz.includes('chicago') ||
      tz.includes('denver') ||
      tz.includes('los_angeles') ||
      tz.includes('phoenix') ||
      lang === 'en-us'
    ) {
      return 'US';
    }
  } catch {
    // fallback below
  }
  return 'LATAM';
}

const REGION_LABELS: Record<UserRegionCode, string> = {
  AR: 'Argentina · LATAM · EEUU',
  MX: 'México · LATAM · EEUU',
  ES: 'España · LATAM · Internacional',
  US: 'EEUU · Internacional · LATAM',
  LATAM: 'LATAM · Argentina · EEUU'
};

function classifyNewsRegion(creatorName: string, language?: string): 'AR' | 'MX' | 'ES' | 'US' | 'LATAM' {
  const n = normText(creatorName);
  if (
    n.includes('todo noticias') ||
    n.includes('la nacion') ||
    n.includes('c5n') ||
    n.includes('cronica') ||
    n.includes('a24') ||
    n.includes('telefe') ||
    n.includes('eltrece') ||
    n.includes('infobae') ||
    n.includes('clarin') ||
    n.includes('ambito') ||
    n.includes('tv publica') ||
    n.includes('perfil')
  ) {
    return 'AR';
  }
  if (n.includes('milenio') || n.includes('azteca') || n.includes('imagen noticias') || n.includes('el universal')) {
    return 'MX';
  }
  if (n.includes('rtve') || n.includes('antena 3') || n.includes('el pais') || n.includes('euronews')) {
    return 'ES';
  }
  if (
    n.includes('associated press') ||
    n.includes('reuters') ||
    n.includes('cnbc') ||
    n.includes('sky news') ||
    n.includes('bbc news') ||
    language === 'en'
  ) {
    return 'US';
  }
  return 'LATAM';
}

function mixNewsByUserRegion(rows: any[], region: UserRegionCode): any[] {
  const byDateDesc = (a: any, b: any) => String(b?.published_at || '').localeCompare(String(a?.published_at || ''));
  const ar: any[] = [];
  const mx: any[] = [];
  const es: any[] = [];
  const latam: any[] = [];
  const us: any[] = [];

  for (const r of rows) {
    const bucket = classifyNewsRegion(String(r?.creator_name || ''), r?.language);
    if (bucket === 'AR') ar.push(r);
    else if (bucket === 'MX') mx.push(r);
    else if (bucket === 'ES') es.push(r);
    else if (bucket === 'US') us.push(r);
    else latam.push(r);
  }
  ar.sort(byDateDesc);
  mx.sort(byDateDesc);
  es.sort(byDateDesc);
  latam.sort(byDateDesc);
  us.sort(byDateDesc);

  // Patrón ponderado según ubicación detectada (ej. en AR: 3 AR + 1 LATAM/ES + 1 EEUU por cada bloque de 5)
  const latamPool = [...latam, ...mx, ...es].sort(byDateDesc);
  const pattern: any[][] =
    region === 'AR'
      ? [ar, ar, ar, latamPool, us]
      : region === 'MX'
        ? [mx, latam, ar, us, es]
        : region === 'ES'
          ? [es, es, latam, ar, us]
          : region === 'US'
            ? [us, us, us, latamPool, ar]
            : [latam, ar, ar, mx, us];

  const cursors = new Map<any[], number>();
  const usedIds = new Set<string>();
  const out: any[] = [];

  const pullNext = (arr: any[]) => {
    let c = cursors.get(arr) || 0;
    while (c < arr.length) {
      const candidate = arr[c++];
      const vid = String(candidate?.video_id || '');
      if (vid && !usedIds.has(vid)) {
        cursors.set(arr, c);
        usedIds.add(vid);
        return candidate;
      }
    }
    cursors.set(arr, c);
    return null;
  };

  let progress = true;
  while (progress && out.length < rows.length) {
    progress = false;
    for (const slot of pattern) {
      const next = pullNext(slot);
      if (next) {
        out.push(next);
        progress = true;
      }
    }
  }
  // Agregar cualquier remanente ordenado por fecha
  for (const r of [...rows].sort(byDateDesc)) {
    const vid = String(r?.video_id || '');
    if (vid && !usedIds.has(vid)) {
      usedIds.add(vid);
      out.push(r);
    }
  }
  return out;
}

const normText = (s: string) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

const QUICK_CATEGORIES = [
  { id: 'todos', label: 'Todos', tag: null },
  { id: 'ia-cursos', label: 'IA & Cursos', tag: 'ia-cursos' },
  { id: 'familia', label: 'Familia', tag: 'familia' },
  { id: 'bienestar', label: 'Bienestar', tag: 'bienestar' },
  { id: 'noticias', label: 'Noticias', tag: 'noticias' },
  { id: 'economia', label: 'Economía', tag: 'economia' },
  { id: 'autos', label: 'Autos', tag: 'autos' },
  { id: 'salud', label: 'Salud', tag: 'salud' },
  { id: 'cine', label: 'Cine', tag: 'cine' },
  { id: 'cocina', label: 'Cocina', tag: 'cocina' },
  { id: 'streaming', label: 'Streaming', tag: 'streaming' },
  { id: 'gaming', label: 'Gaming', tag: 'gaming' },
  { id: 'urbano', label: 'Urbano', tag: 'urbano' },
  { id: 'deportes', label: 'Deportes', tag: 'deportes' },
  { id: 'podcasts', label: 'Podcasts', tag: 'podcasts' },
  { id: 'tech', label: 'Tech', tag: 'tech' },
  { id: 'historia', label: 'Historia', tag: 'historia' },
  { id: 'documentales', label: 'Documentales', tag: 'documentales' },
  { id: 'musica', label: 'Música', tag: 'musica' },
  { id: 'rock', label: 'Rock', tag: 'rock' },
  { id: 'pop', label: 'Pop', tag: 'pop' },
  { id: 'latino', label: 'Latino', tag: 'latino' },
  { id: 'jazz', label: 'Jazz', tag: 'jazz' },
  { id: 'clasica', label: 'Clásica', tag: 'clasica' }
] as const;

const YOUTH_CATEGORY_TAGS = new Set([
  'peliculas-completas',
  'ia-cursos',
  'familia',
  'bienestar',
  'noticias',
  'economia',
  'autos',
  'salud',
  'cine',
  'cocina',
  'streaming',
  'gaming',
  'urbano',
  'deportes',
  'podcasts',
  'tech',
  'pop',
  'latino'
]);

const SUGGESTED_CHIPS = [
  { icon: Music, label: 'Música' },
  { icon: Flame, label: 'Rock' },
  { icon: Film, label: 'Películas completas' },
  { icon: Landmark, label: 'Historia argentina' },
  { icon: Tv, label: 'Documentales' },
  { icon: Radio, label: 'Jazz' }
];

function searchLocalAtlasMusic(query: string, categoryTag: string | null): SearchVideoItem[] {
  const q = normText(query);
  if (!q) return [];
  const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
  const isPureCategory =
    Boolean(categoryTag) &&
    (q === categoryTag || q === 'musica' || q === 'music' || q === `musica ${categoryTag}`);

  const out: SearchVideoItem[] = [];
  for (const ch of ATLAS_VERIFIED_MUSIC) {
    const chGenre = normText(ch.genre);
    if (categoryTag && categoryTag !== 'musica' && chGenre !== categoryTag) continue;

    const chHaystack = normText(`${ch.name} ${ch.artistLabel} ${ch.genre} musica`);
    const chMatch =
      isPureCategory ||
      chHaystack.includes(q) ||
      (tokens.length > 0 && tokens.every((t) => chHaystack.includes(t)));

    // En vista por género/tendencia, 1 tema principal por artista popular para máxima variedad
    const videosToCheck = isPureCategory ? (ch.videos || []).slice(0, 1) : ch.videos || [];
    for (const vid of videosToCheck) {
      if (!vid?.videoId || !/^[A-Za-z0-9_-]{11}$/.test(vid.videoId)) continue;
      const vidHaystack = normText(`${vid.title} ${ch.name} ${ch.genre}`);
      const vidMatch =
        chMatch ||
        vidHaystack.includes(q) ||
        (tokens.length > 0 && tokens.every((t) => vidHaystack.includes(t)));
      if (!vidMatch) continue;

      out.push({
        videoId: vid.videoId,
        title: vid.title,
        channelName: `${ch.name} · ${ch.genre}`,
        channelId: ch.channelId,
        thumbnail: vid.thumbnail || `https://i.ytimg.com/vi/${vid.videoId}/hqdefault.jpg`,
        watchUrl: vid.watchUrl || `https://www.youtube.com/watch?v=${vid.videoId}`,
        publishedAt: vid.publishedAt,
        sourceLabel: 'Catálogo Musical'
      });
      if (out.length >= 50) return out;
    }
  }
  return out;
}

const STOP_WORDS = new Set([
  'de', 'la', 'el', 'en', 'con', 'los', 'las', 'del', 'para', 'por', 'una', 'uno', 'unos', 'unas', 'que', 'the', 'and', 'of', 'full'
]);

const MODIFIER_WORDS = new Set([
  'album', 'albun', 'disco', 'completo', 'completos', 'completa', 'completas',
  'oficial', 'official', 'vivo', 'live', 'hd', '4k', 'video', 'videos', 'canciones',
  'exitos', 'hits', 'espanol', 'subtitulado', 'documental', 'pelicula', 'peliculas', 'resumen'
]);

function normalizeSearchQuery(raw: string): string {
  return raw
    .trim()
    .replace(/\balbun\b/gi, 'album')
    .replace(/\bphill\b/gi, 'phil')
    .replace(/\busuahia\b/gi, 'ushuaia')
    .replace(/\broling\b/gi, 'rolling')
    .replace(/\bston+e?s?\b/gi, (m) => (/^ston(s|ne|nes)$/i.test(m) ? 'stones' : m))
    .replace(/\bfloid\b/gi, 'floyd')
    .replace(/\b(beatels|bitles)\b/gi, 'beatles')
    .replace(/\bcharli\b/gi, 'charly')
    .replace(/\bspineta\b/gi, 'spinetta')
    .replace(/\bceratti\b/gi, 'cerati')
    .replace(/\bdocumentale\b/gi, 'documentales')
    .replace(/\bhitoria\b/gi, 'historia')
    .replace(/\s+/g, ' ');
}

function scoreSemanticMatch(item: { title: string; channelName: string }, queryNorm: string): number {
  const hay = normText(`${item.title} ${item.channelName}`);
  if (!hay || !queryNorm) return 0;

  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const hasWord = (w: string) => {
    if (new RegExp(`(?:^|\\s)${esc(w)}(?:\\s|$)`).test(hay)) return true;
    if (w.length >= 5) {
      if (new RegExp(`(?:^|\\s)${esc(w)}e?s(?:\\s|$)`).test(hay)) return true;
      if (w.endsWith('s') && w.length >= 6) {
        const sing = w.replace(/es$|s$/, '');
        if (sing.length >= 4 && new RegExp(`(?:^|\\s)${esc(sing)}(?:\\s|$)`).test(hay)) return true;
      }
    }
    return false;
  };

  let score = 0;
  if (new RegExp(`(?:^|\\s)${esc(queryNorm)}(?:\\s|$)`).test(hay)) {
    score += 120;
  } else if (hay.includes(queryNorm)) {
    score += 90;
  }

  const allTokens = queryNorm
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  if (allTokens.length === 0) return score;

  const entityTokens = allTokens.filter((t) => !MODIFIER_WORDS.has(t));
  const coreTokens = entityTokens.length > 0 ? entityTokens : allTokens;

  let coreHits = 0;
  for (const tok of coreTokens) {
    if (hasWord(tok)) {
      coreHits += 1;
      score += 38;
    } else if (tok.length >= 6 && hay.includes(tok)) {
      coreHits += 1;
      score += 30;
    } else if (tok.length >= 6 && hay.includes(tok.slice(0, tok.length - 1))) {
      // Tolerancia leve a 1 letra solo en palabras largas (>= 6 letras, nunca en "papa" -> "pap")
      coreHits += 0.75;
      score += 20;
    }
  }

  // Compuerta semántica estricta:
  // Para entidades de 2 palabras (ej. "papa francisco", "phil collins"), exigir ambas palabras completas.
  const requiredCoreRatio = coreTokens.length <= 2 ? 1 : 0.75;
  if (coreHits / coreTokens.length < requiredCoreRatio) {
    return 0;
  }

  for (const tok of allTokens) {
    if (MODIFIER_WORDS.has(tok) && hasWord(tok)) {
      score += 15;
    }
  }

  return score;
}

async function searchChannelVideosDirect(
  channelName: string,
  channelId?: string,
  offset: number = 0
): Promise<SearchVideoItem[]> {
  const selectCols =
    'video_id,title,creator_id,creator_name,tags,thumbnail_url,thumbnail,duration_text,duration_seconds,views,published_at';
  const cleanName = channelName.split('·')[0].trim().replace(/[,%()]/g, '');

  let req = supabase
    .from('youapp_index')
    .select(selectCols)
    .eq('provider', 'youtube');

  if (channelId && /^UC[A-Za-z0-9_-]{22}$/.test(channelId)) {
    req = req.eq('creator_id', channelId);
  } else if (cleanName.length >= 2) {
    req = req.ilike('creator_name', `%${cleanName}%`);
  } else {
    return [];
  }

  const { data, error } = await req
    .order('views', { ascending: false })
    .range(offset, offset + 49);

  if (error || !Array.isArray(data)) return [];
  const seen = new Set<string>();
  const out: SearchVideoItem[] = [];
  for (const r of data) {
    const videoId = String(r?.video_id || '').trim();
    if (!/^[A-Za-z0-9_-]{11}$/.test(videoId) || seen.has(videoId)) continue;
    seen.add(videoId);
    const durLabel = formatDurationLabel(r?.duration_text, r?.duration_seconds);
    out.push({
      videoId,
      title: String(r?.title || 'Video de YouTube'),
      channelName: String(r?.creator_name || cleanName || 'YouTube'),
      channelId: r?.creator_id ? String(r.creator_id) : channelId,
      thumbnail: String(r?.thumbnail_url || r?.thumbnail || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`),
      watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
      duration: durLabel,
      durationSeconds: parseDurationToSeconds(durLabel, r?.duration_seconds),
      views: Number(r?.views) > 0 ? Number(r.views) : undefined,
      publishedAt: r?.published_at || r?.created_at ? String(r?.published_at || r?.created_at) : undefined,
      sourceLabel: 'Base ATLAS (0 cuota)',
      tags: Array.isArray(r?.tags) ? r.tags.map(String) : []
    });
  }
  return out;
}

async function searchYouAppIndexDirect(
  query: string,
  categoryTag: string | null,
  offset: number = 0,
  userRegion: UserRegionCode = 'AR'
): Promise<SearchVideoItem[]> {
  const normalized = normalizeSearchQuery(query);
  const clean = normalized.replace(/[,%()]/g, ' ').replace(/\s+/g, ' ').trim();
  const queryNorm = normText(clean);

  // Detectar si la búsqueda es directamente una categoría (ya sea por botón o escribiéndola en el buscador)
  const inferredCategoryTag =
    categoryTag ??
    (queryNorm === 'todos'
      ? 'todos'
      : queryNorm === 'peliculas completas' || queryNorm === 'pelicula completa' || queryNorm === 'peliculas'
        ? 'peliculas-completas'
        : queryNorm === 'documentales' || queryNorm === 'documental'
          ? 'documentales'
          : queryNorm === 'historia'
            ? 'historia'
            : YOUTH_CATEGORY_TAGS.has(queryNorm) ||
                queryNorm === 'musica' ||
                queryNorm === 'rock' ||
                queryNorm === 'pop' ||
                queryNorm === 'latino' ||
                queryNorm === 'jazz' ||
                queryNorm === 'clasica'
              ? queryNorm
              : null);

  const isPureCategoryBrowse =
    Boolean(inferredCategoryTag) &&
    (!queryNorm ||
      queryNorm === inferredCategoryTag ||
      (inferredCategoryTag === 'peliculas-completas' &&
        (queryNorm === 'peliculas completas' || queryNorm === 'pelicula completa' || queryNorm === 'peliculas')) ||
      (inferredCategoryTag === 'documentales' && queryNorm === 'documental') ||
      queryNorm === `musica ${inferredCategoryTag}` ||
      queryNorm === `${inferredCategoryTag} musica`);

  if (isPureCategoryBrowse && inferredCategoryTag === 'todos') {
    const selectCols =
      'video_id,title,creator_id,creator_name,tags,language,thumbnail_url,thumbnail,duration_text,duration_seconds,views,published_at,created_at,embeddable';

    // Helper público (anon key) para que los feeds frescos de HOY nunca fallen en celular
    const fetchPublicBucket = async (params: {
      source?: string;
      tags?: string[];
      order: string;
      limit: number;
      rangeOffset: number;
    }): Promise<any[]> => {
      try {
        const qs = new URLSearchParams({
          select: selectCols,
          provider: 'eq.youtube',
          embeddable: 'eq.true',
          order: params.order,
          limit: String(params.limit),
          offset: String(params.rangeOffset)
        });
        if (params.source) qs.set('source', `eq.${params.source}`);
        if (params.tags && params.tags.length > 0) qs.set('tags', `cs.{${params.tags.join(',')}}`);
        const res = await fetch(`${supabaseUrl}/rest/v1/youapp_index?${qs.toString()}`, {
          headers: {
            apikey: supabaseAnonKey,
            Authorization: `Bearer ${supabaseAnonKey}`,
            Accept: 'application/json'
          }
        });
        if (!res.ok) return [];
        const data = await res.json();
        return Array.isArray(data) ? data : [];
      } catch {
        return [];
      }
    };

    const shuffleRows = <T,>(arr: T[]): T[] => {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = copy[i];
        copy[i] = copy[j];
        copy[j] = tmp;
      }
      return copy;
    };

    // Offset rotativo por visita para que los bloques evergreen NO repitan siempre los mismos 20 videos
    const rotateSeed = offset === 0 ? Math.floor(Math.random() * 140) : Math.floor(offset / 10);
    const movieSeed = offset === 0 ? Math.floor(Math.random() * 1200) : Math.floor(offset / 4);

    const [
      freshTvRows,
      freshFutbolRows,
      moviesRows,
      rockRows,
      docRows,
      iaRows,
      histRows,
      cocRows
    ] = await Promise.all([
      // 1. LO DE HOY (auto-actualizado cada 2h vía RSS oficial: Noticias, TV de Aire, Streams)
      fetchPublicBucket({ source: 'live_tv_rss_sync', order: 'created_at.desc', limit: 28, rangeOffset: offset === 0 ? 0 : Math.floor(offset / 4) }),
      // 2. DEPORTES DE HOY (auto-actualizado cada 2h vía RSS oficial)
      fetchPublicBucket({ source: 'futbol_rss_sync', tags: ['futbol-verificado'], order: 'created_at.desc', limit: 24, rangeOffset: offset === 0 ? 0 : Math.floor(offset / 4) }),
      // 3. PELÍCULAS COMPLETAS VERIFICADAS (rotativas entre las 4.967)
      fetchPublicBucket({ tags: ['pelicula-verificada'], order: 'created_at.desc', limit: 22, rangeOffset: movieSeed }),
      // 4-8. BLOQUES EVERGREEN ROTATIVOS
      fetchPublicBucket({ tags: ['atlas-pointer-compact', 'rock-curado'], order: 'views.desc', limit: 24, rangeOffset: rotateSeed }),
      fetchPublicBucket({ tags: ['atlas-pointer-compact', 'documentales-curados'], order: 'views.desc', limit: 24, rangeOffset: rotateSeed }),
      fetchPublicBucket({ tags: ['atlas-pointer-compact', 'es-curado', 'ia-cursos'], order: 'views.desc', limit: 20, rangeOffset: rotateSeed % 80 }),
      fetchPublicBucket({ tags: ['atlas-pointer-compact', 'historia-curada'], order: 'views.desc', limit: 20, rangeOffset: rotateSeed % 80 }),
      fetchPublicBucket({ tags: ['atlas-pointer-compact', 'es-curado', 'cocina'], order: 'views.desc', limit: 20, rangeOffset: rotateSeed % 80 })
    ]);

    const buckets = [
      freshTvRows,
      freshFutbolRows,
      shuffleRows(moviesRows),
      shuffleRows(rockRows),
      shuffleRows(docRows),
      shuffleRows(iaRows),
      shuffleRows(histRows),
      shuffleRows(cocRows)
    ];

    const seenVideo = new Set<string>();
    const seenCreator = new Set<string>();
    const out: SearchVideoItem[] = [];
    const maxLen = Math.max(...buckets.map((b) => b.length), 0);

    for (let i = 0; i < maxLen && out.length < 50; i += 1) {
      for (const bucket of buckets) {
        if (out.length >= 50) break;
        const r: any = bucket[i];
        if (!r) continue;
        const videoId = String(r?.video_id || '').trim();
        const creatorKey = normText(String(r?.creator_id || r?.creator_name || videoId));
        if (!/^[A-Za-z0-9_-]{11}$/.test(videoId) || seenVideo.has(videoId) || seenCreator.has(creatorKey)) continue;
        seenVideo.add(videoId);
        seenCreator.add(creatorKey);
        out.push({
          videoId,
          title: String(r?.title || 'Video de YouTube'),
          channelName: String(r?.creator_name || 'YouTube'),
          channelId: r?.creator_id ? String(r.creator_id) : undefined,
          thumbnail: String(r?.thumbnail_url || r?.thumbnail || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`),
          watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
          duration: formatDurationLabel(r?.duration_text, r?.duration_seconds),
          durationSeconds: parseDurationToSeconds(r?.duration_text, r?.duration_seconds),
          views: typeof r?.views === 'number' && r.views > 0 ? r.views : undefined,
          publishedAt: r?.published_at || r?.created_at ? String(r?.published_at || r?.created_at) : undefined,
          sourceLabel: 'Base ATLAS (0 cuota)',
          tags: Array.isArray(r?.tags) ? r.tags.map(String) : []
        });
      }
    }
    return out;
  }

  if (isPureCategoryBrowse && inferredCategoryTag) {
    const selectCols =
      'video_id,title,creator_id,creator_name,tags,language,thumbnail_url,thumbnail,duration_text,duration_seconds,views,published_at,embeddable';
    const isDocCategory = inferredCategoryTag === 'documentales' || inferredCategoryTag === 'historia';
    const isCuratedRock = inferredCategoryTag === 'rock';
    const isYouthCategory = YOUTH_CATEGORY_TAGS.has(inferredCategoryTag);
    const isNewsCategory = inferredCategoryTag === 'noticias';
    const activeCountry = getActiveCountryProfile();

    const matchesActiveCountry = (row: any): boolean => {
      const tags = Array.isArray(row?.tags) ? row.tags : [];
      if (tags.includes(activeCountry.tag)) return true;
      const hay = normText(`${row?.creator_name || ''} ${row?.title || ''}`);
      const kwList = [
        ...activeCountry.countryTerms,
        ...(isNewsCategory ? activeCountry.newsKeywords : []),
        ...(inferredCategoryTag === 'musica' || isCuratedRock ? activeCountry.musicKeywords : []),
        ...(inferredCategoryTag === 'deportes' ? activeCountry.sportsKeywords : [])
      ];
      return kwList.some((kw) => hay.includes(kw));
    };

    const isForeignCountryRow = (row: any): boolean => {
      const tags = Array.isArray(row?.tags) ? row.tags : [];
      const hasAnyCountry = tags.some((t: any) => typeof t === 'string' && t.startsWith('country-'));
      if (hasAnyCountry && !tags.includes(activeCountry.tag)) return true;
      return false;
    };

    const mixByActiveCountry = (rows: any[]): any[] => {
      const local: any[] = [];
      const neutral: any[] = [];
      for (const r of rows) {
        if (matchesActiveCountry(r)) local.push(r);
        else if (!isForeignCountryRow(r)) neutral.push(r);
      }
      if (local.length === 0) return neutral.length > 0 ? neutral : rows;
      // Mezcla 75 % país del usuario (3 locales) + 25 % neutral/global (1), sin mezclar noticias locales de otro país
      const mixed: any[] = [];
      let li = 0;
      let ni = 0;
      while (li < local.length || ni < neutral.length) {
        for (let k = 0; k < 3 && li < local.length; k += 1) mixed.push(local[li++]);
        if (ni < neutral.length) mixed.push(neutral[ni++]);
      }
      return mixed;
    };

    let data: any[] = [];
    if (isYouthCategory) {
      // 1. PRIORIDAD MÁXIMA: videos del país activo (`country-pe`, `country-ar`, etc.) + curados en español (`es-curado`)
      const [countryRes, curatedRes, generalRes] = await Promise.all([
        offset === 0
          ? supabase
              .from('youapp_index')
              .select(selectCols)
              .eq('provider', 'youtube')
              .contains('tags', ['atlas-pointer-compact', activeCountry.tag, inferredCategoryTag])
              .not('published_at', 'is', null)
              .order(isNewsCategory ? 'published_at' : 'views', { ascending: false })
              .limit(60)
          : Promise.resolve({ data: [] as any[], error: null }),
        supabase
          .from('youapp_index')
          .select(selectCols)
          .eq('provider', 'youtube')
          .contains('tags', ['atlas-pointer-compact', 'es-curado', inferredCategoryTag])
          .not('published_at', 'is', null)
          .order(isNewsCategory ? 'published_at' : 'views', { ascending: false })
          .range(offset, offset + 139),
        offset > 0
          ? supabase
              .from('youapp_index')
              .select(selectCols)
              .eq('provider', 'youtube')
              .contains('tags', ['atlas-pointer-compact', inferredCategoryTag])
              .not('published_at', 'is', null)
              .order(isNewsCategory ? 'published_at' : 'views', { ascending: false })
              .range(offset, offset + 119)
          : Promise.resolve({ data: [] as any[], error: null })
      ]);

      const countryRows = (Array.isArray(countryRes.data) ? countryRes.data : []).filter((r: any) =>
        passesCategoryGate(r, inferredCategoryTag)
      );
      const curatedRows = (Array.isArray(curatedRes.data) ? curatedRes.data : []).filter((r: any) =>
        passesCategoryGate(r, inferredCategoryTag)
      );
      const generalRows = (Array.isArray(generalRes.data) ? generalRes.data : []).filter((r: any) =>
        passesCategoryGate(r, inferredCategoryTag)
      );

      // Combinar priorizando el país del usuario en TODOS los botones de categoría (60 % local + 40 % regional/global)
      const combinedCurated = [...countryRows, ...curatedRows];
      const orderedCurated =
        isNewsCategory && activeCountry.code === 'AR' && countryRows.length === 0
          ? mixNewsByUserRegion(combinedCurated, userRegion)
          : mixByActiveCountry(combinedCurated);

      data = [...orderedCurated, ...generalRows];

      // Si en página 1 los curados todavía no llegan a 50 videos, completar sin perder los resultados del país activo
      if (offset === 0 && combinedCurated.length < 50) {
        const { data: extraGeneral } = await supabase
          .from('youapp_index')
          .select(selectCols)
          .eq('provider', 'youtube')
          .contains('tags', ['atlas-pointer-compact', inferredCategoryTag])
          .not('published_at', 'is', null)
          .order('published_at', { ascending: false })
          .limit(120);
        if (Array.isArray(extraGeneral)) {
          const cleanExtra = extraGeneral.filter((r: any) => passesCategoryGate(r, inferredCategoryTag));
          data = mixByActiveCountry([...orderedCurated, ...cleanExtra]);
        }
      }
    } else {
      const tagFilter =
        inferredCategoryTag === 'documentales'
          ? ['atlas-pointer-compact', 'documentales-curados']
          : inferredCategoryTag === 'historia'
            ? ['atlas-pointer-compact', 'historia-curada']
            : isCuratedRock
              ? ['atlas-pointer-compact', 'rock-curado']
              : inferredCategoryTag === 'musica'
                ? ['atlas-pointer-compact', 'musica']
                : ['atlas-pointer-compact', inferredCategoryTag];

      const [countryRes, baseRes] = await Promise.all([
        offset === 0
          ? supabase
              .from('youapp_index')
              .select(selectCols)
              .eq('provider', 'youtube')
              .contains('tags', ['atlas-pointer-compact', activeCountry.tag, inferredCategoryTag])
              .not('published_at', 'is', null)
              .order('views', { ascending: false })
              .limit(60)
          : Promise.resolve({ data: [] as any[], error: null }),
        supabase
          .from('youapp_index')
          .select(selectCols)
          .eq('provider', 'youtube')
          .contains('tags', tagFilter)
          .not('published_at', 'is', null)
          .order(isCuratedRock ? 'views' : 'published_at', { ascending: false })
          .range(offset, offset + 159)
      ]);

      const fetched = (Array.isArray(baseRes.data) ? baseRes.data : []).filter((r: any) =>
        passesCategoryGate(r, inferredCategoryTag)
      );
      const countryRows = (Array.isArray(countryRes.data) ? countryRes.data : []).filter((r: any) =>
        passesCategoryGate(r, inferredCategoryTag)
      );
      if (baseRes.error && countryRows.length === 0) return [];
      data = mixByActiveCountry([...countryRows, ...fetched]);
    }

    // En Documentales e Historia priorizamos español primero; en Rock intercalamos Rock Nacional e Internacional
    const sortedData = isDocCategory
      ? [...data].sort((a: any, b: any) => {
          const aEs = a?.language === 'es' ? 1 : 0;
          const bEs = b?.language === 'es' ? 1 : 0;
          if (aEs !== bEs) return bEs - aEs;
          const aViews = Number(a?.views || 0);
          const bViews = Number(b?.views || 0);
          if (aViews !== bViews) return bViews - aViews;
          return String(b?.published_at || '').localeCompare(String(a?.published_at || ''));
        })
      : isCuratedRock
        ? (() => {
            const arList = data.filter((r: any) => Array.isArray(r?.tags) && r.tags.includes('rock-nacional'));
            const intlList = data.filter((r: any) => !Array.isArray(r?.tags) || !r.tags.includes('rock-nacional'));
            const byViews = (a: any, b: any) => Number(b?.views || 0) - Number(a?.views || 0);
            arList.sort(byViews);
            intlList.sort(byViews);
            // Intercalar 1 clásico internacional + 1 clásico nacional para máxima riqueza en pantalla
            const mixed: any[] = [];
            const maxLen = Math.max(arList.length, intlList.length);
            for (let i = 0; i < maxLen; i += 1) {
              if (intlList[i]) mixed.push(intlList[i]);
              if (arList[i]) mixed.push(arList[i]);
            }
            return mixed;
          })()
        : data;

    const seenVideo = new Set<string>();
    const creatorCounts = new Map<string, number>();
    // En Noticias y categorías curadas permitimos hasta 3 videos por canal para llenar las 50 tarjetas con fuentes 100 % reales
    const maxPerCreator = isNewsCategory ? 3 : isYouthCategory ? 3 : isDocCategory ? 2 : 1;
    const out: SearchVideoItem[] = [];
    for (const r of sortedData) {
      const videoId = String(r?.video_id || '').trim();
      const creatorKey = normText(String(r?.creator_id || r?.creator_name || videoId));
      if (
        r?.embeddable === false ||
        isVideoMarkedUnplayable(videoId) ||
        !/^[A-Za-z0-9_-]{11}$/.test(videoId) ||
        seenVideo.has(videoId)
      ) {
        continue;
      }
      // Máximo 1 video por artista musical (o 2 por canal documental) para máxima variedad
      const used = creatorCounts.get(creatorKey) || 0;
      if (used >= maxPerCreator) continue;
      seenVideo.add(videoId);
      creatorCounts.set(creatorKey, used + 1);
      out.push({
        videoId,
        title: String(r?.title || (isDocCategory ? 'Documental' : 'Video musical')),
        channelName: String(r?.creator_name || 'YouTube'),
        channelId: r?.creator_id ? String(r.creator_id) : undefined,
        thumbnail: String(r?.thumbnail_url || r?.thumbnail || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`),
        watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
        duration: formatDurationLabel(r?.duration_text, r?.duration_seconds),
        durationSeconds: parseDurationToSeconds(r?.duration_text, r?.duration_seconds),
        views: typeof r?.views === 'number' && r.views > 0 ? r.views : undefined,
        publishedAt: r?.published_at ? String(r.published_at) : undefined,
        sourceLabel: 'Base ATLAS (0 cuota)',
        tags: Array.isArray(r?.tags) ? r.tags.map(String) : []
      });
      if (out.length >= 50) break;
    }

    // Presencia multiplataforma real en los primeros 15 resultados (1 Vimeo + 1 Archive.org de rápida reproducción)
    if (!isNewsCategory && offset === 0 && out.length >= 6) {
      const mpItems = await fetchFastMultiPlatformSearchItems(inferredCategoryTag, []);
      if (mpItems[0]) out.splice(Math.min(3, out.length), 0, mpItems[0]);
      if (mpItems[1]) out.splice(Math.min(9, out.length), 0, mpItems[1]);
    }
    return out.slice(0, 50);
  }

  if (!clean) return [];

  const allTokens = queryNorm.split(/\s+/).filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  const entityTokens = allTokens.filter((t) => !MODIFIER_WORDS.has(t));
  const coreTokens = entityTokens.length > 0 ? entityTokens : allTokens;

  const runQuery = async (andTokens: string[], limit: number, langFilter: 'es' | 'en' | null = null) => {
    let req = supabase
      .from('youapp_index')
      .select('video_id,title,creator_id,creator_name,tags,language,thumbnail_url,thumbnail,duration_text,duration_seconds,views,published_at,embeddable')
      .eq('provider', 'youtube');

    if (langFilter) {
      req = req.eq('language', langFilter);
    }
    if (categoryTag && !(categoryTag === 'noticias' && andTokens.length > 0)) {
      req = req.contains('tags', [categoryTag]);
    }
    // AND estricto por cada palabra clave principal (en título o en nombre del canal)
    for (const tok of andTokens.slice(0, 3)) {
      const safeTok = tok.replace(/[,%()]/g, '');
      if (safeTok.length >= 2) {
        req = req.or(`title.ilike.%${safeTok}%,creator_name.ilike.%${safeTok}%`);
      }
    }

    const { data, error } = await req.range(offset, offset + limit - 1);
    if (error || !Array.isArray(data)) return [];
    return data;
  };

  // 1. Buscar en paralelo: idioma dinámico ES / EN según el país activo (AR/LATAM/ES -> 'es', US -> 'en')
  const isEnglishCountry = getActiveCountryProfile().regionGroup === 'us';
  const isMusicCat = categoryTag === 'musica' || categoryTag === 'rock' || categoryTag === 'pop' || categoryTag === 'jazz' || categoryTag === 'clasica';
  const primaryLangFilter: 'es' | 'en' | null = isMusicCat ? null : isEnglishCountry ? 'en' : 'es';
  const runSemanticRpc = async (requireSpanish: boolean): Promise<any[]> => {
    if (offset > 0) return [];
    try {
      const res = await fetch(`${supabaseUrl}/rest/v1/rpc/atlas_semantic_search_v1`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`
        },
        body: JSON.stringify({
          p_query: clean,
          p_limit: 40,
          p_min_sec: null,
          p_max_sec: null,
          p_require_spanish: requireSpanish
        })
      });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  };

  const [semanticPrimaryRows, strictPrimaryRows] = await Promise.all([
    runSemanticRpc(primaryLangFilter === 'es'),
    runQuery(coreTokens, 55, primaryLangFilter)
  ]);
  let semanticRows = semanticPrimaryRows;
  let strictRows = strictPrimaryRows;
  if (primaryLangFilter && semanticPrimaryRows.length + strictPrimaryRows.length < 16) {
    const [semanticAll, strictAll] = await Promise.all([
      runSemanticRpc(false),
      runQuery(coreTokens, 45, null)
    ]);
    semanticRows = [...semanticPrimaryRows, ...semanticAll];
    strictRows = [...strictPrimaryRows, ...strictAll];
  }
  let rows = [...semanticRows, ...strictRows];

  // 2. Si no hubo match por typo en una palabra corta (ej. "phill"), probar con la palabra más distintiva (la más larga)
  if (rows.length < 4 && coreTokens.length >= 2) {
    const longest = [...coreTokens].sort((a, b) => b.length - a.length)[0];
    if (longest && longest.length >= 4) {
      const extra = await runQuery([longest], 65);
      rows = [...rows, ...extra];
    }
  }

  const seen = new Set<string>();
  const scored: Array<{ item: SearchVideoItem; score: number }> = [];
  for (const r of rows) {
    const videoId = String(r?.video_id || '').trim();
    if (
      r?.embeddable === false ||
      isVideoMarkedUnplayable(videoId) ||
      !/^[A-Za-z0-9_-]{11}$/.test(videoId) ||
      seen.has(videoId)
    ) {
      continue;
    }
    seen.add(videoId);
    const title = String(r?.title || 'Video de YouTube');
    const channelName = String(r?.creator_name || 'YouTube');
    let score = scoreSemanticMatch({ title, channelName }, queryNorm);
    if (score <= 0) continue; // Descarta resultados que no coinciden semánticamente
    if (categoryTag === 'noticias') {
      const chLow = normText(channelName);
      if (/\b(c5n|todo noticias|tn|infobae|el destape|la nacion|ln\+|a24|telefe|cronica|america tv|canal 26|tv publica|dw|bbc|cnn|rtve|france 24|euronews)\b/.test(chLow)) {
        score += 35;
      }
    }

    scored.push({
      score,
      item: {
        videoId,
        title,
        channelName,
        channelId: r?.creator_id ? String(r.creator_id) : undefined,
        thumbnail: String(r?.thumbnail_url || r?.thumbnail || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`),
        watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
        duration: formatDurationLabel(r?.duration_text, r?.duration_seconds),
        durationSeconds: parseDurationToSeconds(r?.duration_text, r?.duration_seconds),
        views: typeof r?.views === 'number' && r.views > 0 ? r.views : undefined,
        publishedAt: r?.published_at ? String(r.published_at) : undefined,
        sourceLabel: 'Base ATLAS (0 cuota)',
        tags: Array.isArray(r?.tags) ? r.tags.map(String) : []
      }
    });
  }

  scored.sort((a, b) => b.score - a.score);
  const results = scored.slice(0, 50).map((s) => s.item);
  if (offset === 0 && results.length >= 6) {
    const mpItems = await fetchFastMultiPlatformSearchItems(categoryTag, coreTokens);
    if (mpItems[0]) results.splice(Math.min(3, results.length), 0, mpItems[0]);
    if (mpItems[1]) results.splice(Math.min(9, results.length), 0, mpItems[1]);
  }
  return results.slice(0, 50);
}

async function fetchFastMultiPlatformSearchItems(
  categoryTag: string | null,
  tokens: string[],
  rotateOffset = 0
): Promise<SearchVideoItem[]> {
  const fetchOne = async (prov: 'vimeo' | 'archive'): Promise<SearchVideoItem | null> => {
    try {
      let req = supabase
        .from('youapp_index')
        .select('video_id,title,creator_name,tags,thumbnail_url,thumbnail,duration_text,duration_seconds,views,url,embed_url')
        .eq('provider', prov)
        .eq('embeddable', true)
        .gte('duration_seconds', 90)
        .lte('duration_seconds', 5400);

      const safeTokens = tokens
        .map((t) => t.replace(/[,%()]/g, '').trim())
        .filter((t) => t.length >= 3)
        .slice(0, 2);

      if (safeTokens.length > 0) {
        req = req.or(safeTokens.map((t) => `title.ilike.%${t}%,creator_name.ilike.%${t}%`).join(','));
      } else if (categoryTag && categoryTag !== 'todos') {
        const tagMap: Record<string, string> = {
          'peliculas-completas': 'cine',
          documentales: 'documentales',
          historia: 'historia',
          musica: 'musica',
          deportes: 'deportes'
        };
        const mapped = tagMap[categoryTag] || categoryTag;
        req = req.contains('tags', [mapped]);
      }

      const safeOff = safeTokens.length > 0 ? 0 : Math.max(0, Math.min(40, rotateOffset));
      const { data, error } = await req
        .order('views', { ascending: false, nullsFirst: false })
        .range(safeOff, safeOff + 4);
      if (error || !Array.isArray(data) || data.length === 0) return null;
      const r = data[Math.floor(Math.random() * Math.min(3, data.length))] || data[0];
      const vid = String(r?.video_id || '').trim();
      if (!vid || !r?.title) return null;

      const watchUrl =
        String((r as any).url || '').trim() ||
        (prov === 'vimeo' ? `https://vimeo.com/${vid}` : `https://archive.org/details/${encodeURIComponent(vid)}`);
      const embedUrl =
        String((r as any).embed_url || '').trim() ||
        (prov === 'vimeo'
          ? `https://player.vimeo.com/video/${vid}`
          : `https://archive.org/embed/${encodeURIComponent(vid)}`);

      return {
        videoId: vid,
        provider: prov,
        title: String(r.title).trim(),
        channelName: String(r.creator_name || (prov === 'vimeo' ? 'Vimeo' : 'Archive.org')).trim(),
        thumbnail:
          String(r.thumbnail_url || r.thumbnail || '').trim() ||
          (prov === 'archive' ? `https://archive.org/services/img/${encodeURIComponent(vid)}` : ''),
        watchUrl,
        embedUrl,
        duration: formatDurationLabel(r.duration_text, r.duration_seconds),
        durationSeconds: parseDurationToSeconds(r.duration_text, r.duration_seconds),
        views: typeof r.views === 'number' && r.views > 0 ? r.views : undefined,
        sourceLabel: prov === 'vimeo' ? 'Vimeo · 0 anuncios' : 'Archive.org · 0 anuncios',
        tags: Array.isArray(r.tags) ? r.tags.map(String) : []
      };
    } catch {
      return null;
    }
  };

  const [vimeoItem, archiveItem] = await Promise.all([fetchOne('vimeo'), fetchOne('archive')]);
  return [vimeoItem, archiveItem].filter((x): x is SearchVideoItem => Boolean(x));
}

async function fetchMyAlgorithmFeed(
  profile: AlgorithmProfile | undefined,
  userRegion: UserRegionCode,
  recentQueries: string[],
  likedIds: string[],
  forceRefresh = false
): Promise<SearchVideoItem[]> {
  const weights = profile?.weights || {
    afinidad: 75,
    actualidad: 70,
    diversidad: 65,
    nuevosCreadores: 60,
    popularidad: 70
  };
  const rules = { ...defaultRules, ...(profile?.rules || {}) };
  const topicMix = normalizeTopicMixTo100(profile?.topicMix);
  const topicSignature = Object.entries(topicMix)
    .map(([k, v]) => `${k}:${v}`)
    .join(',');
  const rulesSignature = `${rules.prioridadArgentina ? 1 : 0}${rules.noRepetido ? 1 : 0}${rules.max30Min ? 1 : 0}${rules.masDocumentalesNoche ? 1 : 0}${rules.menosNoticias24h ? 1 : 0}`;
  const activeCountry = getActiveCountryProfile();
  const cacheKey = `algo::${profile?.id || 'default'}::${weights.afinidad}-${weights.actualidad}-${weights.diversidad}-${weights.nuevosCreadores}-${weights.popularidad}::${rulesSignature}::${topicSignature}::${activeCountry.code}::${recentQueries[0] || ''}`;
  if (!forceRefresh) {
    const cached = SEARCH_RAM_CACHE.get(cacheKey);
    if (cached && cached.expires > Date.now() && cached.items.length > 0) {
      return cached.items;
    }
  }

  const selectCols =
    'video_id,title,creator_id,creator_name,tags,language,thumbnail_url,thumbnail,duration_text,duration_seconds,views,published_at,created_at';

  const fetchPublicAlgoBucket = async (params: {
    source?: string;
    tags?: string[];
    order: string;
    limit: number;
    offset?: number;
    orFilter?: string;
  }): Promise<{ data: any[] }> => {
    try {
      const qs = new URLSearchParams({
        select: selectCols,
        provider: 'eq.youtube',
        embeddable: 'eq.true',
        order: params.order,
        limit: String(params.limit),
        offset: String(params.offset || 0)
      });
      if (params.source) qs.set('source', `eq.${params.source}`);
      if (params.tags && params.tags.length > 0) qs.set('tags', `cs.{${params.tags.join(',')}}`);
      if (params.orFilter) qs.set('or', `(${params.orFilter})`);
      const res = await fetch(`${supabaseUrl}/rest/v1/youapp_index?${qs.toString()}`, {
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
          Accept: 'application/json'
        }
      });
      if (!res.ok) return { data: [] };
      const data = await res.json();
      return { data: Array.isArray(data) ? data : [] };
    } catch {
      return { data: [] };
    }
  };

  const lastQuery = (recentQueries[0] || '').trim().replace(/[,%()]/g, ' ').trim();
  const affinityToken =
    lastQuery.length >= 3 && !QUICK_CATEGORIES.some((c) => normText(c.label) === normText(lastQuery))
      ? normText(lastQuery).split(/\s+/).find((t) => t.length >= 4 && !STOP_WORDS.has(t)) || ''
      : '';

  // Desplazamiento rotativo profundo sobre la base real (+482K videos en español) para nunca mostrar la misma grilla estática
  const liveOffset = Math.floor(Math.random() * 28);
  const musicOffset = Math.floor(Math.random() * 2400);
  const docOffset = Math.floor(Math.random() * 450);
  const sportsOffset = Math.floor(Math.random() * 350);
  const movieOffset = Math.floor(Math.random() * 1800);
  const esCuratedOffset = Math.floor(Math.random() * 4000);
  const totalTopicSum = (Object.values(topicMix) as number[]).reduce((a, b) => a + Math.max(0, b || 0), 0);
  const isTopicEnabled = (k: AlgorithmTopicKey) =>
    totalTopicSum <= 0 ? true : (topicMix[k] ?? 0) > 0;
  const bucketLimitFor = (k: AlgorithmTopicKey, base: number) => {
    if (!isTopicEnabled(k)) return 0;
    const pct = topicMix[k] ?? 0;
    return Math.min(60, Math.max(base, Math.ceil((pct / 100) * 75)));
  };

  const emptyBucket = Promise.resolve({ data: [] as any[] });
  const [
    countryNewsRes,
    notRes,
    rockRes,
    docRes,
    streamRes,
    depRes,
    cineRes,
    iaRes,
    histRes,
    relRes,
    relBroadRes,
    autoRes,
    autoBroadRes,
    affRes
  ] = await Promise.all([
    isTopicEnabled('noticias')
      ? fetchPublicAlgoBucket({ source: 'live_tv_rss_sync', tags: ['livecat-cable-noticias'], order: 'created_at.desc', limit: bucketLimitFor('noticias', 20), offset: liveOffset })
      : emptyBucket,
    isTopicEnabled('noticias')
      ? fetchPublicAlgoBucket({ source: 'live_tv_rss_sync', tags: ['livecat-tv-de-aire'], order: 'created_at.desc', limit: bucketLimitFor('noticias', 18), offset: liveOffset })
      : emptyBucket,
    isTopicEnabled('musica')
      ? fetchPublicAlgoBucket({ tags: ['musica-curada'], order: 'created_at.desc', limit: bucketLimitFor('musica', 28), offset: musicOffset })
      : emptyBucket,
    isTopicEnabled('documentales')
      ? fetchPublicAlgoBucket({ tags: ['doc-curado'], order: 'created_at.desc', limit: bucketLimitFor('documentales', 28), offset: docOffset })
      : emptyBucket,
    isTopicEnabled('streaming')
      ? fetchPublicAlgoBucket({ source: 'live_tv_rss_sync', tags: ['livecat-streams-en-vivo'], order: 'created_at.desc', limit: bucketLimitFor('streaming', 20), offset: liveOffset })
      : emptyBucket,
    isTopicEnabled('deportes')
      ? fetchPublicAlgoBucket({ tags: ['deportes-curado'], order: 'created_at.desc', limit: bucketLimitFor('deportes', 24), offset: sportsOffset })
      : emptyBucket,
    isTopicEnabled('cine')
      ? fetchPublicAlgoBucket({ tags: ['pelicula-verificada'], order: 'created_at.desc', limit: bucketLimitFor('cine', 24), offset: movieOffset })
      : emptyBucket,
    isTopicEnabled('ia_ciencia')
      ? fetchPublicAlgoBucket({ tags: ['es-curado', 'canal-oro'], order: 'created_at.desc', limit: bucketLimitFor('ia_ciencia', 24), offset: esCuratedOffset })
      : emptyBucket,
    isTopicEnabled('historia')
      ? fetchPublicAlgoBucket({ tags: ['es-curado', 'edad-adultos'], order: 'created_at.desc', limit: bucketLimitFor('historia', 24), offset: Math.floor(Math.random() * 3000) })
      : emptyBucket,
    isTopicEnabled('religioso')
      ? fetchPublicAlgoBucket({ tags: ['religioso'], order: 'created_at.desc', limit: bucketLimitFor('religioso', 30) })
      : emptyBucket,
    isTopicEnabled('religioso') && (topicMix.religioso ?? 0) >= 15
      ? fetchPublicAlgoBucket({
          order: 'views.desc.nullslast',
          limit: bucketLimitFor('religioso', 30),
          orFilter: 'title.ilike.*misa*,title.ilike.*evangelio*,title.ilike.*biblia*,title.ilike.*oracion*,title.ilike.*dios*,title.ilike.*iglesia*,title.ilike.*jesus*,title.ilike.*papa*'
        })
      : emptyBucket,
    isTopicEnabled('autoayuda')
      ? fetchPublicAlgoBucket({ tags: ['autoayuda'], order: 'created_at.desc', limit: bucketLimitFor('autoayuda', 24) })
      : emptyBucket,
    isTopicEnabled('autoayuda') && (topicMix.autoayuda ?? 0) >= 15
      ? fetchPublicAlgoBucket({
          order: 'views.desc.nullslast',
          limit: bucketLimitFor('autoayuda', 24),
          orFilter: 'title.ilike.*estoic*,title.ilike.*meditaci*,title.ilike.*ansiedad*,title.ilike.*psicolog*,title.ilike.*habitos*'
        })
      : emptyBucket,
    affinityToken
      ? supabase
          .from('youapp_index')
          .select(selectCols)
          .eq('provider', 'youtube')
          .or(`title.ilike.%${affinityToken}%,creator_name.ilike.%${affinityToken}%`)
          .limit(12)
      : emptyBucket
  ]);

  const excludeForeign = (rows: any[], bucketTag?: string) =>
    rows.filter((r) => {
      if (bucketTag && !passesCategoryGate(r, bucketTag)) return false;
      if (!rules.prioridadArgentina) return true;
      const tags = Array.isArray(r?.tags) ? r.tags : [];
      const hasOtherCountry = tags.some(
        (t: any) => typeof t === 'string' && t.startsWith('country-') && t !== activeCountry.tag
      );
      return !hasOtherCountry;
    });

  const combinedNews = [
    ...(Array.isArray(countryNewsRes.data) ? countryNewsRes.data.filter((r: any) => passesCategoryGate(r, 'noticias')) : []),
    ...excludeForeign(Array.isArray(notRes.data) ? notRes.data : [], 'noticias')
  ];
  const newsMixed = mixNewsByUserRegion(combinedNews, userRegion);
  const pool: Array<{ row: any; bucket: AlgorithmTopicKey | 'afinidad'; isAffinity?: boolean }> = [
    ...newsMixed.map((row) => ({ row, bucket: 'noticias' as const })),
    ...(Array.isArray(affRes.data) ? excludeForeign(affRes.data).map((row: any) => ({ row, bucket: 'afinidad' as const, isAffinity: true })) : []),
    ...(Array.isArray(rockRes.data) ? excludeForeign(rockRes.data, 'rock').map((row: any) => ({ row, bucket: 'musica' as const })) : []),
    ...(Array.isArray(docRes.data) ? excludeForeign(docRes.data, 'documentales').map((row: any) => ({ row, bucket: 'documentales' as const })) : []),
    ...(Array.isArray(streamRes.data) ? excludeForeign(streamRes.data, 'streaming').map((row: any) => ({ row, bucket: 'streaming' as const })) : []),
    ...(Array.isArray(depRes.data) ? excludeForeign(depRes.data, 'deportes').map((row: any) => ({ row, bucket: 'deportes' as const })) : []),
    ...(Array.isArray(cineRes.data) ? excludeForeign(cineRes.data, 'cine').map((row: any) => ({ row, bucket: 'cine' as const })) : []),
    ...(Array.isArray(iaRes.data) ? excludeForeign(iaRes.data, 'ia-cursos').map((row: any) => ({ row, bucket: 'ia_ciencia' as const })) : []),
    ...(Array.isArray(histRes.data) ? excludeForeign(histRes.data, 'historia').map((row: any) => ({ row, bucket: 'historia' as const })) : []),
    ...(Array.isArray(relRes.data) ? relRes.data.map((row: any) => ({ row, bucket: 'religioso' as const })) : []),
    ...(Array.isArray(relBroadRes.data) ? relBroadRes.data.map((row: any) => ({ row, bucket: 'religioso' as const })) : []),
    ...(Array.isArray(autoRes.data) ? autoRes.data.map((row: any) => ({ row, bucket: 'autoayuda' as const })) : []),
    ...(Array.isArray(autoBroadRes.data) ? autoBroadRes.data.map((row: any) => ({ row, bucket: 'autoayuda' as const })) : [])
  ];

  // Historial de videos ya vistos para la regla real "No repetir videos"
  const watchedIds = new Set<string>();
  if (rules.noRepetido) {
    try {
      const scopes = useWatchContinuityStore.getState().entriesByScope || {};
      for (const map of Object.values(scopes)) {
        if (!map) continue;
        for (const entry of Object.values(map)) {
          const cid = String((entry as any)?.contentId || '').trim();
          const m = cid.match(/([A-Za-z0-9_-]{11})/);
          if (m?.[1]) watchedIds.add(m[1]);
        }
      }
    } catch {
      // ignore continuity read errors
    }
  }

  const likedSet = new Set(likedIds);
  const nowMs = Date.now();
  const seenVid = new Set<string>();
  const scored: Array<{ row: any; bucket: AlgorithmTopicKey | 'afinidad'; score: number }> = [];

  for (const entry of pool) {
    const r = entry.row;
    const vid = String(r?.video_id || '').trim();
    if (!/^[A-Za-z0-9_-]{11}$/.test(vid) || seenVid.has(vid)) continue;
    seenVid.add(vid);

    if (rules.noRepetido && watchedIds.has(vid)) continue;
    const durSec = parseDurationToSeconds(r?.duration_text, r?.duration_seconds);
    if (rules.max30Min && durSec && durSec > 1800) continue;

    const views = Number(r?.views || 0);
    const popNorm = views > 0 ? Math.min(1, Math.log10(views + 10) / 8) : 0.25;
    const pubRaw = r?.published_at || r?.created_at;
    const pubMs = pubRaw ? new Date(pubRaw).getTime() : 0;
    const ageDays = pubMs > 0 && !Number.isNaN(pubMs) ? Math.max(0, (nowMs - pubMs) / 86_400_000) : 180;
    const recencyNorm = ageDays <= 2 ? 1 : ageDays <= 14 ? 0.8 : ageDays <= 60 ? 0.5 : 0.2;
    const esBonus = r?.language === 'es' ? 14 : 0;
    const affBoost = (entry.isAffinity ? 1 : 0) + (likedSet.has(vid) ? 0.5 : 0);
    const newsBoost = entry.bucket === 'noticias' ? 0.35 : 0;
    const topicPct = entry.bucket === 'afinidad' ? 75 : (topicMix[entry.bucket] ?? 40);
    const topicWeightBonus = (topicPct / 100) * 145;
    const ruleBonus =
      (entry.bucket === 'noticias' && rules.menosNoticias24h ? -95 : 0) +
      ((entry.bucket === 'documentales' || entry.bucket === 'historia') && rules.masDocumentalesNoche ? 55 : 0) +
      ((entry.bucket === 'noticias' || entry.bucket === 'streaming') && rules.prioridadArgentina ? 22 : 0);

    const score =
      topicWeightBonus +
      affBoost * (weights.afinidad || 60) * 1.1 +
      (recencyNorm + newsBoost) * (weights.actualidad || 60) +
      popNorm * (weights.popularidad || 60) +
      esBonus +
      ruleBonus;

    scored.push({ row: r, bucket: entry.bucket, score });
  }

  scored.sort((a, b) => b.score - a.score);

  // Armar listas ordenadas por tema y repartir EXACTAMENTE según el porcentaje del usuario (total 50 videos)
  const targetFeedSize = 50;
  const byBucket = new Map<string, Array<{ row: any; bucket: AlgorithmTopicKey | 'afinidad'; score: number }>>();
  for (const s of scored) {
    const arr = byBucket.get(s.bucket) || [];
    arr.push(s);
    byBucket.set(s.bucket, arr);
  }

  const bucketQuota = new Map<AlgorithmTopicKey, number>();
  const topicEntries = (Object.entries(topicMix) as Array<[AlgorithmTopicKey, number]>).filter(
    ([, pct]) => pct > 0
  );
  for (const [k, pct] of topicEntries) {
    let q = Math.round((pct / 100) * targetFeedSize);
    if (pct >= 2 && q === 0) q = 1;
    if (rules.menosNoticias24h && k === 'noticias') q = Math.min(q, 2);
    bucketQuota.set(k, q);
  }

  // Selección exacta por cuota de cada tema (permitiendo más videos del mismo canal si el tema tiene % alto)
  const pickedByTopic = new Map<AlgorithmTopicKey, any[]>();
  for (const [k, quota] of bucketQuota.entries()) {
    const candidates = byBucket.get(k) || [];
    const maxPerCreator = Math.max(1, Math.ceil(quota / 4));
    const creatorCount = new Map<string, number>();
    const chosen: any[] = [];
    for (const c of candidates) {
      if (chosen.length >= quota) break;
      const cKey = normText(String(c.row?.creator_id || c.row?.creator_name || c.row?.video_id || ''));
      const used = creatorCount.get(cKey) || 0;
      if (used >= maxPerCreator) continue;
      creatorCount.set(cKey, used + 1);
      chosen.push(c.row);
    }
    if (chosen.length < quota) {
      const chosenIds = new Set(chosen.map((r) => String(r.video_id)));
      for (const c of candidates) {
        if (chosen.length >= quota) break;
        if (chosenIds.has(String(c.row.video_id))) continue;
        chosenIds.add(String(c.row.video_id));
        chosen.push(c.row);
      }
    }
    pickedByTopic.set(k, chosen);
  }

  // Intercalado proporcional ponderado (weighted round-robin) para respetar la proporción desde el primer video
  const orderedRows: any[] = [];
  const cursors = new Map<AlgorithmTopicKey, number>();
  const accum = new Map<AlgorithmTopicKey, number>();
  for (const [k] of topicEntries) {
    cursors.set(k, 0);
    accum.set(k, 0);
  }

  for (let step = 0; step < targetFeedSize; step += 1) {
    let bestTopic: AlgorithmTopicKey | null = null;
    let bestVal = -1;
    for (const [k, pct] of topicEntries) {
      const list = pickedByTopic.get(k) || [];
      const cur = cursors.get(k) || 0;
      if (cur >= list.length) continue;
      const nextAcc = (accum.get(k) || 0) + pct;
      accum.set(k, nextAcc);
      if (nextAcc > bestVal) {
        bestVal = nextAcc;
        bestTopic = k;
      }
    }
    if (!bestTopic) break;
    const list = pickedByTopic.get(bestTopic) || [];
    const cur = cursors.get(bestTopic) || 0;
    orderedRows.push(list[cur]);
    cursors.set(bestTopic, cur + 1);
    accum.set(bestTopic, (accum.get(bestTopic) || 0) - 100);
  }

  // Memoria anti-repetición de sesión: mandar al fondo los videos ya mostrados recientemente
  let recentlyShownIds = new Set<string>();
  try {
    const rawSeen = sessionStorage.getItem('youapp_algo_seen_v1');
    if (rawSeen) {
      const parsed = JSON.parse(rawSeen);
      if (Array.isArray(parsed)) recentlyShownIds = new Set(parsed.map(String));
    }
  } catch {
    // ignore storage errors
  }

  const out: SearchVideoItem[] = [];
  const deferredSeen: SearchVideoItem[] = [];
  const emittedIds = new Set<string>();
  for (const r of orderedRows) {
    const vid = String(r.video_id).trim();
    if (!vid || emittedIds.has(vid)) continue;
    emittedIds.add(vid);
    const durLabel = formatDurationLabel(r?.duration_text, r?.duration_seconds);
    const item: SearchVideoItem = {
      videoId: vid,
      title: String(r?.title || 'Video de YouTube'),
      channelName: String(r?.creator_name || 'YouTube'),
      channelId: r?.creator_id ? String(r.creator_id) : undefined,
      thumbnail: String(r?.thumbnail_url || r?.thumbnail || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`),
      watchUrl: `https://www.youtube.com/watch?v=${vid}`,
      duration: durLabel,
      durationSeconds: parseDurationToSeconds(durLabel, r?.duration_seconds),
      views: Number(r?.views) > 0 ? Number(r.views) : undefined,
      publishedAt: r?.published_at || r?.created_at ? String(r?.published_at || r?.created_at) : undefined,
      sourceLabel: 'Mi Algoritmo (0 cuota)',
      tags: Array.isArray(r?.tags) ? r.tags.map(String) : []
    };
    if (recentlyShownIds.has(vid)) deferredSeen.push(item);
    else out.push(item);
  }
  const finalOut = [...out, ...deferredSeen].slice(0, targetFeedSize);

  // Intercalar 1 Vimeo + 1 Archive.org rápidos (0 anuncios) dentro de los primeros 15 videos de Mi Algoritmo
  if (finalOut.length >= 6) {
    const mpAlgo = await fetchFastMultiPlatformSearchItems(
      'todos',
      [],
      Math.floor(Math.random() * 35)
    ).catch(() => [] as SearchVideoItem[]);
    if (mpAlgo[0]) finalOut.splice(Math.min(3, finalOut.length), 0, mpAlgo[0]);
    if (mpAlgo[1]) finalOut.splice(Math.min(9, finalOut.length), 0, mpAlgo[1]);
  }
  const trimmedOut = finalOut.slice(0, targetFeedSize);

  try {
    const nextSeen = Array.from(
      new Set([...trimmedOut.slice(0, 30).map((x) => x.videoId), ...Array.from(recentlyShownIds)])
    ).slice(0, 120);
    sessionStorage.setItem('youapp_algo_seen_v1', JSON.stringify(nextSeen));
  } catch {
    // ignore
  }

  if (trimmedOut.length > 0) {
    SEARCH_RAM_CACHE.set(cacheKey, { items: trimmedOut, hasMore: true, expires: Date.now() + 60_000 });
  }
  return trimmedOut;
}

const SHORT_VERTICAL_TAGS = new Set([
  'shorts',
  'short',
  'youtube-shorts',
  'yt-shorts',
  'reels',
  'reel',
  'tiktok',
  'vertical',
  '9:16'
]);

function isShortOrVerticalVideo(item: SearchVideoItem): boolean {
  if (Array.isArray(item.tags)) {
    for (const t of item.tags) {
      if (SHORT_VERTICAL_TAGS.has(String(t).toLowerCase().trim())) return true;
    }
  }
  if (/\/shorts\//i.test(item.watchUrl || '')) return true;
  if (/(^|\s)(#shorts?|#reels?|#tiktok)\b|\((short|reel)\)|\[(short|reel)\]/i.test(item.title || '')) {
    return true;
  }
  const sec = item.durationSeconds ?? parseDurationToSeconds(item.duration);
  if (sec > 0 && sec <= 62) return true;
  return false;
}

const VERTICAL_CACHE_KEY = 'youapp_yt_vertical_map_v1';
const verticalOrientationCache = new Map<string, boolean>();

function loadVerticalCache(): Set<string> {
  const out = new Set<string>();
  if (typeof window === 'undefined') return out;
  try {
    const raw = sessionStorage.getItem(VERTICAL_CACHE_KEY);
    if (raw) {
      const obj = JSON.parse(raw) as Record<string, boolean>;
      for (const [k, v] of Object.entries(obj)) {
        verticalOrientationCache.set(k, Boolean(v));
        if (v) out.add(k);
      }
    }
  } catch {
    // ignore
  }
  return out;
}

function saveVerticalCache() {
  if (typeof window === 'undefined') return;
  try {
    const obj: Record<string, boolean> = {};
    let count = 0;
    for (const [k, v] of verticalOrientationCache.entries()) {
      obj[k] = v;
      count += 1;
      if (count >= 400) break;
    }
    sessionStorage.setItem(VERTICAL_CACHE_KEY, JSON.stringify(obj));
  } catch {
    // ignore
  }
}

const MULTI_PROV_CACHE = new Map<string, { items: SearchVideoItem[]; expires: number }>();
const MULTI_PROV_TTL_MS = 5 * 60 * 1000;

const EXTERNAL_STOPWORDS = new Set([
  'de', 'del', 'la', 'las', 'el', 'los', 'en', 'y', 'o', 'un', 'una', 'unos', 'unas',
  'con', 'por', 'para', 'al', 'lo', 'su', 'sus', 'mi', 'mis', 'the', 'of', 'and', 'in', 'to', 'on', 'for', 'with'
]);

/**
 * Filtro semántico estricto para resultados externos (PeerTube, Archive, Odysee, Vimeo):
 * evita coincidencias flojas tipo OR (ej. "Empathic Leon" al buscar "leon gieco").
 * Exige que el título o canal contenga TODOS los términos clave (2-3 palabras) o >= 75% (4+ palabras).
 */
function matchesStrictExternalQuery(title: string, channelName: string, rawQuery: string): boolean {
  const qNorm = normText(rawQuery);
  const allTokens = qNorm.split(/\s+/).filter((t) => t.length >= 2);
  const tokens = allTokens.filter((t) => !EXTERNAL_STOPWORDS.has(t));
  const targetTokens = tokens.length > 0 ? tokens : allTokens;
  if (targetTokens.length === 0) return true;

  const hay = ` ${normText(`${title} ${channelName}`)} `;
  if (targetTokens.length === 1) {
    return hay.includes(targetTokens[0]);
  }
  const matchedCount = targetTokens.filter((t) => hay.includes(t)).length;
  if (targetTokens.length <= 3) {
    return matchedCount === targetTokens.length;
  }
  return matchedCount / targetTokens.length >= 0.75;
}

async function searchDailymotionAndVimeo(rawQuery: string, trendingMode = false): Promise<SearchVideoItem[]> {
  const clean = rawQuery.trim();
  if (!trendingMode && (!clean || normText(clean) === 'todos')) return [];

  const cacheKey = trendingMode ? '__trending__' : normText(clean);
  const cached = MULTI_PROV_CACHE.get(cacheKey);
  if (cached && cached.expires > Date.now()) {
    return cached.items;
  }

  // 1. Vimeo (Supabase Edge Function `vimeo-provider`, 100% embebible HD, 0 cuota YouTube)
  const vimeoPromise = (async (): Promise<SearchVideoItem[]> => {
    try {
      const vQuery = trendingMode ? 'short film documentary cinema' : clean;
      if (vQuery.length < 2) return [];
      const sbUrl =
        ((import.meta as any)?.env?.VITE_SUPABASE_URL as string) ||
        'https://jtnurafmngaxdwlzpvxv.supabase.co';
      const sbAnon =
        ((import.meta as any)?.env?.VITE_SUPABASE_ANON_KEY as string) ||
        'sb_publishable_IWSDC0aWUR8cvOPrwYSaqg_JU8aASm8';
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 3200);
      const res = await fetch(`${sbUrl}/functions/v1/vimeo-provider`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: sbAnon,
          Authorization: `Bearer ${sbAnon}`
        },
        body: JSON.stringify({
          query: vQuery,
          limit: 6,
          sort: 'relevant',
          ingest: true
        }),
        signal: controller.signal
      });
      window.clearTimeout(timer);
      if (!res.ok) return [];
      const data = await res.json();
      if (!Array.isArray(data?.items)) return [];
      const mapped: SearchVideoItem[] = [];
      for (const r of data.items) {
        const rawId = String(r?.providerContentId || r?.id || '').replace(/^vimeo_/, '').trim();
        if (!rawId) continue;
        const dur = Number(r?.durationSeconds || 0);
        if (dur > 0 && dur <= 62) continue;
        const thumb = String(r?.thumbnailUrl || r?.thumbnail || '');
        if (!thumb) continue;
        mapped.push({
          videoId: `vm_${rawId}`,
          title: String(r?.title || 'Video en Vimeo'),
          channelName: String(r?.creatorName || r?.channelTitle || 'Vimeo'),
          channelId: r?.creatorId ? String(r.creatorId) : undefined,
          thumbnail: thumb,
          watchUrl: String(r?.canonicalUrl || `https://vimeo.com/${rawId}`),
          duration: dur > 0 ? formatDurationLabel('', dur) : undefined,
          durationSeconds: dur > 0 ? dur : undefined,
          views: typeof r?.viewCount === 'number' && r.viewCount > 0 ? r.viewCount : undefined,
          publishedAt: r?.publishedAt ? String(r.publishedAt) : undefined,
          provider: 'vimeo',
          sourceLabel: 'Vimeo',
          tags: ['vimeo']
        });
      }
      return mapped;
    } catch {
      return [];
    }
  })();

  // 2. PeerTube (SepiaSearch API pública oficial, 100% embebible sin anuncios, nsfw=false)
  const peertubePromise = (async (): Promise<SearchVideoItem[]> => {
    try {
      const ptQuery = trendingMode ? 'documentary cinema music science' : clean;
      if (ptQuery.length < 2) return [];
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 2800);
      const ptUrl = `https://sepiasearch.org/api/v1/search/videos?search=${encodeURIComponent(ptQuery)}&count=6&nsfw=false&hasHLSFiles=true&sort=${trendingMode ? '-views' : '-match'}`;
      const res = await fetch(ptUrl, { signal: controller.signal });
      window.clearTimeout(timer);
      if (!res.ok) return [];
      const data = await res.json();
      const list = Array.isArray(data?.data) ? data.data : [];
      const mapped: SearchVideoItem[] = [];
      for (const v of list) {
        const uuid = String(v?.uuid || '').trim();
        const rawUrl = String(v?.url || '').trim();
        const embedPath = String(v?.embedPath || '').trim();
        const thumb = String(v?.thumbnailUrl || v?.previewUrl || '').trim();
        const dur = Number(v?.duration || 0);
        if (!uuid || !rawUrl || !embedPath || !thumb) continue;
        if (dur > 0 && dur <= 62) continue;
        let origin = '';
        try {
          origin = new URL(rawUrl).origin;
        } catch {
          continue;
        }
        if (!origin.startsWith('https://')) continue;
        mapped.push({
          videoId: `pt_${uuid}`,
          title: String(v?.name || 'Video en PeerTube'),
          channelName: String(v?.channel?.displayName || v?.account?.displayName || 'PeerTube'),
          thumbnail: thumb,
          watchUrl: rawUrl,
          embedUrl: `${origin}${embedPath}?autoplay=1&title=0&warningTitle=0&p2p=0&peertubeLink=0&api=1`,
          duration: dur > 0 ? formatDurationLabel('', dur) : undefined,
          durationSeconds: dur > 0 ? dur : undefined,
          views: typeof v?.views === 'number' && v.views > 0 ? v.views : undefined,
          publishedAt: v?.publishedAt ? String(v.publishedAt) : undefined,
          provider: 'peertube',
          sourceLabel: 'PeerTube',
          tags: ['peertube']
        });
      }
      return mapped;
    } catch {
      return [];
    }
  })();

  // 3. Internet Archive (archive.org API pública oficial, cine clásico, documentales e historia, 100% embebible)
  const archivePromise = (async (): Promise<SearchVideoItem[]> => {
    try {
      const safeTerm = clean.replace(/["()\\/:]/g, ' ').trim();
      const sfwExclude =
        'AND NOT (title:(sex OR adult OR nude OR erotic OR xxx OR porn) OR subject:(adult OR erotica OR nudity))';
      const qExpr = trendingMode
        ? `mediatype:(movies) AND format:(MPEG4 OR h.264) AND (collection:(feature_films) OR collection:(classic_tv) OR collection:(documentaries)) ${sfwExclude}`
        : `mediatype:(movies) AND format:(MPEG4 OR h.264) AND (${safeTerm}) ${sfwExclude}`;
      if (!trendingMode && safeTerm.length < 2) return [];
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 3500);
      const arUrl = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(qExpr)}&fl[]=identifier,title,creator,downloads,publicdate&sort[]=downloads+desc&rows=6&output=json`;
      const res = await fetch(arUrl, { signal: controller.signal });
      window.clearTimeout(timer);
      if (!res.ok) return [];
      const data = await res.json();
      const docs = Array.isArray(data?.response?.docs) ? data.response.docs : [];
      const mapped: SearchVideoItem[] = [];
      for (const doc of docs) {
        const id = String(doc?.identifier || '').trim();
        const title = Array.isArray(doc?.title) ? String(doc.title[0] || '') : String(doc?.title || '');
        if (!id || !title) continue;
        if (/\b(sex|nude|nudity|erotic|erotica|xxx|porn|adult)\b/i.test(`${id} ${title}`)) continue;
        const creator = Array.isArray(doc?.creator)
          ? String(doc.creator[0] || 'Internet Archive')
          : String(doc?.creator || 'Internet Archive');
        mapped.push({
          videoId: `ar_${id}`,
          title,
          channelName: creator,
          thumbnail: `https://archive.org/services/img/${encodeURIComponent(id)}`,
          watchUrl: `https://archive.org/details/${encodeURIComponent(id)}`,
          embedUrl: `https://archive.org/embed/${encodeURIComponent(id)}?autoplay=1`,
          views: typeof doc?.downloads === 'number' && doc.downloads > 0 ? doc.downloads : undefined,
          publishedAt: doc?.publicdate ? String(doc.publicdate) : undefined,
          provider: 'archive',
          sourceLabel: 'Archive',
          tags: ['archive']
        });
      }
      return mapped;
    } catch {
      return [];
    }
  })();

  // Nota: Odysee, Dailymotion y Twitch se excluyen de /search:
  // - Odysee: su backend da timeouts >10s y su iframe carga un SPA pesado sin control SmartBar.
  // - Dailymotion: exige Player ID en Dailymotion Studio (sin ID devuelve HTTP 403).
  // - Twitch: solo en vivo y exige parent= exacto.
  // Quedan 4 plataformas rápidas y 100% embebidas in-app: YouTube, Vimeo, PeerTube (HLS) y Internet Archive (SFW).
  const [vmHits, ptHits, arHits] = await Promise.all([
    vimeoPromise,
    peertubePromise,
    archivePromise
  ]);
  const out: SearchVideoItem[] = [];
  const seen = new Set<string>();
  const filterStrict = (list: SearchVideoItem[]) =>
    trendingMode
      ? list
      : list.filter((it) => matchesStrictExternalQuery(it.title, it.channelName, clean));

  const cleanVm = filterStrict(vmHits);
  const cleanPt = filterStrict(ptHits);
  const cleanAr = filterStrict(arHits);
  const maxLen = Math.max(cleanVm.length, cleanPt.length, cleanAr.length);
  for (let i = 0; i < maxLen; i += 1) {
    for (const it of [cleanVm[i], cleanPt[i], cleanAr[i]]) {
      if (it && !seen.has(it.videoId) && it.thumbnail) {
        seen.add(it.videoId);
        out.push(it);
      }
    }
  }
  const finalOut = out.slice(0, 14);
  if (finalOut.length > 0) {
    MULTI_PROV_CACHE.set(cacheKey, { items: finalOut, expires: Date.now() + MULTI_PROV_TTL_MS });
  }
  return finalOut;
}

function interleaveMultiProvider(
  primary: SearchVideoItem[],
  extra: SearchVideoItem[],
  queryNorm = ''
): SearchVideoItem[] {
  if (extra.length === 0) return primary;
  if (primary.length === 0) return extra;
  // Si un resultado de Vimeo o Dailymotion coincide exactamente con lo buscado (ej. "jazz infernal"), ponerlo primero
  const exactExtra: SearchVideoItem[] = [];
  const restExtra: SearchVideoItem[] = [];
  if (queryNorm.length >= 4) {
    for (const it of extra) {
      if (normText(it.title).includes(queryNorm)) exactExtra.push(it);
      else restExtra.push(it);
    }
  } else {
    restExtra.push(...extra);
  }

  const out: SearchVideoItem[] = [...exactExtra];
  let eIdx = 0;
  for (let i = 0; i < primary.length; i += 1) {
    out.push(primary[i]);
    // Primer resultado Dailymotion/Vimeo en el 3er lugar (visible sin hacer scroll) y luego cada 4 videos
    if ((i === 1 || (i > 1 && (i - 1) % 4 === 0)) && eIdx < restExtra.length) {
      out.push(restExtra[eIdx++]);
    }
  }
  while (eIdx < restExtra.length) out.push(restExtra[eIdx++]);
  return out;
}

export default function ChannelSearch() {
  const navigate = useNavigate();
  const location = useLocation();
  const { savedAlgorithms, activeAlgorithmId, setActiveAlgorithmId } = useStore();
  const activeAlgo = useMemo(
    () => savedAlgorithms.find((a) => a.id === activeAlgorithmId) || savedAlgorithms[0],
    [savedAlgorithms, activeAlgorithmId]
  );
  const inputRef = useRef<HTMLInputElement>(null);
  const catScrollRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLElement>(null);
  const previewSentinelRef = useRef<HTMLDivElement>(null);
  const previewIframeRef = useRef<HTMLIFrameElement>(null);
  const archiveVideoRef = useRef<HTMLVideoElement | null>(null);
  const searchRaceRef = useRef(0);

  const [previewIsPlaying, setPreviewIsPlaying] = useState(true);
  const [previewStartSec, setPreviewStartSec] = useState(0);
  const [isPreviewFrameReady, setIsPreviewFrameReady] = useState(false);
  const [archiveDirectUrl, setArchiveDirectUrl] = useState<string | 'fallback' | null>(null);
  const [openCardMenuId, setOpenCardMenuId] = useState<string | null>(null);

  useEffect(() => {
    if (!openCardMenuId) return;
    const close = () => setOpenCardMenuId(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenCardMenuId(null);
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [openCardMenuId]);
  const [isMiniPlayerManual, setIsMiniPlayerManual] = useState(false);
  const [isScrolledPastPlayer, setIsScrolledPastPlayer] = useState(false);
  const [lockedSlotHeight, setLockedSlotHeight] = useState<number>(0);
  const [hiddenToast, setHiddenToast] = useState<{ key: string; name: string } | null>(null);
  const hiddenToastTimerRef = useRef<number | null>(null);
  const [isYou4Mode, setIsYou4Mode] = useState(false);
  const [isMomentsMosaic, setIsMomentsMosaic] = useState(false);
  const [you4AudioSlot, setYou4AudioSlot] = useState(0);
  const [previewMoments, setPreviewMoments] = useState<VideoMoment[]>([]);
  const [castNotice, setCastNotice] = useState<string | null>(null);
  const [playerVolume, setPlayerVolume] = useState(100);
  const [isPreviewMuted, setIsPreviewMuted] = useState(false);
  const [sharedMutedBanner, setSharedMutedBanner] = useState(false);
  const [isVolumeOpen, setIsVolumeOpen] = useState(false);
  const [isCastOpen, setIsCastOpen] = useState(false);
  const [castCodeInput, setCastCodeInput] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [tasteSummary, setTasteSummary] = useState(() => getUserTasteSummary());
  useEffect(() => {
    const sync = () => setTasteSummary(getUserTasteSummary());
    window.addEventListener('youapp:taste-updated', sync);
    return () => window.removeEventListener('youapp:taste-updated', sync);
  }, []);
  const [likedVideoIds, setLikedVideoIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('youapp_search_likes_v1');
      const parsed = JSON.parse(raw || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [cardViewMode, setCardViewMode] = useState<'cinema' | 'capsule'>(() => {
    try {
      return localStorage.getItem('youapp_search_card_view_v1') === 'capsule' ? 'capsule' : 'cinema';
    } catch {
      return 'cinema';
    }
  });
  const [hoveredCardId, setHoveredCardId] = useState<string | null>(null);
  const hoverCardTimerRef = useRef<number | null>(null);
  const you4IframesRef = useRef<(HTMLIFrameElement | null)[]>([]);

  const handleSetCardViewMode = useCallback((mode: 'cinema' | 'capsule') => {
    setCardViewMode(mode);
    try {
      localStorage.setItem('youapp_search_card_view_v1', mode);
    } catch {
      // ignore
    }
  }, []);

  const handleCardHoverStart = useCallback((videoId: string) => {
    if (hoverCardTimerRef.current) window.clearTimeout(hoverCardTimerRef.current);
    hoverCardTimerRef.current = window.setTimeout(() => {
      setHoveredCardId(videoId);
    }, 250);
  }, []);

  const handleCardHoverEnd = useCallback(() => {
    if (hoverCardTimerRef.current) {
      window.clearTimeout(hoverCardTimerRef.current);
      hoverCardTimerRef.current = null;
    }
    setHoveredCardId(null);
  }, []);

  const handlePasteToMiTv = useCallback(
    (item: SearchVideoItem) => {
      navigate(`/mitv?add=${encodeURIComponent(item.watchUrl)}`);
    },
    [navigate]
  );

  const [previewVideo, setPreviewVideo] = useState<SearchVideoItem | null>(null);
  useLandscapeAutoFullscreen(Boolean(previewVideo), setIsFullscreen);

  const sendYtCommand = useCallback(
    (func: string, args: unknown[] = []) => {
      const win = previewIframeRef.current?.contentWindow;
      if (!win) return;
      const prov = previewVideo?.provider || 'youtube';
      try {
        if (prov === 'vimeo') {
          if (func === 'playVideo') win.postMessage(JSON.stringify({ method: 'play' }), '*');
          else if (func === 'pauseVideo') win.postMessage(JSON.stringify({ method: 'pause' }), '*');
          else if (func === 'mute') win.postMessage(JSON.stringify({ method: 'setVolume', value: 0 }), '*');
          else if (func === 'unMute') win.postMessage(JSON.stringify({ method: 'setVolume', value: 1 }), '*');
          else if (func === 'seekTo' && typeof args[0] === 'number') {
            win.postMessage(JSON.stringify({ method: 'setCurrentTime', value: args[0] }), '*');
          }
          return;
        }
        if (prov === 'peertube') {
          const id = Date.now() % 1000000;
          if (func === 'playVideo') win.postMessage({ type: 'peertube', method: 'play', id }, '*');
          else if (func === 'pauseVideo') win.postMessage({ type: 'peertube', method: 'pause', id }, '*');
          else if (func === 'mute') win.postMessage({ type: 'peertube', method: 'setVolume', params: [0], id }, '*');
          else if (func === 'unMute') win.postMessage({ type: 'peertube', method: 'setVolume', params: [1], id }, '*');
          else if (func === 'seekTo' && typeof args[0] === 'number') {
            win.postMessage({ type: 'peertube', method: 'seek', params: [args[0]], id }, '*');
          }
          return;
        }
        win.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
      } catch {
        // ignore cross-origin postMessage errors
      }
    },
    [previewVideo?.provider]
  );

  const scrollCategories = (dir: 'left' | 'right') => {
    const el = catScrollRef.current;
    if (!el) return;
    const amount = Math.max(240, Math.round(el.clientWidth * 0.65));
    el.scrollBy({ left: dir === 'left' ? -amount : amount, behavior: 'smooth' });
  };

  const playVideoInline = useCallback((item: SearchVideoItem) => {
    setIsScrolledPastPlayer(false);
    setPreviewVideo(item);
    setPreviewIsPlaying(true);
    // En celular el reproductor queda fijo arriba pegado a la barra superior, sin moverte de la lista
    if (typeof window !== 'undefined' && window.innerWidth <= 768) return;
    window.setTimeout(() => {
      if (previewSentinelRef.current) {
        const y = previewSentinelRef.current.getBoundingClientRect().top + window.scrollY - 70;
        window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }, 60);
  }, []);

  const [query, setQuery] = useState('');
  const [committed, setCommitted] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('todos');
  const [showDrop, setShowDrop] = useState(false);
  const [hints, setHints] = useState<string[]>([]);
  const [isListening, setIsListening] = useState(false);

  const [results, setResults] = useState<SearchVideoItem[]>([]);
  const [status, setStatus] = useState<'idle' | 'loading' | 'done'>('idle');
  const [sortMode, setSortMode] = useState<'relevance' | 'views' | 'recent'>('relevance');
  const [enabledSources, setEnabledSources] = useState<SearchSourceId[]>(() => loadEnabledSources());
  const toggleSearchSource = useCallback((sourceId: SearchSourceId) => {
    setEnabledSources((prev) => {
      const exists = prev.includes(sourceId);
      if (exists && prev.length <= 1) return prev; // Siempre dejar al menos 1 fuente activa
      const next = exists ? prev.filter((s) => s !== sourceId) : [...prev, sourceId];
      try {
        localStorage.setItem(ENABLED_SOURCES_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);
  const [isAlgoPanelOpen, setIsAlgoPanelOpen] = useState(false);
  const [socialGraph, setSocialGraph] = useState<YouAppSocialGraph>(() => loadSocialGraph());
  const [previewVideoMeta, setPreviewVideoMeta] = useState<VideoPublicMeta | null>(null);
  const [detectedVerticalIds, setDetectedVerticalIds] = useState<Set<string>>(() => loadVerticalCache());

  // Detector oEmbed real (0 cuota) para atrapar Shorts verticales sin tag ni duración (solo YouTube)
  useEffect(() => {
    const toCheck = results
      .filter(
        (it) =>
          (!it.provider || it.provider === 'youtube') &&
          !isShortOrVerticalVideo(it) &&
          !verticalOrientationCache.has(it.videoId)
      )
      .slice(0, 28);
    if (toCheck.length === 0) return;

    let cancelled = false;
    Promise.all(
      toCheck.map(async (it) => {
        try {
          const res = await fetch(
            `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${it.videoId}`)}&format=json`
          );
          if (!res.ok) return null;
          const data = await res.json();
          const w = Number(data?.width || 0);
          const h = Number(data?.height || 0);
          const isVert = w > 0 && h > 0 && h > w;
          verticalOrientationCache.set(it.videoId, isVert);
          return isVert ? it.videoId : null;
        } catch {
          return null;
        }
      })
    )
      .then((found) => {
        if (cancelled) return;
        saveVerticalCache();
        const newlyVertical = found.filter((id): id is string => Boolean(id));
        if (newlyVertical.length > 0) {
          setDetectedVerticalIds((prev) => {
            const next = new Set(prev);
            for (const id of newlyVertical) next.add(id);
            return next;
          });
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [results]);

  useEffect(() => {
    const onSocialChange = () => setSocialGraph(loadSocialGraph());
    window.addEventListener(SOCIAL_GRAPH_CHANGED_EVENT, onSocialChange);
    return () => window.removeEventListener(SOCIAL_GRAPH_CHANGED_EVENT, onSocialChange);
  }, []);

  useEffect(() => {
    const vid = previewVideo?.videoId;
    if (!vid) {
      setPreviewVideoMeta(null);
      return;
    }
    let cancelled = false;
    setPreviewVideoMeta(null);
    fetchYouTubeVideoMeta(vid)
      .then((meta) => {
        if (!cancelled) setPreviewVideoMeta(meta);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [previewVideo?.videoId]);
  const [durationFilter, setDurationFilter] = useState<'all' | 'short' | 'medium' | 'long'>('all');
  const [activeChannelFilter, setActiveChannelFilter] = useState<{ name: string; channelId?: string } | null>(null);
  const [pageOffset, setPageOffset] = useState<number>(0);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [isAlgoFeed, setIsAlgoFeed] = useState(true);
  const [userRegion] = useState<UserRegionCode>(() => detectUserRegion());

  const loadMyAlgorithmFeed = useCallback(
    async (algoOverride?: AlgorithmProfile, forceRefresh = false) => {
      const targetAlgo = algoOverride || activeAlgo;
      const raceId = ++searchRaceRef.current;
      setIsAlgoFeed(true);
      setActiveCategory('todos');
      setActiveChannelFilter(null);
      setCommitted(`Mi Algoritmo · ${targetAlgo?.name || 'Personalizado'}`);
      setStatus('loading');
      try {
        // Solo mezclar trending externo si el usuario NO personalizó porcentajes de temas
        const hasCustomTopicMix = Boolean(targetAlgo?.topicMix);
        const multiTrendingPromise = hasCustomTopicMix
          ? Promise.resolve([] as SearchVideoItem[])
          : searchDailymotionAndVimeo('', true).catch(() => []);
        const items = await fetchMyAlgorithmFeed(
          targetAlgo,
          userRegion,
          getHist(),
          likedVideoIds,
          forceRefresh
        );
        if (searchRaceRef.current !== raceId) return;
        setResults(items.slice(0, 56));
        setHasMore(true);
        setPageOffset(50);
        setStatus('done');

        // Hidratación progresiva en segundo plano solo si no hay mezcla personalizada
        if (!hasCustomTopicMix) {
          void multiTrendingPromise.then((extra) => {
            if (searchRaceRef.current !== raceId || extra.length === 0) return;
            setResults((prev) => interleaveMultiProvider(prev, extra).slice(0, 56));
          });
        }
      } finally {
        if (searchRaceRef.current === raceId) setStatus('done');
      }
    },
    [activeAlgo, userRegion, likedVideoIds]
  );

  // Al entrar a /search, llenar automáticamente con «Mi Algoritmo» (0 espacio vacío, ~225 ms)
  // Si viene un video compartido (?v=...), abrirlo y reproducirlo directamente en /search
  useEffect(() => {
    const spInit = new URLSearchParams(window.location.search);
    const forceFromAlgo = spInit.get('algo') === '1';
    void loadMyAlgorithmFeed(undefined, forceFromAlgo);
    try {
      const sp = new URLSearchParams(window.location.search);
      const sharedVid = (sp.get('v') || '').trim();
      if (sharedVid) {
        const prov = (sp.get('p') || 'youtube').trim() as SearchVideoItem['provider'];
        const title = (sp.get('title') || 'Video compartido en YOUAPP').trim();
        const ch = (sp.get('ch') || 'YOUAPP TV').trim();
        const embed = (sp.get('embed') || '').trim() || undefined;
        const watch =
          (sp.get('u') || '').trim() ||
          (prov === 'vimeo'
            ? `https://vimeo.com/${sharedVid.replace(/^vm_/, '')}`
            : prov === 'archive'
              ? `https://archive.org/details/${sharedVid.replace(/^ar_/, '')}`
              : `https://www.youtube.com/watch?v=${sharedVid}`);
        const thumb =
          prov === 'youtube' || !prov
            ? `https://i.ytimg.com/vi/${sharedVid}/hqdefault.jpg`
            : prov === 'archive'
              ? `https://archive.org/services/img/${sharedVid.replace(/^ar_/, '')}`
              : '';
        setIsPreviewMuted(true);
        setSharedMutedBanner(true);
        setPreviewVideo({
          videoId: sharedVid,
          title,
          channelName: ch,
          thumbnail: thumb,
          watchUrl: watch,
          embedUrl: embed,
          provider: prov || 'youtube',
          sourceLabel:
            prov === 'vimeo'
              ? 'Vimeo'
              : prov === 'peertube'
                ? 'PeerTube'
                : prov === 'archive'
                  ? 'Archive'
                  : prov === 'odysee'
                    ? 'Odysee'
                    : 'YouTube'
        });
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch {
      // ignore
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeAlgorithmId, location.search]);

  // Autocompletar en vivo
  useEffect(() => {
    if (!query.trim() || query.length < 2) {
      setHints([]);
      return;
    }
    let active = true;
    const timer = window.setTimeout(async () => {
      const suggestions = await fetchYouTubeAutocomplete(query).catch(() => []);
      if (!active) return;
      setHints(suggestions.slice(0, 7));
    }, 140);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [query]);

  const doSearch = useCallback(
    async (rawQuery: string, categoryOverride?: string) => {
      const trimmed = rawQuery.trim();
      if (!trimmed) return;

      // Si el usuario pega una URL de canal de YouTube (youtube.com/@handle o /channel/UC...) o escribe @handle, abrir directo su Página Espejo
      const ytHandleUrlM = trimmed.match(/(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\/(@[A-Za-z0-9_.-]+)/i);
      const ytChannelIdUrlM = trimmed.match(/(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\/channel\/(UC[A-Za-z0-9_-]{20,})/i);
      const ytCustomUrlM = trimmed.match(/(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\/(?:c|user)\/([A-Za-z0-9_.-]+)/i);
      const bareHandleM = trimmed.match(/^@([A-Za-z0-9_.-]{2,})$/);
      if (ytHandleUrlM || ytChannelIdUrlM || ytCustomUrlM || bareHandleM) {
        const handleOrId =
          ytHandleUrlM?.[1] ||
          ytChannelIdUrlM?.[1] ||
          ytCustomUrlM?.[1] ||
          `@${bareHandleM?.[1]}`;
        const originUrl = ytChannelIdUrlM?.[1]
          ? `https://www.youtube.com/channel/${ytChannelIdUrlM[1]}`
          : handleOrId.startsWith('@')
            ? `https://www.youtube.com/${handleOrId}`
            : `https://www.youtube.com/@${handleOrId}`;
        const slug = encodeURIComponent(
          handleOrId.replace(/^@/, '').toLowerCase().replace(/[^a-z0-9_-]+/g, '-') || 'canal'
        );
        setShowDrop(false);
        navigate(`/canal/${slug}`, {
          state: {
            name: handleOrId.replace(/^@/, ''),
            channelId: ytChannelIdUrlM?.[1] || undefined,
            originUrl
          }
        });
        return;
      }

      const catId = categoryOverride ?? activeCategory;
      const catObj = QUICK_CATEGORIES.find((c) => c.id === catId);
      const categoryTag = catObj?.tag ?? null;

      setCommitted(trimmed);
      setIsAlgoFeed(false);
      setActiveChannelFilter(null);
      setResults([]);
      setPageOffset(0);
      setHasMore(false);
      setStatus('loading');
      setShowDrop(false);
      if (normText(trimmed) !== 'todos') {
        saveHist(trimmed);
      }
      inputRef.current?.blur();

      const raceId = ++searchRaceRef.current;

      try {
        const normalizedQ = normalizeSearchQuery(trimmed);
        const queryNorm = normText(normalizedQ);
        const activeCountry = getActiveCountryProfile();
        const semanticV2 = resolveSemanticDisambiguation(trimmed, 'general');
        const applySemanticV2 = (list: SearchVideoItem[]): SearchVideoItem[] => {
          const filtered = list.filter(
            (it) =>
              !semanticV2.isBlockedCandidate(it.title, it.channelName) &&
              !isChannelMutedByUser(it.channelName)
          );
          if (semanticV2.axes.durationHint === 'short') {
            const shortFirst = filtered.filter((it) => (it.durationSeconds || 0) > 0 && (it.durationSeconds || 0) <= 900);
            const rest = filtered.filter((it) => !((it.durationSeconds || 0) > 0 && (it.durationSeconds || 0) <= 900));
            return [...shortFirst, ...rest];
          }
          if (semanticV2.axes.durationHint === 'long') {
            const longFirst = filtered.filter((it) => (it.durationSeconds || 0) >= 1200);
            const rest = filtered.filter((it) => !((it.durationSeconds || 0) >= 1200));
            return [...longFirst, ...rest];
          }
          // Reordenar suavemente los primeros resultados según el Perfil de Gustos Vivo del usuario
          const topSlice = filtered.slice(0, 24).map((it, idx) => ({
            it,
            idx,
            taste: scoreCandidateForUserTaste({
              videoId: it.videoId,
              channelName: it.channelName,
              title: it.title,
              durationSec: it.durationSeconds
            })
          }));
          const hasPersonalizedSignal = topSlice.some((x) => Math.abs(x.taste) >= 20);
          if (!hasPersonalizedSignal) return filtered;
          topSlice.sort((a, b) => (b.taste - a.taste) || (a.idx - b.idx));
          return [...topSlice.map((x) => x.it), ...filtered.slice(24)];
        };
        const cacheKey = `${catId}::${queryNorm}::${activeCountry.code}`;
        const cachedEntry = SEARCH_RAM_CACHE.get(cacheKey);
        if (cachedEntry && cachedEntry.expires > Date.now() && cachedEntry.items.length > 0) {
          setResults(cachedEntry.items);
          setHasMore(cachedEntry.hasMore);
          setPageOffset(50);
          setStatus('done');
          return;
        }

        // Coincidencias semánticas en memoria local aprendida (0 ms)
        const learnedLocalHits = readLearnedPointers()
          .map((it) => ({ it, score: scoreSemanticMatch(it, queryNorm) }))
          .filter((x) => x.score > 0)
          .sort((a, b) => b.score - a.score)
          .slice(0, 20)
          .map((x) => x.it);

        // 1. Búsqueda instantánea semántica 0-cuota en base nube `youapp_index` + catálogo local
        //    Vimeo/PeerTube/Archive corren en paralelo SIN bloquear el primer pintado (< 200 ms)
        let resolvedMultiProv: SearchVideoItem[] = [];
        const multiProvPromise = searchDailymotionAndVimeo(normalizedQ)
          .then((extra) => {
            const cleanExtra = applySemanticV2(extra);
            resolvedMultiProv = cleanExtra;
            if (searchRaceRef.current === raceId && cleanExtra.length > 0) {
              setResults((prev) => {
                const next = applySemanticV2(interleaveMultiProvider(prev, cleanExtra, queryNorm)).slice(0, 56);
                if (next.length > 0) {
                  SEARCH_RAM_CACHE.set(cacheKey, {
                    items: next,
                    hasMore: next.length >= 16,
                    expires: Date.now() + SEARCH_CACHE_TTL_MS
                  });
                }
                return next;
              });
              setStatus('done');
            }
            return cleanExtra;
          })
          .catch(() => [] as SearchVideoItem[]);

        const [indexHits, localMusicHits] = await Promise.all([
          searchYouAppIndexDirect(normalizedQ, categoryTag, 0, userRegion).catch(() => []),
          Promise.resolve(searchLocalAtlasMusic(normalizedQ, categoryTag))
        ]);

        if (searchRaceRef.current !== raceId) return;

        const isPureCategoryBrowse =
          Boolean(categoryTag) &&
          (queryNorm === categoryTag || queryNorm === 'musica' || queryNorm === `musica ${categoryTag}`);

        const mergedMap = new Map<string, SearchVideoItem>();
        // Para Rock, Documentales e Historia priorizamos siempre la selección curada de `youapp_index` primero.
        // En otros géneros musicales, priorizamos artistas en tendencia + lanzamientos de la nube.
        const preferCloudCurated =
          (catId === 'todos' && queryNorm === 'todos') ||
          (categoryTag !== null && YOUTH_CATEGORY_TAGS.has(categoryTag)) ||
          YOUTH_CATEGORY_TAGS.has(queryNorm) ||
          categoryTag === 'rock' ||
          categoryTag === 'documentales' ||
          categoryTag === 'historia' ||
          queryNorm === 'rock' ||
          queryNorm === 'documentales' ||
          queryNorm === 'documental' ||
          queryNorm === 'historia';

        const orderedIncoming =
          isPureCategoryBrowse && !preferCloudCurated
            ? [...localMusicHits, ...indexHits]
            : [...indexHits, ...learnedLocalHits, ...localMusicHits];

        for (const item of orderedIncoming) {
          if (!mergedMap.has(item.videoId)) mergedMap.set(item.videoId, item);
        }

        // Mostrar resultados instantáneos de la base ATLAS (~150-250 ms) + multi-plataforma si ya llegó
        let mergedList = applySemanticV2(
          interleaveMultiProvider(
            Array.from(mergedMap.values()),
            resolvedMultiProv,
            queryNorm
          )
        ).slice(0, 50);
        if (mergedList.length > 0) {
          setResults(mergedList);
          setStatus('done');
        }

        // 2. Respaldo automático en YouTube:
        //    - En botones de categoría (ej. Streaming, Comedia, Cocina, Podcasts...) si faltan videos del país activo,
        //      busca `<categoría> <país>` a 0 cuota, los pone arriba (60 % país + 40 % global) y los aprende en `youapp_index`.
        //    - En búsquedas libres, si la base tuvo menos de 24 coincidencias, completa en vivo.
        const countryMatchCount = mergedList.filter((it) => {
          if (it.tags?.includes(activeCountry.tag)) return true;
          const hay = normText(`${it.channelName} ${it.title}`);
          return activeCountry.countryTerms.some((kw) => hay.includes(kw));
        }).length;

        const needsCountryCategoryEnrich =
          isPureCategoryBrowse && Boolean(categoryTag) && categoryTag !== 'todos' && countryMatchCount < 10;

        if (needsCountryCategoryEnrich) {
          const ytCountryQuery = `${normalizedQ} ${activeCountry.name}`;
          const ytCountryBatch = await searchYouTubeVideos(ytCountryQuery, 28).catch(() => []);
          if (searchRaceRef.current !== raceId) return;
          const countryAdded: SearchVideoItem[] = [];
          const seenLocal = new Set<string>();
          for (const v of ytCountryBatch) {
            if (!v?.videoId || !/^[A-Za-z0-9_-]{11}$/.test(v.videoId)) continue;
            if (seenLocal.has(v.videoId)) continue;
            seenLocal.add(v.videoId);
            const vAny = v as any;
            const rawDur = vAny.durationText ?? vAny.duration;
            const durLabel = formatDurationLabel(rawDur, vAny.durationSeconds);
            countryAdded.push({
              videoId: v.videoId,
              title: v.title,
              channelName: vAny.channelTitle || vAny.channelName || 'YouTube',
              channelId: vAny.channelId || undefined,
              thumbnail: v.thumbnail || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
              watchUrl: `https://www.youtube.com/watch?v=${v.videoId}`,
              duration: durLabel,
              durationSeconds: parseDurationToSeconds(durLabel, vAny.durationSeconds),
              views: vAny.viewsText ?? vAny.views ?? vAny.viewCount ?? undefined,
              publishedAt: vAny.publishedAt ?? vAny.publishedTimeText ?? undefined,
              sourceLabel: `${activeCountry.flag} ${activeCountry.name}`,
              tags: [activeCountry.tag, ...(categoryTag ? [categoryTag] : [])]
            });
          }
          if (countryAdded.length > 0) {
            // Intercalar 60 % país elegido (3 locales) + 40 % base global (2)
            const baseOther = mergedList.filter((it) => !seenLocal.has(it.videoId));
            const mixedCountry: SearchVideoItem[] = [];
            let ci = 0;
            let bi = 0;
            while ((ci < countryAdded.length || bi < baseOther.length) && mixedCountry.length < 50) {
              for (let k = 0; k < 3 && ci < countryAdded.length && mixedCountry.length < 50; k += 1) {
                mixedCountry.push(countryAdded[ci++]);
              }
              for (let k = 0; k < 2 && bi < baseOther.length && mixedCountry.length < 50; k += 1) {
                mixedCountry.push(baseOther[bi++]);
              }
            }
            mergedList = mixedCountry;
            setResults(mergedList);
            setStatus('done');
            void absorbYouTubePointersToAtlas(countryAdded, categoryTag, [activeCountry.tag]);
          }
        } else if (!isPureCategoryBrowse && mergedList.length < 24) {
          const disambiguatedBase =
            semanticV2.searchTopic && normText(semanticV2.searchTopic) !== queryNorm
              ? semanticV2.searchTopic
              : normalizedQ;
          const ytQuery = categoryTag && !normText(disambiguatedBase).includes(categoryTag)
            ? `${disambiguatedBase} ${categoryTag}`
            : disambiguatedBase;

          const mapYtBatch = (batch: any[]): SearchVideoItem[] => {
            const added: SearchVideoItem[] = [];
            for (const v of batch) {
              if (!v?.videoId || !/^[A-Za-z0-9_-]{11}$/.test(v.videoId)) continue;
              if (mergedMap.has(v.videoId)) continue;
              const vAny = v as any;
              const chName = vAny.channelTitle || vAny.channelName || 'YouTube';
              if (semanticV2.isBlockedCandidate(v.title || '', chName)) continue;
              const rawDur = vAny.durationText ?? vAny.duration;
              const durLabel = formatDurationLabel(rawDur, vAny.durationSeconds);
              const newItem: SearchVideoItem = {
                videoId: v.videoId,
                title: v.title,
                channelName: chName,
                channelId: vAny.channelId || undefined,
                thumbnail: v.thumbnail || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
                watchUrl: `https://www.youtube.com/watch?v=${v.videoId}`,
                duration: durLabel,
                durationSeconds: parseDurationToSeconds(durLabel, vAny.durationSeconds),
                views: vAny.viewsText ?? vAny.views ?? vAny.viewCount ?? undefined,
                publishedAt: vAny.publishedAt ?? vAny.publishedTimeText ?? undefined,
                sourceLabel: 'YouTube'
              };
              mergedMap.set(v.videoId, newItem);
              added.push(newItem);
            }
            return added;
          };

          const primaryPromise = searchYouTubeVideos(ytQuery, 40).catch(() => []);
          const alt1Promise = searchYouTubeVideos(`${ytQuery} oficial`, 25).catch(() => []);
          const alt2Promise = searchYouTubeVideos(`${ytQuery} en vivo`, 25).catch(() => []);

          // Fase A: mostrar inmediatamente los primeros resultados sin esperar a las variantes
          const ytPrimary = await primaryPromise;
          if (searchRaceRef.current !== raceId) return;
          const addedPrimary = mapYtBatch(ytPrimary);
          mergedList = applySemanticV2(
            interleaveMultiProvider(
              Array.from(mergedMap.values()),
              resolvedMultiProv,
              queryNorm
            )
          ).slice(0, 50);
          if (mergedList.length > 0) {
            setResults(mergedList);
            setHasMore(mergedList.length >= 16);
            setStatus('done');
          }
          if (addedPrimary.length > 0) {
            void absorbYouTubePointersToAtlas(addedPrimary, categoryTag);
          }

          // Fase B: completar silenciosamente hasta ~45-50 resultados en segundo plano
          const [ytAlt1, ytAlt2] = await Promise.all([alt1Promise, alt2Promise]);
          if (searchRaceRef.current !== raceId) return;
          const addedAlts = mapYtBatch([...ytAlt1, ...ytAlt2]);
          if (addedAlts.length > 0) {
            mergedList = applySemanticV2(
              interleaveMultiProvider(
                Array.from(mergedMap.values()),
                resolvedMultiProv,
                queryNorm
              )
            ).slice(0, 50);
            void absorbYouTubePointersToAtlas(addedAlts, categoryTag);
          }
        }

        if (searchRaceRef.current !== raceId) return;
        // Si ATLAS + YouTube no devolvieron nada (ej. búsqueda exclusiva de Vimeo/PeerTube/Archive), esperar su promesa
        if (mergedList.length === 0) {
          const waitedExtra = await multiProvPromise;
          if (searchRaceRef.current !== raceId) return;
          if (waitedExtra.length > 0) {
            mergedList = interleaveMultiProvider([], waitedExtra, queryNorm).slice(0, 50);
          }
        }
        const canLoadMore = mergedList.length >= 16;
        setResults(mergedList);
        setHasMore(canLoadMore);
        setPageOffset(50);
        if (mergedList.length > 0) {
          SEARCH_RAM_CACHE.set(cacheKey, {
            items: mergedList,
            hasMore: canLoadMore,
            expires: Date.now() + SEARCH_CACHE_TTL_MS
          });
        }
      } finally {
        if (searchRaceRef.current === raceId) {
          setStatus('done');
        }
      }
    },
    [activeCategory, userRegion]
  );

  const openChannelVideos = useCallback(async (channelName: string, channelId?: string) => {
    const cleanName = channelName.split('·')[0].trim();
    if (!cleanName) return;
    const raceId = ++searchRaceRef.current;
    setActiveChannelFilter({ name: cleanName, channelId });
    setIsAlgoFeed(false);
    setCommitted(cleanName);
    setStatus('loading');
    setPageOffset(0);
    setHasMore(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    try {
      let channelHits = await searchChannelVideosDirect(cleanName, channelId, 0).catch(() => []);
      if (searchRaceRef.current !== raceId) return;

      if (channelHits.length < 10) {
        const ytFallback = await searchYouTubeVideos(cleanName, 40).catch(() => []);
        if (searchRaceRef.current !== raceId) return;
        const seen = new Set(channelHits.map((x) => x.videoId));
        const newlyLearned: SearchVideoItem[] = [];
        for (const v of ytFallback) {
          if (!v?.videoId || seen.has(v.videoId)) continue;
          const vAny = v as any;
          const durLabel = formatDurationLabel(vAny.durationText ?? vAny.duration, vAny.durationSeconds);
          seen.add(v.videoId);
          const item: SearchVideoItem = {
            videoId: v.videoId,
            title: v.title,
            channelName: vAny.channelTitle || cleanName,
            channelId: vAny.channelId || channelId,
            thumbnail: v.thumbnail || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
            watchUrl: `https://www.youtube.com/watch?v=${v.videoId}`,
            duration: durLabel,
            durationSeconds: parseDurationToSeconds(durLabel, vAny.durationSeconds),
            views: vAny.viewsText ?? vAny.views ?? undefined,
            publishedAt: vAny.publishedAt ?? undefined,
            sourceLabel: 'YouTube'
          };
          channelHits.push(item);
          newlyLearned.push(item);
        }
        if (newlyLearned.length > 0) {
          void absorbYouTubePointersToAtlas(newlyLearned, null);
        }
      }

      setResults(channelHits.slice(0, 50));
      setHasMore(channelHits.length >= 30);
      setPageOffset(50);
    } finally {
      if (searchRaceRef.current === raceId) setStatus('done');
    }
  }, []);

  const loadMoreResults = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const catObj = QUICK_CATEGORIES.find((c) => c.id === activeCategory);
      const categoryTag = catObj?.tag ?? null;
      let nextBatch = activeChannelFilter
        ? await searchChannelVideosDirect(activeChannelFilter.name, activeChannelFilter.channelId, pageOffset)
        : await searchYouAppIndexDirect(committed || 'Todos', categoryTag, pageOffset, userRegion);

      // Si no hubo más filas en la nube y es una búsqueda libre, ampliar con variantes de YouTube (0 cuota)
      if (nextBatch.length === 0 && committed && normText(committed) !== 'todos') {
        const suffixes = ['exitos', 'completo', 'recital', 'entrevista', 'hd'];
        const suffix = suffixes[Math.floor((pageOffset - 50) / 50) % suffixes.length];
        const ytExtra = await searchYouTubeVideos(`${committed} ${suffix}`, 30).catch(() => []);
        nextBatch = ytExtra
          .filter((v) => v?.videoId && /^[A-Za-z0-9_-]{11}$/.test(v.videoId))
          .map((v) => {
            const vAny = v as any;
            const durLabel = formatDurationLabel(vAny.durationText ?? vAny.duration, vAny.durationSeconds);
            return {
              videoId: v.videoId,
              title: v.title,
              channelName: vAny.channelTitle || vAny.channelName || 'YouTube',
              channelId: vAny.channelId || undefined,
              thumbnail: v.thumbnail || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
              watchUrl: `https://www.youtube.com/watch?v=${v.videoId}`,
              duration: durLabel,
              durationSeconds: parseDurationToSeconds(durLabel, vAny.durationSeconds),
              views: vAny.viewsText ?? vAny.views ?? undefined,
              publishedAt: vAny.publishedAt ?? undefined,
              sourceLabel: 'YouTube' as const
            };
          });
        if (nextBatch.length > 0) {
          void absorbYouTubePointersToAtlas(nextBatch, categoryTag);
        }
      }

      if (nextBatch.length === 0) {
        setHasMore(false);
        return;
      }

      setResults((prev) => {
        const seen = new Set(prev.map((x) => x.videoId));
        const fresh = nextBatch.filter((x) => !seen.has(x.videoId));
        if (fresh.length === 0) {
          setHasMore(false);
          return prev;
        }
        return [...prev, ...fresh];
      });
      setPageOffset((prev) => prev + 50);
      if (nextBatch.length < 15) setHasMore(false);
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, hasMore, activeCategory, activeChannelFilter, committed, pageOffset, userRegion]);

  const filteredResults = useMemo(() => {
    // Excluir videos Shorts / verticales, canales ocultados y proveedores desactivados por el usuario
    const sourceSet = new Set<string>(enabledSources);
    let list = results.filter(
      (item) =>
        !isShortOrVerticalVideo(item) &&
        !detectedVerticalIds.has(item.videoId) &&
        !isChannelHiddenInGraph(socialGraph, item.channelName, item.channelId) &&
        sourceSet.has(item.provider || 'youtube')
    );
    if (durationFilter !== 'all') {
      list = list.filter((item) => {
        const sec = item.durationSeconds ?? parseDurationToSeconds(item.duration);
        if (sec <= 0) return false;
        if (durationFilter === 'short') return sec < 240;
        if (durationFilter === 'medium') return sec >= 240 && sec <= 1200;
        if (durationFilter === 'long') return sec > 1200;
        return true;
      });
    }
    if (sortMode === 'views') {
      return [...list].sort((a, b) => parseViewsToNumber(b.views) - parseViewsToNumber(a.views));
    }
    if (sortMode === 'recent') {
      return [...list].sort((a, b) => {
        const da = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
        const db = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
        return (Number.isNaN(db) ? 0 : db) - (Number.isNaN(da) ? 0 : da);
      });
    }
    return list;
  }, [results, durationFilter, sortMode, detectedVerticalIds, socialGraph, enabledSources]);

  // Sincroniza el video activo con el Mini-reproductor Global para que te acompañe al ir a /lecturas u otras secciones
  useEffect(() => {
    setIsPreviewFrameReady(false);
    setPreviewStartSec(0);
    if (!previewVideo) return;
    setGlobalMiniVideo({
      videoId: previewVideo.videoId,
      title: previewVideo.title,
      channelName: previewVideo.channelName,
      provider: previewVideo.provider || 'youtube',
      embedUrl: previewVideo.embedUrl,
      watchUrl: previewVideo.watchUrl,
      originPath: '/search'
    });
  }, [previewVideo]);

  // Mini-reproductor flotante con histéresis (banda muerta de 120px) + altura bloqueada: CERO titileo
  useEffect(() => {
    if (!previewVideo) {
      setIsScrolledPastPlayer(false);
      setIsMiniPlayerManual(false);
      setLockedSlotHeight(0);
      return;
    }

    const measureCard = () => {
      const card = previewRef.current;
      if (card && !card.classList.contains('is-mini-floating') && !card.classList.contains('is-expanded')) {
        const h = Math.round(card.getBoundingClientRect().height);
        if (h > 140) setLockedSlotHeight(h);
      }
    };

    const rafInit = window.requestAnimationFrame(measureCard);
    const appScroller = document.querySelector('.app-layout');
    let ticking = false;

    const checkScroll = () => {
      ticking = false;
      // En celular (<= 768px) usamos experiencia YouTube: el reproductor queda fijo (sticky) arriba mientras scrolleás la lista abajo
      if (window.innerWidth <= 768) {
        setIsScrolledPastPlayer(false);
        return;
      }
      const slot = previewSentinelRef.current;
      if (!slot) return;
      const rect = slot.getBoundingClientRect();
      setIsScrolledPastPlayer((wasFloating) => {
        if (!wasFloating) {
          // Solo pasa a flotante cuando TODO el reproductor quedó arriba fuera de pantalla
          if (rect.bottom < 40) {
            measureCard();
            return true;
          }
          return false;
        }
        // Solo vuelve a normal cuando subís claramente hasta ver el bloque (120px de histéresis)
        return rect.bottom < 160;
      });
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(checkScroll);
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    appScroller?.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', measureCard, { passive: true });
    return () => {
      window.cancelAnimationFrame(rafInit);
      window.removeEventListener('scroll', onScroll);
      appScroller?.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', measureCard);
    };
  }, [previewVideo]);

  const handleHideChannel = useCallback(
    (item: SearchVideoItem) => {
      const channelLabel = item.channelName || 'Este canal';
      setSocialGraph((prev) => {
        const { graph, key } = hideChannelInGraph(prev, item.channelName, item.channelId);
        if (key) {
          setHiddenToast({ key, name: channelLabel });
          if (hiddenToastTimerRef.current) window.clearTimeout(hiddenToastTimerRef.current);
          hiddenToastTimerRef.current = window.setTimeout(() => setHiddenToast(null), 5000);
        }
        return graph;
      });
      if (
        previewVideo &&
        ((item.channelId && previewVideo.channelId === item.channelId) ||
          previewVideo.channelName.trim().toLowerCase() === item.channelName.trim().toLowerCase())
      ) {
        setPreviewVideo(null);
      }
    },
    [previewVideo]
  );

  const isFloatingMini =
    Boolean(previewVideo) &&
    (isMiniPlayerManual || isScrolledPastPlayer) &&
    !isFullscreen &&
    !isYou4Mode &&
    !isMomentsMosaic;

  // Picture-in-Picture REAL del sistema:
  // 1) En APK Android nativo (Capacitor): llama a window.YouAppAndroidPiP.enterPiP() para flotar encima de Infobae/WhatsApp.
  // 2) En Chrome/Edge PC: usa Document PiP vía /pip-frame (flota encima de otras pestañas y programas).
  // 3) En navegador web móvil: activa el mini-reproductor flotante dentro de YOUAPP (ej. /lecturas).
  const handleToggleMiniOrSystemPiP = useCallback(async () => {
    if (!previewVideo) return;
    setIsYou4Mode(false);
    setIsMomentsMosaic(false);

    const androidPiP = (window as any).YouAppAndroidPiP;
    if (androidPiP && typeof androidPiP.enterPiP === 'function') {
      try {
        androidPiP.enterPiP();
        return;
      } catch {
        // fallback
      }
    }

    const docPiP = (window as any).documentPictureInPicture;
    if (docPiP && typeof docPiP.requestWindow === 'function') {
      try {
        if (docPiP.window && !docPiP.window.closed) {
          docPiP.window.close();
          return;
        }
        const pipParams = new URLSearchParams({
          provider: previewVideo.provider || 'youtube',
          id: previewVideo.videoId
        });
        if (previewVideo.embedUrl) pipParams.set('embed', previewVideo.embedUrl);
        // Usar nuestro propio origen HTTPS (/pip-frame) para enviar Referer válido a YouTube (evita Error 153 en about:blank)
        const pipFrameUrl = `${window.location.origin}/pip-frame?${pipParams.toString()}`;

        const pipWin: Window = await docPiP.requestWindow({ width: 420, height: 245 });
        pipWin.document.title = `${previewVideo.title} · YOUAPP`;
        pipWin.document.body.style.cssText = 'margin:0;background:#000;overflow:hidden;width:100vw;height:100vh;';
        const ifr = pipWin.document.createElement('iframe');
        ifr.src = pipFrameUrl;
        ifr.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen';
        ifr.allowFullscreen = true;
        ifr.style.cssText = 'border:0;width:100%;height:100%;display:block;';
        pipWin.document.body.appendChild(ifr);
        setCastNotice('Ventana flotante activa: podés cambiar de pestaña o abrir Infobae y sigue visible.');
        window.setTimeout(() => setCastNotice(null), 4000);
        return;
      } catch {
        // fallback a mini-reproductor in-app
      }
    }

    setIsMiniPlayerManual((v) => !v);
    setCastNotice('En celular el mini-reproductor flota dentro de YOUAPP (ej. abrí Infobae en Lecturas). Para apps externas usá Pantalla Dividida de Android.');
    window.setTimeout(() => setCastNotice(null), 5000);
  }, [previewVideo]);

  const handleSharePreviewVideo = useCallback(async () => {
    if (!previewVideo) return;
    const sp = new URLSearchParams();
    sp.set('v', previewVideo.videoId);
    if (previewVideo.provider && previewVideo.provider !== 'youtube') {
      sp.set('p', previewVideo.provider);
    }
    if (previewVideo.title) sp.set('title', previewVideo.title.slice(0, 110));
    if (previewVideo.channelName) sp.set('ch', previewVideo.channelName.slice(0, 60));
    if (previewVideo.embedUrl) sp.set('embed', previewVideo.embedUrl);
    else if (previewVideo.provider && previewVideo.provider !== 'youtube' && previewVideo.watchUrl) {
      sp.set('u', previewVideo.watchUrl);
    }
    const shareUrl = `https://youapptv.com/search?${sp.toString()}`;
    await shareContentUniversal({
      title: `${previewVideo.title} · YOUAPP TV`,
      text: 'YOUAPP TV',
      url: shareUrl,
      thumbnailUrl: previewVideo.thumbnail,
      subtitle: previewVideo.channelName,
      badge: 'YOUAPP TV'
    });
  }, [previewVideo]);

  const hiddenShortsCount = useMemo(
    () =>
      results.filter(
        (item) => isShortOrVerticalVideo(item) || detectedVerticalIds.has(item.videoId)
      ).length,
    [results, detectedVerticalIds]
  );

  const startVoiceSearch = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) return;
    const recognition = new SR();
    recognition.lang = 'es-AR';
    recognition.interimResults = false;
    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => setIsListening(false);
    recognition.onresult = (e: any) => {
      const text = e.results?.[0]?.[0]?.transcript;
      if (text) {
        setQuery(text);
        void doSearch(text);
      }
    };
    recognition.start();
  };

  // Bandeja flotante de TV: acumula videos de distintas búsquedas (1, 2, 3, 4, 5...) para armar tu señal
  const [tvTrayItems, setTvTrayItems] = useState<SearchVideoItem[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = sessionStorage.getItem('youapp_search_tv_tray_v1');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [tvTrayOpen, setTvTrayOpen] = useState(false);
  const [tvTrayTitle, setTvTrayTitle] = useState('');
  const [tvTrayNotice, setTvTrayNotice] = useState<string | null>(null);

  // Sincronizar el botón TV ("Tu señal en armado") con MobileTopBar en celular
  useEffect(() => {
    const onToggle = () => setTvTrayOpen((v) => !v);
    window.addEventListener('youapp:search-tv-tray-toggle', onToggle);
    return () => window.removeEventListener('youapp:search-tv-tray-toggle', onToggle);
  }, []);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('youapp:search-tv-tray-state', {
        detail: { count: tvTrayItems.length, open: tvTrayOpen }
      })
    );
  }, [tvTrayItems.length, tvTrayOpen]);
  const savedSignalsById = useSignalStore((s) => s.savedSignalsById);
  const activeSignalInStore = useSignalStore((s) => s.activeSignal);

  const normalizeSigNameKey = (raw: string) =>
    String(raw || '')
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ');

  const ownSavedSignals = useMemo(() => {
    const map = new Map<string, any>();
    for (const s of Object.values(savedSignalsById || {})) {
      if (s && s.id && s.name && Array.isArray(s.schedule)) {
        map.set(s.id, s);
      }
    }
    if (
      activeSignalInStore &&
      activeSignalInStore.id &&
      activeSignalInStore.name &&
      Array.isArray(activeSignalInStore.schedule) &&
      !map.has(activeSignalInStore.id)
    ) {
      map.set(activeSignalInStore.id, activeSignalInStore);
    }
    return Array.from(map.values()).sort((a, b) =>
      String(b.updated_at || b.updatedAt || '').localeCompare(String(a.updated_at || a.updatedAt || ''))
    );
  }, [savedSignalsById, activeSignalInStore]);

  const matchedOwnSignal = useMemo(() => {
    const key = normalizeSigNameKey(tvTrayTitle);
    if (!key) return null;
    return ownSavedSignals.find((s) => normalizeSigNameKey(s.name) === key) || null;
  }, [ownSavedSignals, tvTrayTitle]);

  useEffect(() => {
    try {
      sessionStorage.setItem('youapp_search_tv_tray_v1', JSON.stringify(tvTrayItems));
    } catch {
      // ignore quota
    }
  }, [tvTrayItems]);

  const buildCustomSignalFromTray = (): { signal: any; mergedIntoExisting: boolean; addedCount: number } => {
    const nowIso = new Date().toISOString();

    if (matchedOwnSignal) {
      const existingBlocks = Array.isArray(matchedOwnSignal.schedule) ? [...matchedOwnSignal.schedule] : [];
      const existingVidIds = new Set<string>(
        existingBlocks
          .map((b: any) => String(b?.contentItem?.providerId || b?.contentItem?.id || '').trim())
          .filter(Boolean)
      );
      let offset = existingBlocks.reduce((acc: number, b: any) => acc + Math.max(60, Number(b?.durationSec) || 300), 0);
      const newBlocks: any[] = [];
      for (const it of tvTrayItems) {
        if (existingVidIds.has(it.videoId)) continue;
        existingVidIds.add(it.videoId);
        const dur = Math.max(60, it.durationSeconds || parseDurationToSeconds(it.duration) || 300);
        const thumb = it.thumbnail || `https://i.ytimg.com/vi/${it.videoId}/hqdefault.jpg`;
        const nextPos = existingBlocks.length + newBlocks.length;
        newBlocks.push({
          id: `${matchedOwnSignal.id}-blk-${Date.now().toString(36)}-${nextPos + 1}`,
          position: nextPos,
          startOffsetSec: offset,
          durationSec: dur,
          topic: `${matchedOwnSignal.name} · #${nextPos + 1}`,
          role: 'explainer',
          contentItem: {
            id: it.videoId,
            providerId: it.videoId,
            type: 'video',
            provider: 'youtube',
            title: it.title,
            thumbnailUrl: thumb,
            thumbnail: thumb,
            videoUrl: it.watchUrl || `https://www.youtube.com/watch?v=${it.videoId}`,
            channelName: it.channelName || 'YouTube',
            channelTitle: it.channelName || 'YouTube',
            channelId: `yt-${it.videoId}`,
            durationSec: dur,
            isLive: false,
            isVerified: true
          } as any
        });
        offset += dur;
      }
      const mergedSchedule = [...existingBlocks, ...newBlocks];
      return {
        signal: {
          ...matchedOwnSignal,
          updated_at: nowIso,
          updatedAt: nowIso,
          schedule: mergedSchedule
        },
        mergedIntoExisting: true,
        addedCount: newBlocks.length
      };
    }

    const cleanTitle =
      tvTrayTitle.trim() ||
      `Mi Señal (${tvTrayItems.length} ${tvTrayItems.length === 1 ? 'video' : 'videos'})`;
    const id = `custom-tv-${Date.now().toString(36)}`;
    let offset = 0;
    const schedule = tvTrayItems.map((it, idx) => {
      const dur = Math.max(60, it.durationSeconds || parseDurationToSeconds(it.duration) || 300);
      const thumb = it.thumbnail || `https://i.ytimg.com/vi/${it.videoId}/hqdefault.jpg`;
      const blk = {
        id: `${id}-blk-${idx + 1}`,
        position: idx,
        startOffsetSec: offset,
        durationSec: dur,
        topic: `${cleanTitle} · #${idx + 1}`,
        role: idx === 0 ? 'opening' : idx === tvTrayItems.length - 1 ? 'close' : 'explainer',
        contentItem: {
          id: it.videoId,
          providerId: it.videoId,
          type: 'video',
          provider: 'youtube',
          title: it.title,
          thumbnailUrl: thumb,
          thumbnail: thumb,
          videoUrl: it.watchUrl || `https://www.youtube.com/watch?v=${it.videoId}`,
          channelName: it.channelName || 'YouTube',
          channelTitle: it.channelName || 'YouTube',
          channelId: `yt-${it.videoId}`,
          durationSec: dur,
          isLive: false,
          isVerified: true
        } as any
      };
      offset += dur;
      return blk;
    });
    return {
      signal: {
        id,
        name: cleanTitle,
        seedVersion: 5,
        prompt: `Armada desde Buscar (${tvTrayItems.length} videos)`,
        visibility: 'public',
        created_at: nowIso,
        updated_at: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
        schedule
      } as any,
      mergedIntoExisting: false,
      addedCount: schedule.length
    };
  };

  const handleSaveTrayToMyLists = () => {
    if (tvTrayItems.length === 0) return;
    const { signal: sig, mergedIntoExisting, addedCount } = buildCustomSignalFromTray();
    useSignalStore.getState().setSignal(sig, { saveToOwn: true });
    void persistSignal(sig);
    setTvTrayItems([]);
    setTvTrayTitle('');
    setTvTrayOpen(false);
    setTvTrayNotice(
      mergedIntoExisting
        ? addedCount > 0
          ? `✓ Se agregaron ${addedCount} ${addedCount === 1 ? 'video' : 'videos'} a tu señal «${sig.name}» (${sig.schedule.length} en total).`
          : `Esos videos ya estaban en tu señal «${sig.name}».`
        : `✓ «${sig.name}» guardada en Mis Listas y Señales.`
    );
    window.setTimeout(() => setTvTrayNotice(null), 5000);
  };

  const handleLaunchTrayNow = () => {
    if (tvTrayItems.length === 0) return;
    const { signal: sig, mergedIntoExisting } = buildCustomSignalFromTray();
    usePlayerStore.getState().setIsMuted(false, true);
    useSignalStore.getState().setSignal(sig, { saveToOwn: mergedIntoExisting });
    if (mergedIntoExisting) {
      void persistSignal(sig);
      setTvTrayItems([]);
      setTvTrayTitle('');
    }
    setTvTrayOpen(false);
    navigate(`/misenal1?signal=${encodeURIComponent(sig.id)}`);
  };

  const handlePasteToMiSenal = (item: SearchVideoItem) => {
    setTvTrayItems((prev) => {
      const exists = prev.some((v) => v.videoId === item.videoId);
      if (exists) {
        return prev.filter((v) => v.videoId !== item.videoId);
      }
      return [...prev, item].slice(0, 30);
    });
  };

  const handlePasteToYouMusic = (item: SearchVideoItem) => {
    navigate(`/youmusic?add=${encodeURIComponent(item.watchUrl)}&t=${encodeURIComponent(item.title)}`);
  };

  // Sincronizar el video activo con usePlayerStore (con providerContentId + momentos reales + progreso en vivo)
  useEffect(() => {
    if (!previewVideo) return;
    let active = true;
    const initialDur = previewVideo.durationSeconds || parseDurationToSeconds(previewVideo.duration) || 300;

    usePlayerStore.getState().setPlaybackContext({
      currentBlock: {
        blockId: `search-${previewVideo.videoId}`,
        id: previewVideo.videoId,
        provider: 'youtube',
        providerContentId: previewVideo.videoId,
        providerId: previewVideo.videoId,
        title: previewVideo.title,
        channelTitle: previewVideo.channelName,
        thumbnailUrl: previewVideo.thumbnail,
        durationSec: initialDur,
        url: previewVideo.watchUrl
      } as any,
      creator: previewVideo.channelName,
      signalName: 'YOUAPP Buscar',
      isLive: false,
      isPlaying: true,
      isMuted: false,
      playbackState: 'playing',
      currentTime: 0,
      duration: initialDur,
      playerApi: {
        play: async () => {
          sendYtCommand('playVideo');
          setPreviewIsPlaying(true);
          usePlayerStore.getState().setIsPlaying(true);
        },
        pause: async () => {
          sendYtCommand('pauseVideo');
          setPreviewIsPlaying(false);
          usePlayerStore.getState().setIsPlaying(false);
        },
        seek: async (sec: number) => {
          sendYtCommand('seekTo', [Math.max(0, sec), true]);
          usePlayerStore.getState().setProgress(Math.max(0, sec), usePlayerStore.getState().duration || initialDur);
        },
        mute: async () => {
          sendYtCommand('mute');
          usePlayerStore.getState().setIsMuted(true, true);
        },
        unmute: async () => {
          sendYtCommand('unMute');
          usePlayerStore.getState().setIsMuted(false, true);
        },
        getDuration: () => usePlayerStore.getState().duration || initialDur
      }
    });

    // Cargar momentos reales / capítulos del video para la SmartBar
    setPreviewMoments([]);
    void getMomentsForVideo({
      id: previewVideo.videoId,
      provider: 'youtube',
      providerId: previewVideo.videoId,
      title: previewVideo.title,
      channelTitle: previewVideo.channelName,
      channelId: previewVideo.channelId || previewVideo.videoId,
      thumbnailUrl: previewVideo.thumbnail,
      durationSec: initialDur,
      isLive: false
    } as any)
      .then((res: any) => {
        if (!active) return;
        const list = Array.isArray(res) ? res : Array.isArray(res?.moments) ? res.moments : [];
        if (list.length > 0) setPreviewMoments(list);
      })
      .catch(() => {});

    // Escuchar progreso real (currentTime / duration) de YouTube y Vimeo
    let lastRealTickAt = 0;
    const onYtMsg = (ev: MessageEvent) => {
      if (!previewIframeRef.current || ev.source !== previewIframeRef.current.contentWindow) return;
      try {
        const payload = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data;
        // Vimeo Player API events (playProgress / timeupdate / getCurrentTime / getDuration / play / pause / ready)
        if (previewVideo.provider === 'vimeo') {
          if (payload?.event === 'ready') {
            const w = previewIframeRef.current?.contentWindow;
            w?.postMessage(JSON.stringify({ method: 'addEventListener', value: 'playProgress' }), '*');
            w?.postMessage(JSON.stringify({ method: 'addEventListener', value: 'timeupdate' }), '*');
            w?.postMessage(JSON.stringify({ method: 'addEventListener', value: 'play' }), '*');
            w?.postMessage(JSON.stringify({ method: 'addEventListener', value: 'pause' }), '*');
            w?.postMessage(JSON.stringify({ method: 'getDuration' }), '*');
          } else if (
            (payload?.event === 'playProgress' || payload?.event === 'timeupdate') &&
            payload?.data
          ) {
            const sec = typeof payload.data.seconds === 'number' ? payload.data.seconds : null;
            const dur = typeof payload.data.duration === 'number' && payload.data.duration > 0 ? payload.data.duration : null;
            if (sec !== null || dur !== null) {
              lastRealTickAt = Date.now();
              const st = usePlayerStore.getState();
              st.setProgress(sec ?? st.currentTime, dur ?? st.duration);
            }
          } else if (payload?.method === 'getCurrentTime' && typeof payload?.value === 'number') {
            lastRealTickAt = Date.now();
            const st = usePlayerStore.getState();
            st.setProgress(payload.value, st.duration || initialDur);
          } else if (payload?.method === 'getDuration' && typeof payload?.value === 'number' && payload.value > 0) {
            const st = usePlayerStore.getState();
            st.setProgress(st.currentTime, payload.value);
          } else if (payload?.event === 'play') {
            setPreviewIsPlaying(true);
            usePlayerStore.getState().setIsPlaying(true);
          } else if (payload?.event === 'pause') {
            setPreviewIsPlaying(false);
            usePlayerStore.getState().setIsPlaying(false);
          }
          return;
        }
        if (payload?.event === 'infoDelivery' && payload?.info) {
          const ct = typeof payload.info.currentTime === 'number' ? payload.info.currentTime : null;
          const dur = typeof payload.info.duration === 'number' && payload.info.duration > 0 ? payload.info.duration : null;
          if (ct !== null || dur !== null) {
            lastRealTickAt = Date.now();
            const st = usePlayerStore.getState();
            st.setProgress(ct ?? st.currentTime, dur ?? st.duration);
          }
          if (typeof payload.info.playerState === 'number') {
            const playing = payload.info.playerState === 1;
            if (playing) resetAutoSkip('ChannelSearch');
            setPreviewIsPlaying(playing);
            usePlayerStore.getState().setIsPlaying(playing);
          }
        } else if (payload?.event === 'onError' && isUnplayableYouTubeError(payload?.info)) {
          const failedId = previewVideo.videoId;
          void reportUnplayableYouTubeVideo(failedId, payload.info, 'ChannelSearch');
          setCastNotice('Video no disponible para insertar · pasando al siguiente…');
          window.setTimeout(() => setCastNotice(null), 3200);
          setResults((prev) => {
            const idx = prev.findIndex((it) => it.videoId === failedId);
            const cleaned = prev.filter((it) => it.videoId !== failedId);
            if (canAutoSkip('ChannelSearch') && cleaned.length > 0) {
              const nextItem = cleaned[idx >= 0 && idx < cleaned.length ? idx : 0];
              window.setTimeout(() => setPreviewVideo(nextItem), 120);
            }
            return cleaned;
          });
        }
      } catch {
        // ignore non-JSON messages
      }
    };
    window.addEventListener('message', onYtMsg);

    const pingTimer = window.setInterval(() => {
      try {
        const w = previewIframeRef.current?.contentWindow;
        if (w) {
          if (previewVideo.provider === 'vimeo') {
            w.postMessage(JSON.stringify({ method: 'getCurrentTime' }), '*');
            w.postMessage(JSON.stringify({ method: 'getDuration' }), '*');
          } else if (!previewVideo.provider || previewVideo.provider === 'youtube') {
            w.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*');
          }
        }
        // Reloj suave de respaldo (1s): solo corre si el iframe no emitió ningún tick real en los últimos 2s
        const st = usePlayerStore.getState();
        if (st.isPlaying && Date.now() - lastRealTickAt > 2000) {
          const dur = st.duration > 0 ? st.duration : initialDur;
          if (dur > 0) {
            st.setProgress(Math.min(dur, st.currentTime + 1), dur);
          }
        }
      } catch {
        // ignore
      }
    }, 1000);

    return () => {
      active = false;
      window.removeEventListener('message', onYtMsg);
      window.clearInterval(pingTimer);
    };
  }, [previewVideo, sendYtCommand]);

  const you4Videos = useMemo(() => {
    if (!previewVideo) return [];
    const idx = filteredResults.findIndex((r) => r.videoId === previewVideo.videoId);
    const pool = idx >= 0
      ? [...filteredResults.slice(idx), ...filteredResults.slice(0, idx)]
      : [previewVideo, ...filteredResults.filter((r) => r.videoId !== previewVideo.videoId)];
    return pool.slice(0, 4);
  }, [previewVideo, filteredResults]);

  const handleCastVideo = useCallback(async () => {
    if (!previewVideo) return;
    const shareUrl = `https://www.youtube.com/watch?v=${previewVideo.videoId}`;
    const winAny = window as any;
    if (winAny.PresentationRequest) {
      try {
        const req = new winAny.PresentationRequest([shareUrl]);
        await req.start();
        setCastNotice('Transmitiendo a tu TV…');
        window.setTimeout(() => setCastNotice(null), 3500);
        return;
      } catch {
        // fallback below if user cancelled or no local receiver found
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // ignore clipboard errors
    }
    setCastNotice('Usá el botón Transmitir de Chrome (⋮ → Enviar) para mandar este reproductor a tu Smart TV · Enlace copiado');
    window.setTimeout(() => setCastNotice(null), 5000);
  }, [previewVideo]);

  const handleVolumeChange = useCallback(
    (nextVol: number) => {
      const clamped = Math.max(0, Math.min(100, Math.round(nextVol)));
      setPlayerVolume(clamped);
      if (clamped === 0) {
        setIsPreviewMuted(true);
        sendYtCommand('mute');
        usePlayerStore.getState().setIsMuted(true, true);
      } else {
        setIsPreviewMuted(false);
        sendYtCommand('unMute');
        sendYtCommand('setVolume', [clamped]);
        usePlayerStore.getState().setIsMuted(false, true);
      }
    },
    [sendYtCommand]
  );

  const handleTogglePreviewMute = useCallback(() => {
    if (isPreviewMuted || playerVolume === 0) {
      const target = playerVolume === 0 ? 80 : playerVolume;
      setIsPreviewMuted(false);
      setPlayerVolume(target);
      sendYtCommand('unMute');
      sendYtCommand('setVolume', [target]);
      usePlayerStore.getState().setIsMuted(false, true);
    } else {
      setIsPreviewMuted(true);
      sendYtCommand('mute');
      usePlayerStore.getState().setIsMuted(true, true);
    }
  }, [isPreviewMuted, playerVolume, sendYtCommand]);

  const handleToggleFullscreen = useCallback(() => {
    setIsFullscreen((prev) => {
      const next = !prev;
      if (typeof document !== 'undefined') {
        document.body.classList.toggle('mitv-is-fullscreen', next);
        const el = previewRef.current as
          | (HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void })
          | null;
        const doc = document as Document & {
          webkitFullscreenElement?: Element | null;
          webkitExitFullscreen?: () => Promise<void> | void;
        };
        try {
          if (next && el && !document.fullscreenElement && !doc.webkitFullscreenElement) {
            if (el.requestFullscreen) {
              void el.requestFullscreen().catch(() => {});
            } else if (el.webkitRequestFullscreen) {
              void el.webkitRequestFullscreen();
            }
          } else if (!next && (document.fullscreenElement || doc.webkitFullscreenElement)) {
            if (document.exitFullscreen) {
              void document.exitFullscreen().catch(() => {});
            } else if (doc.webkitExitFullscreen) {
              void doc.webkitExitFullscreen();
            }
          }
        } catch {
          // fallback CSS 100vw x 100dvh
        }
      }
      return next;
    });
  }, []);

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') {
        document.body.classList.remove('mitv-is-fullscreen');
      }
    };
  }, []);

  const handleToggleLike = useCallback((videoId: string) => {
    setLikedVideoIds((prev) => {
      const next = prev.includes(videoId) ? prev.filter((id) => id !== videoId) : [...prev, videoId];
      try {
        localStorage.setItem('youapp_search_likes_v1', JSON.stringify(next.slice(-200)));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const handleSelectYou4Audio = useCallback((slotIdx: number) => {
    setYou4AudioSlot(slotIdx);
    you4IframesRef.current.forEach((iframe, i) => {
      try {
        iframe?.contentWindow?.postMessage(
          JSON.stringify({ event: 'command', func: i === slotIdx ? 'unMute' : 'mute', args: [] }),
          '*'
        );
      } catch {
        // ignore
      }
    });
  }, []);

  // Resolver MP4 directo para Internet Archive y PeerTube vía API pública oficial CORS (US$ 0)
  // para sincronizar 100 % la barra de tiempo, adelantar/retroceder y play/pausa
  useEffect(() => {
    if (!previewVideo || (previewVideo.provider !== 'archive' && previewVideo.provider !== 'peertube')) {
      setArchiveDirectUrl(null);
      return;
    }
    let alive = true;
    setArchiveDirectUrl(null);

    if (previewVideo.provider === 'archive') {
      const identifier = previewVideo.videoId.replace(/^ar_/, '');
      fetch(`https://archive.org/metadata/${encodeURIComponent(identifier)}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!alive) return;
          const files: Array<{ name?: string; format?: string }> = Array.isArray(data?.files)
            ? data.files
            : [];
          const mp4 =
            files.find((f) => typeof f.name === 'string' && /\.mp4$/i.test(f.name) && /h\.?264|mpeg4/i.test(f.format || '')) ||
            files.find((f) => typeof f.name === 'string' && /\.(mp4|m4v|webm)$/i.test(f.name));
          if (mp4?.name) {
            setArchiveDirectUrl(
              `https://archive.org/download/${encodeURIComponent(identifier)}/${encodeURIComponent(mp4.name)}`
            );
          } else {
            setArchiveDirectUrl('fallback');
          }
        })
        .catch(() => {
          if (alive) setArchiveDirectUrl('fallback');
        });
    } else if (previewVideo.provider === 'peertube') {
      const uuid = previewVideo.videoId.replace(/^pt_/, '');
      let origin = '';
      try {
        origin = new URL(previewVideo.watchUrl || previewVideo.embedUrl || '').origin;
      } catch {
        origin = '';
      }
      if (!origin) {
        setArchiveDirectUrl('fallback');
      } else {
        fetch(`${origin}/api/v1/videos/${encodeURIComponent(uuid)}`)
          .then((res) => (res.ok ? res.json() : null))
          .then((data) => {
            if (!alive) return;
            const directFiles: Array<{ fileUrl?: string; fileDownloadUrl?: string; resolution?: { id?: number } }> = [
              ...(Array.isArray(data?.files) ? data.files : []),
              ...(Array.isArray(data?.streamingPlaylists?.[0]?.files)
                ? data.streamingPlaylists[0].files
                : [])
            ].filter((f) => typeof (f?.fileUrl || f?.fileDownloadUrl) === 'string');

            // Preferir 720p o 480p MP4 para carga rápida y fluida
            const sorted = [...directFiles].sort((a, b) => {
              const ra = Number(a?.resolution?.id || 0);
              const rb = Number(b?.resolution?.id || 0);
              const scoreA = ra === 720 ? 3 : ra === 480 ? 2 : ra === 1080 ? 1 : 0;
              const scoreB = rb === 720 ? 3 : rb === 480 ? 2 : rb === 1080 ? 1 : 0;
              return scoreB - scoreA;
            });
            const bestUrl = sorted[0]?.fileUrl || sorted[0]?.fileDownloadUrl || '';
            if (bestUrl && /^https:\/\//i.test(bestUrl)) {
              setArchiveDirectUrl(bestUrl);
            } else {
              setArchiveDirectUrl('fallback');
            }
          })
          .catch(() => {
            if (alive) setArchiveDirectUrl('fallback');
          });
      }
    }

    return () => {
      alive = false;
    };
  }, [previewVideo?.videoId, previewVideo?.provider, previewVideo?.watchUrl, previewVideo?.embedUrl]);

  const handleTogglePreviewPlay = useCallback(() => {
    if (
      (previewVideo?.provider === 'archive' || previewVideo?.provider === 'peertube') &&
      archiveVideoRef.current
    ) {
      if (previewIsPlaying) {
        archiveVideoRef.current.pause();
        setPreviewIsPlaying(false);
        usePlayerStore.getState().setIsPlaying(false);
      } else {
        void archiveVideoRef.current.play().catch(() => {});
        setPreviewIsPlaying(true);
        usePlayerStore.getState().setIsPlaying(true);
      }
      return;
    }
    if (previewIsPlaying) {
      sendYtCommand('pauseVideo');
      setPreviewIsPlaying(false);
      usePlayerStore.getState().setIsPlaying(false);
    } else {
      sendYtCommand('playVideo');
      setPreviewIsPlaying(true);
      usePlayerStore.getState().setIsPlaying(true);
    }
  }, [previewIsPlaying, previewVideo?.provider, sendYtCommand]);

  const handlePreviewSeek = useCallback(
    (sec: number) => {
      const targetSec = Math.max(0, sec);
      if (
        (previewVideo?.provider === 'archive' || previewVideo?.provider === 'peertube') &&
        archiveVideoRef.current
      ) {
        archiveVideoRef.current.currentTime = targetSec;
        const dur =
          Number.isFinite(archiveVideoRef.current.duration) && archiveVideoRef.current.duration > 0
            ? archiveVideoRef.current.duration
            : previewVideo?.durationSeconds || 300;
        usePlayerStore.getState().setProgress(Math.min(dur, targetSec), dur);
        return;
      }
      sendYtCommand('seekTo', [targetSec, true]);
      const st = usePlayerStore.getState();
      const dur = st.duration > 0 ? st.duration : (previewVideo?.durationSeconds || 300);
      st.setProgress(Math.min(dur, targetSec), dur);
    },
    [sendYtCommand, previewVideo?.durationSeconds, previewVideo?.provider]
  );

  const handlePreviewStep = useCallback(
    (delta: 1 | -1) => {
      if (!previewVideo || filteredResults.length < 2) return;
      const idx = filteredResults.findIndex((r) => r.videoId === previewVideo.videoId);
      if (idx < 0) return;
      const nextIdx = (idx + delta + filteredResults.length) % filteredResults.length;
      playVideoInline(filteredResults[nextIdx]);
    },
    [previewVideo, filteredResults, playVideoInline]
  );

  const ambientThumb = previewVideo?.thumbnail || results[0]?.thumbnail || '';

  return (
    <div
      className={`ys-page ${
        previewVideo && !isFullscreen && !isYou4Mode && !isMomentsMosaic ? 'ys-has-mobile-player' : ''
      }`}
    >
      <div
        className="ys-ambient-bg"
        aria-hidden="true"
        style={ambientThumb ? { backgroundImage: `url(${ambientThumb})` } : undefined}
      />
      <div className="ys-ambient-veil" aria-hidden="true" />

      {/* BARRA SUPERIOR UNIFICADA EN MAYÚSCULAS */}
      <header className="ys-topbar">
        <div className="ys-topbar-left">
          <button type="button" className="ys-logo-btn" onClick={() => navigate('/')}>
            <YouAppOfficialLogo theme="dark" />
          </button>
          <span className="ys-brand-pill">BUSCAR</span>
        </div>

        <nav className="ys-nav">
          <button type="button" className="ys-nav-btn" onClick={() => navigate('/senales')}>SEÑALES</button>
          <button type="button" className="ys-nav-btn" onClick={() => navigate('/mitv')}>MITV</button>
          <button type="button" className="ys-nav-btn" onClick={() => navigate('/youmusic')}>YOU MUSIC</button>
          <button type="button" className="ys-nav-btn" onClick={() => navigate('/reels')}>REELS</button>
          <button type="button" className="ys-nav-btn" onClick={() => navigate('/lecturas')}>LECTURAS</button>
          <button type="button" className="ys-nav-btn" onClick={() => navigate('/my-lists')}>MIS LISTAS</button>
          <button type="button" className="ys-nav-btn" onClick={() => navigate('/perfil')}>MI PERFIL</button>
        </nav>

        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            className={`ys-topbar-tv-btn ${tvTrayItems.length > 0 ? 'has-items' : ''} ${tvTrayOpen ? 'is-open' : ''}`}
            onClick={() => setTvTrayOpen((v) => !v)}
            aria-expanded={tvTrayOpen}
            aria-label={`Tu señal en armado (${tvTrayItems.length} videos)`}
            title="Tu señal en armado (tocá para ver, emitir o guardar en Mis Listas)"
          >
            <Tv size={17} />
            {tvTrayItems.length > 0 && <em className="ys-tv-tray-count">{tvTrayItems.length}</em>}
          </button>
          <CountrySelectorPill
            onChange={() => {
              SEARCH_RAM_CACHE.clear();
              if (isAlgoFeed && !activeChannelFilter) {
                void loadMyAlgorithmFeed(activeAlgo);
              } else if (committed.trim()) {
                void doSearch(committed, activeCategory);
              }
            }}
          />
          <TvUserSessionMenu variant="glass" />
        </div>
      </header>

      <main className="ys-main">
        {/* BUSCADOR CENTRAL */}
        <section className="ys-hero-search">
          <div className="ys-search-wrap">
            <div className="ys-search-bar">
              <Search size={19} className="ys-search-ico" />
              <input
                ref={inputRef}
                className="ys-search-input"
                type="text"
                placeholder="Buscá videos, bandas, películas, documentales o canciones…"
                value={query}
                autoComplete="off"
                onChange={(e) => {
                  const val = e.target.value;
                  setQuery(val);
                  setShowDrop(val.trim().length > 0);
                }}
                onFocus={() => {
                  if (query.trim().length > 0) setShowDrop(true);
                }}
                onBlur={() => window.setTimeout(() => setShowDrop(false), 200)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    setActiveCategory('todos');
                    void doSearch(query, 'todos');
                  }
                  if (e.key === 'Escape') setShowDrop(false);
                }}
              />
              {query && (
                <button
                  type="button"
                  className="ys-icon-circle"
                  onClick={() => {
                    setQuery('');
                    setActiveChannelFilter(null);
                    setActiveCategory('todos');
                    setHints([]);
                    inputRef.current?.focus();
                  }}
                  aria-label="Limpiar búsqueda"
                >
                  <X size={15} />
                </button>
              )}
              <button
                type="button"
                className={`ys-icon-circle ${isListening ? 'listening' : ''}`}
                onClick={startVoiceSearch}
                title="Buscar por voz"
                aria-label="Buscar por voz"
              >
                {isListening ? <MicOff size={16} /> : <Mic size={16} />}
              </button>
              <button
                type="button"
                className="ys-search-submit"
                onClick={() => {
                  setActiveCategory('todos');
                  void doSearch(query, 'todos');
                }}
                disabled={status === 'loading'}
              >
                Buscar
              </button>
            </div>

            {showDrop && query.trim().length > 0 && hints.length > 0 && (
              <div className="ys-dropdown">
                {hints.map((h, i) => (
                  <button
                    key={`hint-${i}`}
                    type="button"
                    className="ys-drop-item"
                    onMouseDown={() => {
                      setQuery(h);
                      setActiveCategory('todos');
                      void doSearch(h, 'todos');
                    }}
                  >
                    <Search size={14} />
                    <span>{h}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* CARRUSEL DE CATEGORÍAS CON FLECHAS */}
          <div className="ys-cat-carousel">
            <button
              type="button"
              className="ys-cat-arrow"
              onClick={() => scrollCategories('left')}
              title="Desplazar categorías a la izquierda"
              aria-label="Categorías anteriores"
            >
              <ChevronLeft size={18} />
            </button>

            <div ref={catScrollRef} className="ys-cat-row" role="tablist" aria-label="Filtrar resultados">
              {QUICK_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={activeCategory === cat.id}
                  className={`ys-cat-chip ${activeCategory === cat.id ? 'active' : ''}`}
                  onClick={() => {
                    setActiveCategory(cat.id);
                    if (cat.id === 'todos') {
                      setQuery('');
                      void loadMyAlgorithmFeed();
                    } else {
                      setQuery(cat.label);
                      void doSearch(cat.label, cat.id);
                    }
                  }}
                >
                  {cat.label}
                </button>
              ))}
              <button
                type="button"
                className="ys-cat-chip"
                onClick={() => {
                  if (activeCategory === 'todos' && !query.trim()) {
                    void loadMyAlgorithmFeed(undefined, true);
                  } else {
                    void doSearch(query || 'Todos', activeCategory);
                  }
                }}
                title="Renovar y mezclar nuevos videos"
              >
                ↻ Renovar
              </button>
            </div>

            <button
              type="button"
              className="ys-cat-arrow"
              onClick={() => scrollCategories('right')}
              title="Desplazar categorías a la derecha"
              aria-label="Siguientes categorías"
            >
              <ChevronRight size={18} />
            </button>
          </div>

          {/* DESPLEGABLE FINO "ALGORITMO" JUSTO ABAJO DEL CARRUSEL */}
          <div className={`ys-algo-accordion ${isAlgoPanelOpen ? 'is-open' : ''}`}>
            <button
              type="button"
              className="ys-algo-toggle"
              onClick={() => setIsAlgoPanelOpen((v) => !v)}
              aria-expanded={isAlgoPanelOpen}
            >
              <span className="ys-algo-toggle-left">
                <Sparkles size={13} color="#64d2ff" />
                <strong>Algoritmo</strong>
                <span className="ys-algo-toggle-meta">
                  {isAlgoFeed && activeAlgo ? activeAlgo.name : committed}
                  {filteredResults.length > 0 ? ` · ${filteredResults.length}` : ''}
                </span>
              </span>
              <span className="ys-algo-toggle-right">
                <span>{isAlgoPanelOpen ? 'Ocultar' : 'Abrir'}</span>
                <ChevronDown
                  size={14}
                  style={{
                    transform: isAlgoPanelOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform 0.18s ease'
                  }}
                />
              </span>
            </button>

            {isAlgoPanelOpen && (
              <div className="ys-algo-drawer">
                {/* FILA SUPERIOR: Perfiles (si aplica) + Ajustar */}
                <div className="ys-algo-top-row" role="region" aria-label="Ajustar Mi Algoritmo">
                  <div className="ys-algo-profiles">
                    {isAlgoFeed && !activeChannelFilter && savedAlgorithms.map((algo) => (
                      <button
                        key={algo.id}
                        type="button"
                        className={`ys-algo-pill ${activeAlgo?.id === algo.id ? 'active' : ''}`}
                        onClick={() => {
                          setActiveAlgorithmId(algo.id);
                          void loadMyAlgorithmFeed(algo);
                        }}
                        title={algo.description}
                      >
                        {algo.name}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="ys-algo-edit-btn"
                    onClick={() => navigate('/my-algorithm')}
                    title="Ajustar pesos y reglas de Mi Algoritmo"
                  >
                    <Settings2 size={13} /> Ajustar
                  </button>
                </div>

                {/* FUENTES CONFIGURABLES (encender / apagar plataformas tipo Grayjay) */}
                <div className="ys-algo-bar-row" role="group" aria-label="Fuentes activas">
                  <span style={{ fontSize: 11, fontWeight: 700, opacity: 0.72, marginRight: 2 }}>Fuentes:</span>
                  {ALL_SEARCH_SOURCES.map((src) => {
                    const isOn = enabledSources.includes(src.id);
                    return (
                      <button
                        key={src.id}
                        type="button"
                        className={`ys-filter-pill ${isOn ? 'active' : ''}`}
                        aria-pressed={isOn}
                        onClick={() => toggleSearchSource(src.id)}
                        title={isOn ? `Ocultar resultados de ${src.label}` : `Activar resultados de ${src.label}`}
                      >
                        {src.label}
                      </button>
                    );
                  })}
                </div>

                {/* LAS 3 BARRAS ORDENADAS (1 barra limpia por fila) */}
                {results.length > 0 && (
                  <div className="ys-algo-3bars" aria-label="Ordenar y filtrar resultados">
                    <div className="ys-algo-bar-row">
                      <SlidersHorizontal size={12} className="ys-filter-ico" />
                      {(
                        [
                          { id: 'relevance', label: 'Relevancia' },
                          { id: 'views', label: 'Más vistos' },
                          { id: 'recent', label: 'Más recientes' }
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`ys-filter-pill ${sortMode === opt.id ? 'active' : ''}`}
                          onClick={() => setSortMode(opt.id)}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <div className="ys-algo-bar-row">
                      {(
                        [
                          { id: 'all', label: 'Todas' },
                          { id: 'short', label: '< 4 min' },
                          { id: 'medium', label: '4–20 min' },
                          { id: 'long', label: '+20 min' }
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`ys-filter-pill ${durationFilter === opt.id ? 'active' : ''}`}
                          onClick={() => setDurationFilter(opt.id)}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <div className="ys-algo-bar-row" aria-label="Estilo de tarjetas">
                      <button
                        type="button"
                        className={`ys-filter-pill ${cardViewMode === 'cinema' ? 'active' : ''}`}
                        onClick={() => handleSetCardViewMode('cinema')}
                        title="Vista Grilla Cine (portadas limpias)"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                      >
                        <LayoutGrid size={12} /> Cine
                      </button>
                      <button
                        type="button"
                        className={`ys-filter-pill ${cardViewMode === 'capsule' ? 'active' : ''}`}
                        onClick={() => handleSetCardViewMode('capsule')}
                        title="Vista Cápsula Editorial (compacta estilo Mi Señal)"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                      >
                        <List size={12} /> Cápsula
                      </button>
                      {(socialGraph.hiddenChannelKeys?.length || 0) > 0 && (
                        <button
                          type="button"
                          className="ys-filter-pill"
                          onClick={() => setSocialGraph((prev) => clearHiddenChannelsInGraph(prev))}
                          title="Volver a mostrar todos los canales que ocultaste"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#ff9f0a' }}
                        >
                          <RotateCcw size={11} /> Restaurar {socialGraph.hiddenChannelKeys?.length} ocultos
                        </button>
                      )}
                    </div>

                    {/* PERFIL DE GUSTOS VIVO — LO QUE APRENDIÓ ATLAS DE VOS */}
                    <div
                      style={{
                        marginTop: 10,
                        paddingTop: 10,
                        borderTop: '1px solid rgba(255,255,255,0.1)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: 'rgba(226,232,240,0.82)', letterSpacing: '0.03em' }}>
                          ✨ Lo que aprendió ATLAS de vos
                          {tasteSummary.watchedCount > 0 ? ` · ${tasteSummary.watchedCount} vistos` : ''}
                        </span>
                        {(tasteSummary.favoriteChannels.length > 0 || tasteSummary.mutedChannels.length > 0 || tasteSummary.preferredDuration !== 'auto') && (
                          <button
                            type="button"
                            className="ys-filter-pill"
                            onClick={() => {
                              resetUserTasteProfile();
                              setTasteSummary(getUserTasteSummary());
                            }}
                            style={{ fontSize: 10.5, padding: '3px 9px' }}
                          >
                            Resetear aprendizaje
                          </button>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 10.5, color: 'rgba(226,232,240,0.62)' }}>Ritmo:</span>
                        {(
                          [
                            { id: 'auto', label: 'Auto' },
                            { id: 'short', label: 'Cortos (<10m)' },
                            { id: 'medium', label: 'Medios (10-25m)' },
                            { id: 'long', label: 'Largos (>25m)' }
                          ] as Array<{ id: DurationPreferenceBucket; label: string }>
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            className={`ys-filter-pill ${tasteSummary.preferredDuration === opt.id ? 'active' : ''}`}
                            onClick={() => {
                              setUserPreferredDuration(opt.id);
                              setTasteSummary(getUserTasteSummary());
                            }}
                            style={{ fontSize: 10.5, padding: '3px 9px' }}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      {tasteSummary.favoriteChannels.length > 0 && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 10.5, color: 'rgba(226,232,240,0.62)' }}>Canales favoritos:</span>
                          {tasteSummary.favoriteChannels.map((ch) => (
                            <span
                              key={ch.key}
                              style={{
                                fontSize: 10.5,
                                padding: '2px 8px',
                                borderRadius: 999,
                                background: 'rgba(56,189,248,0.16)',
                                border: '1px solid rgba(56,189,248,0.34)',
                                color: '#e0f2fe'
                              }}
                            >
                              {ch.name}
                            </span>
                          ))}
                        </div>
                      )}

                      {tasteSummary.mutedChannels.length > 0 && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 10.5, color: 'rgba(255,159,10,0.85)' }}>Silenciados:</span>
                          {tasteSummary.mutedChannels.map((ch) => (
                            <button
                              key={ch.key}
                              type="button"
                              className="ys-filter-pill"
                              onClick={() => {
                                recordUserTasteEvent({ type: 'unmute_channel', channelName: ch.name });
                                setTasteSummary(getUserTasteSummary());
                              }}
                              title={`Volver a mostrar ${ch.name}`}
                              style={{ fontSize: 10.5, padding: '2px 8px', color: '#ffd3d0' }}
                            >
                              {ch.name} ×
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* REPRODUCTOR ARRIBA (IDÉNTICO A MITV: 1 PANTALLA / MOMENTOS 4x / YOU4 + MINI-REPRODUCTOR FLOTANTE SIN TITILEO) */}
        {previewVideo && (
          <div
            ref={previewSentinelRef}
            className="ys-preview-slot"
            style={
              isFloatingMini && lockedSlotHeight > 0
                ? { minHeight: `${lockedSlotHeight}px` }
                : undefined
            }
          >
            <section
              ref={previewRef}
              className={`ys-preview-card ${isFullscreen ? 'is-expanded' : ''} ${isFloatingMini ? 'is-mini-floating' : ''}`}
              aria-label="Reproductor fijado arriba"
            >
              {isFloatingMini && (
                <div className="ys-mini-overlay-bar">
                  <span className="ys-mini-title" title={previewVideo.title}>
                    {previewVideo.title}
                  </span>
                  <div className="ys-mini-actions">
                    <button
                      type="button"
                      className="ys-mini-btn"
                      onClick={() => {
                        setIsMiniPlayerManual(false);
                        setIsScrolledPastPlayer(false);
                        previewSentinelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                      title="Expandir reproductor"
                      aria-label="Expandir reproductor"
                    >
                      <Maximize2 size={12} />
                    </button>
                    <button
                      type="button"
                      className="ys-mini-btn"
                      onClick={() => {
                        setIsMiniPlayerManual(false);
                        setIsScrolledPastPlayer(false);
                        setIsYou4Mode(false);
                        setIsMomentsMosaic(false);
                        setPreviewVideo(null);
                        setGlobalMiniVideo(null);
                      }}
                      title="Cerrar mini-reproductor"
                      aria-label="Cerrar mini-reproductor"
                    >
                      <X size={12} />
                    </button>
                  </div>
                </div>
              )}
            {isMomentsMosaic ? (
              (() => {
                const dur = Math.max(
                  60,
                  usePlayerStore.getState().duration ||
                    previewVideo.durationSeconds ||
                    parseDurationToSeconds(previewVideo.duration) ||
                    300
                );
                const labels = ['Inicio clave', 'Desarrollo', 'Punto central', 'Cierre'];
                const ratios = [0.1, 0.35, 0.62, 0.85];
                const quadMoments =
                  previewMoments.length >= 4
                    ? previewMoments.slice(0, 4)
                    : ratios.map((ratio, idx) => ({
                        id: `search-m-${idx}-${previewVideo.videoId}`,
                        contentKey: previewVideo.videoId,
                        startSec: Math.floor(dur * ratio),
                        title: labels[idx],
                        summary: labels[idx],
                        type: 'key_point' as const,
                        confidence: 0.85,
                        source: 'fallback' as const
                      }));
                const mosaicBlock: ScheduleBlock = {
                  id: previewVideo.videoId,
                  position: 0,
                  startOffsetSec: 0,
                  durationSec: dur,
                  topic: previewVideo.title,
                  role: 'explainer',
                  contentItem: {
                    id: previewVideo.videoId,
                    providerId: previewVideo.videoId,
                    type: 'video',
                    provider: 'youtube',
                    title: previewVideo.title,
                    videoUrl: previewVideo.watchUrl,
                    thumbnailUrl: previewVideo.thumbnail,
                    channelName: previewVideo.channelName,
                    channelTitle: previewVideo.channelName
                  } as any
                };
                const isNonYoutube = Boolean(previewVideo.provider && previewVideo.provider !== 'youtube');
                if (isNonYoutube) {
                  const fmtSec = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
                  const jumpToMoment = (sec: number) => {
                    setPreviewStartSec(sec);
                    setIsMomentsMosaic(false);
                    const st = usePlayerStore.getState();
                    st.setProgress(sec, st.duration || dur);
                  };
                  return (
                    <div className="ys-you4-grid">
                      {quadMoments.map((m) => {
                        const momentIframeSrc =
                          previewVideo.provider === 'vimeo'
                            ? `https://player.vimeo.com/video/${encodeURIComponent(previewVideo.videoId.replace(/^vm_/, ''))}?autoplay=1&muted=1&dnt=1#t=${m.startSec}s`
                            : previewVideo.provider === 'peertube' && previewVideo.embedUrl
                              ? `${previewVideo.embedUrl}&muted=1&start=${m.startSec}`
                              : previewVideo.provider === 'archive'
                                ? `${previewVideo.embedUrl || `https://archive.org/embed/${encodeURIComponent(previewVideo.videoId.replace(/^ar_/, ''))}?autoplay=1`}&start=${m.startSec}`
                                : null;
                        return (
                          <div
                            key={m.id}
                            className="ys-you4-cell"
                            style={{ cursor: 'pointer' }}
                            onClick={() => jumpToMoment(m.startSec)}
                          >
                            {momentIframeSrc ? (
                              <iframe
                                src={momentIframeSrc}
                                title={m.title}
                                allow="autoplay; fullscreen; picture-in-picture"
                                style={{ pointerEvents: 'none' }}
                              />
                            ) : (
                              <img
                                src={previewVideo.thumbnail}
                                alt={m.title}
                                style={{ width: '100%', height: '100%', objectFit: 'cover', opacity: 0.72 }}
                              />
                            )}
                            <button
                              type="button"
                              className="ys-you4-audio-pill"
                              onClick={(e) => {
                                e.stopPropagation();
                                jumpToMoment(m.startSec);
                              }}
                            >
                              <span>{m.title} · {fmtSec(m.startSec)}</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  );
                }
                return (
                  <div className="ys-preview-video-wrap">
                    <MosaicPlayerGrid
                      moments={quadMoments}
                      currentBlock={mosaicBlock}
                      thumbnailFallbackUrl={previewVideo.thumbnail}
                      isPlaying={previewIsPlaying}
                      onSelect={(m) => {
                        setIsMomentsMosaic(false);
                        window.setTimeout(() => handlePreviewSeek(m.startSec), 450);
                      }}
                    />
                  </div>
                );
              })()
            ) : isYou4Mode && you4Videos.length > 1 ? (
              <div className="ys-you4-grid">
                {you4Videos.map((vid, idx) => {
                  const isMutedCell = idx !== you4AudioSlot;
                  const cellSrc =
                    vid.provider === 'vimeo'
                      ? `https://player.vimeo.com/video/${encodeURIComponent(vid.videoId.replace(/^vm_/, ''))}?autoplay=1&muted=${isMutedCell ? 1 : 0}&dnt=1&api=1`
                      : vid.provider === 'peertube' && vid.embedUrl
                        ? `${vid.embedUrl}${isMutedCell ? '&muted=1' : ''}`
                        : vid.provider === 'odysee' && vid.embedUrl
                          ? vid.embedUrl
                          : vid.provider === 'archive'
                            ? vid.embedUrl || `https://archive.org/embed/${encodeURIComponent(vid.videoId.replace(/^ar_/, ''))}?autoplay=1`
                            : `https://www.youtube.com/embed/${vid.videoId}?autoplay=1&mute=${isMutedCell ? 1 : 0}&rel=0&modestbranding=1&enablejsapi=1`;
                  return (
                    <div
                      key={vid.videoId}
                      className={`ys-you4-cell ${you4AudioSlot === idx ? 'active-audio' : ''}`}
                    >
                      <iframe
                        ref={(el) => {
                          you4IframesRef.current[idx] = el;
                        }}
                        src={cellSrc}
                        title={vid.title}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                      <button
                        type="button"
                        className="ys-you4-audio-pill"
                        onClick={() => handleSelectYou4Audio(idx)}
                        title={you4AudioSlot === idx ? 'Audio activo en esta pantalla' : 'Activar audio aquí'}
                      >
                        {you4AudioSlot === idx ? <Volume2 size={12} /> : <VolumeX size={12} />}
                        <span>{vid.channelName.slice(0, 18)}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="ys-preview-video-wrap">
                <SwipePageTurnStage
                  enabled={filteredResults.length > 1}
                  onNext={() => handlePreviewStep(1)}
                  onPrevious={() => handlePreviewStep(-1)}
                  onTapPlayPause={handleTogglePreviewPlay}
                  nextLabel="⏭ Siguiente video"
                  prevLabel="⏮ Video anterior"
                >
                {!isPreviewFrameReady && previewVideo.thumbnail && (
                  <div className="ys-preview-loading-poster" aria-hidden="true">
                    <img src={previewVideo.thumbnail} alt="" />
                    <div className="ys-preview-loading-pill">
                      <Loader2 size={14} className="ys-spin" />
                      <span>Cargando {previewVideo.sourceLabel || 'video'}…</span>
                    </div>
                  </div>
                )}
                {previewVideo.provider === 'dailymotion' ? (
                  <DailymotionOfficialPlayer
                    key={previewVideo.videoId}
                    videoIdOrUrl={previewVideo.watchUrl || previewVideo.videoId.replace(/^dm_/, '')}
                    thumbnailUrl={previewVideo.thumbnail}
                    title={previewVideo.title}
                  />
                ) : previewVideo.provider === 'vimeo' ? (
                  <iframe
                    ref={previewIframeRef}
                    key={`${previewVideo.videoId}-${previewStartSec}`}
                    src={`https://player.vimeo.com/video/${encodeURIComponent(previewVideo.videoId.replace(/^vm_/, ''))}?autoplay=1&dnt=1&api=1${previewStartSec > 0 ? `#t=${previewStartSec}s` : ''}`}
                    title={previewVideo.title}
                    onLoad={() => {
                      setIsPreviewFrameReady(true);
                      const w = previewIframeRef.current?.contentWindow;
                      w?.postMessage(JSON.stringify({ method: 'addEventListener', value: 'timeupdate' }), '*');
                      w?.postMessage(JSON.stringify({ method: 'addEventListener', value: 'playProgress' }), '*');
                      w?.postMessage(JSON.stringify({ method: 'getDuration' }), '*');
                    }}
                    allow="autoplay; fullscreen; picture-in-picture"
                    allowFullScreen
                  />
                ) : previewVideo.provider === 'peertube' || previewVideo.provider === 'archive' ? (
                  archiveDirectUrl && archiveDirectUrl !== 'fallback' ? (
                    <video
                      ref={archiveVideoRef}
                      key={`${previewVideo.videoId}-mp4`}
                      src={archiveDirectUrl}
                      poster={previewVideo.thumbnail}
                      autoPlay
                      playsInline
                      onLoadedMetadata={(e) => {
                        const v = e.currentTarget;
                        setIsPreviewFrameReady(true);
                        if (previewStartSec > 0 && Number.isFinite(v.duration)) {
                          v.currentTime = Math.min(previewStartSec, Math.max(0, v.duration - 1));
                        }
                        if (Number.isFinite(v.duration) && v.duration > 0) {
                          usePlayerStore.getState().setProgress(v.currentTime || 0, v.duration);
                        }
                      }}
                      onTimeUpdate={(e) => {
                        const v = e.currentTarget;
                        if (Number.isFinite(v.duration) && v.duration > 0) {
                          usePlayerStore.getState().setProgress(v.currentTime, v.duration);
                        }
                      }}
                      onPlay={() => {
                        setPreviewIsPlaying(true);
                        usePlayerStore.getState().setIsPlaying(true);
                      }}
                      onPause={() => {
                        setPreviewIsPlaying(false);
                        usePlayerStore.getState().setIsPlaying(false);
                      }}
                      onError={() => setArchiveDirectUrl('fallback')}
                      style={{
                        position: 'absolute',
                        inset: 0,
                        width: '100%',
                        height: '100%',
                        objectFit: 'contain',
                        background: '#000'
                      }}
                    />
                  ) : archiveDirectUrl === 'fallback' ? (
                    <iframe
                      ref={previewIframeRef}
                      key={`${previewVideo.videoId}-${previewStartSec}`}
                      src={
                        previewVideo.provider === 'peertube' && previewVideo.embedUrl
                          ? `${previewVideo.embedUrl}${previewStartSec > 0 ? `&start=${previewStartSec}` : ''}`
                          : `${
                              previewVideo.embedUrl ||
                              `https://archive.org/embed/${encodeURIComponent(previewVideo.videoId.replace(/^ar_/, ''))}?autoplay=1`
                            }${previewStartSec > 0 ? `&start=${previewStartSec}` : ''}`
                      }
                      title={previewVideo.title}
                      frameBorder="0"
                      referrerPolicy="no-referrer"
                      onLoad={() => setIsPreviewFrameReady(true)}
                      allow="autoplay; fullscreen; picture-in-picture"
                      allowFullScreen
                      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }}
                    />
                  ) : null
                ) : (previewVideo.provider === 'odysee' || previewVideo.provider === 'twitch') && previewVideo.embedUrl ? (
                  <iframe
                    ref={previewIframeRef}
                    key={`${previewVideo.videoId}-${previewStartSec}`}
                    src={`${previewVideo.embedUrl}${previewStartSec > 0 && previewVideo.provider === 'odysee' ? `?t=${previewStartSec}` : ''}`}
                    title={previewVideo.title}
                    onLoad={() => setIsPreviewFrameReady(true)}
                    allow="autoplay; fullscreen; picture-in-picture"
                    allowFullScreen
                  />
                ) : (
                  <iframe
                    ref={previewIframeRef}
                    key={previewVideo.videoId}
                    src={`https://www.youtube.com/embed/${previewVideo.videoId}?autoplay=1${sharedMutedBanner ? '&mute=1' : ''}&controls=0&iv_load_policy=3&rel=0&modestbranding=1&playsinline=1&enablejsapi=1&origin=${encodeURIComponent(typeof window !== 'undefined' ? window.location.origin : 'https://youapptv.com')}`}
                    title={previewVideo.title}
                    onLoad={() => {
                      setIsPreviewFrameReady(true);
                      previewIframeRef.current?.contentWindow?.postMessage(
                        JSON.stringify({ event: 'listening', id: 1 }),
                        '*'
                      );
                      if (sharedMutedBanner) {
                        window.setTimeout(() => {
                          sendYtCommand('mute');
                          sendYtCommand('playVideo');
                        }, 180);
                      }
                    }}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                )}
                </SwipePageTurnStage>
                {sharedMutedBanner && isPreviewMuted && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsPreviewMuted(false);
                      setSharedMutedBanner(false);
                      sendYtCommand('unMute');
                      sendYtCommand('setVolume', [100]);
                      sendYtCommand('playVideo');
                    }}
                    style={{
                      position: 'absolute',
                      top: 14,
                      left: '50%',
                      transform: 'translateX(-50%)',
                      zIndex: 30,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 7,
                      padding: '8px 16px',
                      borderRadius: 999,
                      border: '1px solid rgba(125, 211, 252, 0.7)',
                      background: 'rgba(2, 6, 23, 0.86)',
                      color: '#f8fafc',
                      fontSize: 13,
                      fontWeight: 750,
                      boxShadow: '0 8px 24px rgba(0, 0, 0, 0.55)',
                      backdropFilter: 'blur(12px)',
                      cursor: 'pointer'
                    }}
                  >
                    <span>🔊 Activar sonido</span>
                  </button>
                )}
              </div>
            )}

            {isFullscreen && (
              <button
                type="button"
                className="ys-fs-exit-btn"
                onClick={() => void handleToggleFullscreen()}
                title="Salir de pantalla completa"
                aria-label="Salir de pantalla completa"
              >
                <Minimize2 size={15} />
                <span>Salir</span>
              </button>
            )}

            {castNotice && <div className="ys-cast-toast">{castNotice}</div>}

            {/* ENCABEZADO + SMARTBAR DESPLEGABLES CON BOTÓN BLANCO + PUNTO ROJO ATLAS */}
            <PlayerControlsDrawer
              quickSaveItem={{
                id: previewVideo.videoId,
                videoId: previewVideo.videoId,
                title: previewVideo.title,
                author: previewVideo.channelName,
                thumbnailUrl: previewVideo.thumbnail,
                sourceUrl: previewVideo.watchUrl,
                provider: previewVideo.provider || 'youtube'
              }}
            >
            <div className="ys-preview-bar ys-preview-bar--mitv">
              <div className="ys-preview-top-meta">
                <span className="ys-preview-live-pill">EN PANTALLA</span>
                {(() => {
                  const likeKey = `youtube:${previewVideo.videoId}`;
                  const followKey = previewVideo.channelId
                    ? `ch:${previewVideo.channelId}`
                    : `ch:${previewVideo.channelName}`;
                  const isLiked = socialGraph.likedVideoKeys.includes(likeKey);
                  const likeCount = Number(socialGraph.likeCounts?.[likeKey] ?? (isLiked ? 1 : 0));
                  const isFollowed = socialGraph.followedSignalIds.includes(followKey);
                  const ytSubUrl = buildYouTubeSubscribeUrl({
                    channelId: previewVideo.channelId,
                    sourceUrl: previewVideo.watchUrl
                  });
                  return (
                    <div className="ys-top-social-row">
                      <div className="ys-top-social-icons">
                        <button
                          type="button"
                          className={`ys-top-icon-btn ${likeCount > 0 ? 'has-count' : ''} ${isLiked ? 'is-liked' : ''}`}
                          onClick={() => {
                            handleToggleLike(previewVideo.videoId);
                            setSocialGraph((prev) => {
                              const res = toggleLikeVideoWithMeta(prev, {
                                key: likeKey,
                                title: previewVideo.title,
                                author: previewVideo.channelName,
                                thumbnailUrl: previewVideo.thumbnail,
                                sourceUrl: previewVideo.watchUrl
                              });
                              setCastNotice(
                                res.active
                                  ? `❤️ Me gusta (${res.count}) guardado en Mis Listas.`
                                  : 'Me gusta quitado.'
                              );
                              window.setTimeout(() => setCastNotice(null), 2600);
                              return res.graph;
                            });
                          }}
                          title={isLiked ? `Te gusta (${likeCount})` : 'Me gusta en YOUAPP'}
                          aria-label="Me gusta"
                          aria-pressed={isLiked}
                        >
                          <Heart size={14} fill={isLiked ? '#ff375f' : 'none'} strokeWidth={2.1} />
                          {likeCount > 0 && (
                            <span key={`slc-${likeCount}`} className="ys-like-count">
                              {likeCount}
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          className={`ys-top-icon-btn ${isFollowed ? 'is-subbed' : ''}`}
                          onClick={() => {
                            const willSubscribe = !isFollowed;
                            setSocialGraph((prev) =>
                              toggleFollowCreatorWithMeta(prev, {
                                key: followKey,
                                name: previewVideo.channelName,
                                provider: 'youtube',
                                sourceUrl: previewVideo.watchUrl
                              }).graph
                            );
                            const isApk = Boolean((window as unknown as { YouAppAndroidPiP?: unknown }).YouAppAndroidPiP) || /;\s*wv\)/i.test(navigator.userAgent || '');
                            if (willSubscribe && ytSubUrl && !isApk) {
                              window.open(
                                ytSubUrl,
                                'youapp_yt_sub',
                                'width=540,height=660,noopener,noreferrer'
                              );
                              setCastNotice(
                                `Siguiendo a «${previewVideo.channelName}» en YOUAPP · Confirmá también en YouTube.`
                              );
                            } else {
                              setCastNotice(
                                willSubscribe
                                  ? `Siguiendo a «${previewVideo.channelName}» en YOUAPP.`
                                  : `Dejaste de seguir a «${previewVideo.channelName}».`
                              );
                            }
                            window.setTimeout(() => setCastNotice(null), 3000);
                          }}
                          title={isFollowed ? 'Siguiendo' : 'Suscribirse'}
                          aria-label={isFollowed ? 'Siguiendo' : 'Suscribirse'}
                          aria-pressed={isFollowed}
                        >
                          {isFollowed ? (
                            <UserCheck size={15} strokeWidth={2.2} />
                          ) : (
                            <UserPlus size={15} strokeWidth={2.1} />
                          )}
                        </button>
                      </div>

                      <div className="ys-top-right-icons">
                        <button
                          type="button"
                          className="ys-top-icon-btn"
                          onClick={() => void handleSharePreviewVideo()}
                          title="Compartir este video"
                          aria-label="Compartir este video"
                        >
                          <Share2 size={14} />
                        </button>
                        <button
                          type="button"
                          className={`ys-top-icon-btn ${isMiniPlayerManual ? 'is-subbed' : ''}`}
                          onClick={() => void handleToggleMiniOrSystemPiP()}
                          title="Ventana flotante (Picture-in-Picture)"
                          aria-label="Ventana flotante (Picture-in-Picture)"
                        >
                          <PictureInPicture2 size={14} />
                        </button>
                        <button
                          type="button"
                          className="ys-top-icon-btn"
                          onClick={() => void handleToggleFullscreen()}
                          title={isFullscreen ? 'Salir de pantalla completa' : 'Agrandar pantalla'}
                          aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Agrandar pantalla'}
                        >
                          {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                        </button>
                        <button
                          type="button"
                          className="ys-top-icon-btn"
                          onClick={() => {
                            setIsYou4Mode(false);
                            setIsMomentsMosaic(false);
                            setIsVolumeOpen(false);
                            setIsCastOpen(false);
                            setPreviewVideo(null);
                            setGlobalMiniVideo(null);
                          }}
                          title="Cerrar reproductor"
                          aria-label="Cerrar reproductor"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div className="ys-preview-meta">
                <h3>{previewVideo.title}</h3>
                <div className="ys-preview-subline">
                  <button
                    type="button"
                    className="ys-channel-inline-link"
                    onClick={() => void openChannelVideos(previewVideo.channelName, previewVideo.channelId)}
                    title="Ver todos los videos de este canal"
                  >
                    {previewVideo.channelName}
                  </button>
                  {(() => {
                    const fallbackViewsNum = previewVideo.views
                      ? parseViewsToNumber(previewVideo.views)
                      : null;
                    const vLabel = formatCompactViews(
                      previewVideoMeta?.viewCount ??
                        (fallbackViewsNum && fallbackViewsNum > 0 ? fallbackViewsNum : null),
                      previewVideoMeta?.isLive
                    );
                    const dLabel = formatPublishedDateEs(
                      previewVideoMeta?.publishedAt || previewVideo.publishedAt
                    );
                    return (
                      <>
                        {vLabel ? ` · ${vLabel}` : ''}
                        {dLabel ? ` · ${dLabel}` : ''}
                      </>
                    );
                  })()}
                </div>
              </div>
            </div>

            {/* BARRA INTELIGENTE UNIFICADA IDÉNTICA A MITV (Bocina en timeline + 3 puntos Apple + ⏮ ▶ ⏭ + ⋯) */}
            <div className="mitv-smartbar-slot" style={{ position: 'relative' }}>
              {isCastOpen && (
                <div className="mitv-cast-popover" role="dialog" aria-label="Transmitir YOUAPP">
                  <div className="mitv-cast-head">Transmitir a dispositivo</div>
                  <button
                    type="button"
                    className="mitv-ch-option"
                    onClick={() => {
                      setIsCastOpen(false);
                      void handleCastVideo();
                    }}
                  >
                    <Cast size={14} color="#64d2ff" />
                    <span>Buscar TV / Chromecast (Chrome)</span>
                  </button>
                  <div className="mitv-cast-divider" />
                  <form
                    className="mitv-cast-code-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const code = castCodeInput.trim();
                      if (!code) return;
                      setIsCastOpen(false);
                      setCastNotice(`Conectando con TV código ${code}… Abrí /mitv en tu TV en Modo TV para emparejar.`);
                      window.setTimeout(() => setCastNotice(null), 4500);
                    }}
                  >
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={castCodeInput}
                      onChange={(e) => setCastCodeInput(e.target.value)}
                      placeholder="Código de TV (ej. 4829)"
                      aria-label="Código de TV"
                    />
                    <button type="submit" className="mitv-cast-connect-btn">
                      Conectar
                    </button>
                  </form>
                </div>
              )}

              <SmartBar
                unifiedAppleMode
                isPlaying={previewIsPlaying}
                onPlayPause={handleTogglePreviewPlay}
                onSeek={handlePreviewSeek}
                isMosaic={isMomentsMosaic}
                onToggleMosaic={() => {
                  setIsYou4Mode(false);
                  setIsMomentsMosaic((prev) => {
                    const next = !prev;
                    if (next && !isFullscreen) void handleToggleFullscreen();
                    return next;
                  });
                }}
                isYou4={isYou4Mode}
                onToggleYou4={() => {
                  setIsMomentsMosaic(false);
                  setIsYou4Mode((prev) => {
                    const next = !prev;
                    setYou4AudioSlot(0);
                    if (next && !isFullscreen) void handleToggleFullscreen();
                    return next;
                  });
                }}
                isCasting={isCastOpen}
                onToggleCast={() => setIsCastOpen((v) => !v)}
                isMutedExternal={isPreviewMuted || playerVolume === 0}
                onToggleMuteExternal={handleTogglePreviewMute}
                moments={previewMoments}
                onSelectMoment={(moment) => handlePreviewSeek(moment.startSec)}
                onNextBlock={filteredResults.length > 1 ? () => handlePreviewStep(1) : undefined}
                onPreviousBlock={filteredResults.length > 1 ? () => handlePreviewStep(-1) : undefined}
                currentIndex={Math.max(0, filteredResults.findIndex((r) => r.videoId === previewVideo.videoId))}
                totalItems={filteredResults.length}
                backgroundAudioItem={{
                  videoId: previewVideo.videoId,
                  title: previewVideo.title,
                  author: previewVideo.channelTitle
                }}
              />
            </div>
            </PlayerControlsDrawer>
          </section>
          </div>
        )}

        {hiddenToast && (
          <div className="ys-undo-toast" role="status">
            <span>Canal «{hiddenToast.name}» ocultado de tu feed.</span>
            <button
              type="button"
              className="ys-undo-toast-btn"
              onClick={() => {
                setSocialGraph((prev) => unhideChannelInGraph(prev, hiddenToast.key));
                setHiddenToast(null);
              }}
            >
              <RotateCcw size={12} /> Deshacer
            </button>
          </div>
        )}

        {/* ESTADO CARGANDO */}
        {status === 'loading' && results.length === 0 && (
          <div className="ys-loading">
            <Loader2 size={26} className="ys-spin" />
            <span>Buscando «{committed}»…</span>
          </div>
        )}

        {/* RESULTADOS TIPO YOUTUBE */}
        {status === 'done' && (
          <section className="ys-results-wrap">
            {activeChannelFilter && (() => {
              const chName = activeChannelFilter.name;
              const chId = activeChannelFilter.channelId;
              const followKey = chId ? `ch:${chId}` : `ch:${chName}`;
              const isFollowed = socialGraph.followedSignalIds.includes(followKey);
              const ytOfficialUrl =
                chId && /^UC[A-Za-z0-9_-]{20,}$/.test(chId)
                  ? `https://www.youtube.com/channel/${chId}`
                  : `https://www.youtube.com/results?search_query=${encodeURIComponent(chName)}`;
              const norm = (s: string) =>
                String(s || '')
                  .toLowerCase()
                  .normalize('NFD')
                  .replace(/[\u0300-\u036f]/g, '')
                  .trim();
              const targetNorm = norm(chName);
              const relatedSignals = [
                ...ownSavedSignals
                  .filter((sig) =>
                    Array.isArray(sig.schedule) &&
                    sig.schedule.some((b: any) =>
                      targetNorm.length >= 3 &&
                      norm(b?.contentItem?.channelTitle || b?.contentItem?.channelName || '').includes(targetNorm)
                    )
                  )
                  .map((sig) => ({ id: sig.id, title: sig.name })),
                ...SIGNALS_100_CATALOG.filter((sig) =>
                  sig.videos.some((v) => targetNorm.length >= 3 && norm(v.channel).includes(targetNorm))
                ).map((sig) => ({ id: sig.id, title: sig.title }))
              ].slice(0, 6);

              return (
                <div className="ys-creator-portal-card" role="region" aria-label={`Portal del creador ${chName}`}>
                  <div className="ys-creator-portal-top">
                    <button
                      type="button"
                      className="ys-channel-back"
                      onClick={() => {
                        setActiveChannelFilter(null);
                        void doSearch(query || 'Todos', activeCategory);
                      }}
                    >
                      <ArrowLeft size={14} /> Volver
                    </button>

                    <div className="ys-creator-portal-id">
                      <div className="ys-creator-portal-row">
                        <strong>{chName}</strong>
                        <span className="ys-creator-origin-pill">Canal original de YouTube</span>
                      </div>
                      <span className="ys-creator-portal-sub">
                        Portal del Creador en YOUAPP · {filteredResults.length}{' '}
                        {filteredResults.length === 1 ? 'video disponible' : 'videos disponibles'}
                      </span>
                    </div>

                    <div className="ys-creator-portal-actions">
                      <button
                        type="button"
                        className="ys-cp-btn primary"
                        onClick={() => {
                          const slug = encodeURIComponent(
                            (chId || chName).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'canal'
                          );
                          navigate(`/canal/${slug}`, {
                            state: {
                              name: chName,
                              channelId: chId,
                              originUrl: ytOfficialUrl,
                              videos: filteredResults.slice(0, 24).map((v) => ({
                                id: v.videoId,
                                videoId: v.videoId,
                                title: v.title,
                                thumbnailUrl: v.thumbnail,
                                videoUrl: v.watchUrl || `https://www.youtube.com/watch?v=${v.videoId}`,
                                durationSec: v.durationSeconds || 300,
                                topic: chName,
                                originUrl: ytOfficialUrl
                              }))
                            }
                          });
                        }}
                      >
                        <Tv size={13} />
                        <span>Abrir Página del Canal</span>
                      </button>

                      <button
                        type="button"
                        className={`ys-cp-btn ${isFollowed ? 'is-on' : ''}`}
                        onClick={() => {
                          setSocialGraph((prev) =>
                            toggleFollowCreatorWithMeta(prev, {
                              key: followKey,
                              name: chName,
                              provider: 'youtube',
                              sourceUrl: ytOfficialUrl
                            }).graph
                          );
                        }}
                      >
                        {isFollowed ? <UserCheck size={13} /> : <UserPlus size={13} />}
                        <span>{isFollowed ? 'Siguiendo en YOUAPP' : 'Seguir en YOUAPP'}</span>
                      </button>

                      <a
                        href={ytOfficialUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ys-cp-btn yt"
                        title={`Abrir canal oficial de ${chName} en YouTube`}
                      >
                        <span>Ir a YouTube</span>
                        <ExternalLink size={12} />
                      </a>
                    </div>
                  </div>

                  {relatedSignals.length > 0 && (
                    <div className="ys-creator-portal-recs">
                      <span>Señales que recomiendan este creador:</span>
                      <div className="ys-creator-portal-rec-chips">
                        {relatedSignals.map((sig) => (
                          <button
                            key={sig.id}
                            type="button"
                            onClick={() => navigate(`/misenal1?signal=${encodeURIComponent(sig.id)}`)}
                          >
                            <Radio size={11} color="#64d2ff" />
                            <span>{sig.title}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {filteredResults.length === 0 ? (
              <div className="ys-empty">
                <Search size={32} />
                <p>
                  {durationFilter !== 'all' && results.length > 0
                    ? 'No hay videos con esa duración en esta búsqueda. Probá cambiando el filtro a «Todas».'
                    : `No encontramos videos para «${committed}». Probá con otro artista, género o palabra clave.`}
                </p>
              </div>
            ) : (
              <>
                <div className={`ys-grid ${cardViewMode === 'capsule' ? 'mode-capsule' : 'mode-cinema'}`}>
                  {filteredResults.map((item) => {
                    const isPlayingCard = previewVideo?.videoId === item.videoId;
                    const isHoverLive = hoveredCardId === item.videoId && !isPlayingCard;
                    const isLikedCard = likedVideoIds.includes(item.videoId);
                    const viewsTxt = formatViewsLabel(item.views);
                    const pubTxt = formatPublishedLabel(item.publishedAt);
                    const metaExtra = [viewsTxt, pubTxt].filter(Boolean).join(' · ');

                    return (
                      <article
                        key={item.videoId}
                        className={`ys-card ${cardViewMode === 'capsule' ? 'is-capsule' : 'is-cinema'} ${isPlayingCard ? 'is-playing' : ''}`}
                        onMouseEnter={() => handleCardHoverStart(item.videoId)}
                        onMouseLeave={handleCardHoverEnd}
                      >
                        <div className="ys-media-shell">
                          <button
                            type="button"
                            className="ys-thumb-btn"
                            onClick={() => playVideoInline(item)}
                            title="Reproducir arriba y seguir explorando abajo"
                          >
                            <img
                              src={item.thumbnail.replace(/\/hqdefault\.jpg(\?.*)?$/i, '/mqdefault.jpg$1')}
                              alt={item.title}
                              loading="lazy"
                            />
                            {isHoverLive && (
                              <iframe
                                className="ys-hover-preview-iframe"
                                src={`https://www.youtube.com/embed/${item.videoId}?autoplay=1&mute=1&controls=0&modestbranding=1&rel=0&playsinline=1`}
                                title={`Vista previa de ${item.title}`}
                                allow="autoplay; encrypted-media"
                                tabIndex={-1}
                              />
                            )}
                            {isPlayingCard && (
                              <span className="ys-live-pill">
                                <span className="ys-live-dot" /> Sonando
                              </span>
                            )}
                            {item.duration && cardViewMode === 'cinema' && (
                              <span className="ys-duration">{item.duration}</span>
                            )}
                            <span className="ys-metallic-play" aria-hidden="true">
                              <svg viewBox="0 0 100 100" width="28" height="28" fill="none">
                                <defs>
                                  <linearGradient id="ysSilverFace" x1="12%" y1="10%" x2="88%" y2="85%">
                                    <stop offset="0%" stopColor="#f4f7fb" />
                                    <stop offset="46%" stopColor="#bcc4d0" />
                                    <stop offset="100%" stopColor="#7a8290" />
                                  </linearGradient>
                                  <linearGradient id="ysSilverEdge" x1="0%" y1="0%" x2="100%" y2="100%">
                                    <stop offset="0%" stopColor="#ffffff" />
                                    <stop offset="45%" stopColor="#d3dae4" />
                                    <stop offset="100%" stopColor="#5d6573" />
                                  </linearGradient>
                                  <linearGradient id="ysSilverSide" x1="0%" y1="0%" x2="0%" y2="100%">
                                    <stop offset="0%" stopColor="#9aa2af" />
                                    <stop offset="50%" stopColor="#6b7280" />
                                    <stop offset="100%" stopColor="#464d59" />
                                  </linearGradient>
                                </defs>
                                {/* Canto 3D izquierdo plateado */}
                                <path
                                  d="M19 20.5C19 12.2 28.2 7.2 35.2 11.7L81.4 41.3C87.9 45.5 87.9 54.5 81.4 58.7L35.2 88.3C28.2 92.8 19 87.8 19 79.5V20.5Z"
                                  fill="url(#ysSilverSide)"
                                />
                                {/* Cara principal plateada 3D con bisel brillante */}
                                <path
                                  d="M23.5 19.8C23.5 12.1 32.1 7.4 38.6 11.6L83.4 41.1C89.5 45.1 89.5 54.9 83.4 58.9L38.6 88.4C32.1 92.6 23.5 87.9 23.5 80.2V19.8Z"
                                  fill="url(#ysSilverFace)"
                                  stroke="url(#ysSilverEdge)"
                                  strokeWidth="2.6"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            </span>
                          </button>
                        </div>

                        <div
                          className="ys-card-body"
                          onClick={
                            cardViewMode === 'cinema'
                              ? () => {
                                  playVideoInline(item);
                                  window.scrollTo({ top: 0, behavior: 'smooth' });
                                }
                              : undefined
                          }
                          title={cardViewMode === 'cinema' ? 'Reproducir arriba y subir al reproductor' : undefined}
                        >
                          {cardViewMode === 'capsule' && (
                            <div className="ys-capsule-top-row">
                              <span className={`ys-capsule-state ${isPlayingCard ? 'live' : ''}`}>
                                {isPlayingCard ? 'Al aire' : 'Disponible'}
                                {item.duration ? ` · ${item.duration}` : ''}
                              </span>
                              <div className="ys-capsule-mini-actions">
                                <button
                                  type="button"
                                  className={`ys-dock-btn primary ${
                                    tvTrayItems.some((v) => v.videoId === item.videoId) ? 'in-tv' : ''
                                  }`}
                                  onClick={() => handlePasteToMiSenal(item)}
                                  title={
                                    tvTrayItems.some((v) => v.videoId === item.videoId)
                                      ? 'Quitar de tu señal en armado'
                                      : 'Sumar video a tu señal'
                                  }
                                >
                                  {tvTrayItems.some((v) => v.videoId === item.videoId) ? (
                                    <>
                                      <Check size={11} /> Sumado
                                    </>
                                  ) : (
                                    <>
                                      <Plus size={11} /> Señal
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  className="ys-dock-btn"
                                  onClick={() => handlePasteToMiTv(item)}
                                  title="Programar en MiTV"
                                >
                                  <Tv size={11} />
                                </button>
                                <button
                                  type="button"
                                  className="ys-dock-btn"
                                  onClick={() => handlePasteToYouMusic(item)}
                                  title="Sumar a YOU MUSIC"
                                >
                                  <Music size={11} />
                                </button>
                                <button
                                  type="button"
                                  className={`ys-dock-btn ${isLikedCard ? 'liked' : ''}`}
                                  onClick={() => handleToggleLike(item.videoId)}
                                  title="Guardar"
                                  aria-label="Me gusta"
                                >
                                  <Heart size={11} fill={isLikedCard ? '#ff453a' : 'none'} color={isLikedCard ? '#ff453a' : 'currentColor'} />
                                </button>
                              </div>
                            </div>
                          )}

                          <h3
                            className="ys-card-title"
                            onClick={() => playVideoInline(item)}
                          >
                            {item.title
                              .replace(/&#0?39;|&apos;/g, "'")
                              .replace(/&quot;/g, '"')
                              .replace(/&amp;/g, '&')
                              .replace(/&lt;/g, '<')
                              .replace(/&gt;/g, '>')}
                          </h3>

                          <div className="ys-card-origin-row" onClick={(e) => e.stopPropagation()}>
                            {cardViewMode === 'cinema' ? (
                              (() => {
                                const infoLine = [
                                  pubTxt,
                                  viewsTxt,
                                  !viewsTxt && item.duration ? item.duration : ''
                                ]
                                  .filter(Boolean)
                                  .join(' · ');
                                return infoLine ? (
                                  <span className="ys-card-channel">{infoLine}</span>
                                ) : null;
                              })()
                            ) : (
                              <>
                                <button
                                  type="button"
                                  className="ys-card-channel ys-card-channel-btn"
                                  onClick={() => void openChannelVideos(item.channelName, item.channelId)}
                                  title={`Ver todos los videos de ${item.channelName}`}
                                >
                                  {item.channelName}
                                </button>
                                {metaExtra && (
                                  <span className="ys-card-meta-inline">· {metaExtra}</span>
                                )}
                              </>
                            )}
                          </div>

                          {cardViewMode === 'cinema' && (
                            <div className="ys-gal-action-bar" onClick={(e) => e.stopPropagation()}>
                              <span
                                className={`ys-dock-platform ys-dock-platform--${item.provider || 'youtube'}`}
                                style={{ justifySelf: 'start' }}
                                title={`Plataforma: ${
                                  item.provider === 'vimeo'
                                    ? 'Vimeo'
                                    : item.provider === 'peertube'
                                      ? 'PeerTube'
                                      : item.provider === 'archive'
                                        ? 'Archive'
                                        : item.provider === 'odysee'
                                          ? 'Odysee'
                                          : item.provider === 'twitch'
                                            ? 'Twitch'
                                            : item.provider === 'dailymotion'
                                              ? 'Dailymotion'
                                              : 'YouTube'
                                }`}
                              >
                                <span className="ys-dock-platform-dot" />
                                {item.provider === 'vimeo'
                                  ? 'Vimeo'
                                  : item.provider === 'peertube'
                                    ? 'PeerTube'
                                    : item.provider === 'archive'
                                      ? 'Archive'
                                      : item.provider === 'odysee'
                                        ? 'Odysee'
                                        : item.provider === 'twitch'
                                          ? 'Twitch'
                                          : item.provider === 'dailymotion'
                                            ? 'Dailymotion ↗'
                                            : 'YouTube'}
                              </span>

                              <button
                                type="button"
                                className={`ys-dock-icon-btn ys-gal-center-signal ${
                                  tvTrayItems.some((v) => v.videoId === item.videoId) ? 'in-tv' : ''
                                }`}
                                onClick={() => handlePasteToMiSenal(item)}
                                title={
                                  tvTrayItems.some((v) => v.videoId === item.videoId)
                                    ? 'En tu señal (tocá para quitar)'
                                    : 'Sumar a tu señal'
                                }
                                aria-label="Sumar a tu señal"
                              >
                                {tvTrayItems.some((v) => v.videoId === item.videoId) ? (
                                  <Check size={14} color="#4ade80" />
                                ) : (
                                  <Radio size={14} color="#64d2ff" />
                                )}
                              </button>

                              <div className="ys-gal-more-wrap">
                                <button
                                  type="button"
                                  className={`ys-dock-icon-btn ${openCardMenuId === item.videoId ? 'in-tv' : ''}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setOpenCardMenuId((cur) => (cur === item.videoId ? null : item.videoId));
                                  }}
                                  title="Más opciones"
                                  aria-label={`Más opciones de ${item.title}`}
                                >
                                  <MoreHorizontal size={14} />
                                </button>
                                {openCardMenuId === item.videoId && (
                                  <div className="ys-gal-menu-pop is-right-up" role="menu">
                                    <button
                                      type="button"
                                      role="menuitem"
                                      className="ys-gal-menu-item"
                                      onClick={() => {
                                        handlePasteToMiTv(item);
                                        setOpenCardMenuId(null);
                                      }}
                                    >
                                      <Tv size={13} />
                                      <span>Programar en MiTV</span>
                                    </button>
                                    <button
                                      type="button"
                                      role="menuitem"
                                      className="ys-gal-menu-item"
                                      onClick={() => {
                                        handlePasteToYouMusic(item);
                                        setOpenCardMenuId(null);
                                      }}
                                    >
                                      <Music size={13} />
                                      <span>Sumar a YOU MUSIC</span>
                                    </button>
                                    <button
                                      type="button"
                                      role="menuitem"
                                      className="ys-gal-menu-item"
                                      onClick={() => {
                                        handleToggleLike(item.videoId);
                                        setOpenCardMenuId(null);
                                      }}
                                    >
                                      <Heart
                                        size={13}
                                        fill={isLikedCard ? '#ff453a' : 'none'}
                                        color={isLikedCard ? '#ff453a' : 'currentColor'}
                                      />
                                      <span>{isLikedCard ? 'Quitar me gusta' : 'Me gusta'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      role="menuitem"
                                      className="ys-gal-menu-item is-muted"
                                      onClick={() => {
                                        handleHideChannel(item);
                                        setOpenCardMenuId(null);
                                      }}
                                    >
                                      <EyeOff size={13} />
                                      <span>Ocultar canal</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>

                {hasMore && (
                  <div className="ys-load-more-wrap">
                    <button
                      type="button"
                      className="ys-load-more-btn"
                      onClick={() => void loadMoreResults()}
                      disabled={loadingMore}
                    >
                      {loadingMore ? (
                        <>
                          <Loader2 size={15} className="ys-spin" /> Cargando más…
                        </>
                      ) : (
                        'Ver 50 más'
                      )}
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {/* ESTADO INICIAL: SUGERENCIAS RÁPIDAS */}
        {status === 'idle' && (
          <section className="ys-idle-box">
            <div className="ys-idle-title">Explorá por tema o género</div>
            <div className="ys-suggest-grid">
              {SUGGESTED_CHIPS.map(({ icon: Icon, label }) => (
                <button
                  key={label}
                  type="button"
                  className="ys-suggest-card"
                  onClick={() => {
                    setQuery(label);
                    void doSearch(label);
                  }}
                >
                  <Icon size={18} color="#64d2ff" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* AVISO AL GUARDAR EN MIS LISTAS */}
      {tvTrayNotice && (
        <div className="ys-tv-toast" role="status">
          <span>{tvTrayNotice}</span>
          <button type="button" onClick={() => navigate('/my-lists')}>
            Ver Mis Listas →
          </button>
        </div>
      )}

      {/* DESPLEGABLE DE TU SEÑAL DESDE EL ÍCONO TV DE LA BARRA SUPERIOR */}
      {tvTrayOpen && (
        <aside className="ys-tv-tray-top-popover" aria-label="Tu señal en armado">
          <div className="ys-tv-tray-drawer">
            <div className="ys-tv-tray-head">
              <div className="ys-tv-tray-head-title">
                <Tv size={15} color="#64d2ff" />
                <strong>Tu señal en armado ({tvTrayItems.length})</strong>
              </div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                {tvTrayItems.length > 0 && (
                  <button
                    type="button"
                    className="ys-tv-tray-clear"
                    onClick={() => {
                      setTvTrayItems([]);
                      setTvTrayOpen(false);
                    }}
                    title="Vaciar bandeja"
                  >
                    <Trash2 size={12} />
                    <span>Vaciar</span>
                  </button>
                )}
                <button
                  type="button"
                  className="ys-tv-tray-rm"
                  onClick={() => setTvTrayOpen(false)}
                  aria-label="Cerrar"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            {tvTrayItems.length === 0 ? (
              <div className="ys-tv-tray-empty">
                Tocá <strong>+ Señal</strong> en los videos que te gusten de cualquier búsqueda y se van sumando acá (1, 2, 3, 4, 5…) para guardarlos en Mis Listas o emitirlos juntos.
              </div>
            ) : (
              <>
                <input
                  type="text"
                  list="ys-own-signals-list"
                  className="ys-tv-tray-name"
                  value={tvTrayTitle}
                  onChange={(e) => setTvTrayTitle(e.target.value)}
                  placeholder={`Nombre de tu señal (o escribí una tuya para sumar)`}
                  aria-label="Nombre de tu señal"
                />
                <datalist id="ys-own-signals-list">
                  {ownSavedSignals.map((s) => (
                    <option key={s.id} value={s.name} />
                  ))}
                </datalist>

                {matchedOwnSignal ? (
                  <div
                    style={{
                      fontSize: 11.5,
                      fontWeight: 700,
                      color: '#6ee7b7',
                      background: 'rgba(16, 185, 129, 0.16)',
                      border: '1px solid rgba(52, 211, 153, 0.42)',
                      borderRadius: 10,
                      padding: '6px 10px'
                    }}
                  >
                    ✓ Coincide con tu señal «{matchedOwnSignal.name}» ({matchedOwnSignal.schedule.length} videos) — se agregarán ahí sin duplicar.
                  </div>
                ) : ownSavedSignals.length > 0 ? (
                  <div
                    style={{
                      display: 'flex',
                      gap: 6,
                      overflowX: 'auto',
                      paddingBottom: 2
                    }}
                    aria-label="Tus señales existentes"
                  >
                    {ownSavedSignals.slice(0, 8).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setTvTrayTitle(s.name)}
                        style={{
                          flexShrink: 0,
                          height: 26,
                          padding: '0 10px',
                          borderRadius: 999,
                          border: '1px solid rgba(100, 210, 255, 0.35)',
                          background: 'rgba(10, 132, 255, 0.16)',
                          color: '#bae6fd',
                          fontSize: 11,
                          fontWeight: 680,
                          cursor: 'pointer'
                        }}
                        title={`Agregar a tu señal existente «${s.name}»`}
                      >
                        + {s.name}
                      </button>
                    ))}
                  </div>
                ) : null}

                <div className="ys-tv-tray-list">
                  {tvTrayItems.map((it, idx) => (
                    <div key={it.videoId} className="ys-tv-tray-row">
                      <span className="ys-tv-tray-idx">{idx + 1}</span>
                      <img
                        src={it.thumbnail || `https://i.ytimg.com/vi/${it.videoId}/hqdefault.jpg`}
                        alt=""
                        referrerPolicy="no-referrer"
                      />
                      <div className="ys-tv-tray-row-txt">
                        <strong>{it.title}</strong>
                        <span>{it.channelName || 'YouTube'}</span>
                      </div>
                      <button
                        type="button"
                        className="ys-tv-tray-rm"
                        onClick={() =>
                          setTvTrayItems((prev) => prev.filter((v) => v.videoId !== it.videoId))
                        }
                        aria-label={`Quitar ${it.title}`}
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="ys-tv-tray-actions">
                  <button
                    type="button"
                    className="ys-tv-tray-btn save"
                    onClick={handleSaveTrayToMyLists}
                  >
                    <BookmarkPlus size={14} />
                    <span>
                      {matchedOwnSignal ? `Agregar a «${matchedOwnSignal.name}»` : 'Guardar en Mis Listas'}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="ys-tv-tray-btn play"
                    onClick={handleLaunchTrayNow}
                  >
                    <Play size={13} fill="#ffffff" />
                    <span>{matchedOwnSignal ? 'Sumar y emitir' : 'Emitir ahora'}</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </aside>
      )}

      <style>{`
        .ys-page {
          position: relative;
          min-height: 100dvh;
          background: #12151c;
          color: #f5f5f7;
          font-family: var(--you-font-sans, 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif);
          -webkit-font-smoothing: antialiased;
          padding-bottom: 56px;
          overflow-x: clip;
          isolation: isolate;
        }
        .ys-ambient-bg {
          position: fixed;
          inset: -24px;
          z-index: 0;
          background-color: #161a22;
          background-image:
            radial-gradient(ellipse 46% 46% at 22% 18%, rgba(100, 210, 255, 0.28) 0%, transparent 62%),
            radial-gradient(ellipse 46% 44% at 78% 32%, rgba(0, 113, 227, 0.28) 0%, transparent 64%),
            linear-gradient(155deg, #11151d 0%, #1b2230 50%, #11141b 100%);
          background-size: cover;
          background-position: center;
          filter: blur(22px) brightness(0.72);
          transform: scale(1.06) translateZ(0);
          contain: strict;
          pointer-events: none;
        }
        .ys-ambient-veil {
          position: fixed;
          inset: 0;
          z-index: 1;
          background: linear-gradient(180deg, rgba(16, 18, 24, 0.36) 0%, rgba(16, 18, 24, 0.62) 100%);
          pointer-events: none;
        }
        .ys-topbar,
        .ys-main {
          position: relative;
          z-index: 2;
        }
        .ys-topbar {
          position: sticky;
          top: 0;
          z-index: 60;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 14px;
          padding: 11px 28px;
          background: rgba(18, 21, 28, 0.72);
          backdrop-filter: saturate(180%) blur(22px);
          -webkit-backdrop-filter: saturate(180%) blur(22px);
          border-bottom: 1px solid rgba(255, 255, 255, 0.12);
        }
        .ys-topbar-left {
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .ys-logo-btn {
          background: none;
          border: none;
          padding: 0;
          cursor: pointer;
        }
        .ys-brand-pill {
          padding: 3px 10px;
          border-radius: 999px;
          background: rgba(0, 113, 227, 0.28);
          border: 1px solid rgba(100, 210, 255, 0.5);
          color: #d8f3ff;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.06em;
        }
        .ys-nav {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 6px;
        }
        .ys-nav-btn {
          background: transparent;
          border: 1px solid transparent;
          color: rgba(245, 245, 247, 0.84);
          font-size: 12px;
          font-weight: 700;
          letter-spacing: 0.04em;
          padding: 6px 11px;
          border-radius: 999px;
          cursor: pointer;
          transition: background 0.15s ease, border-color 0.15s ease;
        }
        .ys-nav-btn:hover {
          background: rgba(255, 255, 255, 0.12);
          border-color: rgba(100, 210, 255, 0.42);
          color: #ffffff;
        }

        .ys-main {
          max-width: 1280px;
          margin: 0 auto;
          padding: 26px 24px 0;
          display: flex;
          flex-direction: column;
          gap: 22px;
        }
        .ys-hero-search {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 14px;
        }
        .ys-search-wrap {
          position: relative;
          width: 100%;
          max-width: 720px;
        }
        .ys-search-bar {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 6px 8px 6px 18px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.09);
          border: 1.5px solid rgba(255, 255, 255, 0.24);
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.24), 0 14px 36px rgba(0, 0, 0, 0.3);
        }
        .ys-search-ico {
          color: rgba(245, 245, 247, 0.65);
          flex-shrink: 0;
        }
        .ys-search-input {
          flex: 1;
          min-width: 0;
          background: transparent;
          border: none;
          outline: none;
          color: #ffffff;
          font-size: 15px;
          padding: 8px 4px;
        }
        .ys-search-input::placeholder {
          color: rgba(245, 245, 247, 0.54);
        }
        .ys-icon-circle {
          width: 34px;
          height: 34px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.08);
          color: #f5f5f7;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
        }
        .ys-icon-circle:hover {
          background: rgba(255, 255, 255, 0.18);
        }
        .ys-icon-circle.listening {
          background: #ef4444;
          border-color: #fca5a5;
        }
        .ys-search-submit {
          padding: 9px 18px;
          border-radius: 999px;
          border: 1px solid rgba(100, 210, 255, 0.6);
          background: #0071e3;
          color: #ffffff;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
        }
        .ys-search-submit:hover {
          background: #0a84ff;
        }
        .ys-dropdown {
          position: absolute;
          top: calc(100% + 8px);
          left: 0;
          right: 0;
          z-index: 40;
          background: rgba(20, 24, 34, 0.96);
          border: 1px solid rgba(255, 255, 255, 0.18);
          border-radius: 18px;
          padding: 6px;
          box-shadow: 0 18px 46px rgba(0, 0, 0, 0.5);
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .ys-drop-item {
          display: flex;
          align-items: center;
          gap: 10px;
          width: 100%;
          padding: 9px 12px;
          border-radius: 11px;
          border: none;
          background: transparent;
          color: #f5f5f7;
          font-size: 13.5px;
          text-align: left;
          cursor: pointer;
        }
        .ys-drop-item:hover {
          background: rgba(255, 255, 255, 0.1);
        }
        .ys-drop-row {
          display: flex;
          align-items: center;
          gap: 4px;
        }
        .ys-drop-row .ys-drop-item {
          flex: 1;
          min-width: 0;
        }
        .ys-drop-remove {
          width: 28px;
          height: 28px;
          border-radius: 8px;
          border: none;
          background: transparent;
          color: rgba(245, 245, 247, 0.52);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
        }
        .ys-drop-remove:hover {
          background: rgba(255, 255, 255, 0.12);
          color: #ffffff;
        }

        .ys-preview-bar--mitv {
          display: flex;
          flex-direction: column;
          align-items: stretch;
          gap: 6px;
          padding: 10px 12px 6px;
        }
        .ys-preview-top-meta {
          display: flex;
          align-items: center;
          gap: 8px;
          width: 100%;
        }
        .ys-preview-live-pill {
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.06em;
          padding: 3px 8px;
          border-radius: 999px;
          background: rgba(10, 132, 255, 0.24);
          color: #64d2ff;
          border: 1px solid rgba(100, 210, 255, 0.36);
          white-space: nowrap;
        }
        .ys-top-social-row {
          flex: 1;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }
        .ys-top-social-icons,
        .ys-top-right-icons {
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }
        .ys-top-icon-btn {
          width: 28px;
          height: 28px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          background: rgba(255, 255, 255, 0.1);
          color: rgba(255, 255, 255, 0.9);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: background 0.15s ease, transform 0.12s ease;
        }
        .ys-top-icon-btn.has-count {
          width: auto;
          padding: 0 9px;
          gap: 4px;
        }
        .ys-top-icon-btn.is-liked {
          color: #ff375f;
          background: rgba(255, 55, 95, 0.2);
          border-color: rgba(255, 55, 95, 0.48);
        }
        .ys-top-icon-btn.is-subbed {
          color: #64d2ff;
          background: rgba(10, 132, 255, 0.24);
          border-color: rgba(100, 210, 255, 0.5);
        }
        .ys-like-count {
          font-size: 11.5px;
          font-weight: 700;
          font-variant-numeric: tabular-nums;
          line-height: 1;
        }
        .ys-preview-subline {
          font-size: 12px;
          color: rgba(245, 245, 247, 0.72);
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 3px;
        }
        .ys-preview-card.is-expanded {
          position: fixed !important;
          inset: 0 !important;
          width: 100vw !important;
          height: 100dvh !important;
          max-width: none !important;
          margin: 0 !important;
          padding: 0 !important;
          border-radius: 0 !important;
          border: none !important;
          z-index: 99999 !important;
          background: #000000 !important;
          display: flex;
          flex-direction: column;
        }
        .ys-preview-card.is-expanded .ys-preview-video-wrap,
        .ys-preview-card.is-expanded .ys-you4-grid {
          flex: 1;
          width: 100%;
          height: 100%;
          aspect-ratio: auto !important;
          border-radius: 0 !important;
        }
        .ys-preview-card.is-expanded .ys-preview-bar,
        .ys-preview-card.is-expanded .mitv-smartbar-slot {
          display: none !important;
        }
        .ys-preview-slot {
          width: 100%;
          position: relative;
        }
        @media (max-width: 768px) {
          .ys-has-mobile-player .ys-preview-slot {
            position: fixed;
            top: calc(48px + env(safe-area-inset-top));
            left: 0;
            right: 0;
            width: 100%;
            z-index: 75;
            margin: 0;
            padding: 0;
          }
          .ys-has-mobile-player .ys-preview-card {
            border-radius: 0 0 14px 14px !important;
            border-top: 0 !important;
            border-left: 0 !important;
            border-right: 0 !important;
            background: #0e1118 !important;
            box-shadow: 0 14px 32px rgba(0, 0, 0, 0.78);
          }
          .ys-has-mobile-player .ys-preview-video-wrap,
          .ys-has-mobile-player .ys-preview-video,
          .ys-has-mobile-player .ys-preview-stage {
            border-radius: 0 !important;
          }
          .ys-has-mobile-player .ys-main {
            padding-top: calc(56.25vw + 44px) !important;
            transition: padding-top 0.18s ease;
          }
          .ys-has-mobile-player:has(.yapp-pcd-root.is-open) .ys-main {
            padding-top: calc(56.25vw + 158px) !important;
          }
        }
        .ys-preview-card.is-mini-floating {
          position: fixed !important;
          right: 14px;
          bottom: max(14px, env(safe-area-inset-bottom));
          width: 310px;
          max-width: calc(100vw - 24px);
          z-index: 950;
          border-radius: 14px !important;
          overflow: hidden !important;
          background: rgba(12, 15, 22, 0.96) !important;
          border: 1.5px solid rgba(255, 255, 255, 0.28) !important;
          box-shadow: 0 18px 46px rgba(0, 0, 0, 0.72) !important;
        }
        .ys-preview-card.is-mini-floating .ys-preview-video-wrap {
          border-radius: 0 !important;
          aspect-ratio: 16 / 9;
        }
        .ys-preview-card.is-mini-floating .ys-preview-bar,
        .ys-preview-card.is-mini-floating .mitv-smartbar-slot {
          display: none !important;
        }
        .ys-mini-overlay-bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
          padding: 5px 8px;
          background: rgba(8, 10, 16, 0.92);
          border-bottom: 1px solid rgba(255, 255, 255, 0.12);
        }
        .ys-mini-title {
          font-size: 11px;
          font-weight: 600;
          color: #f5f5f7;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          min-width: 0;
          flex: 1;
        }
        .ys-mini-actions {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          flex-shrink: 0;
        }
        .ys-mini-btn {
          width: 24px;
          height: 24px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          background: rgba(255, 255, 255, 0.1);
          color: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          padding: 0;
        }
        .ys-mini-btn:hover {
          background: rgba(255, 255, 255, 0.22);
        }
        .ys-undo-toast {
          position: fixed;
          left: 50%;
          bottom: max(18px, env(safe-area-inset-bottom));
          transform: translateX(-50%);
          z-index: 980;
          display: inline-flex;
          align-items: center;
          gap: 10px;
          padding: 9px 14px;
          border-radius: 999px;
          background: rgba(18, 22, 32, 0.96);
          border: 1px solid rgba(255, 255, 255, 0.24);
          box-shadow: 0 14px 36px rgba(0, 0, 0, 0.6);
          color: #f5f5f7;
          font-size: 12.5px;
          font-weight: 600;
          max-width: calc(100vw - 24px);
        }
        .ys-undo-toast-btn {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 4px 10px;
          border-radius: 999px;
          border: 1px solid rgba(100, 210, 255, 0.5);
          background: rgba(0, 113, 227, 0.28);
          color: #93d5ff;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          white-space: nowrap;
        }
        @media (max-width: 640px) {
          .ys-preview-card.is-mini-floating {
            width: 224px;
            right: 10px;
            bottom: max(10px, env(safe-area-inset-bottom));
          }
        }
        .ys-fs-exit-btn {
          position: fixed;
          top: max(12px, env(safe-area-inset-top));
          right: 12px;
          z-index: 100000;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 7px 12px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.28);
          background: rgba(14, 16, 22, 0.78);
          color: #ffffff;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
        }
        .ys-algo-accordion {
          border-radius: 14px;
          background: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(255, 255, 255, 0.14);
          backdrop-filter: saturate(180%) blur(20px);
          -webkit-backdrop-filter: saturate(180%) blur(20px);
          margin-bottom: 12px;
          overflow: hidden;
        }
        .ys-algo-toggle {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 8px 14px;
          background: transparent;
          border: none;
          color: #ffffff;
          cursor: pointer;
          font-family: inherit;
          text-align: left;
        }
        .ys-algo-toggle:hover {
          background: rgba(255, 255, 255, 0.05);
        }
        .ys-algo-toggle-left {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          min-width: 0;
          overflow: hidden;
        }
        .ys-algo-toggle-left strong {
          font-size: 13px;
          font-weight: 700;
          color: #ffffff;
          white-space: nowrap;
        }
        .ys-algo-toggle-meta {
          font-size: 12px;
          color: rgba(245, 245, 247, 0.62);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ys-algo-toggle-right {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          font-size: 11.5px;
          font-weight: 600;
          color: #64d2ff;
          flex-shrink: 0;
        }
        .ys-reels-redirect-pill {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 2px 8px;
          border-radius: 999px;
          background: rgba(244, 63, 94, 0.2);
          border: 1px solid rgba(251, 113, 133, 0.45);
          color: #fda4af;
          font-size: 10.5px;
          font-weight: 700;
          cursor: pointer;
        }
        .ys-algo-drawer {
          padding: 10px 12px 12px;
          border-top: 1px solid rgba(255, 255, 255, 0.1);
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .ys-algo-top-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          width: 100%;
        }
        .ys-algo-top-row .ys-algo-profiles {
          display: flex;
          align-items: center;
          gap: 6px;
          overflow-x: auto;
          scrollbar-width: none;
          flex: 1;
          min-width: 0;
        }
        .ys-algo-top-row .ys-algo-profiles::-webkit-scrollbar {
          display: none;
        }
        .ys-algo-3bars {
          display: flex;
          flex-direction: column;
          gap: 6px;
          width: 100%;
        }
        .ys-algo-bar-row {
          display: flex;
          align-items: center;
          gap: 5px;
          padding: 4px 6px;
          border-radius: 12px;
          background: rgba(255, 255, 255, 0.05);
          border: 1px solid rgba(255, 255, 255, 0.08);
          overflow-x: auto;
          scrollbar-width: none;
          flex-wrap: nowrap;
        }
        .ys-algo-bar-row::-webkit-scrollbar {
          display: none;
        }
        .ys-algo-bar-row .ys-filter-pill {
          white-space: nowrap;
          flex-shrink: 0;
          padding: 5px 10px;
          font-size: 11.5px;
        }
        .ys-algo-bar {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          margin-bottom: 14px;
          padding: 10px 14px;
          border-radius: 16px;
          background: rgba(10, 132, 255, 0.14);
          border: 1px solid rgba(100, 210, 255, 0.34);
        }
        .ys-algo-left {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 8px;
          min-width: 0;
        }
        .ys-algo-badge {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 4px 10px;
          border-radius: 999px;
          background: rgba(100, 210, 255, 0.2);
          color: #a8e8ff;
          font-size: 12px;
          font-weight: 800;
          white-space: nowrap;
        }
        .ys-algo-profiles {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 6px;
        }
        .ys-algo-pill {
          padding: 5px 11px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          background: rgba(255, 255, 255, 0.08);
          color: rgba(245, 245, 247, 0.86);
          font-size: 12px;
          font-weight: 650;
          cursor: pointer;
        }
        .ys-algo-pill.active,
        .ys-algo-pill:hover {
          background: #0071e3;
          border-color: #64d2ff;
          color: #ffffff;
        }
        .ys-algo-edit-btn {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 6px 12px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.28);
          background: rgba(255, 255, 255, 0.12);
          color: #ffffff;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          white-space: nowrap;
        }
        .ys-algo-edit-btn:hover {
          background: rgba(255, 255, 255, 0.22);
        }

        .ys-channel-banner {
          display: flex;
          align-items: center;
          gap: 12px;
          margin-bottom: 12px;
          padding: 10px 14px;
          border-radius: 14px;
          background: rgba(0, 113, 227, 0.16);
          border: 1px solid rgba(100, 210, 255, 0.35);
        }
        .ys-channel-back {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 5px 11px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.25);
          background: rgba(255, 255, 255, 0.1);
          color: #ffffff;
          font-size: 12px;
          font-weight: 650;
          cursor: pointer;
        }
        .ys-channel-back:hover {
          background: rgba(255, 255, 255, 0.2);
        }
        .ys-channel-banner-title {
          font-size: 13.5px;
          color: rgba(245, 245, 247, 0.88);
        }

        .ys-filter-toolbar {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 8px;
        }
        .ys-filter-group {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 3px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(255, 255, 255, 0.14);
        }
        .ys-filter-ico {
          margin-left: 7px;
          margin-right: 2px;
          color: rgba(245, 245, 247, 0.6);
        }
        .ys-filter-pill {
          padding: 4px 10px;
          border-radius: 999px;
          border: none;
          background: transparent;
          color: rgba(245, 245, 247, 0.78);
          font-size: 11.8px;
          font-weight: 650;
          cursor: pointer;
        }
        .ys-filter-pill.active,
        .ys-filter-pill:hover {
          background: #0071e3;
          color: #ffffff;
        }

        .ys-channel-inline-link {
          padding: 0;
          border: none;
          background: transparent;
          color: #8ee0ff;
          font-size: 12.5px;
          font-weight: 650;
          cursor: pointer;
          text-align: left;
        }
        .ys-channel-inline-link:hover {
          text-decoration: underline;
        }
        .ys-card-channel-btn {
          padding: 0;
          border: none;
          background: transparent;
          text-align: left;
          cursor: pointer;
          align-self: flex-start;
          max-width: 100%;
        }
        .ys-card-channel-btn:hover {
          color: #8ee0ff;
          text-decoration: underline;
        }

        .ys-load-more-wrap {
          display: flex;
          justify-content: center;
          margin-top: 22px;
        }
        .ys-load-more-btn {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 10px 26px;
          border-radius: 999px;
          border: 1px solid rgba(100, 210, 255, 0.45);
          background: rgba(0, 113, 227, 0.22);
          color: #ffffff;
          font-size: 13.5px;
          font-weight: 700;
          cursor: pointer;
        }
        .ys-load-more-btn:hover:not(:disabled) {
          background: #0071e3;
        }
        .ys-load-more-btn:disabled {
          opacity: 0.65;
          cursor: default;
        }

        .ys-cat-carousel {
          display: flex;
          align-items: center;
          gap: 8px;
          width: 100%;
          max-width: 100%;
        }
        .ys-cat-arrow {
          width: 34px;
          height: 34px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.22);
          background: rgba(255, 255, 255, 0.1);
          color: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
          transition: background 0.15s ease, border-color 0.15s ease;
        }
        .ys-cat-arrow:hover {
          background: #0071e3;
          border-color: #64d2ff;
        }
        .ys-cat-row {
          flex: 1;
          min-width: 0;
          display: flex;
          flex-wrap: nowrap;
          align-items: center;
          gap: 7px;
          overflow-x: auto;
          scroll-behavior: smooth;
          scrollbar-width: none;
          -ms-overflow-style: none;
          padding: 2px 0;
        }
        .ys-cat-row::-webkit-scrollbar {
          display: none;
        }
        .ys-cat-chip {
          flex-shrink: 0;
          white-space: nowrap;
          padding: 6px 14px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.18);
          background: rgba(255, 255, 255, 0.08);
          color: rgba(245, 245, 247, 0.88);
          font-size: 12.5px;
          font-weight: 650;
          cursor: pointer;
        }
        .ys-cat-chip.active,
        .ys-cat-chip:hover {
          background: #0071e3;
          border-color: #64d2ff;
          color: #ffffff;
        }

        /* Reproductor arriba estilo YouTube (flujo normal, no fijo) */
        .ys-preview-card {
          position: relative;
          z-index: 10;
          scroll-margin-top: 72px;
          border-radius: 20px;
          overflow: visible;
          background: rgba(14, 17, 24, 0.94);
          backdrop-filter: saturate(160%) blur(18px);
          -webkit-backdrop-filter: saturate(160%) blur(18px);
          border: 1.5px solid rgba(255, 255, 255, 0.22);
          box-shadow: 0 22px 58px rgba(0, 0, 0, 0.52);
        }
        .ys-preview-video-wrap {
          position: relative;
          width: 100%;
          aspect-ratio: 16 / 9;
          max-height: 620px;
          background: #000000;
          border-radius: 18px 18px 0 0;
          overflow: hidden;
        }
        .ys-preview-loading-poster {
          position: absolute;
          inset: 0;
          z-index: 3;
          pointer-events: none;
          display: flex;
          align-items: center;
          justify-content: center;
          background: #05070c;
        }
        .ys-preview-loading-poster img {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          object-fit: cover;
          opacity: 0.48;
          filter: blur(2px) scale(1.03);
        }
        .ys-preview-loading-pill {
          position: relative;
          z-index: 2;
          display: inline-flex;
          align-items: center;
          gap: 7px;
          padding: 7px 14px;
          border-radius: 999px;
          background: rgba(12, 16, 24, 0.85);
          border: 1px solid rgba(255, 255, 255, 0.22);
          color: #f5f5f7;
          font-size: 12px;
          font-weight: 650;
          backdrop-filter: blur(10px);
        }
        .ys-preview-smartbar {
          padding: 0 12px 10px;
        }
        /* ESTILOS EXACTOS DE LA BARRA DE REPRODUCTOR Y SMARTBAR DE MITV */
        .mitv-pill-btn {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 7px 12px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.32);
          background: rgba(255, 255, 255, 0.14);
          color: #ffffff;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
        }
        .mitv-pill-btn:hover {
          background: rgba(255, 255, 255, 0.24);
        }
        .mitv-pill-btn.active-like {
          background: rgba(255, 55, 95, 0.24);
          border-color: rgba(255, 100, 130, 0.65);
          color: #ffd6de;
        }
        .mitv-pill-btn.active-follow {
          background: rgba(10, 132, 255, 0.28);
          border-color: rgba(100, 210, 255, 0.62);
          color: #d9f3ff;
        }
        .mitv-ctrl-btn {
          width: 34px;
          height: 34px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.28);
          background: rgba(255, 255, 255, 0.12);
          color: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
        }
        .mitv-ctrl-btn:hover,
        .mitv-ctrl-btn.active {
          background: rgba(10, 132, 255, 0.34);
          border-color: rgba(100, 210, 255, 0.72);
        }
        .mitv-popover-anchor {
          position: relative;
          display: inline-flex;
        }
        .mitv-vol-popover {
          position: absolute;
          bottom: calc(100% + 8px);
          right: 0;
          z-index: 80;
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 8px 12px;
          border-radius: 999px;
          background: rgba(18, 22, 32, 0.96);
          border: 1px solid rgba(255, 255, 255, 0.24);
          box-shadow: 0 14px 36px rgba(0, 0, 0, 0.55);
        }
        .mitv-vol-btn {
          width: 24px;
          height: 24px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          background: rgba(255, 255, 255, 0.1);
          color: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          font-weight: 700;
        }
        .mitv-vol-slider {
          width: 86px;
          accent-color: #64d2ff;
        }
        .mitv-vol-pct {
          font-size: 11px;
          font-weight: 700;
          color: #c8e9ff;
          min-width: 32px;
          text-align: right;
        }
        .mitv-cast-popover {
          position: absolute;
          bottom: calc(100% + 8px);
          right: 0;
          z-index: 80;
          width: 264px;
          padding: 12px;
          border-radius: 16px;
          background: rgba(18, 22, 32, 0.97);
          border: 1px solid rgba(255, 255, 255, 0.24);
          box-shadow: 0 18px 46px rgba(0, 0, 0, 0.62);
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .mitv-cast-head {
          font-size: 12px;
          font-weight: 750;
          color: #ffffff;
        }
        .mitv-ch-option {
          display: flex;
          align-items: center;
          gap: 8px;
          width: 100%;
          padding: 8px 10px;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.08);
          color: #ffffff;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          text-align: left;
        }
        .mitv-ch-option:hover {
          background: rgba(255, 255, 255, 0.16);
        }
        .mitv-cast-divider {
          height: 1px;
          background: rgba(255, 255, 255, 0.12);
        }
        .mitv-cast-code-form {
          display: flex;
          gap: 6px;
        }
        .mitv-cast-code-form input {
          flex: 1;
          min-width: 0;
          padding: 7px 10px;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          background: rgba(255, 255, 255, 0.08);
          color: #ffffff;
          font-size: 12px;
        }
        .mitv-cast-connect-btn {
          padding: 7px 11px;
          border-radius: 10px;
          border: none;
          background: #0071e3;
          color: #ffffff;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
        }
        .mitv-smartbar-slot {
          padding: 0 14px 14px;
        }
        .mitv-smartbar-slot .bv-root {
          background: rgba(255, 255, 255, 0.1);
          backdrop-filter: none;
          -webkit-backdrop-filter: none;
          border: 1px solid rgba(255, 255, 255, 0.2);
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 8px 24px rgba(0, 0, 0, 0.18);
          color: #f5f5f7;
        }
        .mitv-smartbar-slot .bv-compact-btn,
        .mitv-smartbar-slot .bv-more-btn,
        .mitv-smartbar-slot .bv-native-ctrl-btn,
        .mitv-smartbar-slot .bv-step-btn,
        .mitv-smartbar-slot .bv-icon-btn,
        .mitv-smartbar-slot .bv-moment-chip,
        .mitv-smartbar-slot .bv-saved-toggle-btn,
        .mitv-smartbar-slot .bv-save-moment-btn,
        .mitv-smartbar-slot .bv-follow-btn {
          background: rgba(255, 255, 255, 0.14);
          border: 1px solid rgba(255, 255, 255, 0.24);
          color: #f5f5f7;
        }
        .mitv-smartbar-slot .bv-compact-btn:hover,
        .mitv-smartbar-slot .bv-more-btn:hover,
        .mitv-smartbar-slot .bv-native-ctrl-btn:hover,
        .mitv-smartbar-slot .bv-step-btn:hover:not(:disabled),
        .mitv-smartbar-slot .bv-icon-btn:hover,
        .mitv-smartbar-slot .bv-moment-chip:hover,
        .mitv-smartbar-slot .bv-saved-toggle-btn:hover,
        .mitv-smartbar-slot .bv-save-moment-btn:hover,
        .mitv-smartbar-slot .bv-follow-btn:hover {
          background: rgba(255, 255, 255, 0.24);
          border-color: rgba(255, 255, 255, 0.42);
          color: #ffffff;
        }
        .mitv-smartbar-slot .bv-compact-btn.active,
        .mitv-smartbar-slot .bv-more-btn.active,
        .mitv-smartbar-slot .bv-saved-toggle-btn.open {
          background: rgba(255, 255, 255, 0.92);
          border-color: #ffffff;
          color: #1d1d1f;
        }
        .mitv-smartbar-slot .bv-compact-btn.accent {
          background: rgba(10, 132, 255, 0.24);
          border-color: rgba(100, 210, 255, 0.45);
          color: #d9f3ff;
        }
        .mitv-smartbar-slot .bv-compact-btn.primary {
          background: #0071e3;
          border-color: rgba(255, 255, 255, 0.25);
          color: #ffffff;
        }
        .mitv-smartbar-slot .bv-native-scrub-row {
          border-bottom-color: rgba(255, 255, 255, 0.14);
        }
        .mitv-smartbar-slot .bv-mono-time,
        .mitv-smartbar-slot .bv-tl-time,
        .mitv-smartbar-slot .bv-signal-line strong,
        .mitv-smartbar-slot .bv-saved-meta strong,
        .mitv-smartbar-slot .bv-saved-drawer-head {
          color: #ffffff;
        }
        .ys-you4-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          grid-template-rows: repeat(2, minmax(0, 1fr));
          gap: 4px;
          padding: 4px;
          width: 100%;
          aspect-ratio: 16 / 9;
          background: #05070a;
          border-radius: 18px 18px 0 0;
          overflow: hidden;
          box-sizing: border-box;
        }
        .ys-you4-cell {
          position: relative;
          width: 100%;
          height: 100%;
          min-height: 0;
          border-radius: 10px;
          overflow: hidden;
          background: #0d1016;
          border: 2px solid rgba(255, 255, 255, 0.12);
          box-sizing: border-box;
        }
        .ys-you4-cell.active-audio {
          border-color: #64d2ff;
          box-shadow: inset 0 0 0 1px rgba(100, 210, 255, 0.45), 0 0 16px rgba(10, 132, 255, 0.35);
        }
        .ys-you4-cell iframe {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          border: 0;
          display: block;
        }
        .ys-you4-audio-pill {
          position: absolute;
          left: 8px;
          bottom: 8px;
          z-index: 4;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 4px 9px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.28);
          background: rgba(10, 14, 22, 0.82);
          color: #ffffff;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
        }
        .ys-you4-cell.active-audio .ys-you4-audio-pill {
          background: #0071e3;
          border-color: #64d2ff;
        }
        .ys-cast-toast {
          padding: 7px 14px;
          background: rgba(0, 113, 227, 0.24);
          border-top: 1px solid rgba(100, 210, 255, 0.35);
          color: #d8f3ff;
          font-size: 12px;
          font-weight: 650;
          text-align: center;
        }
        .ys-preview-video-wrap iframe {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          border: 0;
        }
        .ys-preview-bar {
          display: flex;
          flex-direction: column;
          align-items: stretch;
          gap: 6px;
          padding: 10px 12px 6px;
        }
        .ys-top-icon-btn {
          width: 28px;
          height: 28px;
          padding: 0;
          flex-shrink: 0;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.22);
          background: rgba(255, 255, 255, 0.12);
          color: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: background 0.15s ease, color 0.15s ease, transform 0.12s ease;
        }
        .ys-top-icon-btn:active {
          transform: scale(0.92);
        }
        .ys-top-icon-btn.has-count {
          width: auto;
          padding: 0 9px;
          gap: 4px;
        }
        .ys-top-icon-btn.is-liked {
          color: #ff375f;
          background: rgba(255, 55, 95, 0.22);
          border-color: rgba(255, 55, 95, 0.55);
        }
        .ys-top-icon-btn.is-subbed {
          color: #64d2ff;
          background: rgba(10, 132, 255, 0.26);
          border-color: rgba(100, 210, 255, 0.55);
        }
        body.mitv-is-fullscreen .ymtb-bar,
        body.mitv-is-fullscreen .ys-topbar {
          display: none !important;
        }
        .ys-preview-meta {
          min-width: 0;
          flex: 1;
        }
        .ys-preview-meta h3 {
          margin: 0 0 2px;
          font-size: 14.5px;
          color: #ffffff;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ys-preview-meta span {
          font-size: 12.5px;
          color: rgba(245, 245, 247, 0.72);
        }
        .ys-preview-actions {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .ys-loading,
        .ys-empty {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 10px;
          padding: 46px 20px;
          color: rgba(245, 245, 247, 0.78);
          text-align: center;
        }
        .ys-spin {
          animation: ysSpin 0.9s linear infinite;
          color: #64d2ff;
        }
        @keyframes ysSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }

        .ys-results-head {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          margin-bottom: 14px;
        }
        .ys-results-head h2 {
          margin: 0;
          font-size: 18px;
          color: #ffffff;
        }
        .ys-latency-badge {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 4px 10px;
          border-radius: 999px;
          background: rgba(100, 210, 255, 0.16);
          border: 1px solid rgba(100, 210, 255, 0.36);
          color: #9ce4ff;
          font-size: 11.5px;
          font-weight: 700;
        }

        .ys-grid.mode-cinema {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 2px;
          background: #05070e;
        }
        @media (max-width: 960px) {
          .ys-grid.mode-cinema {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 2px;
          }
        }
        @media (max-width: 600px) {
          .ys-grid.mode-cinema {
            grid-template-columns: 1fr;
            gap: 2px;
            margin-left: -14px;
            margin-right: -14px;
            width: calc(100% + 28px);
          }
        }
        .ys-grid.mode-capsule {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(420px, 1fr));
          gap: 2px;
        }
        .ys-card {
          position: relative;
          display: flex;
          transition: border-color 0.18s ease, background 0.18s ease, box-shadow 0.18s ease;
        }
        .ys-card.is-cinema {
          flex-direction: column;
          border-radius: 0;
          background: rgba(10, 14, 24, 0.72);
          border: 0;
          box-shadow: none;
          overflow: visible;
          gap: 0;
        }
        .ys-card.is-cinema:hover {
          z-index: 2;
          box-shadow: inset 0 0 0 1px rgba(100, 210, 255, 0.42);
        }
        .ys-card.is-cinema.is-playing {
          z-index: 3;
          box-shadow: inset 0 0 0 2px #64d2ff;
        }
        .ys-card.is-cinema .ys-media-shell {
          border-radius: 0;
          border: none;
          box-shadow: none;
          overflow: hidden;
        }
        .ys-card.is-cinema .ys-thumb-btn {
          border-radius: 0;
        }
        .ys-card.is-cinema .ys-card-body {
          align-items: center;
          text-align: center;
          padding: 11px 14px 12px;
          gap: 4px;
          background: rgba(12, 16, 26, 0.86);
          backdrop-filter: blur(18px) saturate(150%);
          -webkit-backdrop-filter: blur(18px) saturate(150%);
          border-top: 1px solid rgba(255, 255, 255, 0.08);
          cursor: pointer;
          transition: background 0.16s ease;
        }
        .ys-card.is-cinema:hover .ys-card-body {
          background: rgba(255, 255, 255, 0.09);
        }
        .ys-card.is-cinema .ys-card-title {
          font-size: 12.5px;
          font-weight: 500;
          letter-spacing: 0.03em;
          color: rgba(248, 250, 252, 0.92);
          text-align: center;
          line-height: 1.38;
        }
        .ys-card.is-cinema .ys-card-origin-row {
          justify-content: center;
        }
        .ys-card.is-cinema .ys-card-channel {
          font-size: 11px;
          color: rgba(203, 213, 225, 0.62);
          letter-spacing: 0.02em;
        }
        .ys-card.is-cinema .ys-duration {
          opacity: 0;
          transition: opacity 0.18s ease;
        }
        .ys-card.is-cinema:hover .ys-duration {
          opacity: 1;
        }
        .ys-gal-action-bar {
          margin-top: 6px;
          width: 100%;
          display: grid;
          grid-template-columns: 1fr auto 1fr;
          align-items: center;
          gap: 8px;
          opacity: 0.88;
          transition: opacity 0.16s ease;
        }
        .ys-gal-center-signal {
          justify-self: center;
        }
        .ys-gal-more-wrap {
          position: relative;
          justify-self: end;
        }
        .ys-gal-menu-pop.is-right-up {
          top: auto;
          left: auto;
          right: 0;
          bottom: 34px;
        }
        .ys-card.is-cinema:hover .ys-gal-action-bar {
          opacity: 1;
        }
        .ys-gal-menu-root {
          position: absolute;
          top: 8px;
          left: 8px;
          z-index: 15;
        }
        .ys-gal-menu-trigger {
          width: 26px;
          height: 26px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.44);
          background: rgba(255, 255, 255, 0.2);
          backdrop-filter: blur(14px) saturate(165%);
          -webkit-backdrop-filter: blur(14px) saturate(165%);
          color: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          padding: 0;
          cursor: pointer;
          opacity: 0.72;
          box-shadow: 0 3px 10px rgba(0, 0, 0, 0.32), inset 0 1px 1px rgba(255, 255, 255, 0.45);
          transition: opacity 0.15s ease, transform 0.15s ease, background 0.15s ease;
        }
        .ys-card.is-cinema:hover .ys-gal-menu-trigger,
        .ys-gal-menu-trigger.is-open {
          opacity: 1;
          background: rgba(255, 255, 255, 0.32);
        }
        .ys-gal-menu-pop {
          position: absolute;
          top: 32px;
          left: 0;
          min-width: 174px;
          padding: 5px;
          border-radius: 13px;
          border: 1px solid rgba(255, 255, 255, 0.18);
          background: rgba(10, 14, 24, 0.94);
          backdrop-filter: blur(18px);
          -webkit-backdrop-filter: blur(18px);
          box-shadow: 0 14px 32px rgba(0, 0, 0, 0.65);
          display: flex;
          flex-direction: column;
          gap: 2px;
          z-index: 40;
        }
        .ys-gal-menu-item {
          width: 100%;
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 7px 9px;
          border-radius: 8px;
          border: none;
          background: transparent;
          color: #f1f5f9;
          font-size: 12px;
          font-weight: 600;
          text-align: left;
          cursor: pointer;
        }
        .ys-gal-menu-item:hover {
          background: rgba(255, 255, 255, 0.12);
        }
        .ys-gal-menu-item.is-muted {
          color: rgba(203, 213, 225, 0.72);
        }

        .ys-card.is-capsule {
          flex-direction: row;
          align-items: center;
          gap: 13px;
          padding: 10px 12px;
          border-radius: 18px;
          background: rgba(255, 255, 255, 0.065);
          border: 1px solid rgba(255, 255, 255, 0.14);
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
        }
        .ys-card.is-capsule:hover {
          background: rgba(255, 255, 255, 0.11);
          border-color: rgba(100, 210, 255, 0.45);
        }
        .ys-card.is-capsule.is-playing {
          background: rgba(0, 113, 227, 0.14);
          border-color: #64d2ff;
          box-shadow: 0 8px 24px rgba(0, 113, 227, 0.24);
        }

        .ys-media-shell {
          position: relative;
          border-radius: 18px;
          overflow: hidden;
          background: #0c0e14;
          border: 1px solid rgba(255, 255, 255, 0.14);
          box-shadow: 0 10px 26px rgba(0, 0, 0, 0.26);
          transition: box-shadow 0.2s ease, border-color 0.2s ease;
        }
        .ys-card.is-cinema:hover .ys-media-shell {
          border-color: rgba(100, 210, 255, 0.55);
          box-shadow: 0 14px 32px rgba(0, 0, 0, 0.38);
        }
        .ys-card.is-capsule .ys-media-shell {
          width: 122px;
          height: 72px;
          border-radius: 999px;
          flex-shrink: 0;
        }
        .ys-card.is-capsule.is-playing .ys-media-shell {
          box-shadow: 0 0 0 2.5px #2563eb, 0 0 16px rgba(37, 99, 235, 0.45);
        }

        .ys-thumb-btn {
          position: relative;
          display: block;
          width: 100%;
          aspect-ratio: 16 / 9;
          padding: 0;
          border: none;
          background: #0c0e14;
          cursor: pointer;
          overflow: hidden;
        }
        .ys-card.is-capsule .ys-thumb-btn {
          height: 100%;
          aspect-ratio: auto;
        }
        .ys-thumb-btn img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
          transition: transform 0.28s ease;
        }
        .ys-card:hover .ys-thumb-btn img {
          transform: scale(1.03);
        }
        .ys-hover-preview-iframe {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          border: 0;
          pointer-events: none;
          z-index: 2;
        }
        .ys-live-pill {
          position: absolute;
          left: 8px;
          top: 8px;
          z-index: 4;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 3px 8px;
          border-radius: 999px;
          background: rgba(0, 113, 227, 0.88);
          color: #ffffff;
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 0.04em;
          text-transform: uppercase;
        }
        .ys-live-dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: #9ce4ff;
        }
        .ys-duration {
          position: absolute;
          left: 8px;
          bottom: 8px;
          z-index: 4;
          padding: 2px 7px;
          border-radius: 7px;
          background: rgba(8, 10, 16, 0.78);
          backdrop-filter: blur(8px);
          color: #ffffff;
          font-size: 11px;
          font-weight: 700;
          font-variant-numeric: tabular-nums;
        }
        .ys-metallic-play {
          position: absolute;
          right: 9px;
          bottom: 9px;
          z-index: 5;
          width: 30px;
          height: 30px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          opacity: 0.78;
          filter: drop-shadow(0 2px 6px rgba(0, 0, 0, 0.55));
          pointer-events: none;
          transition: opacity 0.18s ease, transform 0.18s ease;
        }
        .ys-card:hover .ys-metallic-play,
        .ys-thumb-btn:active .ys-metallic-play {
          opacity: 0.98;
          transform: scale(1.06);
        }

        .ys-provider-badge {
          position: absolute;
          top: 8px;
          left: 8px;
          z-index: 4;
          padding: 2px 8px;
          border-radius: 999px;
          background: rgba(10, 14, 24, 0.82);
          border: 1px solid rgba(100, 210, 255, 0.45);
          color: #64d2ff;
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 0.03em;
        }
        .ys-float-dock {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          margin-top: 6px;
          padding-top: 6px;
          border-top: 1px solid rgba(255, 255, 255, 0.08);
        }
        .ys-dock-platform {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 3px 9px;
          border-radius: 999px;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.01em;
          white-space: nowrap;
        }
        .ys-dock-platform-dot {
          width: 6px;
          height: 6px;
          border-radius: 999px;
          background: currentColor;
        }
        .ys-dock-platform--youtube {
          background: rgba(255, 59, 48, 0.16);
          border: 1px solid rgba(255, 69, 58, 0.36);
          color: #ff6961;
        }
        .ys-dock-platform--dailymotion {
          background: rgba(56, 189, 248, 0.16);
          border: 1px solid rgba(56, 189, 248, 0.4);
          color: #7dd3fc;
        }
        .ys-dock-platform--vimeo {
          background: rgba(34, 211, 238, 0.16);
          border: 1px solid rgba(34, 211, 238, 0.4);
          color: #67e8f9;
        }
        .ys-dock-platform--peertube {
          background: rgba(251, 146, 60, 0.16);
          border: 1px solid rgba(251, 146, 60, 0.42);
          color: #fdba74;
        }
        .ys-dock-platform--archive {
          background: rgba(250, 204, 21, 0.16);
          border: 1px solid rgba(250, 204, 21, 0.42);
          color: #fde047;
        }
        .ys-dock-platform--odysee {
          background: rgba(168, 85, 247, 0.22);
          border: 1px solid rgba(192, 132, 252, 0.52);
          color: #d8b4fe;
        }
        .ys-dock-platform--twitch {
          background: rgba(16, 185, 129, 0.2);
          border: 1px solid rgba(52, 211, 153, 0.5);
          color: #6ee7b7;
        }
        .ys-dock-icons {
          display: inline-flex;
          align-items: center;
          gap: 5px;
        }
        .ys-dock-icon-btn {
          width: 28px;
          height: 28px;
          padding: 0;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.08);
          color: rgba(255, 255, 255, 0.88);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: background 0.15s ease, color 0.15s ease, transform 0.12s ease;
        }
        .ys-dock-icon-btn:hover {
          background: rgba(255, 255, 255, 0.18);
          color: #ffffff;
        }
        .ys-dock-icon-btn:active {
          transform: scale(0.92);
        }
        .ys-dock-icon-btn.liked {
          background: rgba(255, 69, 58, 0.2);
          border-color: rgba(255, 69, 58, 0.48);
          color: #ff453a;
        }
        .ys-dock-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 4px;
          padding: 5px 9px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.1);
          color: #f5f5f7;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
          white-space: nowrap;
          transition: background 0.14s ease, border-color 0.14s ease;
        }
        .ys-dock-btn:hover {
          background: rgba(255, 255, 255, 0.22);
          border-color: rgba(255, 255, 255, 0.36);
        }
        .ys-dock-btn.primary {
          background: #0071e3;
          border-color: rgba(100, 210, 255, 0.55);
          color: #ffffff;
        }
        .ys-dock-btn.primary:hover {
          background: #0a84ff;
        }
        .ys-dock-btn.liked {
          background: rgba(255, 69, 58, 0.18);
          border-color: rgba(255, 69, 58, 0.45);
        }

        .ys-card-body {
          display: flex;
          flex-direction: column;
          gap: 5px;
          min-width: 0;
          flex: 1;
        }
        .ys-card.is-cinema .ys-card-body {
          padding: 0 4px 2px;
        }
        .ys-capsule-top-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }
        .ys-capsule-state {
          font-size: 11px;
          font-weight: 700;
          color: rgba(245, 245, 247, 0.65);
          font-variant-numeric: tabular-nums;
        }
        .ys-capsule-state.live {
          color: #64d2ff;
        }
        .ys-capsule-mini-actions {
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }
        .ys-card-title {
          margin: 0;
          font-size: 14px;
          font-weight: 700;
          line-height: 1.32;
          color: #ffffff;
          cursor: pointer;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
        .ys-card-origin-row {
          display: flex;
          align-items: center;
          gap: 6px;
          min-width: 0;
        }
        .ys-ch-avatar {
          width: 20px;
          height: 20px;
          border-radius: 50%;
          background: linear-gradient(135deg, rgba(100, 210, 255, 0.3), rgba(0, 113, 227, 0.45));
          border: 1px solid rgba(255, 255, 255, 0.24);
          color: #ffffff;
          font-size: 10px;
          font-weight: 800;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .ys-card-channel {
          margin: 0;
          font-size: 12px;
          font-weight: 600;
          color: rgba(245, 245, 247, 0.78);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          max-width: 56%;
        }
        .ys-card-meta-inline {
          font-size: 11.5px;
          color: rgba(245, 245, 247, 0.56);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          font-variant-numeric: tabular-nums;
        }
        @media (max-width: 640px) {
          .ys-grid.mode-capsule {
            grid-template-columns: 1fr;
          }
          .ys-card.is-capsule .ys-media-shell {
            width: 108px;
            height: 66px;
          }
        }
          font-weight: 650;
          cursor: pointer;
        }
        .ys-btn-secondary:hover {
          background: rgba(255, 255, 255, 0.18);
        }
        .ys-btn-ghost {
          width: 32px;
          height: 32px;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.06);
          color: #c8e9ff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
        }
        .ys-btn-ghost:hover {
          background: rgba(255, 255, 255, 0.16);
        }

        .ys-idle-box {
          margin-top: 14px;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 16px;
        }
        .ys-idle-title {
          font-size: 13.5px;
          color: rgba(245, 245, 247, 0.72);
          text-align: center;
        }
        .ys-suggest-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
          gap: 10px;
          width: 100%;
          max-width: 780px;
        }
        .ys-suggest-card {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 14px 16px;
          border-radius: 16px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.07);
          color: #ffffff;
          font-size: 13.5px;
          font-weight: 650;
          cursor: pointer;
          transition: transform 0.15s ease, border-color 0.15s ease;
        }
        .ys-suggest-card:hover {
          transform: translateY(-2px);
          border-color: rgba(100, 210, 255, 0.55);
          background: rgba(255, 255, 255, 0.13);
        }

        @media (max-width: 820px) {
          .ys-topbar {
            padding: 10px 14px;
          }
          .ys-nav {
            display: none;
          }
          .ys-main {
            padding: 18px 14px 0;
          }
        }
        .ys-dock-btn.primary.in-tv,
        .ys-dock-icon-btn.in-tv {
          background: rgba(16, 185, 129, 0.24) !important;
          border-color: rgba(52, 211, 153, 0.65) !important;
          color: #a7f3d0 !important;
        }
        /* --- Bandeja flotante de TV (ícono TV + contador 1, 2, 3...) --- */
        .ys-tv-toast {
          position: fixed;
          bottom: 24px;
          left: 50%;
          transform: translateX(-50%);
          z-index: 140;
          display: inline-flex;
          align-items: center;
          gap: 10px;
          padding: 10px 14px;
          border-radius: 999px;
          background: rgba(14, 24, 38, 0.94);
          border: 1px solid rgba(52, 211, 153, 0.55);
          color: #ecfdf5;
          font-size: 12.5px;
          font-weight: 700;
          box-shadow: 0 16px 38px rgba(0, 0, 0, 0.55);
          backdrop-filter: blur(18px);
        }
        .ys-tv-toast button {
          border: 0;
          background: rgba(10, 132, 255, 0.3);
          color: #7dd3fc;
          padding: 4px 10px;
          border-radius: 999px;
          font-size: 11.5px;
          font-weight: 800;
          cursor: pointer;
        }
        /* --- Ícono TV en barra superior de Buscar (estilo supermercado) --- */
        .ys-topbar-tv-btn {
          position: relative;
          width: 36px;
          height: 36px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          background: rgba(255, 255, 255, 0.08);
          color: rgba(245, 245, 247, 0.9);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
          transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
        }
        .ys-topbar-tv-btn:hover,
        .ys-topbar-tv-btn.is-open {
          background: rgba(10, 132, 255, 0.28);
          border-color: rgba(100, 210, 255, 0.65);
          color: #ffffff;
        }
        .ys-topbar-tv-btn.has-items {
          background: rgba(10, 132, 255, 0.24);
          border-color: rgba(100, 210, 255, 0.58);
          color: #ffffff;
        }
        .ys-mobile-only-tv {
          display: none;
        }
        @media (max-width: 768px) {
          .ys-mobile-only-tv {
            display: inline-flex;
          }
        }
        .ys-tv-tray-top-popover {
          position: fixed;
          top: 62px;
          right: 18px;
          z-index: 160;
          max-width: calc(100vw - 24px);
        }
        @media (max-width: 768px) {
          .ys-tv-tray-top-popover {
            top: 112px;
            right: 12px;
          }
        }
        .ys-tv-tray-empty {
          font-size: 12px;
          line-height: 1.45;
          color: rgba(226, 232, 240, 0.78);
          background: rgba(255, 255, 255, 0.05);
          border: 1px dashed rgba(255, 255, 255, 0.18);
          border-radius: 12px;
          padding: 12px;
        }
        .ys-tv-tray-count {
          position: absolute;
          top: -4px;
          right: -5px;
          min-width: 18px;
          height: 18px;
          padding: 0 5px;
          border-radius: 999px;
          background: #22c55e;
          color: #052e16;
          font-style: normal;
          font-size: 10.5px;
          font-weight: 900;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border: 2px solid #0b101c;
        }
        .ys-tv-tray-drawer {
          width: 350px;
          max-width: calc(100vw - 24px);
          padding: 14px;
          border-radius: 20px;
          border: 1px solid rgba(255, 255, 255, 0.22);
          background: linear-gradient(155deg, rgba(22, 28, 44, 0.95), rgba(10, 14, 24, 0.98));
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.22),
            0 24px 54px rgba(0, 0, 0, 0.65);
          backdrop-filter: blur(26px);
          -webkit-backdrop-filter: blur(26px);
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .ys-tv-tray-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }
        .ys-tv-tray-head-title {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          font-size: 13px;
          color: #ffffff;
        }
        .ys-tv-tray-clear {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          border: 0;
          background: transparent;
          color: #fca5a5;
          font-size: 11.5px;
          font-weight: 700;
          cursor: pointer;
        }
        .ys-tv-tray-name {
          height: 36px;
          padding: 0 11px;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          background: rgba(255, 255, 255, 0.08);
          color: #ffffff;
          font-size: 12.5px;
          outline: none;
        }
        .ys-tv-tray-name:focus {
          border-color: #64d2ff;
        }
        .ys-tv-tray-list {
          max-height: 220px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .ys-tv-tray-row {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 6px 8px;
          border-radius: 10px;
          background: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(255, 255, 255, 0.1);
        }
        .ys-tv-tray-idx {
          font-size: 11px;
          font-weight: 800;
          color: #7dd3fc;
          width: 14px;
          text-align: center;
          flex-shrink: 0;
        }
        .ys-tv-tray-row img {
          width: 48px;
          height: 27px;
          border-radius: 6px;
          object-fit: cover;
          flex-shrink: 0;
        }
        .ys-tv-tray-row-txt {
          min-width: 0;
          flex: 1;
          display: flex;
          flex-direction: column;
          gap: 1px;
        }
        .ys-tv-tray-row-txt strong {
          font-size: 11.5px;
          font-weight: 700;
          color: #ffffff;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ys-tv-tray-row-txt span {
          font-size: 10px;
          color: rgba(226, 232, 240, 0.7);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ys-tv-tray-rm {
          border: 0;
          background: transparent;
          color: rgba(255, 255, 255, 0.65);
          cursor: pointer;
          padding: 4px;
          display: inline-flex;
        }
        .ys-tv-tray-rm:hover {
          color: #ff453a;
        }
        .ys-tv-tray-actions {
          display: grid;
          grid-template-columns: 1.25fr 1fr;
          gap: 8px;
        }
        .ys-tv-tray-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          padding: 9px 10px;
          border-radius: 11px;
          font-size: 12px;
          font-weight: 760;
          cursor: pointer;
        }
        .ys-tv-tray-btn.save {
          background: rgba(16, 185, 129, 0.22);
          border: 1px solid rgba(52, 211, 153, 0.55);
          color: #a7f3d0;
        }
        .ys-tv-tray-btn.save:hover {
          background: rgba(16, 185, 129, 0.34);
          color: #ffffff;
        }
        .ys-tv-tray-btn.play {
          background: linear-gradient(135deg, #0071e3, #0a84ff);
          border: 1px solid #64d2ff;
          color: #ffffff;
        }
        /* --- Portal del Creador en Buscar (atribución YouTube + señales relacionadas) --- */
        .ys-creator-portal-card {
          display: flex;
          flex-direction: column;
          gap: 10px;
          padding: 12px 14px;
          margin-bottom: 14px;
          border-radius: 18px;
          background: rgba(16, 22, 36, 0.78);
          border: 1px solid rgba(125, 211, 252, 0.28);
          backdrop-filter: blur(18px);
          -webkit-backdrop-filter: blur(18px);
        }
        .ys-creator-portal-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          flex-wrap: wrap;
        }
        .ys-creator-portal-id {
          flex: 1;
          min-width: 180px;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .ys-creator-portal-row {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }
        .ys-creator-portal-row strong {
          font-size: 15.5px;
          font-weight: 780;
          color: #ffffff;
        }
        .ys-creator-origin-pill {
          font-size: 10.5px;
          font-weight: 760;
          padding: 2px 8px;
          border-radius: 999px;
          background: rgba(239, 68, 68, 0.22);
          border: 1px solid rgba(248, 113, 113, 0.55);
          color: #fecaca;
          white-space: nowrap;
        }
        .ys-creator-portal-sub {
          font-size: 11.5px;
          color: rgba(203, 213, 225, 0.76);
        }
        .ys-creator-portal-actions {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          flex-wrap: wrap;
        }
        .ys-cp-btn {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          height: 32px;
          padding: 0 12px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          background: rgba(255, 255, 255, 0.08);
          color: #ffffff;
          font-size: 11.8px;
          font-weight: 720;
          text-decoration: none;
          cursor: pointer;
        }
        .ys-cp-btn.primary {
          background: linear-gradient(135deg, #0071e3, #0a84ff);
          border-color: rgba(100, 210, 255, 0.65);
        }
        .ys-cp-btn.is-on {
          background: rgba(16, 185, 129, 0.22);
          border-color: rgba(52, 211, 153, 0.55);
          color: #a7f3d0;
        }
        .ys-cp-btn.yt {
          background: #ff0000;
          border-color: rgba(255, 120, 120, 0.5);
          color: #ffffff;
        }
        .ys-creator-portal-recs {
          display: flex;
          flex-direction: column;
          gap: 6px;
          padding-top: 8px;
          border-top: 1px solid rgba(255, 255, 255, 0.1);
        }
        .ys-creator-portal-recs > span {
          font-size: 11px;
          font-weight: 700;
          color: rgba(203, 213, 225, 0.78);
        }
        .ys-creator-portal-rec-chips {
          display: flex;
          gap: 6px;
          flex-wrap: wrap;
        }
        .ys-creator-portal-rec-chips button {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          height: 27px;
          padding: 0 10px;
          border-radius: 999px;
          border: 1px solid rgba(100, 210, 255, 0.35);
          background: rgba(10, 132, 255, 0.16);
          color: #e0f2fe;
          font-size: 11.2px;
          font-weight: 680;
          cursor: pointer;
        }
      `}</style>
    </div>
  );
}

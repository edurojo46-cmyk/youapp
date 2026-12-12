/**
 * ATLAS Curated Vault Launcher (0 IA · US$ 0)
 * Reconoce por voz/texto cualquier Bóveda Curada de YOUAPP (Diamante, Platino, Oro, Joyas,
 * Cine Diamante/Oro, Documentales, Cumbia Santafesina/Villera/Colombiana/Chicha, Cuarteto, Trap, Rap, Urbano)
 * y arma una Onda 100 % fresca con ventana aleatoria, ley de 3 días sin repetir y cero duplicados.
 */
import { supabaseAnonKey, supabaseUrl } from '../supabase';
import { applyDjRegulationToScheduleBlocks } from './atlasEditorialRanker';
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
    return { id: 'diamante', label: 'Música Diamante', tag: 'indice:diamante', maxOffset: 3200, isMusic: true };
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

export async function buildCuratedVaultSignal(vault: CuratedVaultSpec): Promise<CustomSignal | null> {
  // Sincronizar historial de 3 días en segundo plano sin frenar el arranque de la Onda
  void syncTodayServedMusicFromCloud().catch(() => undefined);
  const served3d = getTodayServedMusicState();

  const base = String(supabaseUrl || '').trim().replace(/\/+$/, '');
  if (!base || !supabaseAnonKey) return null;

  const encTag = encodeURIComponent(
    vault.id === 'diamante' ? `{${vault.tag},joya-oculta}` : `{${vault.tag}}`
  );
  const durFilter = vault.minDurSec
    ? `&duration_seconds=gte.${vault.minDurSec}`
    : vault.isMusic
      ? '&duration_seconds=gte.90&duration_seconds=lte.660'
      : '';
  const targetLen = 12;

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
    // Aplicar Reglamento DJ V1 completo (Apertura #1 VEVO/Oficial + 4 consagrados + Alta Calidad + Cierre #12 + Ley 13/14)
    schedule = applyDjRegulationToScheduleBlocks(schedule, {
      explicitTopic: `${vault.id} ${vault.label}`,
      targetCount: targetLen
    });
    // Registrar solo los 12 temas finalmente emitidos en el tracker de 3 días sin repetir
    recordTodayServedTracks(
      schedule.map((blk) => ({
        videoId: String((blk.contentItem as any)?.providerId || blk.contentItem?.id || ''),
        title: String(blk.contentItem?.title || ''),
        channelTitle: String(blk.contentItem?.channelTitle || '')
      }))
    );
    schedule = await interleaveRepeaterPodcasts12x1(schedule, {
      signalName: vault.label,
      prompt: vault.label
    });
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

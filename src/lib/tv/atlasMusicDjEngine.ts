/**
 * ATLAS MUSIC DJ ENGINE V1 — Curador musical edad por edad (US$ 0)
 *
 * Basado en el efecto "reminiscence bump" (época dorada 14-25 años) + energía por hora del día:
 * - Regla 70/20/10: 70% himnos generacionales + 20% versiones en vivo/acústicas + 10% descubrimiento cercano.
 * - Máximo 1 tema por artista/canal por set y memoria persistente de los últimos 60 videos / 12 artistas.
 */

import {
  buildAtlasDraftSignal,
  convertAtlasDraftToCustomSignal,
  type AtlasDraftSignal
} from './atlasSignalBuilder';
import type { CustomSignal } from './signalTypes';
import type { PiperAgeRange, PiperGender } from '../audio/piperProfileConfig';

const DJ_SEEN_VIDEOS_KEY = 'youapp_dj_seen_videos_v1';
const DJ_SEEN_ARTISTS_KEY = 'youapp_dj_seen_artists_v1';

interface DjArtistSeed {
  artist: string;
  query: string;
  nightQuery?: string;
  vibe: 'anthem' | 'folk' | 'acoustic' | 'discovery';
  weightFem?: number;
  weightMasc?: number;
}

interface DjEraProfile {
  eraLabel: string;
  seeds: DjArtistSeed[];
}

const ERA_CATALOG: Record<string, DjEraProfile> = {
  mix: {
    eraLabel: 'Mezcla de Décadas · 80s, 90s y 2000s',
    seeds: [
      { artist: 'Clásicos de los 80', query: 'musica de los 80 clasicos rock pop en vivo', nightQuery: 'baladas clasicos de los 80 en vivo', vibe: 'anthem' },
      { artist: 'Clásicos de los 90', query: 'musica de los 90 rock clasicos exitos', nightQuery: 'clasicos lentos de los 90 en vivo', vibe: 'anthem' },
      { artist: 'Queen', query: 'Queen Bohemian Rhapsody Live Aid en vivo', nightQuery: 'Queen Love of My Life Somebody to Love en vivo', vibe: 'anthem' },
      { artist: "Guns N' Roses", query: 'Guns N Roses Sweet Child O Mine November Rain oficial', nightQuery: 'Guns N Roses Patience November Rain en vivo', vibe: 'anthem' },
      { artist: 'Los Redondos', query: 'Los Redondos Patricio Rey clasicos en vivo', vibe: 'anthem' },
      { artist: 'Mercedes Sosa', query: 'Mercedes Sosa Gracias a la Vida Todo Cambia en vivo', vibe: 'folk' },
      { artist: 'León Gieco', query: 'Leon Gieco Solo le pido a Dios clasicos en vivo', vibe: 'folk' },
      { artist: 'Soda Stereo', query: 'Soda Stereo clasicos 80s 90s en vivo', vibe: 'anthem' },
      { artist: 'Clásicos 2000s', query: 'musica de los 2000 rock pop clasicos exitos', vibe: 'discovery' },
      { artist: 'Charly García & Spinetta', query: 'Charly Garcia Spinetta rock nacional clasicos en vivo', vibe: 'acoustic' },
      { artist: 'Pink Floyd & Rolling Stones', query: 'Pink Floyd Rolling Stones clasicos 70s 80s live', vibe: 'acoustic' },
      { artist: 'Hits Actuales', query: 'Wos Babasonicos Coldplay recitales en vivo', vibe: 'discovery' }
    ]
  },
  '13-17': {
    eraLabel: 'Urbano & Pop Actual',
    seeds: [
      { artist: 'Wos', query: 'Wos en vivo recital oficial', vibe: 'anthem' },
      { artist: 'Trueno', query: 'Trueno en vivo sesion oficial', vibe: 'anthem' },
      { artist: 'Bizarrap', query: 'Bizarrap Music Sessions oficial', vibe: 'anthem' },
      { artist: 'Milo J', query: 'Milo J en vivo sesion acustica', vibe: 'acoustic' },
      { artist: 'María Becerra', query: 'Maria Becerra en vivo oficial', vibe: 'anthem', weightFem: 2 },
      { artist: 'Dillom', query: 'Dillom en vivo recital', vibe: 'discovery', weightMasc: 1.5 },
      { artist: 'Duki', query: 'Duki en vivo estadio oficial', vibe: 'anthem', weightMasc: 1.5 },
      { artist: 'Emilia', query: 'Emilia Mernes en vivo oficial', vibe: 'anthem', weightFem: 2 },
      { artist: 'Queen', query: 'Queen Bohemian Rhapsody clasico', vibe: 'discovery' }
    ]
  },
  '18-29': {
    eraLabel: 'Indie, Rock & Urbano 2010s-2020s',
    seeds: [
      { artist: 'Babasónicos', query: 'Babasonicos en vivo recital clasicos', vibe: 'anthem' },
      { artist: 'Wos', query: 'Wos en vivo recital oficial', vibe: 'anthem' },
      { artist: 'Conociendo Rusia', query: 'Conociendo Rusia en vivo sesion', vibe: 'acoustic' },
      { artist: 'Arctic Monkeys', query: 'Arctic Monkeys live concert classics', vibe: 'anthem' },
      { artist: 'Coldplay', query: 'Coldplay live concert River Plate classics', vibe: 'anthem' },
      { artist: 'La Vela Puerca', query: 'La Vela Puerca en vivo clasicos', vibe: 'anthem' },
      { artist: 'Miranda!', query: 'Miranda en vivo clasicos oficial', vibe: 'anthem', weightFem: 1.6 },
      { artist: 'Nathy Peluso', query: 'Nathy Peluso en vivo sesion oficial', vibe: 'discovery', weightFem: 1.6 },
      { artist: 'Soda Stereo', query: 'Soda Stereo De Musica Ligera en vivo', vibe: 'discovery' },
      { artist: 'Queen', query: 'Queen Live Aid clasicos en vivo', vibe: 'discovery' }
    ]
  },
  '30-44': {
    eraLabel: 'Clásicos 80s, 90s y 2000s',
    seeds: [
      { artist: 'Queen', query: 'Queen Bohemian Rhapsody Live Aid en vivo', nightQuery: 'Queen Love of My Life Somebody to Love en vivo', vibe: 'anthem' },
      { artist: "Guns N' Roses", query: 'Guns N Roses Sweet Child O Mine November Rain oficial', nightQuery: 'Guns N Roses Patience November Rain en vivo', vibe: 'anthem' },
      { artist: 'Los Redondos', query: 'Patricio Rey Los Redondos Ji Ji Ji clasicos en vivo', nightQuery: 'Patricio Rey Los Redondos Juguetes Perdidos en vivo', vibe: 'anthem' },
      { artist: 'Mercedes Sosa', query: 'Mercedes Sosa Gracias a la Vida Todo Cambia en vivo', nightQuery: 'Mercedes Sosa Alfonsina y el Mar en vivo', vibe: 'folk' },
      { artist: 'León Gieco', query: 'Leon Gieco Solo le pido a Dios clasicos en vivo', nightQuery: 'Leon Gieco En el pais de la libertad acustico en vivo', vibe: 'folk' },
      { artist: 'Soda Stereo', query: 'Soda Stereo clasicos en vivo River', nightQuery: 'Soda Stereo Te para tres Unplugged en vivo', vibe: 'anthem' },
      { artist: 'Charly García', query: 'Charly Garcia clasicos en vivo recital', nightQuery: 'Charly Garcia Seminare Unplugged en vivo', vibe: 'acoustic' },
      { artist: 'Divididos', query: 'Divididos clasicos en vivo recital', vibe: 'anthem', weightMasc: 1.4 },
      { artist: 'Fito Páez', query: 'Fito Paez El amor despues del amor en vivo', vibe: 'acoustic', weightFem: 1.4 },
      { artist: 'Nirvana', query: 'Nirvana Smells Like Teen Spirit Unplugged live', vibe: 'discovery' },
      { artist: 'Andrés Calamaro', query: 'Andres Calamaro Flaca Paloma en vivo', vibe: 'discovery' }
    ]
  },
  '45-59': {
    eraLabel: 'Época Dorada · Rock & Folklore Clásico',
    seeds: [
      { artist: 'Queen', query: 'Queen Bohemian Rhapsody Radio Ga Ga Live Aid en vivo', nightQuery: 'Queen Love of My Life Who Wants to Live Forever en vivo', vibe: 'anthem' },
      { artist: "Guns N' Roses", query: 'Guns N Roses Sweet Child O Mine Welcome to the Jungle en vivo', nightQuery: 'Guns N Roses November Rain Patience en vivo', vibe: 'anthem' },
      { artist: 'Los Redondos', query: 'Los Redondos Patricio Rey clasicos recital en vivo', nightQuery: 'Los Redondos Un poco de amor frances en vivo', vibe: 'anthem' },
      { artist: 'Mercedes Sosa', query: 'Mercedes Sosa Gracias a la Vida Todo Cambia en vivo', nightQuery: 'Mercedes Sosa Zamba para olvidar en vivo', vibe: 'folk' },
      { artist: 'León Gieco', query: 'Leon Gieco Solo le pido a Dios La Memoria en vivo', nightQuery: 'Leon Gieco Cinco siglos igual acustico en vivo', vibe: 'folk' },
      { artist: 'Pink Floyd', query: 'Pink Floyd Comfortably Numb Wish You Were Here live', vibe: 'acoustic' },
      { artist: 'Soda Stereo', query: 'Soda Stereo Persiana Americana en vivo', vibe: 'anthem' },
      { artist: 'Charly García', query: 'Charly Garcia Seru Giran clasicos en vivo', vibe: 'anthem' },
      { artist: 'Luis Alberto Spinetta', query: 'Spinetta Bajan Seguir viviendo sin tu amor en vivo', vibe: 'acoustic' },
      { artist: 'The Rolling Stones', query: 'Rolling Stones Satisfaction Angie live concert', vibe: 'discovery' },
      { artist: 'Creedence', query: 'Creedence Clearwater Revival Have You Ever Seen the Rain classic', vibe: 'discovery' },
      { artist: 'Joaquín Sabina', query: 'Joaquin Sabina Y nos dieron las diez en vivo', vibe: 'acoustic', weightFem: 1.5 }
    ]
  },
  '60+': {
    eraLabel: 'Clásicos Eternos · Tango, Folklore y Oro',
    seeds: [
      { artist: 'Mercedes Sosa', query: 'Mercedes Sosa Gracias a la Vida Todo Cambia en vivo', vibe: 'folk' },
      { artist: 'León Gieco', query: 'Leon Gieco Solo le pido a Dios clasicos en vivo', vibe: 'folk' },
      { artist: 'Astor Piazzolla', query: 'Astor Piazzolla Adios Nonino Libertango en vivo', vibe: 'acoustic' },
      { artist: 'Carlos Gardel', query: 'Carlos Gardel Por una cabeza El dia que me quieras', vibe: 'anthem' },
      { artist: 'Atahualpa Yupanqui', query: 'Atahualpa Yupanqui Los ejes de mi carreta en vivo', vibe: 'folk' },
      { artist: 'Los Chalchaleros', query: 'Los Chalchaleros Zamba de mi esperanza en vivo', vibe: 'folk' },
      { artist: 'Queen', query: 'Queen Love of My Life Bohemian Rhapsody en vivo', vibe: 'discovery' },
      { artist: 'The Beatles', query: 'The Beatles Let It Be Yesterday Hey Jude live', vibe: 'anthem' },
      { artist: 'Joan Manuel Serrat', query: 'Joan Manuel Serrat Mediterraneo Cantares en vivo', vibe: 'acoustic' },
      { artist: 'Frank Sinatra', query: 'Frank Sinatra My Way Fly Me to the Moon live', vibe: 'acoustic' }
    ]
  }
};

function getTimeMood(): { moodLabel: string; isNight: boolean; suffix: string } {
  const h = new Date().getHours();
  if (h >= 6 && h < 13) return { moodLabel: 'Mañana arriba', isNight: false, suffix: '' };
  if (h >= 13 && h < 20) return { moodLabel: 'Clásicos en vivo', isNight: false, suffix: '' };
  return { moodLabel: 'Sesión nocturna', isNight: true, suffix: ' acustico' };
}

function readLocalList(key: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function writeLocalList(key: string, items: string[], maxLen: number): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(items.slice(-maxLen)));
  } catch {
    // ignore storage quota errors
  }
}

function pickWeightedFreshSeeds(
  era: DjEraProfile,
  gender: PiperGender,
  count: number
): DjArtistSeed[] {
  const recentArtists = new Set(readLocalList(DJ_SEEN_ARTISTS_KEY));
  const fresh = era.seeds.filter((s) => !recentArtists.has(s.artist));
  const pool = fresh.length >= count ? [...fresh] : [...era.seeds];

  const scored = pool.map((s) => {
    const gBoost =
      gender === 'femenino'
        ? s.weightFem || 1
        : gender === 'masculino'
          ? s.weightMasc || 1
          : 1;
    const freshBoost = recentArtists.has(s.artist) ? 0.35 : 1.0;
    return { seed: s, score: Math.random() * gBoost * freshBoost };
  });
  scored.sort((a, b) => b.score - a.score);
  const picked = scored.slice(0, count).map((x) => x.seed);

  writeLocalList(
    DJ_SEEN_ARTISTS_KEY,
    [...readLocalList(DJ_SEEN_ARTISTS_KEY), ...picked.map((p) => p.artist)],
    10
  );
  return picked;
}

/** Devuelve una consulta musical fresca de DJ para un solo bloque (usado por Sorprendeme). */
export function pickDjMusicQueryForAge(
  ageRange: PiperAgeRange,
  gender: PiperGender
): { query: string; artist: string; eraLabel: string } {
  const era = (ageRange && ERA_CATALOG[ageRange]) || ERA_CATALOG.mix;
  const mood = getTimeMood();
  const [seed] = pickWeightedFreshSeeds(era, gender, 1);
  const query = mood.isNight && seed.nightQuery ? seed.nightQuery : seed.query;
  return { query, artist: seed.artist, eraLabel: era.eraLabel };
}

export interface AgeDjSignalResult {
  signal: CustomSignal;
  artists: string[];
  eraLabel: string;
  moodLabel: string;
  videoCount: number;
}

/**
 * Construye una señal musical completa estilo DJ (12 videos, 4 artistas distintos por set,
 * sin repetir últimos 60 videos ni artistas recientes).
 */
export async function buildAgeDjMusicSignal(params: {
  ageRange: PiperAgeRange;
  gender: PiperGender;
  targetCount?: number;
}): Promise<AgeDjSignalResult | null> {
  const { ageRange, gender, targetCount = 12 } = params;
  const era = (ageRange && ERA_CATALOG[ageRange]) || ERA_CATALOG.mix;
  const mood = getTimeMood();
  const chosenSeeds = pickWeightedFreshSeeds(era, gender, 4);

  const drafts = await Promise.all(
    chosenSeeds.map((seed) => {
      const topic = mood.isNight && seed.nightQuery ? seed.nightQuery : seed.query;
      return buildAtlasDraftSignal({
        topic,
        style: 'musica',
        targetCount: 5
      }).catch(() => null);
    })
  );

  const recentVideos = new Set(readLocalList(DJ_SEEN_VIDEOS_KEY));
  const usedIds = new Set<string>();
  const perArtistBuckets: Array<AtlasDraftSignal['videos']> = [];

  for (const d of drafts) {
    if (!d || !d.videos?.length) continue;
    const candidates = d.videos
      .filter((v) => v.videoId && !usedIds.has(v.videoId))
      .sort((a, b) => {
        const aFresh = recentVideos.has(a.videoId) ? 0 : 1;
        const bFresh = recentVideos.has(b.videoId) ? 0 : 1;
        if (aFresh !== bFresh) return bFresh - aFresh;
        return Number(b.viewCount || 0) - Number(a.viewCount || 0);
      });
    const picked = candidates.slice(0, 3);
    picked.forEach((v) => usedIds.add(v.videoId));
    if (picked.length > 0) perArtistBuckets.push(picked);
  }

  // Intercalar en orden de DJ: Artista A -> Artista B -> Artista C -> Artista D -> ...
  const interleaved: AtlasDraftSignal['videos'] = [];
  for (let round = 0; round < 3; round += 1) {
    for (const bucket of perArtistBuckets) {
      if (bucket[round]) interleaved.push(bucket[round]);
    }
  }
  const finalVideos = interleaved.slice(0, targetCount);
  const baseDraft = drafts.find((d) => d && d.videos?.length) || null;
  if (!baseDraft || finalVideos.length === 0) return null;

  writeLocalList(
    DJ_SEEN_VIDEOS_KEY,
    [...readLocalList(DJ_SEEN_VIDEOS_KEY), ...finalVideos.map((v) => v.videoId)],
    60
  );

  const artists = chosenSeeds.map((s) => s.artist);
  const title = `🎧 DJ YOUAPP · ${era.eraLabel}`;
  const subtitle = `${mood.moodLabel} · ${artists.join(' · ')}`;
  const signal = convertAtlasDraftToCustomSignal(
    { ...baseDraft, videos: finalVideos },
    title,
    { subtitle, visibility: 'public' }
  );

  return {
    signal,
    artists,
    eraLabel: era.eraLabel,
    moodLabel: mood.moodLabel,
    videoCount: finalVideos.length
  };
}

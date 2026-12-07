/**
 * ATLAS SYNCED LYRICS V1 — Letras sincronizadas en pantalla (.lrc vía LRCLIB · 100 % gratis · sin API key)
 */

export interface SyncedLyricLine {
  timeSec: number;
  text: string;
}

export interface SyncedLyricsResult {
  trackName: string;
  artistName: string;
  syncedLines: SyncedLyricLine[];
  plainLyrics: string;
  source: 'lrclib';
}

const LYRICS_CACHE_KEY = 'youapp_synced_lyrics_cache_v1';
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

interface CachedLyricsEntry {
  ts: number;
  data: SyncedLyricsResult | null;
}

function readLyricsCache(): Record<string, CachedLyricsEntry> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LYRICS_CACHE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeLyricsCache(key: string, data: SyncedLyricsResult | null): void {
  if (typeof window === 'undefined') return;
  try {
    const map = readLyricsCache();
    map[key] = { ts: Date.now(), data };
    const entries = Object.entries(map).slice(-60);
    window.localStorage.setItem(LYRICS_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // ignore
  }
}

export function cleanTrackQueryForLyrics(rawTitle: string, rawAuthor?: string): {
  query: string;
  artistHint: string;
  titleHint: string;
} {
  const cleanTitle = String(rawTitle || '')
    .replace(/\([^)]*(official|video|audio|remaster|live|hd|4k|lyrics?|subtit|version|session|kexp|tiny desk|boiler room|topic)[^)]*\)/gi, ' ')
    .replace(/\[[^\]]*(official|video|audio|remaster|live|hd|4k|lyrics?|subtit|version|hq)[^\]]*\]/gi, ' ')
    .replace(/\b(official\s+(music\s+)?(video|audio)|hd|4k|remastered(\s+\d{4})?|full\s+song|lyrics?)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const cleanAuthor = String(rawAuthor || '')
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/\b(VEVO|Official|Records|Music|Channel|YOUAPP|Archivo Vinilo)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  const dashParts = cleanTitle.split(/\s+[-–—]\s+/);
  if (dashParts.length >= 2) {
    const a = dashParts[0].trim();
    const t = dashParts.slice(1).join(' ').trim();
    return {
      query: `${a} ${t}`.trim(),
      artistHint: a,
      titleHint: t
    };
  }

  return {
    query: `${cleanAuthor} ${cleanTitle}`.trim(),
    artistHint: cleanAuthor,
    titleHint: cleanTitle
  };
}

export function parseLrcString(lrc: string): SyncedLyricLine[] {
  if (!lrc) return [];
  const out: SyncedLyricLine[] = [];
  const lines = lrc.split(/\r?\n/);
  for (const line of lines) {
    const matches = Array.from(line.matchAll(/\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g));
    if (!matches.length) continue;
    const text = line.replace(/\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g, '').trim();
    if (!text) continue;
    for (const m of matches) {
      const mins = Number(m[1]) || 0;
      const secs = Number(m[2]) || 0;
      const fracRaw = m[3] || '0';
      const frac = Number(fracRaw) / (fracRaw.length === 3 ? 1000 : fracRaw.length === 2 ? 100 : 10);
      out.push({ timeSec: mins * 60 + secs + frac, text });
    }
  }
  return out.sort((a, b) => a.timeSec - b.timeSec);
}

export function findActiveLyricIndex(lines: SyncedLyricLine[], currentTimeSec: number): number {
  if (!lines.length || !Number.isFinite(currentTimeSec)) return -1;
  let active = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].timeSec <= currentTimeSec + 0.35) {
      active = i;
    } else {
      break;
    }
  }
  return active;
}

export async function fetchSyncedLyricsForTrack(
  rawTitle: string,
  rawAuthor?: string
): Promise<SyncedLyricsResult | null> {
  const { query, artistHint, titleHint } = cleanTrackQueryForLyrics(rawTitle, rawAuthor);
  if (query.length < 3) return null;

  const cacheKey = query.toLowerCase();
  const cached = readLyricsCache()[cacheKey];
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.data;
  }

  try {
    const searchUrl = `https://lrclib.net/api/search?q=${encodeURIComponent(query)}`;
    const res = await fetch(searchUrl, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(7000)
    });
    if (!res.ok) return null;
    const list = await res.json();
    if (!Array.isArray(list) || list.length === 0) {
      // Segundo intento solo con el título si el autor era genérico
      if (titleHint && titleHint.toLowerCase() !== query.toLowerCase()) {
        const res2 = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(titleHint)}`, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(7000)
        });
        if (res2.ok) {
          const list2 = await res2.json();
          if (Array.isArray(list2) && list2.length > 0) {
            const best2 = list2.find((x: any) => x?.syncedLyrics) || list2.find((x: any) => x?.plainLyrics);
            if (best2) {
              const built: SyncedLyricsResult = {
                trackName: String(best2.trackName || titleHint),
                artistName: String(best2.artistName || artistHint || ''),
                syncedLines: parseLrcString(String(best2.syncedLyrics || '')),
                plainLyrics: String(best2.plainLyrics || '').trim(),
                source: 'lrclib'
              };
              writeLyricsCache(cacheKey, built);
              return built;
            }
          }
        }
      }
      writeLyricsCache(cacheKey, null);
      return null;
    }

    const best = list.find((x: any) => x?.syncedLyrics) || list.find((x: any) => x?.plainLyrics);
    if (!best) {
      writeLyricsCache(cacheKey, null);
      return null;
    }

    const result: SyncedLyricsResult = {
      trackName: String(best.trackName || titleHint),
      artistName: String(best.artistName || artistHint || ''),
      syncedLines: parseLrcString(String(best.syncedLyrics || '')),
      plainLyrics: String(best.plainLyrics || '').trim(),
      source: 'lrclib'
    };
    writeLyricsCache(cacheKey, result);
    return result;
  } catch {
    return null;
  }
}

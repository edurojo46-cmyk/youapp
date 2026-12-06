/**
 * ATLAS NEWS READER V1 — Lector de titulares en vivo de diarios argentinos por voz (100 % US$ 0)
 *
 * Usa nuestra Edge Function `lecturas-rss` para leer en vivo los titulares más recientes de
 * Infobae, Clarín, La Nación, Perfil, Ámbito, Olé, Página/12, TN y El Cronista.
 */
import { supabaseAnonKey, supabaseUrl } from '../supabase';

export interface NewsOutletDef {
  id: string;
  name: string;
  match: RegExp;
  feeds: string[];
}

export interface VoiceNewsItem {
  title: string;
  link: string;
}

export interface VoiceNewsReadResult {
  ok: boolean;
  outletName: string;
  items: VoiceNewsItem[];
  spokenReply: string;
}

const OUTLETS: NewsOutletDef[] = [
  {
    id: 'infobae',
    name: 'Infobae',
    match: /\b(infobae|info\s*bae|infovae|info\s*vae)\b/i,
    feeds: [
      'https://www.infobae.com/arc/outboundfeeds/rss/category/politica/',
      'https://www.infobae.com/arc/outboundfeeds/rss/'
    ]
  },
  {
    id: 'clarin',
    name: 'Clarín',
    match: /\bclarin\b/i,
    feeds: ['https://www.clarin.com/rss/politica/', 'https://www.clarin.com/rss/lo-ultimo/']
  },
  {
    id: 'lanacion',
    name: 'La Nación',
    match: /\bla\s+nacion\b/i,
    feeds: [
      'https://www.lanacion.com.ar/arc/outboundfeeds/rss/category/politica/?outputType=xml',
      'https://www.lanacion.com.ar/arc/outboundfeeds/rss/'
    ]
  },
  {
    id: 'ambito',
    name: 'Ámbito',
    match: /\bambito\b/i,
    feeds: ['https://www.ambito.com/rss/pages/home.xml']
  },
  {
    id: 'perfil',
    name: 'Perfil',
    match: /\bperfil\b/i,
    feeds: ['https://www.perfil.com/feed']
  },
  {
    id: 'ole',
    name: 'Olé',
    match: /\b(diario\s+ole|ole)\b/i,
    feeds: ['https://www.ole.com.ar/rss/ultimas-noticias/']
  },
  {
    id: 'pagina12',
    name: 'Página/12',
    match: /\bpagina\s*12\b/i,
    feeds: ['https://news.google.com/rss/search?q=site:pagina12.com.ar&hl=es-419&gl=AR&ceid=AR:es-419']
  },
  {
    id: 'tn',
    name: 'TN',
    match: /\b(todo noticias|diario tn|noticias de tn)\b/i,
    feeds: ['https://news.google.com/rss/search?q=site:tn.com.ar&hl=es-419&gl=AR&ceid=AR:es-419']
  },
  {
    id: 'cronista',
    name: 'El Cronista',
    match: /\b(el\s+)?cronista\b/i,
    feeds: ['https://news.google.com/rss/search?q=site:cronista.com&hl=es-419&gl=AR&ceid=AR:es-419']
  }
];

function norm(s: string): string {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[¿?¡!,.;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function findNewsOutletById(idOrName: string): NewsOutletDef {
  const low = norm(idOrName);
  return (
    OUTLETS.find((o) => o.id === low || o.match.test(low)) ||
    OUTLETS[0]
  );
}

/**
 * Detecta si el usuario pidió que ATLAS le lea/diga las últimas noticias o titulares de un diario.
 */
export function parseVoiceNewsReadRequest(rawQuery: string): NewsOutletDef | null {
  const low = norm(rawQuery);
  if (!low || low.length < 5) return null;

  // Si pidió explícitamente videos o señal de TV, no interceptar como lectura hablada
  if (/\b(video|videos|senal|canal en vivo|tv en vivo|youtube)\b/.test(low)) {
    return null;
  }

  const matchedOutlet = OUTLETS.find((o) => o.match.test(low)) || null;
  const hasReadVerb =
    /\b(decime|dime|leeme|leme|lee\s+me|le\s+me|lee|leer|contame|que dice|que paso en|titulares|portada|tapa)\b/.test(
      low
    );
  const hasNewsWord = /\b(noticias?|novedades|titulares|diario|portada|ultimo|ultimas)\b/.test(low);

  // Caso 1: nombró un diario específico (ej. "decime las últimas noticias de infobae", "infobae hoy", "leeme clarín")
  if (matchedOutlet && (hasReadVerb || hasNewsWord || low.split(' ').length <= 4)) {
    return matchedOutlet;
  }

  // Caso 2: pidió explícitamente leer titulares generales ("leeme las noticias de hoy", "decime los titulares")
  if (hasReadVerb && /\b(titulares|noticias de hoy|ultimas noticias)\b/.test(low)) {
    return OUTLETS[0]; // Infobae + titulares del día
  }

  return null;
}

export async function fetchOutletHeadlinesForVoice(
  outlet: NewsOutletDef
): Promise<VoiceNewsReadResult> {
  const base = String(supabaseUrl || '').trim().replace(/\/+$/, '');
  if (!base) {
    return {
      ok: false,
      outletName: outlet.name,
      items: [],
      spokenReply: `No pude conectarme para leer ${outlet.name} en este momento.`
    };
  }

  const collected: VoiceNewsItem[] = [];
  const seen = new Set<string>();

  for (const rssUrl of outlet.feeds) {
    if (collected.length >= 5) break;
    try {
      const res = await fetch(
        `${base}/functions/v1/lecturas-rss?url=${encodeURIComponent(rssUrl)}&limit=8`,
        {
          headers: supabaseAnonKey ? { apikey: supabaseAnonKey } : undefined,
          signal: AbortSignal.timeout(5500)
        }
      );
      if (!res.ok) continue;
      const json = await res.json().catch(() => null);
      const rawItems = Array.isArray(json?.items) ? json.items : [];
      for (const it of rawItems) {
        const cleanTitle = String(it?.title || '')
          .replace(/\s*-\s*(Infobae|Clar[ií]n|LA NACION|P[aá]gina\/?12|TN|El Cronista|Perfil|[ÁA]mbito|Ol[eé]).*$/i, '')
          .replace(/\s+/g, ' ')
          .trim();
        const link = String(it?.link || '').trim();
        const key = cleanTitle.toLowerCase().slice(0, 48);
        if (cleanTitle.length >= 16 && !seen.has(key)) {
          seen.add(key);
          collected.push({ title: cleanTitle, link });
          if (collected.length >= 5) break;
        }
      }
    } catch {
      // probar siguiente feed de respaldo
    }
  }

  if (collected.length === 0) {
    return {
      ok: false,
      outletName: outlet.name,
      items: [],
      spokenReply: `En este momento no pude traer los titulares de ${outlet.name}. Probá con otro diario o en unos segundos.`
    };
  }

  const ordinals = ['Primero', 'Segundo', 'Tercero', 'Cuarto', 'Quinto'];
  const spokenList = collected
    .map((item, idx) => `${ordinals[idx] || `${idx + 1}`}: ${item.title}.`)
    .join(' ');
  const spokenReply = `Estas son las últimas noticias de ${outlet.name}. ${spokenList}`;

  return {
    ok: true,
    outletName: outlet.name,
    items: collected,
    spokenReply
  };
}

export interface FullArticleVoiceResult {
  ok: boolean;
  title: string;
  link: string;
  paragraphs: string[];
}

/**
 * Detecta si el usuario pide leer una nota específica de la tarjeta de noticias activa:
 * "leeme la primera", "lee la nota 2", "leeme la 3", "leeme la nota entera", "escuchar la segunda".
 * Devuelve índice base 0 (0..4) o null.
 */
export function parseVoiceReadArticleNumber(rawQuery: string): number | null {
  const low = norm(rawQuery);
  if (!low) return null;
  const hasTrigger = /\b(leeme|lee|leer|escuchar|contame|nota|noticia|articulo|entera|completa)\b/.test(low);
  if (!hasTrigger) return null;

  if (/\b(primera|uno|1|nota 1|noticia 1)\b/.test(low)) return 0;
  if (/\b(segunda|dos|2|nota 2|noticia 2)\b/.test(low)) return 1;
  if (/\b(tercera|tres|3|nota 3|noticia 3)\b/.test(low)) return 2;
  if (/\b(cuarta|cuatro|4|nota 4|noticia 4)\b/.test(low)) return 3;
  if (/\b(quinta|cinco|5|nota 5|noticia 5)\b/.test(low)) return 4;
  if (/\b(nota entera|nota completa|toda la nota|leeme esa|leeme la nota)\b/.test(low)) return 0;
  return null;
}

/**
 * Descarga los párrafos reales de una nota completa vía `lecturas-rss?mode=article` (US$ 0).
 */
export async function fetchFullArticleForVoice(
  articleUrl: string,
  fallbackTitle: string
): Promise<FullArticleVoiceResult> {
  const base = String(supabaseUrl || '').trim().replace(/\/+$/, '');
  if (!base || !articleUrl) {
    return { ok: false, title: fallbackTitle, link: articleUrl, paragraphs: [] };
  }
  try {
    const res = await fetch(
      `${base}/functions/v1/lecturas-rss?mode=article&url=${encodeURIComponent(articleUrl)}`,
      {
        headers: supabaseAnonKey ? { apikey: supabaseAnonKey } : undefined,
        signal: AbortSignal.timeout(7000)
      }
    );
    if (!res.ok) return { ok: false, title: fallbackTitle, link: articleUrl, paragraphs: [] };
    const json = await res.json().catch(() => null);
    const rawParagraphs: string[] = Array.isArray(json?.paragraphs) ? json.paragraphs : [];
    const cleanParagraphs = rawParagraphs
      .map((p) => String(p || '').replace(/\s+/g, ' ').trim())
      .filter((p) => p.length >= 35 && !/^(seguí leyendo|te puede interesar|compartir|leer más)/i.test(p))
      .slice(0, 28);

    return {
      ok: cleanParagraphs.length > 0,
      title: String(json?.title || fallbackTitle).trim(),
      link: articleUrl,
      paragraphs: cleanParagraphs
    };
  } catch {
    return { ok: false, title: fallbackTitle, link: articleUrl, paragraphs: [] };
  }
}

/**
 * Divide texto largo en oraciones limpias de hasta `maxLen` caracteres (<= 210)
 * para que `speakPiperHostLine` (límite 260 chars) y Chrome SpeechSynthesis nunca corten ni trunquen.
 */
export function splitTextForSmoothSpeech(text: string, maxLen = 210): string[] {
  const normalized = String(text || '').replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  if (normalized.length <= maxLen) return [normalized];

  const sentences = normalized.split(/(?<=[.!?…;:])\s+/);
  const chunks: string[] = [];
  let current = '';

  for (const s of sentences) {
    const part = s.trim();
    if (!part) continue;
    if (part.length > maxLen) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      // Si una sola oración es muy larga, partir por comas o espacios sin cortar palabras
      let rest = part;
      while (rest.length > maxLen) {
        let cut = rest.lastIndexOf(', ', maxLen);
        if (cut < maxLen * 0.45) cut = rest.lastIndexOf(' ', maxLen);
        if (cut < 40) cut = maxLen;
        chunks.push(rest.slice(0, cut).trim());
        rest = rest.slice(cut).replace(/^,\s*/, '').trim();
      }
      if (rest) current = rest;
      continue;
    }

    if (!current) {
      current = part;
    } else if (current.length + 1 + part.length <= maxLen) {
      current = `${current} ${part}`;
    } else {
      chunks.push(current);
      current = part;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

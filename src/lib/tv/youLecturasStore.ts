// ============================================================================
// ATLAS WEB POINTER V1 — Mis Lecturas (0 Cuota API · Solo punteros)
// - Guarda referencias a artículos, noticias, investigaciones, blogs y recetas
//   sin copiar ni alojar el contenido original.
// - Persiste en localStorage + sincroniza en Supabase user_metadata.
// ============================================================================

import { supabase } from '../supabase';
import { getLatamCountryByCode } from './latamPortalsCatalog';

const STORAGE_KEY = 'youapp_lecturas_v1';

export const DEFAULT_LECTURA_TOPICS = [
  'Actualidad',
  'Economía',
  'Cultura',
  'Deportes',
  'Ciencia',
  'Tecnología'
];

export interface LecturaItem {
  id: string;
  url: string;
  title: string;
  description: string;
  sourceName: string;
  domain: string;
  thumbnailUrl: string;
  faviconUrl: string;
  publishedAt: string | null;
  topic: string;
  read: boolean;
  favorite: boolean;
  embeddable?: boolean;
  addedAt: string;
}

export interface LecturasWorkspace {
  topics: string[];
  items: LecturaItem[];
  updatedAt: string;
}

function defaultWorkspace(): LecturasWorkspace {
  return {
    topics: [...DEFAULT_LECTURA_TOPICS],
    items: [],
    updatedAt: new Date().toISOString()
  };
}

export function normalizeWebUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const u = new URL(candidate);
    if (!u.hostname || !u.hostname.includes('.')) return null;
    // Limpia parámetros de rastreo comunes (utm_*, fbclid, gclid) para evitar duplicados
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid'].forEach(
      (p) => u.searchParams.delete(p)
    );
    return u.toString();
  } catch {
    return null;
  }
}

function formatDomainAsSource(hostname: string): string {
  const clean = hostname.replace(/^www\./i, '');
  const base = clean.split('.')[0] || clean;
  return base.charAt(0).toUpperCase() + base.slice(1);
}

export async function resolveWebPointer(
  rawUrl: string,
  topic = 'Actualidad',
  titleHint?: string
): Promise<{ ok: true; item: LecturaItem } | { ok: false; error: string }> {
  const normalized = normalizeWebUrl(rawUrl);
  if (!normalized) {
    return {
      ok: false,
      error: 'Pegá una URL web válida (ej. https://www.diario.com/articulo).'
    };
  }

  let domain = '';
  try {
    domain = new URL(normalized).hostname.replace(/^www\./i, '');
  } catch {
    domain = 'web';
  }

  const faviconUrl = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`;
  let title = titleHint?.trim() || formatDomainAsSource(domain);
  let description = '';
  let sourceName = formatDomainAsSource(domain);
  let thumbnailUrl = '';
  let publishedAt: string | null = null;
  let finalUrl = normalized;
  let embeddable = false;

  let gotRemoteMeta = false;

  // 1. Metadata local (Vite dev middleware en localhost / LAN)
  if (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1' ||
      /^192\.168\./.test(window.location.hostname))
  ) {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 5000);
      const res = await fetch(`/api/mitv/social-meta?url=${encodeURIComponent(normalized)}`, {
        signal: controller.signal
      });
      window.clearTimeout(timer);
      if (res.ok) {
        const meta = await res.json();
        if (typeof meta?.title === 'string' && meta.title.trim()) {
          title = meta.title.trim();
          gotRemoteMeta = true;
        }
        if (typeof meta?.description === 'string' && meta.description.trim()) {
          description = meta.description.trim();
        }
        if (typeof meta?.siteName === 'string' && meta.siteName.trim()) {
          sourceName = meta.siteName.trim();
        }
        if (typeof meta?.thumbnailUrl === 'string' && meta.thumbnailUrl.trim()) {
          thumbnailUrl = meta.thumbnailUrl.trim();
        }
        if (typeof meta?.publishedAt === 'string' && meta.publishedAt.trim()) {
          publishedAt = meta.publishedAt.trim();
        }
        if (typeof meta?.finalUrl === 'string' && /^https?:\/\//i.test(meta.finalUrl)) {
          finalUrl = normalizeWebUrl(meta.finalUrl) || normalized;
        }
        if (typeof meta?.embeddable === 'boolean') {
          embeddable = meta.embeddable;
        }
      }
    } catch {
      // continúa al fallback público
    }
  }

  // 2. Fallback público CORS-friendly (funciona en youapptv.com / celular · obtiene foto, título y bajada oficial OG)
  if (!gotRemoteMeta || !thumbnailUrl) {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 6000);
      const mlRes = await fetch(
        `https://api.microlink.io/?url=${encodeURIComponent(normalized)}`,
        { signal: controller.signal }
      );
      window.clearTimeout(timer);
      if (mlRes.ok) {
        const mlJson = await mlRes.json();
        const d = mlJson?.data;
        if (d) {
          if (!gotRemoteMeta && typeof d.title === 'string' && d.title.trim()) {
            title = d.title.trim();
            gotRemoteMeta = true;
          }
          if (!description && typeof d.description === 'string' && d.description.trim()) {
            description = d.description.trim();
          }
          if (typeof d.publisher === 'string' && d.publisher.trim()) {
            sourceName = d.publisher.trim();
          }
          const imgUrl = d.image?.url || d.logo?.url || '';
          if (!thumbnailUrl && typeof imgUrl === 'string' && /^https?:\/\//i.test(imgUrl)) {
            thumbnailUrl = imgUrl;
          }
          if (!publishedAt && typeof d.date === 'string' && d.date.trim()) {
            publishedAt = d.date.trim();
          }
        }
        // Verifica encabezados reales de Microlink para saber si el diario permite vista embebida en iframe
        const hdrs = mlJson?.headers && typeof mlJson.headers === 'object' ? mlJson.headers : null;
        if (hdrs) {
          const xfo = String(hdrs['x-frame-options'] || hdrs['X-Frame-Options'] || '').toLowerCase();
          const csp = String(hdrs['content-security-policy'] || hdrs['Content-Security-Policy'] || '').toLowerCase();
          const faMatch = csp.match(/frame-ancestors\s+([^;]+)/i);
          const blocksFrame =
            xfo.includes('deny') ||
            xfo.includes('sameorigin') ||
            Boolean(faMatch && !faMatch[1].includes('*'));
          embeddable = !blocksFrame;
        }
      }
    } catch {
      // fallback silencioso
    }
  }

  // 3. Si no llegó título, extraer un titular legible desde el slug de la URL
  if (!gotRemoteMeta && (!titleHint || !titleHint.trim())) {
    try {
      const parts = new URL(finalUrl).pathname.split('/').filter(Boolean);
      const slug = [...parts].reverse().find((p) => p.includes('-') && p.length > 10);
      if (slug) {
        const cleanSlug = decodeURIComponent(slug)
          .replace(/\.[a-z0-9]+$/i, '')
          .replace(/[-_]+/g, ' ')
          .trim();
        if (cleanSlug.length > 6) {
          title = cleanSlug.charAt(0).toUpperCase() + cleanSlug.slice(1);
        }
      }
    } catch {
      // ignore
    }
  }

  return {
    ok: true,
    item: {
      id: `lec-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      url: finalUrl,
      title: title.slice(0, 150),
      description: description.slice(0, 240),
      sourceName: sourceName.slice(0, 60),
      domain,
      thumbnailUrl,
      faviconUrl,
      publishedAt,
      topic: topic.trim() || 'Actualidad',
      read: false,
      favorite: false,
      embeddable,
      addedAt: new Date().toISOString()
    }
  };
}

export interface ReaderChapterRef {
  title: string;
  url: string;
}

export interface ReaderArticleContent {
  title?: string;
  paragraphs: string[];
  chapters?: ReaderChapterRef[];
  activeChapterUrl?: string;
}

const readerCache = new Map<string, ReaderArticleContent>();

function cleanMarkdownToParagraphs(markdown: string): string[] {
  if (!markdown) return [];
  const rawBlocks = markdown
    .replace(/\r\n/g, '\n')
    // Eliminar imágenes markdown y bloques de código/HTML sueltos
    .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_`~>]+/g, '')
    .split(/\n{2,}/);

  const noiseRe =
    /^(suscrib|iniciar sesi|registr|ingres|compartir|seguir|aceptar cookies|pol[ií]tica de privacidad|t[eé]rminos|publicidad|copyright|todos los derechos|ver m[aá]s|leer tambi[eé]n|te puede interesar|men[uú]|buscar|últimas noticias|newsletter|descarg[aá] la app)/i;

  const out: string[] = [];
  for (const block of rawBlocks) {
    const line = block.replace(/\s+/g, ' ').trim();
    if (line.length < 40) continue;
    if (/^https?:\/\//i.test(line)) continue;
    if (noiseRe.test(line)) continue;
    // Descartar líneas que son solo listas de links/secciones separadas por | o •
    if ((line.match(/[|•]/g) || []).length >= 3) continue;
    out.push(line);
    if (out.length >= 120) break;
  }
  return out;
}

/** Extrae el contenido editorial limpio para Modo Lectura en portales que bloquean iframe (Clarín, La Nación, BBC, Wikisource, etc.) */
export async function fetchArticleReaderContent(url: string): Promise<ReaderArticleContent | null> {
  const cleanUrl = normalizeWebUrl(url);
  if (!cleanUrl) return null;
  const cached = readerCache.get(cleanUrl);
  if (cached) return cached;

  // Soporte nativo instantáneo para Wikisource en español (API oficial Wikimedia · CORS abierto · US$ 0)
  const wsMatch = cleanUrl.match(/^https?:\/\/es\.wikisource\.org\/wiki\/([^#?]+)/i);
  if (wsMatch?.[1]) {
    const parseWikisourcePage = async (slug: string): Promise<{ title: string; rawHtml: string; paragraphs: string[] } | null> => {
      try {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 7500);
        const res = await fetch(
          `https://es.wikisource.org/w/api.php?action=parse&page=${encodeURIComponent(
            slug
          )}&prop=text&redirects=1&format=json&origin=*`,
          { signal: controller.signal }
        );
        window.clearTimeout(timer);
        if (!res.ok) return null;
        const json = await res.json();
        const rawHtml = typeof json?.parse?.text?.['*'] === 'string' ? json.parse.text['*'] : '';
        if (!rawHtml) return null;
        const cleanHtml = rawHtml
          .replace(/<style[\s\S]*?<\/style>/gi, '')
          .replace(/<script[\s\S]*?<\/script>/gi, '')
          .replace(/<table[\s\S]*?<\/table>/gi, '')
          .replace(/<\/(?:p|div|li|h[1-6]|tr|br)>/gi, '\n\n')
          .replace(/<[^>]+>/g, ' ');
        const paragraphs = cleanHtml
          .split(/\n{2,}/)
          .map((p) => stripHtmlText(p))
          .filter((p) => p.length >= 18 && !/^editar$/i.test(p))
          .slice(0, 800);
        return {
          title:
            typeof json?.parse?.title === 'string'
              ? json.parse.title
              : slug.replace(/_/g, ' '),
          rawHtml,
          paragraphs
        };
      } catch {
        return null;
      }
    };

    try {
      const pageSlug = decodeURIComponent(wsMatch[1]);
      const mainParsed = await parseWikisourcePage(pageSlug);
      if (mainParsed) {
        let finalParagraphs = mainParsed.paragraphs;
        let activeChapterUrl = cleanUrl;
        let chapters: ReaderChapterRef[] | undefined;

        // Extrae el índice completo de capítulos/cantos/cuentos si la página enlaza subpáginas o antología de la obra
        const baseTitleSlug = mainParsed.title.replace(/\s+/g, '_');
        const linkMatches = Array.from(
          mainParsed.rawHtml.matchAll(/<a[^>]+href="\/wiki\/([^"#?]+)"[^>]*>([\s\S]*?)<\/a>/gi)
        );
        const seenChapterUrls = new Set<string>();
        const strictChapters: ReaderChapterRef[] = [];
        const listChapters: ReaderChapterRef[] = [];
        for (const m of linkMatches) {
          const rawSlug = m[1];
          const decodedSlug = decodeURIComponent(rawSlug);
          if (
            /^(Autor|Categoría|Archivo|Wikisource|Especial|Índice|Página|Ayuda|Plantilla|Discusión|Portal|Usuario|Usuario_discusión):/i.test(
              decodedSlug
            )
          ) {
            continue;
          }
          if (decodedSlug === baseTitleSlug) continue;
          const fullUrl = `https://es.wikisource.org/wiki/${encodeURIComponent(decodedSlug).replace(/%2F/g, '/')}`;
          if (seenChapterUrls.has(fullUrl)) continue;
          const linkText = stripHtmlText(m[2] || '').trim();
          const fallbackLabel = decodedSlug
            .replace(`${baseTitleSlug}/`, '')
            .replace(`${baseTitleSlug}:`, '')
            .replace(/_/g, ' ')
            .trim();
          const label = linkText.length >= 2 && linkText.length <= 90 ? linkText : fallbackLabel;
          if (!label || /^(editar|descargar|versiones|ver también)$/i.test(label)) continue;

          const isSubChapter =
            decodedSlug.startsWith(`${baseTitleSlug}/`) ||
            decodedSlug.startsWith(`${baseTitleSlug}:`) ||
            decodedSlug.startsWith(`${baseTitleSlug}_`) ||
            /(Cap[ií]tulo|Pr[oó]logo|Canto|Acto|Tratado|Parte|Cuento|Rima)/i.test(decodedSlug);

          seenChapterUrls.add(fullUrl);
          if (isSubChapter) {
            strictChapters.push({ title: label, url: fullUrl });
          } else {
            listChapters.push({ title: label, url: fullUrl });
          }
        }

        const extractedChapters = strictChapters.length >= 2 ? strictChapters : listChapters;
        if (extractedChapters.length >= 2) {
          chapters = extractedChapters.slice(0, 150);
          // Si la página principal es un índice de capítulos, abre automáticamente el primer capítulo real
          if (finalParagraphs.length < 28) {
            const firstCh = chapters[0];
            const firstSlug = firstCh.url.replace(/^https?:\/\/es\.wikisource\.org\/wiki\//i, '');
            const chParsed = await parseWikisourcePage(decodeURIComponent(firstSlug));
            if (chParsed && chParsed.paragraphs.length > 0) {
              finalParagraphs = [`— ${firstCh.title} —`, ...chParsed.paragraphs];
              activeChapterUrl = firstCh.url;
            }
          }
        }

        if (finalParagraphs.length > 0) {
          const result: ReaderArticleContent = {
            title: mainParsed.title,
            paragraphs: finalParagraphs,
            chapters,
            activeChapterUrl
          };
          readerCache.set(cleanUrl, result);
          return result;
        }
      }
    } catch {
      // sigue al fallback jina
    }
  }

  // 1) Extractor directo vía Edge Function propia lecturas-rss?mode=article (US$ 0 · JSON-LD + <article>, sin rate-limit)
  const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/$/, '');
  const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
  let bestDirect: ReaderArticleContent | null = null;
  if (supabaseUrl) {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 11000);
      const res = await fetch(
        `${supabaseUrl}/functions/v1/lecturas-rss?mode=article&url=${encodeURIComponent(cleanUrl)}`,
        {
          headers: supabaseAnonKey ? { apikey: supabaseAnonKey } : undefined,
          signal: controller.signal
        }
      );
      window.clearTimeout(timer);
      if (res.ok) {
        const json = await res.json();
        const paragraphs: string[] = Array.isArray(json?.paragraphs)
          ? json.paragraphs.filter((p: unknown): p is string => typeof p === 'string' && p.trim().length > 0)
          : [];
        if (paragraphs.length >= 3) {
          const result: ReaderArticleContent = {
            title: typeof json?.title === 'string' && json.title.trim() ? json.title.trim() : undefined,
            paragraphs
          };
          readerCache.set(cleanUrl, result);
          return result;
        }
        if (paragraphs.length > 0) {
          bestDirect = {
            title: typeof json?.title === 'string' && json.title.trim() ? json.title.trim() : undefined,
            paragraphs
          };
        }
      }
    } catch {
      // sigue al fallback r.jina.ai
    }
  }

  // 2) Fallback: r.jina.ai para sitios renderizados 100 % en JS del cliente
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 10000);
    const res = await fetch(`https://r.jina.ai/${cleanUrl}`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal
    });
    window.clearTimeout(timer);
    if (!res.ok) {
      if (bestDirect) {
        readerCache.set(cleanUrl, bestDirect);
        return bestDirect;
      }
      return null;
    }
    const json = await res.json();
    const data = json?.data;
    const contentText = typeof data?.content === 'string' ? data.content : '';
    const paragraphs = cleanMarkdownToParagraphs(contentText);
    if (paragraphs.length === 0) {
      if (bestDirect) {
        readerCache.set(cleanUrl, bestDirect);
        return bestDirect;
      }
      return null;
    }
    const result: ReaderArticleContent = {
      title: typeof data?.title === 'string' && data.title.trim() ? data.title.trim() : bestDirect?.title,
      paragraphs
    };
    readerCache.set(cleanUrl, result);
    return result;
  } catch {
    if (bestDirect) {
      readerCache.set(cleanUrl, bestDirect);
      return bestDirect;
    }
    return null;
  }
}

export function loadLecturasWorkspace(): LecturasWorkspace {
  if (typeof window === 'undefined') return defaultWorkspace();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultWorkspace();
    const parsed = JSON.parse(raw);
    const topics: string[] =
      Array.isArray(parsed?.topics) && parsed.topics.length > 0
        ? parsed.topics.filter((t: unknown): t is string => typeof t === 'string' && t.trim().length > 0)
        : [...DEFAULT_LECTURA_TOPICS];
    const items: LecturaItem[] = Array.isArray(parsed?.items) ? parsed.items : [];
    return {
      topics,
      items,
      updatedAt: typeof parsed?.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString()
    };
  } catch {
    return defaultWorkspace();
  }
}

export function saveLecturasWorkspace(ws: LecturasWorkspace): LecturasWorkspace {
  const stamped: LecturasWorkspace = { ...ws, updatedAt: new Date().toISOString() };
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stamped));
    } catch {
      // ignore quota
    }
  }
  void syncLecturasToCloud(stamped);
  return stamped;
}

async function syncLecturasToCloud(ws: LecturasWorkspace): Promise<void> {
  try {
    const { data } = await supabase.auth.getSession();
    const user = data.session?.user;
    if (!user || user.is_anonymous) return;
    const compact = {
      topics: ws.topics.slice(0, 20),
      updatedAt: ws.updatedAt,
      items: ws.items.slice(0, 60).map((it) => ({
        id: it.id,
        url: it.url,
        title: it.title.slice(0, 120),
        description: it.description.slice(0, 160),
        sourceName: it.sourceName.slice(0, 48),
        domain: it.domain,
        thumbnailUrl: it.thumbnailUrl,
        faviconUrl: it.faviconUrl,
        publishedAt: it.publishedAt,
        topic: it.topic,
        read: it.read,
        favorite: it.favorite,
        addedAt: it.addedAt
      }))
    };
    await supabase.auth.updateUser({
      data: { youapp_lecturas_v1: compact }
    });
  } catch {
    // fallback silencioso a localStorage
  }
}

export async function loadLecturasFromCloud(): Promise<LecturasWorkspace | null> {
  try {
    const { data } = await supabase.auth.getUser();
    const user = data.user;
    if (!user || user.is_anonymous) return null;
    const cloud = (user.user_metadata as any)?.youapp_lecturas_v1;
    if (!cloud || !Array.isArray(cloud.items)) return null;

    const local = loadLecturasWorkspace();
    const byUrl = new Map<string, LecturaItem>();
    for (const it of local.items) byUrl.set(it.url, it);
    for (const cit of cloud.items as LecturaItem[]) {
      if (!cit?.url) continue;
      if (!byUrl.has(cit.url)) byUrl.set(cit.url, cit);
    }
    const mergedTopics = Array.from(
      new Set([...local.topics, ...(Array.isArray(cloud.topics) ? cloud.topics : [])])
    );
    const merged: LecturasWorkspace = {
      topics: mergedTopics.length > 0 ? mergedTopics : [...DEFAULT_LECTURA_TOPICS],
      items: Array.from(byUrl.values()).sort(
        (a, b) => (Date.parse(b.addedAt) || 0) - (Date.parse(a.addedAt) || 0)
      ),
      updatedAt: new Date().toISOString()
    };
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      } catch {
        // ignore
      }
    }
    return merged;
  } catch {
    return null;
  }
}

export interface PortalLatestGroup {
  portalId: string;
  portalName: string;
  domain: string;
  homeUrl: string;
  items: LecturaItem[];
}

export interface PortalFeedDef {
  id: string;
  name: string;
  domain: string;
  homeUrl: string;
  rssUrl: string;
  fallbackRssUrl?: string;
  isCustom?: boolean;
}

export const PORTAL_FEED_DEFS: PortalFeedDef[] = [
  {
    id: 'infobae',
    name: 'Infobae',
    domain: 'infobae.com',
    homeUrl: 'https://www.infobae.com/',
    rssUrl: 'https://www.infobae.com/arc/outboundfeeds/rss/'
  },
  {
    id: 'clarin',
    name: 'Clarín',
    domain: 'clarin.com',
    homeUrl: 'https://www.clarin.com/',
    rssUrl: 'https://www.clarin.com/rss/lo-ultimo/'
  },
  {
    id: 'lanacion',
    name: 'La Nación',
    domain: 'lanacion.com.ar',
    homeUrl: 'https://www.lanacion.com.ar/',
    rssUrl: 'https://www.lanacion.com.ar/arc/outboundfeeds/rss/'
  },
  {
    id: 'tn',
    name: 'TN',
    domain: 'tn.com.ar',
    homeUrl: 'https://tn.com.ar/',
    rssUrl: 'https://tn.com.ar/arc/outboundfeeds/rss/?outputType=xml',
    fallbackRssUrl: 'https://news.google.com/rss/search?q=site:tn.com.ar&hl=es-419&gl=AR&ceid=AR:es-419'
  },
  {
    id: 'c5n',
    name: 'C5N',
    domain: 'c5n.com',
    homeUrl: 'https://www.c5n.com/',
    rssUrl: 'https://news.google.com/rss/search?q=site:c5n.com&hl=es-419&gl=AR&ceid=AR:es-419'
  },
  {
    id: 'eldestape',
    name: 'El Destape',
    domain: 'eldestapeweb.com',
    homeUrl: 'https://www.eldestapeweb.com/',
    rssUrl: 'https://news.google.com/rss/search?q=site:eldestapeweb.com&hl=es-419&gl=AR&ceid=AR:es-419'
  },
  {
    id: 'pagina12',
    name: 'Página/12',
    domain: 'pagina12.com.ar',
    homeUrl: 'https://www.pagina12.com.ar/',
    rssUrl: 'https://www.pagina12.com.ar/arc/outboundfeeds/rss/portada',
    fallbackRssUrl: 'https://news.google.com/rss/search?q=site:pagina12.com.ar&hl=es-419&gl=AR&ceid=AR:es-419'
  },
  {
    id: 'ambito',
    name: 'Ámbito',
    domain: 'ambito.com',
    homeUrl: 'https://www.ambito.com/',
    rssUrl: 'https://www.ambito.com/rss/pages/home.xml',
    fallbackRssUrl: 'https://news.google.com/rss/search?q=site:ambito.com&hl=es-419&gl=AR&ceid=AR:es-419'
  },
  {
    id: 'cronista',
    name: 'El Cronista',
    domain: 'cronista.com',
    homeUrl: 'https://www.cronista.com/',
    rssUrl: 'https://news.google.com/rss/search?q=site:cronista.com&hl=es-419&gl=AR&ceid=AR:es-419'
  },
  {
    id: 'perfil',
    name: 'Perfil',
    domain: 'perfil.com',
    homeUrl: 'https://www.perfil.com/',
    rssUrl: 'https://www.perfil.com/feed',
    fallbackRssUrl: 'https://news.google.com/rss/search?q=site:perfil.com&hl=es-419&gl=AR&ceid=AR:es-419'
  },
  {
    id: 'ole',
    name: 'Olé',
    domain: 'ole.com.ar',
    homeUrl: 'https://www.ole.com.ar/',
    rssUrl: 'https://news.google.com/rss/search?q=site:ole.com.ar&hl=es-419&gl=AR&ceid=AR:es-419'
  },
  {
    id: 'bbc',
    name: 'BBC Mundo',
    domain: 'bbc.com',
    homeUrl: 'https://www.bbc.com/mundo',
    rssUrl: 'https://feeds.bbci.co.uk/mundo/rss.xml'
  },
  {
    id: 'elpais',
    name: 'El País',
    domain: 'elpais.com',
    homeUrl: 'https://elpais.com/',
    rssUrl: 'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/portada'
  },
  {
    id: 'dw',
    name: 'DW Español',
    domain: 'dw.com',
    homeUrl: 'https://www.dw.com/es/',
    rssUrl: 'https://rss.dw.com/xml/rss-sp-all',
    fallbackRssUrl: 'https://news.google.com/rss/search?q=site:dw.com/es&hl=es-419&gl=AR&ceid=AR:es-419'
  },
  {
    id: 'cnn',
    name: 'CNN en Español',
    domain: 'cnnespanol.cnn.com',
    homeUrl: 'https://cnnespanol.cnn.com/',
    rssUrl: 'https://news.google.com/rss/search?q=site:cnnespanol.cnn.com&hl=es-419&gl=AR&ceid=AR:es-419'
  }
];

const PORTALS_CACHE_KEY = 'youapp_lecturas_portals_v5';
const CUSTOM_PORTALS_KEY = 'youapp_lecturas_custom_portals_v1';
const PORTALS_CACHE_TTL_MS = 10 * 60 * 1000;

export const SUGGESTED_EXTRA_PORTALS: PortalFeedDef[] = [
  {
    id: 'lavoz',
    name: 'La Voz (Córdoba)',
    domain: 'lavoz.com.ar',
    homeUrl: 'https://www.lavoz.com.ar/',
    rssUrl: 'https://news.google.com/rss/search?q=site:lavoz.com.ar&hl=es-419&gl=AR&ceid=AR:es-419',
    isCustom: true
  },
  {
    id: 'rosario3',
    name: 'Rosario3',
    domain: 'rosario3.com',
    homeUrl: 'https://www.rosario3.com/',
    rssUrl: 'https://news.google.com/rss/search?q=site:rosario3.com&hl=es-419&gl=AR&ceid=AR:es-419',
    isCustom: true
  },
  {
    id: 'losandes',
    name: 'Los Andes (Mendoza)',
    domain: 'losandes.com.ar',
    homeUrl: 'https://www.losandes.com.ar/',
    rssUrl: 'https://news.google.com/rss/search?q=site:losandes.com.ar&hl=es-419&gl=AR&ceid=AR:es-419',
    isCustom: true
  },
  {
    id: 'lagaceta',
    name: 'La Gaceta (Tucumán)',
    domain: 'lagaceta.com.ar',
    homeUrl: 'https://www.lagaceta.com.ar/',
    rssUrl: 'https://news.google.com/rss/search?q=site:lagaceta.com.ar&hl=es-419&gl=AR&ceid=AR:es-419',
    isCustom: true
  },
  {
    id: 'eldiarioar',
    name: 'elDiarioAR',
    domain: 'eldiarioar.com',
    homeUrl: 'https://www.eldiarioar.com/',
    rssUrl: 'https://news.google.com/rss/search?q=site:eldiarioar.com&hl=es-419&gl=AR&ceid=AR:es-419',
    isCustom: true
  },
  {
    id: 'tycsports',
    name: 'TyC Sports',
    domain: 'tycsports.com',
    homeUrl: 'https://www.tycsports.com/',
    rssUrl: 'https://news.google.com/rss/search?q=site:tycsports.com&hl=es-419&gl=AR&ceid=AR:es-419',
    isCustom: true
  },
  {
    id: 'chequeado',
    name: 'Chequeado',
    domain: 'chequeado.com',
    homeUrl: 'https://chequeado.com/',
    rssUrl: 'https://news.google.com/rss/search?q=site:chequeado.com&hl=es-419&gl=AR&ceid=AR:es-419',
    isCustom: true
  },
  {
    id: 'radiomitre',
    name: 'Radio Mitre',
    domain: 'radiomitre.cienradios.com',
    homeUrl: 'https://radiomitre.cienradios.com/',
    rssUrl: 'https://news.google.com/rss/search?q=site:radiomitre.cienradios.com&hl=es-419&gl=AR&ceid=AR:es-419',
    isCustom: true
  },
  {
    id: 'france24',
    name: 'France 24 Español',
    domain: 'france24.com',
    homeUrl: 'https://www.france24.com/es/',
    rssUrl: 'https://news.google.com/rss/search?q=site:france24.com/es&hl=es-419&gl=AR&ceid=AR:es-419',
    isCustom: true
  }
];

export function loadCustomPortals(): PortalFeedDef[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CUSTOM_PORTALS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const baseIds = new Set(PORTAL_FEED_DEFS.map((p) => p.id));
    const baseDomains = new Set(PORTAL_FEED_DEFS.map((p) => p.domain.toLowerCase()));
    return parsed.filter(
      (p) =>
        p &&
        typeof p.id === 'string' &&
        typeof p.domain === 'string' &&
        !baseIds.has(p.id) &&
        !baseDomains.has(p.domain.toLowerCase())
    );
  } catch {
    return [];
  }
}

function saveCustomPortals(list: PortalFeedDef[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(CUSTOM_PORTALS_KEY, JSON.stringify(list.slice(0, 24)));
    localStorage.removeItem(PORTALS_CACHE_KEY);
  } catch {
    // ignore quota
  }
}

export function addCustomPortal(rawInput: string | PortalFeedDef): {
  portals: PortalFeedDef[];
  added: PortalFeedDef | null;
} {
  const existing = loadCustomPortals();
  const allKnown = [...existing, ...PORTAL_FEED_DEFS];

  let candidate: PortalFeedDef | null = null;
  if (typeof rawInput === 'object' && rawInput?.domain) {
    candidate = { ...rawInput, isCustom: true };
  } else {
    const clean = String(rawInput || '').trim();
    if (!clean) return { portals: existing, added: null };

    // 1. Verificar si coincide con un medio sugerido conocido por nombre
    const normIn = clean
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    const knownMatch = SUGGESTED_EXTRA_PORTALS.find(
      (s) =>
        s.name
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase() === normIn ||
        s.domain.toLowerCase().includes(normIn) ||
        normIn.includes(s.id)
    );
    if (knownMatch) {
      candidate = { ...knownMatch, isCustom: true };
    } else if (clean.includes('.')) {
      // 2. Dominio o URL escrita por el usuario (ej. "lavoz.com.ar", "https://www.rosario3.com")
      const normalizedUrl = normalizeWebUrl(clean);
      if (!normalizedUrl) return { portals: existing, added: null };
      const parsed = new URL(normalizedUrl);
      const domain = parsed.hostname.replace(/^www\./i, '').toLowerCase();
      const name = formatDomainAsSource(domain);
      const id = `custom-${domain.replace(/[^a-z0-9]+/g, '-')}`;
      candidate = {
        id,
        name,
        domain,
        homeUrl: `https://${domain}/`,
        rssUrl: `https://news.google.com/rss/search?q=site:${encodeURIComponent(domain)}&hl=es-419&gl=AR&ceid=AR:es-419`,
        isCustom: true
      };
    } else {
      // 3. Nombre libre de medio (ej. "La Voz del Interior", "Radio Mitre") -> Google News RSS por nombre
      const slug = normIn.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'medio';
      candidate = {
        id: `custom-${slug}`,
        name: clean.slice(0, 42),
        domain: `${slug}.com`,
        homeUrl: `https://news.google.com/search?q=${encodeURIComponent(clean)}&hl=es-419&gl=AR&ceid=AR:es-419`,
        rssUrl: `https://news.google.com/rss/search?q=${encodeURIComponent(clean)}&hl=es-419&gl=AR&ceid=AR:es-419`,
        isCustom: true
      };
    }
  }

  if (!candidate) return { portals: existing, added: null };
  if (allKnown.some((p) => p.id === candidate!.id || p.domain.toLowerCase() === candidate!.domain.toLowerCase())) {
    return { portals: existing, added: candidate };
  }

  const next = [candidate, ...existing];
  saveCustomPortals(next);
  return { portals: next, added: candidate };
}

export function removeCustomPortal(portalId: string): PortalFeedDef[] {
  const next = loadCustomPortals().filter((p) => p.id !== portalId);
  saveCustomPortals(next);
  return next;
}

export async function fetchSinglePortalLatest(
  def: PortalFeedDef,
  perPortal = 9
): Promise<PortalLatestGroup> {
  const items = await fetchPortalViaRss2Json(def, perPortal);
  return {
    portalId: def.id,
    portalName: def.name,
    domain: def.domain,
    homeUrl: def.homeUrl,
    items
  };
}

function stripHtmlText(raw: string): string {
  return String(raw || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#160;|&#32;|&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

export function loadCachedPortalsLatest(): PortalLatestGroup[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(PORTALS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.groups)) return null;
    if (typeof parsed.expiresAt === 'number' && parsed.expiresAt > Date.now()) {
      return parsed.groups as PortalLatestGroup[];
    }
    return null;
  } catch {
    return null;
  }
}

function saveCachedPortalsLatest(groups: PortalLatestGroup[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      PORTALS_CACHE_KEY,
      JSON.stringify({
        groups,
        expiresAt: Date.now() + PORTALS_CACHE_TTL_MS
      })
    );
  } catch {
    // ignore quota
  }
}

interface RawRssItem {
  title?: string;
  link?: string;
  description?: string;
  pubDate?: string | null;
  thumbnail?: string;
  enclosure?: { link?: string };
}

function isLocalDevHost(): boolean {
  if (typeof window === 'undefined') return false;
  const h = window.location.hostname;
  return h === 'localhost' || h === '127.0.0.1' || /^192\.168\./.test(h);
}

/**
 * Lee un feed RSS de forma confiable sin sufrir el rate-limit compartido de rss2json:
 * 1) Middleware local Vite (/api/lecturas/rss-fetch) en localhost/LAN
 * 2) Supabase Edge Function propia (lecturas-rss) en producción (youapptv.com / APK)
 * 3) Fallback público rss2json como última red de seguridad
 */
async function fetchRssItemsDirect(rssUrl: string, limit: number): Promise<RawRssItem[]> {
  // 1. Local Vite proxy (sin CORS, sin rate-limit)
  if (isLocalDevHost()) {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 15000);
      const res = await fetch(
        `/api/lecturas/rss-fetch?url=${encodeURIComponent(rssUrl)}&limit=${limit}`,
        { signal: controller.signal }
      );
      window.clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        if (data?.ok && Array.isArray(data.items) && data.items.length > 0) {
          return data.items as RawRssItem[];
        }
      }
    } catch {
      // cae al siguiente método
    }
  }

  // 2. Supabase Edge Function propia (youapptv.com / APK Android · US$ 0)
  const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
  const supabaseAnon = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();
  if (supabaseUrl && /^https?:\/\//i.test(supabaseUrl)) {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 15000);
      const headers: Record<string, string> = {};
      if (supabaseAnon) headers.apikey = supabaseAnon;
      const res = await fetch(
        `${supabaseUrl.replace(/\/$/, '')}/functions/v1/lecturas-rss?url=${encodeURIComponent(rssUrl)}&limit=${limit}`,
        { signal: controller.signal, headers }
      );
      window.clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        if (data?.ok && Array.isArray(data.items) && data.items.length > 0) {
          return data.items as RawRssItem[];
        }
      }
    } catch {
      // cae a rss2json
    }
  }

  // 3. Fallback público rss2json
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5500);
    const res = await fetch(
      `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(rssUrl)}`,
      { signal: controller.signal }
    );
    window.clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      if (data?.status === 'ok' && Array.isArray(data?.items) && data.items.length > 0) {
        return data.items as RawRssItem[];
      }
    }
  } catch {
    // ignore
  }
  return [];
}

async function fetchPortalViaRss2Json(
  def: (typeof PORTAL_FEED_DEFS)[number],
  perPortal: number
): Promise<LecturaItem[]> {
  const urlsToTry = [def.rssUrl, ...(def.fallbackRssUrl ? [def.fallbackRssUrl] : [])];
  const faviconUrl = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(def.domain)}&sz=64`;
  for (const rssUrl of urlsToTry) {
    try {
      const rawItems = await fetchRssItemsDirect(rssUrl, perPortal);
      if (rawItems.length === 0) continue;
      const nowIso = new Date().toISOString();
      const sortedRaw = [...rawItems].sort((a, b) => {
        const ta = typeof a?.pubDate === 'string' ? Date.parse(a.pubDate) || 0 : 0;
        const tb = typeof b?.pubDate === 'string' ? Date.parse(b.pubDate) || 0 : 0;
        return tb - ta;
      });
      return sortedRaw.slice(0, perPortal).map((it, idx): LecturaItem => {
        const rawTitle = stripHtmlText(it?.title || def.name);
        const dashIdx = rawTitle.lastIndexOf(' - ');
        const cleanTitle =
          dashIdx > 20 && rawTitle.slice(dashIdx + 3).trim().length <= 42
            ? rawTitle.slice(0, dashIdx).trim()
            : rawTitle;
        const thumb =
          (typeof it?.thumbnail === 'string' && /^https?:\/\//i.test(it.thumbnail) && it.thumbnail) ||
          (typeof it?.enclosure?.link === 'string' &&
            /^https?:\/\//i.test(it.enclosure.link) &&
            it.enclosure.link) ||
          '';
        return {
          id: `portal-${def.id}-${idx}-${String(it?.link || '').slice(-12)}`,
          url: String(it?.link || def.homeUrl),
          title: cleanTitle.slice(0, 160),
          description: stripHtmlText(it?.description || '').slice(0, 220),
          sourceName: def.name,
          domain: def.domain,
          thumbnailUrl: thumb,
          faviconUrl,
          publishedAt: typeof it?.pubDate === 'string' ? it.pubDate : null,
          topic: 'Actualidad',
          read: false,
          favorite: false,
          embeddable: false,
          addedAt: nowIso
        };
      });
    } catch {
      // try next url
    }
  }
  return [];
}

/** Obtiene las últimas notas en vivo de cada portal (caché 10 min · local Vite API o fallback CORS público) */
export async function fetchPortalsLatest(perPortal = 9, forceRefresh = false): Promise<PortalLatestGroup[]> {
  if (!forceRefresh) {
    const cached = loadCachedPortalsLatest();
    if (cached && cached.some((g) => g.items.length > 0)) {
      return cached;
    }
  }

  const baseIds = new Set(PORTAL_FEED_DEFS.map((p) => p.id));
  const baseDomains = new Set(PORTAL_FEED_DEFS.map((p) => p.domain.toLowerCase()));
  const customDefs = loadCustomPortals().filter(
    (c) => !baseIds.has(c.id) && !baseDomains.has(c.domain.toLowerCase())
  );
  const fetchCustomGroups = async (): Promise<PortalLatestGroup[]> => {
    if (customDefs.length === 0) return [];
    const customOut: PortalLatestGroup[] = [];
    for (let i = 0; i < customDefs.length; i += 2) {
      const batch = customDefs.slice(i, i + 2);
      const res = await Promise.all(batch.map((def) => fetchSinglePortalLatest(def, perPortal)));
      customOut.push(...res);
    }
    return customOut;
  };

  // 1. Middleware local Vite (localhost / LAN Wi-Fi) — ultra rápido y sin límites CORS
  if (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1' ||
      /^192\.168\./.test(window.location.hostname))
  ) {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 6500);
      const [res, customGroups] = await Promise.all([
        fetch(`/api/lecturas/portals-latest?perPortal=${perPortal}`, {
          signal: controller.signal
        }),
        fetchCustomGroups()
      ]);
      window.clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        if (data?.ok && Array.isArray(data.sections) && data.sections.length > 0) {
          const nowIso = new Date().toISOString();
          const baseGroups: PortalLatestGroup[] = data.sections.map((sec: any) => {
            const faviconUrl = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(sec.domain)}&sz=64`;
            return {
              portalId: sec.portalId,
              portalName: sec.portalName,
              domain: sec.domain,
              homeUrl: sec.homeUrl,
              items: (Array.isArray(sec.items) ? sec.items : []).slice(0, perPortal).map(
                (it: any, idx: number): LecturaItem => ({
                  id: `portal-${sec.portalId}-${idx}-${String(it.url || '').slice(-12)}`,
                  url: String(it.url || sec.homeUrl),
                  title: String(it.title || sec.portalName).slice(0, 160),
                  description: String(it.description || '').slice(0, 220),
                  sourceName: sec.portalName,
                  domain: sec.domain,
                  thumbnailUrl: typeof it.thumbnailUrl === 'string' ? it.thumbnailUrl : '',
                  faviconUrl,
                  publishedAt: typeof it.publishedAt === 'string' ? it.publishedAt : null,
                  topic: 'Actualidad',
                  read: false,
                  favorite: false,
                  embeddable: false,
                  addedAt: nowIso
                })
              )
            };
          });
          const merged = [...customGroups, ...baseGroups];
          if (merged.some((g) => g.items.length > 0)) {
            saveCachedPortalsLatest(merged);
            return merged;
          }
        }
      }
    } catch {
      // cae al fallback CORS público
    }
  }

  // 2. Fallback público CORS-friendly (youapptv.com / APK Android) en tandas de 2 para evitar 429
  const allDefs = [...customDefs, ...PORTAL_FEED_DEFS];
  const groups: PortalLatestGroup[] = [];
  for (let i = 0; i < allDefs.length; i += 2) {
    const batch = allDefs.slice(i, i + 2);
    const results = await Promise.all(
      batch.map((def) => fetchSinglePortalLatest(def, perPortal))
    );
    groups.push(...results);
  }
  if (groups.some((g) => g.items.length > 0)) {
    saveCachedPortalsLatest(groups);
  }
  return groups;
}

export function loadCachedCountryPortals(countryCode: string): PortalLatestGroup[] | null {
  if (!countryCode || countryCode === 'AR') return loadCachedPortalsLatest();
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${PORTALS_CACHE_KEY}_${countryCode}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.groups)) return null;
    if (typeof parsed.expiresAt === 'number' && parsed.expiresAt > Date.now()) {
      return parsed.groups as PortalLatestGroup[];
    }
    return null;
  } catch {
    return null;
  }
}

function saveCachedCountryPortals(countryCode: string, groups: PortalLatestGroup[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      `${PORTALS_CACHE_KEY}_${countryCode}`,
      JSON.stringify({
        groups,
        expiresAt: Date.now() + PORTALS_CACHE_TTL_MS
      })
    );
  } catch {
    // ignore quota
  }
}

/** Carga los diarios más importantes del país seleccionado (Argentina = 15 + custom, resto LATAM = 5 por país · caché 10 min · US$ 0) */
export async function fetchCountryPortalsLatest(
  countryCode: string,
  perPortal = 9,
  forceRefresh = false
): Promise<PortalLatestGroup[]> {
  if (!countryCode || countryCode === 'AR') {
    return fetchPortalsLatest(perPortal, forceRefresh);
  }
  if (!forceRefresh) {
    const cached = loadCachedCountryPortals(countryCode);
    if (cached && cached.some((g) => g.items.length > 0)) {
      return cached;
    }
  }
  const country = getLatamCountryByCode(countryCode);
  const defs = country.portals;
  if (defs.length === 0) return fetchPortalsLatest(perPortal, forceRefresh);

  const groups: PortalLatestGroup[] = [];
  for (let i = 0; i < defs.length; i += 2) {
    const batch = defs.slice(i, i + 2);
    const results = await Promise.all(
      batch.map((def) => fetchSinglePortalLatest(def, perPortal))
    );
    groups.push(...results);
  }
  if (groups.some((g) => g.items.length > 0)) {
    saveCachedCountryPortals(countryCode, groups);
  }
  return groups;
}

const TOPIC_KEYWORDS_MAP: Record<string, string[]> = {
  actualidad: ['gobierno', 'presidente', 'congreso', 'senado', 'diputados', 'justicia', 'política', 'politica', 'elecciones'],
  economia: ['economía', 'economia', 'dólar', 'dolar', 'inflación', 'inflacion', 'bcra', 'fmi', 'merval', 'riesgo país', 'salarios', 'impuestos', 'finanzas', 'tarifas', 'reservas', 'pbi', 'cepo', 'devaluación', 'exportaciones'],
  cultura: ['cultura', 'cine', 'película', 'pelicula', 'música', 'musica', 'recital', 'teatro', 'literatura', 'museo', 'festival', 'espectáculo', 'espectaculo', 'óscar', 'oscar', 'cantante', 'actor', 'actriz', 'novela'],
  deportes: ['deporte', 'deportes', 'fútbol', 'futbol', 'goles', 'selección argentina', 'seleccion argentina', 'messi', 'boca juniors', 'river plate', 'racing', 'independiente', 'san lorenzo', 'libertadores', 'sudamericana', 'champions', 'tenis', 'básquet', 'basquet', 'nba', 'fórmula 1', 'formula 1', 'colapinto', 'rugby', 'pumas', 'mundial', 'copa américa', 'copa argentina', 'arquero', 'delantero', 'superclásico', 'superclasico', 'torneo apertura', 'torneo clausura', 'liga profesional'],
  ciencia: ['ciencia', 'científico', 'cientifico', 'científicos', 'cientificos', 'nasa', 'espacio', 'medicina', 'descubrimiento', 'cambio climático', 'vacuna', 'conicet', 'planeta', 'biología', 'física', 'astronomía', 'satélite', 'satelite'],
  tecnologia: ['tecnología', 'tecnologia', 'inteligencia artificial', 'openai', 'chatgpt', 'gemini', 'iphone', 'android', 'whatsapp', 'software', 'celulares', 'smartphone', 'ciberseguridad', 'robot', 'streaming', 'gaming', 'videojuego', 'videojuegos']
};

const TOPIC_RSS_FEEDS: Record<string, Array<{ rssUrl: string; sourceHint?: string }>> = {
  actualidad: [
    { rssUrl: 'https://news.google.com/rss?hl=es-419&gl=AR&ceid=AR:es-419' }
  ],
  economia: [
    { rssUrl: 'https://www.clarin.com/rss/economia/', sourceHint: 'Clarín' },
    { rssUrl: 'https://news.google.com/rss/search?q=economia+argentina&hl=es-419&gl=AR&ceid=AR:es-419' }
  ],
  cultura: [
    { rssUrl: 'https://www.clarin.com/rss/cultura/', sourceHint: 'Clarín' },
    { rssUrl: 'https://news.google.com/rss/headlines/section/topic/ENTERTAINMENT?hl=es-419&gl=AR&ceid=AR:es-419' }
  ],
  deportes: [
    { rssUrl: 'https://www.clarin.com/rss/deportes/', sourceHint: 'Clarín' },
    { rssUrl: 'https://news.google.com/rss/headlines/section/topic/SPORTS?hl=es-419&gl=AR&ceid=AR:es-419' }
  ],
  ciencia: [
    { rssUrl: 'https://news.google.com/rss/headlines/section/topic/SCIENCE?hl=es-419&gl=AR&ceid=AR:es-419' }
  ],
  tecnologia: [
    { rssUrl: 'https://www.clarin.com/rss/tecnologia/', sourceHint: 'Clarín' },
    { rssUrl: 'https://news.google.com/rss/search?q=tecnologia+inteligencia+artificial&hl=es-419&gl=AR&ceid=AR:es-419' }
  ]
};

function normalizeTopicKey(topic: string): string {
  return topic
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function hasWholeWord(haystack: string, keyword: string): boolean {
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?:^|[^a-záéíóúñ0-9])${escaped}(?:$|[^a-záéíóúñ0-9])`, 'i');
  return re.test(haystack);
}

const TOPIC_QUERY_STOPWORDS = new Set([
  'los', 'las', 'del', 'con', 'por', 'para', 'una', 'uno', 'unos', 'unas', 'que', 'hoy', 'ayer', 'mas', 'sobre', 'como', 'noticias', 'ultima', 'ultimas'
]);

/** Filtra noticias ya cargadas de los 15 portales que corresponden a un tema (coincidencia estricta por palabra completa) */
export function matchPortalItemsByTopic(
  groups: PortalLatestGroup[],
  topic: string,
  limit = 18
): LecturaItem[] {
  const key = normalizeTopicKey(topic);
  if (!key || key === 'portales' || key === 'todas') return [];
  const customWords = key
    .split(/[^a-z0-9ñ]+/)
    .filter((w) => w.length >= 3 && !TOPIC_QUERY_STOPWORDS.has(w));
  const kws =
    TOPIC_KEYWORDS_MAP[key] ||
    (customWords.length > 0 ? Array.from(new Set([key, ...customWords])) : [key]);
  const all: LecturaItem[] = [];
  for (const g of groups) {
    const isSportsOutlet = g.domain.includes('ole.com.ar') || g.domain.includes('tycsports.com');
    for (const it of g.items) {
      if (key === 'actualidad') {
        all.push({ ...it, topic });
        continue;
      }
      if (key === 'deportes' && isSportsOutlet) {
        all.push({ ...it, topic });
        continue;
      }
      const hay = normalizeTopicKey(`${it.title} ${it.description}`);
      if (kws.some((kw) => hasWholeWord(hay, normalizeTopicKey(kw)))) {
        all.push({ ...it, topic });
      }
    }
  }
  return all
    .sort((a, b) => {
      const ha = a.thumbnailUrl ? 1 : 0;
      const hb = b.thumbnailUrl ? 1 : 0;
      if (ha !== hb) return hb - ha;
      const ta = a.publishedAt ? Date.parse(a.publishedAt) || 0 : 0;
      const tb = b.publishedAt ? Date.parse(b.publishedAt) || 0 : 0;
      return tb - ta;
    })
    .slice(0, limit);
}

const topicLiveCache = new Map<string, { items: LecturaItem[]; expiresAt: number }>();

/** Trae noticias en vivo por RSS para cualquier tema (Economía, Deportes, Cultura, Ciencia, Tecnología o tema custom · US$ 0) */
export async function fetchTopicLatestNews(
  topic: string,
  limit = 18,
  forceRefresh = false
): Promise<LecturaItem[]> {
  const cleanTopic = topic.trim();
  if (!cleanTopic) return [];
  const key = normalizeTopicKey(cleanTopic);
  const now = Date.now();
  if (!forceRefresh) {
    const cached = topicLiveCache.get(key);
    if (cached && cached.expiresAt > now) {
      return cached.items;
    }
  }

  const isCustomTopic = !TOPIC_RSS_FEEDS[key];
  const feedDefs: Array<{ rssUrl: string; sourceHint?: string; filterByTopic?: boolean }> =
    TOPIC_RSS_FEEDS[key] || [
      {
        rssUrl: `https://news.google.com/rss/search?q=${encodeURIComponent(cleanTopic)}&hl=es-419&gl=AR&ceid=AR:es-419`
      },
      // Feeds directos con fotos HD reales filtrados por el tema del usuario
      { rssUrl: 'https://www.infobae.com/arc/outboundfeeds/rss/', sourceHint: 'Infobae', filterByTopic: true },
      { rssUrl: 'https://www.clarin.com/rss/lo-ultimo/', sourceHint: 'Clarín', filterByTopic: true },
      { rssUrl: 'https://www.lanacion.com.ar/arc/outboundfeeds/rss/', sourceHint: 'La Nación', filterByTopic: true }
    ];

  const customWords = key
    .split(/[^a-z0-9ñ]+/)
    .filter((w) => w.length >= 3 && !TOPIC_QUERY_STOPWORDS.has(w));
  const filterWords = customWords.length > 0 ? customWords : [key];

  const fetchedBatches = await Promise.all(
    feedDefs.map(async (fdef): Promise<LecturaItem[]> => {
      try {
        const rawItems = await fetchRssItemsDirect(fdef.rssUrl, fdef.filterByTopic ? 24 : limit);
        if (rawItems.length === 0) return [];

        const nowIso = new Date().toISOString();
        const mappedList = rawItems.map((it, idx): LecturaItem => {
          const rawTitle = stripHtmlText(it?.title || cleanTopic);
          const dashIdx = rawTitle.lastIndexOf(' - ');
          const hasGNewsSuffix = !fdef.sourceHint && dashIdx > 20 && rawTitle.slice(dashIdx + 3).trim().length <= 40;
          const title = hasGNewsSuffix ? rawTitle.slice(0, dashIdx).trim() : rawTitle;
          const sourceName =
            fdef.sourceHint ||
            (hasGNewsSuffix ? rawTitle.slice(dashIdx + 3).trim() : 'Noticias');
          const url = String(it?.link || '');
          let domain =
            fdef.sourceHint === 'Clarín'
              ? 'clarin.com'
              : fdef.sourceHint === 'Infobae'
              ? 'infobae.com'
              : fdef.sourceHint === 'La Nación'
              ? 'lanacion.com.ar'
              : 'news.google.com';
          try {
            domain = new URL(url).hostname.replace(/^www\./i, '');
          } catch {
            // keep default
          }
          const thumb =
            (typeof it?.thumbnail === 'string' && /^https?:\/\//i.test(it.thumbnail) && it.thumbnail) ||
            (typeof it?.enclosure?.link === 'string' &&
              /^https?:\/\//i.test(it.enclosure.link) &&
              it.enclosure.link) ||
            '';
          return {
            id: `topic-${key}-${fdef.sourceHint || 'gn'}-${idx}-${url.slice(-10)}`,
            url,
            title: title.slice(0, 160),
            description: stripHtmlText(it?.description || '').slice(0, 220),
            sourceName,
            domain,
            thumbnailUrl: thumb,
            faviconUrl: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`,
            publishedAt: typeof it?.pubDate === 'string' ? it.pubDate : null,
            topic: cleanTopic,
            read: false,
            favorite: false,
            embeddable: false,
            addedAt: nowIso
          };
        });
        if (isCustomTopic && fdef.filterByTopic) {
          return mappedList.filter((item) => {
            const hay = normalizeTopicKey(`${item.title} ${item.description}`);
            return filterWords.some((w) => hasWholeWord(hay, w));
          });
        }
        return mappedList;
      } catch {
        return [];
      }
    })
  );

  const seen = new Set<string>();
  const combined: LecturaItem[] = [];
  for (const batch of fetchedBatches) {
    for (const item of batch) {
      if (!item.url || seen.has(item.url)) continue;
      seen.add(item.url);
      combined.push(item);
    }
  }
  const mapped = combined
    .sort((a, b) => {
      const ha = a.thumbnailUrl ? 1 : 0;
      const hb = b.thumbnailUrl ? 1 : 0;
      if (ha !== hb) return hb - ha;
      const ta = a.publishedAt ? Date.parse(a.publishedAt) || 0 : 0;
      const tb = b.publishedAt ? Date.parse(b.publishedAt) || 0 : 0;
      return tb - ta;
    })
    .slice(0, limit);

  if (mapped.length > 0) {
    topicLiveCache.set(key, { items: mapped, expiresAt: now + 8 * 60 * 1000 });
  }
  return mapped;
}

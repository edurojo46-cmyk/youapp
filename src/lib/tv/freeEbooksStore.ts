// ============================================================================
// YOUAPP YOUBOOKS V1 — Biblioteca Digital de Punteros Legales (US$ 0)
// - Solo catálogo, metadatos, portadas y enlaces a bibliotecas originales.
// - Nunca copia ni re-aloja libros completos en servidores propios.
// - Distingue explícitamente fuente y tipo de acceso (resguardo FNA / Argentina).
// ============================================================================

import type { LecturaItem } from './youLecturasStore';

export type YouBookSourceName = 'Project Gutenberg' | 'Wikisource' | 'Elejandría';
export type YouBookAccessType =
  | 'Dominio público · Origen'
  | 'Licencia abierta · Origen'
  | 'Lectura gratuita · Origen';

export interface FreeEbookItem {
  id: string;
  gutenbergId?: number;
  title: string;
  author: string;
  category: string;
  sourceName: YouBookSourceName;
  accessType: YouBookAccessType;
  coverUrl: string;
  readUrl: string;
  epubUrl?: string;
  downloadCount?: number;
}

export interface YouBooksPartnerLibrary {
  id: string;
  name: string;
  stage: string;
  desc: string;
  url: string;
}

export const YOUBOOKS_STAGE1_AND_PUBLIC_LIBRARIES: YouBooksPartnerLibrary[] = [
  {
    id: 'gutenberg',
    name: 'Project Gutenberg',
    stage: 'Etapa 1',
    desc: 'Clásicos en dominio público',
    url: 'https://www.gutenberg.org/browse/languages/es'
  },
  {
    id: 'wikisource',
    name: 'Wikisource ES',
    stage: 'Etapa 1',
    desc: 'Literatura, historia y documentos',
    url: 'https://es.wikisource.org/'
  },
  {
    id: 'elejandria',
    name: 'Elejandría',
    stage: 'Etapa 1',
    desc: 'Clásicos en español (consulta en origen)',
    url: 'https://www.elejandria.com/'
  },
  {
    id: 'educar',
    name: 'Seguimos Leyendo (Educ.ar)',
    stage: 'Educación AR',
    desc: 'Biblioteca educativa argentina',
    url: 'https://www.educ.ar/recursos/151395/seguimos-leyendo'
  },
  {
    id: 'clacso',
    name: 'CLACSO',
    stage: 'Académica',
    desc: 'Ciencias sociales latinoamericanas',
    url: 'https://libreria.clacso.org/'
  },
  {
    id: 'scielo',
    name: 'SciELO Libros',
    stage: 'Acceso abierto',
    desc: 'Libros científicos y universitarios',
    url: 'https://books.scielo.org/es/'
  },
  {
    id: 'bn',
    name: 'Biblioteca Nacional AR',
    stage: 'Patrimonio',
    desc: 'Obras históricas digitalizadas',
    url: 'https://www.bn.gov.ar/'
  },
  {
    id: 'bcn',
    name: 'Biblioteca del Congreso',
    stage: 'Ciudadanía',
    desc: 'Publicaciones argentinas gratuitas',
    url: 'https://bcn.gob.ar/la-biblioteca/publicaciones'
  }
];

/** Catálogo inicial curado de YouBooks V1 (clásicos en español · consulta en biblioteca original) */
export const YOUBOOKS_CURATED_CLASSICS: FreeEbookItem[] = [
  {
    id: 'pg-14765',
    gutenbergId: 14765,
    title: 'El gaucho Martín Fierro',
    author: 'José Hernández',
    category: 'Literatura',
    sourceName: 'Project Gutenberg',
    accessType: 'Dominio público · Origen',
    coverUrl: 'https://covers.openlibrary.org/b/id/3362684-M.jpg',
    readUrl: 'https://www.gutenberg.org/ebooks/14765',
    epubUrl: 'https://www.gutenberg.org/ebooks/14765.epub3.images'
  },
  {
    id: 'pg-2000',
    gutenbergId: 2000,
    title: 'Don Quijote de la Mancha',
    author: 'Miguel de Cervantes',
    category: 'Literatura',
    sourceName: 'Project Gutenberg',
    accessType: 'Dominio público · Origen',
    coverUrl: 'https://covers.openlibrary.org/b/id/14428305-M.jpg',
    readUrl: 'https://www.gutenberg.org/ebooks/2000',
    epubUrl: 'https://www.gutenberg.org/ebooks/2000.epub3.images'
  },
  {
    id: 'ws-facundo',
    title: 'Facundo (Civilización y barbarie)',
    author: 'Domingo F. Sarmiento',
    category: 'Historia',
    sourceName: 'Wikisource',
    accessType: 'Licencia abierta · Origen',
    coverUrl: 'https://covers.openlibrary.org/b/id/103467-M.jpg',
    readUrl: 'https://es.wikisource.org/wiki/Facundo'
  },
  {
    id: 'pg-1619',
    gutenbergId: 1619,
    title: 'La Celestina',
    author: 'Fernando de Rojas',
    category: 'Literatura',
    sourceName: 'Project Gutenberg',
    accessType: 'Dominio público · Origen',
    coverUrl: 'https://covers.openlibrary.org/b/id/8235224-M.jpg',
    readUrl: 'https://www.gutenberg.org/ebooks/1619',
    epubUrl: 'https://www.gutenberg.org/ebooks/1619.epub3.images'
  },
  {
    id: 'ws-quiroga',
    title: 'Cuentos de amor de locura y de muerte',
    author: 'Horacio Quiroga',
    category: 'Literatura',
    sourceName: 'Wikisource',
    accessType: 'Licencia abierta · Origen',
    coverUrl: 'https://covers.openlibrary.org/b/id/99816-M.jpg',
    readUrl: 'https://es.wikisource.org/wiki/Cuentos_de_amor_de_locura_y_de_muerte'
  },
  {
    id: 'el-arte-guerra',
    title: 'El arte de la guerra',
    author: 'Sun Tzu',
    category: 'Filosofía',
    sourceName: 'Elejandría',
    accessType: 'Lectura gratuita · Origen',
    coverUrl: 'https://covers.openlibrary.org/b/id/13723515-M.jpg',
    readUrl: 'https://www.elejandria.com/libro/el-arte-de-la-guerra/sun-tzu/35'
  },
  {
    id: 'el-divina-comedia',
    title: 'La Divina Comedia',
    author: 'Dante Alighieri',
    category: 'Poesía',
    sourceName: 'Elejandría',
    accessType: 'Lectura gratuita · Origen',
    coverUrl: 'https://covers.openlibrary.org/b/id/11621024-M.jpg',
    readUrl: 'https://www.elejandria.com/libro/la-divina-comedia/dante-alighieri/58'
  }
];

const EBOOKS_CACHE_KEY = 'youapp_youbooks_catalog_v4';
const MY_LIBRARY_KEY = 'youapp_youbooks_my_library_v1';
const EBOOKS_CACHE_TTL_MS = 30 * 60 * 1000;

function inferBookCategory(subjects: unknown): string {
  const txt = Array.isArray(subjects) ? subjects.join(' ').toLowerCase() : '';
  if (/history|historia|biograph|argentin|spain|america/.test(txt)) return 'Historia';
  if (/philosoph|ethics|filosof/.test(txt)) return 'Filosofía';
  if (/poetry|poems|poes/.test(txt)) return 'Poesía';
  if (/science|educat|math|physics|biolog/.test(txt)) return 'Educación';
  return 'Literatura';
}

function mapGutendexBook(raw: any): FreeEbookItem | null {
  const gid = Number(raw?.id);
  const title = typeof raw?.title === 'string' ? raw.title.trim() : '';
  if (!Number.isFinite(gid) || !title) return null;
  const formats = raw?.formats && typeof raw.formats === 'object' ? raw.formats : {};
  const epubUrl =
    formats['application/epub+zip'] || `https://www.gutenberg.org/ebooks/${gid}.epub3.images`;
  const rawAuthor =
    Array.isArray(raw?.authors) && raw.authors[0]?.name ? String(raw.authors[0].name) : 'Autor clásico';
  const authorParts = rawAuthor
    .split(',')
    .map((s: string) => s.trim())
    .filter(Boolean);
  const author = authorParts.length >= 2 ? `${authorParts[1]} ${authorParts[0]}` : rawAuthor;

  return {
    id: `pg-${gid}`,
    gutenbergId: gid,
    title: title.slice(0, 130),
    author: author.slice(0, 80),
    category: inferBookCategory(raw?.subjects),
    sourceName: 'Project Gutenberg',
    accessType: 'Dominio público · Origen',
    coverUrl: '',
    readUrl: `https://www.gutenberg.org/ebooks/${gid}`,
    epubUrl,
    downloadCount: Number(raw?.download_count || 0)
  };
}

export function loadMyYouBooks(): FreeEbookItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(MY_LIBRARY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as FreeEbookItem[]) : [];
  } catch {
    return [];
  }
}

export function toggleMyYouBook(book: FreeEbookItem): { list: FreeEbookItem[]; saved: boolean } {
  const prev = loadMyYouBooks();
  const exists = prev.some((b) => b.id === book.id || b.readUrl === book.readUrl);
  const next = exists
    ? prev.filter((b) => b.id !== book.id && b.readUrl !== book.readUrl)
    : [book, ...prev].slice(0, 80);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(MY_LIBRARY_KEY, JSON.stringify(next));
    } catch {
      // ignore quota
    }
  }
  return { list: next, saved: !exists };
}

export function loadCachedFeaturedEbooks(): FreeEbookItem[] | null {
  if (typeof window === 'undefined') return YOUBOOKS_CURATED_CLASSICS;
  try {
    const raw = localStorage.getItem(EBOOKS_CACHE_KEY);
    if (!raw) return YOUBOOKS_CURATED_CLASSICS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed?.books) && typeof parsed.expiresAt === 'number' && parsed.expiresAt > Date.now()) {
      return parsed.books as FreeEbookItem[];
    }
    return YOUBOOKS_CURATED_CLASSICS;
  } catch {
    return YOUBOOKS_CURATED_CLASSICS;
  }
}

function saveCachedFeaturedEbooks(books: FreeEbookItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      EBOOKS_CACHE_KEY,
      JSON.stringify({ books, expiresAt: Date.now() + EBOOKS_CACHE_TTL_MS })
    );
  } catch {
    // ignore quota
  }
}

function mergeUniqueBooks(lists: FreeEbookItem[][], limit: number): FreeEbookItem[] {
  const seen = new Set<string>();
  const out: FreeEbookItem[] = [];
  for (const list of lists) {
    for (const b of list) {
      const key = b.id.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(b);
      if (out.length >= limit) return out;
    }
  }
  return out;
}

const openLibraryCoverMemo = new Map<string, string>();

async function lookupOpenLibraryCover(title: string, author: string): Promise<string> {
  const key = `${title.toLowerCase().slice(0, 48)}|${author.toLowerCase().slice(0, 32)}`;
  if (openLibraryCoverMemo.has(key)) return openLibraryCoverMemo.get(key) || '';
  try {
    const cleanTitle = title.replace(/\s*[-–—:(].*$/, '').trim().slice(0, 60);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4500);
    const qs = new URLSearchParams({ title: cleanTitle, limit: '1' });
    if (author && author !== 'Wikisource en español' && author !== 'Autor clásico') {
      qs.set('author', author.split(/\s+/).slice(-1)[0] || '');
    }
    const res = await fetch(`https://openlibrary.org/search.json?${qs.toString()}`, {
      signal: controller.signal
    });
    window.clearTimeout(timer);
    if (!res.ok) {
      openLibraryCoverMemo.set(key, '');
      return '';
    }
    const data = await res.json();
    const cid = data?.docs?.[0]?.cover_i;
    const url = Number.isFinite(Number(cid))
      ? `https://covers.openlibrary.org/b/id/${cid}-M.jpg`
      : '';
    openLibraryCoverMemo.set(key, url);
    return url;
  } catch {
    openLibraryCoverMemo.set(key, '');
    return '';
  }
}

async function enrichMissingCovers(books: FreeEbookItem[], maxLookups = 10): Promise<FreeEbookItem[]> {
  const missing = books.filter((b) => !b.coverUrl).slice(0, maxLookups);
  if (missing.length === 0) return books;
  const resolved = await Promise.all(
    missing.map(async (b) => ({
      id: b.id,
      coverUrl: await lookupOpenLibraryCover(b.title, b.author)
    }))
  );
  const byId = new Map(resolved.filter((r) => Boolean(r.coverUrl)).map((r) => [r.id, r.coverUrl]));
  if (byId.size === 0) return books;
  return books.map((b) => (b.coverUrl ? b : { ...b, coverUrl: byId.get(b.id) || '' }));
}

export async function fetchFeaturedSpanishEbooks(limit = 24): Promise<FreeEbookItem[]> {
  const cached = loadCachedFeaturedEbooks();
  if (cached && cached.length > YOUBOOKS_CURATED_CLASSICS.length) {
    return cached.slice(0, limit);
  }

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 9000);
    const res = await fetch('https://gutendex.com/books/?languages=es', {
      signal: controller.signal
    });
    window.clearTimeout(timer);
    if (!res.ok) return YOUBOOKS_CURATED_CLASSICS.slice(0, limit);
    const data = await res.json();
    const mapped = (Array.isArray(data?.results) ? data.results : [])
      .map(mapGutendexBook)
      .filter((b: FreeEbookItem | null): b is FreeEbookItem => Boolean(b));
    const combined = mergeUniqueBooks([YOUBOOKS_CURATED_CLASSICS, mapped], limit);
    const enriched = await enrichMissingCovers(combined, 10);
    if (enriched.length > YOUBOOKS_CURATED_CLASSICS.length) {
      saveCachedFeaturedEbooks(enriched);
    }
    return enriched;
  } catch {
    return YOUBOOKS_CURATED_CLASSICS.slice(0, limit);
  }
}

async function searchWikisourceEs(query: string, limit = 8): Promise<FreeEbookItem[]> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 6500);
    const url = `https://es.wikisource.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      query
    )}&srnamespace=0&srlimit=${limit}&format=json&origin=*`;
    const res = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) return [];
    const data = await res.json();
    const hits = Array.isArray(data?.query?.search) ? data.query.search : [];
    return hits.map((h: any): FreeEbookItem => {
      const title = String(h?.title || query).trim();
      const slug = encodeURIComponent(title.replace(/\s+/g, '_'));
      return {
        id: `ws-${h?.pageid || slug}`,
        title: title.slice(0, 130),
        author: 'Wikisource en español',
        category: 'Literatura',
        sourceName: 'Wikisource',
        accessType: 'Licencia abierta · Origen',
        coverUrl: '',
        readUrl: `https://es.wikisource.org/wiki/${slug}`
      };
    });
  } catch {
    return [];
  }
}

export async function searchFreeEbooks(query: string, limit = 24): Promise<FreeEbookItem[]> {
  const clean = query.trim();
  if (!clean) return fetchFeaturedSpanishEbooks(limit);

  const norm = clean
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const curatedMatches = YOUBOOKS_CURATED_CLASSICS.filter((b) =>
    `${b.title} ${b.author} ${b.category} ${b.sourceName}`
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .includes(norm)
  );

  const fetchGutenberg = async (url: string): Promise<FreeEbookItem[]> => {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 8500);
      const res = await fetch(url, { signal: controller.signal });
      window.clearTimeout(timer);
      if (!res.ok) return [];
      const data = await res.json();
      return (Array.isArray(data?.results) ? data.results : [])
        .map(mapGutendexBook)
        .filter((b: FreeEbookItem | null): b is FreeEbookItem => Boolean(b));
    } catch {
      return [];
    }
  };

  const [pgEs, wsEs] = await Promise.all([
    fetchGutenberg(`https://gutendex.com/books/?languages=es&search=${encodeURIComponent(clean)}`),
    searchWikisourceEs(clean, 8)
  ]);

  let pgFinal = pgEs;
  if (pgFinal.length === 0 && wsEs.length === 0 && curatedMatches.length === 0) {
    pgFinal = await fetchGutenberg(
      `https://gutendex.com/books/?search=${encodeURIComponent(clean)}`
    );
  }

  const merged = mergeUniqueBooks([curatedMatches, pgFinal, wsEs], limit);
  return enrichMissingCovers(merged, 8);
}

export async function fetchFreeEbookById(rawId: string): Promise<FreeEbookItem | null> {
  const clean = String(rawId || '').trim();
  if (!clean) return null;
  const curatedHit = YOUBOOKS_CURATED_CLASSICS.find(
    (b) => b.id === clean || String(b.gutenbergId || '') === clean
  );
  if (curatedHit) return curatedHit;

  const cached = loadCachedFeaturedEbooks();
  const cachedHit = cached?.find((b) => b.id === clean || String(b.gutenbergId || '') === clean);
  if (cachedHit) return cachedHit;

  const numId = Number(clean.replace(/^pg-/, ''));
  if (!Number.isFinite(numId) || numId <= 0) return null;
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`https://gutendex.com/books/${numId}`, { signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    return mapGutendexBook(data);
  } catch {
    return null;
  }
}

export function ebookToLecturaItem(book: FreeEbookItem): LecturaItem {
  const isGutenberg = book.sourceName === 'Project Gutenberg' && Boolean(book.gutenbergId);
  const viewerUrl = isGutenberg
    ? `https://www.gutenberg.org/ebooks/${book.gutenbergId}.html.images`
    : book.readUrl;
  return {
    id: `ebook-${book.id}`,
    url: viewerUrl,
    title: `${book.title} — ${book.author}`,
    description: `${book.sourceName} · ${book.accessType} · ${book.category}.`,
    sourceName: book.sourceName,
    domain:
      book.sourceName === 'Wikisource'
        ? 'es.wikisource.org'
        : book.sourceName === 'Elejandría'
        ? 'elejandria.com'
        : 'gutenberg.org',
    thumbnailUrl: book.coverUrl,
    faviconUrl:
      book.sourceName === 'Wikisource'
        ? 'https://www.google.com/s2/favicons?domain=es.wikisource.org&sz=64'
        : book.sourceName === 'Elejandría'
        ? 'https://www.google.com/s2/favicons?domain=elejandria.com&sz=64'
        : 'https://www.google.com/s2/favicons?domain=gutenberg.org&sz=64',
    publishedAt: null,
    topic: 'YouBooks',
    read: false,
    favorite: false,
    embeddable: isGutenberg,
    addedAt: new Date().toISOString()
  };
}

// ============================================================================
// YOUAPP YOUBOOKS V1 — Biblioteca Digital de Punteros Legales (US$ 0)
// - Solo catálogo, metadatos, portadas y enlaces a bibliotecas originales.
// - Nunca copia ni re-aloja libros completos en servidores propios.
// - Distingue explícitamente fuente y tipo de acceso (resguardo FNA / Argentina).
// ============================================================================

import type { LecturaItem } from './youLecturasStore';

export type YouBookSourceName = 'Project Gutenberg' | 'Wikisource' | 'Elejandría' | 'Open Library';
export type YouBookAccessType =
  | 'Dominio público · Origen'
  | 'Licencia abierta · Origen'
  | 'Préstamo gratuito · Origen'
  | 'Lectura gratuita · Origen';

export interface FreeEbookItem {
  id: string;
  gutenbergId?: number;
  iaId?: string;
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

/** Catálogo inicial curado de YouBooks V1 (9 obras 100% verificadas en vivo con capítulos en Wikisource ES · US$ 0) */
export const YOUBOOKS_CURATED_CLASSICS: FreeEbookItem[] = [
  {
    id: 'ws-martin-fierro',
    title: 'El gaucho Martín Fierro',
    author: 'José Hernández',
    category: 'Literatura',
    sourceName: 'Wikisource',
    accessType: 'Licencia abierta · Origen',
    coverUrl: 'https://covers.openlibrary.org/b/id/3362684-M.jpg',
    readUrl: 'https://es.wikisource.org/wiki/El_Gaucho_Mart%C3%ADn_Fierro_(1894)'
  },
  {
    id: 'ws-quijote',
    title: 'Don Quijote de la Mancha',
    author: 'Miguel de Cervantes',
    category: 'Literatura',
    sourceName: 'Wikisource',
    accessType: 'Licencia abierta · Origen',
    coverUrl: 'https://covers.openlibrary.org/b/id/14428305-M.jpg',
    readUrl: 'https://es.wikisource.org/wiki/El_ingenioso_hidalgo_Don_Quijote_de_la_Mancha_(1608)'
  },
  {
    id: 'ws-facundo',
    title: 'Facundo (Civilización y barbarie)',
    author: 'Domingo F. Sarmiento',
    category: 'Historia',
    sourceName: 'Wikisource',
    accessType: 'Licencia abierta · Origen',
    coverUrl: 'https://covers.openlibrary.org/b/id/103467-M.jpg',
    readUrl: 'https://es.wikisource.org/wiki/Facundo_(1874)'
  },
  {
    id: 'ws-celestina',
    title: 'La Celestina',
    author: 'Fernando de Rojas',
    category: 'Literatura',
    sourceName: 'Wikisource',
    accessType: 'Licencia abierta · Origen',
    coverUrl: 'https://covers.openlibrary.org/b/id/8235224-M.jpg',
    readUrl: 'https://es.wikisource.org/wiki/La_Celestina_(1913)'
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
    id: 'ws-divina-comedia',
    title: 'La Divina Comedia',
    author: 'Dante Alighieri',
    category: 'Poesía',
    sourceName: 'Wikisource',
    accessType: 'Licencia abierta · Origen',
    coverUrl: 'https://covers.openlibrary.org/b/id/11621024-M.jpg',
    readUrl: 'https://es.wikisource.org/wiki/La_Divina_Comedia_(traducci%C3%B3n_de_Manuel_Aranda_y_Sanju%C3%A1n)'
  },
  {
    id: 'ws-lazarillo',
    title: 'El Lazarillo de Tormes',
    author: 'Anónimo',
    category: 'Literatura',
    sourceName: 'Wikisource',
    accessType: 'Licencia abierta · Origen',
    coverUrl: '',
    readUrl: 'https://es.wikisource.org/wiki/El_Lazarillo_de_Tormes'
  },
  {
    id: 'ws-rimas-becquer',
    title: 'Rimas',
    author: 'Gustavo Adolfo Bécquer',
    category: 'Poesía',
    sourceName: 'Wikisource',
    accessType: 'Licencia abierta · Origen',
    coverUrl: '',
    readUrl: 'https://es.wikisource.org/wiki/Rimas_(B%C3%A9cquer,_1885)'
  },
  {
    id: 'ws-platero',
    title: 'Platero y yo',
    author: 'Juan Ramón Jiménez',
    category: 'Educación',
    sourceName: 'Wikisource',
    accessType: 'Licencia abierta · Origen',
    coverUrl: '',
    readUrl: 'https://es.wikisource.org/wiki/Platero_y_yo'
  }
];

const EBOOKS_CACHE_KEY = 'youapp_youbooks_catalog_v6';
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
  if (cached && cached.length >= YOUBOOKS_CURATED_CLASSICS.length && cached.some((b) => b.id === 'ws-lazarillo' && b.coverUrl)) {
    return cached.slice(0, limit);
  }
  const enriched = await enrichMissingCovers(YOUBOOKS_CURATED_CLASSICS.slice(0, limit), 6);
  saveCachedFeaturedEbooks(enriched);
  return enriched;
}

function normalizeBookSearchText(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

const BOOK_SEARCH_STOPWORDS = new Set([
  'los', 'las', 'del', 'con', 'por', 'para', 'una', 'uno', 'libro', 'libros', 'obra', 'obras', 'completo'
]);

function matchesBookQuery(query: string, title: string, author: string): boolean {
  const qNorm = normalizeBookSearchText(query);
  const hay = normalizeBookSearchText(`${title} ${author}`);
  if (!qNorm) return true;
  if (hay.includes(qNorm)) return true;
  const words = qNorm
    .split(/[^a-z0-9ñ]+/)
    .filter((w) => w.length >= 3 && !BOOK_SEARCH_STOPWORDS.has(w));
  if (words.length === 0) return hay.includes(qNorm);
  // Para nombres completos (ej. "jorge luis borges"), exige que coincida el apellido/última palabra clave o al menos 2 palabras
  const lastWord = words[words.length - 1];
  if (words.length >= 2) {
    const matchedCount = words.filter((w) => hay.includes(w)).length;
    return hay.includes(lastWord) || matchedCount >= 2;
  }
  return hay.includes(words[0]);
}

async function searchWikisourceEs(query: string, limit = 8): Promise<FreeEbookItem[]> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 6500);
    // Busca estrictamente en títulos (intitle:) para evitar menciones sueltas en sentencias o textos ajenos
    const url = `https://es.wikisource.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      `intitle:${query}`
    )}&srnamespace=0&srlimit=${limit}&format=json&origin=*`;
    const res = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) return [];
    const data = await res.json();
    const hits = Array.isArray(data?.query?.search) ? data.query.search : [];
    return hits
      .map((h: any): FreeEbookItem => {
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
      })
      .filter((b: FreeEbookItem) => matchesBookQuery(query, b.title, b.author));
  } catch {
    return [];
  }
}

async function searchOpenLibraryPublicBooks(query: string, limit = 14): Promise<FreeEbookItem[]> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8500);
    const urlEs = `https://openlibrary.org/search.json?q=${encodeURIComponent(
      query
    )}&language=spa&limit=${Math.min(28, limit * 2)}`;
    const res = await fetch(urlEs, { signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) return [];
    const data = await res.json();
    const docs: any[] = Array.isArray(data?.docs) ? data.docs : [];

    // Filtra estrictamente por coincidencia real en título o autor (cero resultados ajenos)
    const relevant = docs.filter((d) => {
      const title = String(d?.title || '');
      const author = Array.isArray(d?.author_name) ? d.author_name.join(' ') : '';
      return title && matchesBookQuery(query, title, author);
    });

    // Prioriza primero obras de dominio público legibles directo en visor (public_scan_b: true),
    // y si el autor tiene derechos vigentes (ej. Borges), muestra sus fichas oficiales en Open Library (préstamo/consulta en origen).
    const sorted = [...relevant].sort((a, b) => {
      const pa = a?.public_scan_b === true && Array.isArray(a?.ia) && a.ia[0] ? 2 : a?.cover_i ? 1 : 0;
      const pb = b?.public_scan_b === true && Array.isArray(b?.ia) && b.ia[0] ? 2 : b?.cover_i ? 1 : 0;
      return pb - pa;
    });

    return sorted.slice(0, limit).map((d: any): FreeEbookItem => {
      const isPublicScan = d?.public_scan_b === true && Array.isArray(d?.ia) && Boolean(d.ia[0]);
      const iaId = isPublicScan ? String(d.ia[0]) : undefined;
      const workKey = typeof d?.key === 'string' ? d.key : '';
      const cid = Number(d?.cover_i);
      const coverUrl =
        Number.isFinite(cid) && cid > 0 ? `https://covers.openlibrary.org/b/id/${cid}-M.jpg` : '';
      const author =
        Array.isArray(d?.author_name) && d.author_name[0]
          ? String(d.author_name[0])
          : 'Open Library';
      return {
        id: iaId ? `ol-${iaId}` : `ol-w-${workKey.replace(/[^a-z0-9]/gi, '') || Math.random().toString(36).slice(2, 8)}`,
        iaId,
        title: String(d.title || query).slice(0, 130),
        author: author.slice(0, 80),
        category: inferBookCategory(d.subject),
        sourceName: 'Open Library',
        accessType: isPublicScan ? 'Dominio público · Origen' : 'Préstamo gratuito · Origen',
        coverUrl,
        readUrl: iaId
          ? `https://archive.org/details/${encodeURIComponent(iaId)}`
          : `https://openlibrary.org${workKey || `/search?q=${encodeURIComponent(query)}`}`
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

  const [olBooks, wsEs] = await Promise.all([
    searchOpenLibraryPublicBooks(clean, 14),
    searchWikisourceEs(clean, 10)
  ]);
  const merged = mergeUniqueBooks([curatedMatches, olBooks, wsEs], limit);
  return enrichMissingCovers(merged, 6);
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
  const isArchiveEmbed = book.sourceName === 'Open Library' && Boolean(book.iaId);
  const viewerUrl = isArchiveEmbed
    ? `https://archive.org/embed/${encodeURIComponent(book.iaId!)}`
    : book.readUrl;
  const domain =
    book.sourceName === 'Wikisource'
      ? 'es.wikisource.org'
      : book.sourceName === 'Open Library'
      ? 'archive.org'
      : book.sourceName === 'Elejandría'
      ? 'elejandria.com'
      : 'gutenberg.org';
  return {
    id: `ebook-${book.id}`,
    url: viewerUrl,
    title: `${book.title} — ${book.author}`,
    description: `${book.sourceName} · ${book.accessType} · ${book.category}.`,
    sourceName: book.sourceName,
    domain,
    thumbnailUrl: book.coverUrl,
    faviconUrl: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`,
    publishedAt: null,
    topic: 'YouBooks',
    read: false,
    favorite: false,
    embeddable: isArchiveEmbed,
    addedAt: new Date().toISOString()
  };
}

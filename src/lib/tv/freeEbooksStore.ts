// ============================================================================
// YOUAPP LIBROS GRATIS V1 — Project Gutenberg / Gutendex (Dominio Público · US$ 0)
// - Libros completos 100% legales y gratuitos sin alojar archivos ni pagar APIs.
// ============================================================================

import type { LecturaItem } from './youLecturasStore';

export interface FreeEbookItem {
  id: number;
  title: string;
  author: string;
  coverUrl: string;
  htmlUrl: string;
  epubUrl: string;
  gutenbergUrl: string;
  downloadCount: number;
}

const EBOOKS_CACHE_KEY = 'youapp_free_ebooks_es_v1';
const EBOOKS_CACHE_TTL_MS = 30 * 60 * 1000;

function mapGutendexBook(raw: any): FreeEbookItem | null {
  const id = Number(raw?.id);
  const title = typeof raw?.title === 'string' ? raw.title.trim() : '';
  if (!Number.isFinite(id) || !title) return null;
  const formats = raw?.formats && typeof raw.formats === 'object' ? raw.formats : {};
  const htmlUrl =
    formats['text/html'] ||
    formats['text/html; charset=utf-8'] ||
    formats['text/html; charset=iso-8859-1'] ||
    `https://www.gutenberg.org/ebooks/${id}.html.images`;
  const epubUrl =
    formats['application/epub+zip'] || `https://www.gutenberg.org/ebooks/${id}.epub3.images`;
  const coverUrl =
    formats['image/jpeg'] ||
    `https://www.gutenberg.org/cache/epub/${id}/pg${id}.cover.medium.jpg`;
  const rawAuthor = Array.isArray(raw?.authors) && raw.authors[0]?.name ? String(raw.authors[0].name) : 'Autor clásico';
  // Convierte "Cervantes Saavedra, Miguel de" -> "Miguel de Cervantes Saavedra"
  const authorParts = rawAuthor.split(',').map((s: string) => s.trim()).filter(Boolean);
  const author = authorParts.length >= 2 ? `${authorParts[1]} ${authorParts[0]}` : rawAuthor;

  return {
    id,
    title: title.slice(0, 130),
    author: author.slice(0, 80),
    coverUrl,
    htmlUrl,
    epubUrl,
    gutenbergUrl: `https://www.gutenberg.org/ebooks/${id}`,
    downloadCount: Number(raw?.download_count || 0)
  };
}

export function loadCachedFeaturedEbooks(): FreeEbookItem[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(EBOOKS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed?.books) && typeof parsed.expiresAt === 'number' && parsed.expiresAt > Date.now()) {
      return parsed.books as FreeEbookItem[];
    }
    return null;
  } catch {
    return null;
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

export async function fetchFeaturedSpanishEbooks(limit = 18): Promise<FreeEbookItem[]> {
  const cached = loadCachedFeaturedEbooks();
  if (cached && cached.length > 0) return cached.slice(0, limit);

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 9000);
    const res = await fetch('https://gutendex.com/books/?languages=es', {
      signal: controller.signal
    });
    window.clearTimeout(timer);
    if (!res.ok) return [];
    const data = await res.json();
    const mapped = (Array.isArray(data?.results) ? data.results : [])
      .map(mapGutendexBook)
      .filter((b: FreeEbookItem | null): b is FreeEbookItem => Boolean(b));
    if (mapped.length > 0) {
      saveCachedFeaturedEbooks(mapped);
    }
    return mapped.slice(0, limit);
  } catch {
    return [];
  }
}

export async function searchFreeEbooks(query: string, limit = 18): Promise<FreeEbookItem[]> {
  const clean = query.trim();
  if (!clean) return fetchFeaturedSpanishEbooks(limit);

  const tryFetch = async (url: string): Promise<FreeEbookItem[]> => {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 9000);
      const res = await fetch(url, { signal: controller.signal });
      window.clearTimeout(timer);
      if (!res.ok) return [];
      const data = await res.json();
      return (Array.isArray(data?.results) ? data.results : [])
        .map(mapGutendexBook)
        .filter((b: FreeEbookItem | null): b is FreeEbookItem => Boolean(b))
        .slice(0, limit);
    } catch {
      return [];
    }
  };

  const esResults = await tryFetch(
    `https://gutendex.com/books/?languages=es&search=${encodeURIComponent(clean)}`
  );
  if (esResults.length > 0) return esResults;
  // Si no hubo resultados en español, busca en todo el catálogo Gutenberg
  return tryFetch(`https://gutendex.com/books/?search=${encodeURIComponent(clean)}`);
}

export async function fetchFreeEbookById(id: number): Promise<FreeEbookItem | null> {
  if (!Number.isFinite(id) || id <= 0) return null;
  const cached = loadCachedFeaturedEbooks();
  const hit = cached?.find((b) => b.id === id);
  if (hit) return hit;

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`https://gutendex.com/books/${id}`, { signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    return mapGutendexBook(data);
  } catch {
    return null;
  }
}

export function ebookToLecturaItem(book: FreeEbookItem): LecturaItem {
  return {
    id: `ebook-${book.id}`,
    url: book.htmlUrl,
    title: `${book.title} — ${book.author}`,
    description: `Libro completo gratis de dominio público (Project Gutenberg) · Autor: ${book.author}.`,
    sourceName: 'Libros Gratis · Gutenberg',
    domain: 'gutenberg.org',
    thumbnailUrl: book.coverUrl,
    faviconUrl: 'https://www.google.com/s2/favicons?domain=gutenberg.org&sz=64',
    publishedAt: null,
    topic: 'Libros',
    read: false,
    favorite: false,
    embeddable: true,
    addedAt: new Date().toISOString()
  };
}

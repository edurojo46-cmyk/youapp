/**
 * YOUAPP TV — Cloudflare Pages Middleware para vistas previas dinámicas (WhatsApp, Telegram, X, Facebook)
 * Costo: US$ 0 (Cloudflare Pages Free — ancho de banda ilimitado).
 *
 * Cuando cualquier bot o usuario abre un enlace compartido con ?ids=... o ?v=...,
 * inyecta automáticamente la miniatura real de la señal/video (og:image) y su título (og:title)
 * en el HTML de respuesta, sin afectar la carga de la SPA.
 */

const YT_ID_RE = /^[A-Za-z0-9_-]{11}$/;

function escapeHtmlAttr(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function extractFirstVideoId(url: URL): string | null {
  const directV = (url.searchParams.get('v') || '').trim();
  if (YT_ID_RE.test(directV)) return directV;

  const idsRaw = (url.searchParams.get('ids') || '').trim();
  if (idsRaw) {
    const first = idsRaw
      .split(',')
      .map((s) => s.trim())
      .find((id) => YT_ID_RE.test(id));
    if (first) return first;
  }
  return null;
}

export async function onRequest(context: {
  request: Request;
  next: () => Promise<Response>;
}): Promise<Response> {
  const url = new URL(context.request.url);

  // Ignorar assets estáticos
  if (/\.(js|css|png|jpe?g|webp|svg|ico|json|woff2?|mp3|wav|mp4|xml|txt)$/i.test(url.pathname)) {
    return context.next();
  }

  const videoId = extractFirstVideoId(url);
  if (!videoId) {
    return context.next();
  }

  const response = await context.next();
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/html')) {
    return response;
  }

  const rawTitle =
    (url.searchParams.get('t') || url.searchParams.get('ch') || 'Señal en vivo · YOUAPP TV').trim();
  const safeTitle = escapeHtmlAttr(
    rawTitle.toLowerCase().includes('youapp') ? rawTitle : `${rawTitle} · YOUAPP TV`
  );
  const rawMsg = (url.searchParams.get('msg') || '').trim();
  const safeDesc = escapeHtmlAttr(
    rawMsg || 'Mirá esta señal curada en vivo gratis en YOUAPP TV.'
  );
  const ogImage = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  const safeUrl = escapeHtmlAttr(url.toString());

  let html = await response.text();

  const replaceMeta = (attr: 'property' | 'name', key: string, value: string) => {
    const re1 = new RegExp(
      `<meta[^>]+${attr}=["']${key}["'][^>]*>`,
      'i'
    );
    const tag = `<meta ${attr}="${key}" content="${value}" />`;
    if (re1.test(html)) {
      html = html.replace(re1, tag);
    } else {
      html = html.replace('</head>', `  ${tag}\n</head>`);
    }
  };

  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
  replaceMeta('property', 'og:title', safeTitle);
  replaceMeta('property', 'og:description', safeDesc);
  replaceMeta('property', 'og:image', ogImage);
  replaceMeta('property', 'og:image:secure_url', ogImage);
  replaceMeta('property', 'og:image:width', '480');
  replaceMeta('property', 'og:image:height', '360');
  replaceMeta('property', 'og:url', safeUrl);
  replaceMeta('name', 'twitter:card', 'summary_large_image');
  replaceMeta('name', 'twitter:title', safeTitle);
  replaceMeta('name', 'twitter:description', safeDesc);
  replaceMeta('name', 'twitter:image', ogImage);

  const headers = new Headers(response.headers);
  headers.set('content-type', 'text/html; charset=utf-8');
  headers.set('cache-control', 'public, max-age=300');

  return new Response(html, {
    status: response.status,
    headers
  });
}

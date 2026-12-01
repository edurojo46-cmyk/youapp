// ============================================================================
// YOUAPP LECTURAS RSS + ARTICLE READER V2 — Edge Function directa (US$ 0)
// - mode=rss (default): lee cualquier feed RSS/Atom público sin rate-limit.
// - mode=article: extrae el texto completo limpio de una nota periodística
//   (JSON-LD articleBody + <article>/<main> párrafos) para el Modo Lectura.
// ============================================================================

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS'
};

function decodeEntities(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

interface ParsedItem {
  title: string;
  link: string;
  description: string;
  pubDate: string | null;
  thumbnail: string;
}

function parseRssXml(xml: string, limit: number): ParsedItem[] {
  const blocks = xml.match(/<(?:item|entry)\b[\s\S]*?<\/(?:item|entry)>/gi) || [];
  const parsed: ParsedItem[] = [];

  for (const block of blocks.slice(0, 45)) {
    const titleM = block.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const linkM =
      block.match(/<link[^>]*>([\s\S]*?)<\/link>/i) ||
      block.match(/<link[^>]+href=["']([^"']+)["']/i);
    const descM =
      block.match(/<description[^>]*>([\s\S]*?)<\/description>/i) ||
      block.match(/<summary[^>]*>([\s\S]*?)<\/summary>/i);
    const dateM =
      block.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i) ||
      block.match(/<published[^>]*>([\s\S]*?)<\/published>/i) ||
      block.match(/<updated[^>]*>([\s\S]*?)<\/updated>/i);
    const thumbM =
      block.match(/<media:content[^>]+url=["']([^"']+)["']/i) ||
      block.match(/<media:thumbnail[^>]+url=["']([^"']+)["']/i) ||
      block.match(/<enclosure[^>]+url=["']([^"']+)["'][^>]+type=["']image\//i) ||
      block.match(/<enclosure[^>]+type=["']image\/[^"']+["'][^>]+url=["']([^"']+)["']/i) ||
      block.match(/<enclosure[^>]+url=["']([^"']+\.(?:jpg|jpeg|png|webp)[^"']*)["']/i) ||
      block.match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i) ||
      block.match(/&lt;img[^&]*src=(?:&quot;|&#39;|["'])(https?:\/\/[^&"']+)(?:&quot;|&#39;|["'])/i);

    const title = titleM?.[1] ? decodeEntities(titleM[1]) : '';
    const link = linkM?.[1] ? decodeEntities(linkM[1]) : '';
    if (!title || !/^https?:\/\//i.test(link)) continue;

    parsed.push({
      title: title.slice(0, 180),
      link,
      description: descM?.[1] ? decodeEntities(descM[1]).slice(0, 240) : '',
      pubDate: dateM?.[1] ? decodeEntities(dateM[1]) : null,
      thumbnail: thumbM?.[1] ? decodeEntities(thumbM[1]) : ''
    });
  }

  return parsed
    .sort((a, b) => {
      const ta = a.pubDate ? Date.parse(a.pubDate) || 0 : 0;
      const tb = b.pubDate ? Date.parse(b.pubDate) || 0 : 0;
      return tb - ta;
    })
    .slice(0, limit);
}

const NOISE_LINE_RE =
  /^(suscrib|iniciar sesi|registr|ingres|compartir|seguir|aceptar cookies|pol[ií]tica de privacidad|t[eé]rminos|publicidad|copyright|todos los derechos|ver m[aá]s|leer tambi[eé]n|te puede interesar|men[uú]|buscar|últimas noticias|newsletter|descarg[aá] la app|seguinos en|segu[ií] leyendo)/i;

function splitCleanParagraphs(rawText: string): string[] {
  const chunks = rawText
    .replace(/\r\n/g, '\n')
    .split(/\n+/)
    .map((s) => decodeEntities(s))
    .filter((s) => s.length >= 30 && !NOISE_LINE_RE.test(s) && !/^https?:\/\//i.test(s));

  const seen = new Set<string>();
  const out: string[] = [];
  for (const c of chunks) {
    const k = c.slice(0, 80).toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(c);
    if (out.length >= 120) break;
  }
  return out;
}

function extractJsonLdArticle(html: string): { title?: string; paragraphs: string[] } {
  const scripts = html.match(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi) || [];
  let bestTitle: string | undefined;
  let bestBody = '';

  const visit = (node: any) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    if (Array.isArray(node['@graph'])) visit(node['@graph']);
    const body = typeof node.articleBody === 'string' ? node.articleBody : '';
    if (body.length > bestBody.length) {
      bestBody = body;
      if (typeof node.headline === 'string' && node.headline.trim()) {
        bestTitle = decodeEntities(node.headline);
      }
    }
  };

  for (const s of scripts) {
    const inner = s.replace(/^<script[^>]*>/i, '').replace(/<\/script>$/i, '').trim();
    if (!inner) continue;
    try {
      visit(JSON.parse(inner));
    } catch {
      // ignore malformed json-ld
    }
  }

  if (bestBody.length < 180) return { title: bestTitle, paragraphs: [] };
  // Si articleBody viene en un solo bloque largo sin saltos, dividir por oraciones cada ~2-3 frases
  let paragraphs = splitCleanParagraphs(bestBody);
  if (paragraphs.length <= 2 && bestBody.length > 420) {
    const decoded = decodeEntities(bestBody);
    const sentences = decoded.split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ“"¿¡])/);
    const grouped: string[] = [];
    let buf = '';
    for (const s of sentences) {
      if ((buf + ' ' + s).length > 360 && buf.length > 100) {
        grouped.push(buf.trim());
        buf = s;
      } else {
        buf = buf ? `${buf} ${s}` : s;
      }
    }
    if (buf.trim().length >= 30) grouped.push(buf.trim());
    if (grouped.length > paragraphs.length) paragraphs = grouped.slice(0, 120);
  }
  return { title: bestTitle, paragraphs };
}

function extractHtmlArticle(html: string): { title?: string; paragraphs: string[] } {
  const ogTitle =
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
    html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  const title = ogTitle ? decodeEntities(ogTitle) : undefined;

  // Priorizar bloque <article> o <main> si existe
  const articleMatch = html.match(/<article\b[\s\S]*?<\/article>/i)?.[0];
  const mainMatch = !articleMatch ? html.match(/<main\b[\s\S]*?<\/main>/i)?.[0] : null;
  const scope = (articleMatch || mainMatch || html)
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, '')
    .replace(/<nav[\s\S]*?<\/nav>/gi, '')
    .replace(/<header[\s\S]*?<\/header>/gi, '')
    .replace(/<footer[\s\S]*?<\/footer>/gi, '')
    .replace(/<aside[\s\S]*?<\/aside>/gi, '')
    .replace(/<form[\s\S]*?<\/form>/gi, '');

  const pMatches = scope.match(/<(?:p|h2|h3)\b[^>]*>([\s\S]*?)<\/(?:p|h2|h3)>/gi) || [];
  const rawParagraphs = pMatches
    .map((tag) => decodeEntities(tag))
    .filter((txt) => txt.length >= 32 && !NOISE_LINE_RE.test(txt) && (txt.match(/[|•]/g) || []).length < 3);

  const seen = new Set<string>();
  const out: string[] = [];
  for (const p of rawParagraphs) {
    const k = p.slice(0, 80).toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(p);
    if (out.length >= 120) break;
  }
  return { title, paragraphs: out };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const urlObj = new URL(req.url);
    const targetUrl = (urlObj.searchParams.get('url') || '').trim();
    const mode = (urlObj.searchParams.get('mode') || 'rss').trim().toLowerCase();
    const limit = Math.max(1, Math.min(24, Number(urlObj.searchParams.get('limit') || 9) || 9));

    if (!/^https?:\/\/.+/i.test(targetUrl)) {
      return new Response(JSON.stringify({ ok: false, items: [], paragraphs: [], error: 'invalid url' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14000);
    const res = await fetch(targetUrl, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent':
          mode === 'article'
            ? 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
            : 'Mozilla/5.0 (compatible; YOUAPPTV-Lecturas/1.0)',
        Accept:
          mode === 'article'
            ? 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
            : 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
        'Accept-Language': 'es-AR,es;q=0.9,en;q=0.8'
      }
    });
    clearTimeout(timer);

    if (!res.ok) {
      return new Response(
        JSON.stringify({ ok: false, items: [], paragraphs: [], status: res.status }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const bodyText = await res.text();

    if (mode === 'article') {
      const ld = extractJsonLdArticle(bodyText);
      const htmlParsed = extractHtmlArticle(bodyText);
      // Elegir la extracción con más contenido real
      const ldChars = ld.paragraphs.join(' ').length;
      const htmlChars = htmlParsed.paragraphs.join(' ').length;
      const useLd = ldChars >= htmlChars && ld.paragraphs.length > 0;
      const paragraphs = useLd ? ld.paragraphs : htmlParsed.paragraphs;
      const title = ld.title || htmlParsed.title;

      return new Response(
        JSON.stringify({
          ok: paragraphs.length > 0,
          title,
          paragraphs,
          source: useLd ? 'json-ld' : 'html'
        }),
        {
          status: 200,
          headers: {
            ...corsHeaders,
            'Content-Type': 'application/json',
            'Cache-Control': 'public, max-age=300'
          }
        }
      );
    }

    const items = parseRssXml(bodyText, limit);
    return new Response(JSON.stringify({ ok: true, items }), {
      status: 200,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=120'
      }
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, items: [], paragraphs: [], error: String(err) }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});

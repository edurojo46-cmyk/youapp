// ============================================================================
// YOUAPP LECTURAS RSS + ARTICLE READER V3 — Edge Function directa (US$ 0)
// - mode=rss (default): lee cualquier feed RSS/Atom público sin rate-limit.
// - mode=article: resuelve enlaces news.google.com a su URL real y extrae el
//   texto completo limpio usando 4 estrategias combinadas:
//   1) JSON-LD articleBody
//   2) Arc Publishing Fusion.globalContent (TN, Infobae, La Nación, El País…)
//   3) Todos los <article>/<main> (eligiendo el de mayor contenido real)
//   4) Fallback al <body> limpio sin nav/header/footer/aside
// ============================================================================

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
};

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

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

/** Resuelve enlaces news.google.com/rss/articles/... a la URL real del medio */
async function resolveGoogleNewsUrl(url: string): Promise<string> {
  if (!/^https?:\/\/news\.google\.com\/(?:rss\/)?articles\//i.test(url)) return url;
  try {
    const idMatch = url.match(/\/articles\/([^?/#]+)/i);
    const articleId = idMatch?.[1];
    if (!articleId) return url;

    // 1. Obtener data-n-a-sg y data-n-a-ts de la página pública de Google News
    const pageRes = await fetch(`https://news.google.com/articles/${articleId}`, {
      headers: { 'User-Agent': BROWSER_UA, 'Accept-Language': 'es-AR,es;q=0.9' }
    });
    if (!pageRes.ok) return url;
    const html = await pageRes.text();
    const sg = html.match(/data-n-a-sg="([^"]+)"/)?.[1];
    const ts = html.match(/data-n-a-ts="([^"]+)"/)?.[1];
    if (!sg || !ts) return url;

    // 2. Resolver URL canónica vía batchexecute público de Google News
    const payload = [
      'garturlreq',
      [
        ['X', 'X', ['X', 'X'], null, null, 1, 1, 'US:en', null, 1, null, null, null, null, null, 0, 1],
        'X',
        'X',
        1,
        [1, 1, 1],
        1,
        1,
        null,
        0,
        0,
        null,
        0
      ],
      articleId,
      Number(ts),
      sg
    ];
    const body = `f.req=${encodeURIComponent(JSON.stringify([[['Fbv4je', JSON.stringify(payload)]]]))}`;
    const decRes = await fetch('https://news.google.com/_/DotsSplashUi/data/batchexecute', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        'User-Agent': BROWSER_UA
      },
      body
    });
    if (!decRes.ok) return url;
    const text = await decRes.text();
    const urlMatch = text.match(/garturlres\\",\\"(https?:\/\/[^\\"]+)\\"/);
    if (urlMatch?.[1]) {
      return urlMatch[1].replace(/\\u003d/g, '=').replace(/\\u0026/g, '&');
    }
  } catch {
    // fallback to original url
  }
  return url;
}

const NOISE_LINE_RE =
  /^(suscrib|iniciar sesi|registr|ingres|compartir|seguir|aceptar cookies|pol[ií]tica de privacidad|t[eé]rminos|publicidad|copyright|todos los derechos|ver m[aá]s|leer tambi[eé]n|le[eé] tambi[eé]n|te puede interesar|men[uú]|buscar|últimas noticias|newsletter|descarg[aá] la app|seguinos en|segu[ií] leyendo|temas relacionados|notas relacionadas|m[aá]s sobre)/i;

function dedupeParagraphs(rawList: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of rawList) {
    const p = decodeEntities(raw);
    if (p.length < 30) continue;
    if (NOISE_LINE_RE.test(p)) continue;
    if (/^https?:\/\//i.test(p)) continue;
    if ((p.match(/[|•]/g) || []).length >= 3) continue;
    const k = p.slice(0, 80).toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(p);
    if (out.length >= 120) break;
  }
  return out;
}

function splitCleanParagraphs(rawText: string): string[] {
  return dedupeParagraphs(rawText.replace(/\r\n/g, '\n').split(/\n+/));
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

  if (bestBody.length < 160) return { title: bestTitle, paragraphs: [] };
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

/** Extrae texto completo de Arc Publishing Fusion.globalContent (TN, Infobae, La Nación, El País, etc.) */
function extractArcFusionArticle(html: string): { title?: string; paragraphs: string[] } {
  const m = html.match(/Fusion\.globalContent\s*=\s*(\{[\s\S]*?\});\s*(?:Fusion\.|window\.|<\/script>)/);
  if (!m?.[1]) return { paragraphs: [] };
  try {
    const obj = JSON.parse(m[1]);
    const title =
      typeof obj?.headlines?.basic === 'string' ? decodeEntities(obj.headlines.basic) : undefined;
    const raw: string[] = [];
    if (typeof obj?.subheadlines?.basic === 'string' && obj.subheadlines.basic.trim()) {
      raw.push(obj.subheadlines.basic);
    }
    const collectElements = (els: any[]) => {
      for (const el of els) {
        if (!el || typeof el !== 'object') continue;
        if (
          (el.type === 'text' || el.type === 'header' || el.type === 'raw_html') &&
          typeof el.content === 'string'
        ) {
          raw.push(el.content);
        } else if (el.type === 'list' && Array.isArray(el.items)) {
          for (const it of el.items) {
            if (typeof it?.content === 'string') raw.push(it.content);
          }
        } else if (el.type === 'quote' && Array.isArray(el.content_elements)) {
          collectElements(el.content_elements);
        }
      }
    };
    if (Array.isArray(obj?.content_elements)) {
      collectElements(obj.content_elements);
    }
    return { title, paragraphs: dedupeParagraphs(raw) };
  } catch {
    return { paragraphs: [] };
  }
}

function extractParagraphsFromHtmlChunk(chunk: string): string[] {
  const cleaned = chunk
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, '')
    .replace(/<nav[\s\S]*?<\/nav>/gi, '')
    .replace(/<header[\s\S]*?<\/header>/gi, '')
    .replace(/<footer[\s\S]*?<\/footer>/gi, '')
    .replace(/<aside[\s\S]*?<\/aside>/gi, '')
    .replace(/<form[\s\S]*?<\/form>/gi, '');

  const pMatches = cleaned.match(/<(?:p|h2|h3|li)\b[^>]*>([\s\S]*?)<\/(?:p|h2|h3|li)>/gi) || [];
  return dedupeParagraphs(pMatches);
}

function extractHtmlArticle(html: string): { title?: string; paragraphs: string[] } {
  const ogTitle =
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
    html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  const title = ogTitle ? decodeEntities(ogTitle) : undefined;

  // Evaluar TODOS los bloques <article> y <main> y elegir el que tenga más texto real (no solo el primero!)
  const candidates: string[] = [
    ...(html.match(/<article\b[\s\S]*?<\/article>/gi) || []),
    ...(html.match(/<main\b[\s\S]*?<\/main>/gi) || [])
  ];

  let best: string[] = [];
  let bestChars = 0;
  for (const cand of candidates) {
    const ps = extractParagraphsFromHtmlChunk(cand);
    const chars = ps.join(' ').length;
    if (chars > bestChars) {
      bestChars = chars;
      best = ps;
    }
  }

  // Si ningún <article>/<main> superó 350 caracteres, extraer del <body> limpio completo
  if (bestChars < 350) {
    const bodyMatch = html.match(/<body\b[\s\S]*?<\/body>/i)?.[0] || html;
    const bodyPs = extractParagraphsFromHtmlChunk(bodyMatch);
    if (bodyPs.join(' ').length > bestChars) {
      best = bodyPs;
    }
  }

  return { title, paragraphs: best };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const urlObj = new URL(req.url);
    const mode = (urlObj.searchParams.get('mode') || 'rss').trim().toLowerCase();

    // mode=ytchannel&q=<channelId|@handle|name> -> devuelve avatar, banner, descripción y URL oficial del canal (US$ 0)
    if (mode === 'ytchannel') {
      const q = (urlObj.searchParams.get('q') || '').trim();
      if (!q) {
        return new Response(JSON.stringify({ ok: false }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      try {
        const c = new AbortController();
        const t = setTimeout(() => c.abort(), 8000);
        const r = await fetch('https://www.youtube.com/youtubei/v1/search', {
          method: 'POST',
          signal: c.signal,
          headers: { 'Content-Type': 'application/json', 'User-Agent': BROWSER_UA },
          body: JSON.stringify({
            context: {
              client: {
                clientName: 'WEB',
                clientVersion: '2.20240501.01.00',
                hl: 'es',
                gl: 'AR'
              }
            },
            query: q,
            params: 'EgIQAg%3D%3D' // filter: channels
          })
        });
        clearTimeout(t);
        if (!r.ok) {
          return new Response(JSON.stringify({ ok: false }), {
            status: 200,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }
        const rawJson = JSON.stringify(await r.json());
        const chIdx = rawJson.indexOf('"channelRenderer":{');
        if (chIdx < 0) {
          return new Response(JSON.stringify({ ok: false }), {
            status: 200,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }
        const slice = rawJson.slice(chIdx, chIdx + 5500);
        const channelId = slice.match(/"channelId":"(UC[A-Za-z0-9_-]{20,})"/)?.[1] || '';
        const title = slice.match(/"title":\{"simpleText":"([^"]+)"\}/)?.[1] || q;
        const handle = slice.match(/"canonicalBaseUrl":"(\/@[^"]+)"/)?.[1] || '';
        const desc =
          slice.match(/"descriptionSnippet":\{"runs":\[([\s\S]{0,600}?)\]/)?.[1]
            ?.match(/"text":"([^"]+)"/g)
            ?.map((m) => m.replace(/^"text":"|"$/g, ''))
            .join('') || '';
        const avatarMatch = slice.match(/"thumbnail":\{"thumbnails":\[([\s\S]{0,600}?)\]/);
        const avatarUrls = avatarMatch?.[1]?.match(/"url":"([^"]+)"/g) || [];
        let avatarUrl = avatarUrls.length > 0 ? avatarUrls[avatarUrls.length - 1].replace(/^"url":"|"$/g, '') : '';
        if (avatarUrl.startsWith('//')) avatarUrl = `https:${avatarUrl}`;
        const originUrl = handle
          ? `https://www.youtube.com${handle}`
          : channelId
            ? `https://www.youtube.com/channel/${channelId}`
            : `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;

        return new Response(
          JSON.stringify({
            ok: true,
            channel: {
              channelId,
              title,
              handle,
              description: desc,
              avatarUrl,
              originUrl
            }
          }),
          {
            status: 200,
            headers: {
              ...corsHeaders,
              'Content-Type': 'application/json',
              'Cache-Control': 'public, max-age=3600'
            }
          }
        );
      } catch {
        return new Response(JSON.stringify({ ok: false }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
    }

    // mode=ytmeta&ids=id1,id2,... -> devuelve duración real (durationSec + durationText) y fecha real (publishedText) vía InnerTube search (0 cuotas · 100% confiable desde datacenter)
    if (mode === 'ytmeta') {
      const rawIds = (urlObj.searchParams.get('ids') || '')
        .split(',')
        .map((s) => s.trim())
        .filter((s) => /^[A-Za-z0-9_-]{11}$/.test(s))
        .slice(0, 15);
      const parseDurationText = (txt: string): number | undefined => {
        const parts = txt.split(':').map((n) => Number(n));
        if (parts.some((n) => !Number.isFinite(n))) return undefined;
        if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
        if (parts.length === 2) return parts[0] * 60 + parts[1];
        return undefined;
      };
      const items: Record<
        string,
        { durationSec?: number; durationText?: string; publishedText?: string; isLive?: boolean }
      > = {};
      await Promise.all(
        rawIds.map(async (vid) => {
          try {
            const c = new AbortController();
            const t = setTimeout(() => c.abort(), 7500);
            const r = await fetch('https://www.youtube.com/youtubei/v1/search', {
              method: 'POST',
              signal: c.signal,
              headers: {
                'Content-Type': 'application/json',
                'User-Agent': BROWSER_UA
              },
              body: JSON.stringify({
                context: {
                  client: {
                    clientName: 'WEB',
                    clientVersion: '2.20240501.01.00',
                    hl: 'es',
                    gl: 'AR'
                  }
                },
                query: vid
              })
            });
            clearTimeout(t);
            if (!r.ok) return;
            const rawJson = JSON.stringify(await r.json());
            const idx = rawJson.indexOf(`"videoId":"${vid}"`);
            if (idx < 0) return;
            const slice = rawJson.slice(idx, idx + 4500);
            const durM = slice.match(/"lengthText":\{[\s\S]{0,300}?"simpleText":"([\d:]+)"/);
            const pubM = slice.match(/"publishedTimeText":\{"simpleText":"([^"]+)"\}/);
            const liveM = /"style":"BADGE_STYLE_TYPE_LIVE_NOW"|"label":"EN DIRECTO"|"label":"LIVE"/i.test(slice);
            const durationText = durM?.[1] || undefined;
            const durationSec = durationText ? parseDurationText(durationText) : undefined;
            const publishedText = pubM?.[1] || undefined;
            if (durationText || publishedText || liveM) {
              items[vid] = {
                durationSec,
                durationText,
                publishedText,
                isLive: liveM
              };
            }
          } catch {
            // silent per video
          }
        })
      );
      return new Response(JSON.stringify({ ok: true, items }), {
        status: 200,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=3600'
        }
      });
    }

    if (mode === 'atlas-vector-feedback') {
      if (req.method !== 'POST') {
        return new Response(JSON.stringify({ ok: false, error: 'POST required' }), {
          status: 405,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      const sbUrl = (Deno.env.get('SUPABASE_URL') || '').trim().replace(/\/+$/, '');
      const sbKey = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '').trim();
      const body = (await req.json().catch(() => ({}))) as { videoId?: string; event?: string };
      const vid = String(body?.videoId || '').trim();
      const ev = String(body?.event || '').trim();
      if (!/^[A-Za-z0-9_-]{11}$/.test(vid) || !['like', 'complete', 'skip'].includes(ev)) {
        return new Response(JSON.stringify({ ok: false, error: 'invalid feedback' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      if (sbUrl && sbKey) {
        await fetch(`${sbUrl}/rest/v1/rpc/record_atlas_vector_feedback`, {
          method: 'POST',
          headers: {
            apikey: sbKey,
            Authorization: `Bearer ${sbKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ p_video_id: vid, p_event: ev })
        }).catch(() => {});
      }
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    if (mode === 'atlas-vector-search') {
      if (req.method !== 'POST') {
        return new Response(JSON.stringify({ ok: false, error: 'POST required' }), {
          status: 405,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      const geminiKey = (Deno.env.get('GEMINI_API_KEY') || '').trim();
      const sbUrl = (Deno.env.get('SUPABASE_URL') || '').trim().replace(/\/+$/, '');
      const sbKey = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '').trim();
      if (!geminiKey || !sbUrl || !sbKey) {
        return new Response(JSON.stringify({ ok: false, error: 'config missing' }), {
          status: 503,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      const body = (await req.json().catch(() => ({}))) as { query?: string; limit?: number };
      const q = String(body?.query || '').trim().slice(0, 260);
      const matchCount = Math.min(30, Math.max(4, Number(body?.limit || 16)));
      if (q.length < 3) {
        return new Response(JSON.stringify({ ok: false, error: 'short query' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      try {
        const embRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent?key=${geminiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              model: 'models/gemini-embedding-001',
              outputDimensionality: 768,
              content: { parts: [{ text: q }] }
            }),
            signal: AbortSignal.timeout(6000)
          }
        );
        if (!embRes.ok) {
          return new Response(JSON.stringify({ ok: false, error: `embed ${embRes.status}` }), {
            status: 502,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }
        const embJson = await embRes.json();
        const vec = embJson?.embedding?.values;
        if (!Array.isArray(vec) || vec.length !== 768) {
          return new Response(JSON.stringify({ ok: false, error: 'bad vector' }), {
            status: 502,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }
        const rpcRes = await fetch(`${sbUrl}/rest/v1/rpc/match_atlas_semantic_vectors`, {
          method: 'POST',
          headers: {
            apikey: sbKey,
            Authorization: `Bearer ${sbKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            query_embedding: `[${vec.join(',')}]`,
            match_count: matchCount,
            min_similarity: 0.35
          }),
          signal: AbortSignal.timeout(5000)
        });
        const items = rpcRes.ok ? await rpcRes.json().catch(() => []) : [];
        return new Response(JSON.stringify({ ok: true, items }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      } catch {
        return new Response(JSON.stringify({ ok: false, error: 'vector_search_failed' }), {
          status: 502,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
    }

    if (mode === 'atlas-stt') {
      if (req.method !== 'POST') {
        return new Response(JSON.stringify({ ok: false, error: 'POST required' }), {
          status: 405,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      const deepgramKey = (Deno.env.get('DEEPGRAM_API_KEY') || '').trim();
      const groqKey = (Deno.env.get('GROQ_API_KEY') || '').trim();
      const forceGroqStt = new URL(req.url).searchParams.get('provider') === 'groq';
      if (!deepgramKey && !groqKey) {
        return new Response(JSON.stringify({ ok: false, error: 'STT provider keys missing' }), {
          status: 503,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      const rawCt = (req.headers.get('content-type') || 'audio/webm').split(';')[0].trim();
      const audioBytes = await req.arrayBuffer();
      if (!audioBytes || audioBytes.byteLength < 200 || audioBytes.byteLength > 4_000_000) {
        return new Response(JSON.stringify({ ok: false, error: 'invalid audio size' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      const extraKeywords = (new URL(req.url).searchParams.get('keywords') || '')
        .split(',')
        .map((k) => k.trim().replace(/[^A-Za-zÀ-ÿ0-9\s]/g, '').slice(0, 24))
        .filter((k) => k.length >= 2)
        .slice(0, 12);

      const baseKeywords = [
        'ATLAS',
        'YOUAPP',
        'Mi Señal',
        'Joyas',
        'Tango',
        'Piazzolla',
        'Goyeneche',
        'Troilo',
        'Pugliese',
        'Spinetta',
        'Charly García',
        'León Gieco',
        'Soda Stereo'
      ];
      const allKeywords = Array.from(new Set([...baseKeywords, ...extraKeywords]));

      // 1) Motor primario: Deepgram Nova-2 (si está disponible y no se forzó Groq)
      if (deepgramKey && !forceGroqStt) {
        const dgParams = new URLSearchParams({
          model: 'nova-2',
          language: 'es-419',
          smart_format: 'true',
          punctuate: 'false'
        });
        for (const kw of allKeywords.slice(0, 16)) {
          dgParams.append('keywords', `${kw}:2`);
        }

        try {
          const dgRes = await fetch(`https://api.deepgram.com/v1/listen?${dgParams.toString()}`, {
            method: 'POST',
            headers: {
              Authorization: `Token ${deepgramKey}`,
              'Content-Type': rawCt || 'audio/webm'
            },
            body: audioBytes,
            signal: AbortSignal.timeout(9000)
          });
          if (dgRes.ok) {
            const dgJson = await dgRes.json();
            const alt = dgJson?.results?.channels?.[0]?.alternatives?.[0];
            const transcript = String(alt?.transcript || '').trim();
            const confidence = Number(alt?.confidence || 0);
            if (transcript || !groqKey) {
              return new Response(
                JSON.stringify({ ok: true, transcript, confidence, engine: 'deepgram-nova-2' }),
                { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
              );
            }
          }
        } catch {
          // Cascada automática a Groq Whisper Large V3 Turbo
        }
      }

      // 2) Respaldo gratuito automático: Groq Whisper Large V3 Turbo (es + diccionario YOUAPP)
      if (groqKey) {
        try {
          const ext = rawCt.includes('mp4') ? 'm4a' : rawCt.includes('ogg') ? 'ogg' : rawCt.includes('wav') ? 'wav' : 'webm';
          const form = new FormData();
          form.append('file', new Blob([audioBytes], { type: rawCt || 'audio/webm' }), `atlas.${ext}`);
          form.append('model', 'whisper-large-v3-turbo');
          form.append('language', 'es');
          form.append('response_format', 'json');
          form.append('prompt', `Vocabulario español argentino YOUAPP: ${allKeywords.join(', ')}.`);

          const gqRes = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
            method: 'POST',
            headers: { Authorization: `Bearer ${groqKey}` },
            body: form,
            signal: AbortSignal.timeout(9500)
          });
          if (gqRes.ok) {
            const gqJson = await gqRes.json();
            const transcript = String(gqJson?.text || '').trim();
            return new Response(
              JSON.stringify({ ok: true, transcript, confidence: 0.92, engine: 'groq-whisper-v3-turbo' }),
              { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
          }
        } catch {
          // ignore
        }
      }

      return new Response(JSON.stringify({ ok: false, error: 'stt_failed' }), {
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    if (mode === 'shazam-audio') {
      if (req.method !== 'POST') {
        return new Response(JSON.stringify({ ok: false, error: 'POST required' }), {
          status: 405,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      const geminiKey = (Deno.env.get('GEMINI_API_KEY') || '').trim();
      const groqKey = (Deno.env.get('GROQ_API_KEY') || '').trim();
      const forceGroqChat = new URL(req.url).searchParams.get('provider') === 'groq';
      if (!geminiKey && !groqKey) {
        return new Response(JSON.stringify({ ok: false, error: 'AI provider keys missing' }), {
          status: 503,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      const body = (await req.json().catch(() => ({}))) as {
        audioBase64?: string;
        mimeType?: string;
      };
      const audioBase64 = String(body?.audioBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
      const rawMime = String(body?.mimeType || 'audio/webm').split(';')[0].trim().toLowerCase();
      const safeMime = /^audio\/(webm|mp4|mpeg|mp3|ogg|wav|aac|x-m4a)$/.test(rawMime)
        ? rawMime === 'audio/x-m4a'
          ? 'audio/mp4'
          : rawMime
        : 'audio/webm';

      if (audioBase64.length < 100 || audioBase64.length > 3_500_000) {
        return new Response(JSON.stringify({ ok: false, error: 'invalid_audio_size' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      const shazamPrompt =
        'Sos ATLAS, experto musical de YOUAPP TV. Escuchá con mucha atención este clip de audio grabado desde un micrófono ambiente (puede ser una canción sonando en un parlante/radio/TV o alguien cantando/tarareando un fragmento).\n' +
        'Identificá la canción y el artista SOLO si estás razonablemente seguro. Si es silencio, ruido ambiente sin música clara o no podés identificarla con honestidad, devolvé recognized=false (NUNCA inventes una canción).\n' +
        'Devolvé EXCLUSIVAMENTE JSON válido con este formato exacto:\n' +
        '{"recognized":true,"artist":"Nombre del artista","title":"Nombre exacto de la canción","year":"1984","genre":"Rock Nacional","confidence":"high","story":"Una o dos frases breves y cálidas en español rioplatense contando un dato real de esta canción o artista."}\n' +
        'Si no reconocés la canción, devolvé:\n' +
        '{"recognized":false,"artist":"","title":"","year":"","genre":"","confidence":"low","story":"No alcancé a distinguir bien la canción. Acercá un poco más el micrófono al parlante o cantame un pedacito."}';

      const shazamModels = [
        { name: 'gemini-2.5-flash', timeoutMs: 11000 },
        { name: 'gemini-flash-lite-latest', timeoutMs: 8500 },
        { name: 'gemini-3.1-flash-lite', timeoutMs: 8500 }
      ];

      for (const m of shazamModels) {
        try {
          const gRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${m.name}:generateContent?key=${geminiKey}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [
                  {
                    role: 'user',
                    parts: [
                      { text: shazamPrompt },
                      {
                        inline_data: {
                          mime_type: safeMime,
                          data: audioBase64
                        }
                      }
                    ]
                  }
                ],
                generationConfig: {
                  temperature: 0.15,
                  maxOutputTokens: 280,
                  responseMimeType: 'application/json'
                }
              }),
              signal: AbortSignal.timeout(m.timeoutMs)
            }
          );
          if (!gRes.ok) continue;
          const gJson = await gRes.json();
          const rawTxt = String(gJson?.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
          if (!rawTxt) continue;
          const cleaned = rawTxt.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
          const parsed = JSON.parse(cleaned.match(/\{[\s\S]*\}/)?.[0] || cleaned);
          return new Response(
            JSON.stringify({
              ok: true,
              model: m.name,
              recognized: Boolean(parsed?.recognized && parsed?.title),
              artist: String(parsed?.artist || '').trim(),
              title: String(parsed?.title || '').trim(),
              year: String(parsed?.year || '').trim(),
              genre: String(parsed?.genre || '').trim(),
              confidence: String(parsed?.confidence || 'low').trim(),
              story: String(parsed?.story || '').trim()
            }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        } catch {
          // try next model in cascade
        }
      }

      return new Response(
        JSON.stringify({
          ok: true,
          recognized: false,
          artist: '',
          title: '',
          year: '',
          genre: '',
          confidence: 'low',
          story: 'No pude analizar el audio en este momento. Probá de nuevo acercando un poco más el micrófono.'
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (mode === 'atlas-chat') {
      if (req.method !== 'POST') {
        return new Response(JSON.stringify({ ok: false, error: 'POST required' }), {
          status: 405,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      const geminiKey = (Deno.env.get('GEMINI_API_KEY') || '').trim();
      const groqKey = (Deno.env.get('GROQ_API_KEY') || '').trim();
      const forceGroqChat = new URL(req.url).searchParams.get('provider') === 'groq';
      if (!geminiKey && !groqKey) {
        return new Response(JSON.stringify({ ok: false, error: 'AI provider keys missing' }), {
          status: 503,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      const body = (await req.json().catch(() => ({}))) as {
        prompt?: string;
        currentVideoTitle?: string;
        userName?: string;
        context?: 'home' | 'player';
        history?: Array<{ role?: string; text?: string }>;
        contactNames?: string[];
        personalRules?: string[];
        localHour?: number;
        screenState?: {
          activeNewsOutlet?: string;
          activeNewsHeadlines?: string[];
          activeRouteOrigin?: string;
          activeRouteDestination?: string;
          activeSignalName?: string;
        };
      };
      const userPrompt = String(body?.prompt || '').trim().slice(0, 320);
      if (!userPrompt) {
        return new Response(JSON.stringify({ ok: false, error: 'missing prompt' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      const historyLines = Array.isArray(body?.history)
        ? body.history
            .slice(-12)
            .map((h) => `${h.role === 'atlas' ? 'ATLAS' : 'Usuario'}: ${String(h.text || '').slice(0, 160)}`)
            .join('\n')
        : '';
      const contactList = Array.isArray(body?.contactNames)
        ? body.contactNames.map((n) => String(n || '').trim().slice(0, 24)).filter(Boolean).slice(0, 20)
        : [];
      const rulesList = Array.isArray(body?.personalRules)
        ? body.personalRules.map((r) => String(r || '').trim().slice(0, 100)).filter(Boolean).slice(0, 12)
        : [];
      const hourLabel =
        typeof body?.localHour === 'number' && body.localHour >= 0 && body.localHour <= 23
          ? `Hora local del usuario: ${body.localHour}:00.`
          : '';
      const screenStateLines: string[] = [];
      if (body?.screenState?.activeNewsOutlet && Array.isArray(body?.screenState?.activeNewsHeadlines) && body.screenState.activeNewsHeadlines.length > 0) {
        screenStateLines.push(
          `EN PANTALLA AHORA — Tarjeta de titulares de ${String(body.screenState.activeNewsOutlet).slice(0, 30)}: ` +
            body.screenState.activeNewsHeadlines
              .slice(0, 5)
              .map((h, i) => `${i + 1}) ${String(h).slice(0, 90)}`)
              .join(' | ')
        );
      }
      if (body?.screenState?.activeRouteOrigin && body?.screenState?.activeRouteDestination) {
        screenStateLines.push(
          `EN PANTALLA AHORA — Mapa de ruta de "${String(body.screenState.activeRouteOrigin).slice(0, 40)}" a "${String(body.screenState.activeRouteDestination).slice(0, 40)}".`
        );
      }
      if (body?.screenState?.activeSignalName) {
        screenStateLines.push(
          `Última señal activa del usuario: "${String(body.screenState.activeSignalName).slice(0, 60)}".`
        );
      }
      const hasLiveScreenContext = screenStateLines.length > 0;

      const ctxInfo = [
        body?.userName ? `Usuario: ${String(body.userName).slice(0, 30)}.` : '',
        hourLabel,
        body?.currentVideoTitle ? `Video actual en pantalla: "${String(body.currentVideoTitle).slice(0, 90)}".` : '',
        ...screenStateLines,
        contactList.length > 0 ? `Contactos rápidos de WhatsApp del usuario (solo nombres): ${contactList.join(', ')}.` : '',
        rulesList.length > 0 ? `Preferencias permanentes recordadas por el usuario (RESPETAR SIEMPRE): ${rulesList.join(' | ')}.` : '',
        body?.context === 'player'
          ? 'El usuario está mirando una señal ahora (si pide agregar un tema/video o uno parecido, usá action="queue_video"; si pide resumir el video actual, respondé un resumen breve en reply con action="chat"; si pide saltar/pausar/repetir/volumen/guardar, usá action="control"; si pide mandar o mostrar esto a alguien, usá action="share"; si pide apagarse en X minutos o dormir, usá action="sleep_timer").'
          : 'El usuario está en la pantalla de Inicio de YOUAPP TV. Tenés herramientas reales y debés elegir la exacta según la intención y el contexto en pantalla:\n' +
            '- action="read_news": si pide leer/decir titulares o una nota de un diario (outlet="infobae|clarin|lanacion|ambito|perfil|ole|pagina12|tn|cronista", articleIndex=-1 para titulares o 0..4 si pide leer una nota específica de las que están en pantalla, ej. "contame la segunda" -> articleIndex=1).\n' +
            '- action="route": si pide cómo llegar, cómo salir, volver a un lugar o tomar colectivo/subte (origin="", destination="...", travelMode="driving|walking|cycling|transit"). Si en pantalla ya hay una ruta A->B y pregunta "y para volver?", invertí origin=B y destination=A.\n' +
            '- action="weather": si pregunta clima, lluvia, temperatura o pronóstico (city="" o ciudad nombrada, day="today|tomorrow").\n' +
            '- action="open_section": si quiere abrir una sección de YOUAPP (section="mitv_live" para TV/canales en vivo, "reels" para videos cortos/reels, "lecturas" para diarios, "senales" para las 100 señales, "youmusic" para YouMusic, "ondas" para Onda Viva, "cine" para catálogo de cine).\n' +
            '- action="gems": si pide música curada, Música Oro (theme="musica oro"), música de un país (theme="top100-argentina|top100-brasil|top100-italia|top100-francia|top100-espana|top100-japon|top100-mexico|top100-colombia|top100-usa|top100-uk|top100-uruguay|top100-chile|top100-peru|top100-cuba|top100-portugal|top100-jamaica|top100-africa|top100-india|top100-corea|top100-alemania|top100-grecia|top100-turquia|top100-irlanda|top100-australia|top100-canada|top100-paraguay|top100-venezuela|top100-puerto-rico|top100-dominicana|top100-tailandia") o género/clima (tango, jazz, blues, soul, flamenco, clasica, tranquilo, correr).\n' +
            '- action="build_signal": si pide ver videos, películas, documentales o noticiero en video de un tema específico (topic limpio + style). IMPORTANTE: en context="home", si el usuario escribe SOLO un nombre propio, artista, cantante o banda (1 a 4 palabras, sin saludo como "hola" ni "me llamo" ni pregunta), NUNCA lo saludes pensando que es su nombre personal — está BUSCANDO a ese artista/obra: devolvé action="build_signal" con style="musica" y el nombre canónico bien escrito en topic (ej. "roxana" -> topic="Rosana", style="musica").\n' +
            '- action="chat": para preguntas generales, recetas, cultura, consejos, charlas.',
        historyLines ? `Conversación reciente:\n${historyLines}` : ''
      ]
        .filter(Boolean)
        .join('\n');

      const todayStr = new Date().toLocaleDateString('es-AR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'America/Argentina/Buenos_Aires'
      });
      const sysPrompt =
        `Sos ATLAS, el cerebro director con IA de YOUAPP TV (hablás en español argentino cálido, inteligente, natural y conciso, 1 a 3 frases claras). ` +
        `Fecha actual: ${todayStr}. ${ctxInfo}\n` +
        `REGLA DE ORO: Entendé la intención real, la emoción y el contexto del usuario sin importar cómo lo formule (NO pidas frases literales). ` +
        `NUNCA menciones cantidades internas de videos, canciones o tamaño de bóvedas de YOUAPP. ` +
        `Si el usuario expresa un estado de ánimo, situación o momento (ej. "tuve un día pesado", "vienen amigos a comer", "quiero desconectar", "necesito pilas", "algo que vaya subiendo") SIN pedir un género/artista puntual, usá action="mood_18d" eligiendo momento (manana|tarde|noche|foco|relax|entrenar), mood (calma|alegre|melancolico|epico|intimo|oscuro|luminoso|energetico|nostalgico), textura (acustico|calido|electrico|orquestal|analogico|urbano), energia (1..5), ascendingEnergy (true/false) y topic (título corto de la onda). ` +
        `NUNCA digas "no estoy conectado a las últimas noticias" ni "no puedo ver el clima/mapa": usá la herramienta correspondiente (read_news, route, weather, open_section, mood_18d, gems, build_signal) o respondé con chat.\n` +
        `Devolvé SOLO un JSON válido (sin markdown ni texto extra) con esta forma exacta: ` +
        `{"reply":"tu respuesta hablada natural en español argentino (1 a 2 frases)","action":"chat|mood_18d|read_news|route|weather|open_section|build_signal|queue_video|surprise|dj|gems|briefing|sleep_timer|share|control","topic":"","style":"musica|documental|pelicula|noticias|general","theme":"","momento":"","mood":"","textura":"","energia":0,"ascendingEnergy":false,"outlet":"","articleIndex":-1,"origin":"","destination":"","travelMode":"driving","city":"","day":"today","section":"","minutes":0,"recipient":"","command":""}.\n\nMensaje del usuario: ${userPrompt}`;

      const needsLiveWebSearch =
        /\b(hoy|ayer|anoche|ma[ñn]ana|ahora|actual|actualidad|d[oó]lar|cotizaci[oó]n|inflaci[oó]n|partido|gan[oó]|sali[oó]|resultado|tabla|mundial|elecciones|presidente|precio|clima|lluvia|pron[oó]stico|estreno|cartelera|feriado|qu[eé]\s+pas[oó]|qui[eé]n\s+gan[oó]|cu[aá]nto\s+est[aá]|cu[aá]ndo\s+juega)\b/i.test(
          userPrompt
        );

      // Ciclo IA -> ATLAS (Memoria Semántica Propia en pgvector):
      // Solo recuerda conocimiento duradero (cultura, música, cine, recetas, explicaciones, referencias),
      // nunca datos efímeros (clima/dólar/partidos de hoy) ni respuestas cortas que dependen del turno anterior.
      const sbUrl = (Deno.env.get('SUPABASE_URL') || '').trim().replace(/\/+$/, '');
      const sbKey = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '').trim();
      const ctxMode = body?.context === 'player' ? 'player' : 'home';
      const promptNorm = userPrompt
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 220);
      const isShortFollowUp =
        promptNorm.split(' ').length <= 3 ||
        /^(si|no|dale|ok|bueno|otro|otra|mas|contame mas|paso a paso|decime mas|y eso|por que|como|cual)\b/.test(
          promptNorm
        );
      const isLearnablePrompt =
        Boolean(sbUrl && sbKey) &&
        !needsLiveWebSearch &&
        !isShortFollowUp &&
        !hasLiveScreenContext &&
        promptNorm.length >= 12 &&
        ctxMode === 'home';

      let promptEmbedding: number[] | null = null;
      if (isLearnablePrompt) {
        try {
          const embRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent?key=${geminiKey}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                model: 'models/gemini-embedding-001',
                outputDimensionality: 768,
                content: { parts: [{ text: promptNorm }] }
              }),
              signal: AbortSignal.timeout(3500)
            }
          );
          if (embRes.ok) {
            const embJson = await embRes.json();
            const vals = embJson?.embedding?.values;
            if (Array.isArray(vals) && vals.length === 768) {
              promptEmbedding = vals;
              const matchRes = await fetch(`${sbUrl}/rest/v1/rpc/match_atlas_learned_knowledge`, {
                method: 'POST',
                headers: {
                  apikey: sbKey,
                  Authorization: `Bearer ${sbKey}`,
                  'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                  query_embedding: `[${vals.join(',')}]`,
                  p_context: ctxMode,
                  min_similarity: 0.88,
                  match_count: 1
                }),
                signal: AbortSignal.timeout(2500)
              });
              const matches = matchRes.ok ? await matchRes.json().catch(() => []) : [];
              const hit = Array.isArray(matches) && matches.length > 0 ? matches[0] : null;
              if (hit && hit.reply) {
                // Reforzar el recuerdo en segundo plano
                fetch(`${sbUrl}/rest/v1/rpc/touch_atlas_learned_knowledge`, {
                  method: 'POST',
                  headers: {
                    apikey: sbKey,
                    Authorization: `Bearer ${sbKey}`,
                    'Content-Type': 'application/json'
                  },
                  body: JSON.stringify({ p_id: hit.id, p_delta: 0.1 })
                }).catch(() => {});
                return new Response(
                  JSON.stringify({
                    ok: true,
                    source: 'atlas-memory',
                    learned: true,
                    similarity: Number(hit.similarity || 0),
                    hit_count: Number(hit.hit_count || 1) + 1,
                    reply: String(hit.reply).slice(0, 460),
                    action: String(hit.action || 'chat'),
                    topic: String(hit.topic || ''),
                    style: String(hit.style || 'general'),
                    theme: String(hit.theme || ''),
                    minutes: Number(hit.minutes || 0),
                    recipient: '',
                    command: String(hit.command || '')
                  }),
                  { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
                );
              }
            }
          }
        } catch {
          // Si falla la consulta de memoria propia, seguimos transparente a Gemini
        }
      }

      const parseChatPayload = (rawTxt: string) => {
        const cleaned = rawTxt.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
        try {
          return JSON.parse(cleaned);
        } catch {
          const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            try {
              return JSON.parse(jsonMatch[0]);
            } catch {
              // fallback to plain conversational reply
            }
          }
          return cleaned ? { reply: cleaned, action: 'chat' } : null;
        }
      };

      try {
        let parsed: {
          reply?: string;
          action?: string;
          topic?: string;
          style?: string;
          theme?: string;
          outlet?: string;
          articleIndex?: number;
          origin?: string;
          destination?: string;
          travelMode?: string;
          city?: string;
          day?: string;
          section?: string;
          minutes?: number;
          recipient?: string;
          command?: string;
        } | null = null;

        let usedProvider = needsLiveWebSearch ? 'gemini-live' : 'gemini';

        if (needsLiveWebSearch && geminiKey && !forceGroqChat) {
          try {
            const liveRes = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  contents: [{ parts: [{ text: sysPrompt }] }],
                  tools: [{ google_search: {} }],
                  generationConfig: {
                    temperature: 0.35,
                    maxOutputTokens: 380
                  }
                }),
                signal: AbortSignal.timeout(9500)
              }
            );
            if (liveRes.ok) {
              const liveJson = await liveRes.json();
              const parts = liveJson?.candidates?.[0]?.content?.parts || [];
              const rawTxt = parts
                .map((p: { text?: string }) => String(p?.text || ''))
                .join('\n')
                .trim();
              parsed = parseChatPayload(rawTxt);
              if (parsed) usedProvider = 'gemini-live';
            }
          } catch {
            // fallback automático a flash-lite / Groq
          }
        }

        let lastStatus = 502;
        if (!parsed && geminiKey && !forceGroqChat) {
          const fallbackModels = ['gemini-3.1-flash-lite', 'gemini-flash-lite-latest', 'gemini-2.5-flash'];
          for (const model of fallbackModels) {
            try {
              const gRes = await fetch(
                `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`,
                {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    contents: [{ parts: [{ text: sysPrompt }] }],
                    generationConfig: {
                      temperature: 0.45,
                      maxOutputTokens: 360,
                      responseMimeType: 'application/json'
                    }
                  }),
                  signal: AbortSignal.timeout(8000)
                }
              );
              lastStatus = gRes.status;
              if (!gRes.ok) continue;
              const gJson = await gRes.json();
              const rawTxt = String(gJson?.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
              parsed = parseChatPayload(rawTxt);
              if (parsed) {
                usedProvider = 'gemini';
                break;
              }
            } catch {
              // probar siguiente modelo gratis
            }
          }
        }

        // Cascada gratuita automática: Groq (openai/gpt-oss-120b -> llama-3.3-70b-versatile -> llama-3.1-8b-instant)
        if (!parsed && groqKey) {
          const groqModels = ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile', 'llama-3.1-8b-instant'];
          for (const gModel of groqModels) {
            try {
              const gqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${groqKey}`
                },
                body: JSON.stringify({
                  model: gModel,
                  temperature: 0.42,
                  max_tokens: 420,
                  messages: [
                    {
                      role: 'system',
                      content: 'Respondé ÚNICAMENTE con un objeto JSON válido (sin markdown ni texto fuera del JSON) siguiendo exactamente el esquema indicado en el prompt.'
                    },
                    { role: 'user', content: sysPrompt }
                  ]
                }),
                signal: AbortSignal.timeout(8500)
              });
              lastStatus = gqRes.status;
              if (!gqRes.ok) continue;
              const gqJson = await gqRes.json();
              const rawTxt = String(gqJson?.choices?.[0]?.message?.content || '').trim();
              parsed = parseChatPayload(rawTxt);
              if (parsed) {
                usedProvider = `groq:${gModel}`;
                break;
              }
            } catch {
              // probar siguiente modelo gratis de Groq
            }
          }
        }

        if (!parsed) {
          return new Response(
            JSON.stringify({ ok: false, error: `AI cascade ${lastStatus}` }),
            { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        const allowedActions = new Set([
          'chat',
          'mood_18d',
          'read_news',
          'route',
          'weather',
          'open_section',
          'build_signal',
          'queue_video',
          'surprise',
          'dj',
          'gems',
          'briefing',
          'sleep_timer',
          'share',
          'control'
        ]);
        const allowedStyles = new Set(['musica', 'documental', 'pelicula', 'noticias', 'general']);
        const minsVal = Number(parsed?.minutes || 0);
        const finalReply = String(parsed?.reply || 'Acá estoy para ayudarte en YOUAPP TV.').slice(0, 460);
        const finalAction = allowedActions.has(String(parsed?.action || '')) ? String(parsed?.action) : 'chat';
        const finalTopic = String(parsed?.topic || '').trim().slice(0, 90);
        const finalStyle = allowedStyles.has(String(parsed?.style || '')) ? String(parsed?.style) : 'general';
        const finalTheme = String(parsed?.theme || '').trim().slice(0, 32);
        const finalOutlet = String(parsed?.outlet || '').trim().toLowerCase().slice(0, 24);
        const rawArtIdx = Number(parsed?.articleIndex);
        const finalArticleIndex = Number.isInteger(rawArtIdx) && rawArtIdx >= 0 && rawArtIdx <= 4 ? rawArtIdx : -1;
        const finalOrigin = String(parsed?.origin || '').trim().slice(0, 80);
        const finalDestination = String(parsed?.destination || '').trim().slice(0, 80);
        const finalTravelMode = ['driving', 'walking', 'cycling', 'transit'].includes(String(parsed?.travelMode || ''))
          ? String(parsed?.travelMode)
          : 'driving';
        const finalCity = String(parsed?.city || '').trim().slice(0, 40);
        const finalDay = parsed?.day === 'tomorrow' ? 'tomorrow' : 'today';
        const finalSection = String(parsed?.section || '').trim().toLowerCase().slice(0, 24);
        const finalMinutes = Number.isFinite(minsVal) && minsVal >= 1 && minsVal <= 180 ? Math.round(minsVal) : 0;
        const finalRecipient = String(parsed?.recipient || '').trim().slice(0, 32);
        const finalCommand = String(parsed?.command || '').trim().slice(0, 24);
        const allowedMomentos = new Set(['manana', 'tarde', 'noche', 'foco', 'relax', 'entrenar']);
        const allowedMoods = new Set(['calma', 'alegre', 'melancolico', 'epico', 'intimo', 'oscuro', 'luminoso', 'energetico', 'nostalgico']);
        const allowedTexturas = new Set(['acustico', 'calido', 'electrico', 'orquestal', 'analogico', 'urbano']);
        const finalMomento = allowedMomentos.has(String(parsed?.momento || '')) ? String(parsed?.momento) : '';
        const finalMood = allowedMoods.has(String(parsed?.mood || '')) ? String(parsed?.mood) : '';
        const finalTextura = allowedTexturas.has(String(parsed?.textura || '')) ? String(parsed?.textura) : '';
        const rawEnergia = Number(parsed?.energia || 0);
        const finalEnergia = Number.isInteger(rawEnergia) && rawEnergia >= 1 && rawEnergia <= 5 ? rawEnergia : 0;
        const finalAscending = Boolean(parsed?.ascendingEnergy);

        // Auto-aprendizaje IA -> ATLAS: cristalizar conocimiento duradero de Gemini en pgvector
        let learnedNow = false;
        if (
          isLearnablePrompt &&
          promptEmbedding &&
          !['share', 'control', 'sleep_timer', 'read_news', 'weather', 'route'].includes(finalAction) &&
          finalReply.length >= 16
        ) {
          try {
            const saveRes = await fetch(
              `${sbUrl}/rest/v1/atlas_learned_knowledge?on_conflict=prompt_norm,context`,
              {
                method: 'POST',
                headers: {
                  apikey: sbKey,
                  Authorization: `Bearer ${sbKey}`,
                  'Content-Type': 'application/json',
                  Prefer: 'resolution=merge-duplicates,return=minimal'
                },
                body: JSON.stringify({
                  prompt_norm: promptNorm,
                  prompt_sample: userPrompt,
                  context: ctxMode,
                  reply: finalReply,
                  action: finalAction,
                  topic: finalTopic,
                  style: finalStyle,
                  theme: finalTheme,
                  minutes: finalMinutes,
                  command: finalCommand,
                  embedding: `[${promptEmbedding.join(',')}]`,
                  source_model: needsLiveWebSearch ? 'gemini-2.5-flash-live' : 'gemini-flash-lite',
                  last_used_at: new Date().toISOString()
                }),
                signal: AbortSignal.timeout(2500)
              }
            );
            if (saveRes.ok) learnedNow = true;
          } catch {
            // no bloquear la respuesta al usuario si falla el guardado
          }
        }

        return new Response(
          JSON.stringify({
            ok: true,
            source: usedProvider,
            learned_now: learnedNow,
            reply: finalReply,
            action: finalAction,
            topic: finalTopic,
            style: finalStyle,
            theme: finalTheme,
            outlet: finalOutlet,
            articleIndex: finalArticleIndex,
            origin: finalOrigin,
            destination: finalDestination,
            travelMode: finalTravelMode,
            city: finalCity,
            day: finalDay,
            section: finalSection,
            minutes: finalMinutes,
            recipient: finalRecipient,
            command: finalCommand,
            momento: finalMomento,
            mood: finalMood,
            textura: finalTextura,
            energia: finalEnergia,
            ascendingEnergy: finalAscending
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      } catch {
        return new Response(JSON.stringify({ ok: false, error: 'chat_failed' }), {
          status: 502,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
    }

    if (mode === 'upload-voice') {
      if (req.method !== 'POST') {
        return new Response(JSON.stringify({ ok: false, error: 'POST required' }), {
          status: 405,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      const sbUrl = (Deno.env.get('SUPABASE_URL') || '').trim().replace(/\/+$/, '');
      const serviceKey = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '').trim();
      if (!sbUrl || !serviceKey) {
        return new Response(JSON.stringify({ ok: false, error: 'Storage not configured' }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      const rawCt = String(req.headers.get('content-type') || 'audio/webm').split(';')[0].trim().toLowerCase();
      const safeCt = rawCt.startsWith('audio/') ? rawCt : 'audio/webm';
      const bytes = new Uint8Array(await req.arrayBuffer());
      if (bytes.length < 200 || bytes.length > 2_000_000) {
        return new Response(JSON.stringify({ ok: false, error: 'Invalid audio size' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      const ext =
        safeCt.includes('mp4') || safeCt.includes('m4a')
          ? 'm4a'
          : safeCt.includes('ogg')
            ? 'ogg'
            : safeCt.includes('mpeg') || safeCt.includes('mp3')
              ? 'mp3'
              : safeCt.includes('wav')
                ? 'wav'
                : 'webm';
      const rand = new Uint8Array(6);
      crypto.getRandomValues(rand);
      const hex = Array.from(rand)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      const fileName = `v_${hex}.${ext}`;
      const upRes = await fetch(`${sbUrl}/storage/v1/object/youapp-voice-notes/${fileName}`, {
        method: 'POST',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          'Content-Type': safeCt,
          'x-upsert': 'false'
        },
        body: bytes
      });
      if (!upRes.ok) {
        const errTxt = await upRes.text().catch(() => '');
        return new Response(
          JSON.stringify({ ok: false, error: `Upload failed (${upRes.status})`, detail: errTxt.slice(0, 160) }),
          { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ ok: true, fileName }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    if (mode === 'upload-wave-photo') {
      if (req.method !== 'POST') {
        return new Response(JSON.stringify({ ok: false, error: 'POST required' }), {
          status: 405,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      const sbUrl = (Deno.env.get('SUPABASE_URL') || '').trim().replace(/\/+$/, '');
      const serviceKey = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '').trim();
      if (!sbUrl || !serviceKey) {
        return new Response(JSON.stringify({ ok: false, error: 'Storage not configured' }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      const rawCt = String(req.headers.get('content-type') || 'image/jpeg').split(';')[0].trim().toLowerCase();
      const safeCt = /^image\/(jpeg|jpg|webp|png)$/.test(rawCt)
        ? rawCt === 'image/jpg'
          ? 'image/jpeg'
          : rawCt
        : 'image/jpeg';
      const bytes = new Uint8Array(await req.arrayBuffer());
      if (bytes.length < 100 || bytes.length > 900_000) {
        return new Response(JSON.stringify({ ok: false, error: 'Invalid photo size' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      const ext = safeCt === 'image/webp' ? 'webp' : safeCt === 'image/png' ? 'png' : 'jpg';
      const rand = new Uint8Array(6);
      crypto.getRandomValues(rand);
      const hex = Array.from(rand)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      const fileName = `wave-photos/p_${hex}.${ext}`;
      const bucketCandidates = ['signal-story-media', 'atlas-local-media'];
      let lastErr = '';
      for (const bucket of bucketCandidates) {
        const upRes = await fetch(`${sbUrl}/storage/v1/object/${bucket}/${fileName}`, {
          method: 'POST',
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
            'Content-Type': safeCt,
            'x-upsert': 'false'
          },
          body: bytes
        });
        if (upRes.ok) {
          const publicUrl = `${sbUrl}/storage/v1/object/public/${bucket}/${fileName}`;
          return new Response(JSON.stringify({ ok: true, bucket, fileName, publicUrl }), {
            status: 200,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }
        lastErr = `${bucket}:${upRes.status}:${(await upRes.text().catch(() => '')).slice(0, 120)}`;
      }
      return new Response(JSON.stringify({ ok: false, error: 'Upload failed', detail: lastErr }), {
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    if (mode === 'tts') {
      const rawText = (urlObj.searchParams.get('text') || '').trim().slice(0, 950);
      const lang = (urlObj.searchParams.get('lang') || 'es-AR').trim().slice(0, 10) || 'es-AR';
      const reqVoice = (urlObj.searchParams.get('voice') || 'Celeste').trim();
      const allowedGeminiVoices = new Set(['Aoede', 'Charon', 'Kore', 'Puck', 'Zephyr']);
      const isMaleVoice =
        reqVoice === 'Elite' ||
        reqVoice === 'Leon' ||
        reqVoice === 'Valerio' ||
        reqVoice === 'Javier' ||
        reqVoice === 'Sirio' ||
        reqVoice === 'Nestor' ||
        reqVoice === 'Charon' ||
        reqVoice === 'TomasNeural' ||
        reqVoice === 'es-AR-TomasNeural';
      const geminiVoice = allowedGeminiVoices.has(reqVoice)
        ? reqVoice
        : isMaleVoice
          ? 'Charon'
          : 'Aoede';
      if (!rawText) {
        return new Response('missing text', { status: 400, headers: corsHeaders });
      }

      // 00. Motor Oficial Argentino Abierto US$ 0: Piper es_AR-daniela-high (CC BY-SA 4.0)
      if (reqVoice === 'DanielaAR' || reqVoice === 'es_AR-daniela-high') {
        const piperBase = (
          Deno.env.get('PIPER_DANIELA_SPACE_URL') || 'https://igortamara-sample-tts-piper.hf.space'
        )
          .trim()
          .replace(/\/+$/, '');
        try {
          const callRes = await fetch(`${piperBase}/gradio_api/call/synthesize_speech`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ data: [rawText] }),
            signal: AbortSignal.timeout(8000)
          });
          if (callRes.ok) {
            const callJson = (await callRes.json().catch(() => null)) as { event_id?: string } | null;
            if (callJson?.event_id) {
              const sseRes = await fetch(
                `${piperBase}/gradio_api/call/synthesize_speech/${encodeURIComponent(callJson.event_id)}`,
                { signal: AbortSignal.timeout(14000) }
              );
              if (sseRes.ok) {
                const sseTxt = await sseRes.text();
                const dataLine = sseTxt
                  .split('\n')
                  .find((l) => l.startsWith('data: ') && l.includes('"url"'));
                if (dataLine) {
                  const arr = JSON.parse(dataLine.slice(6)) as Array<{ url?: string }>;
                  const wavUrl = arr?.[0]?.url;
                  if (wavUrl && /^https?:\/\//i.test(wavUrl)) {
                    const wavRes = await fetch(wavUrl, { signal: AbortSignal.timeout(8000) });
                    if (wavRes.ok) {
                      const wavBytes = new Uint8Array(await wavRes.arrayBuffer());
                      if (wavBytes.length >= 400) {
                        return new Response(wavBytes, {
                          status: 200,
                          headers: {
                            ...corsHeaders,
                            'Content-Type': 'audio/wav',
                            'X-TTS-Engine': 'piper-daniela-es-ar',
                            'X-TTS-Voice': 'es_AR-daniela-high',
                            'Cache-Control': 'public, max-age=86400'
                          }
                        });
                      }
                    }
                  }
                }
              }
            }
          }
        } catch {
          // Fallback automático a Deepgram / Gemini / Google
        }
      }

      // 0A. Motor Profesional Principal: Deepgram Aura-2 Español (200 USD crédito gratis · +100 horas · < 250ms)
      const deepgramKey = (Deno.env.get('DEEPGRAM_API_KEY') || '').trim();
      const deepgramMap: Record<string, string> = {
        Elite: 'aura-2-valerio-es',
        Leon: 'aura-2-valerio-es',
        Valerio: 'aura-2-valerio-es',
        Javier: 'aura-2-javier-es',
        Selena: 'aura-2-selena-es',
        Valentina: 'aura-2-gloria-es',
        Antonia: 'aura-2-antonia-es',
        Carina: 'aura-2-carina-es',
        Alvaro: 'aura-2-alvaro-es',
        Celeste: 'aura-2-celeste-es',
        Estrella: 'aura-2-estrella-es',
        Sirio: 'aura-2-sirio-es',
        Nestor: 'aura-2-nestor-es',
        'aura-2-carina-es': 'aura-2-carina-es',
        'aura-2-alvaro-es': 'aura-2-alvaro-es',
        'aura-2-leon-es': 'aura-2-leon-es',
        'aura-2-valerio-es': 'aura-2-valerio-es',
        'aura-2-javier-es': 'aura-2-javier-es',
        'aura-2-selena-es': 'aura-2-selena-es',
        'aura-2-valentina-es': 'aura-2-valentina-es',
        'aura-2-antonia-es': 'aura-2-antonia-es',
        'aura-2-celeste-es': 'aura-2-celeste-es',
        'aura-2-estrella-es': 'aura-2-estrella-es',
        'aura-2-sirio-es': 'aura-2-sirio-es',
        'aura-2-nestor-es': 'aura-2-nestor-es'
      };
      const dgModel = deepgramMap[reqVoice];
      let dgDebugStatus = '';
      if (deepgramKey && dgModel) {
        try {
          const dgRes = await fetch(
            `https://api.deepgram.com/v1/speak?model=${encodeURIComponent(dgModel)}`,
            {
              method: 'POST',
              headers: {
                Authorization: `Token ${deepgramKey}`,
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({ text: rawText }),
              signal: AbortSignal.timeout(10000)
            }
          );
          dgDebugStatus = String(dgRes.status);
          if (dgRes.ok) {
            const mp3 = new Uint8Array(await dgRes.arrayBuffer());
            if (mp3.length >= 300) {
              return new Response(mp3, {
                status: 200,
                headers: {
                  ...corsHeaders,
                  'Content-Type': 'audio/mpeg',
                  'X-TTS-Engine': 'deepgram-aura-2',
                  'X-TTS-Voice': dgModel,
                  'Cache-Control': 'public, max-age=86400'
                }
              });
            }
          }
        } catch {
          dgDebugStatus = 'err';
        }
      }

      // 0B. Motor Oficial Microsoft Azure Speech Free F0 (500.000 chars/mes US$ 0 · es-AR-ElenaNeural / es-AR-TomasNeural)
      const azureKey = (Deno.env.get('AZURE_SPEECH_KEY') || '').trim();
      const azureRegion = (Deno.env.get('AZURE_SPEECH_REGION') || 'brazilsouth').trim();
      const isAzureVoice =
        reqVoice === 'es-AR-ElenaNeural' ||
        reqVoice === 'es-AR-TomasNeural' ||
        reqVoice === 'ElenaNeural' ||
        reqVoice === 'TomasNeural';
      if (azureKey && isAzureVoice) {
        const azureVoiceName =
          reqVoice === 'es-AR-TomasNeural' || reqVoice === 'TomasNeural'
            ? 'es-AR-TomasNeural'
            : 'es-AR-ElenaNeural';
        const xmlEsc = rawText
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
        const ssml =
          `<speak version='1.0' xml:lang='es-AR'>` +
          `<voice xml:lang='es-AR' name='${azureVoiceName}'><prosody rate='+2%'>${xmlEsc}</prosody></voice></speak>`;
        try {
          const azRes = await fetch(
            `https://${encodeURIComponent(azureRegion)}.tts.speech.microsoft.com/cognitiveservices/v1`,
            {
              method: 'POST',
              headers: {
                'Ocp-Apim-Subscription-Key': azureKey,
                'Content-Type': 'application/ssml+xml',
                'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
                'User-Agent': 'YOUAPPTV-TTS'
              },
              body: ssml,
              signal: AbortSignal.timeout(10000)
            }
          );
          if (azRes.ok) {
            const mp3 = new Uint8Array(await azRes.arrayBuffer());
            if (mp3.length >= 300) {
              return new Response(mp3, {
                status: 200,
                headers: {
                  ...corsHeaders,
                  'Content-Type': 'audio/mpeg',
                  'X-TTS-Engine': 'azure-neural-f0',
                  'X-TTS-Voice': azureVoiceName,
                  'Cache-Control': 'public, max-age=86400'
                }
              });
            }
          }
        } catch {
          // Fallback automático
        }
      }

      // 1. Voz Profesional de Estudio US$ 0: Gemini 2.5 Flash Preview TTS (24kHz WAV)
      const useClassicArgentina = reqVoice === 'Argentina' || isAzureVoice;
      const geminiKey = (Deno.env.get('GEMINI_API_KEY') || '').trim();
      if (geminiKey && !useClassicArgentina) {
        try {
          const gRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${geminiKey}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [
                  {
                    parts: [
                      {
                        text:
                          reqVoice === 'Elite' || reqVoice === 'Charon'
                            ? `Leé exactamente el siguiente texto en español argentino porteño con voz masculina grave, serena, precisa y elegante estilo asistente de estudio, pronunciando fuerte la R (sin agregar ni quitar palabras):\n\n${rawText}`
                            : `Leé exactamente el siguiente texto en español argentino porteño con tono natural, cálido y fluido de locutor profesional de radio FM, pronunciando fuerte la R (sin agregar ni quitar palabras):\n\n${rawText}`
                      }
                    ]
                  }
                ],
                generationConfig: {
                  responseModalities: ['AUDIO'],
                  speechConfig: {
                    voiceConfig: {
                      prebuiltVoiceConfig: { voiceName: geminiVoice }
                    }
                  }
                }
              }),
              signal: AbortSignal.timeout(24000)
            }
          );

          if (gRes.ok) {
            const gJson = await gRes.json().catch(() => null);
            const inline = gJson?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
            if (inline?.data && typeof inline.data === 'string') {
              const binStr = atob(inline.data);
              const pcm = new Uint8Array(binStr.length);
              for (let i = 0; i < binStr.length; i += 1) pcm[i] = binStr.charCodeAt(i);

              // Envolver PCM 24kHz 16-bit mono en encabezado RIFF/WAV estándar de 44 bytes
              const wav = new Uint8Array(44 + pcm.length);
              const view = new DataView(wav.buffer);
              const writeStr = (off: number, s: string) => {
                for (let i = 0; i < s.length; i += 1) view.setUint8(off + i, s.charCodeAt(i));
              };
              writeStr(0, 'RIFF');
              view.setUint32(4, 36 + pcm.length, true);
              writeStr(8, 'WAVE');
              writeStr(12, 'fmt ');
              view.setUint32(16, 16, true);
              view.setUint16(20, 1, true); // PCM
              view.setUint16(22, 1, true); // Mono
              view.setUint32(24, 24000, true); // Sample rate 24kHz
              view.setUint32(28, 24000 * 2, true); // Byte rate
              view.setUint16(32, 2, true); // Block align
              view.setUint16(34, 16, true); // Bits per sample
              writeStr(36, 'data');
              view.setUint32(40, pcm.length, true);
              wav.set(pcm, 44);

              return new Response(wav, {
                status: 200,
                headers: {
                  ...corsHeaders,
                  'Content-Type': 'audio/wav',
                  'X-TTS-Engine': 'gemini-studio',
                  'X-TTS-Voice': geminiVoice,
                  'Cache-Control': 'public, max-age=86400'
                }
              });
            }
          }
        } catch {
          // Fallback automático al motor MP3 de respaldo
        }
      }

      // 2. Respaldo automático: dividir respetando finales de oración / cláusulas (<= 175 chars)
      const sentences = rawText
        .split(/(?<=[.!?;:])\s+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const chunks: string[] = [];
      for (const sent of sentences) {
        if (sent.length <= 175) {
          if (chunks.length > 0 && chunks[chunks.length - 1].length + 1 + sent.length <= 175) {
            chunks[chunks.length - 1] = `${chunks[chunks.length - 1]} ${sent}`;
          } else {
            chunks.push(sent);
          }
          continue;
        }
        // Si una oración sola supera 175 chars, cortar primero por comas y luego por palabras
        const clauses = sent.split(/(?<=,)\s+/);
        let cur = '';
        for (const cl of clauses) {
          if ((cur + ' ' + cl).trim().length <= 175) {
            cur = (cur + ' ' + cl).trim();
          } else {
            if (cur) chunks.push(cur);
            if (cl.length <= 175) {
              cur = cl;
            } else {
              const words = cl.split(/\s+/);
              cur = '';
              for (const w of words) {
                if ((cur + ' ' + w).trim().length > 175) {
                  if (cur) chunks.push(cur);
                  cur = w;
                } else {
                  cur = (cur + ' ' + w).trim();
                }
              }
            }
          }
        }
        if (cur) chunks.push(cur);
      }

      const buffers = await Promise.all(
        chunks.slice(0, 4).map(async (chunk) => {
          const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&tl=${encodeURIComponent(lang)}&client=tw-ob&q=${encodeURIComponent(chunk)}`;
          const r = await fetch(ttsUrl, {
            headers: { 'User-Agent': BROWSER_UA, Referer: 'https://translate.google.com/' }
          });
          if (!r.ok) return new Uint8Array(0);
          return new Uint8Array(await r.arrayBuffer());
        })
      );
      const totalLen = buffers.reduce((acc, b) => acc + b.length, 0);
      if (totalLen < 200) {
        return new Response('tts_unavailable', { status: 502, headers: corsHeaders });
      }
      const merged = new Uint8Array(totalLen);
      let off = 0;
      for (const b of buffers) {
        merged.set(b, off);
        off += b.length;
      }
      return new Response(merged, {
        status: 200,
        headers: {
          ...corsHeaders,
          'Content-Type': 'audio/mpeg',
          'Cache-Control': 'public, max-age=86400'
        }
      });
    }

    const rawUrl = (urlObj.searchParams.get('url') || '').trim();
    const limit = Math.max(1, Math.min(24, Number(urlObj.searchParams.get('limit') || 9) || 9));

    if (!/^https?:\/\/.+/i.test(rawUrl)) {
      return new Response(JSON.stringify({ ok: false, items: [], paragraphs: [], error: 'invalid url' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    const targetUrl = mode === 'article' ? await resolveGoogleNewsUrl(rawUrl) : rawUrl;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14000);
    const res = await fetch(targetUrl, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': mode === 'article' ? BROWSER_UA : 'Mozilla/5.0 (compatible; YOUAPPTV-Lecturas/1.0)',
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
        JSON.stringify({ ok: false, items: [], paragraphs: [], resolvedUrl: targetUrl, status: res.status }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const bodyText = await res.text();

    if (mode === 'article') {
      const ld = extractJsonLdArticle(bodyText);
      const fusion = extractArcFusionArticle(bodyText);
      const htmlParsed = extractHtmlArticle(bodyText);

      const scored = [
        { source: 'json-ld', ...ld, chars: ld.paragraphs.join(' ').length },
        { source: 'arc-fusion', ...fusion, chars: fusion.paragraphs.join(' ').length },
        { source: 'html', ...htmlParsed, chars: htmlParsed.paragraphs.join(' ').length }
      ].sort((a, b) => b.chars - a.chars);

      const winner = scored[0];
      const title = winner.title || ld.title || fusion.title || htmlParsed.title;

      return new Response(
        JSON.stringify({
          ok: winner.paragraphs.length > 0,
          title,
          paragraphs: winner.paragraphs,
          source: winner.source,
          resolvedUrl: targetUrl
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

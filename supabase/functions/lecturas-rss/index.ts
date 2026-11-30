// ============================================================================
// YOUAPP LECTURAS RSS PROXY V1 — Edge Function directa (US$ 0 · Sin rate-limit)
// - Lee cualquier feed RSS/Atom público (diarios de Argentina, LATAM y Google News)
//   directamente desde Deno, sin pasar por rss2json compartido.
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

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const urlObj = new URL(req.url);
    const rssUrl = (urlObj.searchParams.get('url') || '').trim();
    const limit = Math.max(1, Math.min(24, Number(urlObj.searchParams.get('limit') || 9) || 9));

    if (!/^https?:\/\/.+/i.test(rssUrl)) {
      return new Response(JSON.stringify({ ok: false, items: [], error: 'invalid url' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14000);
    const res = await fetch(rssUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; YOUAPPTV-Lecturas/1.0)',
        Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8'
      }
    });
    clearTimeout(timer);

    if (!res.ok) {
      return new Response(JSON.stringify({ ok: false, items: [], status: res.status }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    const xml = await res.text();
    const items = parseRssXml(xml, limit);
    return new Response(JSON.stringify({ ok: true, items }), {
      status: 200,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=300'
      }
    });
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, items: [], error: String(err) }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }
});

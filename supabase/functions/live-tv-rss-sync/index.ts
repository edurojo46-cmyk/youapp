import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.39.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS"
};

const COOLDOWN_MS = 2 * 60 * 60 * 1000; // 2 horas

interface LiveTvChannelDef {
  channelId: string;
  name: string;
  category: "TV de Aire" | "Cable & Noticias" | "Internacional" | "Streams en Vivo";
}

const OFFICIAL_LIVE_TV_FEEDS: LiveTvChannelDef[] = [
  // STREAMS EN VIVO
  { channelId: "UCTHaNTsP7hsVgBxARZTuajw", name: "LUZU TV", category: "Streams en Vivo" },
  { channelId: "UCRtgbxUH456ox51IswIQgZQ", name: "Carnaval Stream", category: "Streams en Vivo" },
  { channelId: "UC7mJ2EDXFomeDIRFu5FtEbA", name: "OLGA", category: "Streams en Vivo" },
  { channelId: "UC6pJGaMdx5Ter_8zYbLoRgA", name: "Blender", category: "Streams en Vivo" },
  { channelId: "UCWSfXECGo1qK_H7SXRaUSMg", name: "Gelatina", category: "Streams en Vivo" },
  { channelId: "UCC1kfsMJko54AqxtcFECt-A", name: "Urbana Play 104.3", category: "Streams en Vivo" },
  { channelId: "UCvCTWHCbBC0b9UIeLeNs8ug", name: "Vorterix", category: "Streams en Vivo" },
  { channelId: "UC-40U87JsevMIMn7PMw4jPw", name: "Neura Media", category: "Streams en Vivo" },
  { channelId: "UCxHSIJgKZ8xVXwLGaGZEmKg", name: "Cenital", category: "Streams en Vivo" },

  // TV DE AIRE
  { channelId: "UChxGASjdNEYHhVKpl667Huw", name: "Telefe Noticias", category: "TV de Aire" },
  { channelId: "UCHc3el42hXKKhjs_1vzWk9A", name: "Telefe Oficial", category: "TV de Aire" },
  { channelId: "UCUT4NmGqjrVpKf2JyiS_bbA", name: "El Nueve Oficial", category: "TV de Aire" },
  { channelId: "UCgmyiPyB_-v5e9ef7Xi1HPw", name: "Telenueve Oficial", category: "TV de Aire" },
  { channelId: "UC0DM_mHV2u6dj8ig51GkQwg", name: "eltrece Oficial", category: "TV de Aire" },
  { channelId: "UCXijW1aVOrGbYc1menLah3Q", name: "América TV Oficial", category: "TV de Aire" },
  { channelId: "UCqmZBc7T8J5TFuRT5uf-j_g", name: "Televisión Pública", category: "TV de Aire" },

  // CABLE & NOTICIAS
  { channelId: "UCj6PcyLvpnIRT_2W_mwa9Aw", name: "Todo Noticias", category: "Cable & Noticias" },
  { channelId: "UCFgk2Q2mVO1BklRQhSv6p0w", name: "C5N Oficial", category: "Cable & Noticias" },
  { channelId: "UCba3hpU7EFBSk817y9qZkiA", name: "LA NACION", category: "Cable & Noticias" },
  { channelId: "UCR9120YBAqMfntqgRTKmkjQ", name: "A24com", category: "Cable & Noticias" },
  { channelId: "UCT7KFGv6s2a-rh2Jq8ZdM1g", name: "Crónica TV", category: "Cable & Noticias" },
  { channelId: "UCrpMfcQNog595v5gAS-oUsQ", name: "Canal 26", category: "Cable & Noticias" },
  { channelId: "UCYvINPByAdCcpA0sWrF3I_w", name: "Radio Mitre", category: "Cable & Noticias" },
  { channelId: "UCs1U5lRXvUJHn0CgXI6oXAw", name: "Radio La Red", category: "Cable & Noticias" },
  { channelId: "UC5wAqJ9NF0fpGH9dVf3h6HA", name: "El Destape", category: "Cable & Noticias" },

  // INTERNACIONAL
  { channelId: "UCT4Jg8h03dD0iN3Pb5L0PMA", name: "DW Español", category: "Internacional" },
  { channelId: "UCUdOoVWuWmgo1wByzcsyKDQ", name: "FRANCE 24 Español", category: "Internacional" },
  { channelId: "UC_lEiu6917IJz03TnntWUaQ", name: "CNN en Español", category: "Internacional" },
  { channelId: "UCyoGb3SMlTlB8CLGVH4c8Rw", name: "euronews (en español)", category: "Internacional" },
  { channelId: "UC7QZIf0dta-XPXsp9Hv4dTw", name: "RTVE Noticias", category: "Internacional" },
  { channelId: "UCEJs1fTF3KszRJGxJY14VrA", name: "NTN24", category: "Internacional" },
  { channelId: "UC2Xq2PK-got3Rtz9ZJ32hLQ", name: "Noticias Caracol", category: "Internacional" },
  { channelId: "UCUsm-fannqOY02PNN67C0KA", name: "NMás", category: "Internacional" },
  { channelId: "UCFxHplbcoJK9m70c4VyTIxg", name: "MILENIO", category: "Internacional" },
  { channelId: "UCoMdktPbSTixAyNGwb-UYkQ", name: "Sky News", category: "Internacional" },
  { channelId: "UCNye-wNBqNL5ZzHSJj3l8Bg", name: "Al Jazeera English", category: "Internacional" },
  { channelId: "UCLA_DiR1FfKNvjuUpBHmylQ", name: "NASA", category: "Internacional" }
];

function categorySlug(cat: string): string {
  return cat
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

interface ParsedEntry {
  videoId: string;
  title: string;
  published: string;
  views: number | null;
  channel: LiveTvChannelDef;
}

function parseYoutubeRss(xml: string, channel: LiveTvChannelDef): ParsedEntry[] {
  const out: ParsedEntry[] = [];
  const blocks = xml.split("<entry>");
  for (let i = 1; i < blocks.length; i++) {
    const block = blocks[i].split("</entry>")[0];
    const vidMatch =
      block.match(/<yt:videoId>([^<]+)<\/yt:videoId>/) ||
      block.match(/<id>yt:video:([^<]+)<\/id>/);
    const titleMatch =
      block.match(/<title>([^<]+)<\/title>/) ||
      block.match(/<media:title>([^<]+)<\/media:title>/);
    const pubMatch = block.match(/<published>([^<]+)<\/published>/);
    const linkMatch = block.match(/<link[^>]+href="([^"]+)"/);
    const viewsMatch = block.match(/<media:statistics[^>]+views="(\d+)"/);

    const videoId = vidMatch?.[1]?.trim();
    const title = titleMatch ? decodeXmlEntities(titleMatch[1].trim()) : "";
    const href = linkMatch?.[1] || "";
    const parsedViews = viewsMatch?.[1] ? Number(viewsMatch[1]) : null;
    if (!videoId || videoId.length !== 11 || !title) continue;
    if (href.includes("/shorts/") || /#shorts\b/i.test(title)) continue;

    out.push({
      videoId,
      title,
      published: pubMatch?.[1]?.trim() || new Date().toISOString(),
      views: parsedViews && Number.isFinite(parsedViews) && parsedViews > 0 ? parsedViews : null,
      channel
    });
  }
  return out;
}

async function fetchFeedWithTimeout(channel: LiveTvChannelDef): Promise<ParsedEntry[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(
      `https://www.youtube.com/feeds/videos.xml?channel_id=${channel.channelId}`,
      { signal: controller.signal }
    );
    if (!res.ok) return [];
    const xml = await res.text();
    return parseYoutubeRss(xml, channel);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function verifyOembed(videoId: string): Promise<{ ok: boolean; authorName: string | null; title: string | null }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(
        `https://www.youtube.com/watch?v=${videoId}`
      )}&format=json`,
      { signal: controller.signal }
    );
    if (!res.ok) return { ok: false, authorName: null, title: null };
    const data = await res.json();
    return {
      ok: true,
      authorName: typeof data.author_name === "string" ? data.author_name.trim() : null,
      title: typeof data.title === "string" ? data.title.trim() : null
    };
  } catch {
    return { ok: false, authorName: null, title: null };
  } finally {
    clearTimeout(timer);
  }
}

async function checkChannelLiveNow(channelId: string): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3800);
  try {
    const res = await fetch(`https://www.youtube.com/channel/${channelId}/live`, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        "Accept-Language": "es-419,es;q=0.9"
      },
      signal: controller.signal
    });
    if (!res.ok) return null;
    const html = await res.text();
    const isLive = /"isLive"\s*:\s*true/.test(html) && !/"isUpcoming"\s*:\s*true/.test(html);
    if (!isLive) return null;
    const canonicalMatch =
      html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/watch\?v=([A-Za-z0-9_-]{11})"/) ||
      html.match(/"videoId":"([A-Za-z0-9_-]{11})"/);
    return canonicalMatch?.[1] || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function resolveLiveNowMap(feeds: LiveTvChannelDef[]): Promise<Record<string, string>> {
  const checks = await Promise.all(
    feeds.map(async (f) => ({ id: f.channelId, vid: await checkChannelLiveNow(f.channelId) }))
  );
  const out: Record<string, string> = {};
  for (const c of checks) {
    if (c.vid) out[c.id] = c.vid;
  }
  return out;
}

export default {
  fetch: async (req: Request) => {
    if (req.method === "OPTIONS") {
      return new Response("ok", { headers: corsHeaders });
    }

    try {
      const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
      const force = Boolean(body?.force);
      const requestedCategory = typeof body?.category === "string" ? body.category.trim() : "";
      const shouldCheckLive = Boolean(body?.checkLive) || requestedCategory === "Streams en Vivo";

      const targetFeeds = requestedCategory
        ? OFFICIAL_LIVE_TV_FEEDS.filter((f) => f.category === requestedCategory)
        : OFFICIAL_LIVE_TV_FEEDS;

      if (targetFeeds.length === 0) {
        return new Response(
          JSON.stringify({ status: "synced", inserted: 0, checkedChannels: 0, liveNow: {} }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
      const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
      const supabase = createClient(supabaseUrl, supabaseServiceKey);

      const catTag = requestedCategory ? `livecat-${categorySlug(requestedCategory)}` : "live-tv-rss";
      const liveNowPromise = shouldCheckLive ? resolveLiveNowMap(targetFeeds) : Promise.resolve({} as Record<string, string>);

      // 1. Cooldown de 2 horas por categoría
      if (!force) {
        const { data: latestRow } = await supabase
          .from("youapp_index")
          .select("updated_at, created_at")
          .eq("source", "live_tv_rss_sync")
          .contains("tags", [catTag])
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        const lastTs = latestRow?.updated_at || latestRow?.created_at;
        if (lastTs) {
          const ageMs = Date.now() - new Date(lastTs).getTime();
          if (Number.isFinite(ageMs) && ageMs < COOLDOWN_MS) {
            const liveNow = await liveNowPromise;
            return new Response(
              JSON.stringify({
                status: "cached",
                inserted: 0,
                category: requestedCategory || "all",
                latestSyncedAt: lastTs,
                liveNow
              }),
              { headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
          }
        }
      }

      // 2. Descargar RSS oficiales en paralelo (US$ 0)
      const feedResults = await Promise.all(targetFeeds.map((ch) => fetchFeedWithTimeout(ch)));

      const allIds: string[] = [];
      for (const list of feedResults) {
        for (const item of list) {
          allIds.push(item.videoId);
        }
      }

      // 3. Filtrar los que ya existen en public.youapp_index
      const existingSet = new Set<string>();
      const uniqueIds = [...new Set(allIds)];
      for (let i = 0; i < uniqueIds.length; i += 100) {
        const slice = uniqueIds.slice(i, i + 100);
        const { data: existingRows } = await supabase
          .from("youapp_index")
          .select("video_id")
          .eq("provider", "youtube")
          .in("video_id", slice);
        for (const r of existingRows || []) {
          if (r.video_id) existingSet.add(r.video_id);
        }
      }

      // 4. Tomar los 3 videos nuevos más recientes POR CANAL
      const newCandidates: ParsedEntry[] = [];
      const seenNew = new Set<string>();
      for (const list of feedResults) {
        let pickedForChannel = 0;
        const sortedList = [...list].sort(
          (a, b) => new Date(b.published).getTime() - new Date(a.published).getTime()
        );
        for (const item of sortedList) {
          if (pickedForChannel >= 3) break;
          if (existingSet.has(item.videoId) || seenNew.has(item.videoId)) continue;
          seenNew.add(item.videoId);
          newCandidates.push(item);
          pickedForChannel++;
        }
      }

      // 5. Verificar oEmbed HTTP 200 en paralelo (lotes de 15)
      const verifiedRows: Record<string, unknown>[] = [];
      const nowIso = new Date().toISOString();

      for (let i = 0; i < newCandidates.length; i += 15) {
        const chunk = newCandidates.slice(i, i + 15);
        const checks = await Promise.all(
          chunk.map(async (entry) => {
            const oe = await verifyOembed(entry.videoId);
            if (!oe.ok) return null;
            const thumb = `https://i.ytimg.com/vi/${entry.videoId}/hqdefault.jpg`;
            const watchUrl = `https://www.youtube.com/watch?v=${entry.videoId}`;
            const embedUrl = `https://www.youtube.com/embed/${entry.videoId}`;
            const rowCatTag = `livecat-${categorySlug(entry.channel.category)}`;
            return {
              video_id: entry.videoId,
              provider: "youtube",
              provider_content_id: entry.videoId,
              url: watchUrl,
              canonical_url: watchUrl,
              embed_url: embedUrl,
              title: oe.title || entry.title,
              creator_name: oe.authorName || entry.channel.name,
              thumbnail: thumb,
              thumbnail_url: thumb,
              language: "es",
              content_state: "active",
              embeddable: true,
              source_verified: true,
              source: "live_tv_rss_sync",
              content_format: "midform",
              tags: ["live-tv-rss", rowCatTag, `ytch-${entry.channel.channelId}`],
              views: entry.views,
              published_at: entry.published,
              created_at: entry.published,
              updated_at: nowIso
            };
          })
        );
        for (const row of checks) {
          if (row) verifiedRows.push(row);
        }
      }

      // 6. Insertar en public.youapp_index
      let inserted = 0;
      if (verifiedRows.length > 0) {
        const { error: insertErr } = await supabase.from("youapp_index").insert(verifiedRows);
        if (!insertErr) {
          inserted = verifiedRows.length;
        } else {
          for (const row of verifiedRows) {
            const { error: singleErr } = await supabase.from("youapp_index").insert(row);
            if (!singleErr) inserted++;
          }
        }
      }

      const liveNow = await liveNowPromise;
      return new Response(
        JSON.stringify({
          status: "synced",
          category: requestedCategory || "all",
          inserted,
          checkedChannels: targetFeeds.length,
          newChecked: newCandidates.length,
          latestSyncedAt: nowIso,
          liveNow
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    } catch (err) {
      return new Response(
        JSON.stringify({
          status: "error",
          message: err instanceof Error ? err.message : String(err)
        }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
  }
};

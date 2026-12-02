import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.39.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS"
};

const COOLDOWN_MS = 2 * 60 * 60 * 1000; // 2 horas

interface ReelsFeedChannel {
  channelId: string;
  name: string;
  topic: "deportes" | "streaming" | "noticias" | "musica" | "tech" | "religioso" | "autoayuda";
}

// Canales oficiales ya verificados con RSS activo HTTP 200 (US$ 0)
const OFFICIAL_REELS_FEEDS: ReelsFeedChannel[] = [
  // DEPORTES
  { channelId: "UC72ZaBKI-Bo5fjmWEYonhJw", name: "TyC Sports", topic: "deportes" },
  { channelId: "UCFmMw7yTuLTCuMhpZD5dVsg", name: "ESPN Fans", topic: "deportes" },
  { channelId: "UCI5RY8G0ar-hLIaUJvx58Lw", name: "TNT Sports Argentina", topic: "deportes" },
  { channelId: "UCJmCVoUfCBQb9lcfXIS8nXQ", name: "Liga Profesional AFA", topic: "deportes" },
  { channelId: "UClgFf9mS1mZI2D_vo-ZTpmQ", name: "CONMEBOL Libertadores", topic: "deportes" },
  { channelId: "UCpcTrCXblq78GZrTUTLWeBw", name: "FIFA", topic: "deportes" },
  { channelId: "UCTv-XvfzLX3i4IGWAm4sbmA", name: "LALIGA", topic: "deportes" },
  { channelId: "UCXq6nwzvf5x4QKxA3CjHXbg", name: "River Plate", topic: "deportes" },
  { channelId: "UCPlRurmY1Vn_lfwn-vKX6BQ", name: "El Canal de Boca", topic: "deportes" },
  { channelId: "UCWV3obpZVGgJ3j9FVhEjF2Q", name: "Real Madrid", topic: "deportes" },
  { channelId: "UC14UlmYlSNiQCBe9Eookf_A", name: "FC Barcelona", topic: "deportes" },

  // STREAMING
  { channelId: "UCTHaNTsP7hsVgBxARZTuajw", name: "LUZU TV", topic: "streaming" },
  { channelId: "UCWXRkZWaGqz-LCIHfCFR40w", name: "OLGA", topic: "streaming" },
  { channelId: "UC6pJGaMdx5Ter_8zYbLoRgA", name: "Blender", topic: "streaming" },
  { channelId: "UCWSfXECGo1qK_H7SXRaUSMg", name: "Gelatina", topic: "streaming" },
  { channelId: "UCRtgbxUH456ox51IswIQgZQ", name: "Carnaval Stream", topic: "streaming" },
  { channelId: "UCC1kfsMJko54AqxtcFECt-A", name: "Urbana Play 104.3", topic: "streaming" },

  // NOTICIAS
  { channelId: "UCj6PcyLvpnIRT_2W_mwa9Aw", name: "Todo Noticias", topic: "noticias" },
  { channelId: "UCFgk2Q2mVO1BklRQhSv6p0w", name: "C5N", topic: "noticias" },
  { channelId: "UCba3hpU7EFBSk817y9qZkiA", name: "LA NACION", topic: "noticias" },
  { channelId: "UChxGASjdNEYHhVKpl667Huw", name: "Telefe Noticias", topic: "noticias" },
  { channelId: "UCT4Jg8h03dD0iN3Pb5L0PMA", name: "DW Español", topic: "noticias" },
  { channelId: "UCUdOoVWuWmgo1wByzcsyKDQ", name: "FRANCE 24 Español", topic: "noticias" },
  { channelId: "UC_lEiu6917IJz03TnntWUaQ", name: "CNN en Español", topic: "noticias" },

  // CIENCIA / TECH
  { channelId: "UCLA_DiR1FfKNvjuUpBHmylQ", name: "NASA", topic: "tech" },
  { channelId: "UCHc3el42hXKKhjs_1vzWk9A", name: "Telefe", topic: "streaming" },
  { channelId: "UC0DM_mHV2u6dj8ig51GkQwg", name: "eltrece", topic: "streaming" },

  // RELIGIOSO
  { channelId: "UCOW5HPEpO7oFtOUTQDjbfMw", name: "Padre Luis Toro", topic: "religioso" },
  { channelId: "UCYBvW57DuPrWwGdEe-BkMSg", name: "EWTN News Español", topic: "religioso" },
  { channelId: "UC5IhMW3nYXyBODozNVFwtOg", name: "EWTN Español", topic: "religioso" },
  { channelId: "UCnB5vfb9FMMNTnC6-kAT3fQ", name: "Vatican News Español", topic: "religioso" },
  { channelId: "UC9ZuezXHTQu3y8Qi39tr10Q", name: "Dante Gebel", topic: "religioso" },

  // AUTOAYUDA
  { channelId: "UCMXmX01zKV7Ffp_zBUTwJcA", name: "Walter Riso", topic: "autoayuda" },
  { channelId: "UCI0pkMo-pDjVurZWJQu3bLg", name: "Mario Alonso Puig", topic: "autoayuda" },
  { channelId: "UCjz8dmJ0bl7OJhQCVw9lv9w", name: "Marian Rojas-Estapé", topic: "autoayuda" },
  { channelId: "UCaJn62OsuN8uVEDop1-e4ZA", name: "Bernardo Stamateas", topic: "autoayuda" },
  { channelId: "UCbmUbkkAB8BWgRgTKDdKANQ", name: "Gabriel Rolón", topic: "autoayuda" }
];

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

interface ParsedShort {
  videoId: string;
  title: string;
  published: string;
  views: number | null;
  channel: ReelsFeedChannel;
}

function parseYoutubeShortsRss(xml: string, channel: ReelsFeedChannel): ParsedShort[] {
  const out: ParsedShort[] = [];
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

    // Solo YouTube Shorts verticales 9:16 reales
    const isShort = href.includes("/shorts/") || /#shorts?\b/i.test(title);
    if (!isShort) continue;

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

async function fetchShortsFeed(channel: ReelsFeedChannel): Promise<ParsedShort[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(
      `https://www.youtube.com/feeds/videos.xml?channel_id=${channel.channelId}`,
      { signal: controller.signal }
    );
    if (!res.ok) return [];
    const xml = await res.text();
    return parseYoutubeShortsRss(xml, channel);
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
        `https://www.youtube.com/shorts/${videoId}`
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

export default {
  fetch: async (req: Request) => {
    if (req.method === "OPTIONS") {
      return new Response("ok", { headers: corsHeaders });
    }

    try {
      const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
      const force = Boolean(body?.force);

      const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
      const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
      const supabase = createClient(supabaseUrl, supabaseServiceKey);

      if (!force) {
        const { data: latestRow } = await supabase
          .from("youapp_index")
          .select("updated_at, created_at")
          .eq("source", "reels_rss_sync")
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        const lastTs = latestRow?.updated_at || latestRow?.created_at;
        if (lastTs) {
          const ageMs = Date.now() - new Date(lastTs).getTime();
          if (Number.isFinite(ageMs) && ageMs < COOLDOWN_MS) {
            return new Response(
              JSON.stringify({ status: "cached", inserted: 0, latestSyncedAt: lastTs }),
              { headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
          }
        }
      }

      const feedResults = await Promise.all(
        OFFICIAL_REELS_FEEDS.map((ch) => fetchShortsFeed(ch))
      );

      const allIds: string[] = [];
      for (const list of feedResults) {
        for (const item of list) allIds.push(item.videoId);
      }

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

      // Hasta 4 Shorts nuevos por canal para variedad balanceada
      const newCandidates: ParsedShort[] = [];
      const seenNew = new Set<string>();
      for (const list of feedResults) {
        let picked = 0;
        const sorted = [...list].sort(
          (a, b) => new Date(b.published).getTime() - new Date(a.published).getTime()
        );
        for (const item of sorted) {
          if (picked >= 4) break;
          if (existingSet.has(item.videoId) || seenNew.has(item.videoId)) continue;
          seenNew.add(item.videoId);
          newCandidates.push(item);
          picked++;
        }
      }

      const verifiedRows: Record<string, unknown>[] = [];
      const nowIso = new Date().toISOString();

      for (let i = 0; i < newCandidates.length; i += 15) {
        const chunk = newCandidates.slice(i, i + 15);
        const checks = await Promise.all(
          chunk.map(async (entry) => {
            const oe = await verifyOembed(entry.videoId);
            if (!oe.ok) return null;
            const thumb = `https://i.ytimg.com/vi/${entry.videoId}/hqdefault.jpg`;
            const shortsUrl = `https://www.youtube.com/shorts/${entry.videoId}`;
            const embedUrl = `https://www.youtube.com/embed/${entry.videoId}`;
            return {
              video_id: entry.videoId,
              provider: "youtube",
              provider_content_id: entry.videoId,
              url: shortsUrl,
              canonical_url: shortsUrl,
              embed_url: embedUrl,
              title: oe.title || entry.title,
              creator_name: oe.authorName || entry.channel.name,
              thumbnail: thumb,
              thumbnail_url: thumb,
              language: "es",
              content_state: "active",
              embeddable: true,
              source_verified: true,
              source: "reels_rss_sync",
              content_format: "short",
              tags: ["short-verificado", "reels-short", entry.channel.topic],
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

      return new Response(
        JSON.stringify({
          status: "synced",
          inserted,
          checkedChannels: OFFICIAL_REELS_FEEDS.length,
          shortsFound: uniqueIds.length,
          newChecked: newCandidates.length,
          latestSyncedAt: nowIso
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

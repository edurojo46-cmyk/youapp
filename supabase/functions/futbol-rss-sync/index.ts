import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.39.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS"
};

const COOLDOWN_MS = 2 * 60 * 60 * 1000; // 2 horas

interface OfficialFeedChannel {
  id: string;
  name: string;
  tag: string;
  cat: string;
  channelId: string;
}

const OFFICIAL_FUTBOL_FEEDS: OfficialFeedChannel[] = [
  { id: "tyc-sports", name: "TyC Sports", tag: "ch-tyc-sports", cat: "futbol-argentino", channelId: "UC72ZaBKI-Bo5fjmWEYonhJw" },
  { id: "espn", name: "ESPN Fans", tag: "ch-espn", cat: "futbol-argentino", channelId: "UCFmMw7yTuLTCuMhpZD5dVsg" },
  { id: "tnt-sports", name: "TNT Sports Argentina", tag: "ch-tnt-sports", cat: "futbol-argentino", channelId: "UCI5RY8G0ar-hLIaUJvx58Lw" },
  { id: "dsports", name: "DSports", tag: "ch-dsports", cat: "debate-programas", channelId: "UCWSsHdxrwVLlOSdPJ44y9sw" },
  { id: "lpf", name: "Liga Profesional de Fútbol de la AFA", tag: "ch-lpf", cat: "futbol-argentino", channelId: "UCJmCVoUfCBQb9lcfXIS8nXQ" },
  { id: "copa-argentina", name: "Copa Argentina", tag: "ch-copa-argentina", cat: "futbol-argentino", channelId: "UCtKGtZ39j8R_gGQn80maeKw" },
  { id: "conmebol", name: "CONMEBOL Libertadores", tag: "ch-conmebol-libertadores", cat: "libertadores-copas", channelId: "UClgFf9mS1mZI2D_vo-ZTpmQ" },
  { id: "afa-seleccion", name: "AFA Estudio", tag: "ch-afa-seleccion", cat: "seleccion-mundiales", channelId: "UC3aEpwCbF83KYG5dzHJOeew" },
  { id: "fifa", name: "FIFA", tag: "ch-fifa", cat: "seleccion-mundiales", channelId: "UCpcTrCXblq78GZrTUTLWeBw" },
  { id: "laliga", name: "LALIGA EA SPORTS", tag: "ch-laliga", cat: "futbol-europeo", channelId: "UCTv-XvfzLX3i4IGWAm4sbmA" },
  { id: "serie-a", name: "Serie A", tag: "ch-serie-a", cat: "futbol-europeo", channelId: "UCBJeMCIeLQos7wacox4hmLQ" },
  { id: "river", name: "River Plate", tag: "ch-river", cat: "futbol-argentino", channelId: "UCXq6nwzvf5x4QKxA3CjHXbg" },
  { id: "boca", name: "El Canal de Boca", tag: "ch-boca", cat: "futbol-argentino", channelId: "UCPlRurmY1Vn_lfwn-vKX6BQ" },
  { id: "racing", name: "Racing Club", tag: "ch-racing", cat: "futbol-argentino", channelId: "UCYiIJiDPGRS99emb9qz-mCQ" },
  { id: "independiente", name: "Club Atlético Independiente", tag: "ch-independiente", cat: "futbol-argentino", channelId: "UCvjX3jBp_iLCZCpKqlXhHDw" },
  { id: "real-madrid", name: "Real Madrid C.F", tag: "ch-real-madrid", cat: "futbol-europeo", channelId: "UCWV3obpZVGgJ3j9FVhEjF2Q" },
  { id: "barcelona", name: "FC Barcelona", tag: "ch-barcelona", cat: "futbol-europeo", channelId: "UC14UlmYlSNiQCBe9Eookf_A" },
  { id: "chiringuito", name: "El Chiringuito", tag: "ch-chiringuito", cat: "debate-programas", channelId: "UCznSLkPhcORf0JhonB7Aegg" },
  { id: "azz", name: "AZZ", tag: "ch-azz", cat: "debate-programas", channelId: "UCgLBmUFPO8JtZ1nPIBQGMlQ" },
  { id: "deportv", name: "DEPORTV", tag: "ch-deportv", cat: "futbol-argentino", channelId: "UCSmh3DFxBwFurMttT60PQ1g" }
];

const BAD_PATTERNS = [
  /\bea\s*fc\b/i,
  /\bfc\s*2[4-9]\b/i,
  /\bfifa\s*2[0-9]\b/i,
  /\befootball\b/i,
  /\bpes\s*20[12][0-9]\b/i,
  /\bgameplay\b/i,
  /\bmodo\s*carrera\b/i,
  /\bultimate\s*team\b/i,
  /\b#shorts\b/i,
  /\ben vivo gratis\b|\bver gratis online\b/i
];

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
  isShort: boolean;
  channel: OfficialFeedChannel;
}

function parseYoutubeRss(xml: string, channel: OfficialFeedChannel): ParsedEntry[] {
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

    const isShort = href.includes("/shorts/") || /#shorts\b/i.test(title);
    if (isShort) continue;
    if (BAD_PATTERNS.some((rx) => rx.test(title))) continue;

    out.push({
      videoId,
      title,
      published: pubMatch?.[1]?.trim() || new Date().toISOString(),
      views: parsedViews && Number.isFinite(parsedViews) && parsedViews > 0 ? parsedViews : null,
      isShort: false,
      channel
    });
  }
  return out;
}

async function fetchFeedWithTimeout(channel: OfficialFeedChannel): Promise<ParsedEntry[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5500);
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

      // 1. Verificar cooldown de 2 horas para no repetir consultas innecesarias
      if (!force) {
        const { data: latestRow } = await supabase
          .from("youapp_index")
          .select("updated_at, created_at")
          .eq("source", "futbol_rss_sync")
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        const lastTs = latestRow?.updated_at || latestRow?.created_at;
        if (lastTs) {
          const ageMs = Date.now() - new Date(lastTs).getTime();
          if (Number.isFinite(ageMs) && ageMs < COOLDOWN_MS) {
            return new Response(
              JSON.stringify({
                status: "cached",
                inserted: 0,
                latestSyncedAt: lastTs,
                nextSyncInMinutes: Math.max(1, Math.round((COOLDOWN_MS - ageMs) / 60000))
              }),
              { headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
          }
        }
      }

      // 2. Descargar los 20 feeds RSS oficiales en paralelo (US$ 0, sin cuota de API)
      const feedResults = await Promise.all(
        OFFICIAL_FUTBOL_FEEDS.map((ch) => fetchFeedWithTimeout(ch))
      );

      const byVideoId = new Map<string, ParsedEntry>();
      for (const list of feedResults) {
        for (const item of list) {
          if (!byVideoId.has(item.videoId)) {
            byVideoId.set(item.videoId, item);
          }
        }
      }

      const allIds = Array.from(byVideoId.keys());
      if (allIds.length === 0) {
        return new Response(
          JSON.stringify({ status: "synced", inserted: 0, checkedChannels: OFFICIAL_FUTBOL_FEEDS.length }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // 3. Filtrar los que ya existen en public.youapp_index
      const existingSet = new Set<string>();
      for (let i = 0; i < allIds.length; i += 100) {
        const slice = allIds.slice(i, i + 100);
        const { data: existingRows } = await supabase
          .from("youapp_index")
          .select("video_id")
          .eq("provider", "youtube")
          .in("video_id", slice);
        for (const r of existingRows || []) {
          if (r.video_id) existingSet.add(r.video_id);
        }
      }

      // Garantizar al menos los 3 videos nuevos más recientes POR CANAL (20 canales x 3 = 60 máx)
      // para que ningún canal hiperactivo tape a los demás.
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

      // 4. Auditar oEmbed HTTP 200 en paralelo (lotes de 15)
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
              source: "futbol_rss_sync",
              content_format: "midform",
              tags: ["futbol-verificado", "futbol", "deportes", entry.channel.cat, entry.channel.tag],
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

      // 5. Guardar nuevos verificados en public.youapp_index
      // (Nota: youapp_index_provider_content_id es índice único parcial, por eso usamos insert tras filtrar existingSet)
      let inserted = 0;
      if (verifiedRows.length > 0) {
        const { error: insertErr } = await supabase
          .from("youapp_index")
          .insert(verifiedRows);
        if (!insertErr) {
          inserted = verifiedRows.length;
        } else {
          // Fallback fila por fila por si hubo un duplicado concurrente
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
          checkedChannels: OFFICIAL_FUTBOL_FEEDS.length,
          candidatesFound: allIds.length,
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

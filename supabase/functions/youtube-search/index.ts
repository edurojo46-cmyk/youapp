import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function parseDurationSec(txt: string): number {
  if (!txt || /vivo/i.test(txt)) return 0;
  const parts = String(txt).trim().split(":").map(Number);
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

function parseViewsNum(txt: string): number {
  if (!txt) return 0;
  const clean = String(txt).toLowerCase().replace(/\./g, "").replace(/,/g, ".");
  const m = clean.match(/([\d.]+)\s*(mill|m|mil|k)/i);
  if (m) {
    const num = parseFloat(m[1]);
    if (m[2].startsWith("mill") || m[2] === "m") return Math.round(num * 1_000_000);
    return Math.round(num * 1_000);
  }
  const digits = String(txt).replace(/\D/g, "");
  return digits ? Number(digits) : 0;
}

async function autoIndexVideosToDb(videos: any[], query: string, gl: string): Promise<void> {
  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!supabaseUrl || !serviceRoleKey || !Array.isArray(videos) || videos.length === 0) return;

  try {
    const valid = videos
      .filter((v) => v && /^[A-Za-z0-9_-]{11}$/.test(String(v.id || "")))
      .slice(0, 20);
    if (valid.length === 0) return;

    const sb = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const ids = valid.map((v) => String(v.id));
    const { data: existingRows } = await sb
      .from("youapp_index")
      .select("provider_content_id")
      .eq("provider", "youtube")
      .in("provider_content_id", ids);

    const existingSet = new Set(
      (existingRows || []).map((r: any) => String(r.provider_content_id || ""))
    );
    const fresh = valid.filter((v) => !existingSet.has(String(v.id)));
    if (fresh.length === 0) return;

    const nowIso = new Date().toISOString();
    const countryTag = `country-${gl.toLowerCase()}`;
    const qLower = query.toLowerCase();
    const extraTags: string[] = ["auto-indexed", countryTag];
    if (/documental|historia|biograf/i.test(qLower)) extraTags.push("documentales");
    if (/pel[ií]cula|cine/i.test(qLower)) extraTags.push("cine");
    if (/misa|evangelio|biblia|iglesia|dios|cat[oó]lic/i.test(qLower)) extraTags.push("religioso");

    const rows = fresh.map((v) => {
      const vid = String(v.id);
      const durSec = parseDurationSec(String(v.durationText || ""));
      const views = parseViewsNum(String(v.viewsText || ""));
      const contentFormat = v.isLive
        ? "live"
        : durSec > 0 && durSec <= 90
          ? "short"
          : durSec >= 1200
            ? "longform"
            : "midform";
      const thumb = `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
      const watchUrl = `https://www.youtube.com/watch?v=${vid}`;
      return {
        video_id: vid,
        provider_content_id: vid,
        provider: "youtube",
        url: watchUrl,
        canonical_url: watchUrl,
        embed_url: `https://www.youtube.com/embed/${vid}`,
        title: String(v.title || "Video de YouTube").slice(0, 220),
        creator_name: String(v.channelTitle || "YouTube").slice(0, 120),
        creator_id: v.channelId ? String(v.channelId) : null,
        thumbnail: thumb,
        thumbnail_url: thumb,
        duration_text: String(v.durationText || "").slice(0, 32) || null,
        duration_seconds: durSec > 0 ? durSec : null,
        views: views > 0 ? views : 0,
        language: "es",
        content_state: "active",
        content_format: contentFormat,
        embeddable: true,
        source_verified: true,
        source: "youtube_search_auto_index",
        tags: extraTags,
        created_at: nowIso,
      };
    });

    const { error } = await sb.from("youapp_index").insert(rows);
    if (error) {
      // Fallback fila por fila por si una fila chocó por concurrencia
      for (const row of rows) {
        await sb.from("youapp_index").insert(row).catch(() => {});
      }
    }
  } catch {
    // Nunca interrumpir la búsqueda principal por un error de auto-indexado
  }
}

serve(async (req) => {
  // Manejo de CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { query, sortByDate, duration, gl } = await req.json();
    const q = (query || "").trim();
    const countryGl = /^[A-Z]{2}$/.test(String(gl || "").toUpperCase())
      ? String(gl).toUpperCase()
      : "AR";

    if (!q) {
      return new Response(
        JSON.stringify({ success: false, error: "Query is required", videos: [], channels: [] }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Filtro nativo de YouTube InnerTube (duración larga >20 min para Documental/Película, o por fecha)
    const spParam =
      duration === "long"
        ? sortByDate
          ? "CAISBBABGAI%3D"
          : "EgIYAg%3D%3D"
        : duration === "medium"
          ? "EgIYAw%3D%3D"
          : sortByDate
            ? "CAISAhAB"
            : "EgIQAQ%3D%3D";

    // Consulta interna a YouTube InnerTube desde el servidor (0 CORS, 0 Cuotas)
    const ytRes = await fetch("https://www.youtube.com/youtubei/v1/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
      },
      body: JSON.stringify({
        context: {
          client: {
            clientName: "WEB",
            clientVersion: "2.20250101.00.00",
            hl: "es",
            gl: countryGl,
          },
        },
        query: q,
        params: spParam,
      }),
    });

    if (!ytRes.ok) {
      throw new Error(`YouTube responded with status ${ytRes.status}`);
    }

    const data = await ytRes.json();
    const { videos, channels } = extractRenderers(data);

    // Auto-indexar los videos nuevos en public.youapp_index en segundo plano (0 ms de demora)
    const indexTask = autoIndexVideosToDb(videos, q, countryGl);
    const edgeRuntime = (globalThis as any).EdgeRuntime;
    if (edgeRuntime && typeof edgeRuntime.waitUntil === "function") {
      edgeRuntime.waitUntil(indexTask);
    } else {
      void indexTask;
    }

    return new Response(
      JSON.stringify({
        success: true,
        query: q,
        gl: countryGl,
        duration: duration || null,
        videos,
        channels,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({
        success: false,
        error: err.message || "Failed to search YouTube",
        videos: [],
        channels: [],
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});

function extractRenderers(ytData: any) {
  const videos: any[] = [];
  const channels: any[] = [];

  function traverse(node: any) {
    if (!node || typeof node !== "object") return;

    // Video Renderer
    if (node.videoRenderer) {
      const vr = node.videoRenderer;
      const vidId = vr.videoId;
      if (vidId) {
        const title = vr.title?.runs?.map((r: any) => r.text).join("") || vr.title?.simpleText || "Video de YouTube";
        const channelTitle = vr.ownerText?.runs?.[0]?.text || vr.shortBylineText?.runs?.[0]?.text || "Canal";
        const channelId = vr.ownerText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId || vr.channelId || "";
        const channelAvatar = vr.channelThumbnailSupportedRenderers?.channelThumbnailWithLinkRenderer?.thumbnail?.thumbnails?.slice(-1)[0]?.url;

        const isLive = Boolean(
          vr.badges?.some((b: any) => {
            const label = b.metadataBadgeRenderer?.label?.toLowerCase() || "";
            return label.includes("live") || label.includes("vivo") || label.includes("directo");
          }) || vr.thumbnailOverlays?.some((o: any) => o.thumbnailOverlayTimeStatusRenderer?.style === "LIVE")
        );

        const durationText = isLive
          ? "🔴 EN VIVO"
          : vr.lengthText?.simpleText ||
            vr.lengthText?.runs?.map((r: any) => r.text).join("") ||
            vr.thumbnailOverlays?.find((o: any) => o.thumbnailOverlayTimeStatusRenderer)?.thumbnailOverlayTimeStatusRenderer?.text?.simpleText ||
            "";

        const viewsText = vr.viewCountText?.simpleText || vr.shortViewCountText?.simpleText || vr.shortViewCountText?.runs?.map((r: any) => r.text).join("") || "";
        const publishedText = vr.publishedTimeText?.simpleText || "";
        const description = vr.detailedMetadataSnippets?.[0]?.snippetText?.runs?.map((r: any) => r.text).join("") || vr.descriptionSnippet?.runs?.map((r: any) => r.text).join("") || "";

        const thumbs = vr.thumbnail?.thumbnails || [];
        const thumbUrl = thumbs.length > 0 ? thumbs[thumbs.length - 1].url : `https://i.ytimg.com/vi/${vidId}/hqdefault.jpg`;

        const isVerified = Boolean(
          vr.ownerBadges?.some(
            (b: any) =>
              b.metadataBadgeRenderer?.style?.includes("VERIFIED") ||
              b.metadataBadgeRenderer?.tooltip?.toLowerCase().includes("verificado")
          )
        );

        videos.push({
          id: vidId,
          type: "video",
          title,
          description,
          thumbnail: thumbUrl.startsWith("//") ? `https:${thumbUrl}` : thumbUrl,
          videoUrl: `https://www.youtube.com/embed/${vidId}`,
          channelTitle,
          channelId,
          channelAvatar,
          durationText,
          viewsText,
          publishedText,
          isLive,
          isVerified,
        });
      }
    }

    // Channel Renderer
    if (node.channelRenderer) {
      const cr = node.channelRenderer;
      const cid = cr.channelId;
      if (cid) {
        const name = cr.title?.simpleText || cr.title?.runs?.map((r: any) => r.text).join("") || "Canal";
        const handle = cr.subscriberCountText?.simpleText?.startsWith("@")
          ? cr.subscriberCountText.simpleText
          : `@${name.toLowerCase().replace(/\s+/g, "").replace(/[^a-z0-9]/g, "")}`;
        const subscribersText = cr.videoCountText?.simpleText || cr.subscriberCountText?.simpleText || "Canal Oficial";
        const description = cr.descriptionSnippet?.runs?.map((r: any) => r.text).join("") || "";
        const thumbs = cr.thumbnail?.thumbnails || [];
        const avatarUrl = thumbs.length > 0 ? thumbs[thumbs.length - 1].url : `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=151329&color=00f0ff`;

        const isVerified = Boolean(
          cr.ownerBadges?.some(
            (b: any) =>
              b.metadataBadgeRenderer?.style?.includes("VERIFIED") ||
              b.metadataBadgeRenderer?.tooltip?.toLowerCase().includes("verificado")
          )
        );

        channels.push({
          id: cid,
          type: "channel",
          title: name,
          description,
          thumbnail: avatarUrl.startsWith("//") ? `https:${avatarUrl}` : avatarUrl,
          videoUrl: `https://www.youtube.com/embed/videoseries?list=UU${cid.replace(/^UC/, "")}`,
          channelTitle: name,
          channelId: cid,
          channelAvatar: avatarUrl.startsWith("//") ? `https:${avatarUrl}` : avatarUrl,
          subscribersText,
          handle,
          isLive: false,
          isVerified,
        });
      }
    }

    for (const key of Object.keys(node)) {
      if (Array.isArray(node[key])) {
        node[key].forEach(traverse);
      } else if (node[key] && typeof node[key] === "object") {
        traverse(node[key]);
      }
    }
  }

  traverse(ytData);
  return { videos, channels };
}

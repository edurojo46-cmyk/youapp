// Supabase Edge Function: YOUAPP Smart Video Summary (US$ 0 · 0 APIs pagas)
// Extrae capítulos reales, descripción completa y subtítulos/transcripción pública de YouTube
// para generar 4 bloques informativos reales + 5 escenas clave con timestamps exactos.

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

interface Beat {
  label: string;
  text: string;
  seekSec: number;
}

interface Scene {
  start: number;
  end: number;
  label: string;
}

function decodeHtmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ')
    .trim();
}

function parseTimestampToSec(ts: string): number {
  const parts = ts.split(':').map(Number);
  if (parts.some(Number.isNaN)) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

function extractChaptersFromDescription(desc: string, durSec: number): Array<{ sec: number; title: string }> {
  const chapters: Array<{ sec: number; title: string }> = [];
  const lines = desc.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    const m = line.match(/^(\d{1,2}:\d{2}(?::\d{2})?)\s*[-–—:|.]?\s*(.{3,80})$/);
    if (!m) continue;
    const sec = parseTimestampToSec(m[1]);
    const title = m[2].replace(/https?:\/\/\S+/gi, '').trim();
    if (title.length >= 3 && (durSec <= 0 || sec < durSec - 5)) {
      chapters.push({ sec, title });
    }
  }
  return chapters.length >= 3 ? chapters : [];
}

function cleanDescSentences(desc: string): string[] {
  const cleaned = desc
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/#\S+/g, ' ')
    .replace(/@\S+/g, ' ')
    .replace(/\d{1,2}:\d{2}(?::\d{2})?/g, ' ')
    .replace(/[•►▶🔥👇👉✅⭐🎬📺🎵🔔═─━]+/g, ' ')
    .replace(
      /\b(suscrib[ií]te|dale like|seguinos|redes sociales|instagram|tiktok|twitter|facebook|patreon|mercadopago|cafecito|contacto comercial|derechos reservados|copyright)[^.\n]*/gi,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();

  return cleaned
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 30 && s.length <= 220)
    .slice(0, 6);
}

interface CaptionSeg {
  start: number;
  text: string;
}

function parseTimedTextXml(xml: string): CaptionSeg[] {
  const out: CaptionSeg[] = [];
  const re = /<text\s+start="([\d.]+)"[^>]*>([\s\S]*?)<\/text>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) !== null) {
    const start = Math.floor(Number(m[1]) || 0);
    const text = decodeHtmlEntities(m[2].replace(/<[^>]+>/g, ' '));
    if (text && !/^\[.*\]$/.test(text)) {
      out.push({ start, text });
    }
  }
  return out;
}

function buildExtractiveBeatsFromTranscript(
  segs: CaptionSeg[],
  durSec: number,
  title: string,
  author: string
): { beats: Beat[]; scenes: Scene[] } {
  // Agrupar segmentos en ventanas de ~22 s con texto limpio
  const chunks: Array<{ start: number; text: string; score: number }> = [];
  let curStart = segs[0]?.start || 0;
  let buf: string[] = [];

  const STOP = new Set([
    'de', 'la', 'el', 'en', 'y', 'a', 'los', 'las', 'que', 'del', 'un', 'una', 'por', 'con',
    'para', 'es', 'no', 'se', 'lo', 'como', 'mas', 'más', 'pero', 'sus', 'le', 'ya', 'o',
    'este', 'esta', 'esto', 'si', 'sí', 'muy', 'bien', 'bueno', 'entonces', 'ahora', 'aqui', 'aquí'
  ]);
  const titleWords = new Set(
    title
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4 && !STOP.has(w))
  );

  const flushChunk = () => {
    const joined = buf.join(' ').replace(/\s+/g, ' ').trim();
    if (joined.length >= 45) {
      const norm = joined
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      const words = norm.split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !STOP.has(w));
      const uniqueWords = new Set(words);
      let score = uniqueWords.size;
      for (const w of uniqueWords) {
        if (titleWords.has(w)) score += 4;
      }
      if (/\b(importante|clave|resumen|conclusion|conclusi[oó]n|porque|ejemplo|secreto|verdad|historia|paso|primero|segundo|finalmente)\b/i.test(joined)) {
        score += 6;
      }
      if (/\b(suscrib|campanita|patrocin|sponsor|canal|like)\b/i.test(joined)) {
        score -= 10;
      }
      chunks.push({ start: curStart, text: joined.slice(0, 210), score });
    }
    buf = [];
  };

  for (const s of segs) {
    if (buf.length === 0) curStart = s.start;
    buf.push(s.text);
    if (s.start - curStart >= 18 || buf.join(' ').length >= 185) {
      flushChunk();
    }
  }
  flushChunk();

  const totalDur = Math.max(durSec, (segs[segs.length - 1]?.start || 120) + 15);
  const quarters: Array<[number, number, string]> = [
    [0.02, 0.22, '1 · Inicio'],
    [0.24, 0.52, '2 · Desarrollo'],
    [0.54, 0.78, '3 · Punto clave'],
    [0.80, 0.97, '4 · Conclusión']
  ];

  const beats: Beat[] = [];
  const scenes: Scene[] = [];

  for (const [lo, hi, label] of quarters) {
    const minS = Math.floor(totalDur * lo);
    const maxS = Math.floor(totalDur * hi);
    const candidates = chunks.filter((c) => c.start >= minS && c.start <= maxS);
    const best =
      candidates.sort((a, b) => b.score - a.score)[0] ||
      chunks.find((c) => c.start >= minS) ||
      chunks[0];
    if (!best) continue;

    // Recortar en un límite limpio de palabra
    let snippet = best.text.trim();
    if (snippet.length > 175) {
      const cut = snippet.lastIndexOf(' ', 175);
      snippet = `${snippet.slice(0, cut > 90 ? cut : 175)}…`;
    }
    const cleanText =
      beats.length === 0
        ? `En «${title}»${author ? ` (${author})` : ''}: ${snippet}`
        : snippet;

    beats.push({ label, text: cleanText, seekSec: best.start });
    scenes.push({
      start: best.start,
      end: Math.min(totalDur - 2, best.start + 26),
      label: label.replace(/^\d+\s*·\s*/, '')
    });
  }

  return { beats, scenes };
}

function cleanTitleForWiki(raw: string): string {
  return raw
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
    .replace(/\b(pel[ií]cula completa|documental completo|en espa[ñn]ol|subtitulada|latino|hd|4k|1080p|oficial|official|video|recital completo|en vivo|full movie|especial)\b/gi, ' ')
    .replace(/[|•·–—:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 70);
}

async function fetchWikipediaEsSynopsis(rawTitle: string): Promise<{ wikiTitle: string; sentences: string[] } | null> {
  const q = cleanTitleForWiki(rawTitle);
  if (q.length < 3) return null;
  try {
    const searchUrl =
      `https://es.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=2&format=json`;
    const sRes = await fetch(searchUrl, {
      headers: { 'User-Agent': 'YOUAPP-TV/1.0 (https://youapptv.com)' }
    });
    if (!sRes.ok) return null;
    const sData = await sRes.json().catch(() => null);
    const hit = sData?.query?.search?.[0];
    if (!hit?.pageid) return null;

    const extUrl =
      `https://es.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&pageids=${hit.pageid}&format=json`;
    const eRes = await fetch(extUrl, {
      headers: { 'User-Agent': 'YOUAPP-TV/1.0 (https://youapptv.com)' }
    });
    if (!eRes.ok) return null;
    const eData = await eRes.json().catch(() => null);
    const page = eData?.query?.pages?.[String(hit.pageid)];
    const wikiTitle = String(page?.title || hit.title || '').trim();
    // Compuerta estricta de relevancia: el título de Wikipedia debe compartir al menos una palabra clave con el video
    const normStr = (s: string) =>
      s
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
    const STOP_W = new Set(['para', 'como', 'sobre', 'desde', 'hasta', 'entre', 'todo', 'toda', 'todos', 'esta', 'este', 'social', 'pueblo', 'historia', 'mundo']);
    const qWords = normStr(q)
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4 && !STOP_W.has(w));
    const wtNorm = normStr(wikiTitle);
    const hasMatch = qWords.some((w) => wtNorm.includes(w));
    if (!hasMatch) return null;

    const extract = String(page?.extract || '').replace(/\s+/g, ' ').trim();
    if (extract.length < 40) return null;

    const sentences = extract
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 25 && s.length <= 240)
      .slice(0, 4);
    if (sentences.length === 0) return null;
    return { wikiTitle, sentences };
  } catch {
    return null;
  }
}

async function fetchYouTubeWatchMetadata(videoId: string): Promise<{
  title: string;
  author: string;
  durSec: number;
  shortDesc: string;
  captionTracks: any[];
}> {
  // Intentar página watch pública (contiene ytInitialPlayerResponse con shortDescription y captionTracks)
  try {
    const htmlRes = await fetch(`https://www.youtube.com/watch?v=${videoId}&hl=es`, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept-Language': 'es-AR,es;q=0.9,en;q=0.7'
      }
    });
    if (htmlRes.ok) {
      const html = await htmlRes.text();
      const descMatch = html.match(/"shortDescription":"((?:\\.|[^"\\])*)"/);
      const titleMatch = html.match(/"videoDetails":\{[^}]*"title":"((?:\\.|[^"\\])*)"/);
      const authorMatch = html.match(/"videoDetails":\{[^}]*"author":"((?:\\.|[^"\\])*)"/);
      const lenMatch = html.match(/"lengthSeconds":"(\d+)"/);
      const capMatch = html.match(/"captionTracks":(\[\{[\s\S]*?\}\])/);
      if (descMatch || capMatch || titleMatch) {
        let shortDesc = '';
        let title = '';
        let author = '';
        let captionTracks: any[] = [];
        try {
          if (descMatch) shortDesc = JSON.parse(`"${descMatch[1]}"`);
        } catch {
          // ignore
        }
        try {
          if (titleMatch) title = JSON.parse(`"${titleMatch[1]}"`);
        } catch {
          // ignore
        }
        try {
          if (authorMatch) author = JSON.parse(`"${authorMatch[1]}"`);
        } catch {
          // ignore
        }
        try {
          if (capMatch) captionTracks = JSON.parse(capMatch[1]);
        } catch {
          // ignore
        }
        if (title || shortDesc || captionTracks.length > 0) {
          return {
            title: title.trim(),
            author: author.trim(),
            durSec: Number(lenMatch?.[1] || 0),
            shortDesc,
            captionTracks
          };
        }
      }
    }
  } catch {
    // fallback below
  }

  // Fallback oEmbed oficial (siempre responde 200 con título y autor reales)
  try {
    const oeRes = await fetch(
      `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`
    );
    if (oeRes.ok) {
      const oe = await oeRes.json().catch(() => null);
      return {
        title: String(oe?.title || '').trim(),
        author: String(oe?.author_name || '').trim(),
        durSec: 0,
        shortDesc: '',
        captionTracks: []
      };
    }
  } catch {
    // ignore
  }
  return { title: '', author: '', durSec: 0, shortDesc: '', captionTracks: [] };
}

interface CachedSummary {
  expiresAt: number;
  payload: Record<string, unknown>;
}
const SUMMARY_CACHE = new Map<string, CachedSummary>();

async function callGeminiPresenterSummary(params: {
  title: string;
  author: string;
  durSec: number;
  shortDesc: string;
  chaptersText: string;
  transcriptExcerpt: string;
  wikiText: string;
}): Promise<{ beats: Beat[]; scenes: Scene[]; provider: string } | { errorCodes: string[] }> {
  const apiKey = (Deno.env.get('GEMINI_API_KEY') || '').trim();
  const errorCodes: string[] = [];
  const safeDur = params.durSec > 60 ? params.durSec : 480;
  const mins = Math.max(1, Math.round(safeDur / 60));
  const contextParts = [
    `Título: ${params.title}`,
    params.author ? `Canal / Autor: ${params.author}` : '',
    `Duración aproximada: ${mins} minutos (${safeDur} segundos)`,
    params.shortDesc ? `Descripción oficial:\n${params.shortDesc.slice(0, 1200)}` : '',
    params.chaptersText ? `Capítulos:\n${params.chaptersText.slice(0, 600)}` : '',
    params.transcriptExcerpt ? `Fragmentos reales hablados:\n${params.transcriptExcerpt.slice(0, 1800)}` : '',
    params.wikiText ? `Contexto enciclopédico:\n${params.wikiText.slice(0, 900)}` : ''
  ].filter(Boolean);

  const prompt = `Sos el presentador estrella de YOUAPP TV. Tu trabajo es contarle a un espectador en 1 MINUTO EXACTO (4 bloques hablados de ~25-32 palabras cada uno, en español natural de Argentina/LATAM, tono cálido, claro y atrapante) de qué trata esta película o video.

REGLAS ESTRICTAS:
- Explicá de verdad la historia, el conflicto, las ideas clave o qué va a ver el espectador (NUNCA digas frases vacías como "en esta etapa se plantea el eje principal").
- Si es una película, documental, banda, personaje histórico o tema conocido, explicá claramente su trama, contexto y por qué vale la pena verlo (sin arruinar el final).
- NO inventes actores, fechas ni hechos falsos si no los conocés con certeza.
- Devolvé ÚNICAMENTE JSON válido con esta estructura exacta (sin markdown ni texto afuera):
{
  "beats": [
    { "label": "1 · Presentación", "seekSec": ${Math.min(18, Math.floor(safeDur * 0.04))}, "text": "..." },
    { "label": "2 · La historia", "seekSec": ${Math.floor(safeDur * 0.28)}, "text": "..." },
    { "label": "3 · Lo más atrapante", "seekSec": ${Math.floor(safeDur * 0.56)}, "text": "..." },
    { "label": "4 · Por qué verla", "seekSec": ${Math.floor(safeDur * 0.80)}, "text": "..." }
  ]
}

DATOS DEL VIDEO:
${contextParts.join('\n\n')}`;

  if (apiKey) {
    const models = ['gemini-3.1-flash-lite', 'gemini-flash-lite-latest', 'gemini-flash-latest'];
    for (const model of models) {
      try {
        const genConfig: Record<string, unknown> = {
          temperature: 0.4,
          maxOutputTokens: 1200,
          responseMimeType: 'application/json'
        };
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: genConfig
            }),
            signal: AbortSignal.timeout(9000)
          }
        );
        if (!res.ok) {
          const errBody = await res.json().catch(() => null);
          const msg = String(errBody?.error?.message || '').slice(0, 120);
          errorCodes.push(`${model}:${res.status}:${msg}`);
          continue;
        }
        const data = await res.json().catch(() => null);
        const rawText = String(data?.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
        if (!rawText) {
          errorCodes.push(`${model}:empty`);
          continue;
        }
        const cleanedJson = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
        const parsed = JSON.parse(cleanedJson);
        if (Array.isArray(parsed?.beats) && parsed.beats.length >= 3) {
          const beats: Beat[] = parsed.beats.slice(0, 4).map((b: any, idx: number) => ({
            label: String(b?.label || `${idx + 1} · Clave`).slice(0, 26),
            seekSec: Math.max(0, Math.min(safeDur - 10, Math.floor(Number(b?.seekSec) || Math.floor(safeDur * (idx * 0.25 + 0.04))))),
            text: String(b?.text || '').trim().slice(0, 260)
          })).filter((b: Beat) => b.text.length >= 15);
          if (beats.length >= 3) {
            const scenes: Scene[] = beats.map((b) => ({
              start: b.seekSec,
              end: Math.min(safeDur - 2, b.seekSec + 25),
              label: b.label.replace(/^\d+\s*·\s*/, '')
            }));
            return { beats, scenes, provider: model };
          }
        }
      } catch {
        errorCodes.push(`${model}:exc`);
      }
    }
  } else {
    errorCodes.push('gemini:missing_key');
  }
  return { errorCodes };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'Method not allowed' }), {
      status: 405,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' }
    });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const videoId = String(body.videoId || '').trim();
    const fallbackTitle = String(body.title || '').trim();
    const fallbackDur = Number(body.durationSec || 0);
    if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
      return new Response(JSON.stringify({ ok: false, error: 'Invalid videoId' }), {
        status: 400,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' }
      });
    }

    // 0. Caché en memoria + caché permanente en Supabase (`atlas_video_summaries`, < 50 ms a US$ 0)
    const cached = SUMMARY_CACHE.get(videoId);
    if (cached && cached.expiresAt > Date.now()) {
      return new Response(JSON.stringify({ ...cached.payload, cached: true }), {
        status: 200,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' }
      });
    }

    const sbUrl = (Deno.env.get('SUPABASE_URL') || '').trim().replace(/\/+$/, '');
    const sbService = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '').trim();
    if (sbUrl && sbService) {
      try {
        const dbRes = await fetch(
          `${sbUrl}/rest/v1/atlas_video_summaries?select=video_id,title,provider,source,beats,scenes&video_id=eq.${encodeURIComponent(videoId)}&limit=1`,
          { headers: { apikey: sbService, Authorization: `Bearer ${sbService}` } }
        );
        if (dbRes.ok) {
          const rows = await dbRes.json().catch(() => []);
          if (Array.isArray(rows) && rows[0]?.beats?.length >= 3) {
            const dbPayload = {
              ok: true,
              source: rows[0].source || 'gemini',
              cached: true,
              title: rows[0].title || fallbackTitle,
              beats: rows[0].beats,
              scenes: rows[0].scenes || []
            };
            SUMMARY_CACHE.set(videoId, { expiresAt: Date.now() + 6 * 3600 * 1000, payload: dbPayload });
            return new Response(JSON.stringify(dbPayload), {
              status: 200,
              headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' }
            });
          }
        }
      } catch {
        // continuar con Gemini
      }
    }

    // 1. Extraer metadatos reales de YouTube + Wikipedia ES EN PARALELO (ahorra 2-4 s)
    const [meta, preWiki] = await Promise.all([
      fetchYouTubeWatchMetadata(videoId),
      fallbackTitle && fallbackTitle.length >= 4
        ? fetchWikipediaEsSynopsis(fallbackTitle).catch(() => null)
        : Promise.resolve(null)
    ]);
    const title = meta.title || fallbackTitle || 'Video';
    const author = meta.author || '';
    const durSec = meta.durSec || fallbackDur || 0;
    const shortDesc = meta.shortDesc || '';
    const captionTracks = meta.captionTracks || [];

    // 1b. Extraer transcripción (con timeout estricto de 3.5 s) y Wikipedia (si faltó) en paralelo
    const fetchTranscriptPromise = (async (): Promise<string> => {
      if (captionTracks.length === 0) return '';
      const esTrack =
        captionTracks.find((t) => /^es\b/i.test(String(t?.languageCode || '')) && t?.kind !== 'asr') ||
        captionTracks.find((t) => /^es\b/i.test(String(t?.languageCode || ''))) ||
        captionTracks[0];
      if (!esTrack?.baseUrl) return '';
      const capUrl = /^es\b/i.test(String(esTrack.languageCode || ''))
        ? esTrack.baseUrl
        : `${esTrack.baseUrl}&tlang=es`;
      const capRes = await fetch(capUrl, { signal: AbortSignal.timeout(3500) }).catch(() => null);
      if (!capRes || !capRes.ok) return '';
      const segs = parseTimedTextXml(await capRes.text());
      if (segs.length === 0) return '';
      const step = Math.max(1, Math.floor(segs.length / 40));
      return segs
        .filter((_, i) => i % step === 0)
        .map((s) => `[${s.start}s] ${s.text}`)
        .join(' ')
        .slice(0, 1800);
    })();

    const [transcriptExcerpt, wikiQuick] = await Promise.all([
      fetchTranscriptPromise,
      preWiki ? Promise.resolve(preWiki) : fetchWikipediaEsSynopsis(title).catch(() => null)
    ]);
    const chaptersFound = extractChaptersFromDescription(shortDesc, durSec);
    const chaptersText = chaptersFound.map((c) => `${c.sec}s: ${c.title}`).join('\n');
    const wikiText = wikiQuick ? `${wikiQuick.wikiTitle}: ${wikiQuick.sentences.join(' ')}` : '';

    // 1c. Motor principal de IA: Gemini Flash (autorizado por el Director)
    const aiSummary = await callGeminiPresenterSummary({
      title,
      author,
      durSec,
      shortDesc,
      chaptersText,
      transcriptExcerpt,
      wikiText
    });
    if ('beats' in aiSummary) {
      const resultPayload = {
        ok: true,
        source: 'gemini',
        provider: aiSummary.provider,
        title,
        author,
        durationSec: durSec,
        beats: aiSummary.beats,
        scenes: aiSummary.scenes
      };
      SUMMARY_CACHE.set(videoId, { expiresAt: Date.now() + 6 * 3600 * 1000, payload: resultPayload });
      // Persistir en caché permanente de Supabase (0 llamadas futuras para este video)
      if (sbUrl && sbService) {
        fetch(`${sbUrl}/rest/v1/atlas_video_summaries`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: sbService,
            Authorization: `Bearer ${sbService}`,
            Prefer: 'resolution=merge-duplicates,return=minimal'
          },
          body: JSON.stringify({
            video_id: videoId,
            title,
            provider: 'youtube',
            source: 'gemini',
            beats: aiSummary.beats,
            scenes: aiSummary.scenes
          })
        }).catch(() => {});
      }
      return new Response(JSON.stringify(resultPayload), {
        status: 200,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' }
      });
    }
    const aiErrorCodes = aiSummary.errorCodes;

    // 2. Intentar transcripción real en español (nativa o auto-traducida tlang=es)
    if (captionTracks.length > 0) {
      const esTrack =
        captionTracks.find((t) => /^es\b/i.test(String(t?.languageCode || '')) && t?.kind !== 'asr') ||
        captionTracks.find((t) => /^es\b/i.test(String(t?.languageCode || ''))) ||
        captionTracks[0];
      if (esTrack?.baseUrl) {
        const capUrl = /^es\b/i.test(String(esTrack.languageCode || ''))
          ? esTrack.baseUrl
          : `${esTrack.baseUrl}&tlang=es`;
        const capRes = await fetch(capUrl).catch(() => null);
        if (capRes && capRes.ok) {
          const xml = await capRes.text();
          const segs = parseTimedTextXml(xml);
          if (segs.length >= 12) {
            const { beats, scenes } = buildExtractiveBeatsFromTranscript(segs, durSec, title, author);
            if (beats.length >= 3) {
              return new Response(
                JSON.stringify({
                  ok: true,
                  source: 'transcript',
                  title,
                  author,
                  durationSec: durSec,
                  beats,
                  scenes
                }),
                { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
              );
            }
          }
        }
      }
    }

    // 3. Intentar capítulos reales de la descripción
    const chapters = extractChaptersFromDescription(shortDesc, durSec);
    if (chapters.length >= 3) {
      const step = Math.max(1, Math.floor(chapters.length / 4));
      const picked = [0, step, step * 2, chapters.length - 1]
        .filter((idx, i, arr) => idx < chapters.length && arr.indexOf(idx) === i)
        .map((idx) => chapters[idx]);
      const beats: Beat[] = picked.map((ch, idx) => ({
        label: `${idx + 1} · ${ch.title.slice(0, 24)}`,
        seekSec: ch.sec,
        text:
          idx === 0
            ? `«${title}»${author ? ` de ${author}` : ''} arranca con: ${ch.title}.`
            : `En el minuto ${Math.floor(ch.sec / 60)}:${String(ch.sec % 60).padStart(2, '0')} aborda: ${ch.title}.`
      }));
      const scenes: Scene[] = picked.map((ch) => ({
        start: ch.sec,
        end: Math.min(durSec > 10 ? durSec - 2 : ch.sec + 26, ch.sec + 26),
        label: ch.title.slice(0, 22)
      }));
      return new Response(
        JSON.stringify({
          ok: true,
          source: 'chapters',
          title,
          author,
          durationSec: durSec,
          beats,
          scenes
        }),
        { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
      );
    }

    // 4. Usar descripción real limpia del video
    const descSentences = cleanDescSentences(shortDesc);
    if (descSentences.length >= 1) {
      const safeDur = durSec > 60 ? durSec : 480;
      const beats: Beat[] = [
        {
          label: '1 · Presentación',
          seekSec: Math.min(18, Math.floor(safeDur * 0.04)),
          text: `«${title}»${author ? ` de ${author}` : ''}: ${descSentences[0]}`
        },
        ...(descSentences[1]
          ? [{ label: '2 · Desarrollo', seekSec: Math.floor(safeDur * 0.3), text: descSentences[1] }]
          : []),
        ...(descSentences[2]
          ? [{ label: '3 · Clave', seekSec: Math.floor(safeDur * 0.6), text: descSentences[2] }]
          : []),
        {
          label: `${Math.min(4, descSentences.length + 1)} · Cierre`,
          seekSec: Math.floor(safeDur * 0.82),
          text:
            descSentences[3] ||
            `Tocá Ver completo para disfrutar los ${Math.max(1, Math.round(safeDur / 60))} minutos originales con audio.`
        }
      ];
      return new Response(
        JSON.stringify({
          ok: true,
          source: 'description',
          title,
          author,
          durationSec: durSec,
          beats,
          scenes: beats.map((b) => ({
            start: b.seekSec,
            end: Math.min(safeDur - 2, b.seekSec + 24),
            label: b.label.replace(/^\d+\s*·\s*/, '')
          }))
        }),
        { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
      );
    }

    // 5. Fallback inteligente: sinopsis real en español de Wikipedia (películas, documentales, historia, bandas)
    const wiki = await fetchWikipediaEsSynopsis(title);
    if (wiki && wiki.sentences.length > 0) {
      const safeDur = durSec > 60 ? durSec : 480;
      const beats: Beat[] = [
        {
          label: '1 · Sinopsis',
          seekSec: Math.min(18, Math.floor(safeDur * 0.04)),
          text: `${wiki.sentences[0]}`
        },
        ...(wiki.sentences[1]
          ? [{ label: '2 · Contexto', seekSec: Math.floor(safeDur * 0.3), text: wiki.sentences[1] }]
          : []),
        ...(wiki.sentences[2]
          ? [{ label: '3 · Clave', seekSec: Math.floor(safeDur * 0.6), text: wiki.sentences[2] }]
          : []),
        {
          label: `${Math.min(4, wiki.sentences.length + 1)} · Cierre`,
          seekSec: Math.floor(safeDur * 0.82),
          text:
            wiki.sentences[3] ||
            `Ese es el contexto real de «${wiki.wikiTitle}». Tocá Ver completo para seguir mirando con su audio original.`
        }
      ];
      return new Response(
        JSON.stringify({
          ok: true,
          source: 'wikipedia',
          title,
          author,
          durationSec: durSec,
          beats,
          scenes: beats.map((b) => ({
            start: b.seekSec,
            end: Math.min(safeDur - 2, b.seekSec + 24),
            label: b.label.replace(/^\d+\s*·\s*/, '')
          }))
        }),
        { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({
        ok: false,
        source: 'none',
        aiErrorCodes,
        title,
        author,
        durationSec: durSec
      }),
      { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
    );
  } catch {
    return new Response(JSON.stringify({ ok: false, error: 'summary_error' }), {
      status: 500,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' }
    });
  }
});

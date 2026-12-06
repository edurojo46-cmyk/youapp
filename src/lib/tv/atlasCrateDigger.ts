/**
 * ATLAS CRATE-DIGGER · CURADOR DJ EXPERTO V1 (US$ 0)
 *
 * Cuando el usuario pide un nicho musical exquisito o poco común
 * (ej. "tango olvidado de Buenos Aires", "jazz japonés de los setenta",
 * "soul brasileño", "rock progresivo italiano", "música africana extraordinaria",
 * "funk turco", "cumbia psicodélica peruana", etc.), en vez de buscar esas
 * palabras literales en YouTube (que trae compilados genéricos):
 *
 * 1. Selecciona 8-10 joyas reales de culto (artista + obra específica + nota breve)
 *    usando colecciones maestras + cerebro curador Gemini (lecturas-rss?mode=atlas-chat).
 * 2. Busca cada obra exacta en YouTube (`searchYouTubeVideos`) en paralelo.
 * 3. Pasa el resultado por `curateAndSequenceEditorialSignal` (cero Error 150,
 *    anti-clickbait, máx 2/canal, Ritmo de Director).
 */
import { supabaseAnonKey, supabaseUrl } from '../supabase';
import { searchYouTubeVideos } from '../youtubeChannelSearch';
import { curateAndSequenceEditorialSignal } from './atlasEditorialRanker';

export interface CrateDigQueryItem {
  query: string;
  linerNote?: string;
}

export interface CrateDigResult {
  curatorSubtitle: string;
  videos: Array<{
    videoId: string;
    title: string;
    channelTitle: string;
    thumbnail: string;
    durationSec: number;
    viewsCount: number;
    publishedAt?: string;
    reason?: string;
  }>;
}

const CRATE_DIGGER_TRIGGER_RE =
  /(olvidado|olvidad[ao]s|joyas?|culto|vinilo|exquisit|extraordinari|progresiv|psicod[eé]lic|setenta|sesenta|ochenta|cincuenta|cuarenta|\b(40s|50s|60s|70s|80s)\b|japon[eé]s|brasile[ñn]|italian[oa]|african[oa]|et[ií]op|turc[oa]|peruan[oa]|colombian[oa]|franc[eé]s|alem[aá]n|nigerian[oa]|ghanes|jamaican|afrobeat|highlife|bossa|mpb|city\s*pop|krautrock|chicha|dub\b|soul\b|jazz\b|tango\b|funk\b|ambient\b|flamenco)/i;

interface BuiltinVaultRecipe {
  match: RegExp;
  subtitle: string;
  picks: CrateDigQueryItem[];
}

const BUILTIN_CRATE_RECIPES: BuiltinVaultRecipe[] = [
  {
    match: /jazz\s+japon[eé]s|japanese\s+jazz|tokio\s+jazz/i,
    subtitle: 'Curaduría DJ · Jazz japonés de los 70: vinilos de culto de Tokio (Ryo Fukui, Hiroshi Suzuki, Tsuyoshi Yamamoto).',
    picks: [
      { query: 'Ryo Fukui Scenery 1976', linerNote: 'Piano trío legendario de Sapporo (1976)' },
      { query: 'Hiroshi Suzuki Cat 1975', linerNote: 'Trombón modal de culto japonés (1975)' },
      { query: 'Tsuyoshi Yamamoto Trio Midnight Sugar', linerNote: 'Grabación audiófila Three Blind Mice (1974)' },
      { query: 'Jiro Inagaki Soul Media Funky Stuff', linerNote: 'Jazz-funk de Tokio en estado puro (1975)' },
      { query: 'Masabumi Kikuchi Poo-Sun 1970', linerNote: 'Vanguardia y groove japonés (1970)' },
      { query: 'Terumasa Hino Hi-Nology 1969', linerNote: 'Trompeta espiritual nipona' },
      { query: 'Himiko Kikuchi Flying Beagle', linerNote: 'Fusión japonesa de culto en vinilo' },
      { query: 'Takehiro Honda What\'s Going On 1973', linerNote: 'Piano jazz de Tokio (1973)' }
    ]
  },
  {
    match: /soul\s+brasile[ñn]|brazilian\s+soul|funk\s+brasile[ñn]|mpb\s+setenta/i,
    subtitle: 'Curaduría DJ · Soul y groove brasileño de culto (Arthur Verocai, Cassiano, Hyldon, Marcos Valle, Jorge Ben).',
    picks: [
      { query: 'Arthur Verocai Na Boca do Sol 1972', linerNote: 'Obra maestra psicodélica de Río (1972)' },
      { query: 'Cassiano Onda 1976', linerNote: 'El arquitecto del soul carioca' },
      { query: 'Hyldon Na Rua Na Chuva Na Fazenda', linerNote: 'Soul íntimo brasileño (1975)' },
      { query: 'Marcos Valle Estrelar live', linerNote: 'Boogie y soul de Río de Janeiro' },
      { query: 'Jorge Ben Jor Ponta de Lanca Africano', linerNote: 'Groove afro-brasileño imparable' },
      { query: 'Banda Black Rio Maria Fumaca', linerNote: 'Big band de funk y samba instrumental' },
      { query: 'Gal Costa Pontos de Luz', linerNote: 'Tropicalismo eléctrico y psicodelia' },
      { query: 'Azymuth Jazz Carnival live', linerNote: 'Samba doido y teclados analógicos' }
    ]
  },
  {
    match: /rock\s+progresivo\s+italian|italian\s+prog|prog\s+italian/i,
    subtitle: 'Curaduría DJ · Rock progresivo italiano de los 70 (PFM, Banco del Mutuo Soccorso, Area, Le Orme).',
    picks: [
      { query: 'Premiata Forneria Marconi Impressioni di Settembre live', linerNote: 'El himno del prog italiano con Moog (1972)' },
      { query: 'Banco del Mutuo Soccorso R.I.P. 1972', linerNote: 'Ópera rock y virtuosismo romano' },
      { query: 'Area Gioia e Rivoluzione live', linerNote: 'Demetrio Stratos y fusión mediterránea' },
      { query: 'Le Orme Felona e Sorona', linerNote: 'Trío sinfónico veneciano (1973)' },
      { query: 'Museo Rosenbach Zarathustra', linerNote: 'Joya oculta de un solo disco (1973)' },
      { query: 'Goblin Profondo Rosso live', linerNote: 'Prog cinematográfico italiano' },
      { query: 'Osanna Palepoli', linerNote: 'Rock napolitano teatral de culto' },
      { query: 'Il Balletto di Bronzo Ys', linerNote: 'Obra oscura y virtuosa de 1972' }
    ]
  },
  {
    match: /tango\s+olvidado|tango\s+porte[ñn]|tango\s+de\s+los\s+(40|50)|tango\s+buenos\s+aires/i,
    subtitle: 'Curaduría DJ · Tangos esenciales y joyas olvidadas de Buenos Aires (Gobbi, Pugliese, Troilo, Piazzolla, Salgán).',
    picks: [
      { query: 'Alfredo Gobbi Orlando Goñi tango', linerNote: 'El violín más elegante del tango porteño' },
      { query: 'Osvaldo Pugliese La Yumba en vivo', linerNote: 'El pulso dramático de Villa Crespo' },
      { query: 'Anibal Troilo Roberto Goyeneche Garua', linerNote: 'Pichuco y el Polaco en estado puro' },
      { query: 'Horacio Salgan Quinteto Real A Fuego Lento', linerNote: 'Virtuosismo camarístico de Buenos Aires' },
      { query: 'Astor Piazzolla Adios Nonino en vivo', linerNote: 'Revolución del Nuevo Tango' },
      { query: 'Carlos Di Sarli Bahia Blanca', linerNote: 'El señor del tango y su cadencia milonguera' },
      { query: 'Edmundo Rivero Sur tango', linerNote: 'La voz grave de los barrios del sur' },
      { query: 'Dino Saluzzi bandoneon live', linerNote: 'Bandoneón poético del norte al sur' }
    ]
  },
  {
    match: /m[uú]sica\s+africana|afrobeat|highlife|african\s+music|et[ií]op/i,
    subtitle: 'Curaduría DJ · Joyas extraordinarias de África (Fela Kuti, Mulatu Astatke, Ali Farka Touré, Orchestra Baobab).',
    picks: [
      { query: 'Mulatu Astatke Tezeta Ethio Jazz', linerNote: 'El padre del Ethio-Jazz de Addis Abeba' },
      { query: 'Fela Kuti Zombie live', linerNote: 'Afrobeat volcánico de Lagos' },
      { query: 'Orchestra Baobab Utrus Horas', linerNote: 'Sabor afro-cubano de Dakar, Senegal' },
      { query: 'Ali Farka Toure Talking Timbuktu', linerNote: 'Blues del desierto desde Malí' },
      { query: 'Ebo Taylor Love and Death', linerNote: 'Highlife y afrobeat de Ghana' },
      { query: 'Mdou Moctar KEXP live', linerNote: 'Guitarra tuareg eléctrica del Sahara' },
      { query: 'William Onyeabor Fantastic Man', linerNote: 'Sintetizadores funk de culto de Nigeria' },
      { query: 'Tinariwen Tiny Desk Concert', linerNote: 'Poetas guitarristas del desierto' }
    ]
  }
];

export function shouldUseCrateDigger(topic: string, style: string): boolean {
  if (style !== 'musica') return false;
  const clean = String(topic || '').trim();
  if (clean.length < 6) return false;
  return CRATE_DIGGER_TRIGGER_RE.test(clean);
}

async function askGeminiCrateDigPicks(topic: string): Promise<{
  subtitle: string;
  picks: CrateDigQueryItem[];
} | null> {
  try {
    const base = String(supabaseUrl).trim().replace(/\/+$/, '');
    const prompt =
      `Actuá como un gran DJ coleccionista de vinilos (estilo FIP / KEXP / Gilles Peterson). ` +
      `El usuario pidió: "${topic}". ` +
      `Respondé SOLO un JSON válido sin texto extra con este formato exacto: ` +
      `{"subtitle":"Curaduría DJ · <1 frase inspiradora en español sobre esta escena>",` +
      `"picks":[{"query":"<Artista + tema o sesión en vivo exacta en YouTube>","linerNote":"<nota breve de 6 palabras>"}]} ` +
      `con exactamente 8 joyas musicales reales, variadas (artistas distintos) y preferentemente sesiones en vivo, discos completos o versiones icónicas.`;

    const res = await fetch(`${base}/functions/v1/lecturas-rss?mode=atlas-chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(supabaseAnonKey ? { apikey: supabaseAnonKey } : {})
      },
      body: JSON.stringify({
        prompt,
        context: 'crate-digger'
      }),
      signal: AbortSignal.timeout(5500)
    });
    if (!res.ok) return null;
    const json = await res.json().catch(() => null);
    const rawText = String(json?.reply || json?.text || JSON.stringify(json || ''));
    const match = rawText.match(/\{[\s\S]*"picks"\s*:\s*\[[\s\S]*\]\s*\}/);
    if (!match) return null;
    const parsed = JSON.parse(match[0]);
    if (!Array.isArray(parsed?.picks) || parsed.picks.length < 3) return null;
    const picks: CrateDigQueryItem[] = parsed.picks
      .map((p: any) => ({
        query: String(p?.query || '').trim(),
        linerNote: String(p?.linerNote || '').trim()
      }))
      .filter((p: CrateDigQueryItem) => p.query.length >= 4)
      .slice(0, 9);
    if (picks.length < 3) return null;
    return {
      subtitle:
        String(parsed.subtitle || '').trim() ||
        `Curaduría DJ de ATLAS · Joyas seleccionadas de ${topic}.`,
      picks
    };
  } catch {
    return null;
  }
}

export async function runAtlasCrateDigger(
  topic: string,
  targetCount = 10
): Promise<CrateDigResult | null> {
  const cleanTopic = String(topic || '').trim();
  if (!cleanTopic) return null;

  // 1) Coincidencia instantánea con colecciones maestras (0ms) o cerebro curador Gemini
  const builtin = BUILTIN_CRATE_RECIPES.find((r) => r.match.test(cleanTopic));
  const recipe = builtin
    ? { subtitle: builtin.subtitle, picks: builtin.picks }
    : await askGeminiCrateDigPicks(cleanTopic);

  if (!recipe || recipe.picks.length === 0) return null;

  // 2) Buscar cada joya exacta en YouTube en paralelo (4 workers concurrentes)
  const rawResults: CrateDigResult['videos'] = [];
  const seenIds = new Set<string>();
  let cursor = 0;

  const worker = async () => {
    while (cursor < recipe.picks.length) {
      const pick = recipe.picks[cursor++];
      try {
        const hits = await searchYouTubeVideos(pick.query, 4);
        const good = (hits || []).find(
          (h) => h?.videoId && /^[A-Za-z0-9_-]{11}$/.test(h.videoId) && !seenIds.has(h.videoId)
        );
        if (good) {
          seenIds.add(good.videoId);
          rawResults.push({
            videoId: good.videoId,
            title: good.title || pick.query,
            channelTitle: good.channelTitle || 'Curaduría ATLAS',
            thumbnail: good.thumbnail || `https://i.ytimg.com/vi/${good.videoId}/hqdefault.jpg`,
            durationSec: 360,
            viewsCount: 120000,
            publishedAt: good.publishedAt,
            reason: pick.linerNote || 'Joya seleccionada por ATLAS DJ'
          });
        }
      } catch {
        // continuar con el resto
      }
    }
  };

  await Promise.all(Array.from({ length: 4 }, worker));
  if (rawResults.length < 3) return null;

  // 3) Filtrar Error 150 conocidos + anti-clickbait + diversidad + Ritmo de Director
  const sequenced = await curateAndSequenceEditorialSignal(rawResults, {
    targetCount: Math.min(targetCount, rawResults.length),
    topic: cleanTopic,
    style: 'musica',
    maxPerChannel: 2
  });

  if (sequenced.length < 3) return null;
  return {
    curatorSubtitle: recipe.subtitle,
    videos: sequenced
  };
}

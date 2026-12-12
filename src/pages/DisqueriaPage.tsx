import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Clock,
  Disc3,
  Globe2,
  ListMusic,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';
import { YouAppOfficialLogo } from '../components/ui/YouAppOfficialLogo';
import { TvUserSessionMenu } from '../components/tv/TvUserSessionMenu';
import { buildExquisiteHiddenGemsSignal } from '../lib/tv/atlasMusicDjEngine';
import { buildAtlasResonanciaSignal } from '../lib/tv/atlasResonanciaEngine';
import { resolveArtistLinerNote } from '../lib/tv/atlasArtistLinerNotes';
import { useSignalStore } from '../lib/tv/signalStore';
import type { CustomSignal, ScheduleBlock } from '../lib/tv/signalTypes';
import { supabaseAnonKey, supabaseUrl } from '../lib/supabase';

interface RockolaToken {
  uid: string;
  key: string;
  label: string;
  themeQuery: string;
  decade?: string;
  accent: string;
}

interface ShelfItem {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  themeQuery: string;
  decade?: string;
  vaultTag: string;
  accent: string;
}

const DAILY_MOMENTS: Array<{
  id: string;
  emoji: string;
  label: string;
  sub: string;
  themeQuery: string;
  accent: string;
}> = [
  {
    id: 'mom-cafe',
    emoji: '☕',
    label: 'Mañana & Café',
    sub: 'Bossa, acústico y jazz suave',
    themeQuery: 'brasil',
    accent: '#34d399'
  },
  {
    id: 'mom-ruta',
    emoji: '🚗',
    label: 'Ruta / Auto',
    sub: 'Rock nacional y clásicos eternos',
    themeQuery: 'argentina',
    accent: '#60a5fa'
  },
  {
    id: 'mom-energia',
    emoji: '⚡',
    label: 'Energía / Entrenar',
    sub: 'Funk, disco, afrobeat y groove arriba',
    themeQuery: 'correr',
    accent: '#f97316'
  },
  {
    id: 'mom-cena',
    emoji: '🍷',
    label: 'Cena / Amigos',
    sub: 'Soul, jazz cálido y vinilos con onda',
    themeQuery: 'soul',
    accent: '#fbbf24'
  },
  {
    id: 'mom-noche',
    emoji: '🌙',
    label: 'Noche / Relax',
    sub: 'Downtempo, jazz nocturno y clásica',
    themeQuery: 'tranquilo',
    accent: '#a78bfa'
  }
];

const GOLD_COLLECTIONS: ShelfItem[] = [
  {
    id: 'oro-diamante',
    title: 'Diamante',
    subtitle: 'Calidad de sonido audiófila + artistas de culto melómano + Ratio de Amor (sin mainstream comercial)',
    badge: 'DIAMANTE',
    themeQuery: 'diamante',
    vaultTag: 'indice:diamante',
    accent: '#38bdf8'
  },
  {
    id: 'oro-platino',
    title: 'Música Platino',
    subtitle: '865 temas puros por Ratio de Amor real (likes/vistas ≥ 3,2% · 0 charlas, 0 relleno)',
    badge: 'PLATINO',
    themeQuery: 'musica platino',
    vaultTag: 'musica-platino',
    accent: '#e2e8f0'
  },
  {
    id: 'oro-produccion',
    title: 'Producción',
    subtitle: 'Elegidos por especialistas: Bandcamp Daily, Pitchfork, Aquarium Drunkard, NPR, Strut',
    badge: 'NUEVO',
    themeQuery: 'produccion',
    vaultTag: 'especialista-curado',
    accent: '#2dd4bf'
  },
  {
    id: 'oro-all',
    title: 'Música Oro',
    subtitle: '3.840+ obras maestras · cero repeticiones en el día',
    badge: 'ORO',
    themeQuery: 'musica oro',
    vaultTag: 'musica-oro',
    accent: '#fbbf24'
  },
  {
    id: 'oro-soul',
    title: 'Soul, Funk & Disco',
    subtitle: 'Aretha, Marvin, Stevie, Curtis, Chic, Parliament',
    badge: 'GROOVE',
    themeQuery: 'soul',
    vaultTag: 'oro-soul',
    accent: '#f97316'
  },
  {
    id: 'oro-jazz',
    title: 'Jazz & Maestros',
    subtitle: 'Miles Davis, Coltrane, Bill Evans, Chet Baker, Ryo Fukui',
    badge: 'MAESTROS',
    themeQuery: 'jazz',
    vaultTag: 'oro-maestros',
    accent: '#38bdf8'
  },
  {
    id: 'oro-bossa',
    title: 'Bossa Nova & Brasil',
    subtitle: 'Jobim, João Gilberto, Elis Regina, Tim Maia, Jorge Ben',
    badge: 'BRASIL',
    themeQuery: 'brasil',
    vaultTag: 'top100-brasil',
    accent: '#34d399'
  },
  {
    id: 'oro-argentina',
    title: 'Rock Nacional & Argentina',
    subtitle: 'Spinetta, Charly, Soda Stereo, Serú Girán, Cerati',
    badge: 'ARGENTINA',
    themeQuery: 'argentina',
    vaultTag: 'top100-argentina',
    accent: '#60a5fa'
  },
  {
    id: 'oro-tango',
    title: 'Tango & Clásica Íntima',
    subtitle: 'Piazzolla, Gardel, Pugliese, Troilo, Satie, Chopin',
    badge: 'CULTO',
    themeQuery: 'tango',
    vaultTag: 'tango-clasico',
    accent: '#c084fc'
  }
];

const CLIMA_TEXTURA_SHELVES: ShelfItem[] = [
  {
    id: 'clima-voces',
    title: 'Voces Femeninas',
    subtitle: 'Etta James, Nina Simone, Billie Holiday, Amy Winehouse, Elis Regina, Mercedes Sosa',
    badge: 'VOCES',
    themeQuery: 'voces-femeninas',
    vaultTag: 'voces-femeninas',
    accent: '#f472b6'
  },
  {
    id: 'clima-intimo',
    title: 'Íntimo en Vivo',
    subtitle: 'Tiny Desk, KEXP, COLORS, La Blogothèque y sesiones sin artificios',
    badge: 'SESIÓN',
    themeQuery: 'expertos 1',
    vaultTag: 'sesiones-expertos',
    accent: '#2dd4bf'
  },
  {
    id: 'clima-acustico',
    title: 'Solo Piano & Clásica',
    subtitle: 'Bill Evans, Thelonious Monk, Ahmad Jamal, Ryo Fukui, Satie, Chopin',
    badge: 'PIANO',
    themeQuery: 'solo-piano',
    vaultTag: 'solo-piano',
    accent: '#93c5fd'
  },
  {
    id: 'clima-vinilo',
    title: 'Vinilo Puro & Sets',
    subtitle: 'Rips y mezclas 100% en vinilo real: Jazz, Funk, Soul, Bossa y Rare Groove',
    badge: 'VINILO',
    themeQuery: 'vinilo-puro',
    vaultTag: 'vinilo-puro',
    accent: '#fbbf24'
  },
  {
    id: 'clima-noche',
    title: 'Noche & Copa',
    subtitle: 'Jazz nocturno, Downtempo, Trip-Hop y atmósferas de medianoche',
    badge: 'NOCHE',
    themeQuery: 'tranquilo',
    vaultTag: 'downtempo',
    accent: '#a78bfa'
  },
  {
    id: 'clima-energia',
    title: 'Energía & Ruta',
    subtitle: 'Funk arriba, Afrobeat, Samba Rock y groove para moverse',
    badge: 'ENERGÍA',
    themeQuery: 'correr',
    vaultTag: 'deep-funk',
    accent: '#fb923c'
  }
];

const EXPERT_CURATORS: ShelfItem[] = [
  {
    id: 'exp-1',
    title: 'Expertos 1',
    subtitle: 'KEXP, Tiny Desk, COLORS, La Blogothèque, Audiotree, Habibi Funk, Fania, Stones Throw, Sofar & Boiler Room',
    badge: 'EXPERTOS 1',
    themeQuery: 'expertos 1',
    vaultTag: 'sesiones-expertos',
    accent: '#2dd4bf'
  },
  {
    id: 'exp-2',
    title: 'Expertos 2',
    subtitle: 'Encuentro en el Estudio, ¡FA!, Radio 3, Blue Note, Daptone, Analog Africa, Soundway, Mr Bongo, Ninja Tune, Warp & ECM',
    badge: 'EXPERTOS 2',
    themeQuery: 'expertos 2',
    vaultTag: 'expertos-2',
    accent: '#fbbf24'
  },
  {
    id: 'exp-3',
    title: 'Expertos 3',
    subtitle: 'BBC Radio 6 & Live Lounge, Triple J Like a Version, ARTE Concert, Mahogany, Dekmantel, KCRW & Jazz Night',
    badge: 'EXPERTOS 3',
    themeQuery: 'expertos 3',
    vaultTag: 'expertos-3',
    accent: '#a78bfa'
  },
  {
    id: 'esp-4',
    title: 'Especialistas 4',
    subtitle: 'Selección por impacto emocional · +700k vistas reales, alto ratio Piel de Gallina y 0 duplicados',
    badge: 'ESPECIALISTAS 4',
    themeQuery: 'especialistas 4',
    vaultTag: 'especialistas-4',
    accent: '#38bdf8'
  },
  {
    id: 'estrenos-mes',
    title: 'Estrenos del Mes',
    subtitle: 'Lanzamientos oficiales HD de los últimos 30 días con +700k vistas verificadas y 0 duplicados',
    badge: 'ESTRENOS +700K',
    themeQuery: 'estrenos del mes',
    vaultTag: 'estrenos-del-mes',
    accent: '#fb7185'
  },
  {
    id: 'exp-conciertos',
    title: 'Conciertos & Sets',
    subtitle: '1.291 shows y sets completos en vivo (> 15 min) separados de las señales de canciones',
    badge: 'EN VIVO',
    themeQuery: 'conciertos',
    vaultTag: 'concierto-vivo',
    accent: '#f472b6'
  }
];

const CULT_GENRES: ShelfItem[] = [
  {
    id: 'cult-citypop',
    title: 'City Pop Tokio 80s',
    subtitle: 'Tatsuro Yamashita, Mariya Takeuchi, Anri, Casiopea',
    badge: 'JAPÓN',
    themeQuery: 'city pop',
    vaultTag: 'city-pop',
    accent: '#f472b6'
  },
  {
    id: 'cult-afrobeat',
    title: 'Afrobeat & Highlife',
    subtitle: 'Fela Kuti, Ebo Taylor, Orchestra Baobab, Tony Allen',
    badge: 'ÁFRICA',
    themeQuery: 'afrobeat',
    vaultTag: 'afrobeat',
    accent: '#fb923c'
  },
  {
    id: 'cult-krautrock',
    title: 'Krautrock Alemania 70s',
    subtitle: 'Kraftwerk, Can, Neu!, Tangerine Dream, Harmonia',
    badge: 'ALEMANIA',
    themeQuery: 'top100-alemania',
    decade: '1970s',
    vaultTag: 'top100-alemania',
    accent: '#a78bfa'
  },
  {
    id: 'cult-habibi',
    title: 'Habibi Funk & Medio Oriente',
    subtitle: 'Fairuz, Ziad Rahbani, Roger Fakhr, Nass El Ghiwane',
    badge: 'LÍBANO',
    themeQuery: 'vault-libano',
    vaultTag: 'vault-libano',
    accent: '#fbbf24'
  },
  {
    id: 'cult-reggae',
    title: 'Roots Reggae & Dub',
    subtitle: 'Bob Marley, Peter Tosh, Burning Spear, King Tubby',
    badge: 'JAMAICA',
    themeQuery: 'jamaica',
    vaultTag: 'top100-jamaica',
    accent: '#4ade80'
  },
  {
    id: 'cult-italy',
    title: 'Cantautori & Librería Italiana',
    subtitle: 'Battisti, Battiato, Morricone, Pino Daniele, Mina',
    badge: 'ITALIA',
    themeQuery: 'italia',
    vaultTag: 'top100-italia',
    accent: '#38bdf8'
  },
  {
    id: 'cult-salsa',
    title: 'Salsa Brava & Latin Groove',
    subtitle: 'Héctor Lavoe, Fania All Stars, Joe Arroyo, Rubén Blades',
    badge: 'CARIBE',
    themeQuery: 'salsa',
    vaultTag: 'latin-groove',
    accent: '#ef4444'
  },
  {
    id: 'cult-bolero',
    title: 'Bolero & Canción de Culto',
    subtitle: 'Chavela Vargas, Los Panchos, Buena Vista, Natalia Lafourcade',
    badge: 'LATAM',
    themeQuery: 'bolero',
    vaultTag: 'bolero-culto',
    accent: '#e879f9'
  },
  {
    id: 'cult-downtempo',
    title: 'Downtempo & Trip-Hop Nocturno',
    subtitle: 'Massive Attack, Portishead, Air, Khruangbin, Nujabes',
    badge: 'NOCHE',
    themeQuery: 'tranquilo',
    vaultTag: 'downtempo',
    accent: '#818cf8'
  }
];

const AGE_BANDS_LATAM: Array<{
  id: string;
  range: string;
  vibe: string;
  themeQuery: string;
  accent: string;
}> = [
  { id: 'age-16-20', range: '16–20', vibe: 'Trap · Rap · Reggaetón · Corridos · Pop urbano', themeQuery: 'edad-16-20', accent: '#2dd4bf' },
  { id: 'age-21-30', range: '21–30', vibe: 'Rap/Trap · Urbano · Cumbia · Cuarteto · Pop latino', themeQuery: 'edad-21-30', accent: '#38bdf8' },
  { id: 'age-31-40', range: '31–40', vibe: 'Rock latino · Cumbia · Pop · Reggaetón · Salsa', themeQuery: 'edad-31-40', accent: '#818cf8' },
  { id: 'age-41-50', range: '41–50', vibe: 'Rock Nacional · Salsa Brava · Cumbia · Baladas · Folklore', themeQuery: 'edad-41-50', accent: '#f472b6' },
  { id: 'age-51-60', range: '51–60', vibe: 'Rock 70s–80s · Baladas · Salsa · MPB · Soul', themeQuery: 'edad-51-60', accent: '#fb923c' },
  { id: 'age-61-70', range: '61–70', vibe: 'Baladas · Boleros · Tango · Folklore · MPB · Rancheras', themeQuery: 'edad-61-70', accent: '#fbbf24' },
  { id: 'age-71-80', range: '71–80', vibe: 'Tango Clásico · Boleros · Folklore · Rancheras · Clásica', themeQuery: 'edad-71-80', accent: '#cbd5e1' }
];

const DECADES: Array<{ id: string; label: string; vibe: string; accent: string }> = [
  { id: '1950s', label: '1950s', vibe: 'Jazz fundacional · Tango · Rock & Roll', accent: '#cbd5e1' },
  { id: '1960s', label: '1960s', vibe: 'Bossa Nova · Motown · Soul · Beat', accent: '#fbbf24' },
  { id: '1970s', label: '1970s', vibe: 'Funk · Rock Prog · Afrobeat · Salsa', accent: '#f97316' },
  { id: '1980s', label: '1980s', vibe: 'New Wave · City Pop · Rock Nacional', accent: '#ec4899' },
  { id: '1990s', label: '1990s', vibe: 'Trip-Hop · Neo-Soul · Britpop · Grunge', accent: '#a855f7' },
  { id: '2000s', label: '2000s', vibe: 'Indie · Nu-Jazz · Electrónica · Fusión', accent: '#38bdf8' },
  { id: '2010s', label: '2010s', vibe: 'Neo-Soul moderno · Psych · Afropop', accent: '#34d399' },
  { id: '2020s', label: '2020s', vibe: 'Amapiano · Jazz Londres · Nueva Escena', accent: '#2dd4bf' }
];

const COUNTRIES_32: Array<{ flag: string; name: string; query: string }> = [
  { flag: '🇦🇷', name: 'Argentina', query: 'top100-argentina' },
  { flag: '🇧🇷', name: 'Brasil', query: 'top100-brasil' },
  { flag: '🇺🇸', name: 'Estados Unidos', query: 'top100-usa' },
  { flag: '🇬🇧', name: 'Reino Unido', query: 'top100-uk' },
  { flag: '🇪🇸', name: 'España', query: 'top100-espana' },
  { flag: '🇲🇽', name: 'México', query: 'top100-mexico' },
  { flag: '🇨🇴', name: 'Colombia', query: 'top100-colombia' },
  { flag: '🇺🇾', name: 'Uruguay', query: 'top100-uruguay' },
  { flag: '🇨🇱', name: 'Chile', query: 'top100-chile' },
  { flag: '🇵🇪', name: 'Perú', query: 'top100-peru' },
  { flag: '🇨🇺', name: 'Cuba', query: 'top100-cuba' },
  { flag: '🇵🇷', name: 'Puerto Rico', query: 'top100-puerto-rico' },
  { flag: '🇻🇪', name: 'Venezuela', query: 'top100-venezuela' },
  { flag: '🇫🇷', name: 'Francia', query: 'top100-francia' },
  { flag: '🇮🇹', name: 'Italia', query: 'top100-italia' },
  { flag: '🇩🇪', name: 'Alemania', query: 'top100-alemania' },
  { flag: '🇮🇪', name: 'Irlanda', query: 'top100-irlanda' },
  { flag: '🇵🇹', name: 'Portugal', query: 'top100-portugal' },
  { flag: '🇸🇪', name: 'Suecia', query: 'vault-suecia' },
  { flag: '🇯🇵', name: 'Japón', query: 'top100-japon' },
  { flag: '🇰🇷', name: 'Corea del Sur', query: 'top100-corea' },
  { flag: '🇮🇳', name: 'India', query: 'top100-india' },
  { flag: '🇹🇷', name: 'Turquía', query: 'top100-turquia' },
  { flag: '🇱🇧', name: 'Líbano', query: 'vault-libano' },
  { flag: '🇯🇲', name: 'Jamaica', query: 'top100-jamaica' },
  { flag: '🇳🇬', name: 'Nigeria', query: 'afrobeat' },
  { flag: '🇸🇳', name: 'Senegal', query: 'vault-senegal' },
  { flag: '🇬🇭', name: 'Ghana', query: 'vault-ghana' },
  { flag: '🇿🇦', name: 'Sudáfrica', query: 'vault-sudafrica' },
  { flag: '🇲🇦', name: 'Marruecos', query: 'vault-marruecos' },
  { flag: '🇦🇺', name: 'Australia', query: 'top100-australia' },
  { flag: '🇨🇦', name: 'Canadá', query: 'top100-canada' }
];

interface SpotlightGem {
  videoId: string;
  title: string;
  channel: string;
  thumbnailUrl: string;
  durationSec: number;
  countryLabel: string;
  decadeLabel: string;
  moodLabel: string;
  isDiamante: boolean;
  linerNote: string | null;
}

const NON_MUSIC_FILTER_TAGS = new Set([
  'charla-musica',
  'documental',
  'cine-oro',
  'modo:charla',
  'formato:charla',
  'formato:entrevista',
  'formato:documental'
]);

function extractTagValue(tags: string[], prefix: string): string {
  const found = tags.find((t) => t.startsWith(prefix));
  if (!found) return '';
  return found
    .slice(prefix.length)
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

async function fetchCoversForTag(vaultTag: string): Promise<string[]> {
  if (!supabaseUrl || !supabaseAnonKey) return [];
  try {
    const base = String(supabaseUrl).trim().replace(/\/+$/, '');
    const res = await fetch(
      `${base}/rest/v1/youapp_index?select=video_id,thumbnail_url,tags&embeddable=eq.true&tags=cs.%7B${encodeURIComponent(vaultTag)}%7D&limit=18`,
      {
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
          Accept: 'application/json'
        }
      }
    );
    if (!res.ok) return [];
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length === 0) return [];
    const pure = rows.filter((r: any) => {
      const tags = Array.isArray(r?.tags) ? r.tags : [];
      return !tags.some((t: string) => NON_MUSIC_FILTER_TAGS.has(t));
    });
    const pool = (pure.length >= 3 ? pure : rows).sort(() => Math.random() - 0.5);
    const urls: string[] = [];
    const seen = new Set<string>();
    for (const r of pool) {
      const u = r?.thumbnail_url || (r?.video_id ? `https://i.ytimg.com/vi/${r.video_id}/hqdefault.jpg` : '');
      if (u && !seen.has(u)) {
        seen.add(u);
        urls.push(u);
        if (urls.length >= 3) break;
      }
    }
    return urls;
  } catch {
    return [];
  }
}

async function fetchDailySpotlightGems(): Promise<SpotlightGem[]> {
  if (!supabaseUrl || !supabaseAnonKey) return [];
  try {
    const base = String(supabaseUrl).trim().replace(/\/+$/, '');
    const res = await fetch(
      `${base}/rest/v1/youapp_index?select=video_id,title,creator_name,thumbnail_url,duration_seconds,tags&provider=eq.youtube&embeddable=eq.true&tags=cs.%7Bmusica-platino%7D&order=views.desc.nullslast&limit=60`,
      {
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
          Accept: 'application/json'
        }
      }
    );
    if (!res.ok) return [];
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length === 0) return [];
    const h = new Date().getHours();
    const targetMoment = h >= 6 && h < 13 ? 'momento:manana' : h >= 13 && h < 20 ? 'momento:tarde' : 'momento:noche';
    const clean = rows.filter((r: any) => {
      const tags: string[] = Array.isArray(r?.tags) ? r.tags : [];
      const dur = Number(r?.duration_seconds || 0);
      return (
        r?.video_id &&
        !tags.some((t) => NON_MUSIC_FILTER_TAGS.has(t)) &&
        (dur === 0 || (dur >= 120 && dur <= 900))
      );
    });
    const scored = clean
      .map((r: any) => {
        const tags: string[] = Array.isArray(r?.tags) ? r.tags : [];
        let score = Math.random() * 2;
        if (tags.includes('indice:diamante')) score += 4;
        if (tags.includes(targetMoment)) score += 3;
        return { r, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 12);

    const gems: SpotlightGem[] = await Promise.all(
      scored.map(async ({ r }) => {
        const tags: string[] = Array.isArray(r.tags) ? r.tags : [];
        const title = String(r.title || 'Joya Platino').trim();
        const channel = String(r.creator_name || 'ATLAS Platino').trim();
        const noteObj = await resolveArtistLinerNote(title, channel).catch(() => null);
        return {
          videoId: String(r.video_id),
          title,
          channel,
          thumbnailUrl: r.thumbnail_url || `https://i.ytimg.com/vi/${r.video_id}/hqdefault.jpg`,
          durationSec: Number(r.duration_seconds) || 260,
          countryLabel: extractTagValue(tags, 'pais:'),
          decadeLabel: extractTagValue(tags, 'decada:'),
          moodLabel: extractTagValue(tags, 'mood:') || extractTagValue(tags, 'textura:'),
          isDiamante: tags.includes('indice:diamante'),
          linerNote: noteObj ? `${noteObj.artist}: ${noteObj.note}` : null
        };
      })
    );
    return gems;
  } catch {
    return [];
  }
}

export default function DisqueriaPage() {
  const navigate = useNavigate();
  const [filterText, setFilterText] = useState('');
  const [launchingId, setLaunchingId] = useState<string | null>(null);
  const [coversByTag, setCoversByTag] = useState<Record<string, string[]>>({});
  const [spotlights, setSpotlights] = useState<SpotlightGem[]>([]);
  const [spotlightIdx, setSpotlightIdx] = useState(0);
  const [launchingSpotlight, setLaunchingSpotlight] = useState(false);
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const [rockolaMode, setRockolaMode] = useState(false);
  const [rockolaQueue, setRockolaQueue] = useState<RockolaToken[]>([]);
  const [buildingRockola, setBuildingRockola] = useState(false);

  const currentMomentId = useMemo(() => {
    const h = new Date().getHours();
    if (h >= 6 && h < 12) return 'mom-cafe';
    if (h >= 12 && h < 16) return 'mom-ruta';
    if (h >= 16 && h < 20) return 'mom-energia';
    if (h >= 20 && h < 23) return 'mom-cena';
    return 'mom-noche';
  }, []);

  const orderedMoments = useMemo(() => {
    const nowItem = DAILY_MOMENTS.find((m) => m.id === currentMomentId);
    const rest = DAILY_MOMENTS.filter((m) => m.id !== currentMomentId);
    return nowItem ? [nowItem, ...rest] : DAILY_MOMENTS;
  }, [currentMomentId]);

  const momentLabel = useMemo(() => {
    const h = new Date().getHours();
    if (h >= 6 && h < 13) return 'Mañana · Bossa, acústico y jazz suave';
    if (h >= 13 && h < 20) return 'Tarde · Soul, Funk, Rock Nacional y groove';
    return 'Noche · Jazz nocturno, City Pop y Downtempo';
  }, []);

  useEffect(() => {
    let alive = true;
    const uniqueTags = Array.from(
      new Set(
        [...GOLD_COLLECTIONS, ...CLIMA_TEXTURA_SHELVES, ...EXPERT_CURATORS, ...CULT_GENRES].map(
          (item) => item.vaultTag
        )
      )
    );
    void Promise.all(
      uniqueTags.map(async (tag) => {
        const urls = await fetchCoversForTag(tag);
        return [tag, urls] as const;
      })
    ).then((entries) => {
      if (!alive) return;
      const next: Record<string, string[]> = {};
      for (const [tag, urls] of entries) {
        if (urls.length > 0) next[tag] = urls;
      }
      setCoversByTag(next);
    });
    void fetchDailySpotlightGems().then((gems) => {
      if (alive && gems.length > 0) {
        setSpotlights(gems);
        setSpotlightIdx(0);
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  const activeSpotlight = spotlights.length > 0 ? spotlights[spotlightIdx % spotlights.length] : null;

  const handleLaunchSpotlight = async () => {
    if (!activeSpotlight || launchingSpotlight) return;
    setLaunchingSpotlight(true);
    setErrorToast(null);
    try {
      const res = await buildAtlasResonanciaSignal({
        videoId: activeSpotlight.videoId,
        title: activeSpotlight.title,
        channelTitle: activeSpotlight.channel
      });
      if (res?.signal && Array.isArray(res.signal.schedule) && res.signal.schedule.length > 0) {
        const leadBlock: ScheduleBlock = {
          id: `spot-lead-${Date.now().toString(36)}`,
          position: 0,
          topic: 'Vidriera del Día',
          role: 'opener',
          contentItem: {
            id: activeSpotlight.videoId,
            providerId: activeSpotlight.videoId,
            provider: 'youtube',
            title: activeSpotlight.title,
            channelTitle: activeSpotlight.channel,
            thumbnailUrl: activeSpotlight.thumbnailUrl,
            durationSec: activeSpotlight.durationSec
          }
        } as ScheduleBlock;
        const rest = res.signal.schedule
          .filter((b) => String(b.contentItem?.providerId || b.contentItem?.id || '') !== activeSpotlight.videoId)
          .slice(0, 11)
          .map((b, i) => ({ ...b, position: i + 1 }));
        const combined: CustomSignal = {
          ...res.signal,
          name: `💎 Vidriera · ${activeSpotlight.title.slice(0, 38)}`,
          subtitle: `Joya del día + ${rest.length} afinidades por ATLAS Resonancia`,
          schedule: [leadBlock, ...rest]
        };
        useSignalStore.getState().setSignal(combined, { saveToOwn: false });
        navigate(`/misenal1?signal=${encodeURIComponent(combined.id)}&autoplay=1`);
        return;
      }
      const fallback = await buildExquisiteHiddenGemsSignal(12, 'musica platino');
      if (fallback?.signal) {
        useSignalStore.getState().setSignal(fallback.signal, { saveToOwn: false });
        navigate(`/misenal1?signal=${encodeURIComponent(fallback.signal.id)}&autoplay=1`);
      }
    } catch {
      setErrorToast('No se pudo cargar esa joya ahora. Probá con otra de la vidriera.');
    } finally {
      setLaunchingSpotlight(false);
    }
  };

  const rockolaCountByKey = useMemo(() => {
    const map: Record<string, number> = {};
    for (const tok of rockolaQueue) {
      map[tok.key] = (map[tok.key] || 0) + 1;
    }
    return map;
  }, [rockolaQueue]);

  const handleSelectShelf = (params: {
    key: string;
    themeQuery: string;
    decade?: string;
    label: string;
    accent?: string;
  }) => {
    if (rockolaMode) {
      if (rockolaQueue.length >= 12) {
        setErrorToast('Tu Rockola ya tiene el máximo de 12 fichas. Tocá «Lanzar Rockola» o quitá una.');
        return;
      }
      setErrorToast(null);
      setRockolaQueue((prev) => [
        ...prev,
        {
          uid: `${params.key}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          key: params.key,
          label: params.label,
          themeQuery: params.themeQuery,
          decade: params.decade,
          accent: params.accent || '#fbbf24'
        }
      ]);
      return;
    }
    void launchStation(params);
  };

  const handleLaunchRockola = async () => {
    if (buildingRockola || rockolaQueue.length === 0) return;
    setBuildingRockola(true);
    setErrorToast(null);
    try {
      const uniqueSpecs = new Map<string, { themeQuery: string; decade?: string }>();
      for (const tok of rockolaQueue) {
        const specKey = `${tok.themeQuery}||${tok.decade || ''}`;
        if (!uniqueSpecs.has(specKey)) {
          uniqueSpecs.set(specKey, { themeQuery: tok.themeQuery, decade: tok.decade });
        }
      }

      const poolBySpec = new Map<string, ScheduleBlock[]>();
      await Promise.all(
        Array.from(uniqueSpecs.entries()).map(async ([specKey, spec]) => {
          const res = await buildExquisiteHiddenGemsSignal(
            12,
            spec.themeQuery,
            spec.decade ? { decade: spec.decade } : undefined
          ).catch(() => null);
          if (res?.signal?.schedule?.length) {
            poolBySpec.set(specKey, res.signal.schedule);
          }
        })
      );

      const targetTotal = Math.max(12, rockolaQueue.length);
      const pickedBlocks: ScheduleBlock[] = [];
      const usedVideoIds = new Set<string>();
      const usedChannels = new Set<string>();
      const cursorBySpec = new Map<string, number>();

      const pickFromSpec = (specKey: string, allowRepeatChannel: boolean): ScheduleBlock | null => {
        const list = poolBySpec.get(specKey);
        if (!list || list.length === 0) return null;
        const start = cursorBySpec.get(specKey) || 0;
        for (let offset = 0; offset < list.length; offset++) {
          const idx = (start + offset) % list.length;
          const blk = list[idx];
          const vid = String(blk?.contentItem?.providerId || blk?.contentItem?.id || '').trim();
          const ch = String(blk?.contentItem?.channelName || blk?.contentItem?.channelTitle || '')
            .trim()
            .toLowerCase();
          if (!vid || usedVideoIds.has(vid)) continue;
          if (!allowRepeatChannel && ch && usedChannels.has(ch)) continue;
          usedVideoIds.add(vid);
          if (ch) usedChannels.add(ch);
          cursorBySpec.set(specKey, idx + 1);
          return blk;
        }
        return null;
      };

      // Intercalar exactamente en el orden de las fichas elegidas hasta completar 12 canciones
      for (let slot = 0; slot < targetTotal; slot++) {
        const tok = rockolaQueue[slot % rockolaQueue.length];
        const specKey = `${tok.themeQuery}||${tok.decade || ''}`;
        let chosen = pickFromSpec(specKey, false) || pickFromSpec(specKey, true);
        if (!chosen) {
          // Respaldo con otra ficha del mismo set si una quedó sin más canciones
          for (const altKey of poolBySpec.keys()) {
            chosen = pickFromSpec(altKey, false) || pickFromSpec(altKey, true);
            if (chosen) break;
          }
        }
        if (chosen) {
          pickedBlocks.push({
            ...chosen,
            id: `rockola-blk-${slot}-${Date.now().toString(36)}`,
            position: pickedBlocks.length,
            startOffsetSec: pickedBlocks.length * 240,
            topic: `Rockola · ${tok.label}`,
            role:
              pickedBlocks.length === 0
                ? 'opening'
                : slot === targetTotal - 1
                  ? 'closing'
                  : 'explainer'
          });
        }
      }

      if (pickedBlocks.length === 0) {
        setErrorToast('No pudimos armar tu Rockola con esas fichas. Probá combinando otro estilo.');
        return;
      }

      const uniqueLabels = Array.from(new Set(rockolaQueue.map((t) => t.label)));
      const shortMix = uniqueLabels.slice(0, 3).join(' + ') + (uniqueLabels.length > 3 ? ` +${uniqueLabels.length - 3}` : '');
      const nowIso = new Date().toISOString();
      const rockolaSignal: CustomSignal = {
        id: `atlas-rockola-${Date.now()}`,
        name: `🎵 Rockola · ${shortMix}`,
        seedVersion: 5,
        prompt: `Rockola personalizada: ${uniqueLabels.join(', ')}`,
        subtitle: `Tu mezcla en orden · ${pickedBlocks.length} canciones`,
        visibility: 'public',
        created_at: nowIso,
        updated_at: nowIso,
        schedule: pickedBlocks
      } as CustomSignal;

      useSignalStore.getState().setSignal(rockolaSignal, { saveToOwn: false });
      navigate(`/misenal1?signal=${encodeURIComponent(rockolaSignal.id)}&autoplay=1`);
    } catch {
      setErrorToast('Hubo un problema armando tu Rockola. Probá de nuevo.');
    } finally {
      setBuildingRockola(false);
    }
  };

  const launchStation = async (params: {
    key: string;
    themeQuery: string;
    decade?: string;
    label: string;
  }) => {
    if (launchingId) return;
    setLaunchingId(params.key);
    setErrorToast(null);
    try {
      const res = await buildExquisiteHiddenGemsSignal(
        12,
        params.themeQuery,
        params.decade ? { decade: params.decade } : undefined
      );
      if (res?.signal) {
        useSignalStore.getState().setSignal(res.signal, { saveToOwn: false });
        navigate(`/misenal1?signal=${encodeURIComponent(res.signal.id)}&autoplay=1`);
        return;
      }
      setErrorToast(`No encontramos suficientes temas disponibles ahora para ${params.label}.`);
    } catch {
      setErrorToast(`Hubo un problema abriendo ${params.label}. Probá de nuevo.`);
    } finally {
      setLaunchingId(null);
    }
  };

  const q = filterText.trim().toLowerCase();
  const filteredGold = useMemo(
    () =>
      q
        ? GOLD_COLLECTIONS.filter((i) =>
            `${i.title} ${i.subtitle} ${i.badge}`.toLowerCase().includes(q)
          )
        : GOLD_COLLECTIONS,
    [q]
  );
  const filteredClima = useMemo(
    () =>
      q
        ? CLIMA_TEXTURA_SHELVES.filter((i) =>
            `${i.title} ${i.subtitle} ${i.badge}`.toLowerCase().includes(q)
          )
        : CLIMA_TEXTURA_SHELVES,
    [q]
  );
  const filteredExperts = useMemo(
    () =>
      q
        ? EXPERT_CURATORS.filter((i) =>
            `${i.title} ${i.subtitle} ${i.badge}`.toLowerCase().includes(q)
          )
        : EXPERT_CURATORS,
    [q]
  );
  const filteredCult = useMemo(
    () =>
      q
        ? CULT_GENRES.filter((i) => `${i.title} ${i.subtitle} ${i.badge}`.toLowerCase().includes(q))
        : CULT_GENRES,
    [q]
  );
  const filteredCountries = useMemo(
    () => (q ? COUNTRIES_32.filter((c) => c.name.toLowerCase().includes(q)) : COUNTRIES_32),
    [q]
  );

  return (
    <div className="disq-root">
      <header className="disq-topbar">
        <div className="disq-topbar-left">
          <button
            type="button"
            className="disq-back-btn"
            onClick={() => navigate('/')}
            aria-label="Volver al inicio"
          >
            <ArrowLeft size={16} />
            <span>Inicio</span>
          </button>
          <YouAppOfficialLogo size="sm" />
        </div>
        <TvUserSessionMenu variant="glass" />
      </header>

      <main className="disq-main">
        <section className="disq-hero">
          <div className="disq-hero-pill">
            <Disc3 size={14} />
            <span>DISQUERÍA YOUAPP · {momentLabel}</span>
          </div>
          <h1>Tu bóveda musical curada</h1>
          <p>
            <strong>21.160+ joyas verificadas</strong> · <strong>3.840+ Música Oro</strong> ·{' '}
            <strong>865 Platino</strong> · <strong>441 Diamante</strong> ·{' '}
            <strong>32 países</strong>. Tocá cualquier estantería y ATLAS arma tu señal al instante.
          </p>

          <div className="disq-hero-controls">
            <div className="disq-search-wrap">
              <Search size={16} />
              <input
                type="text"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="Filtrar estilo, artista o país (ej. Soul, Brasil, Jazz, 1970s, Japón)…"
                aria-label="Filtrar en Disquería YOUAPP"
              />
            </div>

            <button
              type="button"
              className={`disq-rockola-toggle ${rockolaMode ? 'is-active' : ''}`}
              onClick={() => {
                setRockolaMode((prev) => !prev);
                setErrorToast(null);
              }}
              aria-pressed={rockolaMode}
            >
              <ListMusic size={15} />
              <span>{rockolaMode ? 'Modo Rockola ON' : 'Modo Rockola'}</span>
              {rockolaQueue.length > 0 && (
                <span className="disq-rockola-count">{rockolaQueue.length}</span>
              )}
            </button>
          </div>

          {rockolaMode && (
            <div className="disq-rockola-hint">
              🪙 <strong>Modo Rockola activo:</strong> tocá géneros, décadas o países en el orden
              que quieras (ej. <em>Soul → Música Oro → Bossa → Japón</em>) y después dale a{' '}
              <strong>Lanzar Rockola</strong>.
            </div>
          )}

          {errorToast && <div className="disq-toast">{errorToast}</div>}

          {activeSpotlight && !q && (
            <div className="disq-spotlight" aria-label="Vidriera del Día">
              <div className="disq-spotlight-cover-wrap">
                <img
                  src={activeSpotlight.thumbnailUrl}
                  alt={activeSpotlight.title}
                  className="disq-spotlight-img"
                  loading="eager"
                />
                <span className="disq-spotlight-tag">
                  {activeSpotlight.isDiamante ? '💎 DIAMANTE · VIDRIERA DE HOY' : '💿 PLATINO · VIDRIERA DE HOY'}
                </span>
              </div>
              <div className="disq-spotlight-info">
                <div className="disq-spotlight-meta">
                  {activeSpotlight.countryLabel && <span>{activeSpotlight.countryLabel}</span>}
                  {activeSpotlight.decadeLabel && <span>{activeSpotlight.decadeLabel}</span>}
                  {activeSpotlight.moodLabel && <span>{activeSpotlight.moodLabel}</span>}
                </div>
                <h2 className="disq-spotlight-title">{activeSpotlight.title}</h2>
                <div className="disq-spotlight-artist">{activeSpotlight.channel}</div>
                {activeSpotlight.linerNote && (
                  <p className="disq-spotlight-note">🎙️ {activeSpotlight.linerNote}</p>
                )}
                <div className="disq-spotlight-actions">
                  <button
                    type="button"
                    className="disq-spotlight-play"
                    disabled={launchingSpotlight || Boolean(launchingId)}
                    onClick={() => void handleLaunchSpotlight()}
                  >
                    {launchingSpotlight ? (
                      <Loader2 size={15} className="disq-spin" />
                    ) : (
                      <Play size={15} fill="#08101c" color="#08101c" />
                    )}
                    <span>{launchingSpotlight ? 'Preparando tocadiscos…' : 'Poner en el tocadiscos'}</span>
                  </button>
                  {spotlights.length > 1 && (
                    <button
                      type="button"
                      className="disq-spotlight-next"
                      onClick={() => setSpotlightIdx((i) => (i + 1) % spotlights.length)}
                      title="Ver otra joya de hoy"
                    >
                      <RefreshCw size={14} />
                      <span>Otra joya</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>

        <section className="disq-section" aria-label="Para esta hora">
          <div className="disq-section-head">
            <Clock size={16} color="#fbbf24" />
            <h2>Para esta hora (1 toque)</h2>
          </div>
          <div className="disq-moments-row">
            {orderedMoments.map((m) => {
              const isBusy = launchingId === m.id;
              const isNow = m.id === currentMomentId;
              const pickedCount = rockolaCountByKey[m.id] || 0;
              return (
                <button
                  key={m.id}
                  type="button"
                  className={`disq-moment-pill ${isNow ? 'is-now' : ''} ${pickedCount > 0 ? 'is-picked' : ''}`}
                  disabled={Boolean(launchingId || buildingRockola)}
                  onClick={() =>
                    handleSelectShelf({
                      key: m.id,
                      themeQuery: m.themeQuery,
                      label: m.label,
                      accent: m.accent
                    })
                  }
                >
                  <span className="disq-moment-emoji" aria-hidden="true">
                    {m.emoji}
                  </span>
                  <span className="disq-moment-copy">
                    <strong>
                      {m.label}
                      {isNow && <em className="disq-moment-now-tag">AHORA</em>}
                    </strong>
                    <span>{m.sub}</span>
                  </span>
                  {pickedCount > 0 ? (
                    <span className="disq-picked-mini">×{pickedCount}</span>
                  ) : isBusy ? (
                    <Loader2 size={14} className="disq-spin" color={m.accent} />
                  ) : rockolaMode ? (
                    <Plus size={14} color={m.accent} />
                  ) : (
                    <Play size={13} color={m.accent} />
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {filteredGold.length > 0 && (
          <section className="disq-section">
            <div className="disq-section-head">
              <Sparkles size={16} color="#fbbf24" />
              <h2>Bóvedas de Autor · Diamante, Platino & Oro</h2>
            </div>
            <div className="disq-grid-gold">
              {filteredGold.map((item) => {
                const covers = coversByTag[item.vaultTag] || [];
                const cover = covers[0];
                const isBusy = launchingId === item.id;
                const pickedCount = rockolaCountByKey[item.id] || 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`disq-card ${pickedCount > 0 ? 'is-picked' : ''}`}
                    disabled={Boolean(launchingId || buildingRockola)}
                    onClick={() =>
                      handleSelectShelf({
                        key: item.id,
                        themeQuery: item.themeQuery,
                        decade: item.decade,
                        label: item.title,
                        accent: item.accent
                      })
                    }
                  >
                    <div
                      className="disq-card-bg"
                      style={
                        cover
                          ? { backgroundImage: `url(${cover})` }
                          : {
                              background: `radial-gradient(circle at 20% 20%, ${item.accent}44, rgba(15,23,42,0.95))`
                            }
                      }
                    />
                    <div className="disq-card-scrim" />
                    <div className="disq-card-body">
                      <div className="disq-card-top">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span
                            className="disq-badge"
                            style={{ borderColor: `${item.accent}88`, color: item.accent }}
                          >
                            {item.badge}
                          </span>
                          {pickedCount > 0 && (
                            <span className="disq-picked-pill">×{pickedCount} en Rockola</span>
                          )}
                        </div>
                        {covers.length > 0 && (
                          <div className="disq-fan" aria-hidden="true">
                            {covers.slice(0, 3).map((u, idx) => (
                              <img
                                key={`${item.id}-fan-${idx}`}
                                src={u}
                                alt=""
                                className={`disq-fan-img disq-fan-${idx}`}
                                loading="lazy"
                              />
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="disq-card-foot">
                        <div>
                          <strong>{item.title}</strong>
                          <span>{item.subtitle}</span>
                        </div>
                        <span className="disq-play-circle" style={{ background: item.accent }}>
                          {isBusy ? (
                            <Loader2 size={15} className="disq-spin" color="#0b0f19" />
                          ) : rockolaMode ? (
                            <Plus size={16} color="#0b0f19" strokeWidth={2.8} />
                          ) : (
                            <Play size={15} fill="#0b0f19" color="#0b0f19" />
                          )}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {filteredClima.length > 0 && (
          <section className="disq-section">
            <div className="disq-section-head">
              <Disc3 size={16} color="#f472b6" />
              <h2>Clima, Voces & Textura</h2>
            </div>
            <div className="disq-grid-gold">
              {filteredClima.map((item) => {
                const covers = coversByTag[item.vaultTag] || [];
                const cover = covers[0];
                const isBusy = launchingId === item.id;
                const pickedCount = rockolaCountByKey[item.id] || 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`disq-card is-compact ${pickedCount > 0 ? 'is-picked' : ''}`}
                    disabled={Boolean(launchingId || buildingRockola)}
                    onClick={() =>
                      handleSelectShelf({
                        key: item.id,
                        themeQuery: item.themeQuery,
                        decade: item.decade,
                        label: item.title,
                        accent: item.accent
                      })
                    }
                  >
                    <div
                      className="disq-card-bg"
                      style={
                        cover
                          ? { backgroundImage: `url(${cover})` }
                          : {
                              background: `radial-gradient(circle at 20% 20%, ${item.accent}44, rgba(15,23,42,0.95))`
                            }
                      }
                    />
                    <div className="disq-card-scrim" />
                    <div className="disq-card-body">
                      <div className="disq-card-top">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span
                            className="disq-badge"
                            style={{ borderColor: `${item.accent}88`, color: item.accent }}
                          >
                            {item.badge}
                          </span>
                          {pickedCount > 0 && (
                            <span className="disq-picked-pill">×{pickedCount}</span>
                          )}
                        </div>
                        {covers.length > 0 && (
                          <div className="disq-fan is-sm" aria-hidden="true">
                            {covers.slice(0, 3).map((u, idx) => (
                              <img
                                key={`${item.id}-fan-${idx}`}
                                src={u}
                                alt=""
                                className={`disq-fan-img disq-fan-${idx}`}
                                loading="lazy"
                              />
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="disq-card-foot">
                        <div>
                          <strong>{item.title}</strong>
                          <span>{item.subtitle}</span>
                        </div>
                        <span className="disq-play-circle" style={{ background: item.accent }}>
                          {isBusy ? (
                            <Loader2 size={14} className="disq-spin" color="#0b0f19" />
                          ) : rockolaMode ? (
                            <Plus size={15} color="#0b0f19" strokeWidth={2.8} />
                          ) : (
                            <Play size={14} fill="#0b0f19" color="#0b0f19" />
                          )}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {filteredExperts.length > 0 && (
          <section className="disq-section disq-experts-band">
            <div className="disq-section-head">
              <Sparkles size={16} color="#2dd4bf" />
              <h2>Expertos · Curadores del Mundo</h2>
            </div>
            <div className="disq-grid-gold">
              {filteredExperts.map((item) => {
                const covers = coversByTag[item.vaultTag] || [];
                const cover = covers[0];
                const isBusy = launchingId === item.id;
                const pickedCount = rockolaCountByKey[item.id] || 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`disq-card is-compact ${pickedCount > 0 ? 'is-picked' : ''}`}
                    disabled={Boolean(launchingId || buildingRockola)}
                    onClick={() =>
                      handleSelectShelf({
                        key: item.id,
                        themeQuery: item.themeQuery,
                        decade: item.decade,
                        label: item.title,
                        accent: item.accent
                      })
                    }
                  >
                    <div
                      className="disq-card-bg"
                      style={
                        cover
                          ? { backgroundImage: `url(${cover})` }
                          : {
                              background: `radial-gradient(circle at 20% 20%, ${item.accent}44, rgba(15,23,42,0.95))`
                            }
                      }
                    />
                    <div className="disq-card-scrim" />
                    <div className="disq-card-body">
                      <div className="disq-card-top">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span
                            className="disq-badge"
                            style={{ borderColor: `${item.accent}88`, color: item.accent }}
                          >
                            {item.badge}
                          </span>
                          {pickedCount > 0 && (
                            <span className="disq-picked-pill">×{pickedCount}</span>
                          )}
                        </div>
                        {covers.length > 0 && (
                          <div className="disq-fan is-sm" aria-hidden="true">
                            {covers.slice(0, 3).map((u, idx) => (
                              <img
                                key={`${item.id}-fan-${idx}`}
                                src={u}
                                alt=""
                                className={`disq-fan-img disq-fan-${idx}`}
                                loading="lazy"
                              />
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="disq-card-foot">
                        <div>
                          <strong>{item.title}</strong>
                          <span>{item.subtitle}</span>
                        </div>
                        <span className="disq-play-circle" style={{ background: item.accent }}>
                          {isBusy ? (
                            <Loader2 size={14} className="disq-spin" color="#0b0f19" />
                          ) : rockolaMode ? (
                            <Plus size={15} color="#0b0f19" strokeWidth={2.8} />
                          ) : (
                            <Play size={14} fill="#0b0f19" color="#0b0f19" />
                          )}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {filteredCult.length > 0 && (
          <section className="disq-section">
            <div className="disq-section-head">
              <Disc3 size={16} color="#38bdf8" />
              <h2>Géneros de Culto · Vinilos del Mundo</h2>
            </div>
            <div className="disq-grid-cult">
              {filteredCult.map((item) => {
                const covers = coversByTag[item.vaultTag] || [];
                const cover = covers[0];
                const isBusy = launchingId === item.id;
                const pickedCount = rockolaCountByKey[item.id] || 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`disq-card is-compact ${pickedCount > 0 ? 'is-picked' : ''}`}
                    disabled={Boolean(launchingId || buildingRockola)}
                    onClick={() =>
                      handleSelectShelf({
                        key: item.id,
                        themeQuery: item.themeQuery,
                        decade: item.decade,
                        label: item.title,
                        accent: item.accent
                      })
                    }
                  >
                    <div
                      className="disq-card-bg"
                      style={
                        cover
                          ? { backgroundImage: `url(${cover})` }
                          : {
                              background: `radial-gradient(circle at 20% 20%, ${item.accent}44, rgba(15,23,42,0.95))`
                            }
                      }
                    />
                    <div className="disq-card-scrim" />
                    <div className="disq-card-body">
                      <div className="disq-card-top">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span
                            className="disq-badge"
                            style={{ borderColor: `${item.accent}88`, color: item.accent }}
                          >
                            {item.badge}
                          </span>
                          {pickedCount > 0 && (
                            <span className="disq-picked-pill">×{pickedCount}</span>
                          )}
                        </div>
                        {covers.length > 0 && (
                          <div className="disq-fan is-sm" aria-hidden="true">
                            {covers.slice(0, 3).map((u, idx) => (
                              <img
                                key={`${item.id}-fan-${idx}`}
                                src={u}
                                alt=""
                                className={`disq-fan-img disq-fan-${idx}`}
                                loading="lazy"
                              />
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="disq-card-foot">
                        <div>
                          <strong>{item.title}</strong>
                          <span>{item.subtitle}</span>
                        </div>
                        <span className="disq-play-circle" style={{ background: item.accent }}>
                          {isBusy ? (
                            <Loader2 size={14} className="disq-spin" color="#0b0f19" />
                          ) : rockolaMode ? (
                            <Plus size={15} color="#0b0f19" strokeWidth={2.8} />
                          ) : (
                            <Play size={14} fill="#0b0f19" color="#0b0f19" />
                          )}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <section className="disq-section" aria-label="Por tu Edad en Latinoamérica">
          <div className="disq-section-head">
            <Sparkles size={16} color="#f472b6" />
            <h2>Por tu Edad · Latinoamérica (16 a 80 años)</h2>
          </div>
          <div className="disq-decades-grid">
            {AGE_BANDS_LATAM.map((a) => {
              const isBusy = launchingId === a.id;
              const pickedCount = rockolaCountByKey[a.id] || 0;
              return (
                <button
                  key={a.id}
                  type="button"
                  className={`disq-decade-tile ${pickedCount > 0 ? 'is-picked' : ''}`}
                  disabled={Boolean(launchingId || buildingRockola)}
                  onClick={() =>
                    handleSelectShelf({
                      key: a.id,
                      themeQuery: a.themeQuery,
                      label: `${a.range} años`,
                      accent: a.accent
                    })
                  }
                >
                  <div className="disq-decade-top">
                    <strong style={{ color: a.accent }}>{a.range} años</strong>
                    {isBusy ? (
                      <Loader2 size={14} className="disq-spin" />
                    ) : rockolaMode ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        {pickedCount > 0 && <span className="disq-picked-mini">×{pickedCount}</span>}
                        <Plus size={14} color={a.accent} />
                      </span>
                    ) : (
                      <Play size={13} color={a.accent} />
                    )}
                  </div>
                  <span>{a.vibe}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="disq-section">
          <div className="disq-section-head">
            <Clock size={16} color="#a78bfa" />
            <h2>Viaje por Década (1950s → 2020s)</h2>
          </div>
          <div className="disq-decades-grid">
            {DECADES.map((d) => {
              const key = `dec-${d.id}`;
              const isBusy = launchingId === key;
              const pickedCount = rockolaCountByKey[key] || 0;
              return (
                <button
                  key={d.id}
                  type="button"
                  className={`disq-decade-tile ${pickedCount > 0 ? 'is-picked' : ''}`}
                  disabled={Boolean(launchingId || buildingRockola)}
                  onClick={() =>
                    handleSelectShelf({
                      key,
                      themeQuery: 'musica oro',
                      decade: d.id,
                      label: d.label,
                      accent: d.accent
                    })
                  }
                >
                  <div className="disq-decade-top">
                    <strong style={{ color: d.accent }}>{d.label}</strong>
                    {isBusy ? (
                      <Loader2 size={14} className="disq-spin" />
                    ) : rockolaMode ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        {pickedCount > 0 && <span className="disq-picked-mini">×{pickedCount}</span>}
                        <Plus size={14} color={d.accent} />
                      </span>
                    ) : (
                      <Play size={13} />
                    )}
                  </div>
                  <span>{d.vibe}</span>
                </button>
              );
            })}
          </div>
        </section>

        {filteredCountries.length > 0 && (
          <section className="disq-section">
            <div className="disq-section-head">
              <Globe2 size={16} color="#34d399" />
              <h2>32 Países del Mundo</h2>
            </div>
            <div className="disq-countries-grid">
              {filteredCountries.map((c) => {
                const key = `country-${c.query}`;
                const isBusy = launchingId === key;
                const pickedCount = rockolaCountByKey[key] || 0;
                return (
                  <button
                    key={c.query}
                    type="button"
                    className={`disq-country-pill ${pickedCount > 0 ? 'is-picked' : ''}`}
                    disabled={Boolean(launchingId || buildingRockola)}
                    onClick={() =>
                      handleSelectShelf({
                        key,
                        themeQuery: c.query,
                        label: c.name,
                        accent: '#34d399'
                      })
                    }
                  >
                    <span className="disq-flag">{c.flag}</span>
                    <span className="disq-country-name">{c.name}</span>
                    {pickedCount > 0 && <span className="disq-picked-mini">×{pickedCount}</span>}
                    {isBusy && <Loader2 size={13} className="disq-spin" />}
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </main>

      {(rockolaMode || rockolaQueue.length > 0) && (
        <aside className="disq-rockola-dock" aria-label="Bandeja de Modo Rockola">
          <div className="disq-rockola-dock-inner">
            <div className="disq-rockola-tokens">
              {rockolaQueue.length === 0 ? (
                <span className="disq-rockola-empty">
                  Tocá cualquier género, década o país para cargar tus fichas de Rockola…
                </span>
              ) : (
                rockolaQueue.map((tok, idx) => (
                  <span
                    key={tok.uid}
                    className="disq-rockola-chip"
                    style={{ borderColor: `${tok.accent}77` }}
                  >
                    <span className="disq-chip-num" style={{ color: tok.accent }}>
                      {idx + 1}.
                    </span>
                    <span>{tok.label}</span>
                    <button
                      type="button"
                      className="disq-chip-rm"
                      aria-label={`Quitar ${tok.label}`}
                      onClick={() =>
                        setRockolaQueue((prev) => prev.filter((item) => item.uid !== tok.uid))
                      }
                    >
                      <X size={11} />
                    </button>
                  </span>
                ))
              )}
            </div>

            <div className="disq-rockola-actions">
              {rockolaQueue.length > 0 && (
                <button
                  type="button"
                  className="disq-rockola-clear"
                  onClick={() => setRockolaQueue([])}
                  disabled={buildingRockola}
                  title="Vaciar fichas"
                >
                  <Trash2 size={13} />
                  <span>Limpiar</span>
                </button>
              )}
              <button
                type="button"
                className="disq-rockola-launch"
                disabled={buildingRockola || rockolaQueue.length === 0}
                onClick={() => void handleLaunchRockola()}
              >
                {buildingRockola ? (
                  <>
                    <Loader2 size={15} className="disq-spin" />
                    <span>Armando Rockola…</span>
                  </>
                ) : (
                  <>
                    <Play size={15} fill="#0b0f19" color="#0b0f19" />
                    <span>
                      Lanzar Rockola ({Math.max(12, rockolaQueue.length)} temas)
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </aside>
      )}

      <style>{`
        .disq-root {
          min-height: 100vh;
          background: radial-gradient(circle at 18% 0%, #172554 0%, #090d16 42%, #05070c 100%);
          color: #f8fafc;
          font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, sans-serif;
          padding-bottom: 72px;
        }
        .disq-topbar {
          position: sticky;
          top: 0;
          z-index: 30;
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 12px 18px;
          background: rgba(7, 10, 18, 0.72);
          backdrop-filter: blur(18px);
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
        }
        .disq-topbar-left {
          display: flex;
          align-items: center;
          gap: 12px;
        }
        .disq-back-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 7px 12px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.08);
          color: #f8fafc;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
        }
        .disq-main {
          max-width: 1120px;
          margin: 0 auto;
          padding: 24px 16px 40px;
          display: flex;
          flex-direction: column;
          gap: 32px;
        }
        .disq-hero {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          gap: 10px;
        }
        .disq-hero-pill {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          padding: 5px 12px;
          border-radius: 999px;
          background: rgba(45, 212, 191, 0.14);
          border: 1px solid rgba(45, 212, 191, 0.35);
          color: #5eead4;
          font-size: 11.5px;
          font-weight: 700;
          letter-spacing: 0.04em;
        }
        .disq-hero h1 {
          margin: 0;
          font-size: clamp(1.7rem, 4vw, 2.5rem);
          font-weight: 800;
          letter-spacing: -0.03em;
        }
        .disq-hero p {
          margin: 0;
          max-width: 680px;
          color: rgba(226, 232, 240, 0.82);
          font-size: 14.5px;
          line-height: 1.5;
        }
        .disq-hero-controls {
          margin-top: 6px;
          width: 100%;
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 10px;
        }
        .disq-search-wrap {
          flex: 1 1 280px;
          max-width: 520px;
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 10px 14px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.08);
          border: 1px solid rgba(255, 255, 255, 0.16);
          color: rgba(226, 232, 240, 0.72);
        }
        .disq-rockola-toggle {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 10px 16px;
          border-radius: 999px;
          border: 1px solid rgba(251, 191, 36, 0.42);
          background: rgba(251, 191, 36, 0.12);
          color: #fde68a;
          font-size: 13px;
          font-weight: 750;
          cursor: pointer;
          transition: all 0.16s ease;
        }
        .disq-rockola-toggle.is-active {
          background: linear-gradient(135deg, #fbbf24 0%, #f59e0b 100%);
          border-color: #fde68a;
          color: #0b0f19;
          box-shadow: 0 0 22px rgba(251, 191, 36, 0.45);
        }
        .disq-rockola-count {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: 20px;
          height: 20px;
          padding: 0 6px;
          border-radius: 999px;
          background: rgba(11, 15, 25, 0.25);
          font-size: 11px;
          font-weight: 800;
        }
        .disq-rockola-hint {
          padding: 9px 14px;
          border-radius: 12px;
          background: rgba(251, 191, 36, 0.1);
          border: 1px solid rgba(251, 191, 36, 0.32);
          color: #fef3c7;
          font-size: 12.5px;
          line-height: 1.4;
        }
        .disq-card.is-picked,
        .disq-decade-tile.is-picked,
        .disq-country-pill.is-picked {
          border-color: rgba(251, 191, 36, 0.78) !important;
          box-shadow: 0 0 0 1px rgba(251, 191, 36, 0.45);
        }
        .disq-picked-pill {
          padding: 3px 8px;
          border-radius: 999px;
          background: #fbbf24;
          color: #0b0f19;
          font-size: 10.5px;
          font-weight: 850;
        }
        .disq-picked-mini {
          padding: 1px 6px;
          border-radius: 999px;
          background: #fbbf24;
          color: #0b0f19;
          font-size: 10.5px;
          font-weight: 850;
        }
        .disq-rockola-dock {
          position: fixed;
          left: 12px;
          right: 12px;
          bottom: 14px;
          z-index: 60;
          display: flex;
          justify-content: center;
          pointer-events: none;
        }
        .disq-rockola-dock-inner {
          pointer-events: auto;
          width: 100%;
          max-width: 980px;
          padding: 12px 14px;
          border-radius: 20px;
          background: rgba(10, 14, 24, 0.88);
          backdrop-filter: blur(22px);
          -webkit-backdrop-filter: blur(22px);
          border: 1px solid rgba(251, 191, 36, 0.38);
          box-shadow: 0 18px 46px rgba(0, 0, 0, 0.6);
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
        }
        .disq-rockola-tokens {
          flex: 1 1 320px;
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 6px;
          max-height: 78px;
          overflow-y: auto;
        }
        .disq-rockola-empty {
          font-size: 12.5px;
          color: rgba(226, 232, 240, 0.72);
        }
        .disq-rockola-chip {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 4px 8px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.08);
          border: 1px solid rgba(255, 255, 255, 0.22);
          font-size: 12px;
          font-weight: 650;
          color: #f8fafc;
        }
        .disq-chip-num {
          font-weight: 850;
        }
        .disq-chip-rm {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 16px;
          height: 16px;
          border-radius: 50%;
          border: none;
          background: rgba(255, 255, 255, 0.14);
          color: #f8fafc;
          cursor: pointer;
          padding: 0;
        }
        .disq-rockola-actions {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-shrink: 0;
        }
        .disq-rockola-clear {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 9px 12px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.08);
          color: #e2e8f0;
          font-size: 12.5px;
          font-weight: 650;
          cursor: pointer;
        }
        .disq-rockola-launch {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          padding: 10px 18px;
          border-radius: 999px;
          border: none;
          background: linear-gradient(135deg, #fbbf24 0%, #2dd4bf 100%);
          color: #0b0f19;
          font-size: 13px;
          font-weight: 850;
          cursor: pointer;
          box-shadow: 0 8px 24px rgba(251, 191, 36, 0.35);
        }
        .disq-rockola-launch:disabled {
          opacity: 0.45;
          cursor: not-allowed;
        }
        .disq-search-wrap input {
          width: 100%;
          border: none;
          outline: none;
          background: transparent;
          color: #ffffff;
          font-size: 14px;
        }
        .disq-toast {
          padding: 8px 14px;
          border-radius: 10px;
          background: rgba(239, 68, 68, 0.18);
          border: 1px solid rgba(248, 113, 113, 0.45);
          color: #fecaca;
          font-size: 13px;
        }
        .disq-section {
          display: flex;
          flex-direction: column;
          gap: 14px;
        }
        .disq-section-head {
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .disq-section-head h2 {
          margin: 0;
          font-size: 17px;
          font-weight: 750;
          letter-spacing: -0.01em;
        }
        .disq-moments-row {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
          gap: 10px;
        }
        .disq-moment-pill {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 11px 13px;
          border-radius: 16px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.06);
          backdrop-filter: blur(14px);
          color: #f8fafc;
          text-align: left;
          cursor: pointer;
          transition: transform 0.15s ease, background 0.15s ease, border-color 0.15s ease;
        }
        .disq-moment-pill:hover:not(:disabled) {
          transform: translateY(-1px);
          background: rgba(255, 255, 255, 0.11);
          border-color: rgba(255, 255, 255, 0.3);
        }
        .disq-moment-pill.is-picked {
          border-color: rgba(251, 191, 36, 0.8);
          box-shadow: 0 0 0 1px rgba(251, 191, 36, 0.45);
        }
        .disq-moment-emoji {
          font-size: 20px;
          line-height: 1;
          flex-shrink: 0;
        }
        .disq-moment-copy {
          flex: 1;
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .disq-moment-copy strong {
          font-size: 13.5px;
          font-weight: 750;
          color: #ffffff;
        }
        .disq-moment-copy span {
          font-size: 11px;
          color: rgba(226, 232, 240, 0.72);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .disq-experts-band {
          padding: 18px;
          border-radius: 20px;
          background: rgba(45, 212, 191, 0.05);
          border: 1px solid rgba(45, 212, 191, 0.22);
        }
        .disq-section-sub {
          margin: -6px 0 4px;
          font-size: 13px;
          color: rgba(203, 213, 225, 0.78);
        }
        .disq-grid-gold {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
          gap: 14px;
        }
        .disq-grid-cult {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
          gap: 12px;
        }
        .disq-card {
          position: relative;
          overflow: hidden;
          min-height: 156px;
          border-radius: 18px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: #0f172a;
          text-align: left;
          padding: 0;
          cursor: pointer;
          transition: transform 0.18s ease, border-color 0.18s ease;
        }
        .disq-card.is-compact {
          min-height: 132px;
        }
        .disq-card:hover:not(:disabled) {
          transform: translateY(-2px);
          border-color: rgba(255, 255, 255, 0.34);
        }
        .disq-card:disabled {
          opacity: 0.7;
          cursor: wait;
        }
        .disq-card-bg {
          position: absolute;
          inset: 0;
          background-size: cover;
          background-position: center;
          transform: scale(1.04);
          filter: brightness(0.65) saturate(1.15);
        }
        .disq-card-scrim {
          position: absolute;
          inset: 0;
          background: linear-gradient(180deg, rgba(6, 9, 18, 0.25) 0%, rgba(6, 9, 18, 0.88) 100%);
        }
        .disq-card-body {
          position: relative;
          z-index: 2;
          height: 100%;
          min-height: inherit;
          padding: 14px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          gap: 10px;
        }
        .disq-badge {
          align-self: flex-start;
          padding: 3px 8px;
          border-radius: 999px;
          background: rgba(6, 9, 18, 0.6);
          border: 1px solid rgba(255, 255, 255, 0.25);
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.06em;
        }
        .disq-card-foot {
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 10px;
        }
        .disq-card-foot strong {
          display: block;
          font-size: 15.5px;
          font-weight: 800;
          color: #ffffff;
          line-height: 1.2;
        }
        .disq-card-foot span {
          display: block;
          margin-top: 3px;
          font-size: 12px;
          color: rgba(226, 232, 240, 0.78);
          line-height: 1.3;
        }
        .disq-play-circle {
          width: 34px;
          height: 34px;
          border-radius: 50%;
          flex-shrink: 0;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 6px 18px rgba(0, 0, 0, 0.4);
        }
        .disq-decades-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(185px, 1fr));
          gap: 10px;
        }
        .disq-decade-tile {
          padding: 13px 14px;
          border-radius: 14px;
          border: 1px solid rgba(255, 255, 255, 0.12);
          background: rgba(255, 255, 255, 0.05);
          backdrop-filter: blur(12px);
          color: #f8fafc;
          text-align: left;
          cursor: pointer;
          display: flex;
          flex-direction: column;
          gap: 5px;
          transition: background 0.16s ease, border-color 0.16s ease;
        }
        .disq-decade-tile:hover:not(:disabled) {
          background: rgba(255, 255, 255, 0.1);
          border-color: rgba(255, 255, 255, 0.28);
        }
        .disq-decade-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
        }
        .disq-decade-top strong {
          font-size: 18px;
          font-weight: 850;
          letter-spacing: -0.02em;
        }
        .disq-decade-tile span {
          font-size: 11.5px;
          color: rgba(226, 232, 240, 0.72);
          line-height: 1.35;
        }
        .disq-countries-grid {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }
        .disq-country-pill {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          padding: 8px 13px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.06);
          color: #f8fafc;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          transition: background 0.15s ease, border-color 0.15s ease;
        }
        .disq-country-pill:hover:not(:disabled) {
          background: rgba(52, 211, 153, 0.18);
          border-color: rgba(52, 211, 153, 0.48);
        }
        .disq-flag {
          font-size: 15px;
          line-height: 1;
        }
        .disq-spotlight {
          margin-top: 20px;
          display: grid;
          grid-template-columns: minmax(220px, 320px) 1fr;
          gap: 18px;
          padding: 16px;
          border-radius: 22px;
          background: linear-gradient(135deg, rgba(15, 23, 42, 0.78), rgba(30, 41, 59, 0.56));
          border: 1px solid rgba(56, 189, 248, 0.34);
          backdrop-filter: blur(18px);
          -webkit-backdrop-filter: blur(18px);
          box-shadow: 0 22px 50px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.14);
          text-align: left;
        }
        @media (max-width: 720px) {
          .disq-spotlight {
            grid-template-columns: 1fr;
          }
        }
        .disq-spotlight-cover-wrap {
          position: relative;
          border-radius: 14px;
          overflow: hidden;
          aspect-ratio: 16 / 9;
          background: #0b1120;
          box-shadow: 0 10px 26px rgba(0, 0, 0, 0.45);
        }
        .disq-spotlight-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .disq-spotlight-tag {
          position: absolute;
          top: 9px;
          left: 9px;
          padding: 4px 9px;
          border-radius: 999px;
          background: rgba(6, 10, 20, 0.78);
          border: 1px solid rgba(56, 189, 248, 0.55);
          color: #7dd3fc;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.05em;
          backdrop-filter: blur(8px);
        }
        .disq-spotlight-info {
          display: flex;
          flex-direction: column;
          justify-content: center;
          gap: 7px;
          min-width: 0;
        }
        .disq-spotlight-meta {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
        }
        .disq-spotlight-meta span {
          padding: 2px 9px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.08);
          border: 1px solid rgba(255, 255, 255, 0.14);
          color: rgba(226, 232, 240, 0.88);
          font-size: 11px;
          font-weight: 600;
        }
        .disq-spotlight-title {
          margin: 0;
          font-size: clamp(18px, 2.3vw, 23px);
          font-weight: 850;
          color: #ffffff;
          line-height: 1.2;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
        .disq-spotlight-artist {
          font-size: 13px;
          font-weight: 600;
          color: #93c5fd;
        }
        .disq-spotlight-note {
          margin: 2px 0 0;
          font-size: 12.5px;
          line-height: 1.45;
          color: rgba(226, 232, 240, 0.84);
        }
        .disq-spotlight-actions {
          margin-top: 6px;
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
          align-items: center;
        }
        .disq-spotlight-play {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 10px 18px;
          border-radius: 999px;
          border: 0;
          background: linear-gradient(135deg, #38bdf8 0%, #34d399 100%);
          color: #08101c;
          font-size: 13.5px;
          font-weight: 800;
          cursor: pointer;
          box-shadow: 0 8px 24px rgba(56, 189, 248, 0.35);
          transition: transform 0.16s ease, filter 0.16s ease;
        }
        .disq-spotlight-play:hover:not(:disabled) {
          transform: translateY(-1px);
          filter: brightness(1.06);
        }
        .disq-spotlight-next {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 9px 14px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.18);
          background: rgba(255, 255, 255, 0.06);
          color: #e2e8f0;
          font-size: 12.5px;
          font-weight: 650;
          cursor: pointer;
          transition: background 0.15s ease, border-color 0.15s ease;
        }
        .disq-spotlight-next:hover {
          background: rgba(255, 255, 255, 0.14);
          border-color: rgba(255, 255, 255, 0.34);
        }
        .disq-moment-pill.is-now {
          border-color: rgba(251, 191, 36, 0.62);
          background: linear-gradient(135deg, rgba(251, 191, 36, 0.16), rgba(255, 255, 255, 0.06));
          box-shadow: 0 0 22px rgba(251, 191, 36, 0.16);
        }
        .disq-moment-now-tag {
          margin-left: 6px;
          padding: 1px 6px;
          border-radius: 999px;
          background: rgba(251, 191, 36, 0.24);
          color: #fde68a;
          font-style: normal;
          font-size: 9.5px;
          font-weight: 800;
          letter-spacing: 0.06em;
          vertical-align: middle;
        }
        .disq-card-top {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 8px;
        }
        .disq-fan {
          position: relative;
          width: 96px;
          height: 54px;
          flex-shrink: 0;
          pointer-events: none;
        }
        .disq-fan.is-sm {
          width: 82px;
          height: 46px;
        }
        .disq-fan-img {
          position: absolute;
          top: 2px;
          width: 56px;
          height: 42px;
          object-fit: cover;
          border-radius: 7px;
          border: 1.5px solid rgba(255, 255, 255, 0.34);
          box-shadow: 0 6px 14px rgba(0, 0, 0, 0.52);
          transition: transform 0.24s ease;
        }
        .disq-fan.is-sm .disq-fan-img {
          width: 48px;
          height: 36px;
        }
        .disq-fan-0 { right: 0; z-index: 3; transform: rotate(4deg); }
        .disq-fan-1 { right: 19px; z-index: 2; transform: rotate(-3deg) translateY(2px); }
        .disq-fan-2 { right: 36px; z-index: 1; transform: rotate(-9deg) translateY(5px); opacity: 0.88; }
        .disq-card:hover .disq-fan-0 { transform: rotate(7deg) translateY(-2px); }
        .disq-card:hover .disq-fan-1 { transform: rotate(-2deg) translateY(-1px); }
        .disq-card:hover .disq-fan-2 { transform: rotate(-12deg) translateY(3px); }
        .disq-spin {
          animation: disqSpin 0.9s linear infinite;
        }
        @keyframes disqSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}

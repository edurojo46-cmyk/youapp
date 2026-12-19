import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Disc3,
  Mic2,
  Music2,
  Play,
  Search,
  Sparkles,
  X
} from 'lucide-react';
import { supabaseAnonKey, supabaseUrl } from '../../lib/supabase';

export interface RokolaItemOption {
  id: string;
  kind: 'genre' | 'artist';
  code: string;
  themeKey: string;
  label: string;
  subtitle: string;
  accent?: 'cyan' | 'default';
  tone: string;
  glow: string;
  thumbVideoId: string;
}

export const ROKOLA_GENRES: RokolaItemOption[] = [
  { id: 'g-joyas', kind: 'genre', code: 'A0', themeKey: 'joyas ocultas', label: 'Joyas Ocultas', subtitle: 'Tesoro curado sin repeticiones', accent: 'cyan', tone: '#facc15', glow: 'rgba(250, 204, 21, 0.30)', thumbVideoId: 'kHPja5eLZdU' },
  { id: 'g-rock', kind: 'genre', code: 'A1', themeKey: 'rock nacional', label: 'Rock Nacional', subtitle: 'Clásicos & en español', tone: '#38bdf8', glow: 'rgba(56, 189, 248, 0.24)', thumbVideoId: 'kHPja5eLZdU' },
  { id: 'g-tango', kind: 'genre', code: 'A2', themeKey: 'tango', label: 'Tango', subtitle: 'Orquestas, voces & Piazzolla', tone: '#f43f5e', glow: 'rgba(244, 63, 94, 0.24)', thumbVideoId: '4CVPiNorbMo' },
  { id: 'g-folklore', kind: 'genre', code: 'A3', themeKey: 'folklore', label: 'Folklore', subtitle: 'Raíz argentina & latam', tone: '#f59e0b', glow: 'rgba(245, 158, 11, 0.22)', thumbVideoId: 'ed9n6WjB_Es' },
  { id: 'g-cumbia', kind: 'genre', code: 'A4', themeKey: 'cumbia', label: 'Cumbia', subtitle: 'Clásicos, santafesina & fiesta', tone: '#10b981', glow: 'rgba(16, 185, 129, 0.24)', thumbVideoId: 'wRbKBJg1QFU' },
  { id: 'g-salsa', kind: 'genre', code: 'B1', themeKey: 'salsa', label: 'Salsa', subtitle: 'Brava, Fania & clásica', tone: '#fb7185', glow: 'rgba(251, 113, 133, 0.24)', thumbVideoId: 'khB6DUHpR4o' },
  { id: 'g-bolero', kind: 'genre', code: 'B2', themeKey: 'bolero', label: 'Boleros', subtitle: 'Oro & románticos eternos', tone: '#fbbf24', glow: 'rgba(251, 191, 36, 0.22)', thumbVideoId: 'QQ5NplqmCrM' },
  { id: 'g-baladas', kind: 'genre', code: 'B3', themeKey: 'baladas', label: 'Baladas', subtitle: 'Inolvidables en español', tone: '#e879f9', glow: 'rgba(232, 121, 249, 0.22)', thumbVideoId: 'Z81hsLIY1sQ' },
  { id: 'g-jazz', kind: 'genre', code: 'B4', themeKey: 'jazz', label: 'Jazz', subtitle: 'Spiritual, UK & leyendas', tone: '#818cf8', glow: 'rgba(129, 140, 248, 0.24)', thumbVideoId: 'QUMuDWDVd20' },
  { id: 'g-blues', kind: 'genre', code: 'C1', themeKey: 'blues', label: 'Blues', subtitle: 'Guitarras & archivo puro', tone: '#60a5fa', glow: 'rgba(96, 165, 250, 0.24)', thumbVideoId: 'r7imYeuAfkg' },
  { id: 'g-soul', kind: 'genre', code: 'C2', themeKey: 'soul', label: 'Soul & Funk', subtitle: 'Rare soul, Motown & groove', tone: '#a855f7', glow: 'rgba(168, 85, 247, 0.24)', thumbVideoId: 'fOZ-MySzAac' },
  { id: 'g-bossa', kind: 'genre', code: 'C3', themeKey: 'bossa nova', label: 'Brasil & Bossa', subtitle: 'MPB, samba & Río', tone: '#34d399', glow: 'rgba(52, 211, 153, 0.24)', thumbVideoId: 'cxSzri346W0' },
  { id: 'g-reggae', kind: 'genre', code: 'C4', themeKey: 'reggae', label: 'Reggae & Dub', subtitle: 'Roots & Jamaica', tone: '#84cc16', glow: 'rgba(132, 204, 22, 0.22)', thumbVideoId: 'HNBCVM4KbUM' },
  { id: 'g-rock-clasico', kind: 'genre', code: 'D1', themeKey: 'rock clasico', label: 'Rock Clásico', subtitle: 'Queen, Floyd & leyendas', tone: '#f97316', glow: 'rgba(249, 115, 22, 0.24)', thumbVideoId: 'fJ9rUzIMcZQ' },
  { id: 'g-pop80s', kind: 'genre', code: 'D2', themeKey: 'pop 80s 90s', label: 'Pop 80s & 90s', subtitle: 'Himnos eternos & synth', tone: '#ec4899', glow: 'rgba(236, 72, 153, 0.24)', thumbVideoId: 'bnVUHWCynig' },
  { id: 'g-electronica', kind: 'genre', code: 'D3', themeKey: 'electronica', label: 'Electrónica', subtitle: 'House, Cercle & club', tone: '#06b6d4', glow: 'rgba(6, 182, 212, 0.24)', thumbVideoId: '1y6smkh6c-0' },
  { id: 'g-clasica', kind: 'genre', code: 'D4', themeKey: 'clasica', label: 'Clásica & Piano', subtitle: 'Bach, Satie & cine', tone: '#cbd5e1', glow: 'rgba(203, 213, 225, 0.22)', thumbVideoId: '1prweT95Mo0' },
  { id: 'g-vivo', kind: 'genre', code: 'E1', themeKey: 'sesiones en vivo', label: 'Sesiones en Vivo', subtitle: 'Tiny Desk, KEXP & Vevo', tone: '#fb923c', glow: 'rgba(251, 146, 60, 0.24)', thumbVideoId: 'F4neLJQC1_E' },
  { id: 'g-cuarteto', kind: 'genre', code: 'E2', themeKey: 'cuarteto', label: 'Cuarteto', subtitle: 'Córdoba, ritmo & fiesta', tone: '#facc15', glow: 'rgba(250, 204, 21, 0.24)', thumbVideoId: 'Mroued07Z2U' },
  { id: 'g-urbano', kind: 'genre', code: 'E3', themeKey: 'urbano', label: 'Urbano', subtitle: 'Latam & ritmo actual', tone: '#f472b6', glow: 'rgba(244, 114, 182, 0.24)', thumbVideoId: 'tbneQDc2H3I' },
  { id: 'g-ambient', kind: 'genre', code: 'E4', themeKey: 'ambient', label: 'Chill & Noche', subtitle: 'Downtempo & calma', tone: '#22d3ee', glow: 'rgba(34, 211, 238, 0.22)', thumbVideoId: 'oRIgjKn2v9s' },
  { id: 'g-estrenos', kind: 'genre', code: 'F1', themeKey: 'estrenos del mes', label: 'Estrenos del Mes', subtitle: 'Nuevos +700k vistas', accent: 'cyan', tone: '#38bdf8', glow: 'rgba(56, 189, 248, 0.32)', thumbVideoId: 'Upwv_9hJbAs' },
  { id: 'g-esp4', kind: 'genre', code: 'F2', themeKey: 'especialistas 4', label: 'Selección +700k', subtitle: 'Joyas de alto impacto', accent: 'cyan', tone: '#67e8f9', glow: 'rgba(103, 232, 249, 0.30)', thumbVideoId: 'HB9Y2LHIT24' }
];

// 1 artista reconocido e icónico por cada género de la Rokola
export const ROKOLA_ARTISTS: RokolaItemOption[] = [
  { id: 'a-spinetta', kind: 'artist', code: 'A1', themeKey: 'Luis Alberto Spinetta', label: 'Spinetta', subtitle: 'Rock Nacional', tone: '#38bdf8', glow: 'rgba(56, 189, 248, 0.24)', thumbVideoId: 'kHPja5eLZdU' },
  { id: 'a-piazzolla', kind: 'artist', code: 'A2', themeKey: 'Astor Piazzolla', label: 'Astor Piazzolla', subtitle: 'Tango', tone: '#f43f5e', glow: 'rgba(244, 63, 94, 0.24)', thumbVideoId: 'kdhTodxH7Gw' },
  { id: 'a-mercedes', kind: 'artist', code: 'A3', themeKey: 'Mercedes Sosa', label: 'Mercedes Sosa', subtitle: 'Folklore', tone: '#f59e0b', glow: 'rgba(245, 158, 11, 0.22)', thumbVideoId: '0khKL3tTOTs' },
  { id: 'a-palmeras', kind: 'artist', code: 'A4', themeKey: 'Los Palmeras', label: 'Los Palmeras', subtitle: 'Cumbia', tone: '#10b981', glow: 'rgba(16, 185, 129, 0.24)', thumbVideoId: 'PwGib4BMJyk' },
  { id: 'a-lavoe', kind: 'artist', code: 'B1', themeKey: 'Héctor Lavoe', label: 'Héctor Lavoe', subtitle: 'Salsa', tone: '#fb7185', glow: 'rgba(251, 113, 133, 0.24)', thumbVideoId: 'LXExea8k57M' },
  { id: 'a-luismiguel', kind: 'artist', code: 'B2', themeKey: 'Luis Miguel', label: 'Luis Miguel', subtitle: 'Boleros', tone: '#fbbf24', glow: 'rgba(251, 191, 36, 0.22)', thumbVideoId: 'yG7MPEQm1-w' },
  { id: 'a-afernandez', kind: 'artist', code: 'B3', themeKey: 'Alejandro Fernández', label: 'Alejandro Fernández', subtitle: 'Baladas', tone: '#e879f9', glow: 'rgba(232, 121, 249, 0.22)', thumbVideoId: 'Z81hsLIY1sQ' },
  { id: 'a-miles', kind: 'artist', code: 'B4', themeKey: 'Miles Davis', label: 'Miles Davis', subtitle: 'Jazz', tone: '#818cf8', glow: 'rgba(129, 140, 248, 0.24)', thumbVideoId: 'XFkzRNyygfk' },
  { id: 'a-bbking', kind: 'artist', code: 'C1', themeKey: 'B.B. King', label: 'B.B. King', subtitle: 'Blues', tone: '#60a5fa', glow: 'rgba(96, 165, 250, 0.24)', thumbVideoId: 'xVxCtt3s_1M' },
  { id: 'a-aretha', kind: 'artist', code: 'C2', themeKey: 'Aretha Franklin', label: 'Aretha Franklin', subtitle: 'Soul & Funk', tone: '#a855f7', glow: 'rgba(168, 85, 247, 0.24)', thumbVideoId: 'AM0MVuEmFGc' },
  { id: 'a-caetano', kind: 'artist', code: 'C3', themeKey: 'Caetano Veloso', label: 'Caetano Veloso', subtitle: 'Brasil & Bossa', tone: '#34d399', glow: 'rgba(52, 211, 153, 0.24)', thumbVideoId: 'sGC8g0DJ0_E' },
  { id: 'a-marley', kind: 'artist', code: 'C4', themeKey: 'Bob Marley', label: 'Bob Marley', subtitle: 'Reggae & Dub', tone: '#84cc16', glow: 'rgba(132, 204, 22, 0.22)', thumbVideoId: '69RdQFDuYPI' },
  { id: 'a-queen', kind: 'artist', code: 'D1', themeKey: 'Queen', label: 'Queen', subtitle: 'Rock Clásico', tone: '#f97316', glow: 'rgba(249, 115, 22, 0.24)', thumbVideoId: 'fJ9rUzIMcZQ' },
  { id: 'a-mj', kind: 'artist', code: 'D2', themeKey: 'Michael Jackson', label: 'Michael Jackson', subtitle: 'Pop 80s & 90s', tone: '#ec4899', glow: 'rgba(236, 72, 153, 0.24)', thumbVideoId: 'Zi_XLOBDo_Y' },
  { id: 'a-daftpunk', kind: 'artist', code: 'D3', themeKey: 'Daft Punk', label: 'Daft Punk', subtitle: 'Electrónica', tone: '#06b6d4', glow: 'rgba(6, 182, 212, 0.24)', thumbVideoId: 'FGBhQbmPwH8' },
  { id: 'a-yoyoma', kind: 'artist', code: 'D4', themeKey: 'Bach Yo-Yo Ma', label: 'Yo-Yo Ma · Bach', subtitle: 'Clásica & Piano', tone: '#cbd5e1', glow: 'rgba(203, 213, 225, 0.22)', thumbVideoId: '1prweT95Mo0' },
  { id: 'a-andersonpaak', kind: 'artist', code: 'E1', themeKey: 'Anderson .Paak Tiny Desk', label: 'Anderson .Paak', subtitle: 'Sesiones en Vivo', tone: '#fb923c', glow: 'rgba(251, 146, 60, 0.24)', thumbVideoId: 'ferZnZ0_rSM' },
  { id: 'a-lakonga', kind: 'artist', code: 'E2', themeKey: 'La Konga', label: 'La Konga', subtitle: 'Cuarteto', tone: '#facc15', glow: 'rgba(250, 204, 21, 0.24)', thumbVideoId: 'rrrSGplAgOs' },
  { id: 'a-karolg', kind: 'artist', code: 'E3', themeKey: 'Karol G', label: 'Karol G', subtitle: 'Urbano', tone: '#f472b6', glow: 'rgba(244, 114, 182, 0.24)', thumbVideoId: 'tbneQDc2H3I' },
  { id: 'a-sade', kind: 'artist', code: 'E4', themeKey: 'Sade', label: 'Sade', subtitle: 'Chill & Noche', tone: '#22d3ee', glow: 'rgba(34, 211, 238, 0.22)', thumbVideoId: '4TYv2PhG89A' },
  { id: 'a-dualipa', kind: 'artist', code: 'F1', themeKey: 'Dua Lipa', label: 'Dua Lipa', subtitle: 'Estrenos & Pop', accent: 'cyan', tone: '#38bdf8', glow: 'rgba(56, 189, 248, 0.32)', thumbVideoId: 'qod03PVTLqk' },
  { id: 'a-fleetwood', kind: 'artist', code: 'F2', themeKey: 'Fleetwood Mac', label: 'Fleetwood Mac', subtitle: 'Selección +700k', accent: 'cyan', tone: '#67e8f9', glow: 'rgba(103, 232, 249, 0.30)', thumbVideoId: 'Y3ywicffOj4' }
];

const CUSTOM_ARTISTS_STORAGE_KEY = 'youapp_rokola_custom_artists_v1';
const RECENT_MIXES_STORAGE_KEY = 'youapp_rokola_recent_mixes_v1';

interface RecentRokolaMix {
  key: string;
  label: string;
  items: RokolaItemOption[];
}

function loadRecentRokolaMixes(): RecentRokolaMix[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_MIXES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RecentRokolaMix[]).slice(0, 3) : [];
  } catch {
    return [];
  }
}

function saveRecentRokolaMix(items: RokolaItemOption[], prev: RecentRokolaMix[]): RecentRokolaMix[] {
  if (!items.length) return prev;
  const key = items.map((x) => `${x.kind}:${x.themeKey.toLowerCase()}`).join('|');
  const label = items.map((x) => x.label).join(' + ');
  const next: RecentRokolaMix[] = [
    { key, label, items },
    ...prev.filter((m) => m.key !== key)
  ].slice(0, 3);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(RECENT_MIXES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }
  return next;
}

function triggerHaptic(pattern: number | number[]): void {
  if (typeof navigator === 'undefined') return;
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // ignore unsupported browsers
  }
}

type CustomArtistSlotMap = Record<string, { label: string; themeKey: string; thumbVideoId: string }>;

function loadCustomArtistSlots(): CustomArtistSlotMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(CUSTOM_ARTISTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as CustomArtistSlotMap) : {};
  } catch {
    return {};
  }
}

function saveCustomArtistSlots(map: CustomArtistSlotMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CUSTOM_ARTISTS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function formatArtistLabel(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ''))
    .join(' ');
}

// Detecta qué casillero de género (a-spinetta, a-piazzolla, etc.) corresponde reemplazar al buscar un artista
function detectArtistSlotId(query: string, tags: string[]): string {
  const q = String(query || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  // Mapeo directo para referentes clásicos que a veces comparten múltiples tags
  if (/\b(gieco|charly|garcia|spinetta|soda|cerati|fito|paez|redondos|indio|solari|calamaro|sumo|divididos|renga|babasonicos|piojos|seru|sui generis|virus|abuelos|pappo|skay|pelotas|cadillacs|bersuit|rata blanca|decadentes|tipitos|ciro|patricio rey|almendra|pescado rabioso|invisible|vox dei|enanos verdes|mana|cafe tacvba|caifanes|heroes del silencio|los prisioneros|los tres|cuarteto de nos|la vela puerca|no te va gustar|ntvg)\b/.test(q)) {
    return 'a-spinetta'; // A1 Rock Nacional
  }
  if (/\b(gardel|piazzolla|pugliese|troilo|goyeneche|darienzo|di sarli|rivero|sosa|julio sosa|bajo fondo|gotan|tangos?)\b/.test(q) && !/\bmercedes sosa\b/.test(q)) {
    return 'a-piazzolla'; // A2 Tango
  }
  if (/\b(mercedes sosa|atahualpa|yupanqui|cafrune|chalchaleros|fronterizos|larralde|horacio guarany|soledad|abel pintos|jorge rojas|peteco|carabajal|raly|barrionuevo|luciano pereyra|chango spasiuk|tarrago ros|coplanacu|nocheros|manseros|nahuel pennisi)\b/.test(q)) {
    return 'a-mercedes'; // A3 Folklore
  }
  if (/\b(palmeras|leo mattioli|gilda|damas gratis|pablo lescano|delio valdez|angeles azules|rafaga|amar azul|nueva luna|karina|yerba brava|mala fama|celso pina|sonora dinamita|grupo red|antonio rios)\b/.test(q)) {
    return 'a-palmeras'; // A4 Cumbia
  }
  if (/\b(lavoe|ruben blades|celia cruz|willie colon|marc anthony|grupo niche|frankie ruiz|eddie santiago|gilberto santa rosa|oscar d leon|fania|el gran combo|jerry rivera|joe arroyo)\b/.test(q)) {
    return 'a-lavoe'; // B1 Salsa
  }
  if (/\b(luis miguel|armando manzanero|los panchos|jose jose|roberto carlos|julio iglesias|chavela|bolero|javier solis|agustin lara|pablo milanes|silvio rodriguez)\b/.test(q)) {
    return 'a-luismiguel'; // B2 Boleros
  }
  if (/\b(sandro|alejandro fernandez|montaner|ricardo arjona|chayanne|camilo sesto|nino bravo|raphael|juan gabriel|cristian castro|sin bandera|reik|camila|franco de vita|sergio dalma|pimpinela|diego torres)\b/.test(q)) {
    return 'a-afernandez'; // B3 Baladas
  }
  if (/\b(miles davis|coltrane|chet baker|bill evans|herbie hancock|nina simone|ella fitzgerald|louis armstrong|duke ellington|thelonious monk|charlie parker|dave brubeck|kamasi|badbadnotgood|pat metheny|keith jarrett)\b/.test(q)) {
    return 'a-miles'; // B4 Jazz
  }
  if (/\b(b\.?b\.?\s*king|stevie ray vaughan|muddy waters|eric clapton|jimi hendrix|gary clark|john lee hooker|albert king|freddie king|buddy guy|howlin wolf|robert johnson|gary moore|joe bonamassa|beth hart|etta james)\b/.test(q)) {
    return 'a-bbking'; // C1 Blues
  }
  if (/\b(aretha|marvin gaye|stevie wonder|otis redding|bill withers|al green|james brown|curtis mayfield|prince|michael jackson|amy winehouse|erykah badu|dangelo|leon bridges|khruangbin|anderson paak|earth wind|funkadelic)\b/.test(q)) {
    return 'a-aretha'; // C2 Soul & Funk
  }
  if (/\b(caetano|veloso|gilberto|jobim|elis regina|chico buarque|tim maia|jorge ben|gal costa|milton nascimento|djavan|marisa monte|seu jorge|roberto carlos|bossa|mpb)\b/.test(q)) {
    return 'a-caetano'; // C3 Brasil & Bossa
  }
  if (/\b(bob marley|marley|peter tosh|jimmy cliff|lee perry|king tubby|steel pulse|ub40|los pericos|gondwana|cultura profetica|dread mar|nonpalidece|cafres|reggae|dub)\b/.test(q)) {
    return 'a-marley'; // C4 Reggae & Dub
  }
  if (/\b(karol g|bad bunny|duki|bizarrap|bzrp|nicki nicole|tini|maria becerra|emilia|feid|rauw|j balvin|maluma|daddy yankee|ozuna|trueno|wos|milo j|tiago pzk|rosalia|quevedo|young miko)\b/.test(q)) {
    return 'a-karolg'; // D1 Urbano
  }
  if (/\b(sade|air|massive attack|portishead|bonobo|tycho|khruangbin|zero 7|thievery|nightmares on wax|morcheeba|nujabes|brian eno|ludovico einaudi|max richter)\b/.test(q)) {
    return 'a-sade'; // D2 Chill & Noche
  }

  // Detección por tags reales de Supabase youapp_index
  const lowTags = tags.map((t) => String(t).toLowerCase());
  const has = (...keys: string[]) => keys.some((k) => lowTags.includes(k));
  if (has('rock-nacional', 'latam-rock-es', 'rioplatense-culto')) return 'a-spinetta';
  if (has('tango', 'tango-culto', 'tango-piazzolla', 'latam-tango')) return 'a-piazzolla';
  if (has('folklore', 'folklore-culto', 'latam-folklore')) return 'a-mercedes';
  if (has('cumbia', 'latam-cumbia', 'cumbia-santafesina', 'cumbia-colombiana')) return 'a-palmeras';
  if (has('salsa', 'latam-salsa', 'fania-rare')) return 'a-lavoe';
  if (has('bolero', 'bolero-culto', 'latam-boleros')) return 'a-luismiguel';
  if (has('latam-baladas')) return 'a-afernandez';
  if (has('jazz', 'spiritual-jazz', 'uk-jazz', 'jazz-funk', 'ecm-records')) return 'a-miles';
  if (has('blues', 'blues-archivo')) return 'a-bbking';
  if (has('oro-soul', 'rare-soul', 'southern-soul', 'deep-funk', 'neo-soul', 'daptone')) return 'a-aretha';
  if (has('brasil-culto', 'bossa-nova', 'latam-brasil-mpb', 'top100-brasil')) return 'a-caetano';
  if (has('reggae', 'dub-reggae', 'top100-jamaica')) return 'a-marley';
  if (has('latam-urbano', 'urbano-oro', 'latam-trap', 'trap-argentino')) return 'a-karolg';
  if (has('downtempo', 'balearic', 'krautrock-ambient', 'clasica-intima')) return 'a-sade';
  if (has('estrenos-del-mes')) return 'a-dualipa';
  if (has('especialistas-4', 'exp-kexp', 'exp-tiny-desk')) return 'a-fleetwood';
  if (has('oro-argentina', 'top100-argentina')) return 'a-spinetta';
  return 'a-spinetta';
}

async function resolveArtistThumbnailAndSlot(
  query: string
): Promise<{ slotId: string; thumbVideoId: string } | null> {
  if (!supabaseUrl || !supabaseAnonKey) return null;
  const clean = String(query || '').trim();
  if (clean.length < 2) return null;
  const noAccents = clean.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const words = noAccents.split(/\s+/).filter((w) => w.length >= 3);
  const longestWord = words.sort((a, b) => b.length - a.length)[0] || noAccents;

  const tryQuery = async (pattern: string) => {
    const qs = new URLSearchParams({
      select: 'video_id,title,creator_name,tags,views',
      provider: 'eq.youtube',
      embeddable: 'eq.true',
      title: `ilike.*${pattern}*`,
      order: 'views.desc.nullslast',
      limit: '8'
    });
    const r = await fetch(`${supabaseUrl}/rest/v1/youapp_index?${qs.toString()}`, {
      headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${supabaseAnonKey}` },
      signal: AbortSignal.timeout(4500)
    });
    if (!r.ok) return [];
    const arr = await r.json();
    return Array.isArray(arr) ? arr : [];
  };

  try {
    let rows = await tryQuery(noAccents);
    if (rows.length === 0 && clean !== noAccents) rows = await tryQuery(clean);
    if (rows.length === 0 && longestWord !== noAccents) rows = await tryQuery(longestWord);
    if (rows.length === 0) return null;

    // Preferir un video cuyo canal o inicio del título sea del artista buscado (evitar solo "ft." / "con ...")
    const qLow = noAccents.toLowerCase();
    const ownRow =
      rows.find((r: any) => {
        const ch = String(r?.creator_name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const ti = String(r?.title || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        return ch.includes(qLow) || ti.startsWith(qLow) || ti.includes(`- ${qLow}`);
      }) || rows[0];

    const vid = String(ownRow?.video_id || '').trim();
    if (!vid) return null;
    const tags = Array.isArray(ownRow?.tags) ? ownRow.tags : [];
    return {
      slotId: detectArtistSlotId(clean, tags),
      thumbVideoId: vid
    };
  } catch {
    return null;
  }
}

// Sonido mecánico cálido de ficha/selector de rokola (Web Audio API · 0 KB · US$ 0)
let sharedAudioCtx: AudioContext | null = null;
function playRokolaSound(kind: 'tick' | 'select' | 'launch'): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtor =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    if (!sharedAudioCtx) sharedAudioCtx = new AudioCtor();
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => undefined);
    }
    const ctx = sharedAudioCtx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (kind === 'tick') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.032);
      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
      osc.start(now);
      osc.stop(now + 0.038);
      return;
    }

    if (kind === 'select') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(990, now + 0.07);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.start(now);
      osc.stop(now + 0.12);
      return;
    }

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(587.33, now);
    osc.frequency.setValueAtTime(880, now + 0.065);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.start(now);
    osc.stop(now + 0.23);
  } catch {
    // silencioso
  }
}

interface HomeRokolaDrawerProps {
  loading?: boolean;
  onLaunchSelection: (items: RokolaItemOption[]) => void;
  onSearchArtist?: (query: string) => void;
}

export const HomeRokolaDrawer: React.FC<HomeRokolaDrawerProps> = ({
  loading = false,
  onLaunchSelection,
  onSearchArtist
}) => {
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'genre' | 'artist'>('genre');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [artistQuery, setArtistQuery] = useState('');
  const [customArtists, setCustomArtists] = useState<CustomArtistSlotMap>(() => loadCustomArtistSlots());
  const [recentMixes, setRecentMixes] = useState<RecentRokolaMix[]>(() => loadRecentRokolaMixes());

  const dynamicArtists: RokolaItemOption[] = ROKOLA_ARTISTS.map((item) => {
    const custom = customArtists[item.id];
    if (!custom) return item;
    return {
      ...item,
      label: custom.label,
      themeKey: custom.themeKey,
      thumbVideoId: custom.thumbVideoId
    };
  });
  const allItems: RokolaItemOption[] = [...ROKOLA_GENRES, ...dynamicArtists];

  const sheetRef = useRef<HTMLElement | null>(null);
  const bodyScrollRef = useRef<HTMLDivElement | null>(null);

  // Arrastre 1:1 en GPU (0 re-renders por frame = 60/120fps nativo tipo Lark Player)
  const dragRef = useRef<{
    active: boolean;
    fromBody: boolean;
    startY: number;
    lastY: number;
    lastT: number;
    velocityY: number;
    closedOffsetPx: number;
    currentOffsetPx: number;
    moved: boolean;
  }>({
    active: false,
    fromBody: false,
    startY: 0,
    lastY: 0,
    lastT: 0,
    velocityY: 0,
    closedOffsetPx: 320,
    currentOffsetPx: 320,
    moved: false
  });
  const suppressClickRef = useRef(false);

  const BAR_PEEK_PX = 64;

  const getClosedOffsetPx = (): number => {
    const el = sheetRef.current;
    if (!el) return 320;
    return Math.max(120, el.offsetHeight - BAR_PEEK_PX);
  };

  const rafIdRef = useRef<number | null>(null);
  const pendingOffsetRef = useRef<number | null>(null);

  const applySheetTransform = (offsetPx: number, animate: boolean) => {
    const el = sheetRef.current;
    if (!el) return;
    if (animate) {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      pendingOffsetRef.current = null;
      el.style.transition = 'transform 0.16s cubic-bezier(0.2, 0.9, 0.25, 1)';
      el.style.transform = `translate3d(0, ${Math.round(offsetPx)}px, 0)`;
      return;
    }
    pendingOffsetRef.current = offsetPx;
    if (rafIdRef.current !== null) return;
    rafIdRef.current = window.requestAnimationFrame(() => {
      rafIdRef.current = null;
      const target = sheetRef.current;
      const px = pendingOffsetRef.current;
      if (!target || px === null) return;
      target.style.transition = 'none';
      target.style.transform = `translate3d(0, ${Math.round(px)}px, 0)`;
    });
  };

  useEffect(() => {
    const sync = () => {
      const closedPx = getClosedOffsetPx();
      dragRef.current.closedOffsetPx = closedPx;
      dragRef.current.currentOffsetPx = open ? 0 : closedPx;
      applySheetTransform(open ? 0 : closedPx, true);
    };
    sync();
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  const startDrag = (clientY: number, fromBody: boolean) => {
    const closedPx = getClosedOffsetPx();
    const startOffset = open ? 0 : closedPx;
    dragRef.current = {
      active: true,
      fromBody,
      startY: clientY,
      lastY: clientY,
      lastT: performance.now(),
      velocityY: 0,
      closedOffsetPx: closedPx,
      currentOffsetPx: startOffset,
      moved: false
    };
  };

  const moveDrag = (clientY: number) => {
    const d = dragRef.current;
    if (!d.active) return;
    const now = performance.now();
    const dt = Math.max(1, now - d.lastT);
    d.velocityY = (clientY - d.lastY) / dt;
    d.lastY = clientY;
    d.lastT = now;

    const deltaY = clientY - d.startY;
    if (d.fromBody && deltaY <= 0) return;
    if (Math.abs(deltaY) > 4) d.moved = true;

    const baseOffset = open ? 0 : d.closedOffsetPx;
    const nextOffset = Math.max(0, Math.min(d.closedOffsetPx, baseOffset + deltaY));
    d.currentOffsetPx = nextOffset;
    applySheetTransform(nextOffset, false);
  };

  const endDrag = () => {
    const d = dragRef.current;
    if (!d.active) return;
    d.active = false;
    if (!d.moved) return;

    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 260);

    let shouldOpen = open;
    if (d.velocityY <= -0.22) {
      shouldOpen = true;
    } else if (d.velocityY >= 0.22) {
      shouldOpen = false;
    } else if (!open) {
      shouldOpen = d.currentOffsetPx < d.closedOffsetPx * 0.82;
    } else {
      shouldOpen = d.currentOffsetPx < d.closedOffsetPx * 0.22;
    }

    if (shouldOpen !== open) {
      if (shouldOpen) playRokolaSound('tick');
      setOpen(shouldOpen);
    } else {
      applySheetTransform(open ? 0 : d.closedOffsetPx, true);
    }
  };

  const handleBarTouchStart = (e: React.TouchEvent) => {
    const y = e.touches[0]?.clientY;
    if (typeof y === 'number') startDrag(y, false);
  };

  const handleBarTouchMove = (e: React.TouchEvent) => {
    const y = e.touches[0]?.clientY;
    if (typeof y === 'number') moveDrag(y);
  };

  const handleBarTouchEnd = () => {
    endDrag();
  };

  const handleBarClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (!open) playRokolaSound('tick');
    setOpen((v) => !v);
  };

  const handleBodyTouchStart = (e: React.TouchEvent) => {
    if (!open) return;
    const el = bodyScrollRef.current;
    const y = e.touches[0]?.clientY;
    if (el && el.scrollTop <= 2 && typeof y === 'number') {
      startDrag(y, true);
    }
  };

  const handleBodyTouchMove = (e: React.TouchEvent) => {
    if (!dragRef.current.active || !dragRef.current.fromBody) return;
    const y = e.touches[0]?.clientY;
    if (typeof y === 'number') moveDrag(y);
  };

  // Mezcla activada por defecto: tocar 1, 2 o 3 fichas (géneros y/o artistas)
  const handleToggleItem = (item: RokolaItemOption) => {
    if (loading) return;
    playRokolaSound('select');
    triggerHaptic(10);
    setSelectedIds((prev) => {
      if (prev.includes(item.id)) {
        return prev.filter((id) => id !== item.id);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), item.id];
      }
      return [...prev, item.id];
    });
  };

  const selectedItems = selectedIds
    .map((id) => allItems.find((x) => x.id === id))
    .filter((x): x is RokolaItemOption => Boolean(x));

  const handleLaunchPicked = () => {
    if (loading || selectedItems.length === 0) return;
    playRokolaSound('launch');
    triggerHaptic([12, 24, 16]);
    const batch = [...selectedItems];
    setRecentMixes((prev) => saveRecentRokolaMix(batch, prev));
    setSelectedIds([]);
    setOpen(false);
    onLaunchSelection(batch);
  };

  const handleReplayRecentMix = (mix: RecentRokolaMix) => {
    if (loading || !mix.items?.length) return;
    playRokolaSound('launch');
    triggerHaptic([12, 24, 16]);
    setRecentMixes((prev) => saveRecentRokolaMix(mix.items, prev));
    setOpen(false);
    onLaunchSelection(mix.items);
  };

  const handleArtistSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = artistQuery.trim();
    if (!clean || loading) return;
    playRokolaSound('launch');
    setArtistQuery('');
    setOpen(false);

    // Actualizar automáticamente la carátula del género correspondiente en la pestaña Artistas
    void resolveArtistThumbnailAndSlot(clean).then((resolved) => {
      if (!resolved) return;
      const prettyLabel = formatArtistLabel(clean);
      setCustomArtists((prev) => {
        const next: CustomArtistSlotMap = {
          ...prev,
          [resolved.slotId]: {
            label: prettyLabel,
            themeKey: clean,
            thumbVideoId: resolved.thumbVideoId
          }
        };
        saveCustomArtistSlots(next);
        return next;
      });
    });

    onSearchArtist?.(clean);
  };

  const visibleItems = activeTab === 'genre' ? ROKOLA_GENRES : dynamicArtists;

  const drawerUi = (
    <>
      {open && (
        <div
          className="rokola-backdrop"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}

      <section
        ref={sheetRef}
        className={`rokola-dock-sheet ${open ? 'is-open' : ''}`}
        role={open ? 'dialog' : 'region'}
        aria-modal={open ? true : undefined}
        aria-label="Rokola musical"
      >
        <div className="rokola-panel">
        <button
          type="button"
          className="rokola-bar-head"
          onClick={handleBarClick}
          onTouchStart={handleBarTouchStart}
          onTouchMove={handleBarTouchMove}
          onTouchEnd={handleBarTouchEnd}
          aria-expanded={open}
          aria-label={open ? 'Cerrar Rokola' : 'Desplegar Rokola hacia arriba'}
        >
          <span className="rokola-bar-grip" aria-hidden="true" />
          <span className="rokola-bar-row">
            <span className="rokola-bar-center">
              <span className="rokola-mini-vinyl" aria-hidden="true">
                <span className="rokola-mini-vinyl-label" />
              </span>
              <span className="rokola-bar-title">ROKOLA</span>
              <span className="rokola-eq" aria-hidden="true">
                <span className="rokola-eq-bar b1" />
                <span className="rokola-eq-bar b2" />
                <span className="rokola-eq-bar b3" />
              </span>
            </span>
            <span className="rokola-bar-chevron" aria-hidden="true">
              {open ? <ChevronDown size={17} /> : <ChevronUp size={17} />}
            </span>
          </span>
        </button>

        <div
          ref={bodyScrollRef}
          className="rokola-body"
          aria-hidden={!open}
          onTouchStart={handleBodyTouchStart}
          onTouchMove={handleBodyTouchMove}
          onTouchEnd={handleBarTouchEnd}
        >
          {/* Barra superior: Buscador + Pestañas Géneros / Artistas */}
          <div className="rokola-toolbar">
            {onSearchArtist && (
              <form className="rokola-search-form" onSubmit={handleArtistSubmit}>
                <Search size={14} className="rokola-search-ic" aria-hidden="true" />
                <input
                  type="text"
                  className="rokola-search-input"
                  value={artistQuery}
                  onChange={(e) => setArtistQuery(e.target.value)}
                  placeholder="O escribí un artista (Charly, Sade, Piazzolla…)"
                  tabIndex={open ? 0 : -1}
                  disabled={loading}
                />
                {artistQuery.trim().length > 0 && (
                  <button
                    type="submit"
                    className="rokola-search-go"
                    aria-label="Armar onda con este artista"
                  >
                    <Play size={12} fill="currentColor" />
                  </button>
                )}
              </form>
            )}

            <div className="rokola-tool-actions" role="tablist" aria-label="Vista de Rokola">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'genre'}
                className={`rokola-tool-btn ${activeTab === 'genre' ? 'is-active' : ''}`}
                tabIndex={open ? 0 : -1}
                onClick={() => {
                  playRokolaSound('tick');
                  setActiveTab('genre');
                }}
              >
                <Music2 size={13} />
                <span>Géneros</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'artist'}
                className={`rokola-tool-btn ${activeTab === 'artist' ? 'is-active' : ''}`}
                tabIndex={open ? 0 : -1}
                onClick={() => {
                  playRokolaSound('tick');
                  setActiveTab('artist');
                }}
              >
                <Mic2 size={13} />
                <span>Artistas</span>
              </button>
            </div>
          </div>

          {recentMixes.length > 0 && (
            <div className="rokola-recent-row" aria-label="Tus últimas ondas de Rokola">
              {recentMixes.map((mix) => (
                <button
                  key={mix.key}
                  type="button"
                  className="rokola-recent-chip"
                  tabIndex={open ? 0 : -1}
                  disabled={loading}
                  onClick={() => handleReplayRecentMix(mix)}
                  title={`Volver a lanzar ${mix.label} (temas nuevos sin repetir)`}
                >
                  <span className="rokola-recent-dot" aria-hidden="true">↺</span>
                  <span>{mix.label}</span>
                </button>
              ))}
            </div>
          )}

          <div className="rokola-genre-grid">
            {visibleItems.map((item) => {
              const isCyan = item.accent === 'cyan';
              const isPicked = selectedIds.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  tabIndex={open ? 0 : -1}
                  className={[
                    'rokola-genre-card',
                    isCyan ? 'is-cyan' : '',
                    isPicked ? 'is-mix-picked' : ''
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  style={
                    {
                      '--rokola-tone': item.tone,
                      '--rokola-glow': item.glow
                    } as React.CSSProperties
                  }
                  disabled={loading}
                  onClick={() => handleToggleItem(item)}
                >
                  <img
                    src={`https://i.ytimg.com/vi/${item.thumbVideoId}/mqdefault.jpg`}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="rokola-card-thumb"
                    aria-hidden="true"
                  />
                  <span className="rokola-card-scrim" aria-hidden="true" />
                  <span className="rokola-card-vinyl" aria-hidden="true" />
                  <span className="rokola-card-top">
                    <span className="rokola-code-pill">{item.code}</span>
                    {isPicked && (
                      <span className="rokola-mix-check" aria-hidden="true">
                        <Check size={11} strokeWidth={3} />
                      </span>
                    )}
                    {!isPicked && isCyan && (
                      <Sparkles size={12} className="rokola-genre-spark" aria-hidden="true" />
                    )}
                  </span>
                  <span className="rokola-genre-name">{item.label}</span>
                  <span className="rokola-genre-sub">{item.subtitle}</span>
                </button>
              );
            })}
          </div>

          {/* Barra fija inferior para lanzar 1 ficha o la mezcla de hasta 3 fichas */}
          {selectedItems.length > 0 && (
            <div className="rokola-mix-footer">
              <div className="rokola-mix-footer-row">
                <button
                  type="button"
                  className="rokola-mix-clear-btn"
                  onClick={() => {
                    playRokolaSound('tick');
                    setSelectedIds([]);
                  }}
                  aria-label="Limpiar selección"
                  title="Limpiar selección"
                >
                  <X size={15} />
                </button>
                <button
                  type="button"
                  className="rokola-mix-launch-btn"
                  disabled={loading}
                  onClick={handleLaunchPicked}
                >
                  <Play size={14} fill="currentColor" />
                  <span className="rokola-mix-launch-text">
                    {selectedItems.length === 1
                      ? `Armar Onda · ${selectedItems[0].label}`
                      : `Mezclar (${selectedItems.length}/3): ${selectedItems.map((x) => x.label).join(' + ')}`}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
        </div>
      </section>

      <style>{`
        @keyframes rokolaVinylSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes rokolaEqPulse {
          0%, 100% { transform: scaleY(0.35); opacity: 0.6; }
          50% { transform: scaleY(1); opacity: 1; }
        }
        @media (prefers-reduced-motion: reduce) {
          .rokola-mini-vinyl, .rokola-eq-bar { animation: none !important; }
        }

        .rokola-backdrop {
          position: fixed;
          inset: 0;
          z-index: 998;
          background: linear-gradient(180deg, rgba(3, 7, 16, 0.04) 0%, rgba(3, 7, 16, 0.34) 100%);
        }

        .rokola-dock-sheet {
          position: fixed;
          left: 0;
          right: 0;
          bottom: 0;
          width: 100%;
          height: 68dvh;
          min-height: 430px;
          max-height: 640px;
          z-index: 999;
          display: flex;
          flex-direction: column;
          background: transparent;
          pointer-events: none;
          box-sizing: border-box;
          will-change: transform;
          transform: translate3d(0, calc(100% - 64px), 0);
        }
        .rokola-panel {
          position: relative;
          flex: 1;
          min-height: 0;
          width: 100%;
          display: flex;
          flex-direction: column;
          pointer-events: auto;
          border-radius: 50% 50% 0 0 / 28px 28px 0 0;
          border-top: 1.5px solid rgba(226, 232, 240, 0.52);
          background:
            radial-gradient(ellipse 52% 22px at 50% 0%, rgba(226, 232, 240, 0.2), transparent 100%),
            linear-gradient(180deg, rgba(12, 16, 28, 0.95) 0%, rgba(6, 9, 18, 0.98) 100%);
          box-shadow: 0 -8px 22px rgba(0, 0, 0, 0.48);
          padding-bottom: env(safe-area-inset-bottom, 0px);
          box-sizing: border-box;
          contain: layout paint style;
        }
        .rokola-dock-sheet.is-open .rokola-panel {
          border-top-color: rgba(241, 245, 249, 0.68);
          box-shadow: 0 -10px 26px rgba(0, 0, 0, 0.54);
        }

        .rokola-bar-head {
          position: relative;
          width: 100%;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 6px;
          padding: 9px 18px 11px;
          border: none;
          background: transparent;
          color: #f8fafc;
          cursor: pointer;
          touch-action: none;
          box-sizing: border-box;
        }
        .rokola-bar-grip {
          width: 36px;
          height: 3px;
          border-radius: 999px;
          background: rgba(226, 232, 240, 0.45);
        }
        .rokola-bar-row {
          position: relative;
          width: 100%;
          max-width: 820px;
          display: flex;
          align-items: center;
          justify-content: center;
          min-height: 34px;
        }
        .rokola-bar-center {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 11px;
        }
        .rokola-mini-vinyl {
          position: relative;
          width: 32px;
          height: 32px;
          border-radius: 999px;
          flex-shrink: 0;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background:
            repeating-radial-gradient(
              circle,
              #090b10 0px,
              #090b10 2px,
              rgba(255, 255, 255, 0.12) 2.5px,
              #090b10 3.5px
            );
          border: 1px solid rgba(226, 232, 240, 0.48);
          box-shadow: 0 2px 10px rgba(0, 0, 0, 0.55), inset 0 0 6px rgba(226, 232, 240, 0.18);
          animation: rokolaVinylSpin 8s linear infinite;
        }
        .rokola-mini-vinyl-label {
          width: 10px;
          height: 10px;
          border-radius: 999px;
          background: radial-gradient(circle, #090b10 0 1.8px, #e2e8f0 2.2px 5px);
          box-shadow: 0 0 6px rgba(226, 232, 240, 0.55);
        }
        .rokola-bar-title {
          font-size: 0.92rem;
          font-weight: 800;
          color: #ffffff;
          line-height: 1;
          letter-spacing: 0.2em;
        }
        .rokola-eq {
          display: inline-flex;
          align-items: flex-end;
          gap: 2.5px;
          height: 14px;
        }
        .rokola-eq-bar {
          width: 2.5px;
          height: 14px;
          border-radius: 999px;
          background: linear-gradient(180deg, #f8fafc 0%, #94a3b8 100%);
          transform-origin: bottom;
          animation: rokolaEqPulse 1.35s ease-in-out infinite;
        }
        .rokola-eq-bar.b1 { animation-delay: 0s; height: 10px; }
        .rokola-eq-bar.b2 { animation-delay: 0.28s; height: 14px; }
        .rokola-eq-bar.b3 { animation-delay: 0.56s; height: 9px; }
        .rokola-bar-chevron {
          position: absolute;
          right: 0;
          top: 50%;
          transform: translateY(-50%);
          width: 30px;
          height: 30px;
          border-radius: 999px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: rgba(226, 232, 240, 0.12);
          color: #e2e8f0;
          flex-shrink: 0;
        }

        .rokola-body {
          flex: 1;
          min-height: 0;
          width: 100%;
          overflow-y: auto;
          -webkit-overflow-scrolling: touch;
          overscroll-behavior: contain;
          border-top: 1px solid rgba(255, 255, 255, 0.08);
        }

        .rokola-toolbar {
          width: 100%;
          max-width: 820px;
          margin: 0 auto;
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 12px 16px 2px;
          box-sizing: border-box;
        }
        @media (max-width: 640px) {
          .rokola-toolbar {
            flex-direction: column;
            align-items: stretch;
            padding: 10px 14px 2px;
          }
        }
        .rokola-search-form {
          flex: 1;
          display: flex;
          align-items: center;
          gap: 8px;
          height: 38px;
          padding: 0 8px 0 12px;
          border-radius: 12px;
          border: 1px solid rgba(255, 255, 255, 0.12);
          background: rgba(255, 255, 255, 0.05);
        }
        .rokola-search-form:focus-within {
          border-color: rgba(56, 189, 248, 0.5);
          background: rgba(56, 189, 248, 0.08);
        }
        .rokola-search-ic {
          color: rgba(148, 163, 184, 0.8);
          flex-shrink: 0;
        }
        .rokola-search-input {
          flex: 1;
          min-width: 0;
          border: none;
          background: transparent;
          color: #f8fafc;
          font-size: 0.8rem;
          outline: none;
        }
        .rokola-search-input::placeholder {
          color: rgba(148, 163, 184, 0.65);
        }
        .rokola-search-go {
          width: 26px;
          height: 26px;
          border-radius: 8px;
          border: none;
          background: #38bdf8;
          color: #06101f;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
        }
        .rokola-tool-actions {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-shrink: 0;
        }
        .rokola-tool-btn {
          flex: 1;
          height: 38px;
          padding: 0 14px;
          border-radius: 12px;
          border: 1px solid rgba(255, 255, 255, 0.13);
          background: rgba(255, 255, 255, 0.06);
          color: #cbd5e1;
          font-size: 0.78rem;
          font-weight: 700;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          cursor: pointer;
          white-space: nowrap;
          transition: border-color 0.15s ease, background 0.15s ease, color 0.15s ease;
        }
        .rokola-tool-btn:hover:not(:disabled) {
          border-color: rgba(56, 189, 248, 0.45);
          background: rgba(56, 189, 248, 0.12);
          color: #ffffff;
        }
        .rokola-tool-btn.is-active {
          border-color: rgba(56, 189, 248, 0.78);
          background: rgba(56, 189, 248, 0.22);
          color: #ffffff;
        }

        .rokola-recent-row {
          width: 100%;
          max-width: 820px;
          margin: 0 auto;
          display: flex;
          align-items: center;
          gap: 7px;
          padding: 8px 16px 0;
          overflow-x: auto;
          scrollbar-width: none;
          box-sizing: border-box;
        }
        .rokola-recent-row::-webkit-scrollbar {
          display: none;
        }
        @media (max-width: 640px) {
          .rokola-recent-row {
            padding: 8px 14px 0;
          }
        }
        .rokola-recent-chip {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 5px 10px;
          border-radius: 999px;
          border: 1px solid rgba(251, 191, 36, 0.28);
          background: rgba(251, 191, 36, 0.08);
          color: #fef3c7;
          font-size: 0.72rem;
          font-weight: 600;
          white-space: nowrap;
          cursor: pointer;
          flex-shrink: 0;
          transition: border-color 0.15s ease, background 0.15s ease;
        }
        .rokola-recent-chip:hover:not(:disabled) {
          border-color: rgba(251, 191, 36, 0.62);
          background: rgba(251, 191, 36, 0.16);
        }
        .rokola-recent-dot {
          color: #fbbf24;
          font-weight: 800;
        }

        .rokola-genre-grid {
          width: 100%;
          max-width: 820px;
          margin: 0 auto;
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 9px;
          padding: 12px 16px 20px;
          box-sizing: border-box;
        }
        @media (max-width: 640px) {
          .rokola-genre-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 8px;
            padding: 10px 14px 18px;
          }
        }

        .rokola-genre-card {
          position: relative;
          overflow: hidden;
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          justify-content: center;
          gap: 3px;
          min-height: 76px;
          padding: 11px 13px;
          border-radius: 16px;
          border: 1px solid rgba(255, 255, 255, 0.12);
          background: linear-gradient(155deg, rgba(22, 30, 48, 0.88) 0%, rgba(10, 14, 24, 0.94) 100%);
          color: #f8fafc;
          text-align: left;
          cursor: pointer;
          box-shadow: 0 6px 18px rgba(0, 0, 0, 0.28);
          transition: transform 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease;
        }
        .rokola-card-thumb {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          object-fit: cover;
          object-position: center;
          opacity: 0.68;
          filter: saturate(1.18) contrast(1.06);
          transform: scale(1.03);
          pointer-events: none;
          transition: opacity 0.2s ease, transform 0.26s ease;
        }
        .rokola-genre-card:hover:not(:disabled) .rokola-card-thumb {
          opacity: 0.84;
          transform: scale(1.08);
        }
        .rokola-card-scrim {
          position: absolute;
          inset: 0;
          background:
            radial-gradient(circle at 92% 18%, var(--rokola-glow, rgba(56, 189, 248, 0.22)), transparent 60%),
            linear-gradient(100deg, rgba(7, 10, 18, 0.82) 10%, rgba(7, 10, 18, 0.44) 55%, rgba(7, 10, 18, 0.14) 100%);
          pointer-events: none;
        }
        .rokola-card-vinyl {
          position: absolute;
          right: -18px;
          bottom: -18px;
          width: 60px;
          height: 60px;
          border-radius: 999px;
          background:
            radial-gradient(circle, var(--rokola-tone, #38bdf8) 0 7px, #0b101d 7px 11px, transparent 11px),
            repeating-radial-gradient(circle, rgba(255, 255, 255, 0.14) 0 1px, rgba(10, 14, 24, 0.55) 1px 4px);
          opacity: 0.42;
          pointer-events: none;
          transition: transform 0.25s ease, opacity 0.2s ease;
        }
        .rokola-genre-card:hover:not(:disabled) .rokola-card-vinyl {
          transform: translate(-3px, -3px) rotate(35deg);
          opacity: 0.72;
        }
        .rokola-genre-card:hover:not(:disabled) {
          transform: translateY(-2px);
          border-color: var(--rokola-tone, #38bdf8);
          box-shadow: 0 10px 24px rgba(0, 0, 0, 0.4), 0 0 16px var(--rokola-glow, rgba(56, 189, 248, 0.24));
        }
        .rokola-genre-card:active:not(:disabled) {
          transform: scale(0.97);
        }
        .rokola-genre-card:disabled {
          opacity: 0.55;
          cursor: wait;
        }
        .rokola-genre-card.is-cyan {
          border-color: rgba(56, 189, 248, 0.36);
        }
        .rokola-genre-card.is-mix-picked {
          border-color: #38bdf8;
          box-shadow: 0 0 0 1px rgba(56, 189, 248, 0.65), 0 0 22px rgba(56, 189, 248, 0.38);
        }

        .rokola-card-top {
          position: relative;
          z-index: 1;
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 2px;
        }
        .rokola-code-pill {
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 0.64rem;
          font-weight: 800;
          letter-spacing: 0.08em;
          padding: 2px 6px;
          border-radius: 6px;
          background: rgba(6, 10, 18, 0.65);
          border: 1px solid rgba(255, 255, 255, 0.12);
          color: var(--rokola-tone, #7dd3fc);
        }
        .rokola-mix-check {
          width: 19px;
          height: 19px;
          border-radius: 999px;
          background: #38bdf8;
          color: #06101f;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }
        .rokola-genre-name {
          position: relative;
          z-index: 1;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          font-size: 0.87rem;
          font-weight: 800;
          color: #ffffff;
          line-height: 1.2;
          padding-right: 18px;
          text-shadow: 0 1px 8px rgba(0, 0, 0, 0.95);
        }
        .rokola-genre-spark {
          color: #38bdf8;
          flex-shrink: 0;
        }
        .rokola-genre-sub {
          position: relative;
          z-index: 1;
          font-size: 0.7rem;
          font-weight: 500;
          color: rgba(241, 245, 249, 0.88);
          line-height: 1.22;
          padding-right: 22px;
          text-shadow: 0 1px 6px rgba(0, 0, 0, 0.95);
        }

        .rokola-mix-footer {
          position: sticky;
          bottom: 0;
          z-index: 5;
          width: 100%;
          max-width: 820px;
          margin: 0 auto;
          padding: 10px 14px 14px;
          background: linear-gradient(180deg, rgba(6, 10, 20, 0) 0%, rgba(6, 10, 20, 0.96) 34%);
          box-sizing: border-box;
        }
        .rokola-mix-footer-row {
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .rokola-mix-clear-btn {
          width: 44px;
          height: 44px;
          border-radius: 14px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(15, 23, 42, 0.9);
          color: #e2e8f0;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
        }
        .rokola-mix-launch-btn {
          flex: 1;
          min-width: 0;
          height: 44px;
          padding: 0 16px;
          border-radius: 14px;
          border: 1px solid rgba(125, 211, 252, 0.6);
          background: linear-gradient(90deg, #0284c7, #38bdf8);
          color: #04101f;
          font-size: 0.84rem;
          font-weight: 800;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          cursor: pointer;
          box-shadow: 0 10px 26px rgba(56, 189, 248, 0.34);
        }
        .rokola-mix-launch-text {
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
      `}</style>
    </>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(drawerUi, document.body);
};

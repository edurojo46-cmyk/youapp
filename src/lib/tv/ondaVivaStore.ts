/**
 * YOUAPP — ONDA VIVA V1 (US$ 0)
 * "Creá tu señal. Lanzá una onda. Dejá que el mundo la haga crecer."
 *
 * - No copia ni modifica videos originales: guarda la cadena viva de aportes y el recorrido entre señales/ciudades.
 * - Convierte cualquier Onda Viva en una `CustomSignal` reproducible al instante en `/misenal1`.
 */

import type { CustomSignal, ScheduleBlock } from './signalTypes';

const STORAGE_KEY = 'youapp_ondas_vivas_v1';
const AMPLIFIED_KEY = 'youapp_ondas_amplified_v1';

export interface OndaContribution {
  id: string;
  videoId: string;
  videoTitle: string;
  city: string;
  signalName: string;
  authorName: string;
  note?: string;
  createdAt: string;
  isOrigin?: boolean;
}

export interface OndaVivaItem {
  id: string;
  title: string;
  question: string;
  originCity: string;
  originSignalName: string;
  creatorName: string;
  approvalMode: 'open' | 'curated';
  amplifiersCount: number;
  createdAt: string;
  contributions: OndaContribution[];
}

export function extractYoutubeId(raw: string): string | null {
  const s = String(raw || '').trim();
  if (!s) return null;
  if (/^[a-zA-Z0-9_-]{11}$/.test(s)) return s;
  const patterns = [
    /[?&]v=([a-zA-Z0-9_-]{11})/,
    /youtu\.be\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/live\/([a-zA-Z0-9_-]{11})/
  ];
  for (const re of patterns) {
    const m = s.match(re);
    if (m?.[1]) return m[1];
  }
  return null;
}

const STARTER_ONDAS: OndaVivaItem[] = [
  {
    id: 'onda-argentina-lugares',
    title: 'Los lugares más hermosos de Argentina',
    question: '¿Qué paisaje inolvidable de tu provincia sumarías a esta onda?',
    originCity: 'Buenos Aires',
    originSignalName: 'Señal Patagonia & Sur',
    creatorName: 'Eduardo',
    approvalMode: 'open',
    amplifiersCount: 14,
    createdAt: '2026-12-03T14:00:00Z',
    contributions: [
      {
        id: 'c-arg-1',
        videoId: 'LXb3EKWsInQ',
        videoTitle: 'Patagonia y glaciares en 4K · Apertura de la onda',
        city: 'Buenos Aires',
        signalName: 'Señal Patagonia & Sur',
        authorName: 'Eduardo',
        note: 'Arrancamos desde el sur argentino. ¿Qué suma tu provincia?',
        createdAt: '2026-12-03T14:00:00Z',
        isOrigin: true
      },
      {
        id: 'c-arg-2',
        videoId: 'aqz-KE-bpKQ',
        videoTitle: 'Sierras de Córdoba · Caminos de montaña y ríos',
        city: 'Córdoba',
        signalName: 'Repetidora Sierras Vivas',
        authorName: 'Martín',
        note: 'Desde Calamuchita sumamos nuestras sierras.',
        createdAt: '2026-12-03T18:30:00Z'
      },
      {
        id: 'c-arg-3',
        videoId: 'ScMzIvxBSi4',
        videoTitle: 'Cordillera de los Andes y viñedos de Mendoza',
        city: 'Mendoza',
        signalName: 'Repetidora Cuyo',
        authorName: 'Sofía',
        note: 'El atardecer en la cordillera no podía faltar.',
        createdAt: '2026-12-04T10:15:00Z'
      }
    ]
  },
  {
    id: 'onda-recitales-historia',
    title: 'Los recitales en vivo que nos marcaron',
    question: '¿Qué show en vivo volverías a ver hoy mismo?',
    originCity: 'Rosario',
    originSignalName: 'Señal Rock & Clásicos',
    creatorName: 'Comunidad Rock',
    approvalMode: 'open',
    amplifiersCount: 21,
    createdAt: '2026-12-02T20:00:00Z',
    contributions: [
      {
        id: 'c-rock-1',
        videoId: 'ktvTqknDobU',
        videoTitle: 'Clásico de estadio en vivo · Apertura musical',
        city: 'Rosario',
        signalName: 'Señal Rock & Clásicos',
        authorName: 'Lucas',
        note: 'Para subir el volumen y compartir qué recital te marcó.',
        createdAt: '2026-12-02T20:00:00Z',
        isOrigin: true
      },
      {
        id: 'c-rock-2',
        videoId: 'fJ9rUzIMcZQ',
        videoTitle: 'Queen — Bohemian Rhapsody (Clásico inmortal)',
        city: 'Buenos Aires',
        signalName: 'Repetidora Clásicos 80s',
        authorName: 'Laura',
        note: 'Imposible dejar afuera a Queen.',
        createdAt: '2026-12-03T12:00:00Z'
      }
    ]
  }
];

function readOndas(): OndaVivaItem[] {
  if (typeof window === 'undefined') return STARTER_ONDAS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(STARTER_ONDAS));
      return STARTER_ONDAS;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? (parsed as OndaVivaItem[]) : STARTER_ONDAS;
  } catch {
    return STARTER_ONDAS;
  }
}

function writeOndas(list: OndaVivaItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota
  }
}

export function listOndasVivas(): OndaVivaItem[] {
  return readOndas();
}

export function getAmplifiedOndaIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(AMPLIFIED_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function createOndaViva(input: {
  title: string;
  question: string;
  creatorName: string;
  city: string;
  signalName: string;
  videoInput: string;
  videoTitle: string;
  note?: string;
  approvalMode?: 'open' | 'curated';
}): { ok: true; onda: OndaVivaItem } | { ok: false; error: string } {
  const title = input.title.trim().slice(0, 90);
  const question = input.question.trim().slice(0, 140);
  const videoId = extractYoutubeId(input.videoInput);
  if (!title) return { ok: false, error: 'Escribí un título para tu Onda.' };
  if (!videoId) return { ok: false, error: 'Pegá un link o ID válido de YouTube (11 caracteres).' };

  const now = new Date().toISOString();
  const city = input.city.trim().slice(0, 40) || 'Argentina';
  const creatorName = input.creatorName.trim().slice(0, 40) || 'Creador YOUAPP';
  const signalName = input.signalName.trim().slice(0, 50) || `Señal ${city}`;
  const onda: OndaVivaItem = {
    id: `onda-${Date.now().toString(36)}`,
    title,
    question: question || '¿Qué video sumarías a esta onda?',
    originCity: city,
    originSignalName: signalName,
    creatorName,
    approvalMode: input.approvalMode === 'curated' ? 'curated' : 'open',
    amplifiersCount: 1,
    createdAt: now,
    contributions: [
      {
        id: `c-${Date.now().toString(36)}`,
        videoId,
        videoTitle: input.videoTitle.trim().slice(0, 100) || title,
        city,
        signalName,
        authorName: creatorName,
        note: input.note?.trim().slice(0, 140) || undefined,
        createdAt: now,
        isOrigin: true
      }
    ]
  };

  const next = [onda, ...readOndas()];
  writeOndas(next);
  return { ok: true, onda };
}

export function addOndaContribution(
  ondaId: string,
  input: {
    city: string;
    signalName: string;
    authorName: string;
    videoInput: string;
    videoTitle: string;
    note?: string;
  }
): { ok: true; ondas: OndaVivaItem[] } | { ok: false; error: string } {
  const videoId = extractYoutubeId(input.videoInput);
  if (!videoId) return { ok: false, error: 'Pegá un link o ID válido de YouTube.' };

  const list = readOndas();
  const idx = list.findIndex((o) => o.id === ondaId);
  if (idx < 0) return { ok: false, error: 'No encontramos esa Onda.' };

  const city = input.city.trim().slice(0, 40) || 'Argentina';
  const contrib: OndaContribution = {
    id: `c-${Date.now().toString(36)}`,
    videoId,
    videoTitle: input.videoTitle.trim().slice(0, 100) || `Aporte desde ${city}`,
    city,
    signalName: input.signalName.trim().slice(0, 50) || `Repetidora ${city}`,
    authorName: input.authorName.trim().slice(0, 40) || 'Colaborador',
    note: input.note?.trim().slice(0, 140) || undefined,
    createdAt: new Date().toISOString()
  };

  const updated = list.map((o) =>
    o.id === ondaId
      ? {
          ...o,
          amplifiersCount: o.amplifiersCount + 1,
          contributions: [...o.contributions, contrib]
        }
      : o
  );
  writeOndas(updated);
  return { ok: true, ondas: updated };
}

export function toggleAmplifyOnda(ondaId: string): {
  ondas: OndaVivaItem[];
  amplifiedIds: string[];
  nowAmplified: boolean;
} {
  const currentIds = getAmplifiedOndaIds();
  const already = currentIds.includes(ondaId);
  const nextIds = already ? currentIds.filter((id) => id !== ondaId) : [...currentIds, ondaId];
  try {
    localStorage.setItem(AMPLIFIED_KEY, JSON.stringify(nextIds));
  } catch {
    // ignore
  }
  const updated = readOndas().map((o) =>
    o.id === ondaId
      ? { ...o, amplifiersCount: Math.max(1, o.amplifiersCount + (already ? -1 : 1)) }
      : o
  );
  writeOndas(updated);
  return { ondas: updated, amplifiedIds: nextIds, nowAmplified: !already };
}

/**
 * Convierte una Onda Viva en una señal estándar reproducible en `/misenal1`
 * sin copiar ni alterar los videos originales.
 */
export function convertOndaToPlayableSignal(onda: OndaVivaItem): CustomSignal {
  let offset = 0;
  const schedule: ScheduleBlock[] = onda.contributions.map((c, idx) => {
    const durationSec = 300;
    const block: ScheduleBlock = {
      id: `onda-blk-${onda.id}-${c.id}`,
      position: idx,
      startOffsetSec: offset,
      durationSec,
      topic: `${c.city} · ${c.signalName}`,
      role: idx === 0 ? 'opening' : idx === onda.contributions.length - 1 ? 'closing' : 'discovery',
      contentItem: {
        id: c.videoId,
        provider: 'youtube',
        providerId: c.videoId,
        title: `${c.videoTitle} (${c.city})`,
        description: c.note || onda.question,
        thumbnailUrl: `https://i.ytimg.com/vi/${c.videoId}/hqdefault.jpg`,
        channelTitle: `${c.signalName} · por ${c.authorName}`,
        durationSec,
        sourceUrl: `https://www.youtube.com/watch?v=${c.videoId}`
      }
    };
    offset += durationSec;
    return block;
  });

  const cities = Array.from(new Set(onda.contributions.map((c) => c.city)));
  return {
    id: `onda-signal-${onda.id}`,
    name: `🌊 ${onda.title}`,
    description: `${onda.question} · Recorrido: ${cities.join(' → ')}`,
    visibility: 'public',
    createdAt: onda.createdAt,
    updatedAt: new Date().toISOString(),
    schedule,
    totalDurationSec: offset,
    theme: { accentColor: '#38bdf8' }
  } as CustomSignal;
}

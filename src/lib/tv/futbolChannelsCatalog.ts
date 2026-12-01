import type { CustomSignal, ScheduleBlock } from './types';

export interface FutbolOfficialChannel {
  id: string;
  tag: string;
  name: string;
  badge: string;
  accent: string;
  fallbackCatTag?: string;
}

export interface FutbolVideoRow {
  video_id: string;
  title: string;
  creator_name: string | null;
  thumbnail_url: string | null;
  duration_text: string | null;
  duration_seconds: number | null;
  tags: string[] | null;
}

export const FUTBOL_OFFICIAL_CHANNELS: FutbolOfficialChannel[] = [
  { id: 'tyc-sports', tag: 'ch-tyc-sports', name: 'TyC Sports', badge: 'ARGENTINA', accent: '#38bdf8', fallbackCatTag: 'futbol-argentino' },
  { id: 'espn', tag: 'ch-espn', name: 'ESPN Fútbol', badge: 'TV DEPORTIVA', accent: '#ef4444', fallbackCatTag: 'futbol-argentino' },
  { id: 'tnt-sports', tag: 'ch-tnt-sports', name: 'TNT Sports', badge: 'LIGA PRO', accent: '#f97316', fallbackCatTag: 'futbol-argentino' },
  { id: 'afa-seleccion', tag: 'ch-afa-seleccion', name: 'Selección Argentina', badge: 'CAMPEÓN DEL MUNDO', accent: '#60a5fa', fallbackCatTag: 'seleccion-mundiales' },
  { id: 'lpf', tag: 'ch-lpf', name: 'Liga Profesional', badge: 'OFICIAL LPF', accent: '#22c55e', fallbackCatTag: 'futbol-argentino' },
  { id: 'copa-argentina', tag: 'ch-copa-argentina', name: 'Copa Argentina', badge: 'COPA NACIONAL', accent: '#34d399', fallbackCatTag: 'futbol-argentino' },
  { id: 'conmebol', tag: 'ch-conmebol-libertadores', name: 'CONMEBOL Libertadores', badge: 'SUDAMÉRICA', accent: '#f59e0b', fallbackCatTag: 'libertadores-copas' },
  { id: 'fifa', tag: 'ch-fifa', name: 'FIFA Mundiales', badge: 'OFICIAL FIFA', accent: '#3b82f6', fallbackCatTag: 'seleccion-mundiales' },
  { id: 'laliga', tag: 'ch-laliga', name: 'LaLiga', badge: 'ESPAÑA', accent: '#fb7185', fallbackCatTag: 'futbol-europeo' },
  { id: 'serie-a', tag: 'ch-serie-a', name: 'Serie A', badge: 'ITALIA', accent: '#06b6d4', fallbackCatTag: 'futbol-europeo' },
  { id: 'river', tag: 'ch-river', name: 'River Plate', badge: 'CLUB OFICIAL', accent: '#e11d48', fallbackCatTag: 'futbol-argentino' },
  { id: 'boca', tag: 'ch-boca', name: 'Boca Juniors', badge: 'CLUB OFICIAL', accent: '#eab308', fallbackCatTag: 'futbol-argentino' },
  { id: 'racing', tag: 'ch-racing', name: 'Racing Club', badge: 'CLUB OFICIAL', accent: '#38bdf8', fallbackCatTag: 'futbol-argentino' },
  { id: 'independiente', tag: 'ch-independiente', name: 'Independiente', badge: 'CLUB OFICIAL', accent: '#dc2626', fallbackCatTag: 'futbol-argentino' },
  { id: 'real-madrid', tag: 'ch-real-madrid', name: 'Real Madrid', badge: 'EUROPA', accent: '#e2e8f0', fallbackCatTag: 'futbol-europeo' },
  { id: 'barcelona', tag: 'ch-barcelona', name: 'FC Barcelona', badge: 'EUROPA', accent: '#a855f7', fallbackCatTag: 'futbol-europeo' },
  { id: 'chiringuito', tag: 'ch-chiringuito', name: 'El Chiringuito', badge: 'DEBATE', accent: '#f43f5e', fallbackCatTag: 'debate-programas' },
  { id: 'azz', tag: 'ch-azz', name: 'AZZ Fútbol', badge: 'DEBATE ARG', accent: '#10b981', fallbackCatTag: 'debate-programas' },
  { id: 'dsports', tag: 'ch-dsports', name: 'DSports', badge: 'TV DEPORTIVA', accent: '#0ea5e9', fallbackCatTag: 'debate-programas' },
  { id: 'deportv', tag: 'ch-deportv', name: 'DeporTV', badge: 'ARGENTINA', accent: '#14b8a6', fallbackCatTag: 'futbol-argentino' }
];

export const FUTBOL_CATEGORY_FILTERS = [
  { id: 'all', label: 'Todo Fútbol', tag: null },
  { id: 'futbol-argentino', label: 'Fútbol Argentino', tag: 'futbol-argentino' },
  { id: 'seleccion-mundiales', label: 'Selección y Mundiales', tag: 'seleccion-mundiales' },
  { id: 'libertadores-copas', label: 'Libertadores y Copas', tag: 'libertadores-copas' },
  { id: 'futbol-europeo', label: 'Fútbol Europeo', tag: 'futbol-europeo' },
  { id: 'partidos-historicos', label: 'Partidos Históricos', tag: 'partidos-historicos' },
  { id: 'documentales-idolos', label: 'Documentales e Ídolos', tag: 'documentales-idolos' },
  { id: 'debate-programas', label: 'Debate y Programas', tag: 'debate-programas' }
] as const;

export function buildFutbolChannelSignal(
  signalId: string,
  signalName: string,
  subtitle: string,
  videos: FutbolVideoRow[]
): CustomSignal {
  let offset = 0;
  const schedule: ScheduleBlock[] = videos.slice(0, 30).map((v, idx) => {
    const dur = typeof v.duration_seconds === 'number' && v.duration_seconds > 60 ? v.duration_seconds : 600;
    const thumb = v.thumbnail_url || `https://i.ytimg.com/vi/${v.video_id}/hqdefault.jpg`;
    const blk: ScheduleBlock = {
      id: `fut-${signalId}-${v.video_id}-${idx}`,
      position: idx,
      startOffsetSec: offset,
      durationSec: dur,
      topic: signalName,
      role: idx === 0 ? 'anchor' : 'feature',
      generationReason: `Fútbol TV · ${signalName}`,
      contentItem: {
        id: v.video_id,
        providerId: v.video_id,
        type: 'video',
        provider: 'youtube',
        title: v.title,
        thumbnailUrl: thumb,
        thumbnail: thumb,
        videoUrl: `https://www.youtube.com/watch?v=${v.video_id}`,
        channelName: v.creator_name || signalName,
        channelTitle: v.creator_name || signalName,
        channelId: signalId,
        isLive: false,
        isVerified: true
      } as any
    };
    offset += dur;
    return blk;
  });

  const nowIso = new Date().toISOString();
  return {
    id: signalId,
    name: signalName,
    prompt: subtitle,
    mainTopic: `Fútbol TV · ${signalName}`,
    visibility: 'public',
    created_at: nowIso,
    updated_at: nowIso,
    schedule
  } as CustomSignal;
}

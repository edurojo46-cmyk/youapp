const STATION_EXTRAS_KEY = 'youapp_signal_station_extras_v1';

export type ArgentinaCityKey = 'cordoba' | 'caba' | 'rosario' | 'mendoza' | 'tucuman';

export const ARGENTINA_CITIES: Record<
  ArgentinaCityKey,
  { label: string; lat: number; lon: number; tz: string }
> = {
  cordoba: { label: 'Córdoba', lat: -31.4201, lon: -64.1888, tz: 'America/Argentina/Cordoba' },
  caba: { label: 'Buenos Aires', lat: -34.6037, lon: -58.3816, tz: 'America/Argentina/Buenos_Aires' },
  rosario: { label: 'Rosario', lat: -32.9442, lon: -60.6505, tz: 'America/Argentina/Cordoba' },
  mendoza: { label: 'Mendoza', lat: -32.8895, lon: -68.8458, tz: 'America/Argentina/Mendoza' },
  tucuman: { label: 'Tucumán', lat: -26.8083, lon: -65.2176, tz: 'America/Argentina/Tucuman' }
};

export interface SignalEditorialPost {
  id: string;
  title: string;
  subtitle?: string;
  body: string;
  authorName: string;
  createdAt: string;
}

export interface SignalAgendaItem {
  id: string;
  title: string;
  startsAt: string; // ISO datetime
  note?: string;
}

export interface SignalStationExtras {
  city: ArgentinaCityKey;
  editorials: SignalEditorialPost[];
  agenda: SignalAgendaItem[];
}

export interface DollarQuote {
  casa: string;
  nombre: string;
  compra: number;
  venta: number;
}

export interface ArgentinaLiveData {
  cityLabel: string;
  tempC: number | null;
  weatherLabel: string;
  dollars: DollarQuote[];
  fetchedAt: string;
}

function readAllExtras(): Record<string, SignalStationExtras> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STATION_EXTRAS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeAllExtras(map: Record<string, SignalStationExtras>): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STATION_EXTRAS_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

export function readSignalStationExtras(signalId: string): SignalStationExtras {
  const all = readAllExtras();
  const entry = all[signalId];
  return {
    city: entry?.city && ARGENTINA_CITIES[entry.city] ? entry.city : 'cordoba',
    editorials: Array.isArray(entry?.editorials) ? entry.editorials : [],
    agenda: Array.isArray(entry?.agenda) ? entry.agenda : []
  };
}

export function getPreferredUserCity(): ArgentinaCityKey {
  const all = readAllExtras();
  for (const entry of Object.values(all)) {
    if (entry?.city && ARGENTINA_CITIES[entry.city]) return entry.city;
  }
  return 'caba';
}

export function listUpcomingAgendaItems(): SignalAgendaItem[] {
  const all = readAllExtras();
  const todayIso = new Date().toISOString().slice(0, 10);
  const items: SignalAgendaItem[] = [];
  for (const entry of Object.values(all)) {
    if (!Array.isArray(entry?.agenda)) continue;
    for (const a of entry.agenda) {
      if (a && a.title && (!a.date || a.date >= todayIso)) {
        items.push(a);
      }
    }
  }
  return items.sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)).slice(0, 5);
}

export function setSignalCity(signalId: string, city: ArgentinaCityKey): SignalStationExtras {
  const all = readAllExtras();
  const cur = readSignalStationExtras(signalId);
  const next: SignalStationExtras = { ...cur, city };
  all[signalId] = next;
  writeAllExtras(all);
  return next;
}

export function addSignalEditorial(
  signalId: string,
  input: Omit<SignalEditorialPost, 'id' | 'createdAt'>
): SignalStationExtras {
  const all = readAllExtras();
  const cur = readSignalStationExtras(signalId);
  const post: SignalEditorialPost = {
    ...input,
    id: `ed-${Date.now().toString(36)}`,
    createdAt: new Date().toISOString()
  };
  const next: SignalStationExtras = {
    ...cur,
    editorials: [post, ...cur.editorials].slice(0, 30)
  };
  all[signalId] = next;
  writeAllExtras(all);
  return next;
}

export function deleteSignalEditorial(signalId: string, postId: string): SignalStationExtras {
  const all = readAllExtras();
  const cur = readSignalStationExtras(signalId);
  const next: SignalStationExtras = {
    ...cur,
    editorials: cur.editorials.filter((p) => p.id !== postId)
  };
  all[signalId] = next;
  writeAllExtras(all);
  return next;
}

export function addSignalAgendaItem(
  signalId: string,
  input: Omit<SignalAgendaItem, 'id'>
): SignalStationExtras {
  const all = readAllExtras();
  const cur = readSignalStationExtras(signalId);
  const item: SignalAgendaItem = {
    ...input,
    id: `ag-${Date.now().toString(36)}`
  };
  const nextAgenda = [...cur.agenda, item].sort(
    (a, b) => (Date.parse(a.startsAt) || 0) - (Date.parse(b.startsAt) || 0)
  );
  const next: SignalStationExtras = { ...cur, agenda: nextAgenda.slice(0, 30) };
  all[signalId] = next;
  writeAllExtras(all);
  return next;
}

export function deleteSignalAgendaItem(signalId: string, itemId: string): SignalStationExtras {
  const all = readAllExtras();
  const cur = readSignalStationExtras(signalId);
  const next: SignalStationExtras = {
    ...cur,
    agenda: cur.agenda.filter((a) => a.id !== itemId)
  };
  all[signalId] = next;
  writeAllExtras(all);
  return next;
}

export function downloadAgendaIcs(item: SignalAgendaItem, signalName: string): void {
  const start = new Date(item.startsAt);
  if (Number.isNaN(start.getTime())) return;
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//YOUAPP TV//Agenda Mi Senal//ES',
    'BEGIN:VEVENT',
    `UID:${item.id}@youapp.tv`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${item.title} · ${signalName}`,
    `DESCRIPTION:${(item.note || `Evento programado en ${signalName} (YOUAPP TV)`).replace(/\n/g, ' ')}`,
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${item.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'evento'}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function weatherCodeToSpanish(code?: number): string {
  if (code === undefined || code === null) return 'Actualizado';
  if (code === 0) return 'Despejado';
  if (code <= 3) return 'Parcialmente nublado';
  if (code === 45 || code === 48) return 'Neblina';
  if (code >= 51 && code <= 67) return 'Llovizna / Lluvia';
  if (code >= 71 && code <= 77) return 'Nieve';
  if (code >= 80 && code <= 82) return 'Chaparrones';
  if (code >= 95) return 'Tormenta';
  return 'Variable';
}

const LIVE_DATA_CACHE = new Map<string, { ts: number; data: ArgentinaLiveData }>();

export async function fetchArgentinaLiveData(
  cityKey: ArgentinaCityKey,
  force = false
): Promise<ArgentinaLiveData> {
  const cached = LIVE_DATA_CACHE.get(cityKey);
  if (!force && cached && Date.now() - cached.ts < 5 * 60 * 1000) {
    return cached.data;
  }
  const city = ARGENTINA_CITIES[cityKey] || ARGENTINA_CITIES.cordoba;
  let tempC: number | null = null;
  let weatherLabel = 'Sin dato';
  let dollars: DollarQuote[] = [];

  await Promise.all([
    fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}&current=temperature_2m,weather_code&timezone=${encodeURIComponent(
        city.tz
      )}`
    )
      .then((r) => r.json())
      .then((w) => {
        if (typeof w?.current?.temperature_2m === 'number') {
          tempC = Math.round(w.current.temperature_2m * 10) / 10;
          weatherLabel = weatherCodeToSpanish(w.current.weather_code);
        }
      })
      .catch(() => {}),
    fetch('https://dolarapi.com/v1/dolares')
      .then((r) => r.json())
      .then((list) => {
        if (Array.isArray(list)) {
          const wanted = ['oficial', 'blue', 'bolsa', 'contadoconliqui'];
          dollars = list
            .filter((x: any) => wanted.includes(String(x.casa || '').toLowerCase()))
            .map((x: any) => ({
              casa: x.casa,
              nombre: x.casa === 'bolsa' ? 'MEP' : x.casa === 'contadoconliqui' ? 'CCL' : x.nombre,
              compra: Number(x.compra || 0),
              venta: Number(x.venta || 0)
            }));
        }
      })
      .catch(() => {})
  ]);

  const data: ArgentinaLiveData = {
    cityLabel: city.label,
    tempC,
    weatherLabel,
    dollars,
    fetchedAt: new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })
  };
  LIVE_DATA_CACHE.set(cityKey, { ts: Date.now(), data });
  return data;
}

/**
 * Consulta en vivo el pronóstico real de hoy y mañana en Open-Meteo (100 % US$ 0, sin API key)
 * y devuelve una respuesta directa y hablable sobre lluvia, temperatura y estado del cielo.
 */
export async function fetchLiveWeatherVoiceAnswer(rawQuery: string): Promise<string> {
  const low = String(rawQuery || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  let cityKey: ArgentinaCityKey = getPreferredUserCity();
  if (/\bcordoba\b/.test(low)) cityKey = 'cordoba';
  else if (/\b(buenos aires|caba|capital)\b/.test(low)) cityKey = 'caba';
  else if (/\brosario\b/.test(low)) cityKey = 'rosario';
  else if (/\bmendoza\b/.test(low)) cityKey = 'mendoza';
  else if (/\btucuman\b/.test(low)) cityKey = 'tucuman';

  const city = ARGENTINA_CITIES[cityKey] || ARGENTINA_CITIES.caba;
  const isTomorrow = /\bmanana\b/.test(low);

  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}` +
      `&current=temperature_2m,weather_code,precipitation` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum` +
      `&forecast_days=2&timezone=${encodeURIComponent(city.tz)}`;

    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`open-meteo ${res.status}`);
    const w = await res.json();

    const dayIdx = isTomorrow ? 1 : 0;
    const dayWord = isTomorrow ? 'mañana' : 'hoy';
    const curTemp = typeof w?.current?.temperature_2m === 'number' ? Math.round(w.current.temperature_2m) : null;
    const maxT = typeof w?.daily?.temperature_2m_max?.[dayIdx] === 'number' ? Math.round(w.daily.temperature_2m_max[dayIdx]) : null;
    const minT = typeof w?.daily?.temperature_2m_min?.[dayIdx] === 'number' ? Math.round(w.daily.temperature_2m_min[dayIdx]) : null;
    const rainProb = Number(w?.daily?.precipitation_probability_max?.[dayIdx] ?? 0);
    const rainMm = Number(w?.daily?.precipitation_sum?.[dayIdx] ?? 0);
    const code = isTomorrow ? w?.daily?.weather_code?.[1] : w?.current?.weather_code ?? w?.daily?.weather_code?.[0];
    const sky = weatherCodeToSpanish(code).toLowerCase();

    const tempPart = isTomorrow
      ? maxT !== null && minT !== null
        ? `para mañana en ${city.label} se espera ${sky}, con mínima de ${minT} y máxima de ${maxT} grados.`
        : `para mañana en ${city.label} se espera ${sky}.`
      : curTemp !== null && maxT !== null && minT !== null
        ? `En ${city.label} ahora hace ${curTemp} grados (${sky}), con mínima de ${minT} y máxima de ${maxT}.`
        : `En ${city.label} el cielo está ${sky}.`;

    let rainPart = '';
    if (rainProb >= 60 || rainMm >= 2) {
      const mmTxt = rainMm >= 1 ? ` (alrededor de ${Math.round(rainMm)} milímetros)` : '';
      rainPart = ` Sí, está anunciada lluvia para ${dayWord}: hay ${rainProb} % de probabilidad${mmTxt}. Conviene llevar paraguas.`;
    } else if (rainProb >= 30 || rainMm > 0.2) {
      rainPart = ` Hay chance moderada de lluvia para ${dayWord} (${rainProb} % de probabilidad), así que no viene mal tener paraguas a mano.`;
    } else {
      rainPart = ` No está anunciada lluvia para ${dayWord} (solo ${rainProb} % de probabilidad).`;
    }

    return `${tempPart}${rainPart}`;
  } catch {
    return `No pude consultar el servicio meteorológico de ${city.label} en este instante. Probá de nuevo en unos segundos.`;
  }
}

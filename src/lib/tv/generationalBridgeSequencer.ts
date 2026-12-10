import { extractDailyTrackKeys } from './dailyServedMusicTracker';

export type BridgeGenerationKey = 'raices' | 'puente' | 'actual' | 'sintiempo';

export interface BridgeItemMeta {
  countryKey: string;
  countryFlag: string;
  countryLabel: string;
  decadeLabel: string;
  generation: BridgeGenerationKey;
  eraBadge: string;
  djReason: string;
}

const COUNTRY_META: Record<string, { flag: string; label: string }> = {
  argentina: { flag: '🇦🇷', label: 'Argentina' },
  brasil: { flag: '🇧🇷', label: 'Brasil' },
  brazil: { flag: '🇧🇷', label: 'Brasil' },
  uruguay: { flag: '🇺🇾', label: 'Uruguay' },
  chile: { flag: '🇨🇱', label: 'Chile' },
  colombia: { flag: '🇨🇴', label: 'Colombia' },
  peru: { flag: '🇵🇪', label: 'Perú' },
  mexico: { flag: '🇲🇽', label: 'México' },
  cuba: { flag: '🇨🇺', label: 'Cuba' },
  venezuela: { flag: '🇻🇪', label: 'Venezuela' },
  ecuador: { flag: '🇪🇨', label: 'Ecuador' },
  paraguay: { flag: '🇵🇾', label: 'Paraguay' },
  bolivia: { flag: '🇧🇴', label: 'Bolivia' },
  espana: { flag: '🇪🇸', label: 'España' },
  spain: { flag: '🇪🇸', label: 'España' },
  francia: { flag: '🇫🇷', label: 'Francia' },
  france: { flag: '🇫🇷', label: 'Francia' },
  italia: { flag: '🇮🇹', label: 'Italia' },
  italy: { flag: '🇮🇹', label: 'Italia' },
  uk: { flag: '🇬🇧', label: 'Reino Unido' },
  reino_unido: { flag: '🇬🇧', label: 'Reino Unido' },
  inglaterra: { flag: '🇬🇧', label: 'Reino Unido' },
  usa: { flag: '🇺🇸', label: 'EE.UU.' },
  eeuu: { flag: '🇺🇸', label: 'EE.UU.' },
  estados_unidos: { flag: '🇺🇸', label: 'EE.UU.' },
  canada: { flag: '🇨🇦', label: 'Canadá' },
  japon: { flag: '🇯🇵', label: 'Japón' },
  japan: { flag: '🇯🇵', label: 'Japón' },
  corea: { flag: '🇰🇷', label: 'Corea' },
  alemania: { flag: '🇩🇪', label: 'Alemania' },
  germany: { flag: '🇩🇪', label: 'Alemania' },
  jamaica: { flag: '🇯🇲', label: 'Jamaica' },
  portugal: { flag: '🇵🇹', label: 'Portugal' },
  nigeria: { flag: '🇳🇬', label: 'Nigeria' },
  irlanda: { flag: '🇮🇪', label: 'Irlanda' },
  suecia: { flag: '🇸🇪', label: 'Suecia' },
  australia: { flag: '🇦🇺', label: 'Australia' },
  africa: { flag: '🌍', label: 'África' },
  latam: { flag: '🌎', label: 'Latinoamérica' },
  europa: { flag: '🌍', label: 'Europa' },
  asia: { flag: '🌏', label: 'Asia' }
};

export function extractBridgeMetaFromRow(row: {
  title?: string;
  tags?: unknown;
}): BridgeItemMeta {
  const tags: string[] = Array.isArray(row?.tags) ? row.tags.map((t) => String(t)) : [];
  const title = String(row?.title || '');

  // 1. País
  let countryKey = 'global';
  let countryFlag = '🌍';
  let countryLabel = 'Mundo';
  const pTag = tags.find((t) => /^pais:[a-z0-9_-]+$/i.test(t));
  if (pTag) {
    const raw = pTag.slice(5).toLowerCase().trim();
    if (raw && raw !== 'global' && raw !== 'internacional') {
      const m = COUNTRY_META[raw];
      if (m) {
        countryKey = m.label.toLowerCase();
        countryFlag = m.flag;
        countryLabel = m.label;
      } else {
        countryKey = raw;
        countryLabel = raw.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
      }
    }
  }

  // 2. Década y generación
  let decadeNum: number | null = null;
  let decadeLabel = 'Sin tiempo';
  const dTag = tags.find((t) => /^decade-\d{4}s$/i.test(t));
  if (dTag) {
    const match = dTag.match(/(\d{4})/);
    if (match) {
      decadeNum = Number(match[1]);
      decadeLabel = decadeNum >= 2000 ? `${decadeNum}s` : `${String(decadeNum).slice(2)}s`;
    }
  } else {
    const ym = title.match(/\b(19[4-9]\d|20[0-2]\d)\b/);
    if (ym) {
      const y = Number(ym[1]);
      decadeNum = Math.floor(y / 10) * 10;
      decadeLabel = String(y);
    }
  }

  let generation: BridgeGenerationKey = 'sintiempo';
  if (decadeNum !== null) {
    if (decadeNum <= 1979) generation = 'raices';
    else if (decadeNum <= 1999) generation = 'puente';
    else generation = 'actual';
  }

  const eraBadge =
    generation === 'raices'
      ? `${countryFlag} ${decadeLabel} · Raíces`
      : generation === 'puente'
        ? `${countryFlag} ${decadeLabel} · Puente`
        : generation === 'actual'
          ? `${countryFlag} ${decadeLabel} · Actual`
          : `${countryFlag} 💎 Sin tiempo`;

  const cPrefix = countryKey !== 'global' ? `${countryFlag} ${countryLabel} · ` : '';
  const djReason =
    generation === 'raices'
      ? `🌉 ${cPrefix}${decadeLabel} · Raíces — Puente entre generaciones y países.`
      : generation === 'puente'
        ? `⚡ ${cPrefix}${decadeLabel} · Puente Clásico — Himno atemporal sin fronteras.`
        : generation === 'actual'
          ? `✨ ${cPrefix}${decadeLabel} · Generación Actual — En diálogo con los clásicos.`
          : `💎 ${cPrefix}Joya Sin Tiempo — Cruce sin fronteras para todas las edades.`;

  return {
    countryKey,
    countryFlag,
    countryLabel,
    decadeLabel,
    generation,
    eraBadge,
    djReason
  };
}

/**
 * Selecciona y secuencia hasta `targetLen` items de un pool respetando:
 * 1) 0 duplicados de videoId y de canción (extractDailyTrackKeys).
 * 2) Equilibrio entre las generaciones presentes en el pool (Puente → Actual → Raíces → Sin tiempo).
 * 3) Cruce real entre países (máx 2 por país cuando el pool tiene variedad, y nunca 2 seguidos del mismo país).
 * 4) 1 tema por canal/artista en primera pasada.
 * Si el pool es naturalmente de un solo país o una sola década (ej. Tango argentino o Cumbia santafesina),
 * se adapta sin recortar ni inventar nada.
 */
export function selectWithGenerationalCountryBridge<
  T extends {
    video_id?: string;
    provider_content_id?: string;
    videoId?: string;
    title?: string;
    creator_name?: string;
    tags?: unknown;
  }
>(
  pool: T[],
  targetLen: number,
  options?: {
    isMusic?: boolean;
  }
): Array<T & { _bridgeMeta: BridgeItemMeta }> {
  const isMusic = options?.isMusic !== false;
  const annotated = pool.map((item) => ({
    ...item,
    _bridgeMeta: extractBridgeMetaFromRow(item)
  }));

  const getVid = (item: T) =>
    String(item.provider_content_id || item.video_id || item.videoId || '').trim();

  if (!isMusic) {
    // En cine/documentales mantenemos 0 duplicados + diversidad de canal y país sin forzar generaciones musicales
    const chosen: Array<T & { _bridgeMeta: BridgeItemMeta }> = [];
    const seenVid = new Set<string>();
    const seenKeys = new Set<string>();
    const chCount = new Map<string, number>();
    for (const maxPerCh of [1, 2, 4]) {
      if (chosen.length >= targetLen) break;
      for (const item of annotated) {
        if (chosen.length >= targetLen) break;
        const vid = getVid(item);
        if (!vid || seenVid.has(vid)) continue;
        const keys = extractDailyTrackKeys(item.title || '');
        if (keys.some((k) => seenKeys.has(k))) continue;
        const ch = String(item.creator_name || '').toLowerCase().trim();
        const used = chCount.get(ch) || 0;
        if (ch && used >= maxPerCh) continue;
        seenVid.add(vid);
        for (const k of keys) seenKeys.add(k);
        if (ch) chCount.set(ch, used + 1);
        chosen.push(item);
      }
    }
    return chosen;
  }

  // Agrupar por generación y mezclar cada cubo
  const byGen: Record<BridgeGenerationKey, Array<T & { _bridgeMeta: BridgeItemMeta }>> = {
    puente: [],
    actual: [],
    raices: [],
    sintiempo: []
  };
  for (const item of annotated) {
    byGen[item._bridgeMeta.generation].push(item);
  }
  for (const k of Object.keys(byGen) as BridgeGenerationKey[]) {
    byGen[k].sort(() => Math.random() - 0.5);
  }

  const distinctCountriesInPool = new Set(
    annotated.filter((x) => x._bridgeMeta.countryKey !== 'global').map((x) => x._bridgeMeta.countryKey)
  ).size;
  const enforceCountryDiversity = distinctCountriesInPool >= 3;

  const seenVid = new Set<string>();
  const seenKeys = new Set<string>();
  const chCount = new Map<string, number>();
  const countryCount = new Map<string, number>();
  const pickedRaw: Array<T & { _bridgeMeta: BridgeItemMeta }> = [];

  const tryPickOne = (
    list: Array<T & { _bridgeMeta: BridgeItemMeta }>,
    maxPerChannel: number,
    maxPerCountry: number
  ): boolean => {
    for (const item of list) {
      const vid = getVid(item);
      if (!vid || seenVid.has(vid)) continue;
      const keys = extractDailyTrackKeys(item.title || '');
      if (keys.some((k) => seenKeys.has(k))) continue;
      const ch = String(item.creator_name || '').toLowerCase().trim();
      if (ch && (chCount.get(ch) || 0) >= maxPerChannel) continue;
      const cKey = item._bridgeMeta.countryKey;
      if (enforceCountryDiversity && cKey !== 'global' && (countryCount.get(cKey) || 0) >= maxPerCountry) {
        continue;
      }
      seenVid.add(vid);
      for (const k of keys) seenKeys.add(k);
      if (ch) chCount.set(ch, (chCount.get(ch) || 0) + 1);
      if (cKey !== 'global') countryCount.set(cKey, (countryCount.get(cKey) || 0) + 1);
      pickedRaw.push(item);
      return true;
    }
    return false;
  };

  const genOrder: BridgeGenerationKey[] = ['puente', 'actual', 'raices', 'sintiempo'];

  // Pasada 1: 1 tema por país y 1 por canal rotando generaciones (máximo cruce generacional + internacional)
  // Pasada 2: hasta 2 por país y 1 por canal
  // Pasada 3: relajar país/canal para completar exactamente targetLen
  const passes: Array<[number, number]> = [
    [1, 1],
    [1, 2],
    [2, 3],
    [4, 12]
  ];

  for (const [maxCh, maxCountry] of passes) {
    let progressed = true;
    while (pickedRaw.length < targetLen && progressed) {
      progressed = false;
      for (const gen of genOrder) {
        if (pickedRaw.length >= targetLen) break;
        if (tryPickOne(byGen[gen], maxCh, maxCountry)) {
          progressed = true;
        }
      }
    }
    if (pickedRaw.length >= targetLen) break;
  }

  return avoidConsecutiveSameCountry(pickedRaw);
}

/**
 * Reordenamiento suave que evita dos temas seguidos del mismo país (cuando hay variedad)
 * sin alterar la composición de la onda.
 */
export function avoidConsecutiveSameCountry<
  T extends { _bridgeMeta?: BridgeItemMeta; tags?: unknown; title?: string }
>(items: T[]): T[] {
  if (items.length <= 2) return items;
  const pending = [...items];
  const out: T[] = [];
  const getCountry = (it: T) =>
    it._bridgeMeta?.countryKey || extractBridgeMetaFromRow(it).countryKey;

  while (pending.length > 0) {
    const prevCountry = out.length > 0 ? getCountry(out[out.length - 1]) : '';
    const diffIdx =
      prevCountry && prevCountry !== 'global'
        ? pending.findIndex((it) => getCountry(it) !== prevCountry)
        : 0;
    const [next] = pending.splice(diffIdx >= 0 ? diffIdx : 0, 1);
    if (next) out.push(next);
  }
  return out;
}

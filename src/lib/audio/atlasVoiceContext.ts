/**
 * YOUAPP TV — ATLAS Voice Context & Conversational Anaphora Resolver (0 ms, US$ 0)
 *
 * Mantiene el estado vivo de lo que el usuario está escuchando/viendo entre Inicio y Mi Señal:
 * - Artista y tema actual, tema anterior, próximos temas en la grilla y última orden/género.
 * - Resuelve referencias naturales en 0 ms antes del enrutador:
 *   "poneme 3 más de este", "más de él", "mezclalo con tango", "el anterior estaba mejor",
 *   "igual que esto pero más tranquilo", "parecido a este".
 * - Detecta si ATLAS terminó haciendo una pregunta para reabrir el micrófono automáticamente.
 */

export interface AtlasLiveVoiceContext {
  activeTrackTitle: string;
  activeArtist: string;
  previousTrackTitle: string;
  previousArtist: string;
  activeSignalName: string;
  upcomingTitles: string[];
  lastTopic: string;
  lastOrder: string;
  updatedAt: number;
}

const CONTEXT_KEY = 'youapp_atlas_live_voice_ctx_v1';

const EMPTY_CTX: AtlasLiveVoiceContext = {
  activeTrackTitle: '',
  activeArtist: '',
  previousTrackTitle: '',
  previousArtist: '',
  activeSignalName: '',
  upcomingTitles: [],
  lastTopic: '',
  lastOrder: '',
  updatedAt: 0
};

function normEs(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extrae el artista más probable a partir de un título tipo
 * "León Gieco - Sólo le pido a Dios (En Vivo)" o del nombre del canal ("Soda Stereo - Topic").
 */
export function extractArtistFromMediaTitle(title?: string, channelName?: string): string {
  const cleanTitle = String(title || '').trim();
  const cleanChannel = String(channelName || '')
    .replace(/\s*-\s*topic$/i, '')
    .replace(/\b(official|oficial|vevo|music|tv|records|channel)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleanTitle) {
    const dashMatch = cleanTitle.match(/^([^—–\-|:]{2,42})\s*[—–\-|:]\s*\S+/);
    if (dashMatch) {
      const candidate = dashMatch[1]
        .replace(/\(.*?\)|\[.*?\]/g, '')
        .replace(/^\d+[\.\)\-\s]+/, '')
        .trim();
      if (
        candidate.length >= 2 &&
        candidate.length <= 40 &&
        !/^(video|audio|live|en vivo|hd|4k|official|tema|track)$/i.test(candidate)
      ) {
        return candidate;
      }
    }
  }

  if (cleanChannel.length >= 2 && cleanChannel.length <= 40) {
    return cleanChannel;
  }

  return '';
}

export function getAtlasVoiceContext(): AtlasLiveVoiceContext {
  if (typeof window === 'undefined') return { ...EMPTY_CTX };
  try {
    const raw = sessionStorage.getItem(CONTEXT_KEY);
    if (!raw) return { ...EMPTY_CTX };
    const parsed = JSON.parse(raw) as Partial<AtlasLiveVoiceContext>;
    return {
      ...EMPTY_CTX,
      ...parsed,
      upcomingTitles: Array.isArray(parsed.upcomingTitles)
        ? parsed.upcomingTitles.map(String).filter(Boolean).slice(0, 6)
        : []
    };
  } catch {
    return { ...EMPTY_CTX };
  }
}

export function updateAtlasVoiceContext(partial: Partial<AtlasLiveVoiceContext>): AtlasLiveVoiceContext {
  const prev = getAtlasVoiceContext();
  const next: AtlasLiveVoiceContext = {
    ...prev,
    ...partial,
    updatedAt: Date.now()
  };

  // Si cambió el tema activo, preservar automáticamente el anterior para "el anterior estaba mejor"
  if (
    partial.activeTrackTitle &&
    prev.activeTrackTitle &&
    normEs(partial.activeTrackTitle) !== normEs(prev.activeTrackTitle)
  ) {
    next.previousTrackTitle = prev.activeTrackTitle;
    if (prev.activeArtist) next.previousArtist = prev.activeArtist;
  }

  if (typeof window !== 'undefined') {
    try {
      sessionStorage.setItem(CONTEXT_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

export interface ResolvedContextualOrder {
  text: string;
  wasContextual: boolean;
  reason?: string;
}

/**
 * Reescribe frases cortas dependientes de contexto ("más de este", "mezclalo con jazz",
 * "el anterior estaba mejor", "igual pero más tranquilo") usando el estado vivo real.
 */
export function resolveContextualVoiceOrder(
  rawText: string,
  overrideCtx?: Partial<AtlasLiveVoiceContext>
): ResolvedContextualOrder {
  const original = String(rawText || '').trim();
  if (!original) return { text: '', wasContextual: false };

  const baseCtx = getAtlasVoiceContext();
  const ctx: AtlasLiveVoiceContext = { ...baseCtx, ...(overrideCtx || {}) };
  const low = normEs(original);

  const currentAnchor = ctx.activeArtist || ctx.lastTopic || extractArtistFromMediaTitle(ctx.activeTrackTitle);
  const previousAnchor = ctx.previousArtist || extractArtistFromMediaTitle(ctx.previousTrackTitle) || ctx.previousTrackTitle;

  // 1. "el anterior estaba mejor / volvé al anterior y dame más / más como el anterior"
  if (
    previousAnchor &&
    /\b(el\s+anterior\s+estaba\s+mejor|mas\s+(?:como|de)\s+el\s+anterior|mas\s+de\s+esa\s+onda\s+anterior|dame\s+mas\s+del\s+anterior)\b/.test(low)
  ) {
    return {
      text: `poneme ${previousAnchor}`,
      wasContextual: true,
      reason: `previous:${previousAnchor}`
    };
  }

  // 2. "dame/poneme/agregame [N] más de este / de él / de ella / de esta banda / de este artista"
  const moreOfThisMatch = low.match(
    /^(?:atlas\s+)?(poneme|ponme|pone|dame|tirame|agregame|agrega|sumame|suma|quiero)\s+(?:(\d+|un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\s+)?(?:temas?\s+|canciones?\s+|ondas?\s+)?(?:mas\s+)?(?:de\s+(?:este|esta|el|ella|ellos|esto|este\s+artista|esta\s+banda|este\s+grupo|este\s+cantante|esta\s+cantante|aca|el\s+que\s+suena)|del\s+mismo|de\s+la\s+misma)\b/
  );
  if (moreOfThisMatch && currentAnchor) {
    const verb = moreOfThisMatch[1] || 'poneme';
    const qty = moreOfThisMatch[2] ? `${moreOfThisMatch[2]} temas ` : '';
    return {
      text: `${verb} ${qty}de ${currentAnchor}`.replace(/\s+/g, ' ').trim(),
      wasContextual: true,
      reason: `more_of_current:${currentAnchor}`
    };
  }

  // 3. "más de este / más de él / más de esta banda" (sin verbo inicial)
  if (
    currentAnchor &&
    /^(?:mas|otro|otros|otra|otras)\s+(?:temas?\s+)?(?:de\s+(?:este|esta|el|ella|ellos|este\s+artista|esta\s+banda|este\s+cantante)|del\s+mismo|de\s+la\s+misma)\b/.test(low)
  ) {
    return {
      text: `poneme ${currentAnchor}`,
      wasContextual: true,
      reason: `more_of_current:${currentAnchor}`
    };
  }

  // 4. "mezclalo con <X> / sumale un poco de <X> / combinalo con <X>"
  const mixWithMatch = low.match(
    /^(?:ahora\s+)?(?:mezclalo|mezclala|mezcla\s+esto|combinalo|combinala|cruzalo|cruzala|sumale\s+un\s+poco\s+de|ponele\s+un\s+poco\s+de)\s+(?:con\s+)?(.{2,48})$/
  );
  if (mixWithMatch && currentAnchor) {
    const second = mixWithMatch[1].replace(/^(?:un\s+poco\s+de|algo\s+de)\s+/, '').trim();
    if (second) {
      return {
        text: `mezcla ${currentAnchor} y ${second}`,
        wasContextual: true,
        reason: `mix_with:${currentAnchor}+${second}`
      };
    }
  }

  // 5. "igual que esto pero <modificador> / como antes pero <modificador> / mismo estilo pero <modificador>"
  const sameButMatch = low.match(
    /^(?:igual(?:\s+que\s+esto|\s+a\s+esto)?|como\s+(?:antes|esto|ahora)|la\s+misma\s+onda|mismo\s+estilo|algo\s+asi)\s+pero\s+(.{2,55})$/
  );
  if (sameButMatch && currentAnchor) {
    const mod = sameButMatch[1].trim();
    return {
      text: `poneme ${currentAnchor} ${mod}`,
      wasContextual: true,
      reason: `pivot:${currentAnchor}+${mod}`
    };
  }

  // 6. "parecido a este / similar a este / en la onda de este"
  if (
    currentAnchor &&
    /\b(?:parecido|parecidos|similar|similares|del\s+estilo|en\s+la\s+onda)\s+(?:a\s+este|a\s+esta|a\s+esto|al\s+que\s+suena|de\s+este)\b/.test(low)
  ) {
    return {
      text: `poneme música parecida a ${currentAnchor}`,
      wasContextual: true,
      reason: `similar_to:${currentAnchor}`
    };
  }

  return { text: original, wasContextual: false };
}

/**
 * Devuelve true solo cuando ATLAS hizo una pregunta explícita esperando respuesta inmediata
 * (por ejemplo "¿A quién querés dedicárselo?" o "¿Querés que te lea la nota 2?").
 */
export function shouldAutoFollowUpAfterReply(replyText?: string): boolean {
  const clean = String(replyText || '').trim();
  if (!clean || !clean.endsWith('?')) return false;
  if (clean.length > 180) return false;
  return /\?$/.test(clean);
}

/**
 * ATLAS CATALOG HYGIENE & UNDERSTANDING DAEMON V1 (US$ 0 · 0 Cuota YT · 0 Cuota IA)
 *
 * Depura y enriquece `public.youapp_index` directamente en origen:
 *  1. Purifica tags contaminados heredados (rock/metal/Bollywood en `oro-soul`, rock en `tango`,
 *     cumbia/salsa en `bolero-culto`, pop en `uk-jazz`/`japan-jazz`, metal en `krautrock-ambient`).
 *  2. Limpia entidades HTML rotas (`&quot;`, `&#39;`, `&amp;`, `&apos;`) en títulos musicales.
 *  3. Genera fichas editoriales (`description`) para temas musicales populares (>= 500k vistas)
 *     que todavía no tienen resumen, para que ATLAS los entienda al secuenciar Ondas.
 *  4. Verifica `oEmbed` en un lote de temas sin verificar y marca `embeddable = false` en caídos.
 */

import fs from 'node:fs';

const envText = [
  fs.existsSync('.env') ? fs.readFileSync('.env', 'utf8') : '',
  fs.existsSync('.env.local') ? fs.readFileSync('.env.local', 'utf8') : ''
].join('\n');

const getEnv = (k) => {
  if (process.env[k]) return String(process.env[k]).trim();
  const m = envText.match(new RegExp(`^${k}=(.+)$`, 'm'));
  return m ? m[1].trim().replace(/^["']|["']$/g, '') : '';
};

const SUPABASE_URL = (getEnv('SUPABASE_URL') || getEnv('VITE_SUPABASE_URL')).replace(/\/+$/, '');
const SUPABASE_KEY = getEnv('SUPABASE_SERVICE_ROLE_KEY');

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('❌ Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const HEADERS = {
  apikey: SUPABASE_KEY,
  Authorization: `Bearer ${SUPABASE_KEY}`,
  'Content-Type': 'application/json',
  Accept: 'application/json'
};

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;|&#x27;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

async function patchRow(id, body) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/youapp_index?id=eq.${encodeURIComponent(String(id))}`, {
    method: 'PATCH',
    headers: { ...HEADERS, Prefer: 'return=minimal' },
    body: JSON.stringify(body)
  });
  return r.ok;
}

async function fetchRows(params) {
  const qs = new URLSearchParams(params);
  const r = await fetch(`${SUPABASE_URL}/rest/v1/youapp_index?${qs.toString()}`, {
    headers: HEADERS
  });
  if (!r.ok) return [];
  const data = await r.json();
  return Array.isArray(data) ? data : [];
}

// Reglas deterministas de purificación de tags contaminados
const TAG_PURITY_RULES = [
  {
    tag: 'oro-soul',
    badRe: /\b(metallica|guns\s*n['’]?\s*roses|red\s+hot\s+chili\s+peppers|ac\/dc|nirvana|iron\s+maiden|rammstein|godsmack|taylor\s+swift|maroon\s*5|coke\s+studio|arijit\s+singh|diljit\s+dosanjh|ranbir\s+kapoor|salman\s+khan|amitabh\s+bachchan|bollywood)\b/i,
    badTags: ['india-raga-funk']
  },
  {
    tag: 'tango',
    badRe: /\b(calamaro|cerati|soda\s+stereo|indio\s+solari|redondos|aut[eé]nticos\s+decadentes|la\s+resistencia|miquel\s+montoro|aitana|bizarrap|tini|duki)\b/i,
    badTags: ['rock-nacional', 'latam-rock-es', 'latam-trap']
  },
  {
    tag: 'bolero-culto',
    badRe: /\b([aá]ngeles\s+azules|marc\s+anthony|gilberto\s+santa\s+rosa|caf[eé]\s+tacvba|zo[eé]\s*-|damas\s+gratis|ke\s+personajes|la\s+konga)\b/i,
    badTags: ['latam-cumbia', 'latam-salsa', 'latam-rock-es']
  },
  {
    tag: 'uk-jazz',
    badRe: /\b(ed\s+sheeran|adele|elton\s+john|phil\s+collins|dua\s+lipa|arctic\s+monkeys|i\s+wanna\s+be\s+yours|coldplay|oasis)\b/i,
    badTags: []
  },
  {
    tag: 'japan-jazz',
    badRe: /\b(yoasobi|#musicchallenge|#musicsky|anime\s+op|opening|vocaloid)\b/i,
    badTags: []
  },
  {
    tag: 'krautrock-ambient',
    badRe: /\b(rammstein|godsmack|robin\s+schulz|sash!|mr\.?\s*probz|metallica|slipknot|system\s+of\s+a\s+down)\b/i,
    badTags: []
  }
];

function buildEditorialDescription(row) {
  const title = decodeHtmlEntities(row.title || '');
  const creator = decodeHtmlEntities(row.creator_name || 'Artista');
  const tags = Array.isArray(row.tags) ? row.tags.map((t) => String(t).toLowerCase()) : [];

  const genreLabel = tags.some((t) => t.includes('tango'))
    ? 'Tango'
    : tags.some((t) => t.includes('folklore'))
      ? 'Folklore'
      : tags.some((t) => t.includes('cumbia'))
        ? 'Cumbia'
        : tags.some((t) => t.includes('salsa') || t.includes('fania'))
          ? 'Salsa'
          : tags.some((t) => t.includes('bolero'))
            ? 'Bolero'
            : tags.some((t) => t.includes('balada'))
              ? 'Balada'
              : tags.some((t) => t.includes('jazz'))
                ? 'Jazz'
                : tags.some((t) => t.includes('blues'))
                  ? 'Blues'
                  : tags.some((t) => t.includes('soul') || t.includes('funk'))
                    ? 'Soul & Funk'
                    : tags.some((t) => t.includes('bossa') || t.includes('brasil'))
                      ? 'Música Brasileña & Bossa'
                      : tags.some((t) => t.includes('reggae') || t.includes('dub'))
                        ? 'Reggae & Dub'
                        : tags.some((t) => t.includes('rock'))
                          ? 'Rock'
                          : tags.some((t) => t.includes('urbano') || t.includes('trap'))
                            ? 'Urbano Latino'
                            : tags.some((t) => t.includes('clasica') || t.includes('piano'))
                              ? 'Clásica & Piano'
                              : 'Música Curada';

  const formatHint = /\b(live|en vivo|vivo|concert|concierto|session|kexp|tiny desk|unplugged|mtv)\b/i.test(title)
    ? 'Interpretación en vivo'
    : /\b(official|oficial|vevo|remaster)\b/i.test(`${title} ${creator}`)
      ? 'Edición oficial de estudio'
      : 'Grabación seleccionada';

  const views = Number(row.views || 0);
  const viewsHint =
    views >= 100_000_000
      ? `Clásico masivo (${Math.round(views / 1_000_000)}M vistas)`
      : views >= 1_000_000
        ? `Obra destacada (${(views / 1_000_000).toFixed(1)}M vistas)`
        : views >= 500_000
          ? `Selección verificada (${Math.round(views / 1000)}k vistas)`
          : 'Pieza de catálogo ATLAS';

  return `${genreLabel} · ${formatHint} de ${creator}. ${viewsHint}.`;
}

async function runPassAPurifyTags() {
  let cleaned = 0;
  for (const rule of TAG_PURITY_RULES) {
    const rows = await fetchRows({
      select: 'id,title,creator_name,tags',
      provider: 'eq.youtube',
      embeddable: 'eq.true',
      tags: `cs.{${rule.tag}}`,
      order: 'views.desc.nullslast',
      limit: '400'
    });
    const toFix = rows.filter((r) => {
      const hay = `${r.title || ''} ${r.creator_name || ''}`;
      const tags = Array.isArray(r.tags) ? r.tags.map((t) => String(t).toLowerCase()) : [];
      return rule.badRe.test(hay) || rule.badTags.some((bt) => tags.includes(bt));
    });
    for (let i = 0; i < toFix.length; i += 20) {
      const chunk = toFix.slice(i, i + 20);
      await Promise.all(
        chunk.map(async (r) => {
          const nextTags = (Array.isArray(r.tags) ? r.tags : []).filter((t) => String(t) !== rule.tag);
          const ok = await patchRow(r.id, { tags: nextTags });
          if (ok) cleaned++;
        })
      );
    }
    if (toFix.length > 0) {
      console.log(`  🧹 Tag "${rule.tag}": purificados ${toFix.length} intrusos`);
    }
  }
  return cleaned;
}

const ROKOLA_INDEXED_TAGS = [
  'rock-nacional',
  'latam-rock-es',
  'latam-tango',
  'folklore',
  'latam-cumbia',
  'latam-salsa',
  'bolero',
  'latam-baladas',
  'spiritual-jazz',
  'blues',
  'soul-oro',
  'bossa-nova',
  'dub-reggae',
  'urbano-oro',
  'downtempo'
];

async function runPassBAndCSummarizeAndHtml() {
  let summarized = 0;
  let htmlFixed = 0;
  let oembedOk = 0;
  let oembedDead = 0;
  const seenIds = new Set();

  for (const tag of ROKOLA_INDEXED_TAGS) {
    const rows = await fetchRows({
      select: 'id,video_id,title,creator_name,views,tags,description,source_verified',
      provider: 'eq.youtube',
      embeddable: 'eq.true',
      tags: `cs.{${tag}}`,
      order: 'views.desc.nullslast',
      limit: '250'
    });

    const needsWork = rows.filter((r) => {
      if (!r?.id || seenIds.has(r.id)) return false;
      seenIds.add(r.id);
      const hasHtml = /&(?:quot|#39|apos|#x27|amp|lt|gt);/i.test(String(r.title || ''));
      const missingDesc = !String(r.description || '').trim();
      const unverified = r.source_verified !== true;
      return hasHtml || missingDesc || unverified;
    });

    for (let i = 0; i < needsWork.length; i += 20) {
      const chunk = needsWork.slice(i, i + 20);
      await Promise.all(
        chunk.map(async (r) => {
          const cleanTitle = decodeHtmlEntities(r.title || '');
          const changedHtml = Boolean(cleanTitle && cleanTitle !== r.title);
          const missingDesc = !String(r.description || '').trim();
          const payload = {};

          if (changedHtml) payload.title = cleanTitle;
          if (missingDesc) {
            payload.description = buildEditorialDescription({ ...r, title: cleanTitle || r.title });
          }

          if (r.source_verified !== true && r.video_id) {
            try {
              const oe = await fetch(
                `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${r.video_id}&format=json`,
                { signal: AbortSignal.timeout(4500) }
              );
              if (oe.ok) {
                payload.source_verified = true;
                oembedOk++;
              } else if (oe.status === 401 || oe.status === 403 || oe.status === 404) {
                payload.embeddable = false;
                oembedDead++;
              }
            } catch {
              // timeout de red: no marcar como muerto
            }
          }

          if (Object.keys(payload).length > 0) {
            const ok = await patchRow(r.id, payload);
            if (ok) {
              if (missingDesc) summarized++;
              if (changedHtml) htmlFixed++;
            }
          }
        })
      );
    }
  }
  return { summarized, htmlFixed, okCount: oembedOk, deadCount: oembedDead };
}

async function main() {
  const t0 = Date.now();
  console.log('🧼 ATLAS Catalog Hygiene & Understanding V1 (US$ 0 · 0 YT · 0 IA)');
  const purified = await runPassAPurifyTags();
  const { summarized, htmlFixed, okCount, deadCount } = await runPassBAndCSummarizeAndHtml();
  const sec = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(
    `✨ COMPLETADO en ${sec}s | Tags purificados: ${purified} | Fichas generadas: ${summarized} | HTML limpiados: ${htmlFixed} | oEmbed OK: ${okCount} · Caídos marcados: ${deadCount}`
  );
}

main().catch((err) => {
  console.error('❌ Error en atlas-catalog-hygiene:', err);
  process.exit(1);
});

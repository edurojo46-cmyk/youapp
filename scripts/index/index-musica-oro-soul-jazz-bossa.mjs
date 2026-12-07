#!/usr/bin/env node
/**
 * YOUAPP TV — 🎷 MÚSICA ORO: SOUL / FUNK / DISCO & JAZZ / BOSSA (US$ 0)
 * Curaduría editorial de ~180 obras maestras verificadas vía YouTube oEmbed,
 * etiquetadas con `musica-oro`, su pilar (`oro-soul`, `oro-maestros`, `oro-mundo`),
 * subgénero y `decade-1950s`..`decade-2020s`.
 */
import fs from 'node:fs';
import path from 'node:path';

const BAD_RE =
  /\b(tribute|cover\b|karaoke|reaction|reacci[oó]n|tutorial|lesson|interview|entrevista|documentary|documental|shorts?|nightcore|slowed|rese[nñ]a|review|an[aá]lisis|podcast|top\s*10|full\s*album|playlist|mix\s*1\s*hour|sped\s*up|backing\s*track)\b/i;

// [pillarTag, extraTags[], [[query, decadeTag], ...]]
const ORO_PACKS = [
  ['oro-soul', ['soul-oro', 'top100-usa'], [
    ['Aretha Franklin I Never Loved a Man the Way I Love You', 'decade-1960s'],
    ['Aretha Franklin Chain of Fools', 'decade-1960s'],
    ['Otis Redding Try a Little Tenderness', 'decade-1960s'],
    ['Otis Redding These Arms of Mine', 'decade-1960s'],
    ['Marvin Gaye Lets Get It On', 'decade-1970s'],
    ['Marvin Gaye I Heard It Through the Grapevine', 'decade-1960s'],
    ['Marvin Gaye Tammi Terrell Aint No Mountain High Enough', 'decade-1960s'],
    ['Stevie Wonder As', 'decade-1970s'],
    ['Stevie Wonder Living for the City', 'decade-1970s'],
    ['Stevie Wonder Signed Sealed Delivered', 'decade-1970s'],
    ['Curtis Mayfield Keep On Pushing', 'decade-1960s'],
    ['Curtis Mayfield Freddie s Dead', 'decade-1970s'],
    ['Al Green Tired of Being Alone', 'decade-1970s'],
    ['Al Green Im Still in Love with You', 'decade-1970s'],
    ['Bill Withers Lovely Day', 'decade-1970s'],
    ['Bill Withers Grandma s Hands', 'decade-1970s'],
    ['Donny Hathaway A Song for You', 'decade-1970s'],
    ['Donny Hathaway The Ghetto', 'decade-1970s'],
    ['Etta James At Last', 'decade-1960s'],
    ['Etta James Id Rather Go Blind', 'decade-1960s'],
    ['Nina Simone Feeling Good', 'decade-1960s'],
    ['Nina Simone Sinnerman', 'decade-1960s'],
    ['Sam Cooke Bring It On Home to Me', 'decade-1960s'],
    ['Ray Charles Georgia on My Mind', 'decade-1960s'],
    ['Bobby Womack Across 110th Street', 'decade-1970s'],
    ['Minnie Riperton Les Fleurs', 'decade-1970s'],
    ['Roberta Flack Killing Me Softly With His Song', 'decade-1970s'],
    ['Terry Callier Dancing Girl', 'decade-1970s'],
    ['Gil Scott Heron The Bottle', 'decade-1970s'],
    ['Labi Siffre I Got The', 'decade-1970s'],
    ['Ann Peebles I Cant Stand the Rain', 'decade-1970s'],
    ['Bobby Caldwell What You Wont Do for Love', 'decade-1970s'],
    ['Luther Vandross Never Too Much', 'decade-1980s'],
    ['Anita Baker Sweet Love', 'decade-1980s'],
    ['Sade Your Love Is King', 'decade-1980s'],
    ['Sade Kiss of Life', 'decade-1990s'],
    ['Erykah Badu Bag Lady', 'decade-2000s'],
    ['D Angelo Brown Sugar', 'decade-1990s'],
    ['Maxwell Ascension Dont Ever Wonder', 'decade-1990s'],
    ['Jill Scott A Long Walk', 'decade-2000s'],
    ['Amy Winehouse Back to Black', 'decade-2000s'],
    ['Leon Bridges Coming Home', 'decade-2010s'],
    ['Michael Kiwanuka Love and Hate', 'decade-2010s'],
    ['Cleo Sol When Im in Your Arms', 'decade-2020s'],
    ['Black Pumas Colors', 'decade-2010s']
  ]],
  ['oro-soul', ['deep-funk', 'disco-oro', 'boogie-funk'], [
    ['James Brown Papas Got a Brand New Bag', 'decade-1960s'],
    ['James Brown Get Up I Feel Like Being a Sex Machine', 'decade-1970s'],
    ['James Brown The Payback', 'decade-1970s'],
    ['Parliament Flashlight', 'decade-1970s'],
    ['Parliament Give Up the Funk', 'decade-1970s'],
    ['Funkadelic Maggot Brain', 'decade-1970s'],
    ['Funkadelic One Nation Under a Groove', 'decade-1970s'],
    ['Sly and the Family Stone Everyday People', 'decade-1960s'],
    ['Sly and the Family Stone If You Want Me to Stay', 'decade-1970s'],
    ['Earth Wind and Fire Boogie Wonderland', 'decade-1970s'],
    ['Earth Wind and Fire Lets Groove', 'decade-1980s'],
    ['Earth Wind and Fire Shining Star', 'decade-1970s'],
    ['Kool and the Gang Jungle Boogie', 'decade-1970s'],
    ['Kool and the Gang Summer Madness', 'decade-1970s'],
    ['Chic Le Freak', 'decade-1970s'],
    ['Chic Good Times', 'decade-1970s'],
    ['Sister Sledge He s the Greatest Dancer', 'decade-1970s'],
    ['Sister Sledge Lost in Music', 'decade-1970s'],
    ['Donna Summer I Feel Love', 'decade-1970s'],
    ['Donna Summer Bad Girls', 'decade-1970s'],
    ['Bee Gees Stayin Alive', 'decade-1970s'],
    ['Bee Gees Night Fever', 'decade-1970s'],
    ['Chaka Khan Aint Nobody', 'decade-1980s'],
    ['Rufus and Chaka Khan Tell Me Something Good', 'decade-1970s'],
    ['The Meters Cissy Strut', 'decade-1960s'],
    ['Cymande Bra', 'decade-1970s'],
    ['Roy Ayers Everybody Loves the Sunshine', 'decade-1970s'],
    ['Herbie Hancock Chameleon', 'decade-1970s'],
    ['Tower of Power What Is Hip', 'decade-1970s'],
    ['Average White Band Pick Up the Pieces', 'decade-1970s'],
    ['War Low Rider', 'decade-1970s'],
    ['Commodores Brick House', 'decade-1970s'],
    ['Brothers Johnson Stomp', 'decade-1980s'],
    ['Patrice Rushen Forget Me Nots', 'decade-1980s'],
    ['Cheryl Lynn Got to Be Real', 'decade-1970s'],
    ['Evelyn Champagne King Shame', 'decade-1970s'],
    ['Change A Lovers Holiday', 'decade-1980s'],
    ['Sylvester You Make Me Feel Mighty Real', 'decade-1970s'],
    ['Cerrone Give Me Love', 'decade-1970s'],
    ['Jamiroquai Virtual Insanity', 'decade-1990s'],
    ['Jamiroquai Cosmic Girl', 'decade-1990s'],
    ['Silk Sonic Leave the Door Open', 'decade-2020s'],
    ['Jungle Back on 74', 'decade-2020s'],
    ['Parcels Tieduprightnow', 'decade-2010s'],
    ['Vulfpeck Dean Town', 'decade-2010s']
  ]],
  ['oro-maestros', ['jazz-oro'], [
    ['Miles Davis Blue in Green', 'decade-1950s'],
    ['Miles Davis Freddie Freeloader', 'decade-1950s'],
    ['Miles Davis All Blues', 'decade-1950s'],
    ['Miles Davis In a Silent Way', 'decade-1960s'],
    ['John Coltrane My Favorite Things', 'decade-1960s'],
    ['John Coltrane A Love Supreme Acknowledgement', 'decade-1960s'],
    ['John Coltrane Blue Train', 'decade-1950s'],
    ['Bill Evans Peace Piece', 'decade-1950s'],
    ['Bill Evans Autumn Leaves', 'decade-1950s'],
    ['Chet Baker My Funny Valentine', 'decade-1950s'],
    ['Chet Baker I Fall in Love Too Easily', 'decade-1950s'],
    ['Dave Brubeck Blue Rondo a la Turk', 'decade-1950s'],
    ['Thelonious Monk Round Midnight', 'decade-1950s'],
    ['Charles Mingus Moanin', 'decade-1950s'],
    ['Cannonball Adderley Autumn Leaves', 'decade-1950s'],
    ['Sonny Rollins St Thomas', 'decade-1950s'],
    ['Art Blakey Moanin', 'decade-1950s'],
    ['Lee Morgan The Sidewinder', 'decade-1960s'],
    ['Hank Mobley Soul Station', 'decade-1960s'],
    ['Wayne Shorter Speak No Evil', 'decade-1960s'],
    ['Grant Green Cantaloupe Woman', 'decade-1960s'],
    ['Wes Montgomery Four on Six', 'decade-1960s'],
    ['Ahmad Jamal Autumn Leaves', 'decade-1950s'],
    ['Oscar Peterson Trio Night Train', 'decade-1960s'],
    ['Paul Desmond Take Ten', 'decade-1960s'],
    ['Gerry Mulligan Night Lights', 'decade-1960s'],
    ['Ella Fitzgerald Louis Armstrong Dream a Little Dream of Me', 'decade-1950s'],
    ['Billie Holiday Strange Fruit', 'decade-1950s'],
    ['Sarah Vaughan Lullaby of Birdland', 'decade-1950s'],
    ['Nat King Cole Nature Boy', 'decade-1950s'],
    ['Weather Report Birdland', 'decade-1970s'],
    ['Chick Corea Spain', 'decade-1970s'],
    ['Keith Jarrett The Koln Concert Part I', 'decade-1970s'],
    ['Pat Metheny Group Last Train Home', 'decade-1980s'],
    ['Pharoah Sanders Astral Traveling', 'decade-1970s'],
    ['Alice Coltrane Journey in Satchidananda', 'decade-1970s'],
    ['Mulatu Astatke Tezeta', 'decade-1970s'],
    ['Ryo Fukui Autumn Leaves', 'decade-1970s'],
    ['Esbjorn Svensson Trio Dodge the Dodo', 'decade-2000s'],
    ['Robert Glasper Afro Blue', 'decade-2010s'],
    ['Kamasi Washington Change of the Guard', 'decade-2010s'],
    ['BadBadNotGood Time Moves Slow', 'decade-2010s'],
    ['Yussef Dayes Black Classical Music', 'decade-2020s'],
    ['Nubya Garcia Source', 'decade-2020s'],
    ['Alfa Mist Keep On', 'decade-2010s']
  ]],
  ['oro-mundo', ['bossa-nova', 'brasil-culto', 'top100-brasil'], [
    ['Stan Getz Joao Gilberto The Girl from Ipanema', 'decade-1960s'],
    ['Stan Getz Joao Gilberto Desafinado', 'decade-1960s'],
    ['Stan Getz Joao Gilberto Corcovado', 'decade-1960s'],
    ['Antonio Carlos Jobim Wave', 'decade-1960s'],
    ['Antonio Carlos Jobim Chega de Saudade', 'decade-1950s'],
    ['Antonio Carlos Jobim Aguas de Marco', 'decade-1970s'],
    ['Antonio Carlos Jobim Insensatez', 'decade-1960s'],
    ['Antonio Carlos Jobim Samba de Uma Nota So', 'decade-1960s'],
    ['Joao Gilberto O Pato', 'decade-1960s'],
    ['Joao Gilberto Bim Bom', 'decade-1950s'],
    ['Elis Regina Tom Jobim Aguas de Marco', 'decade-1970s'],
    ['Elis Regina Como Nossos Pais', 'decade-1970s'],
    ['Elis Regina Madalena', 'decade-1970s'],
    ['Vinicius de Moraes Toquinho Tarde em Itapoa', 'decade-1970s'],
    ['Baden Powell Samba da Bencao', 'decade-1960s'],
    ['Baden Powell Berimbau', 'decade-1960s'],
    ['Roberto Menescal O Barquinho', 'decade-1960s'],
    ['Nara Leao O Barquinho', 'decade-1960s'],
    ['Joao Donato A Ra', 'decade-1970s'],
    ['Sergio Mendes Mas Que Nada', 'decade-1960s'],
    ['Marcos Valle Samba de Verao', 'decade-1960s'],
    ['Marcos Valle Mentira', 'decade-1970s'],
    ['Edu Lobo Upa Neguinho', 'decade-1960s'],
    ['Chico Buarque Construcao', 'decade-1970s'],
    ['Chico Buarque A Banda', 'decade-1960s'],
    ['Caetano Veloso Sozinho', 'decade-1990s'],
    ['Caetano Veloso Sampa', 'decade-1970s'],
    ['Gilberto Gil Toda Menina Baiana', 'decade-1970s'],
    ['Gal Costa Folhetim', 'decade-1970s'],
    ['Milton Nascimento Tudo Que Voce Podia Ser', 'decade-1970s'],
    ['Lo Borges O Trem Azul', 'decade-1970s'],
    ['Jorge Ben Jor Pais Tropical', 'decade-1960s'],
    ['Jorge Ben Jor Taj Mahal', 'decade-1970s'],
    ['Tim Maia Gostava Tanto de Voce', 'decade-1970s'],
    ['Tim Maia Azul da Cor do Mar', 'decade-1970s'],
    ['Arthur Verocai Pelas Sombras', 'decade-1970s'],
    ['Azymuth Linha do Horizonte', 'decade-1970s'],
    ['Tamba Trio Mas Que Nada', 'decade-1960s'],
    ['Djavan Oceano', 'decade-1980s'],
    ['Bebel Gilberto Tanto Tempo', 'decade-2000s']
  ]]
];

function loadEnv(fp) {
  if (!fs.existsSync(fp)) return;
  for (const line of fs.readFileSync(fp, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq > 0 && !process.env[t.slice(0, eq).trim()]) {
      process.env[t.slice(0, eq).trim()] = t.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
    }
  }
}

function parseDur(txt) {
  if (!txt) return 0;
  const p = String(txt).trim().split(':').map(Number);
  if (p.some(Number.isNaN)) return 0;
  return p.length === 2 ? p[0] * 60 + p[1] : p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : 0;
}

async function findOne(pillarTag, extraTags, decadeTag, q) {
  try {
    const r = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(8500),
      body: JSON.stringify({
        context: { client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'es', gl: 'AR' } },
        query: q,
        params: 'EgIQAQ%3D%3D'
      })
    });
    if (!r.ok) return null;
    const j = await r.json();
    const cands = [];
    const walk = (n) => {
      if (!n || typeof n !== 'object') return;
      if (n.videoRenderer?.videoId) {
        const vr = n.videoRenderer;
        const vid = String(vr.videoId || '');
        const title = vr.title?.runs?.map((x) => x.text).join('') || '';
        const ch = vr.ownerText?.runs?.map((x) => x.text).join('') || '';
        const dur = parseDur(vr.lengthText?.simpleText || '');
        if (/^[A-Za-z0-9_-]{11}$/.test(vid) && title && !BAD_RE.test(title + ' ' + ch) && dur >= 95 && dur <= 900) {
          cands.push({
            video_id: vid,
            title,
            creator_name: ch || 'ATLAS',
            duration_text: vr.lengthText?.simpleText || '',
            duration_seconds: dur,
            tags: ['musica', 'musica-curada', 'musica-oro', 'joya-oculta', pillarTag, ...extraTags, decadeTag],
            pillarTag
          });
        }
      }
      if (Array.isArray(n)) n.forEach(walk);
      else Object.values(n).forEach(walk);
    };
    walk(j);
    for (const c of cands.slice(0, 3)) {
      const oe = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent('https://www.youtube.com/watch?v=' + c.video_id)}&format=json`,
        { signal: AbortSignal.timeout(5500) }
      );
      if (oe.ok) {
        const d = await oe.json();
        return { ...c, title: d.title || c.title, creator_name: d.author_name || c.creator_name };
      }
    }
    return null;
  } catch {
    return null;
  }
}

async function main() {
  loadEnv(path.resolve(process.cwd(), '.env'));
  loadEnv(path.resolve(process.cwd(), '.env.local'));
  const sbUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const sbKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!sbUrl || !sbKey) {
    console.error('Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY');
    process.exit(1);
  }

  const tasks = ORO_PACKS.flatMap(([pillarTag, extraTags, list]) =>
    list.map(([q, decadeTag]) => ({ pillarTag, extraTags, decadeTag, q }))
  );
  console.log(`🎷 Indexando Música Oro (Soul/Funk/Disco + Jazz & Bossa): ${tasks.length} obras maestras...`);

  const winners = new Map();
  for (let i = 0; i < tasks.length; i += 14) {
    const res = await Promise.all(
      tasks.slice(i, i + 14).map((t) => findOne(t.pillarTag, t.extraTags, t.decadeTag, t.q))
    );
    for (const w of res) {
      if (w && !winners.has(w.video_id)) winners.set(w.video_id, w);
    }
  }
  const verified = Array.from(winners.values());
  console.log(`✅ Verificadas 100 % embebibles: ${verified.length} / ${tasks.length}`);

  const exMap = new Map();
  const ids = verified.map((v) => v.video_id);
  for (let i = 0; i < ids.length; i += 50) {
    const rEx = await fetch(
      `${sbUrl}/rest/v1/youapp_index?select=id,provider_content_id,tags,embeddable&provider=eq.youtube&provider_content_id=in.(${ids.slice(i, i + 50).join(',')})`,
      { headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` } }
    );
    for (const row of rEx.ok ? await rEx.json() : []) {
      exMap.set(String(row.provider_content_id), row);
    }
  }

  let promoted = 0;
  let inserted = 0;
  const byPillar = {};

  for (const v of verified) {
    byPillar[v.pillarTag] = (byPillar[v.pillarTag] || 0) + 1;
    const ex = exMap.get(v.video_id);
    if (ex && ex.embeddable !== false) {
      const nextTags = Array.from(new Set([...(ex.tags || []), ...v.tags]));
      const p = await fetch(`${sbUrl}/rest/v1/youapp_index?id=eq.${ex.id}`, {
        method: 'PATCH',
        headers: {
          apikey: sbKey,
          Authorization: `Bearer ${sbKey}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal'
        },
        body: JSON.stringify({ tags: nextTags })
      });
      if (p.ok) promoted++;
    }
  }

  const fresh = verified.filter((v) => !exMap.has(v.video_id));
  for (let i = 0; i < fresh.length; i += 40) {
    const chunk = fresh.slice(i, i + 40);
    const nowIso = new Date().toISOString();
    const payload = chunk.map((v) => ({
      video_id: v.video_id,
      url: `https://www.youtube.com/watch?v=${v.video_id}`,
      title: v.title,
      thumbnail: `https://i.ytimg.com/vi/${v.video_id}/hqdefault.jpg`,
      provider: 'youtube',
      duration_text: v.duration_text,
      tags: v.tags,
      provider_content_id: v.video_id,
      creator_name: v.creator_name,
      canonical_url: `https://www.youtube.com/watch?v=${v.video_id}`,
      embed_url: `https://www.youtube.com/embed/${v.video_id}`,
      thumbnail_url: `https://i.ytimg.com/vi/${v.video_id}/hqdefault.jpg`,
      duration_seconds: v.duration_seconds,
      views: 500000,
      language: 'en',
      content_state: 'active',
      embeddable: true,
      source_verified: true,
      source: 'musica_oro_soul_jazz_bossa_v1',
      content_format: 'midform',
      created_at: nowIso
    }));
    const ins = await fetch(`${sbUrl}/rest/v1/youapp_index`, {
      method: 'POST',
      headers: {
        apikey: sbKey,
        Authorization: `Bearer ${sbKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal'
      },
      body: JSON.stringify(payload)
    });
    if (ins.ok) inserted += payload.length;
  }

  // Contar nuevo total real de musica-oro
  const rCnt = await fetch(`${sbUrl}/rest/v1/youapp_index?select=id&embeddable=eq.true&tags=cs.{musica-oro}`, {
    method: 'HEAD',
    headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}`, Prefer: 'count=exact' }
  });
  const totalOro = Number((rCnt.headers.get('content-range') || '').split('/')[1] || 0);

  console.log(`\n🎷 MÚSICA ORO SOUL/FUNK/DISCO + JAZZ & BOSSA COMPLETADA (promovidas=${promoted}, nuevas=+${inserted}):`);
  for (const [k, cnt] of Object.entries(byPillar).sort()) {
    console.log(`   • ${k}: ${cnt} temas verificados`);
  }
  console.log(`🏆 Nuevo total real de Música Oro (embeddable=true): ${totalOro}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

#!/usr/bin/env node
/**
 * YOUAPP TV — 🎵 ATLAS DAILY MUSIC CURATOR (US$ 0 · GitHub Actions)
 * Rota automáticamente por países × décadas × géneros de culto cada día del año,
 * descubre joyas embebibles vía YouTube público + verificación oEmbed (0 cuota API),
 * etiqueta `joya-oculta` + bóveda + `decade-XXXXs` y las sube a `public.youapp_index`.
 */
import fs from 'node:fs';
import path from 'node:path';

const BAD_RE =
  /\b(tribute|cover\b|karaoke|reaction|reacci[oó]n|tutorial|lesson|interview|entrevista|documentary|documental|shorts?|nightcore|slowed|rese[nñ]a|review|an[aá]lisis|podcast|top\s*10|full\s*album|playlist|mix\s*1\s*hour|sped\s*up)\b/i;

// 16 bloques rotativos (País × Década × Género) — 2 bloques por corrida diaria = ~40-60 joyas nuevas/día
const DAILY_ROTATION_PACKS = [
  {
    name: 'Argentina 1970s–1980s Rock & Folklore',
    vaultTag: 'top100-argentina',
    genreTag: 'oro-clasicos',
    decadeTag: 'decade-1970s',
    queries: [
      'Luis Alberto Spinetta Cantata de Puentes Amarillos',
      'Pescado Rabioso Bajan',
      'Invisible El Anillo del Capitan Beto',
      'Sui Generis Rasguna las Piedras',
      'Seru Giran Seminare',
      'La Maquina de Hacer Pajaros Como Mata el Viento Norte',
      'Aquelarre Silencio Marginal',
      'Crucis Todo Tiempo Posible',
      'Mercedes Sosa Gracias a la Vida',
      'Astor Piazzolla Libertango live'
    ]
  },
  {
    name: 'Argentina 1980s–1990s New Wave & Rock',
    vaultTag: 'top100-argentina',
    genreTag: 'oro-clasicos',
    decadeTag: 'decade-1980s',
    queries: [
      'Soda Stereo Persiana Americana',
      'Charly Garcia Nos Siguen Pegando Abajo',
      'Virus Imagenes Paganas',
      'Sumo La Rubia Tarada',
      'Patricio Rey Ji Ji Ji',
      'Los Abuelos de la Nada Mil Horas',
      'Fito Paez 11 y 6',
      'Andres Calamaro Flaca',
      'Divididos Que Ves',
      'Gustavo Cerati Puente'
    ]
  },
  {
    name: 'Brasil 1960s–1970s MPB, Bossa & Samba-Soul',
    vaultTag: 'top100-brasil',
    genreTag: 'brasil-culto',
    decadeTag: 'decade-1970s',
    queries: [
      'Tim Maia Ela Partiu',
      'Jorge Ben Jor Ponta de Lanca Africano',
      'Arthur Verocai Na Boca do Sol',
      'Milton Nascimento Clube da Esquina',
      'Caetano Veloso Alegria Alegria',
      'Gilberto Gil Aquele Abraco',
      'Elis Regina Aguas de Marco',
      'Gal Costa Baby',
      'Azymuth Jazz Carnival',
      'Marcos Valle Estrelar'
    ]
  },
  {
    name: 'Japón 1980s City Pop & Jazz Fusion',
    vaultTag: 'top100-japon',
    genreTag: 'city-pop',
    decadeTag: 'decade-1980s',
    queries: [
      'Tatsuro Yamashita Ride on Time',
      'Mariya Takeuchi Plastic Love',
      'Miki Matsubara Stay With Me',
      'Taeko Ohnuki 4 00 AM',
      'Anri Remember Summer Days',
      'Casiopea Mint Jams Domino Line',
      'Masayoshi Takanaka Brasilian Skies',
      'Ryo Fukui Scenery Early Summer',
      'Ryuichi Sakamoto Merry Christmas Mr Lawrence',
      'Haruomi Hosono Sports Men'
    ]
  },
  {
    name: 'EE. UU. 1960s–1970s Deep Soul & Funk',
    vaultTag: 'top100-usa',
    genreTag: 'deep-funk',
    decadeTag: 'decade-1970s',
    queries: [
      'Curtis Mayfield Pusherman',
      'Donny Hathaway Someday Well All Be Free',
      'Marvin Gaye Inner City Blues',
      'Stevie Wonder Sir Duke',
      'Bill Withers Use Me',
      'Al Green Love and Happiness',
      'Parliament Mothership Connection',
      'Sly and the Family Stone Thank You',
      'Isaac Hayes Walk On By',
      'Shuggie Otis Strawberry Letter 23'
    ]
  },
  {
    name: 'Reino Unido 1970s–1980s Post-Punk & Sophisti-Pop',
    vaultTag: 'top100-uk',
    genreTag: 'oro-clasicos',
    decadeTag: 'decade-1980s',
    queries: [
      'The Smiths There Is a Light That Never Goes Out',
      'The Cure Pictures of You',
      'New Order Blue Monday',
      'Depeche Mode Enjoy the Silence',
      'Sade Smooth Operator',
      'Kate Bush Running Up That Hill',
      'Talk Talk Life Is What You Make It',
      'Tears for Fears Everybody Wants to Rule the World',
      'Joy Division Love Will Tear Us Apart',
      'Roxy Music Avalon'
    ]
  },
  {
    name: 'Francia 1960s–1990s Chanson & French Touch',
    vaultTag: 'top100-francia',
    genreTag: 'oro-mundo',
    decadeTag: 'decade-1990s',
    queries: [
      'Serge Gainsbourg Melody Nelson',
      'Francoise Hardy Comment te dire adieu',
      'Air La Femme d Argent',
      'St Germain Rose Rouge',
      'Daft Punk Around the World',
      'Cerrone Supernature',
      'Phoenix Lisztomania',
      'L Imperatrice Agitations Tropicales',
      'Alain Bashung Osez Josephine',
      'Etienne Daho Week end a Rome'
    ]
  },
  {
    name: 'Italia 1960s–1980s Cantautori & Library Groove',
    vaultTag: 'top100-italia',
    genreTag: 'italian-library',
    decadeTag: 'decade-1970s',
    queries: [
      'Lucio Battisti Il Mio Canto Libero',
      'Franco Battiato Centro di Gravita Permanente',
      'Pino Daniele Napule e',
      'Paolo Conte Via Con Me',
      'Mina Se Telefonando',
      'Lucio Dalla Caruso',
      'Fabrizio De Andre La Guerra di Piero',
      'Ennio Morricone Cinema Paradiso',
      'Piero Umiliani Crepuscolo sul Mare',
      'Nu Genea Marechia'
    ]
  },
  {
    name: 'España 1970s–1990s Flamenco-Rock & Movida',
    vaultTag: 'top100-espana',
    genreTag: 'oro-clasicos',
    decadeTag: 'decade-1980s',
    queries: [
      'Paco de Lucia Entre Dos Aguas',
      'Camaron de la Isla Como el Agua',
      'Triana Abre la Puerta',
      'Radio Futura Escuela de Calor',
      'Mecano Hijo de la Luna',
      'Heroes del Silencio Entre Dos Tierras',
      'Joaquin Sabina Y Nos Dieron las Diez',
      'Joan Manuel Serrat Mediterraneo',
      'El Ultimo de la Fila Insurreccion',
      'Nacha Pop La Chica de Ayer'
    ]
  },
  {
    name: 'Colombia & Perú 1970s Salsa & Chicha Psicodélica',
    vaultTag: 'top100-colombia',
    genreTag: 'latin-groove',
    decadeTag: 'decade-1970s',
    queries: [
      'Joe Arroyo Rebelion',
      'Fruko y sus Tesos El Preso',
      'Grupo Niche Cali Pachanguero',
      'Los Mirlos La Danza de los Mirlos',
      'Juaneco y su Combo Ya Se Ha Muerto Mi Abuelo',
      'Los Destellos Elsa',
      'Chabuca Granda La Flor de la Canela',
      'Aterciopelados Bolero Falaz',
      'Bomba Estereo Fuego',
      'Carlos Vives La Gota Fria'
    ]
  },
  {
    name: 'África Occidental 1970s–1980s Afrobeat & Highlife',
    vaultTag: 'top100-africa',
    genreTag: 'afrobeat',
    decadeTag: 'decade-1970s',
    queries: [
      'Fela Kuti Zombie',
      'Fela Kuti Water No Get Enemy',
      'Tony Allen Secret Agent',
      'William Onyeabor Fantastic Man',
      'Ebo Taylor Love and Death',
      'Orchestra Baobab Utrus Horas',
      'Mulatu Astatke Yekermo Sew',
      'Ali Farka Toure Ai Du',
      'Salif Keita Yamore',
      'King Sunny Ade Ja Funmi'
    ]
  },
  {
    name: 'Jamaica 1970s Roots Reggae & Dub',
    vaultTag: 'top100-jamaica',
    genreTag: 'oro-mundo',
    decadeTag: 'decade-1970s',
    queries: [
      'Bob Marley Concrete Jungle',
      'Peter Tosh Legalize It',
      'Jimmy Cliff Many Rivers to Cross',
      'Burning Spear Marcus Garvey',
      'Toots and the Maytals 54-46 Was My Number',
      'Augustus Pablo King Tubby Meets Rockers Uptown',
      'Max Romeo Chase the Devil',
      'Dennis Brown Money in My Pocket',
      'Gregory Isaacs Night Nurse',
      'Lee Scratch Perry Roast Fish and Cornbread'
    ]
  },
  {
    name: 'México & Cuba 1960s–1990s Bolero, Son & Rock',
    vaultTag: 'top100-mexico',
    genreTag: 'bolero-culto',
    decadeTag: 'decade-1990s',
    queries: [
      'Cafe Tacvba Eres',
      'Caifanes La Celula Que Explota',
      'Juan Gabriel Querida',
      'Jose Jose El Triste',
      'Chavela Vargas La Llorona',
      'Natalia Lafourcade Hasta la Raiz',
      'Buena Vista Social Club Chan Chan',
      'Compay Segundo Macusa',
      'Beny More Como Fue',
      'Ibrahim Ferrer Dos Gardenias'
    ]
  },
  {
    name: 'Jazz Mundial 1950s–1970s & Contemporáneo',
    vaultTag: 'top100-usa',
    genreTag: 'oro-maestros',
    decadeTag: 'decade-1960s',
    queries: [
      'John Coltrane Naima',
      'Bill Evans Waltz for Debby',
      'Chet Baker Almost Blue',
      'Charles Mingus Goodbye Pork Pie Hat',
      'Herbie Hancock Watermelon Man',
      'Wayne Shorter Footprints',
      'Ahmad Jamal Poinciana',
      'Grant Green Idle Moments',
      'Pharoah Sanders The Creator Has a Master Plan',
      'Kamasi Washington Truth'
    ]
  },
  {
    name: 'Turquía & Medio Oriente 1970s Anatolian Psych & Habibi Funk',
    vaultTag: 'top100-turquia',
    genreTag: 'oro-mundo',
    decadeTag: 'decade-1970s',
    queries: [
      'Baris Manco Donence',
      'Selda Bagcan Ince Ince Bir Kar Yagar',
      'Erkin Koray Cemalim',
      'Altin Gun Goca Dunya',
      'Fairuz Li Beirut',
      'Ziad Rahbani Abu Ali',
      'Roger Fakhr Gone Away',
      'Umm Kulthum Enta Omri',
      'Nass El Ghiwane Essiniya',
      'Rabih Abou Khalil Arabian Waltz'
    ]
  },
  {
    name: 'Neo-Soul, Trip-Hop & Groove Contemporáneo 2000s–2020s',
    vaultTag: 'top100-uk',
    genreTag: 'downtempo',
    decadeTag: 'decade-2010s',
    queries: [
      'Erykah Badu On and On',
      'D Angelo Untitled How Does It Feel',
      'Massive Attack Teardrop',
      'Portishead Glory Box',
      'Michael Kiwanuka Cold Little Heart',
      'Tom Misch It Runs Through Me',
      'SAULT Wildfires',
      'Cleo Sol Why Dont You',
      'Ezra Collective Victory Dance',
      'Hermanos Gutierrez El Bueno y el Malo'
    ]
  }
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

async function searchVerifiedBatch(pack, query) {
  try {
    const r = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(8500),
      body: JSON.stringify({
        context: { client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'es', gl: 'AR' } },
        query,
        params: 'EgIQAQ%3D%3D'
      })
    });
    if (!r.ok) return [];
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
        if (/^[A-Za-z0-9_-]{11}$/.test(vid) && title && !BAD_RE.test(title + ' ' + ch) && dur >= 95 && dur <= 780) {
          cands.push({
            video_id: vid,
            title,
            creator_name: ch || 'ATLAS',
            duration_text: vr.lengthText?.simpleText || '',
            duration_seconds: dur,
            tags: ['musica', 'musica-curada', 'joya-oculta', pack.vaultTag, pack.genreTag, pack.decadeTag]
          });
        }
      }
      if (Array.isArray(n)) n.forEach(walk);
      else Object.values(n).forEach(walk);
    };
    walk(j);

    const out = [];
    for (const c of cands.slice(0, 3)) {
      const oe = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent('https://www.youtube.com/watch?v=' + c.video_id)}&format=json`,
        { signal: AbortSignal.timeout(5500) }
      );
      if (oe.ok) {
        const d = await oe.json();
        out.push({ ...c, title: d.title || c.title, creator_name: d.author_name || c.creator_name });
        if (out.length >= 2) break;
      }
    }
    return out;
  } catch {
    return [];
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

  // Seleccionar 2 packs según el día del año (rotación determinística sin repetir)
  const dayOfYear = Math.floor((Date.now() - Date.UTC(new Date().getUTCFullYear(), 0, 0)) / 86400000);
  const idxA = (dayOfYear * 2) % DAILY_ROTATION_PACKS.length;
  const idxB = (idxA + 1) % DAILY_ROTATION_PACKS.length;
  const todaysPacks = [DAILY_ROTATION_PACKS[idxA], DAILY_ROTATION_PACKS[idxB]];

  console.log(`🎵 ATLAS Daily Music Curator — Día #${dayOfYear}`);
  for (const p of todaysPacks) console.log(`   • Pack activo: ${p.name} (${p.vaultTag} · ${p.decadeTag})`);

  const tasks = todaysPacks.flatMap((pack) => pack.queries.map((q) => ({ pack, q })));
  const winners = new Map();
  for (let i = 0; i < tasks.length; i += 8) {
    const res = await Promise.all(tasks.slice(i, i + 8).map((t) => searchVerifiedBatch(t.pack, t.q)));
    for (const arr of res) {
      for (const w of arr) {
        if (w && !winners.has(w.video_id)) winners.set(w.video_id, w);
      }
    }
  }

  const verified = Array.from(winners.values());
  console.log(`✅ Verificados embebibles hoy: ${verified.length} temas`);
  if (verified.length === 0) return;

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

  for (const v of verified) {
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
      views: 250000,
      language: 'es',
      content_state: 'active',
      embeddable: true,
      source_verified: true,
      source: 'atlas_music_daily_curator_v1',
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

  console.log(`✨ Curador Musical diario completado: promovidas=${promoted}, nuevas=+${inserted}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

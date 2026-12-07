#!/usr/bin/env node
/**
 * YOUAPP TV — 🌍 REFUERZO DE BÓVEDAS CHICAS + EE. UU. (US$ 0)
 * Sube Senegal, Sudáfrica, Marruecos, Líbano, Ghana, Suecia y EE. UU. con joyas
 * icónicas por década, 100 % verificadas embebibles vía YouTube oEmbed y etiquetadas
 * automáticamente con `decade-1950s`..`decade-2020s`.
 */
import fs from 'node:fs';
import path from 'node:path';

const BAD_RE =
  /\b(tribute|cover\b|karaoke|reaction|reacci[oó]n|tutorial|lesson|interview|entrevista|documentary|documental|shorts?|nightcore|slowed|rese[nñ]a|review|an[aá]lisis|podcast|top\s*10|full\s*album|playlist|mix\s*1\s*hour)\b/i;

// Formato: [vaultTag, countryLabel, [[query, decadeTag], ...]]
const VAULT_EXPANSION = [
  ['vault-senegal', 'Senegal', [
    ['Orchestra Baobab Autorail', 'decade-1970s'],
    ['Orchestra Baobab Werente Serigne', 'decade-1970s'],
    ['Orchestra Baobab Soldi', 'decade-1980s'],
    ['Youssou NDour Nelson Mandela', 'decade-1980s'],
    ['Youssou NDour Set', 'decade-1990s'],
    ['Youssou NDour Mame Bamba', 'decade-1990s'],
    ['Youssou NDour New Africa', 'decade-2000s'],
    ['Baaba Maal Souka Nayo', 'decade-1990s'],
    ['Baaba Maal Fulani Rock', 'decade-2000s'],
    ['Ismael Lo Dibi Dibi Rek', 'decade-1990s'],
    ['Ismael Lo Raciste', 'decade-1990s'],
    ['Cheikh Lo Guiss Guiss', 'decade-1990s'],
    ['Cheikh Lo Set', 'decade-2000s'],
    ['Super Etoile de Dakar Youssou', 'decade-1980s'],
    ['Xalam Senegal Apartheid', 'decade-1980s'],
    ['Thione Seck Ballago', 'decade-1990s'],
    ['Pape Diouf Senegal Mbalax', 'decade-2010s'],
    ['Viviane Chidid Senegal', 'decade-2010s'],
    ['Wally Seck Senegal', 'decade-2010s'],
    ['Daara J Boomerang', 'decade-2000s'],
    ['Positive Black Soul Dakar', 'decade-1990s'],
    ['Aby Ngana Diop Liital', 'decade-1990s'],
    ['Laba Sosseh Aminata', 'decade-1970s'],
    ['Toure Kunda Natalia', 'decade-1980s'],
    ['Africando Trovador', 'decade-1990s'],
    ['Orchestra Baobab Coumba', 'decade-1970s'],
    ['Star Band de Dakar Thiely', 'decade-1970s'],
    ['El Hadj Ndiaye Senegal', 'decade-2000s'],
    ['Carlito Loko Senegal', 'decade-2010s'],
    ['Nuru Kane Sigil', 'decade-2000s'],
    ['Alioune Mbaye Nder Mbalax', 'decade-1990s'],
    ['Kiné Lam Senegal', 'decade-1990s'],
    ['Faada Freddy We Sing in Time', 'decade-2010s'],
    ['Dip Doundou Guiss Dakar', 'decade-2020s'],
    ['Mia Guisse Senegal', 'decade-2020s']
  ]],
  ['vault-sudafrica', 'Sudáfrica', [
    ['Hugh Masekela Thanayi', 'decade-1990s'],
    ['Hugh Masekela Marketplace', 'decade-1980s'],
    ['Miriam Makeba Malaika', 'decade-1960s'],
    ['Miriam Makeba Soweto Blues', 'decade-1970s'],
    ['Abdullah Ibrahim African Marketplace', 'decade-1980s'],
    ['Abdullah Ibrahim Tintinyana', 'decade-1970s'],
    ['Bheki Mseleku Celebration South African jazz', 'decade-1990s'],
    ['Winston Mankunku Ngozi Yakhal Inkomo', 'decade-1960s'],
    ['Dudu Pukwana Mra', 'decade-1970s'],
    ['Chris McGregor Brotherhood of Breath', 'decade-1970s'],
    ['Mahlathini Mahotella Queens Thokozile', 'decade-1980s'],
    ['Ladysmith Black Mambazo Inkanyezi Nezazi', 'decade-1980s'],
    ['Johnny Clegg Savuka Asimbonanga', 'decade-1980s'],
    ['Johnny Clegg Cruel Crazy Beautiful World', 'decade-1980s'],
    ['Brenda Fassie Weekend Special', 'decade-1980s'],
    ['Brenda Fassie Too Late for Mama', 'decade-1980s'],
    ['Lucky Dube Together As One', 'decade-1980s'],
    ['Lucky Dube Prisoner', 'decade-1980s'],
    ['Letta Mbulu Maru A Pula', 'decade-1970s'],
    ['Caiphus Semenya Matswale', 'decade-1970s'],
    ['Sankomota Now or Never', 'decade-1980s'],
    ['Stimela Whispers in the Deep', 'decade-1980s'],
    ['Ray Phiri Stimela', 'decade-1980s'],
    ['Mandoza Nkalakatha', 'decade-2000s'],
    ['TKZee Shibobo', 'decade-1990s'],
    ['Mafikizolo Ndihamba Nawe', 'decade-2000s'],
    ['Freshlyground Doo Be Doo', 'decade-2000s'],
    ['Black Coffee Superman', 'decade-2000s'],
    ['Black Coffee Drive', 'decade-2010s'],
    ['Kabza De Small Sponono', 'decade-2020s'],
    ['Tyla Water official', 'decade-2020s'],
    ['Uncle Waffles Tanzania', 'decade-2020s'],
    ['Nasty C Strings and Bling', 'decade-2010s'],
    ['Zonke Jik Izinto', 'decade-2010s'],
    ['Simphiwe Dana Ndiredi', 'decade-2000s']
  ]],
  ['vault-marruecos', 'Marruecos', [
    ['Nass El Ghiwane Fine Ghadi Biya Khouya', 'decade-1970s'],
    ['Nass El Ghiwane Allah Ya Moulana', 'decade-1970s'],
    ['Nass El Ghiwane Sabra O Chatila', 'decade-1980s'],
    ['Jil Jilala El Ar', 'decade-1970s'],
    ['Jil Jilala Chamaa', 'decade-1970s'],
    ['Lemchaheb Khalili', 'decade-1970s'],
    ['Lemchaheb Dawi Hali', 'decade-1980s'],
    ['Mahmoud Guinia Sidi Mimoun', 'decade-1990s'],
    ['Mahmoud Guinia Bala Moussa', 'decade-1990s'],
    ['Hamid El Kasri Gnaoua', 'decade-2000s'],
    ['Majid Bekkas Makiyaj', 'decade-2000s'],
    ['Fadoul Ahl El Hal Habibi Funk', 'decade-1970s'],
    ['Attarazat Addahabia Aflak', 'decade-1970s'],
    ['Abdelwahab Doukkali Marsoul El Hob', 'decade-1970s'],
    ['Abdelhadi Belkhayat Ya Bent Nass', 'decade-1970s'],
    ['Mohamed Rouicha Inas Inas', 'decade-1970s'],
    ['Naima Samih Yaka Jarhi', 'decade-1970s'],
    ['Samira Said Al Gani Baad Youmein', 'decade-1980s'],
    ['Najat Aatabou Hadi Kedba Bayna', 'decade-1980s'],
    ['Cheb Mimoun El Oujdi', 'decade-1980s'],
    ['Hoba Hoba Spirit Casablanca', 'decade-2000s'],
    ['Fnaire Yed El Henna', 'decade-2000s'],
    ['Hindi Zahra Stand Up', 'decade-2010s'],
    ['Hindi Zahra Any Story', 'decade-2010s'],
    ['Oum Taragalte', 'decade-2010s'],
    ['Bab L Bluz Ila Mata', 'decade-2020s'],
    ['Saad Lamjarred Lm3allem', 'decade-2010s'],
    ['Manal Slay Morocco', 'decade-2010s'],
    ['ElGrandeToto Mghayer', 'decade-2020s'],
    ['Jubantouja Amazigh rock', 'decade-2020s'],
    ['Amazigh Kateb Gnawa Diffusion', 'decade-1990s'],
    ['Maalem Mustapha Baqbou Gnawa', 'decade-2000s'],
    ['Hasna El Becharia Djazair Johara', 'decade-2000s'],
    ['Asmaa Lmnawar Andou Zine', 'decade-2010s'],
    ['Douzi Mazal Mazal', 'decade-2010s']
  ]],
  ['vault-libano', 'Líbano', [
    ['Fairuz Ana La Habibi', 'decade-1960s'],
    ['Fairuz Bhibbak Ya Libnan', 'decade-1970s'],
    ['Fairuz Saalouni El Nas', 'decade-1970s'],
    ['Fairuz Habbaytak Ta Nsit El Nawm', 'decade-1970s'],
    ['Fairuz Kan Ezzaman', 'decade-1960s'],
    ['Fairuz Al Bint El Shalabiya', 'decade-1950s'],
    ['Ziad Rahbani Shou Hal Ayyam', 'decade-1980s'],
    ['Ziad Rahbani Aishi Wahda Balak', 'decade-1980s'],
    ['Ziad Rahbani Ana Mouch Kafer', 'decade-1980s'],
    ['Ziad Rahbani Habbaytak', 'decade-1970s'],
    ['Sabah Zay El Assal', 'decade-1960s'],
    ['Sabah Sa3at Sa3at', 'decade-1970s'],
    ['Wadih El Safi Allayl Ya Layla', 'decade-1960s'],
    ['Wadih El Safi Libnan Ya Oteet Sama', 'decade-1970s'],
    ['Majida El Roumi Kalimat', 'decade-1990s'],
    ['Majida El Roumi Beirut Set El Donia', 'decade-1990s'],
    ['Marcel Khalife Oummi', 'decade-1970s'],
    ['Marcel Khalife Jawaz Al Safar', 'decade-1980s'],
    ['Julia Boutros Ghabet Shams El Hak', 'decade-1980s'],
    ['Julia Boutros Wein El Malayeen', 'decade-1980s'],
    ['Ragheb Alama Albi Asheqha', 'decade-1990s'],
    ['Wael Kfoury Omri Kello', 'decade-2000s'],
    ['Nancy Ajram Ah W Noss', 'decade-2000s'],
    ['Elissa Bastanak', 'decade-2000s'],
    ['Haifa Wehbe Boos El Wawa', 'decade-2000s'],
    ['Mashrou Leila Fasateen', 'decade-2000s'],
    ['Mashrou Leila Roman', 'decade-2010s'],
    ['Soap Kills Tango Beirut', 'decade-2000s'],
    ['Yasmine Hamdan Hal', 'decade-2010s'],
    ['Ibrahim Maalouf True Sorry', 'decade-2010s'],
    ['Ibrahim Maalouf Beirut', 'decade-2010s'],
    ['Rabih Abou Khalil Blue Camel', 'decade-1990s'],
    ['Roger Fakhr Keep Going Habibi Funk', 'decade-1970s'],
    ['Issam Hajali Khobs', 'decade-1970s'],
    ['Tania Saleh Mreyte Ya Mreyte', 'decade-2010s']
  ]],
  ['vault-ghana', 'Ghana', [
    ['Ebo Taylor Victory', 'decade-1970s'],
    ['Ebo Taylor Odofo Nyi Akyiri Biara', 'decade-1970s'],
    ['Ebo Taylor African Woman', 'decade-1980s'],
    ['Pat Thomas Gyae Su', 'decade-1970s'],
    ['Pat Thomas Mewo Akoma', 'decade-1970s'],
    ['Gyedu Blay Ambolley Akoko Ba', 'decade-1970s'],
    ['Gyedu Blay Ambolley Burkina Faso', 'decade-1980s'],
    ['K Frimpong Me Yee Owu Den', 'decade-1970s'],
    ['K Frimpong Hyia Me', 'decade-1970s'],
    ['Vis A Vis Odo Gu Ahorow', 'decade-1970s'],
    ['Sweet Talks Hollywood Highlife Party', 'decade-1970s'],
    ['Osibisa Woyaya', 'decade-1970s'],
    ['Osibisa Dance the Body Music', 'decade-1970s'],
    ['C K Mann Funky Highlife', 'decade-1970s'],
    ['Nana Ampadu Oman Bo Adwo', 'decade-1970s'],
    ['E T Mensah All For You', 'decade-1950s'],
    ['Koo Nimo Palm Wine Guitar', 'decade-1960s'],
    ['A B Crentsil Angelina Ghana', 'decade-1980s'],
    ['George Darko Akoo Te Brofo', 'decade-1980s'],
    ['Burger Highlife George Darko', 'decade-1980s'],
    ['Daddy Lumba Theresa', 'decade-1990s'],
    ['Daddy Lumba Sika Asem', 'decade-1990s'],
    ['Kojo Antwi Densu', 'decade-1990s'],
    ['Reggie Rockstone Keep Your Eyes on the Road', 'decade-1990s'],
    ['Sarkodie Adonai', 'decade-2010s'],
    ['Stonebwoy Nominate', 'decade-2020s'],
    ['Shatta Wale Dancehall King', 'decade-2010s'],
    ['King Promise Terminator', 'decade-2020s'],
    ['Black Sherif Kwaku the Traveller', 'decade-2020s'],
    ['Amaarae Sad Girlz Luv Money', 'decade-2020s'],
    ['Gyakie Forever', 'decade-2020s'],
    ['Kofi Kinaata Things Fall Apart', 'decade-2010s'],
    ['Santrofi Alewa', 'decade-2020s'],
    ['Guy One Kologo Ghana', 'decade-2010s'],
    ['Marijata I Walk Alone', 'decade-1970s']
  ]],
  ['vault-suecia', 'Suecia', [
    ['ABBA SOS', 'decade-1970s'],
    ['ABBA Waterloo', 'decade-1970s'],
    ['ABBA The Winner Takes It All', 'decade-1980s'],
    ['ABBA Mamma Mia', 'decade-1970s'],
    ['Roxette The Look', 'decade-1980s'],
    ['Roxette Joyride', 'decade-1990s'],
    ['Europe The Final Countdown', 'decade-1980s'],
    ['Ace of Base All That She Wants', 'decade-1990s'],
    ['The Cardigans My Favourite Game', 'decade-1990s'],
    ['The Hives Hate to Say I Told You So', 'decade-2000s'],
    ['The Knife Heartbeats', 'decade-2000s'],
    ['Fever Ray If I Had a Heart', 'decade-2000s'],
    ['Robyn Call Your Girlfriend', 'decade-2010s'],
    ['Lykke Li Little Bit', 'decade-2000s'],
    ['Jose Gonzalez Stay Alive', 'decade-2010s'],
    ['First Aid Kit My Silver Lining', 'decade-2010s'],
    ['Avicii Levels', 'decade-2010s'],
    ['Avicii Wake Me Up', 'decade-2010s'],
    ['Swedish House Mafia Dont You Worry Child', 'decade-2010s'],
    ['Peter Bjorn and John Young Folks', 'decade-2000s'],
    ['Miike Snow Animal', 'decade-2000s'],
    ['Kent Dom Andra', 'decade-2000s'],
    ['Hakan Hellstrom Kann ingen sorg for mig Goteborg', 'decade-2000s'],
    ['Veronica Maggio Jag kommer', 'decade-2010s'],
    ['Zara Larsson Lush Life', 'decade-2010s'],
    ['Tove Lo Habits Stay High', 'decade-2010s'],
    ['Ghost Square Hammer', 'decade-2010s'],
    ['Opeth Windowpane', 'decade-2000s'],
    ['In Flames Only for the Weak', 'decade-2000s'],
    ['Yung Lean Ginseng Strip 2002', 'decade-2010s'],
    ['Esbjorn Svensson Trio Seven Days of Falling', 'decade-2000s'],
    ['Jan Johansson Emigrantvisa', 'decade-1960s'],
    ['Monica Zetterlund Sakta vi ga genom stan', 'decade-1960s'],
    ['Ted Gardestad Satellit', 'decade-1970s'],
    ['Neneh Cherry Buffalo Stance', 'decade-1980s']
  ]],
  ['top100-usa', 'Estados Unidos', [
    ['Chuck Berry Johnny B Goode', 'decade-1950s'],
    ['Elvis Presley Jailhouse Rock', 'decade-1950s'],
    ['Miles Davis So What', 'decade-1950s'],
    ['Dave Brubeck Take Five', 'decade-1950s'],
    ['Ray Charles What d I Say', 'decade-1950s'],
    ['Aretha Franklin Respect', 'decade-1960s'],
    ['Otis Redding Sittin on the Dock of the Bay', 'decade-1960s'],
    ['Sam Cooke A Change Is Gonna Come', 'decade-1960s'],
    ['Bob Dylan Like a Rolling Stone', 'decade-1960s'],
    ['Jimi Hendrix Purple Haze', 'decade-1960s'],
    ['The Doors Riders on the Storm', 'decade-1970s'],
    ['Marvin Gaye Whats Going On', 'decade-1970s'],
    ['Stevie Wonder Superstition', 'decade-1970s'],
    ['Curtis Mayfield Move On Up', 'decade-1970s'],
    ['Al Green Lets Stay Together', 'decade-1970s'],
    ['Bill Withers Aint No Sunshine', 'decade-1970s'],
    ['Fleetwood Mac Dreams', 'decade-1970s'],
    ['Earth Wind and Fire September', 'decade-1970s'],
    ['Talking Heads Once in a Lifetime', 'decade-1980s'],
    ['Prince Purple Rain', 'decade-1980s'],
    ['Michael Jackson Billie Jean', 'decade-1980s'],
    ['Bruce Springsteen Dancing in the Dark', 'decade-1980s'],
    ['Whitney Houston I Wanna Dance with Somebody', 'decade-1980s'],
    ['Nirvana Smells Like Teen Spirit', 'decade-1990s'],
    ['Lauryn Hill Doo Wop That Thing', 'decade-1990s'],
    ['A Tribe Called Quest Can I Kick It', 'decade-1990s'],
    ['Outkast Hey Ya', 'decade-2000s'],
    ['The Strokes Last Nite', 'decade-2000s'],
    ['Alicia Keys Fallin', 'decade-2000s'],
    ['Kendrick Lamar Alright', 'decade-2010s'],
    ['Frank Ocean Thinkin Bout You', 'decade-2010s'],
    ['Khruangbin Time You and I', 'decade-2020s'],
    ['Anderson Paak Come Down', 'decade-2010s'],
    ['SZA Kill Bill', 'decade-2020s'],
    ['Billie Eilish Birds of a Feather', 'decade-2020s']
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

async function findOne(tag, decadeTag, q) {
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
        if (/^[A-Za-z0-9_-]{11}$/.test(vid) && title && !BAD_RE.test(title + ' ' + ch) && dur >= 95 && dur <= 780) {
          cands.push({
            video_id: vid,
            title,
            creator_name: ch || 'ATLAS',
            duration_text: vr.lengthText?.simpleText || '',
            duration_seconds: dur,
            tag,
            decadeTag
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

  const tasks = VAULT_EXPANSION.flatMap(([tag, , list]) =>
    list.map(([q, decadeTag]) => ({ tag, decadeTag, q }))
  );
  console.log(`🌍 Reforzando 7 bóvedas musicales (${tasks.length} joyas por década, US$ 0)...`);

  const winners = new Map();
  for (let i = 0; i < tasks.length; i += 14) {
    const res = await Promise.all(
      tasks.slice(i, i + 14).map((t) => findOne(t.tag, t.decadeTag, t.q))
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
  const byTag = {};

  for (const v of verified) {
    byTag[v.tag] = (byTag[v.tag] || 0) + 1;
    const ex = exMap.get(v.video_id);
    if (ex && ex.embeddable !== false) {
      const nextTags = Array.from(
        new Set([...(ex.tags || []), 'musica', 'musica-curada', 'joya-oculta', v.tag, v.decadeTag])
      );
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
      tags: ['musica', 'musica-curada', 'joya-oculta', v.tag, v.decadeTag],
      provider_content_id: v.video_id,
      creator_name: v.creator_name,
      canonical_url: `https://www.youtube.com/watch?v=${v.video_id}`,
      embed_url: `https://www.youtube.com/embed/${v.video_id}`,
      thumbnail_url: `https://i.ytimg.com/vi/${v.video_id}/hqdefault.jpg`,
      duration_seconds: v.duration_seconds,
      views: 250000,
      language: 'en',
      content_state: 'active',
      embeddable: true,
      source_verified: true,
      source: 'vault_expansion_v2',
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

  console.log(`\n🌍 REFUERZO DE BÓVEDAS COMPLETADO (promovidas=${promoted}, nuevas=+${inserted}):`);
  for (const [k, cnt] of Object.entries(byTag).sort()) {
    console.log(`   • ${k}: ${cnt} temas verificados`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

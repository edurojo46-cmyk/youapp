/**
 * ATLAS EXPERT BRIDGES GRAPH V1 — «Puentes de DJs y Melómanos» (US$ 0)
 *
 * Conecta artistas y escenas según linaje real de coleccionistas (FIP / NTS / KEXP / Gilles Peterson),
 * no según recomendaciones masivas genéricas.
 * Ejemplo: Etta James → Irma Thomas, Bettye LaVette, Sharon Jones & The Dap-Kings, Charles Bradley, Thee Sacred Souls.
 */

export interface ExpertBridgeNode {
  re: RegExp;
  label: string;
  bridges: string[];
}

const EXPERT_BRIDGES: ExpertBridgeNode[] = [
  {
    re: /\betta\s+james\b/i,
    label: 'Soul & Blues de Chicago',
    bridges: ['Irma Thomas', 'Sharon Jones & The Dap-Kings', 'Charles Bradley', 'Bettye LaVette', 'Thee Sacred Souls']
  },
  {
    re: /\baretha\s+franklin\b/i,
    label: 'Reinas del Soul Clásico',
    bridges: ['Etta James', 'Otis Redding', 'Mavis Staples', 'Donny Hathaway', 'Nina Simone']
  },
  {
    re: /\bnina\s+simone\b/i,
    label: 'Jazz Vocal & Rebeldía',
    bridges: ['Billie Holiday', 'Abbey Lincoln', 'Gil Scott-Heron', 'Roberta Flack', 'Terry Callier']
  },
  {
    re: /\botis\s+redding\b/i,
    label: 'Soul Sureño (Stax / Memphis)',
    bridges: ['Sam Cooke', 'Al Green', 'Charles Bradley', 'Lee Fields', 'Wilson Pickett']
  },
  {
    re: /\bbillie\s+holiday\b/i,
    label: 'Jazz Vocal Íntimo',
    bridges: ['Chet Baker', 'Sarah Vaughan', 'Ella Fitzgerald', 'Nina Simone', 'Bill Evans']
  },
  {
    re: /\bamy\s+winehouse\b/i,
    label: 'Retro-Soul Analógico',
    bridges: ['Sharon Jones & The Dap-Kings', 'Etta James', 'Leon Bridges', 'Cleo Sol', 'Thee Sacred Souls']
  },
  {
    re: /\bmulatu\s+astatke|hailu\s+mergia\b/i,
    label: 'Ethio-Jazz & Groove Africano',
    bridges: ['Hailu Mergia', 'Mahmoud Ahmed', 'The Heliocentrics', 'Cymande', 'Fela Kuti']
  },
  {
    re: /\balice\s+coltrane|pharoah\s+sanders\b/i,
    label: 'Spiritual Jazz',
    bridges: ['Dorothy Ashby', 'Yusef Lateef', 'Lonnie Liston Smith', 'Kamasi Washington', 'Sun Ra']
  },
  {
    re: /\bcortex\b/i,
    label: 'Jazz-Funk & Rare Groove',
    bridges: ['Donald Byrd', 'Roy Ayers', 'Cymande', 'Azymuth', 'Arthur Verocai']
  },
  {
    re: /\bmarvin\s+gaye|al\s+green|bill\s+withers|stevie\s+wonder|sam\s+cooke\b/i,
    label: 'Soul Clásico de Oro',
    bridges: ['Curtis Mayfield', 'Donny Hathaway', 'Bobby Womack', 'Michael Kiwanuka', 'Leon Bridges']
  },
  {
    re: /\bcharly\s+garc[ií]a|ser[uú]\s+gir[aá]n\b/i,
    label: 'Rock Argentino de Culto',
    bridges: ['Luis Alberto Spinetta', 'La Máquina de Hacer Pájaros', 'Fito Páez', 'Gustavo Cerati', 'Eduardo Mateo']
  },
  {
    re: /\bspinetta|almendra|pescado\s+rabioso|invisible\b/i,
    label: 'Poesía & Rock Rioplatense',
    bridges: ['Charly García', 'Eduardo Mateo', 'Gustavo Cerati', 'Fito Páez', 'Aca Seca Trío']
  },
  {
    re: /\bsoda\s+stereo|cerati\b/i,
    label: 'Elegancia Rock Latino',
    bridges: ['Charly García', 'Spinetta', 'Babasónicos', 'Fito Páez', 'Jorge Drexler']
  },
  {
    re: /\bredondos|patricio\s+rey|indio\s+solari\b/i,
    label: 'Rock Independiente Argentino',
    bridges: ['Sumo', 'Divididos', 'Charly García', 'La Renga', 'Manal']
  },
  {
    re: /\bpiazzolla\b/i,
    label: 'Tango de Vanguardia',
    bridges: ['Dino Saluzzi', 'Osvaldo Pugliese', 'Aníbal Troilo', 'Gotan Project', 'Astor Piazzolla Quinteto']
  },
  {
    re: /\bmercedes\s+sosa|atahualpa\s+yupanqui\b/i,
    label: 'Folklore Profundo de América',
    bridges: ['Atahualpa Yupanqui', 'Chango Spasiuk', 'Aca Seca Trío', 'Jorge Fandermole', 'Chavela Vargas']
  },
  {
    re: /\btim\s+maia|jorge\s+ben|milton\s+nascimento|arthur\s+verocai|marcos\s+valle\b/i,
    label: 'Brasil 70s & MPB de Culto',
    bridges: ['Arthur Verocai', 'Marcos Valle', 'Azymuth', 'Elis Regina', 'Banda Black Rio']
  },
  {
    re: /\btatsuro\s+yamashita|mariya\s+takeuchi|ryo\s+fukui|casiopea\b/i,
    label: 'Tokio City Pop & Jazz',
    bridges: ['Taeko Onuki', 'Anri', 'Ryo Fukui', 'Casiopea', 'Hiroshi Yoshimura']
  },
  {
    re: /\bkhruangbin|alt[ıi]n\s+g[uü]n|tinariwen|fela\s+kuti|witch\b/i,
    label: 'Psicodelia Global & Groove',
    bridges: ['Altın Gün', 'Hermanos Gutiérrez', 'Tinariwen', 'Mulatu Astatke', 'Los Mirlos']
  },
  {
    re: /\bmiles\s+davis|john\s+coltrane|bill\s+evans|chet\s+baker\b/i,
    label: 'Maestros Blue Note & Jazz',
    bridges: ['Ahmad Jamal', 'Wayne Shorter', 'Grant Green', 'Herbie Hancock', 'Keith Jarrett']
  },
  {
    re: /\bbuena\s+vista|celia\s+cruz|h[eé]ctor\s+lavoe|rub[eé]n\s+blades\b/i,
    label: 'Cuba, Bolero & Salsa Brava',
    bridges: ['Omara Portuondo', 'Compay Segundo', 'Willie Colón', 'Bola de Nieve', 'Natalia Lafourcade']
  },
  {
    re: /\bpink\s+floyd|dire\s+straits|fleetwood\s+mac|david\s+bowie|supertramp\b/i,
    label: 'Rock Clásico Audiófilo',
    bridges: ['Steely Dan', 'Talking Heads', 'Supertramp', 'Alan Parsons Project', 'Santana']
  }
];

export function findExpertBridgesForTrack(
  title?: string | null,
  channelName?: string | null
): { label: string; bridges: string[] } | null {
  const hay = `${title || ''} ${channelName || ''}`.trim();
  if (!hay) return null;
  for (const node of EXPERT_BRIDGES) {
    if (node.re.test(hay)) {
      // Filtrar el mismo artista que ya está sonando para proponer siempre puentes nuevos
      const normHay = hay.toLowerCase();
      const filtered = node.bridges.filter((b) => !normHay.includes(b.toLowerCase().split(' ')[0]));
      return {
        label: node.label,
        bridges: (filtered.length > 0 ? filtered : node.bridges).slice(0, 4)
      };
    }
  }
  return null;
}

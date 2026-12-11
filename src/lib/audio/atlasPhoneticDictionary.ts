/**
 * YOUAPP TV — Diccionario Fonético Maestro para ATLAS (Antonia / Carina / Álvaro)
 *
 * Convierte marcas, siglas, números romanos, décadas, términos de cine/música y
 * nombres extranjeros a escritura fonética natural en español rioplatense antes de
 * enviar el texto a Deepgram Aura-2 / Piper TTS.
 *
 * Regla de oro: NO altera el texto visible en pantalla, solo el audio hablado.
 */

interface PhoneticRule {
  pattern: RegExp;
  replacement: string;
}

const PHONETIC_RULES: PhoneticRule[] = [
  // 1. Marca YOUAPP y dominios (siempre primero, antes de siglas sueltas)
  { pattern: /\byouapptv\.com\b/gi, replacement: 'Yu Ap Te Vé punto com' },
  { pattern: /\bYOUAPPTV\b/gi, replacement: 'Yu Ap Te Vé' },
  { pattern: /\bYOUAPP\s+TV\b/gi, replacement: 'Yu Ap Te Vé' },
  { pattern: /\bYOUAPP\b/gi, replacement: 'Yu Ap' },
  { pattern: /\bTV\b/g, replacement: 'Te Vé' },

  // 2. Plataformas digitales y marcas frecuentes
  { pattern: /\bYouTube\b/gi, replacement: 'Yutub' },
  { pattern: /\bSpotify\b/gi, replacement: 'Espotifai' },
  { pattern: /\bNetflix\b/gi, replacement: 'Nétflix' },
  { pattern: /\bTikTok\b/gi, replacement: 'Tiktoc' },
  { pattern: /\bWhatsApp\b/gi, replacement: 'Uatsap' },
  { pattern: /\bInstagram\b/gi, replacement: 'Ínstagram' },
  { pattern: /\bFacebook\b/gi, replacement: 'Féisbuc' },
  { pattern: /\bGoogle\b/gi, replacement: 'Gúgel' },
  { pattern: /\bApple\b/gi, replacement: 'Ápel' },
  { pattern: /\bDisney\b/gi, replacement: 'Dísnei' },

  // 3. Siglas de noticias, canales y geografía (detectadas en resúmenes reales)
  { pattern: /\bCABA\b/g, replacement: 'Ciudad de Buenos Aires' },
  { pattern: /\bEE\.?\s?UU\.?\b/gi, replacement: 'Estados Unidos' },
  { pattern: /\bUSA\b/g, replacement: 'Estados Unidos' },
  { pattern: /\bUK\b/g, replacement: 'Reino Unido' },
  { pattern: /\bNYC\b/g, replacement: 'Nueva York' },
  { pattern: /\bBCRA\b/g, replacement: 'Banco Central' },
  { pattern: /\bARCA\b/g, replacement: 'Arca' },
  { pattern: /\bANSES\b/g, replacement: 'Anses' },
  { pattern: /\bAFA\b/g, replacement: 'Afa' },
  { pattern: /\bYPF\b/g, replacement: 'I Pe Efe' },
  { pattern: /\bFMI\b/g, replacement: 'Efe Eme I' },
  { pattern: /\bDNU\b/g, replacement: 'De Ene U' },
  { pattern: /\bINDEC\b/gi, replacement: 'Indéc' },
  { pattern: /\bAMBA\b/g, replacement: 'Ámba' },
  { pattern: /\bPAMI\b/g, replacement: 'Pámi' },
  { pattern: /\bSUBE\b/g, replacement: 'Súbe' },
  { pattern: /\bCONMEBOL\b/gi, replacement: 'Conmeból' },
  { pattern: /\bFIFA\b/g, replacement: 'Fífa' },
  { pattern: /\bMERCOSUR\b/gi, replacement: 'Mercosúr' },
  { pattern: /\bWall\s+Street\b/gi, replacement: 'Uol Estrít' },
  // Nombres propios frecuentes en noticias de Argentina e internacionales
  { pattern: /\bMilei\b/gi, replacement: 'Miléi' },
  { pattern: /\bKicillof\b/gi, replacement: 'Kicilóf' },
  { pattern: /\bBullrich\b/gi, replacement: 'Búlrich' },
  { pattern: /\bSturzenegger\b/gi, replacement: 'Esturzenéguer' },
  { pattern: /\bKirchner\b/gi, replacement: 'Kírchner' },
  { pattern: /\bPiazzolla\b/gi, replacement: 'Piasóla' },
  { pattern: /\bSpinetta\b/gi, replacement: 'Espinéta' },
  { pattern: /\bCharly\b/gi, replacement: 'Chárli' },
  { pattern: /\bDonald\s+Trump\b/gi, replacement: 'Dónald Tramp' },
  { pattern: /\bTrump\b/gi, replacement: 'Tramp' },
  { pattern: /\bBiden\b/gi, replacement: 'Báiden' },
  { pattern: /\bElon\s+Musk\b/gi, replacement: 'Ílon Mask' },
  { pattern: /\bMusk\b/gi, replacement: 'Mask' },
  { pattern: /\bZelensky\b/gi, replacement: 'Selénski' },
  { pattern: /\biPhone\b/gi, replacement: 'Áifon' },
  { pattern: /\bBitcoin\b/gi, replacement: 'Bítcoin' },
  { pattern: /\bDW\b/g, replacement: 'Doiche Vele' },
  { pattern: /\bPBS\b/g, replacement: 'Pi Bi Es' },
  { pattern: /\bBBC\b/g, replacement: 'Be Be Ce' },
  { pattern: /\bCNN\b/g, replacement: 'Ce Ene Ene' },
  { pattern: /\bMTV\b/g, replacement: 'Em Ti Vi' },
  { pattern: /\bNPR\b/g, replacement: 'En Pi Ar' },
  { pattern: /\bHBO\b/g, replacement: 'Ache Be O' },
  { pattern: /\bESPN\b/g, replacement: 'I Es Pi En' },
  { pattern: /\bIA\b/g, replacement: 'inteligencia artificial' },
  { pattern: /\bAI\b/g, replacement: 'inteligencia artificial' },
  { pattern: /\bDJ\b/g, replacement: 'di yei' },
  { pattern: /\bFM\b/g, replacement: 'efe eme' },
  { pattern: /\bLP\b/g, replacement: 'ele pe' },
  { pattern: /\bEP\b/g, replacement: 'e pe' },
  { pattern: /\bCD\b/g, replacement: 'ce de' },
  { pattern: /\bDVD\b/g, replacement: 'de ve de' },

  // 4. Etiquetas técnicas de video (limpiar basura de títulos YouTube)
  { pattern: /\b(?:Full\s+HD|HD\s+1080p|1080p|720p|2160p|UHD)\b/gi, replacement: '' },
  { pattern: /\b4K\b/gi, replacement: 'cuatro ka' },
  { pattern: /\bHD\b/g, replacement: 'alta definición' },

  // 5. Siglos y números romanos frecuentes en historia y cine
  { pattern: /\bsiglo\s+XXI\b/gi, replacement: 'siglo veintiuno' },
  { pattern: /\bsiglo\s+XX\b/gi, replacement: 'siglo veinte' },
  { pattern: /\bsiglo\s+XIX\b/gi, replacement: 'siglo diecinueve' },
  { pattern: /\bsiglo\s+XVIII\b/gi, replacement: 'siglo dieciocho' },
  { pattern: /\bsiglo\s+XVII\b/gi, replacement: 'siglo diecisiete' },
  { pattern: /\bsiglo\s+XVI\b/gi, replacement: 'siglo dieciséis' },
  { pattern: /\bsiglo\s+XV\b/gi, replacement: 'siglo quince' },
  { pattern: /\bVIII\b/g, replacement: 'ocho' },
  { pattern: /\bVII\b/g, replacement: 'siete' },
  { pattern: /\bIII\b/g, replacement: 'tres' },
  { pattern: /\bII\b/g, replacement: 'dos' },

  // 6. Décadas en inglés (50s, 60s, 70s, 80s, 90s, 2000s)
  { pattern: /\b(?:los\s+)?2000s\b/gi, replacement: 'los dos mil' },
  { pattern: /\b(?:los\s+)?90s\b/gi, replacement: 'los noventa' },
  { pattern: /\b(?:los\s+)?80s\b/gi, replacement: 'los ochenta' },
  { pattern: /\b(?:los\s+)?70s\b/gi, replacement: 'los setenta' },
  { pattern: /\b(?:los\s+)?60s\b/gi, replacement: 'los sesenta' },
  { pattern: /\b(?:los\s+)?50s\b/gi, replacement: 'los cincuenta' },

  // 7. Cine, documentales y cultura (top detectados en atlas_video_summaries)
  { pattern: /\bNational\s+Geographic\b/gi, replacement: 'Náshonal Yeográfic' },
  { pattern: /\bthrillers\b/gi, replacement: 'trílers' },
  { pattern: /\bthriller\b/gi, replacement: 'tríler' },
  { pattern: /\bslashers\b/gi, replacement: 'esláshers' },
  { pattern: /\bslasher\b/gi, replacement: 'eslásher' },
  { pattern: /\bwesterns\b/gi, replacement: 'uésterns' },
  { pattern: /\bwestern\b/gi, replacement: 'uéstern' },
  { pattern: /\bsoundtrack\b/gi, replacement: 'banda sonora' },
  { pattern: /\bremake\b/gi, replacement: 'riméik' },
  { pattern: /\bbiopic\b/gi, replacement: 'biópic' },
  { pattern: /\bblockbuster\b/gi, replacement: 'blócbaster' },
  { pattern: /\bstreaming\b/gi, replacement: 'estríming' },
  { pattern: /\bpodcast\b/gi, replacement: 'pódcast' },
  { pattern: /\bHitchcock\b/gi, replacement: 'Jíchcoc' },
  { pattern: /\bHalloween\b/gi, replacement: 'Jálouin' },
  { pattern: /\bHollywood\b/gi, replacement: 'Jóliud' },
  { pattern: /\bBroadway\b/gi, replacement: 'Bróduei' },
  { pattern: /\bAttenborough\b/gi, replacement: 'Átenboro' },
  { pattern: /\bShakespeare\b/gi, replacement: 'Shéikspir' },
  { pattern: /\bSpielberg\b/gi, replacement: 'Espílberg' },
  { pattern: /\bScorsese\b/gi, replacement: 'Escorsese' },
  { pattern: /\bKubrick\b/gi, replacement: 'Kúbric' },
  { pattern: /\bOrson\s+Welles\b/gi, replacement: 'Órson Uéls' },
  { pattern: /\bClint\s+Eastwood\b/gi, replacement: 'Clint Ístud' },
  { pattern: /\bWoody\s+Allen\b/gi, replacement: 'Údi Álen' },
  { pattern: /\bJohn\s+Wayne\b/gi, replacement: 'Yon Uéin' },
  { pattern: /\bWayne\b/gi, replacement: 'Uéin' },
  { pattern: /\bStewart\b/gi, replacement: 'Estíuart' },
  { pattern: /\bMurphy\b/gi, replacement: 'Mérfi' },

  // 8. Bandas, artistas y ciclos musicales internacionales
  { pattern: /\bTiny\s+Desk\b/gi, replacement: 'Taini Desk' },
  { pattern: /\bRolling\s+Stones\b/gi, replacement: 'Rolin Stouns' },
  { pattern: /\bThe\s+Beatles\b/gi, replacement: 'Los Bitels' },
  { pattern: /\bBeatles\b/gi, replacement: 'Bitels' },
  { pattern: /\bPink\s+Floyd\b/gi, replacement: 'Pink Floid' },
  { pattern: /\bQueen\b/gi, replacement: 'Cuin' },
  { pattern: /\bLed\s+Zeppelin\b/gi, replacement: 'Led Sepelin' },
  { pattern: /\bDeep\s+Purple\b/gi, replacement: 'Dip Perpel' },
  { pattern: /\bBlack\s+Sabbath\b/gi, replacement: 'Blac Sábat' },
  { pattern: /\bIron\s+Maiden\b/gi, replacement: 'Áiron Méiden' },
  { pattern: /\bGuns\s+N['’]?\s*Roses\b/gi, replacement: 'Gans an Róuses' },
  { pattern: /\bRed\s+Hot\s+Chili\s+Peppers\b/gi, replacement: 'Red Jot Chili Pépers' },
  { pattern: /\bRadiohead\b/gi, replacement: 'Réidiojed' },
  { pattern: /\bColdplay\b/gi, replacement: 'Cóuldplei' },
  { pattern: /\bDepeche\s+Mode\b/gi, replacement: 'Depésh Moud' },
  { pattern: /\bFleetwood\s+Mac\b/gi, replacement: 'Flítud Mac' },
  { pattern: /\bTalking\s+Heads\b/gi, replacement: 'Tóking Jeds' },
  { pattern: /\bThe\s+Cure\b/gi, replacement: 'De Kiur' },
  { pattern: /\bThe\s+Doors\b/gi, replacement: 'De Dors' },
  { pattern: /\bThe\s+Police\b/gi, replacement: 'De Polís' },
  { pattern: /\bThe\s+Smiths\b/gi, replacement: 'De Esmits' },
  { pattern: /\bDire\s+Straits\b/gi, replacement: 'Dáier Estréits' },
  { pattern: /\bSupertramp\b/gi, replacement: 'Súpertramp' },
  { pattern: /\bBee\s+Gees\b/gi, replacement: 'Bi Yis' },
  { pattern: /\bBeach\s+Boys\b/gi, replacement: 'Bich Bois' },
  { pattern: /\bAerosmith\b/gi, replacement: 'Éirosmit' },
  { pattern: /\bBon\s+Jovi\b/gi, replacement: 'Bon Yóvi' },
  { pattern: /\bDavid\s+Bowie\b/gi, replacement: 'Déivid Bóui' },
  { pattern: /\bBowie\b/gi, replacement: 'Bóui' },
  { pattern: /\bJimi\s+Hendrix\b/gi, replacement: 'Yimi Jéndrix' },
  { pattern: /\bHendrix\b/gi, replacement: 'Jéndrix' },
  { pattern: /\bMichael\s+Jackson\b/gi, replacement: 'Máikel Yácson' },
  { pattern: /\bStevie\s+Wonder\b/gi, replacement: 'Estívi Uónder' },
  { pattern: /\bAmy\s+Winehouse\b/gi, replacement: 'Éimi Uáinjaus' },
  { pattern: /\bDaft\s+Punk\b/gi, replacement: 'Daft Pank' },
  { pattern: /\bBob\s+Marley\b/gi, replacement: 'Bob Márlei' },
  { pattern: /\bMiles\s+Davis\b/gi, replacement: 'Máils Déivis' },
  { pattern: /\bJohn\s+Coltrane\b/gi, replacement: 'Yon Coltréin' },
  { pattern: /\bB\.?\s?B\.?\s+King\b/gi, replacement: 'Bi Bi King' },
  { pattern: /\bCreedence\b/gi, replacement: 'Crídens' },
  { pattern: /\bAC\/DC\b/gi, replacement: 'Ei Ci Di Ci' },
  { pattern: /\bU2\b/g, replacement: 'Iu Tu' },
  { pattern: /\bR\.E\.M\.?\b/g, replacement: 'Ar I Em' },

  // 9. Géneros y palabras musicales frecuentes
  { pattern: /\bHip[\s-]?Hop\b/gi, replacement: 'Jip Jop' },
  { pattern: /\bR&B\b/gi, replacement: 'Ar an Bi' },
  { pattern: /\bLo[\s-]?Fi\b/gi, replacement: 'Lou Fai' },
  { pattern: /\bK[\s-]?Pop\b/gi, replacement: 'Kei Pop' },
  { pattern: /\bJ[\s-]?Pop\b/gi, replacement: 'Yei Pop' },
  { pattern: /\bBlues\b/gi, replacement: 'blus' },
  { pattern: /\bJazz\b/gi, replacement: 'yas' },
  { pattern: /\bSoul\b/gi, replacement: 'soul' },
  { pattern: /\bFunk\b/gi, replacement: 'fank' },
  { pattern: /\bGroove\b/gi, replacement: 'gruv' },
  { pattern: /\bSwing\b/gi, replacement: 'suing' },
  { pattern: /\bLounge\b/gi, replacement: 'launsh' },
  { pattern: /\bIndie\b/gi, replacement: 'indi' },
  { pattern: /\bUnplugged\b/gi, replacement: 'desenchufado' },
  { pattern: /\bAcoustic\b/gi, replacement: 'acústico' },
  { pattern: /\bLive\b/gi, replacement: 'en vivo' },
  { pattern: /\bRemastered\b/gi, replacement: 'remasterizado' },
  { pattern: /\bOfficial\s+Video\b/gi, replacement: 'video oficial' },
  { pattern: /\bOfficial\s+Audio\b/gi, replacement: 'audio oficial' },
  { pattern: /\bFull\s+Album\b/gi, replacement: 'álbum completo' },
  { pattern: /\bGreatest\s+Hits\b/gi, replacement: 'grandes éxitos' },
  { pattern: /\bFeat\.?\b/gi, replacement: 'con' },
  { pattern: /\bFt\.?\b/gi, replacement: 'con' },
  { pattern: /\bVs\.?\b/gi, replacement: 'versus' },
];

/**
 * Baja a minúsculas palabras en MAYÚSCULAS SOSTENIDAS de 5+ letras
 * (como "PELÍCULA", "ESPAÑOL", "COMPLETA", "GRATIS") para evitar que
 * los motores TTS las deletreen o corten sílabas.
 */
function softenShoutedCaps(text: string): string {
  return text.replace(/\b[A-ZÁÉÍÓÚÑÜ]{5,}\b/g, (word) => {
    // Conservar marcas ya manejadas antes o después si fuera necesario
    if (/^(YOUAPP|YOUAPPTV|ATLAS|ANSES|UNESCO)$/.test(word)) return word;
    return word.toLowerCase();
  });
}

/**
 * Aplica el diccionario fonético completo de ATLAS a un texto ya limpio de HTML.
 */
export function applyAtlasPhoneticDictionary(input: string): string {
  let out = String(input || '');
  for (const rule of PHONETIC_RULES) {
    out = out.replace(rule.pattern, rule.replacement);
  }
  out = softenShoutedCaps(out);
  return out;
}

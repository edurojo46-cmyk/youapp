import type { PortalFeedDef } from './youLecturasStore';

export interface LecturasCountryDef {
  code: string;
  name: string;
  flag: string;
  portals: PortalFeedDef[];
}

function gnewsPortal(
  id: string,
  name: string,
  domain: string,
  gl: string,
  hl = 'es-419',
  homeUrl?: string,
  directRssUrl?: string
): PortalFeedDef {
  const ceid = `${gl}:${hl === 'pt-BR' ? 'pt-419' : 'es-419'}`;
  const gnewsUrl = `https://news.google.com/rss/search?q=site:${encodeURIComponent(domain)}&hl=${hl}&gl=${gl}&ceid=${ceid}`;
  return {
    id,
    name,
    domain,
    homeUrl: homeUrl || `https://${domain}/`,
    rssUrl: directRssUrl || gnewsUrl,
    fallbackRssUrl: directRssUrl ? gnewsUrl : undefined
  };
}

export const LATAM_COUNTRIES: LecturasCountryDef[] = [
  {
    code: 'AR',
    name: 'Argentina',
    flag: '🇦🇷',
    portals: [] // Argentina usa PORTAL_FEED_DEFS (15 medios + medios agregados por el usuario)
  },
  {
    code: 'UY',
    name: 'Uruguay',
    flag: '🇺🇾',
    portals: [
      gnewsPortal('uy-elpais', 'El País (UY)', 'elpais.com.uy', 'UY', 'es-419', undefined, 'https://www.elpais.com.uy/rss/'),
      gnewsPortal('uy-elobservador', 'El Observador', 'elobservador.com.uy', 'UY', 'es-419', undefined, 'https://www.elobservador.com.uy/rss/pages/home.xml'),
      gnewsPortal('uy-montevideo', 'Montevideo Portal', 'montevideo.com.uy', 'UY', 'es-419', undefined, 'https://www.montevideo.com.uy/anxml.aspx?59'),
      gnewsPortal('uy-ladiaria', 'la diaria', 'ladiaria.com.uy', 'UY'),
      gnewsPortal('uy-subrayado', 'Subrayado', 'subrayado.com.uy', 'UY')
    ]
  },
  {
    code: 'CL',
    name: 'Chile',
    flag: '🇨🇱',
    portals: [
      gnewsPortal('cl-cooperativa', 'Cooperativa', 'cooperativa.cl', 'CL', 'es-419', undefined, 'https://www.cooperativa.cl/noticias/site/tax/port/all/rss____1.xml'),
      gnewsPortal('cl-emol', 'Emol', 'emol.com', 'CL'),
      gnewsPortal('cl-latercera', 'La Tercera', 'latercera.com', 'CL'),
      gnewsPortal('cl-biobio', 'BioBioChile', 'biobiochile.cl', 'CL'),
      gnewsPortal('cl-mostrador', 'El Mostrador', 'elmostrador.cl', 'CL')
    ]
  },
  {
    code: 'BR',
    name: 'Brasil',
    flag: '🇧🇷',
    portals: [
      gnewsPortal('br-g1', 'G1', 'g1.globo.com', 'BR', 'pt-BR', undefined, 'https://g1.globo.com/rss/g1/'),
      gnewsPortal('br-oglobo', 'O Globo', 'oglobo.globo.com', 'BR', 'pt-BR', undefined, 'https://oglobo.globo.com/rss/oglobo/'),
      gnewsPortal('br-uol', 'UOL Notícias', 'noticias.uol.com.br', 'BR', 'pt-BR', undefined, 'https://rss.uol.com.br/feed/noticias.xml'),
      gnewsPortal('br-folha', 'Folha de S.Paulo', 'folha.uol.com.br', 'BR', 'pt-BR', undefined, 'https://feeds.folha.uol.com.br/emcimadahora/rss091.xml'),
      gnewsPortal('br-estadao', 'Estadão', 'estadao.com.br', 'BR', 'pt-BR')
    ]
  },
  {
    code: 'PY',
    name: 'Paraguay',
    flag: '🇵🇾',
    portals: [
      gnewsPortal('py-abc', 'ABC Color', 'abc.com.py', 'PY'),
      gnewsPortal('py-ultimahora', 'Última Hora', 'ultimahora.com', 'PY'),
      gnewsPortal('py-lanacion', 'La Nación (PY)', 'lanacion.com.py', 'PY'),
      gnewsPortal('py-hoy', 'Hoy (PY)', 'hoy.com.py', 'PY'),
      gnewsPortal('py-elnacional', 'El Nacional (PY)', 'elnacional.com.py', 'PY')
    ]
  },
  {
    code: 'BO',
    name: 'Bolivia',
    flag: '🇧🇴',
    portals: [
      gnewsPortal('bo-lostiempos', 'Los Tiempos', 'lostiempos.com', 'BO', 'es-419', undefined, 'https://www.lostiempos.com/rss/ultimas'),
      gnewsPortal('bo-eldeber', 'El Deber', 'eldeber.com.bo', 'BO'),
      gnewsPortal('bo-larazon', 'La Razón (BO)', 'la-razon.com', 'BO'),
      gnewsPortal('bo-correodelsur', 'Correo del Sur', 'correodelsur.com', 'BO'),
      gnewsPortal('bo-erbol', 'Erbol', 'erbol.com.bo', 'BO', 'es-419', undefined, 'https://erbol.com.bo/rss.xml')
    ]
  },
  {
    code: 'PE',
    name: 'Perú',
    flag: '🇵🇪',
    portals: [
      gnewsPortal('pe-rpp', 'RPP Noticias', 'rpp.pe', 'PE', 'es-419', undefined, 'https://rpp.pe/feed'),
      gnewsPortal('pe-elcomercio', 'El Comercio', 'elcomercio.pe', 'PE'),
      gnewsPortal('pe-larepublica', 'La República', 'larepublica.pe', 'PE'),
      gnewsPortal('pe-gestion', 'Gestión', 'gestion.pe', 'PE'),
      gnewsPortal('pe-peru21', 'Perú21', 'peru21.pe', 'PE')
    ]
  },
  {
    code: 'EC',
    name: 'Ecuador',
    flag: '🇪🇨',
    portals: [
      gnewsPortal('ec-elcomercio', 'El Comercio (EC)', 'elcomercio.com', 'EC', 'es-419', undefined, 'https://www.elcomercio.com/feed/'),
      gnewsPortal('ec-eluniverso', 'El Universo', 'eluniverso.com', 'EC'),
      gnewsPortal('ec-primicias', 'Primicias', 'primicias.ec', 'EC'),
      gnewsPortal('ec-expreso', 'Expreso', 'expreso.ec', 'EC'),
      gnewsPortal('ec-ecuavisa', 'Ecuavisa', 'ecuavisa.com', 'EC')
    ]
  },
  {
    code: 'CO',
    name: 'Colombia',
    flag: '🇨🇴',
    portals: [
      gnewsPortal('co-eltiempo', 'El Tiempo', 'eltiempo.com', 'CO', 'es-419', undefined, 'https://www.eltiempo.com/rss/colombia.xml'),
      gnewsPortal('co-elcolombiano', 'El Colombiano', 'elcolombiano.com', 'CO', 'es-419', undefined, 'https://www.elcolombiano.com/rss/Colombia.xml'),
      gnewsPortal('co-elespectador', 'El Espectador', 'elespectador.com', 'CO'),
      gnewsPortal('co-semana', 'Semana', 'semana.com', 'CO'),
      gnewsPortal('co-caracol', 'Caracol Radio', 'caracol.com.co', 'CO')
    ]
  },
  {
    code: 'VE',
    name: 'Venezuela',
    flag: '🇻🇪',
    portals: [
      gnewsPortal('ve-talcual', 'TalCual', 'talcualdigital.com', 'VE', 'es-419', undefined, 'https://talcualdigital.com/feed/'),
      gnewsPortal('ve-ultimasnoticias', 'Últimas Noticias', 'ultimasnoticias.com.ve', 'VE', 'es-419', undefined, 'https://ultimasnoticias.com.ve/feed/'),
      gnewsPortal('ve-elnacional', 'El Nacional', 'elnacional.com', 'VE', 'es-419', undefined, 'https://www.elnacional.com/feed/'),
      gnewsPortal('ve-efectococuyo', 'Efecto Cocuyo', 'efectococuyo.com', 'VE'),
      gnewsPortal('ve-elpitazo', 'El Pitazo', 'elpitazo.net', 'VE')
    ]
  },
  {
    code: 'MX',
    name: 'México',
    flag: '🇲🇽',
    portals: [
      gnewsPortal('mx-eluniversal', 'El Universal', 'eluniversal.com.mx', 'MX', 'es-419', undefined, 'https://www.eluniversal.com.mx/arc/outboundfeeds/rss/'),
      gnewsPortal('mx-lajornada', 'La Jornada', 'jornada.com.mx', 'MX', 'es-419', undefined, 'https://www.jornada.com.mx/rss/edicion.xml'),
      gnewsPortal('mx-reforma', 'Reforma', 'reforma.com', 'MX'),
      gnewsPortal('mx-milenio', 'Milenio', 'milenio.com', 'MX'),
      gnewsPortal('mx-animalpolitico', 'Animal Político', 'animalpolitico.com', 'MX')
    ]
  },
  {
    code: 'PA',
    name: 'Panamá',
    flag: '🇵🇦',
    portals: [
      gnewsPortal('pa-laprensa', 'La Prensa (PA)', 'prensa.com', 'PA'),
      gnewsPortal('pa-laestrella', 'La Estrella', 'laestrella.com.pa', 'PA'),
      gnewsPortal('pa-tvn', 'TVN Noticias', 'tvn-2.com', 'PA'),
      gnewsPortal('pa-telemetro', 'Telemetro', 'telemetro.com', 'PA'),
      gnewsPortal('pa-critica', 'Crítica', 'critica.com.pa', 'PA')
    ]
  },
  {
    code: 'CR',
    name: 'Costa Rica',
    flag: '🇨🇷',
    portals: [
      gnewsPortal('cr-semanario', 'Semanario UCR', 'semanariouniversidad.com', 'CR', 'es-419', undefined, 'https://semanariouniversidad.com/feed/'),
      gnewsPortal('cr-lanacion', 'La Nación (CR)', 'nacion.com', 'CR'),
      gnewsPortal('cr-crhoy', 'CRHoy', 'crhoy.com', 'CR'),
      gnewsPortal('cr-teletica', 'Teletica', 'teletica.com', 'CR'),
      gnewsPortal('cr-delfino', 'Delfino', 'delfino.cr', 'CR')
    ]
  },
  {
    code: 'DO',
    name: 'Rep. Dominicana',
    flag: '🇩🇴',
    portals: [
      gnewsPortal('do-diariolibre', 'Diario Libre', 'diariolibre.com', 'DO', 'es-419', undefined, 'https://www.diariolibre.com/rss/portada.xml'),
      gnewsPortal('do-elnacional', 'El Nacional (DO)', 'elnacional.com.do', 'DO', 'es-419', undefined, 'https://elnacional.com.do/feed/'),
      gnewsPortal('do-listin', 'Listín Diario', 'listindiario.com', 'DO'),
      gnewsPortal('do-hoy', 'Hoy (DO)', 'hoy.com.do', 'DO'),
      gnewsPortal('do-cdn', 'CDN', 'cdn.com.do', 'DO')
    ]
  },
  {
    code: 'GT',
    name: 'Guatemala',
    flag: '🇬🇹',
    portals: [
      gnewsPortal('gt-lahora', 'La Hora', 'lahora.gt', 'GT', 'es-419', undefined, 'https://lahora.gt/feed/'),
      gnewsPortal('gt-prensalibre', 'Prensa Libre', 'prensalibre.com', 'GT'),
      gnewsPortal('gt-republica', 'República (GT)', 'republica.gt', 'GT'),
      gnewsPortal('gt-soy502', 'Soy502', 'soy502.com', 'GT'),
      gnewsPortal('gt-emisoras', 'Emisoras Unidas', 'emisorasunidas.com', 'GT')
    ]
  },
  {
    code: 'SV',
    name: 'El Salvador',
    flag: '🇸🇻',
    portals: [
      gnewsPortal('sv-edh', 'El Diario de Hoy', 'elsalvador.com', 'SV'),
      gnewsPortal('sv-lpg', 'La Prensa Gráfica', 'laprensagrafica.com', 'SV'),
      gnewsPortal('sv-elfaro', 'El Faro', 'elfaro.net', 'SV'),
      gnewsPortal('sv-elmundo', 'Diario El Mundo', 'diario.elmundo.sv', 'SV'),
      gnewsPortal('sv-contrapunto', 'ContraPunto', 'contrapunto.com.sv', 'SV')
    ]
  },
  {
    code: 'HN',
    name: 'Honduras',
    flag: '🇭🇳',
    portals: [
      gnewsPortal('hn-criterio', 'Criterio.hn', 'criterio.hn', 'HN', 'es-419', undefined, 'https://criterio.hn/feed/'),
      gnewsPortal('hn-laprensa', 'La Prensa (HN)', 'laprensa.hn', 'HN'),
      gnewsPortal('hn-elheraldo', 'El Heraldo', 'elheraldo.hn', 'HN'),
      gnewsPortal('hn-latribuna', 'La Tribuna', 'latribuna.hn', 'HN'),
      gnewsPortal('hn-proceso', 'Proceso Digital', 'proceso.hn', 'HN')
    ]
  },
  {
    code: 'NI',
    name: 'Nicaragua',
    flag: '🇳🇮',
    portals: [
      gnewsPortal('ni-confidencial', 'Confidencial', 'confidencial.digital', 'NI', 'es-419', undefined, 'https://confidencial.digital/feed/'),
      gnewsPortal('ni-laprensa', 'La Prensa (NI)', 'laprensani.com', 'NI'),
      gnewsPortal('ni-100noticias', '100% Noticias', '100noticias.com.ni', 'NI'),
      gnewsPortal('ni-despacho505', 'Despacho 505', 'despacho505.com', 'NI'),
      gnewsPortal('ni-articulo66', 'Artículo 66', 'articulo66.com', 'NI')
    ]
  },
  {
    code: 'CU',
    name: 'Cuba',
    flag: '🇨🇺',
    portals: [
      gnewsPortal('cu-14ymedio', '14ymedio', '14ymedio.com', 'CU', 'es-419', undefined, 'https://www.14ymedio.com/rss/'),
      gnewsPortal('cu-oncuba', 'OnCubaNews', 'oncubanews.com', 'CU', 'es-419', undefined, 'https://oncubanews.com/feed/'),
      gnewsPortal('cu-cibercuba', 'CiberCuba', 'cibercuba.com', 'CU'),
      gnewsPortal('cu-diariodecuba', 'Diario de Cuba', 'diariodecuba.com', 'CU'),
      gnewsPortal('cu-granma', 'Granma', 'granma.cu', 'CU')
    ]
  },
  {
    code: 'PR',
    name: 'Puerto Rico',
    flag: '🇵🇷',
    portals: [
      gnewsPortal('pr-metro', 'Metro PR', 'metro.pr', 'PR', 'es-419', undefined, 'https://www.metro.pr/arc/outboundfeeds/rss/'),
      gnewsPortal('pr-noticel', 'NotiCel', 'noticel.com', 'PR', 'es-419', undefined, 'https://www.noticel.com/feed/'),
      gnewsPortal('pr-elnuevodia', 'El Nuevo Día', 'elnuevodia.com', 'PR'),
      gnewsPortal('pr-primerahora', 'Primera Hora', 'primerahora.com', 'PR'),
      gnewsPortal('pr-elvocero', 'El Vocero', 'elvocero.com', 'PR')
    ]
  },
  {
    code: 'INT',
    name: 'Internacional',
    flag: '🌍',
    portals: [
      {
        id: 'int-bbc',
        name: 'BBC Mundo',
        domain: 'bbc.com',
        homeUrl: 'https://www.bbc.com/mundo',
        rssUrl: 'https://feeds.bbci.co.uk/mundo/rss.xml'
      },
      {
        id: 'int-elpais',
        name: 'El País',
        domain: 'elpais.com',
        homeUrl: 'https://elpais.com/',
        rssUrl: 'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/portada'
      },
      {
        id: 'int-dw',
        name: 'DW Español',
        domain: 'dw.com',
        homeUrl: 'https://www.dw.com/es/',
        rssUrl: 'https://rss.dw.com/xml/rss-sp-all',
        fallbackRssUrl: 'https://news.google.com/rss/search?q=site:dw.com/es&hl=es-419&gl=AR&ceid=AR:es-419'
      },
      gnewsPortal('int-cnn', 'CNN en Español', 'cnnespanol.cnn.com', 'US'),
      gnewsPortal('int-france24', 'France 24 Español', 'france24.com', 'ES', 'es-419', 'https://www.france24.com/es/')
    ]
  }
];

export function getLatamCountryByCode(code: string): LecturasCountryDef {
  return LATAM_COUNTRIES.find((c) => c.code === code) || LATAM_COUNTRIES[0];
}

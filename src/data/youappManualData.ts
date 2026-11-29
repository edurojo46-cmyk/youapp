export interface ManualSection {
  num: number;
  title: string;
  body: string[];
  bullets?: string[];
  table?: { headers: string[]; rows: string[][] };
  highlight?: string;
}

export const YOUAPP_MANUAL_META = {
  title: 'Manual de Mi Señal y Repetidoras',
  subtitle: 'Una nueva manera de descubrir, organizar y compartir televisión en Internet',
  audience: 'Guía explicativa para usuarios, creadores de contenido, canales de televisión y comunidades.',
  closingLines: [
    { label: 'Mi Señal', text: 'creá tu propia televisión digital seleccionando los contenidos que te interesan.' },
    { label: 'Repetidoras', text: 'conectá tu señal con otras para compartir oportunidades de descubrimiento y conseguir nuevos espectadores.' },
    { label: 'Atlas', text: 'encontrá señales compatibles, elegí dónde querés llegar y descubrí qué conexiones te ayudan a crecer.' }
  ],
  closingMotto: 'Una señal es mucho más que una lista de videos. Es un espacio audiovisual que puede formar parte de una red de comunidades, creadores y canales de televisión conectados.',
  projectNote:
    'Nota sobre el estado del proyecto: este manual describe la experiencia y las funciones definidas para YOUAPP. No debe interpretarse como una certificación de que todas estén actualmente implementadas al 100 %. Las conexiones geográficas, la automatización de Atlas, las métricas y las integraciones se comprueban técnicamente antes de ofrecerse al público.'
};

export const YOUAPP_MANUAL_SECTIONS: ManualSection[] = [
  {
    num: 1,
    title: '¿Qué es YOUAPP?',
    body: [
      'Hoy tenemos miles de canales y millones de videos disponibles en YouTube y otras plataformas, pero están dispersos. Cada persona debe buscar, organizar lo que quiere mirar y compartirlo por separado.',
      'YOUAPP permite que cualquier persona cree su propia señal digital, organice sus contenidos favoritos y la conecte con otras señales para descubrir nuevos espectadores — sin producir videos ni disponer de servidores audiovisuales.',
      'Los contenidos siguen alojados en YouTube y otras plataformas compatibles. YOUAPP aporta la organización, las comunidades y las conexiones entre señales.'
    ],
    bullets: [
      'Mi Señal: tu espacio audiovisual.',
      'Repetidoras: la red que permite que otras señales te descubran y difundan.',
      'Atlas: la inteligencia que ayuda a encontrar contenidos y conexiones interesantes.'
    ]
  },
  {
    num: 2,
    title: '¿Qué es Mi Señal?',
    body: [
      'Mi Señal es como tener tu propio canal de televisión en Internet. Podés organizar videos y canales de diferentes creadores, darles un nombre, elegir una temática y compartir tu programación.',
      'Ejemplo: si te apasiona la historia argentina y encontrás cinco canales de YouTube con documentales, en vez de mandar cinco links creás «Historia Argentina». No necesitás ser propietario de los videos: los seleccionás, organizás y presentás respetando las plataformas originales.'
    ],
    highlight: 'Mi Señal transforma a un espectador en un curador de contenidos.'
  },
  {
    num: 3,
    title: '¿Qué diferencia hay entre una señal y una playlist?',
    body: [
      'Una playlist es una lista de videos. Una señal es una organización audiovisual con identidad, programación, seguidores, participantes y relaciones con otras señales.'
    ],
    table: {
      headers: ['Playlist', 'Mi Señal'],
      rows: [
        ['Organiza videos', 'Organiza canales, videos y programación'],
        ['Se comparte mediante un enlace', 'Se comparte y puede conectarse con otras señales'],
        ['Tiene una lista de contenidos', 'Puede formar una comunidad de seguidores'],
        ['Puede actualizarse', 'Puede incorporar novedades y programación dinámica'],
        ['Funciona principalmente como colección', 'También funciona como nodo de distribución']
      ]
    },
    highlight: 'La playlist organiza contenidos. Mi Señal organiza contenidos y relaciones entre comunidades.'
  },
  {
    num: 4,
    title: '¿Quién puede crear una señal?',
    body: ['Cualquier usuario de YOUAPP puede participar en la misma red, sin importar su tamaño ni objetivo:'],
    bullets: [
      'Una persona común: crea «Mis viajes favoritos» para compartir con amigos.',
      'Un creador de YouTube: reúne sus videos y contenidos afines para ampliar descubrimiento.',
      'Un canal de televisión: arma su señal oficial con programas y creadores externos.',
      'Una comunidad: clubes, instituciones culturales o vecinos que construyen su programación.'
    ]
  },
  {
    num: 5,
    title: 'Señales abiertas y cerradas',
    body: [
      'Señal abierta: permite que otros participantes incorporen o propongan contenidos según los permisos establecidos (por ejemplo, vecinos de Caballito compartiendo actividades culturales del barrio).',
      'Señal cerrada: solamente el administrador o las personas autorizadas controlan la programación (ideal para un canal de televisión oficial).',
      'Importante: una señal puede ser cerrada para editar su programación y, al mismo tiempo, aceptar repetidoras automáticamente.'
    ]
  },
  {
    num: 6,
    title: '¿Qué son las repetidoras?',
    body: [
      'En la televisión tradicional, una repetidora extiende la cobertura de una señal. YOUAPP adapta esa idea a Internet: una repetidora es otra señal que recomienda tu señal a su propia comunidad.',
      'No se copian videos ni se transfieren seguidores: se comparte una oportunidad real de descubrimiento. Cada señal conserva su identidad, su programación y sus seguidores.'
    ],
    highlight: 'La conexión permite que ambas comunidades se conozcan.'
  },
  {
    num: 7,
    title: 'Repetidor y Repetidora: dos conceptos diferentes',
    body: ['Para que el sistema sea sencillo distinguimos dos relaciones dirigidas:'],
    table: {
      headers: ['Concepto', 'Significado'],
      rows: [
        ['Mi Repetidor', 'La señal de otro que yo repito («Yo repito»)'],
        ['Mi Repetidora', 'La señal de otro que me repite («Me repiten»)'],
        ['Yo repito', 'Ayudo a difundir otra señal'],
        ['Me repiten', 'Otra señal ayuda a difundir la mía']
      ]
    }
  },
  {
    num: 8,
    title: '¿Cómo se conectan las señales?',
    body: [
      'Todo es sencillo y online, sin intermediarios ni negociaciones individuales: creás tu señal, explorás señales afines y tocás «Conectar repetidora».',
      'Si la otra señal autorizó conexiones automáticas, se activa al instante; si requiere aprobación, recibe tu solicitud. El modelo inicial propone 7 días de prueba, renovables según las preferencias de las partes.'
    ]
  },
  {
    num: 9,
    title: '¿Qué ocurre cuando compartimos una señal?',
    body: [
      'Cuando compartís una señal en YOUAPP podés compartir una pequeña parte de tu red: una tarjeta inteligente con tu señal principal, una miniatura de tu Repetidor (la señal que repetís) y una miniatura de tu Repetidora (una señal que te repite).',
      'No se envían tres archivos de video: en WhatsApp o redes viaja una única imagen compuesta y un enlace interactivo hacia YOUAPP. Los videos permanecen en sus plataformas originales.'
    ],
    highlight: 'Cada señal compartida se convierte en una puerta de entrada a otras señales.'
  },
  {
    num: 10,
    title: '¿Cómo se forma una red de señales?',
    body: [
      'Cada señal es un nodo y cada relación de repetición es una conexión. Si Historia recomienda Cultura, Cultura recomienda Documentales y Documentales recomienda Ciencia, nacen múltiples caminos para descubrir comunidades.',
      '¿Eso garantiza viralidad? No. Tener muchas conexiones no garantiza vistas: para crecer de verdad las recomendaciones tienen que ser interesantes y relevantes. Por eso Atlas aprende qué conexiones aportan valor real.'
    ]
  },
  {
    num: 11,
    title: '¿Qué es Atlas?',
    body: [
      'Atlas es el motor inteligente que ayuda a encontrar videos, descubrir señales relacionadas, identificar temas comunes y recomendar conexiones equilibradas entre señales grandes y pequeñas.'
    ],
    highlight: 'Atlas recomienda. Los administradores conservan el control de sus señales.'
  },
  {
    num: 12,
    title: '¿Qué son las repetidoras locales?',
    body: [
      'Las repetidoras locales agregan la dimensión territorial: podés buscar conexiones por barrio, ciudad, provincia o país (por ejemplo «Quiero repetirme en Caballito, CABA») sin necesidad de vivir ahí.',
      'Atlas identifica señales locales compatibles y distingue siempre entre una señal que habla de un barrio y una que tiene audiencia comprobada en ese barrio.'
    ]
  },
  {
    num: 13,
    title: '¿Cómo sabe Atlas de dónde es una señal?',
    body: ['Diferenciamos estrictamente tres geografías para nunca inventar datos:'],
    bullets: [
      'Lugar de origen: donde el creador o medio declara estar ubicado.',
      'Cobertura editorial (zona de interés): el lugar sobre el que trata su programación.',
      'Audiencia comprobada: de dónde vienen sus espectadores, únicamente cuando existen estadísticas autorizadas y fiables.'
    ],
    highlight: 'No necesitamos conocer el domicilio de nadie: usamos zonas declaradas y datos agregados.'
  },
  {
    num: 14,
    title: '¿Cómo funciona la distribución geográfica?',
    body: [
      'ATLAS GEO combina dos necesidades complementarias: «Quiero repetirme en…» (demanda territorial) y «Ofrezco repetición en…» (pasaporte geográfico de oferta).',
      'Cuando ambas coinciden en territorio y temática, las señales pueden conectarse y medir qué repetidora originó cada visita y cada seguidor.'
    ]
  },
  {
    num: 15,
    title: '¿Podemos conectarnos en varios territorios?',
    body: [
      'Sí. Una misma señal puede solicitar repetidoras en Caballito, Rosario, Córdoba, Montevideo y Madrid simultáneamente sin crear cinco señales diferentes, midiendo resultados por zona.'
    ]
  },
  {
    num: 16,
    title: '¿Qué diferencia hay entre YOUAPP y Google Ads?',
    body: [
      'Google Ads permite pagar para comprar exposición publicitaria. YOUAPP Repetidoras propone construir relaciones colaborativas y recíprocas entre comunidades.'
    ],
    table: {
      headers: ['Google Ads', 'YOUAPP Repetidoras'],
      rows: [
        ['Requiere presupuesto publicitario', 'Puede funcionar mediante intercambio gratuito'],
        ['Distribuye anuncios', 'Distribuye recomendaciones entre señales'],
        ['Segmentación publicitaria', 'Conexiones territoriales entre comunidades'],
        ['Termina al acabarse el presupuesto', 'La relación entre señales puede continuar en el tiempo']
      ]
    }
  },
  {
    num: 17,
    title: '¿Qué gana un creador de YouTube?',
    body: [
      '«Seguí publicando tus videos en YouTube. Utilizá YOUAPP para que otras señales y comunidades puedan descubrirlos.»',
      'Al reproducirse en el reproductor oficial de YouTube, las visualizaciones válidas pueden contabilizarse y monetizarse según las condiciones de YouTube, sumando tiempo de reproducción y nuevos suscriptores sin volver a subir videos.'
    ]
  },
  {
    num: 18,
    title: '¿A quién sigue el espectador?',
    body: [
      'Distinguimos dos acciones: «Unirme / Seguir Mi Señal» sigue la programación organizada en YOUAPP (sin suscribirte automáticamente a 50 canales), mientras que «Suscribirse en YouTube» apoya individualmente al creador original mediante el mecanismo oficial de YouTube.'
    ]
  },
  {
    num: 19,
    title: '¿Y los «Me gusta»?',
    body: [
      '«Me gusta el video» reconoce el contenido original (para un like real en YouTube se usa la plataforma original). «Me gusta la señal» valora la curaduría y organización en YOUAPP. No duplicamos likes artificialmente.'
    ]
  },
  {
    num: 20,
    title: '¿Qué ganan los canales de televisión?',
    body: [
      'Un canal de TV (por ejemplo de Mendoza o Córdoba) puede tener su señal digital oficial en YOUAPP y conectarse con youtubers locales de cultura, turismo o deportes, convirtiéndose en un puente entre la TV y los creadores digitales.',
      'Importante: la conexión digital de repetidoras no otorga derechos de retransmisión por televisión tradicional, que requieren acuerdos separados.'
    ]
  },
  {
    num: 21,
    title: 'Una aplicación para cada canal de televisión',
    body: [
      'Una emisora puede usar YOUAPP como experiencia digital personalizada con su identidad, su programación, su comunidad y la red de creadores conectados, sin construir la infraestructura desde cero.'
    ]
  },
  {
    num: 22,
    title: '¿Cómo medimos si una repetidora funciona?',
    body: [
      'Cada conexión se evalúa por resultados reales (ejemplo ilustrativo de una prueba de 7 días, no cifras reales de YOUAPP):'
    ],
    table: {
      headers: ['Resultado medido', 'Ejemplo ilustrativo'],
      rows: [
        ['Visitas recibidas desde esa repetidora', '320'],
        ['Tiempo real de reproducción aportado (minutos)', '410 min'],
        ['Espectadores que regresan otro día', '64'],
        ['Nuevos seguidores de la señal', '45'],
        ['Clics de suscripción hacia YouTube', '70']
      ]
    },
    highlight: 'Distinguimos siempre los eventos medidos en YOUAPP de los ingresos u horas confirmadas por YouTube Studio.'
  },
  {
    num: 23,
    title: '¿Qué mejora aporta Atlas con el tiempo?',
    body: [
      'Atlas observa qué conexiones realmente consiguen visitas, tiempo de visualización y regresos, priorizando la calidad de la conexión por sobre la cantidad de seguidores y dando espacio a señales pequeñas.'
    ]
  },
  {
    num: 24,
    title: '¿Qué significa que una señal sea un nodo?',
    body: [
      'Cada Mi Señal es un nodo con identidad, programación, seguidores, repetidores, repetidoras, territorios y métricas. La red no depende de un único centro: cada señal es una puerta de entrada a otras comunidades.'
    ]
  },
  {
    num: 25,
    title: '¿Cómo evitamos que la red se convierta en spam?',
    body: ['Atlas aplica reglas estrictas para cuidar la experiencia:'],
    bullets: [
      'Pertinencia temática y territorial.',
      'Consentimiento explícito de cada administrador.',
      'Diversidad para que no dominen siempre los mismos canales grandes.',
      'Calidad, transparencia de origen y cero reproducciones artificiales.'
    ]
  },
  {
    num: 26,
    title: 'Ejemplo completo: de una señal pequeña a una red territorial',
    body: [
      'Día 1: creás «Sabores de Argentina». Día 2: elegís Caballito en ATLAS GEO. Día 3: activás repetidoras de prueba por 7 días. Día 4: compartís la tarjeta YOUAPPTV con tu señal + tu repetidor + tu repetidora. Día 5: llegan nuevos espectadores y suscriptores. Día 7: evaluás resultados reales y expandís la misma señal a Rosario sin empezar de cero.'
    ]
  },
  {
    num: 27,
    title: 'Preguntas frecuentes',
    body: [
      '¿Necesito videos propios? No, podés curar contenidos públicos que permitan inserción.',
      '¿Los videos se descargan a YOUAPP? No, se reproducen en los reproductores autorizados originales.',
      '¿Una repetidora garantiza seguidores? No: aporta oportunidades reales de descubrimiento medibles.',
      '¿Puedo decidir quién repite mi señal? Sí, mediante permisos automáticos o aprobación previa.'
    ]
  },
  {
    num: 28,
    title: '¿Cuál es la verdadera novedad de YOUAPP?',
    body: [
      'No es inventar listas ni recomendaciones por separado, sino integrar curaduría, comunidad, canales de TV, creadores de YouTube y distribución territorial alrededor de señales conectadas entre sí.'
    ]
  },
  {
    num: 29,
    title: 'Las principales ventajas',
    body: ['Cada participante gana dentro del mismo ecosistema:'],
    bullets: [
      'Espectador: programación curada y descubrimiento de nuevas comunidades.',
      'Creador de YouTube: más vistas válidas, tiempo de reproducción y suscriptores conservando su canal.',
      'Dueño de Mi Señal: comunidad propia alrededor de su programación.',
      'Canales de TV y comunidades locales: puente digital medible sin infraestructura propia.'
    ]
  },
  {
    num: 30,
    title: 'La filosofía de YOUAPP',
    body: [
      'La TV tradicional emite de uno a muchos; las plataformas de video alojan millones de clips dispersos. YOUAPP propone una tercera experiencia: que espectadores, creadores y medios organicen y conecten sus propias señales colaborativamente.'
    ]
  }
];

import React from 'react';
import { createPortal } from 'react-dom';
import { Mic, Smartphone, Sparkles, X } from 'lucide-react';

export interface AtlasVoiceGuideModalProps {
  open: boolean;
  onClose: () => void;
  onOpenContacts?: () => void;
}

interface GuideGroup {
  title: string;
  items: Array<{ say: string; does: string }>;
}

const VOICE_GUIDE_GROUPS: GuideGroup[] = [
  {
    title: '✨ Pedidos directos (voz o texto)',
    items: [
      { say: '«Música oro» / «Joyas Diamante»', does: '1.068 joyas HD curadas sin charlas y sin repeticiones en el día.' },
      { say: '«Poneme Soda Stereo» / «Rosana» / «Nina Simone»', does: 'Basta decir o escribir cualquier artista para armar su señal.' },
      { say: '«Cine oro» / «Cine negro clásico» / «Cine argentino»', does: 'Películas y documentales completos verificados (sin tráilers).' },
      { say: '«Música cálida para tomar un vino»', does: 'Clima musical curado según la hora y el ambiente.' },
      { say: '«País × Década» (Máquina del Tiempo)', does: 'Viajá a la música real de cualquier país y década.' }
    ]
  },
  {
    title: '🧠 Inteligencia Personal de ATLAS',
    items: [
      { say: '«Charlamos» / «Charlemos» / «Hablamos»', does: 'Conversación fluida ida y vuelta (12 turnos, sin eco). Decí «chau» para salir.' },
      { say: '«Acordate que no me gusta…»', does: 'Guarda tus preferencias para siempre en tu cuenta.' },
      { say: '«No, dije [Nombre]»', does: 'Auto-corrige al instante + diccionario argentino (El Duka, Cúneo, Rebord, Piazzolla…).' },
      { say: '«Esa película de Darín sobre el juicio»', does: 'Búsqueda por descripción sin saber el título exacto.' },
      { say: '«Resumime este video» / «De qué trata»', does: 'ATLAS te explica en 2 frases habladas el video actual.' }
    ]
  },
  {
    title: '🌅 Rutinas, Radio y Noticias al Instante',
    items: [
      { say: '«Buenos días ATLAS»', does: 'Lee hora, clima, tus citas agendadas y música de mañana.' },
      { say: '«Buenas noches ATLAS»', does: 'Activa clima tranquilo + temporizador de sueño de 30 min.' },
      { say: '«Mi noticiero» / «Últimas noticias de…»', does: 'Lo último de hoy (< 24–72 h) en orden cronológico puro.' },
      { say: '«Modo radio» / «Apagar locutor»', does: 'Locutor culto opcional que presenta las joyas cada 3 temas.' },
      { say: '«¿Qué está mirando la gente?»', does: 'Te lleva directo a las señales activas de Onda Viva.' }
    ]
  },
  {
    title: '💎 Música y Bóvedas (🏆 Oro · 14.600+ joyas · 3.081 tangos)',
    items: [
      { say: '«Música oro» / «Lo mejor de lo mejor»', does: 'Selección élite 10/10 de obras maestras absolutas (cero temas para saltar).' },
      { say: '«Joyas ocultas» / «Vinilo»', does: 'Abre al instante tu bóveda 100 % musical sin entrevistas.' },
      { say: '«Tango» / «Flamenco» / «Jazz» / «Blues»', does: 'Lanza una señal pura de ese género desde tu bóveda.' },
      { say: '«Joyas de Japón / Brasil / India / Portugal»', does: 'Viaja por cualquiera de las 21 regiones y sellos de culto.' },
      { say: '«DJ Décadas» / «Sorprendeme»', does: 'Mezcla clásicos por época o un mix sorpresa a tu gusto.' }
    ]
  },
  {
    title: '🏃‍♂️ Vida práctica, Agenda y Órdenes Dobles',
    items: [
      { say: '«Agendame a las 16 y 30 psicólogo» / «En 1 minuto»', does: 'Agenda tu cita (acepta horas en letras o "16 y 30") y avisa con música.' },
      { say: '«Poneme tango y apagate en 30 minutos»', does: 'Entiende órdenes compuestas y ejecuta ambas a la vez.' },
      { say: '«Modo correr» / «Entrenar»', does: '15 temas arriba sin pausas + pantalla activa (Wake Lock).' },
      { say: '📁 Reproductor Offline (en Perfil)', does: 'Reproduce tus propios MP3 y MP4 locales 100 % sin internet.' },
      { say: '«Apagate en media hora»', does: 'Temporizador de sueño natural (o «Cancelar temporizador»).' },
      { say: '«Más tranquilo» / «Más arriba»', does: 'Cambia la energía de la señal al vuelo sin pensar artistas.' },
      { say: '«Seguí donde dejé» / «Qué hora es»', does: 'Retoma en el segundo exacto o te dice la hora al instante.' }
    ]
  },
  {
    title: '🎛️ Control y Compartir por WhatsApp',
    items: [
      { say: '«Siguiente» / «No me gusta» / «Anterior»', does: 'Salta o vuelve de tema y entrena al cerebro DJ.' },
      { say: '«Pausa» / «Seguí» / «Repetilo»', does: 'Pausa, reanuda o vuelve el tema actual a 0:00.' },
      { say: '«Más rápido» (x2) / «Normal» (1x)', does: 'Cambia la velocidad de reproducción por voz.' },
      { say: '«Subí / Bajá el volumen» / «Mutear»', does: 'Controla volumen y silencio manos libres.' },
      { say: '«¿Qué tema es?» / «Otro parecido»', does: 'Te dice qué suena en voz alta o suma un artista hermano.' },
      { say: '«Guardá» / «Guardá este momento»', does: 'Guarda en favoritos o marca el minuto y segundo exacto.' },
      { say: '«Compartilo a Edu» / «Que Edu escuche esto»', does: 'Abre directo el WhatsApp de tu contacto con tu señal.' }
    ]
  }
];

export const AtlasVoiceGuideModal: React.FC<AtlasVoiceGuideModalProps> = ({
  open,
  onClose,
  onOpenContacts
}) => {
  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        background: 'rgba(2, 6, 23, 0.74)',
        backdropFilter: 'blur(14px)',
        WebkitBackdropFilter: 'blur(14px)'
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 480,
          maxHeight: '86vh',
          overflowY: 'auto',
          borderRadius: 22,
          border: '1px solid rgba(125, 211, 252, 0.3)',
          background: 'linear-gradient(160deg, rgba(15, 23, 42, 0.97), rgba(9, 14, 28, 0.98))',
          color: '#f8fafc',
          padding: 20,
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.68)'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span
              style={{
                width: 30,
                height: 30,
                borderRadius: 999,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'rgba(56, 189, 248, 0.2)',
                border: '1px solid rgba(125, 211, 252, 0.45)',
                color: '#7dd3fc'
              }}
            >
              <Mic size={16} />
            </span>
            <div>
              <strong style={{ fontSize: 15.5, display: 'block', lineHeight: 1.2 }}>
                ¿Qué puedo pedirle a ATLAS?
              </strong>
              <span style={{ fontSize: 11.5, color: '#94a3b8' }}>
                Hablá con el micrófono o escribí natural en la barra
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            style={{
              background: 'rgba(255,255,255,0.08)',
              border: 'none',
              borderRadius: 999,
              width: 30,
              height: 30,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#cbd5e1',
              cursor: 'pointer'
            }}
          >
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 12 }}>
          {VOICE_GUIDE_GROUPS.map((group) => (
            <div
              key={group.title}
              style={{
                borderRadius: 14,
                padding: '11px 12px',
                background: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid rgba(255, 255, 255, 0.08)'
              }}
            >
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 800,
                  color: '#7dd3fc',
                  marginBottom: 8,
                  letterSpacing: '0.01em'
                }}
              >
                {group.title}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {group.items.map((item) => (
                  <div key={item.say} style={{ fontSize: 12.5, lineHeight: 1.35 }}>
                    <strong style={{ color: '#ffffff' }}>{item.say}</strong>
                    <span style={{ color: '#cbd5e1' }}> — {item.does}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div
          style={{
            marginTop: 14,
            paddingTop: 12,
            borderTop: '1px solid rgba(255,255,255,0.1)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap'
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: '#94a3b8' }}>
            <Sparkles size={13} color="#38bdf8" />
            Reglas activas: 100 % solo música · 0 temas repetidos
          </span>
          {onOpenContacts && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenContacts();
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '7px 12px',
                borderRadius: 999,
                border: '1px solid rgba(56, 189, 248, 0.45)',
                background: 'rgba(14, 165, 233, 0.2)',
                color: '#e0f2fe',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              <Smartphone size={13} />
              <span>Mis contactos WhatsApp</span>
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

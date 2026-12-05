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
    title: '💎 Música y Bóvedas (14.600+ joyas · 3.081 tangos)',
    items: [
      { say: '«Joyas ocultas» / «Vinilo»', does: 'Abre al instante tu bóveda 100 % musical sin entrevistas.' },
      { say: '«Tango» / «Flamenco» / «Jazz» / «Blues»', does: 'Lanza una señal pura de ese género desde tu bóveda.' },
      { say: '«Joyas de Japón / Brasil / India / Portugal»', does: 'Viaja por cualquiera de las 21 regiones y sellos de culto.' },
      { say: '«DJ Décadas» / «Sorprendeme»', does: 'Mezcla clásicos por época o un mix sorpresa de música, cine y docu.' }
    ]
  },
  {
    title: '🏃‍♂️ Vida práctica y Modo Correr',
    items: [
      { say: '«Agendame a las 18 hs psicólogo»', does: 'Agenda tu cita y 1 hora antes (17:00) te avisa con voz y música.' },
      { say: '«Alarma a las 7:30 con tango»', does: 'Dispara música-alarma a la hora exacta elegida.' },
      { say: '«Modo correr» / «Entrenar»', does: '15 temas arriba sin pausas + pantalla activa (Wake Lock).' },
      { say: '«Apagate en 30 minutos»', does: 'Temporizador de sueño automático (o «Cancelar temporizador»).' },
      { say: '«Más tranquilo» / «Más arriba»', does: 'Cambia la energía de la señal al vuelo sin pensar artistas.' },
      { say: '«Seguí donde dejé» / «Retomá»', does: 'Vuelve al segundo exacto de tu última señal.' },
      { say: '«Qué hora es» / «Resumen de hoy»', does: 'Responde la hora al instante o lee clima, noticias y agenda.' }
    ]
  },
  {
    title: '🎛️ Control en el reproductor',
    items: [
      { say: '«Siguiente» / «Pasá» / «Anterior»', does: 'Salta o vuelve de tema y entrena al cerebro DJ.' },
      { say: '«Pausa» / «Seguí» / «Repetilo»', does: 'Pausa, reanuda o vuelve el tema actual a 0:00.' },
      { say: '«Más rápido» (x2) / «Normal» (1x)', does: 'Cambia la velocidad de reproducción por voz.' },
      { say: '«Subí / Bajá el volumen» / «Mutear»', does: 'Controla volumen y silencio manos libres.' },
      { say: '«¿Qué tema es?» / «Otro parecido»', does: 'Te dice qué suena en voz alta o suma un artista hermano.' }
    ]
  },
  {
    title: '💬 Guardar y Compartir por WhatsApp',
    items: [
      { say: '«Guardá» / «Me encanta»', does: 'Guarda el tema en tus favoritos y refuerza ese estilo.' },
      { say: '«Guardá este momento»', does: 'Marca el minuto y segundo exacto que estás viendo.' },
      { say: '«Compartilo a Edu» / «Mandale a [Nombre]»', does: 'Abre directo el WhatsApp de tu contacto con la señal lista.' },
      { say: '«Compartí»', does: 'Abre la tarjeta visual para enviar por WhatsApp, Telegram o X.' }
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
                Funcionalidades de ATLAS Voz
              </strong>
              <span style={{ fontSize: 11.5, color: '#94a3b8' }}>
                Tocá la señal con micrófono y hablá natural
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

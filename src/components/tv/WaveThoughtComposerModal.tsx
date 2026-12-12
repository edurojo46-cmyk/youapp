import React, { useState } from 'react';
import { Gift, Sparkles, Volume2, X } from 'lucide-react';
import {
  WAVE_THOUGHT_TEMPLATES,
  getWaveThoughtTemplate,
  type WaveThoughtTemplateId
} from '../../lib/tv/waveThoughtTemplates';

interface WaveThoughtComposerModalProps {
  open: boolean;
  mode?: 'thought' | 'dedicate';
  authorName: string;
  afterTitle?: string;
  onClose: () => void;
  onSubmit: (data: {
    text: string;
    templateId: WaveThoughtTemplateId;
    speakWithAntonia: boolean;
    dedicatedTo?: string;
    shareNow?: boolean;
  }) => void;
}

export const WaveThoughtComposerModal: React.FC<WaveThoughtComposerModalProps> = ({
  open,
  mode = 'thought',
  authorName,
  afterTitle,
  onClose,
  onSubmit
}) => {
  const [text, setText] = useState('');
  const [dedicatedTo, setDedicatedTo] = useState('');
  const [templateId, setTemplateId] = useState<WaveThoughtTemplateId>(mode === 'dedicate' ? 'atardecer' : 'vinilo');
  const [speakWithAntonia, setSpeakWithAntonia] = useState(true);

  if (!open) return null;

  const isDedicate = mode === 'dedicate';
  const tpl = getWaveThoughtTemplate(templateId);
  const trimmed = text.trim();
  const cleanRecipient = dedicatedTo.trim();

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmed) return;
    onSubmit({
      text: trimmed,
      templateId,
      speakWithAntonia,
      dedicatedTo: isDedicate ? cleanRecipient || 'vos' : undefined,
      shareNow: isDedicate
    });
    setText('');
    setDedicatedTo('');
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Agregar Tu Onda en Escrita"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10050,
        background: 'rgba(2, 6, 23, 0.78)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px'
      }}
    >
      <form
        onSubmit={handleSave}
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '460px',
          borderRadius: '22px',
          background: 'rgba(15, 23, 42, 0.96)',
          border: '1px solid rgba(148, 163, 184, 0.25)',
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.65)',
          padding: '18px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
          color: '#f8fafc'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {isDedicate ? <Gift size={18} color="#fbbf24" /> : <Sparkles size={17} color="#38bdf8" />}
            <div>
              <strong style={{ fontSize: '15px', display: 'block' }}>
                {isDedicate ? 'Dedicar esta Onda · Placa de Apertura' : 'Tu Onda en Escrita · Pensamiento'}
              </strong>
              <span style={{ fontSize: '11.5px', color: '#94a3b8' }}>
                {isDedicate
                  ? 'Quien abra tu link verá esta placa primero y Antonia la leerá antes del tema #1'
                  : afterTitle
                    ? `Aparecerá después de «${afterTitle.slice(0, 40)}»`
                    : 'Aparece como placa entre video y video en tu Onda'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            style={{
              width: 30,
              height: 30,
              borderRadius: 999,
              border: '1px solid rgba(255,255,255,0.14)',
              background: 'rgba(255,255,255,0.06)',
              color: '#cbd5e1',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
          >
            <X size={15} />
          </button>
        </div>

        {/* Vista previa en vivo de la placa */}
        <div
          style={{
            borderRadius: '16px',
            background: tpl.background,
            border: `1px solid ${tpl.borderColor}`,
            padding: '22px 20px',
            minHeight: '124px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            textAlign: 'center',
            gap: '10px',
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.18)'
          }}
        >
          {isDedicate && (
            <span
              style={{
                fontSize: '10.5px',
                fontWeight: 800,
                letterSpacing: '0.08em',
                color: tpl.accentColor,
                padding: '3px 10px',
                borderRadius: 999,
                border: `1px solid ${tpl.borderColor}`,
                background: 'rgba(0,0,0,0.18)'
              }}
            >
              🎁 ONDA DEDICADA · PARA {(cleanRecipient || 'VOS').toUpperCase()}
            </span>
          )}
          <p
            style={{
              margin: 0,
              color: tpl.textColor,
              fontFamily: tpl.fontFamily,
              fontSize: trimmed.length > 95 ? '16px' : '19px',
              fontWeight: 700,
              lineHeight: 1.35,
              wordBreak: 'break-word'
            }}
          >
            {trimmed
              ? `«${trimmed}»`
              : isDedicate
                ? '«Armé esta Onda pensando en vos. Subí el volumen y disfrutala…»'
                : '«Escribí un pensamiento, recuerdo o dedicatoria para tu Onda…»'}
          </p>
          <span
            style={{
              fontSize: '11.5px',
              fontWeight: 700,
              color: tpl.accentColor,
              letterSpacing: '0.03em'
            }}
          >
            {isDedicate ? `— De ${authorName} · YOUAPP TV` : `— ${authorName} · TU ONDA EN ESCRITA`}
          </span>
        </div>

        {/* Selector de 5 plantillas */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {WAVE_THOUGHT_TEMPLATES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTemplateId(t.id)}
              title={t.name}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '5px 10px',
                borderRadius: 999,
                border: templateId === t.id ? '1.5px solid #38bdf8' : '1px solid rgba(255,255,255,0.16)',
                background: templateId === t.id ? 'rgba(56, 189, 248, 0.18)' : 'rgba(255,255,255,0.05)',
                color: '#f8fafc',
                fontSize: '11.5px',
                fontWeight: 650,
                cursor: 'pointer'
              }}
            >
              <span
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: 999,
                  background: t.background,
                  border: '1px solid rgba(255,255,255,0.4)'
                }}
              />
              <span>{t.name}</span>
            </button>
          ))}
        </div>

        {isDedicate && (
          <input
            type="text"
            value={dedicatedTo}
            onChange={(e) => setDedicatedTo(e.target.value.slice(0, 36))}
            maxLength={36}
            placeholder="¿Para quién es esta Onda? (ej. Mamá, Juan, Mi amor, La ruta con amigos…)"
            style={{
              width: '100%',
              boxSizing: 'border-box',
              borderRadius: '12px',
              border: '1px solid rgba(251, 191, 36, 0.36)',
              background: 'rgba(2, 6, 23, 0.65)',
              color: '#fef3c7',
              padding: '9px 13px',
              fontSize: '13px',
              outline: 'none'
            }}
          />
        )}

        {/* Campo de texto */}
        <div style={{ position: 'relative' }}>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, 180))}
            rows={3}
            maxLength={180}
            autoFocus
            placeholder="Ej: Este tema lo escuchábamos con mi viejo en la ruta. Subí el volumen para el que viene…"
            style={{
              width: '100%',
              boxSizing: 'border-box',
              borderRadius: '14px',
              border: '1px solid rgba(148, 163, 184, 0.3)',
              background: 'rgba(2, 6, 23, 0.65)',
              color: '#f8fafc',
              padding: '11px 13px',
              fontSize: '13.5px',
              lineHeight: 1.45,
              resize: 'none',
              outline: 'none'
            }}
          />
          <span
            style={{
              position: 'absolute',
              right: 10,
              bottom: 8,
              fontSize: '11px',
              color: text.length >= 165 ? '#fbbf24' : '#64748b'
            }}
          >
            {text.length}/180
          </span>
        </div>

        {/* Opción Antonia */}
        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontSize: '12.5px',
            color: '#cbd5e1',
            cursor: 'pointer'
          }}
        >
          <input
            type="checkbox"
            checked={speakWithAntonia}
            onChange={(e) => setSpeakWithAntonia(e.target.checked)}
          />
          <Volume2 size={14} color="#38bdf8" />
          <span>Que Antonia lo lea y cierre con «Seguimos al aire»</span>
        </label>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '9px 14px',
              borderRadius: 999,
              border: '1px solid rgba(255,255,255,0.16)',
              background: 'transparent',
              color: '#cbd5e1',
              fontSize: '12.5px',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={!trimmed}
            style={{
              padding: '9px 18px',
              borderRadius: 999,
              border: 'none',
              background: trimmed
                ? isDedicate
                  ? 'linear-gradient(135deg, #d97706, #fbbf24)'
                  : 'linear-gradient(135deg, #0284c7, #38bdf8)'
                : 'rgba(100,116,139,0.35)',
              color: isDedicate && trimmed ? '#0f172a' : '#ffffff',
              fontSize: '12.5px',
              fontWeight: 750,
              cursor: trimmed ? 'pointer' : 'not-allowed'
            }}
          >
            {isDedicate ? '🎁 Crear y compartir Onda Dedicada' : 'Insertar en mi Onda'}
          </button>
        </div>
      </form>
    </div>
  );
};

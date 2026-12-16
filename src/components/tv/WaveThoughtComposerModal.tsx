import React, { useRef, useState } from 'react';
import { Camera, Gift, Sparkles, Trash2, Volume2, X } from 'lucide-react';
import {
  WAVE_THOUGHT_TEMPLATES,
  compressAndUploadWavePhoto,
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
    photoUrl?: string;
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
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const isDedicate = mode === 'dedicate';
  const tpl = getWaveThoughtTemplate(templateId);
  const trimmed = text.trim();
  const cleanRecipient = dedicatedTo.trim();

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoUploading(true);
    setPhotoError(null);
    try {
      const uploadedUrl = await compressAndUploadWavePhoto(file);
      setPhotoUrl(uploadedUrl);
    } catch {
      setPhotoError('No pudimos subir esa foto. Probá con otra imagen (JPG/PNG/WebP).');
    } finally {
      setPhotoUploading(false);
    }
  };

  const canSubmit = (Boolean(trimmed) || Boolean(photoUrl)) && !photoUploading;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    onSubmit({
      text: trimmed,
      templateId,
      speakWithAntonia: Boolean(speakWithAntonia && (trimmed || isDedicate)),
      dedicatedTo: isDedicate ? cleanRecipient || 'vos' : undefined,
      photoUrl: photoUrl || undefined,
      shareNow: isDedicate
    });
    setText('');
    setDedicatedTo('');
    setPhotoUrl(null);
    setPhotoError(null);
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
            position: 'relative',
            overflow: 'hidden',
            borderRadius: '16px',
            background: tpl.background,
            border: `1px solid ${tpl.borderColor}`,
            padding: '22px 20px',
            minHeight: photoUrl ? '168px' : '124px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            textAlign: 'center',
            gap: '10px',
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.18)'
          }}
        >
          {photoUrl && (
            <>
              <img
                src={photoUrl}
                alt=""
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  transform: 'scale(1.14)',
                  filter: 'blur(18px) brightness(0.45)',
                  zIndex: 0
                }}
              />
              <img
                src={photoUrl}
                alt="Foto de tu dedicatoria"
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'contain',
                  objectPosition: 'center center',
                  zIndex: 1
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: trimmed
                    ? 'linear-gradient(180deg, rgba(2, 6, 23, 0.25) 0%, rgba(2, 6, 23, 0.12) 40%, rgba(2, 6, 23, 0.78) 100%)'
                    : 'linear-gradient(180deg, rgba(2, 6, 23, 0.18) 0%, rgba(2, 6, 23, 0) 35%, rgba(2, 6, 23, 0) 70%, rgba(2, 6, 23, 0.5) 100%)',
                  zIndex: 1
                }}
              />
            </>
          )}
          {isDedicate && (
            <span
              style={{
                position: 'relative',
                zIndex: 2,
                fontSize: '10.5px',
                fontWeight: 800,
                letterSpacing: '0.08em',
                color: photoUrl ? '#fde68a' : tpl.accentColor,
                padding: '3px 10px',
                borderRadius: 999,
                border: `1px solid ${photoUrl ? 'rgba(253, 230, 138, 0.45)' : tpl.borderColor}`,
                background: 'rgba(0,0,0,0.34)'
              }}
            >
              🎁 ONDA DEDICADA · PARA {(cleanRecipient || 'VOS').toUpperCase()}
            </span>
          )}
          {(trimmed || !photoUrl) && (
            <p
              style={{
                position: 'relative',
                zIndex: 2,
                margin: 0,
                color: photoUrl ? '#f8fafc' : tpl.textColor,
                fontFamily: tpl.fontFamily,
                fontSize: trimmed.length > 95 ? '16px' : '19px',
                fontWeight: 700,
                lineHeight: 1.35,
                wordBreak: 'break-word',
                textShadow: photoUrl ? '0 2px 14px rgba(0,0,0,0.75)' : 'none'
              }}
            >
              {trimmed
                ? `«${trimmed}»`
                : isDedicate
                  ? '«Armé esta Onda pensando en vos. Subí el volumen y disfrutala…»'
                  : '«Escribí un pensamiento, recuerdo o dedicatoria para tu Onda…»'}
            </p>
          )}
          <span
            style={{
              position: 'relative',
              zIndex: 2,
              fontSize: '11.5px',
              fontWeight: 700,
              color: photoUrl ? '#e2e8f0' : tpl.accentColor,
              letterSpacing: '0.03em',
              textShadow: photoUrl ? '0 1px 8px rgba(0,0,0,0.7)' : 'none'
            }}
          >
            {isDedicate ? `— De ${authorName} · YOUAPP TV` : `— ${authorName} · TU ONDA EN ESCRITA`}
          </span>
        </div>

        {/* Selector opcional de foto para la placa */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handlePhotoFileChange(e)}
            style={{ display: 'none' }}
          />
          <button
            type="button"
            disabled={photoUploading}
            onClick={() => photoInputRef.current?.click()}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 12px',
              borderRadius: 999,
              border: photoUrl ? '1px solid rgba(56, 189, 248, 0.6)' : '1px solid rgba(148, 163, 184, 0.35)',
              background: photoUrl ? 'rgba(56, 189, 248, 0.16)' : 'rgba(255, 255, 255, 0.06)',
              color: '#f8fafc',
              fontSize: '12px',
              fontWeight: 700,
              cursor: photoUploading ? 'wait' : 'pointer'
            }}
          >
            <Camera size={14} color="#38bdf8" />
            <span>
              {photoUploading ? 'Subiendo foto…' : photoUrl ? 'Cambiar foto' : 'Agregar foto (opcional)'}
            </span>
          </button>
          {photoUrl && !photoUploading && (
            <button
              type="button"
              onClick={() => setPhotoUrl(null)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '6px 10px',
                borderRadius: 999,
                border: '1px solid rgba(248, 113, 113, 0.35)',
                background: 'rgba(248, 113, 113, 0.12)',
                color: '#fca5a5',
                fontSize: '11.5px',
                fontWeight: 650,
                cursor: 'pointer'
              }}
            >
              <Trash2 size={12} />
              <span>Quitar foto</span>
            </button>
          )}
          {photoError && (
            <span style={{ fontSize: '11.5px', color: '#fca5a5' }}>{photoError}</span>
          )}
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
            placeholder={
              photoUrl
                ? 'Mensaje opcional (podés subir solo la foto si querés)…'
                : 'Ej: Este tema lo escuchábamos con mi viejo en la ruta. Subí el volumen para el que viene…'
            }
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
            disabled={!canSubmit}
            style={{
              padding: '9px 18px',
              borderRadius: 999,
              border: 'none',
              background: canSubmit
                ? isDedicate
                  ? 'linear-gradient(135deg, #d97706, #fbbf24)'
                  : 'linear-gradient(135deg, #0284c7, #38bdf8)'
                : 'rgba(100,116,139,0.35)',
              color: isDedicate && canSubmit ? '#0f172a' : '#ffffff',
              fontSize: '12.5px',
              fontWeight: 750,
              cursor: canSubmit ? 'pointer' : 'not-allowed'
            }}
          >
            {isDedicate ? '🎁 Crear y compartir Onda Dedicada' : 'Insertar en mi Onda'}
          </button>
        </div>
      </form>
    </div>
  );
};

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  KeyRound,
  Lock,
  Mail,
  Sparkles,
  Trash2,
  Eye,
  EyeOff,
  ShieldCheck,
  ExternalLink,
  Share2,
  Ban,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { shareContentUniversal } from '../ui/GlobalShareSheet';
import {
  createPrivateSignalDrop,
  deleteMySentPrivateSignal,
  discoverPrivateSignalsForMe,
  dismissOrBlockSignalDrop,
  listMySentPrivateSignals,
  type LeaveSignalKeyType,
  type PrivateSignalDrop
} from '../../lib/tv/leaveSignalStore';

interface SignalOption {
  id: string;
  name: string;
}

interface LeaveSignalSectionProps {
  signals: SignalOption[];
}

export function LeaveSignalSection({ signals }: LeaveSignalSectionProps) {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'create' | 'inbox' | 'sent'>('create');
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);

  // Create form state
  const defaultSigId = signals[0]?.id || 'justicia-social-signal-1';
  const [selectedSignalId, setSelectedSignalId] = useState<string>(defaultSigId);
  const [keyType, setKeyType] = useState<LeaveSignalKeyType>('email_identity');
  const [secretKeyRaw, setSecretKeyRaw] = useState('');
  const [memoryQuestion, setMemoryQuestion] = useState('');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [attachedMediaUrl, setAttachedMediaUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Inbox & Sent
  const [inboxDrops, setInboxDrops] = useState<PrivateSignalDrop[]>([]);
  const [openedDropIds, setOpenedDropIds] = useState<Record<string, boolean>>({});
  const [sentDrops, setSentDrops] = useState<PrivateSignalDrop[]>([]);

  useEffect(() => {
    if (signals.length > 0 && !signals.some((s) => s.id === selectedSignalId)) {
      setSelectedSignalId(signals[0].id);
    }
  }, [signals, selectedSignalId]);

  const refreshLists = async () => {
    const { data } = await supabase.auth.getUser();
    const user = data?.user;
    const email = user && !user.is_anonymous ? user.email || null : null;
    setSignedInEmail(email);

    const [mine, sent] = await Promise.all([
      email ? discoverPrivateSignalsForMe(null) : Promise.resolve([]),
      listMySentPrivateSignals()
    ]);
    setInboxDrops(mine);
    setSentDrops(sent);
  };

  useEffect(() => {
    void refreshLists();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    const chosen = signals.find((s) => s.id === selectedSignalId) || {
      id: selectedSignalId,
      name: 'Mi Señal'
    };
    const res = await createPrivateSignalDrop({
      signalId: chosen.id,
      signalName: chosen.name,
      keyType,
      secretKeyRaw,
      memoryQuestion: keyType === 'memory_key' ? memoryQuestion : undefined,
      title,
      message,
      attachedMediaUrl: attachedMediaUrl.trim() || undefined
    });
    setSubmitting(false);
    if (!res.ok) {
      setFeedback(res.error || 'No se pudo guardar la señal privada.');
      return;
    }
    setSecretKeyRaw('');
    setMemoryQuestion('');
    setTitle('');
    setMessage('');
    setAttachedMediaUrl('');
    setFeedback(
      res.mode === 'cloud'
        ? `✓ Señal privada guardada en «${chosen.name}». Solo la identidad elegida podrá descubrirla.`
        : `✓ Guardada en este dispositivo. Iniciá sesión con tu cuenta para activarla en la nube verificada.`
    );
    await refreshLists();
    setActiveTab('sent');
  };

  const handleDeleteSent = async (drop: PrivateSignalDrop) => {
    const ok = await deleteMySentPrivateSignal(drop.id, drop.isLocalOnly);
    if (ok) {
      setSentDrops((prev) => prev.filter((x) => x.id !== drop.id));
    }
  };

  const handleDismissInbox = async (dropId: string, blockSender: boolean) => {
    const ok = await dismissOrBlockSignalDrop(dropId, blockSender);
    if (ok) {
      setInboxDrops((prev) => prev.filter((x) => x.id !== dropId));
      setFeedback(
        blockSender
          ? 'Señal ocultada y remitente bloqueado.'
          : 'Señal ignorada y ocultada de tu vista.'
      );
    }
  };

  return (
    <section className="ls-card" aria-label="Dejá una Señal">
      <div className="ls-head">
        <button
          type="button"
          className="ls-head-toggle"
          onClick={() => setIsOpen((v) => !v)}
          aria-expanded={isOpen}
        >
          <div className="ls-head-left">
            <div className="ls-ico-box">
              <KeyRound size={18} color="#7dd3fc" />
            </div>
            <div className="ls-head-text">
              <div className="ls-title-row">
                <h2>Dejá una Señal</h2>
                <span className="ls-beta-pill">Perfil Llave</span>
                {inboxDrops.length > 0 && (
                  <span className="ls-inbox-badge">
                    ✨ {inboxDrops.length} para vos
                  </span>
                )}
              </div>
              <p>
                Guardá una carta, canción o recuerdo dentro de tu señal. Solo la persona elegida podrá descubrirla al entrar.
              </p>
            </div>
          </div>
          <span className="ls-chevron" aria-hidden="true">
            {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </span>
        </button>

        {!isOpen && (
          <div className="ls-quick-actions">
            <button
              type="button"
              className="ls-quick-btn primary"
              onClick={() => {
                setActiveTab('create');
                setIsOpen(true);
              }}
            >
              <Sparkles size={13} />
              <span>Dejar una señal</span>
            </button>
            <button
              type="button"
              className="ls-quick-btn"
              onClick={() => {
                setActiveTab('inbox');
                setIsOpen(true);
                void refreshLists();
              }}
            >
              <Mail size={13} />
              <span>Para mí{inboxDrops.length > 0 ? ` (${inboxDrops.length})` : ''}</span>
            </button>
            {sentDrops.length > 0 && (
              <button
                type="button"
                className="ls-quick-btn"
                onClick={() => {
                  setActiveTab('sent');
                  setIsOpen(true);
                }}
              >
                <Lock size={13} />
                <span>Dejadas ({sentDrops.length})</span>
              </button>
            )}
          </div>
        )}
      </div>

      {isOpen && (
        <div className="ls-body">
          <div className="ls-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'create'}
              className={`ls-tab ${activeTab === 'create' ? 'active' : ''}`}
              onClick={() => setActiveTab('create')}
            >
              <Sparkles size={13} />
              <span>Dejar una señal</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'inbox'}
              className={`ls-tab ${activeTab === 'inbox' ? 'active' : ''}`}
              onClick={() => {
                setActiveTab('inbox');
                void refreshLists();
              }}
            >
              <Mail size={13} />
              <span>Para mí ({inboxDrops.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'sent'}
              className={`ls-tab ${activeTab === 'sent' ? 'active' : ''}`}
              onClick={() => setActiveTab('sent')}
            >
              <Lock size={13} />
              <span>Dejadas por mí ({sentDrops.length})</span>
            </button>
          </div>

          {feedback && <div className="ls-feedback">{feedback}</div>}

          {activeTab === 'create' && (
            <form className="ls-form" onSubmit={handleSubmit}>
              <div className="ls-row-2">
                <label className="ls-field">
                  <span>¿En qué señal vive?</span>
                  <select
                    value={selectedSignalId}
                    onChange={(e) => setSelectedSignalId(e.target.value)}
                  >
                    {signals.length > 0 ? (
                      signals.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))
                    ) : (
                      <option value="justicia-social-signal-1">Mi Señal</option>
                    )}
                  </select>
                </label>

                <div className="ls-field">
                  <span>Tipo de cerradura</span>
                  <div className="ls-key-toggle">
                    <button
                      type="button"
                      className={keyType === 'email_identity' ? 'active' : ''}
                      onClick={() => setKeyType('email_identity')}
                    >
                      🔐 Cuenta verificada
                    </button>
                    <button
                      type="button"
                      className={keyType === 'memory_key' ? 'active' : ''}
                      onClick={() => setKeyType('memory_key')}
                    >
                      🗝️ Recuerdo Llave
                    </button>
                  </div>
                </div>
              </div>

              {keyType === 'email_identity' ? (
                <label className="ls-field">
                  <span>Correo de la persona autorizada (Google / YOUAPP)</span>
                  <input
                    type="email"
                    required
                    value={secretKeyRaw}
                    onChange={(e) => setSecretKeyRaw(e.target.value)}
                    placeholder="nombre@gmail.com (solo guardamos su huella cifrada SHA-256)"
                  />
                </label>
              ) : (
                <div className="ls-row-2">
                  <label className="ls-field">
                    <span>Pregunta pista (solo quien la conozca sabe responder)</span>
                    <input
                      type="text"
                      required
                      value={memoryQuestion}
                      onChange={(e) => setMemoryQuestion(e.target.value)}
                      placeholder="Ej. ¿Cómo se llamaba la cafetería donde nos vimos?"
                    />
                  </label>
                  <label className="ls-field">
                    <span>Respuesta secreta (llave)</span>
                    <input
                      type="text"
                      required
                      value={secretKeyRaw}
                      onChange={(e) => setSecretKeyRaw(e.target.value)}
                      placeholder="Palabra o frase exacta (sin distinción de tildes)"
                    />
                  </label>
                </div>
              )}

              <label className="ls-field">
                <span>Título de la señal privada</span>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej. Algo que nunca te dije"
                />
              </label>

              <label className="ls-field">
                <span>Mensaje o carta</span>
                <textarea
                  required
                  rows={3}
                  maxLength={1800}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Escribí algo personal… Nadie más podrá leerlo, ni siquiera al compartir la señal."
                />
              </label>

              <label className="ls-field">
                <span>Canción, video o libro dedicado (URL opcional)</span>
                <input
                  type="url"
                  value={attachedMediaUrl}
                  onChange={(e) => setAttachedMediaUrl(e.target.value)}
                  placeholder="https://youtu.be/... o enlace de YouBooks / Lecturas"
                />
              </label>

              <div className="ls-form-footer">
                <span className="ls-privacy-note">
                  <ShieldCheck size={13} color="#34d399" />
                  Las repetidoras solo comparten tu señal pública y nunca ven este mensaje.
                </span>
                <button type="submit" className="ls-submit-btn" disabled={submitting}>
                  <Lock size={13} />
                  <span>{submitting ? 'Guardando…' : 'Dejar señal privada'}</span>
                </button>
              </div>
            </form>
          )}

          {activeTab === 'inbox' && (
            <div className="ls-list">
              {!signedInEmail ? (
                <div className="ls-empty">
                  <Lock size={22} color="#7dd3fc" />
                  <strong>Verificá tu identidad para descubrir si hay una señal para vos</strong>
                  <p>
                    Iniciá sesión con tu cuenta de Google o correo en YOUAPP. Nunca mostramos ni enviamos avisos públicos.
                  </p>
                  <button
                    type="button"
                    className="ls-submit-btn"
                    onClick={() => navigate('/login')}
                  >
                    Verificar mi perfil
                  </button>
                </div>
              ) : inboxDrops.length === 0 ? (
                <div className="ls-empty">
                  <Sparkles size={20} color="#7dd3fc" />
                  <strong>No hay señales privadas pendientes para {signedInEmail}</strong>
                  <p>
                    Cuando alguien deje una señal con tu identidad como llave y visites YOUAPP, aparecerá discretamente acá.
                  </p>
                </div>
              ) : (
                inboxDrops.map((drop) => {
                  const isOpened = Boolean(openedDropIds[drop.id]);
                  return (
                    <article key={drop.id} className="ls-drop-card">
                      <div className="ls-drop-top">
                        <div>
                          <span className="ls-drop-kicker">
                            ✨ Alguien dejó una señal para vos · en «{drop.signalName}»
                          </span>
                          <h3>{isOpened ? drop.title : 'Señal privada reservada'}</h3>
                        </div>
                        <button
                          type="button"
                          className="ls-open-btn"
                          onClick={() =>
                            setOpenedDropIds((prev) => ({ ...prev, [drop.id]: !prev[drop.id] }))
                          }
                        >
                          {isOpened ? <EyeOff size={13} /> : <Eye size={13} />}
                          <span>{isOpened ? 'Ocultar' : 'Abrir mi señal'}</span>
                        </button>
                      </div>

                      {isOpened && (
                        <div className="ls-drop-secret">
                          <p>{drop.message}</p>
                          {drop.attachedMediaUrl && (
                            <a
                              href={drop.attachedMediaUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="ls-media-link"
                            >
                              <ExternalLink size={12} />
                              <span>Abrir recuerdo dedicado</span>
                            </a>
                          )}
                          <div className="ls-drop-meta">
                            <span>
                              De: {drop.senderDisplayName || 'Un creador en YOUAPP'} ·{' '}
                              {new Date(drop.createdAt).toLocaleDateString('es-AR')}
                            </span>
                            <div className="ls-drop-controls">
                              <button
                                type="button"
                                className="ls-subtle-btn"
                                onClick={() => void handleDismissInbox(drop.id, false)}
                              >
                                Ignorar
                              </button>
                              <button
                                type="button"
                                className="ls-subtle-btn danger"
                                onClick={() => void handleDismissInbox(drop.id, true)}
                              >
                                <Ban size={11} />
                                <span>Bloquear remitente</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })
              )}
            </div>
          )}

          {activeTab === 'sent' && (
            <div className="ls-list">
              {sentDrops.length === 0 ? (
                <div className="ls-empty">
                  <KeyRound size={20} color="#7dd3fc" />
                  <strong>Todavía no dejaste ninguna señal privada</strong>
                  <p>Elegí una señal y una llave en la pestaña «Dejar una señal».</p>
                </div>
              ) : (
                sentDrops.map((drop) => (
                  <article key={drop.id} className="ls-drop-card">
                    <div className="ls-drop-top">
                      <div>
                        <span className="ls-drop-kicker">
                          {drop.keyType === 'email_identity' ? '🔐 Perfil Llave' : '🗝️ Recuerdo Llave'} · en «
                          {drop.signalName}»{drop.isLocalOnly ? ' · (Solo local)' : ''}
                        </span>
                        <h3>{drop.title}</h3>
                      </div>
                      <div className="ls-drop-controls">
                        <button
                          type="button"
                          className="ls-subtle-btn"
                          title="Compartir tu señal pública (sin revelar que hay mensaje)"
                          onClick={() =>
                            void shareContentUniversal({
                              title: `${drop.signalName} · YOUAPPTV`,
                              text: `Te comparto mi señal «${drop.signalName}» en YOUAPPTV`,
                              url: `https://youapptv.com/misenal1?signal=${encodeURIComponent(drop.signalId)}&sharedSignal=1`,
                              badge: 'YOUAPPTV'
                            })
                          }
                        >
                          <Share2 size={12} />
                          <span>Compartir señal</span>
                        </button>
                        <button
                          type="button"
                          className="ls-subtle-btn danger"
                          title="Eliminar esta señal privada"
                          onClick={() => void handleDeleteSent(drop)}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                    {drop.memoryQuestion && (
                      <p className="ls-sent-preview">Pista: «{drop.memoryQuestion}»</p>
                    )}
                  </article>
                ))
              )}
            </div>
          )}
        </div>
      )}

      <style>{`
        .ls-card {
          position: relative;
          border-radius: 22px;
          padding: 16px 18px;
          margin-bottom: 18px;
          background: linear-gradient(145deg, rgba(16, 26, 46, 0.72), rgba(10, 14, 24, 0.76));
          border: 1px solid rgba(125, 211, 252, 0.28);
          backdrop-filter: blur(20px);
          -webkit-backdrop-filter: blur(20px);
          box-shadow: 0 14px 36px rgba(0, 0, 0, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.16);
        }
        .ls-head {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .ls-head-toggle {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          border: 0;
          padding: 0;
          background: transparent;
          color: #ffffff;
          text-align: left;
          cursor: pointer;
        }
        .ls-head-left {
          display: flex;
          align-items: center;
          gap: 12px;
          min-width: 0;
        }
        .ls-ico-box {
          width: 40px;
          height: 40px;
          border-radius: 13px;
          background: rgba(10, 132, 255, 0.22);
          border: 1px solid rgba(125, 211, 252, 0.4);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .ls-head-text {
          min-width: 0;
        }
        .ls-title-row {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }
        .ls-title-row h2 {
          margin: 0;
          font-size: 16.5px;
          font-weight: 780;
          letter-spacing: -0.02em;
          color: #ffffff;
        }
        .ls-beta-pill {
          font-size: 10.5px;
          font-weight: 760;
          padding: 2px 8px;
          border-radius: 999px;
          background: rgba(125, 211, 252, 0.16);
          border: 1px solid rgba(125, 211, 252, 0.42);
          color: #bae6fd;
        }
        .ls-inbox-badge {
          font-size: 10.5px;
          font-weight: 800;
          padding: 2px 9px;
          border-radius: 999px;
          background: rgba(16, 185, 129, 0.24);
          border: 1px solid rgba(52, 211, 153, 0.55);
          color: #a7f3d0;
        }
        .ls-head-text p {
          margin: 3px 0 0;
          font-size: 12.5px;
          color: rgba(226, 232, 240, 0.78);
          line-height: 1.38;
        }
        .ls-chevron {
          color: rgba(226, 232, 240, 0.7);
          flex-shrink: 0;
        }
        .ls-quick-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }
        .ls-quick-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          height: 34px;
          padding: 0 13px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          background: rgba(255, 255, 255, 0.08);
          color: #f8fafc;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
        }
        .ls-quick-btn.primary {
          background: linear-gradient(135deg, #0071e3, #0a84ff);
          border-color: rgba(125, 211, 252, 0.7);
          color: #ffffff;
        }
        .ls-body {
          margin-top: 14px;
          padding-top: 14px;
          border-top: 1px solid rgba(255, 255, 255, 0.12);
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .ls-tabs {
          display: flex;
          flex-wrap: wrap;
          gap: 7px;
        }
        .ls-tab {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          height: 33px;
          padding: 0 12px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.18);
          background: rgba(255, 255, 255, 0.06);
          color: rgba(226, 232, 240, 0.85);
          font-size: 12px;
          font-weight: 680;
          cursor: pointer;
        }
        .ls-tab.active {
          background: rgba(10, 132, 255, 0.28);
          border-color: #64d2ff;
          color: #ffffff;
        }
        .ls-feedback {
          padding: 9px 12px;
          border-radius: 12px;
          background: rgba(16, 185, 129, 0.18);
          border: 1px solid rgba(52, 211, 153, 0.45);
          color: #d1fae5;
          font-size: 12.5px;
          font-weight: 600;
        }
        .ls-form {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .ls-row-2 {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
          gap: 10px;
        }
        .ls-field {
          display: flex;
          flex-direction: column;
          gap: 5px;
        }
        .ls-field > span {
          font-size: 11.5px;
          font-weight: 680;
          color: rgba(226, 232, 240, 0.85);
        }
        .ls-field input,
        .ls-field select,
        .ls-field textarea {
          width: 100%;
          box-sizing: border-box;
          padding: 9px 12px;
          border-radius: 11px;
          border: 1px solid rgba(255, 255, 255, 0.18);
          background: rgba(8, 12, 22, 0.65);
          color: #ffffff;
          font-size: 13px;
          font-family: inherit;
          outline: none;
        }
        .ls-field input:focus,
        .ls-field select:focus,
        .ls-field textarea:focus {
          border-color: #64d2ff;
        }
        .ls-key-toggle {
          display: flex;
          gap: 6px;
        }
        .ls-key-toggle button {
          flex: 1;
          height: 38px;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.18);
          background: rgba(255, 255, 255, 0.06);
          color: rgba(226, 232, 240, 0.82);
          font-size: 11.8px;
          font-weight: 700;
          cursor: pointer;
        }
        .ls-key-toggle button.active {
          background: rgba(10, 132, 255, 0.3);
          border-color: #64d2ff;
          color: #ffffff;
        }
        .ls-form-footer {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          flex-wrap: wrap;
          margin-top: 2px;
        }
        .ls-privacy-note {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          font-size: 11.5px;
          color: rgba(203, 213, 225, 0.82);
        }
        .ls-submit-btn {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          height: 38px;
          padding: 0 16px;
          border-radius: 999px;
          border: 1px solid #64d2ff;
          background: linear-gradient(135deg, #0071e3, #0a84ff);
          color: #ffffff;
          font-size: 12.5px;
          font-weight: 760;
          cursor: pointer;
        }
        .ls-submit-btn:disabled {
          opacity: 0.6;
          cursor: wait;
        }
        .ls-list {
          display: flex;
          flex-direction: column;
          gap: 9px;
        }
        .ls-empty {
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          gap: 7px;
          padding: 20px 14px;
          border-radius: 14px;
          background: rgba(255, 255, 255, 0.05);
          border: 1px solid rgba(255, 255, 255, 0.12);
        }
        .ls-empty strong {
          font-size: 13.5px;
          color: #ffffff;
        }
        .ls-empty p {
          margin: 0;
          max-width: 440px;
          font-size: 12px;
          color: rgba(203, 213, 225, 0.78);
        }
        .ls-drop-card {
          padding: 12px 14px;
          border-radius: 14px;
          background: rgba(255, 255, 255, 0.07);
          border: 1px solid rgba(255, 255, 255, 0.15);
          display: flex;
          flex-direction: column;
          gap: 9px;
        }
        .ls-drop-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          flex-wrap: wrap;
        }
        .ls-drop-kicker {
          display: block;
          font-size: 11px;
          font-weight: 700;
          color: #7dd3fc;
          margin-bottom: 2px;
        }
        .ls-drop-top h3 {
          margin: 0;
          font-size: 14.5px;
          font-weight: 760;
          color: #ffffff;
        }
        .ls-open-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          height: 32px;
          padding: 0 12px;
          border-radius: 999px;
          border: 1px solid rgba(100, 210, 255, 0.55);
          background: rgba(10, 132, 255, 0.28);
          color: #ffffff;
          font-size: 12px;
          font-weight: 720;
          cursor: pointer;
        }
        .ls-drop-secret {
          padding-top: 8px;
          border-top: 1px solid rgba(255, 255, 255, 0.12);
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .ls-drop-secret p {
          margin: 0;
          font-size: 13.5px;
          line-height: 1.55;
          color: #f8fafc;
          white-space: pre-wrap;
        }
        .ls-media-link {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          align-self: flex-start;
          padding: 5px 11px;
          border-radius: 999px;
          background: rgba(16, 185, 129, 0.2);
          border: 1px solid rgba(52, 211, 153, 0.45);
          color: #a7f3d0;
          font-size: 12px;
          font-weight: 680;
          text-decoration: none;
        }
        .ls-drop-meta {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          flex-wrap: wrap;
          font-size: 11px;
          color: rgba(203, 213, 225, 0.72);
        }
        .ls-drop-controls {
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }
        .ls-subtle-btn {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          height: 28px;
          padding: 0 10px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.18);
          background: rgba(255, 255, 255, 0.08);
          color: #e2e8f0;
          font-size: 11px;
          font-weight: 680;
          cursor: pointer;
        }
        .ls-subtle-btn.danger:hover {
          background: rgba(239, 68, 68, 0.32);
          border-color: rgba(252, 165, 165, 0.65);
          color: #fecaca;
        }
        .ls-sent-preview {
          margin: 0;
          font-size: 12px;
          color: rgba(203, 213, 225, 0.78);
        }
      `}</style>
    </section>
  );
}

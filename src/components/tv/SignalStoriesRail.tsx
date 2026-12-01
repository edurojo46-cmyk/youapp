import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Plus,
  Image as ImageIcon,
  Music,
  Type,
  KeyRound,
  X,
  Share2,
  Trash2,
  Clock,
  Infinity as InfinityIcon,
  Sparkles,
  Video,
  Square,
  RotateCcw,
  Eye,
  Bookmark,
  Ban,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CalendarClock
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { shareContentUniversal } from '../ui/GlobalShareSheet';
import {
  dismissOrBlockSignalDrop,
  getSignedPrivateVideoUrl,
  setSignalDropSavedForLater,
  type PrivateSignalDrop
} from '../../lib/tv/leaveSignalStore';
import {
  createSignalStory,
  deleteSignalStory,
  discoverPrivateLayerForStory,
  extractYoutubeIdFromStoryUrl,
  listActiveSignalStories,
  listStoryIdsWithSignalForMe,
  STORY_GRADIENT_PRESETS,
  type SignalStoryItem,
  type SignalStoryMediaType
} from '../../lib/tv/signalStoriesStore';

interface SignalOption {
  id: string;
  name: string;
}

interface SignalStoriesRailProps {
  signals: SignalOption[];
  defaultOpen?: boolean;
}

function formatDateEs(iso?: string | null): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString('es-AR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    });
  } catch {
    return iso;
  }
}

export function SignalStoriesRail({ signals, defaultOpen = false }: SignalStoriesRailProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [stories, setStories] = useState<SignalStoryItem[]>([]);
  const [mySecretStoryIds, setMySecretStoryIds] = useState<string[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [mediaType, setMediaType] = useState<SignalStoryMediaType>('photo');
  const [selectedSignalId, setSelectedSignalId] = useState(signals[0]?.id || 'justicia-social-signal-1');
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaFilePreview, setMediaFilePreview] = useState<string | null>(null);
  const [mediaUrl, setMediaUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [bgGradient, setBgGradient] = useState(STORY_GRADIENT_PRESETS[0]);
  const [isPermanent, setIsPermanent] = useState(false);

  // Optional private layer ("Algo especial para alguien")
  const [hasPrivateSignal, setHasPrivateSignal] = useState(false);
  const [recipientEmail, setRecipientEmail] = useState('');
  const [privateTeaser, setPrivateTeaser] = useState('');
  const [privateMessage, setPrivateMessage] = useState('');
  const [privateUnlockDate, setPrivateUnlockDate] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Optional short private video recorder (15-60s)
  const [isRecording, setIsRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const liveVidRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  // Fullscreen Story Viewer
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [activePrivateLayer, setActivePrivateLayer] = useState<PrivateSignalDrop | null>(null);
  const [privateSheetOpen, setPrivateSheetOpen] = useState(false);
  const [privateRevealed, setPrivateRevealed] = useState(false);
  const [privateSignedVideoUrl, setPrivateSignedVideoUrl] = useState<string | null>(null);

  const activeStory = viewerIndex !== null ? stories[viewerIndex] || null : null;
  const activeStoryId = activeStory?.id || null;

  useEffect(() => {
    if (signals.length > 0 && !signals.some((s) => s.id === selectedSignalId)) {
      setSelectedSignalId(signals[0].id);
    }
  }, [signals, selectedSignalId]);

  const loadAll = async () => {
    const { data } = await supabase.auth.getUser();
    const uid = data?.user && !data.user.is_anonymous ? data.user.id : null;
    setCurrentUserId(uid);
    const [list, secretIds] = await Promise.all([
      listActiveSignalStories(null),
      listStoryIdsWithSignalForMe()
    ]);
    setStories(list);
    setMySecretStoryIds(secretIds);
  };

  useEffect(() => {
    void loadAll();
  }, []);

  useEffect(() => {
    if (!activeStoryId) {
      setActivePrivateLayer(null);
      setPrivateSheetOpen(false);
      setPrivateRevealed(false);
      setPrivateSignedVideoUrl(null);
      return;
    }
    let cancelled = false;
    setActivePrivateLayer(null);
    setPrivateSheetOpen(false);
    setPrivateRevealed(false);
    setPrivateSignedVideoUrl(null);
    void discoverPrivateLayerForStory(activeStoryId).then((found) => {
      if (!cancelled) setActivePrivateLayer(found);
    });
    return () => {
      cancelled = true;
    };
  }, [activeStoryId]);

  const stopCamera = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (liveVidRef.current) liveVidRef.current.srcObject = null;
  };

  useEffect(() => {
    return () => {
      stopCamera();
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
      if (mediaFilePreview) URL.revokeObjectURL(mediaFilePreview);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleStartPrivateRec = async () => {
    setCreateError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCreateError('Tu navegador no permite grabar cámara acá.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 360 } },
        audio: true
      });
      streamRef.current = stream;
      if (liveVidRef.current) {
        liveVidRef.current.srcObject = stream;
        void liveVidRef.current.play().catch(() => {});
      }
      chunksRef.current = [];
      const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
        ? 'video/webm;codecs=vp8,opus'
        : MediaRecorder.isTypeSupported('video/webm')
          ? 'video/webm'
          : '';
      const rec = new MediaRecorder(stream, {
        ...(mime ? { mimeType: mime } : {}),
        videoBitsPerSecond: 650_000,
        audioBitsPerSecond: 64_000
      });
      recorderRef.current = rec;
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mime || 'video/webm' });
        if (recordedUrl) URL.revokeObjectURL(recordedUrl);
        setRecordedBlob(blob);
        setRecordedUrl(URL.createObjectURL(blob));
        setIsRecording(false);
        stopCamera();
      };
      rec.start(500);
      setIsRecording(true);
      setRecordSec(0);
      timerRef.current = window.setInterval(() => {
        setRecordSec((s) => {
          if (s + 1 >= 60) {
            recorderRef.current?.stop();
            return 60;
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      setCreateError('No pudimos acceder a tu cámara/micrófono.');
      stopCamera();
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setCreateError(null);
    const chosenSig = signals.find((s) => s.id === selectedSignalId) || {
      id: selectedSignalId,
      name: 'Mi Señal'
    };
    const res = await createSignalStory({
      signalId: chosenSig.id,
      signalName: chosenSig.name,
      mediaType,
      mediaFile,
      mediaUrl,
      caption,
      bgGradient,
      isPermanent,
      hasPrivateSignal,
      recipientEmail,
      privateTeaser,
      privateMessage,
      privateVideoBlob: recordedBlob,
      privateUnlockDate
    });
    setSubmitting(false);
    if (!res.ok) {
      setCreateError(res.error || 'No se pudo publicar la historia.');
      return;
    }
    setCreateOpen(false);
    setMediaFile(null);
    if (mediaFilePreview) URL.revokeObjectURL(mediaFilePreview);
    setMediaFilePreview(null);
    setMediaUrl('');
    setCaption('');
    setHasPrivateSignal(false);
    setRecipientEmail('');
    setPrivateTeaser('');
    setPrivateMessage('');
    setPrivateUnlockDate('');
    if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    setRecordedBlob(null);
    setRecordedUrl(null);
    await loadAll();
  };

  const handleRevealPrivate = async () => {
    if (!activePrivateLayer || activePrivateLayer.isLockedByDate) return;
    setPrivateRevealed(true);
    if (activePrivateLayer.videoStoragePath && !privateSignedVideoUrl) {
      const url = await getSignedPrivateVideoUrl(activePrivateLayer.videoStoragePath);
      if (url) setPrivateSignedVideoUrl(url);
    }
  };

  const getStoryPreviewThumb = (st: SignalStoryItem): string | null => {
    if (st.mediaType === 'photo' && st.mediaUrl) return st.mediaUrl;
    const ytId = extractYoutubeIdFromStoryUrl(st.mediaUrl);
    if (ytId) return `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
    return null;
  };

  return (
    <section className={`hs-section ${isOpen ? 'is-open' : 'is-collapsed'}`} aria-label="Historias con Señal">
      <button
        type="button"
        className="hs-toggle-head"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
      >
        <div className="hs-title-row">
          <Sparkles size={15} color="#7dd3fc" />
          <h2>Historias con Señal</h2>
          {stories.length > 0 && <span className="hs-count-pill">{stories.length}</span>}
          {mySecretStoryIds.length > 0 && (
            <span className="hs-secret-pill">✨ Señal para vos</span>
          )}
        </div>
        <span className={`hs-chevron ${isOpen ? 'is-open' : ''}`} aria-hidden="true">
          <ChevronDown size={17} />
        </span>
      </button>

      {isOpen && (
        <div className="hs-collapsible-body">
          <p className="hs-subtitle">
            Una historia para todos. Una señal privada solo para quien tiene la llave.
          </p>

          {/* CARRUSEL FAMILIAR DE HISTORIAS */}
          <div className="hs-rail">
            <button
              type="button"
              className="hs-bubble is-create"
              onClick={() => {
                setCreateError(null);
                setCreateOpen(true);
              }}
            >
              <span className="hs-ring is-add">
                <span className="hs-avatar is-add-inner">
                  <Plus size={24} strokeWidth={2.5} color="#7dd3fc" />
                </span>
              </span>
              <span className="hs-label">Tu historia</span>
            </button>

            {stories.map((st, idx) => {
              const thumb = getStoryPreviewThumb(st);
              const hasSecretForMe = mySecretStoryIds.includes(st.id);
              return (
                <button
                  key={st.id}
                  type="button"
                  className="hs-bubble"
                  onClick={() => setViewerIndex(idx)}
                >
                  <span className={`hs-ring ${hasSecretForMe ? 'is-secret-for-me' : ''}`}>
                    <span
                      className="hs-avatar"
                      style={!thumb ? { background: st.bgGradient || STORY_GRADIENT_PRESETS[0] } : undefined}
                    >
                      {thumb ? (
                        <img src={thumb} alt={st.caption || st.authorName} loading="lazy" referrerPolicy="no-referrer" />
                      ) : (
                        <span className="hs-avatar-text">
                          {(st.caption || st.signalName || '✨').slice(0, 18)}
                        </span>
                      )}
                      <span className="hs-dur-badge" title={st.isPermanent ? 'Historia permanente' : 'Dura 24 horas'}>
                        {st.isPermanent ? '∞' : '24h'}
                      </span>
                    </span>
                  </span>
                  <span className="hs-label">{st.authorName}</span>
                </button>
              );
            })}

            {stories.length === 0 && (
              <div className="hs-empty-hint">
                Tocá <strong>Tu historia</strong> para compartir una foto, canción o momento — y dejá opcionalmente una señal privada para alguien especial.
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL CREAR HISTORIA EN 3 PASOS (Portal a document.body para quedar siempre por encima) */}
      {createOpen &&
        typeof document !== 'undefined' &&
        createPortal(
        <div className="hs-modal-backdrop" role="dialog" aria-modal="true" aria-label="Crear historia con señal">
          <div className="hs-modal">
            <div className="hs-modal-head">
              <div>
                <h3>Nueva Historia con Señal</h3>
                <span>Una historia para todos · opcionalmente algo especial para alguien</span>
              </div>
              <button
                type="button"
                className="hs-close-btn"
                onClick={() => {
                  stopCamera();
                  setIsRecording(false);
                  setCreateOpen(false);
                }}
                aria-label="Cerrar"
              >
                <X size={16} />
              </button>
            </div>

            {createError && <div className="hs-error">{createError}</div>}

            <form className="hs-form" onSubmit={handlePublish}>
              {/* PASO 1: CONTENIDO DE LA HISTORIA */}
              <div className="hs-type-tabs">
                <button
                  type="button"
                  className={mediaType === 'photo' ? 'active' : ''}
                  onClick={() => setMediaType('photo')}
                >
                  <ImageIcon size={13} /> Foto
                </button>
                <button
                  type="button"
                  className={mediaType === 'music' ? 'active' : ''}
                  onClick={() => setMediaType('music')}
                >
                  <Music size={13} /> Canción / Video
                </button>
                <button
                  type="button"
                  className={mediaType === 'text' ? 'active' : ''}
                  onClick={() => setMediaType('text')}
                >
                  <Type size={13} /> Texto
                </button>
              </div>

              {mediaType === 'photo' && (
                <div className="hs-field">
                  <span>Foto para tu historia</span>
                  <label className="hs-file-btn">
                    <ImageIcon size={14} />
                    <span>{mediaFile ? mediaFile.name : 'Elegir foto de tu dispositivo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null;
                        setMediaFile(f);
                        if (mediaFilePreview) URL.revokeObjectURL(mediaFilePreview);
                        setMediaFilePreview(f ? URL.createObjectURL(f) : null);
                      }}
                    />
                  </label>
                  {mediaFilePreview && (
                    <img src={mediaFilePreview} alt="Vista previa" className="hs-photo-preview" />
                  )}
                </div>
              )}

              {(mediaType === 'music' || mediaType === 'video') && (
                <label className="hs-field">
                  <span>Enlace de YouTube (canción o video)</span>
                  <input
                    type="url"
                    value={mediaUrl}
                    onChange={(e) => setMediaUrl(e.target.value)}
                    placeholder="https://youtu.be/... o https://www.youtube.com/watch?v=..."
                  />
                </label>
              )}

              {mediaType === 'text' && (
                <div className="hs-swatches">
                  {STORY_GRADIENT_PRESETS.map((g) => (
                    <button
                      key={g}
                      type="button"
                      className={`hs-swatch ${bgGradient === g ? 'active' : ''}`}
                      style={{ background: g }}
                      onClick={() => setBgGradient(g)}
                      aria-label="Color de fondo"
                    />
                  ))}
                </div>
              )}

              <label className="hs-field">
                <span>{mediaType === 'text' ? 'Texto de tu historia' : 'Texto breve (opcional)'}</span>
                <input
                  type="text"
                  maxLength={180}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Compartí un momento, una canción o un pensamiento…"
                />
              </label>

              <div className="hs-row-2">
                <label className="hs-field">
                  <span>Señal</span>
                  <select value={selectedSignalId} onChange={(e) => setSelectedSignalId(e.target.value)}>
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

                <div className="hs-field">
                  <span>Duración</span>
                  <div className="hs-dur-toggle">
                    <button
                      type="button"
                      className={!isPermanent ? 'active' : ''}
                      onClick={() => setIsPermanent(false)}
                    >
                      <Clock size={12} /> 24 horas
                    </button>
                    <button
                      type="button"
                      className={isPermanent ? 'active' : ''}
                      onClick={() => setIsPermanent(true)}
                    >
                      <InfinityIcon size={12} /> Permanente
                    </button>
                  </div>
                </div>
              </div>

              {/* PASO 2: SWITCH "ALGO ESPECIAL PARA ALGUIEN" */}
              <button
                type="button"
                className={`hs-secret-toggle ${hasPrivateSignal ? 'active' : ''}`}
                onClick={() => setHasPrivateSignal((v) => !v)}
              >
                <KeyRound size={15} color={hasPrivateSignal ? '#7dd3fc' : '#94a3b8'} />
                <div style={{ flex: 1, textAlign: 'left' }}>
                  <strong>Algo especial para alguien</strong>
                  <span>Solo la cuenta autorizada verá «Hay algo más para vos» dentro de esta historia</span>
                </div>
                <span className={`hs-pill-state ${hasPrivateSignal ? 'on' : ''}`}>
                  {hasPrivateSignal ? 'Activo' : 'Opcional'}
                </span>
              </button>

              {hasPrivateSignal && (
                <div className="hs-secret-box">
                  <label className="hs-field">
                    <span>Cuenta autorizada (correo de Google / YOUAPP)</span>
                    <input
                      type="email"
                      required
                      value={recipientEmail}
                      onChange={(e) => setRecipientEmail(e.target.value)}
                      placeholder="nombre@gmail.com (sin contraseñas ni códigos)"
                    />
                  </label>

                  <label className="hs-field">
                    <span>Frase inicial misteriosa (opcional)</span>
                    <input
                      type="text"
                      maxLength={120}
                      value={privateTeaser}
                      onChange={(e) => setPrivateTeaser(e.target.value)}
                      placeholder="Ej. «Hay cosas que el tiempo no borra…»"
                    />
                  </label>

                  <label className="hs-field">
                    <span>Mensaje privado</span>
                    <textarea
                      rows={2}
                      maxLength={1200}
                      value={privateMessage}
                      onChange={(e) => setPrivateMessage(e.target.value)}
                      placeholder="Escribí lo que solo esa persona podrá leer…"
                    />
                  </label>

                  <div className="hs-rec-row">
                    {!isRecording && !recordedBlob && (
                      <button type="button" className="hs-mini-btn" onClick={() => void handleStartPrivateRec()}>
                        <Video size={13} /> Grabar video privado (hasta 60 s)
                      </button>
                    )}
                    {isRecording && (
                      <button
                        type="button"
                        className="hs-mini-btn danger"
                        onClick={() => recorderRef.current?.stop()}
                      >
                        <Square size={12} fill="currentColor" /> Detener ({recordSec}s / 60s)
                      </button>
                    )}
                    {recordedBlob && !isRecording && (
                      <button
                        type="button"
                        className="hs-mini-btn"
                        onClick={() => {
                          if (recordedUrl) URL.revokeObjectURL(recordedUrl);
                          setRecordedBlob(null);
                          setRecordedUrl(null);
                        }}
                      >
                        <RotateCcw size={12} /> Regrabar video ({recordSec}s)
                      </button>
                    )}
                  </div>

                  <video
                    ref={liveVidRef}
                    muted
                    playsInline
                    className="hs-rec-preview"
                    style={{ display: isRecording ? 'block' : 'none' }}
                  />
                  {recordedUrl && !isRecording && (
                    <video src={recordedUrl} controls playsInline className="hs-rec-preview" />
                  )}

                  <label className="hs-field">
                    <span>
                      <CalendarClock size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                      Abrir recién a partir de una fecha (opcional · Cápsula temporal)
                    </span>
                    <input
                      type="date"
                      value={privateUnlockDate}
                      onChange={(e) => setPrivateUnlockDate(e.target.value)}
                      min={new Date().toISOString().slice(0, 10)}
                    />
                  </label>
                </div>
              )}

              {/* PASO 3: PUBLICAR */}
              <button type="submit" className="hs-submit-btn" disabled={submitting}>
                <Sparkles size={14} />
                <span>{submitting ? 'Publicando…' : 'Publicar historia'}</span>
              </button>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* VISOR PANTALLA COMPLETA DE HISTORIA (Portal a document.body) */}
      {activeStory &&
        viewerIndex !== null &&
        typeof document !== 'undefined' &&
        createPortal(
        <div className="hs-viewer-backdrop" role="dialog" aria-modal="true" aria-label="Visor de historia">
          <div
            className="hs-viewer-card"
            style={{ background: activeStory.bgGradient || STORY_GRADIENT_PRESETS[0] }}
          >
            <div className="hs-viewer-top">
              <div className="hs-viewer-author">
                <strong>{activeStory.authorName}</strong>
                <span>
                  {activeStory.signalName} · {activeStory.isPermanent ? 'Permanente' : '24 horas'}
                </span>
              </div>
              <div className="hs-viewer-top-actions">
                <button
                  type="button"
                  className="hs-v-icon"
                  title="Compartir historia pública"
                  onClick={() =>
                    void shareContentUniversal({
                      title: `Historia de ${activeStory.authorName} · YOUAPPTV`,
                      text: activeStory.caption || `Mirá esta historia en ${activeStory.signalName}`,
                      url: `https://youapptv.com/senales`,
                      badge: 'YOUAPPTV'
                    })
                  }
                >
                  <Share2 size={15} />
                </button>
                {(activeStory.isLocalOnly || currentUserId === activeStory.authorUserId) && (
                  <button
                    type="button"
                    className="hs-v-icon"
                    title="Eliminar historia"
                    onClick={async () => {
                      const ok = await deleteSignalStory(activeStory);
                      if (ok) {
                        setViewerIndex(null);
                        await loadAll();
                      }
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                )}
                <button
                  type="button"
                  className="hs-v-icon"
                  aria-label="Cerrar"
                  onClick={() => setViewerIndex(null)}
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* CONTENIDO PÚBLICO DE LA HISTORIA */}
            <div className="hs-viewer-stage">
              {activeStory.mediaType === 'photo' && activeStory.mediaUrl && (
                <img
                  src={activeStory.mediaUrl}
                  alt={activeStory.caption || activeStory.authorName}
                  className="hs-viewer-img"
                />
              )}

              {(activeStory.mediaType === 'music' || activeStory.mediaType === 'video') &&
                (() => {
                  const ytId = extractYoutubeIdFromStoryUrl(activeStory.mediaUrl);
                  return ytId ? (
                    <iframe
                      src={`https://www.youtube.com/embed/${ytId}?autoplay=1&rel=0&playsinline=1`}
                      title={activeStory.caption || 'Historia en video'}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      className="hs-viewer-iframe"
                    />
                  ) : null;
                })()}

              {activeStory.mediaType === 'text' && (
                <div className="hs-viewer-text-center">
                  <p>{activeStory.caption}</p>
                </div>
              )}

              {activeStory.mediaType !== 'text' && activeStory.caption && (
                <div className="hs-viewer-caption">{activeStory.caption}</div>
              )}

              {viewerIndex > 0 && (
                <button
                  type="button"
                  className="hs-nav-arrow left"
                  aria-label="Historia anterior"
                  onClick={() => setViewerIndex(viewerIndex - 1)}
                >
                  <ChevronLeft size={20} />
                </button>
              )}
              {viewerIndex < stories.length - 1 && (
                <button
                  type="button"
                  className="hs-nav-arrow right"
                  aria-label="Siguiente historia"
                  onClick={() => setViewerIndex(viewerIndex + 1)}
                >
                  <ChevronRight size={20} />
                </button>
              )}
            </div>

            {/* CAPA PRIVADA DISCRETA: SOLO VISIBLE PARA LA IDENTIDAD AUTORIZADA */}
            {activePrivateLayer && !privateSheetOpen && (
              <div className="hs-secret-invite-bar">
                <button
                  type="button"
                  className="hs-secret-invite-btn"
                  onClick={() => setPrivateSheetOpen(true)}
                >
                  <KeyRound size={14} />
                  <span>
                    {activePrivateLayer.isLockedByDate
                      ? `⏳ Hay algo reservado para vos · abre el ${formatDateEs(activePrivateLayer.unlockAt)}`
                      : '✨ Hay algo más para vos'}
                  </span>
                </button>
              </div>
            )}

            {activePrivateLayer && privateSheetOpen && (
              <div className="hs-secret-overlay">
                <div className="hs-secret-overlay-head">
                  <span>✨ Una señal para vos</span>
                  <button type="button" className="hs-v-icon" onClick={() => setPrivateSheetOpen(false)}>
                    <X size={14} />
                  </button>
                </div>

                {activePrivateLayer.isLockedByDate ? (
                  <p className="hs-secret-body">
                    ⏳ Esta señal es una cápsula temporal. Se podrá abrir a partir del{' '}
                    <strong>{formatDateEs(activePrivateLayer.unlockAt)}</strong>.
                  </p>
                ) : !privateRevealed ? (
                  <div className="hs-secret-teaser-box">
                    {activePrivateLayer.teaserPhrase && (
                      <blockquote>«{activePrivateLayer.teaserPhrase}»</blockquote>
                    )}
                    <p>Solo vos podés descubrir este mensaje. Podés elegir no abrirlo ahora.</p>
                    <div className="hs-secret-btn-row">
                      <button
                        type="button"
                        className="hs-submit-btn"
                        onClick={() => void handleRevealPrivate()}
                      >
                        <Eye size={14} />
                        <span>
                          {activePrivateLayer.videoStoragePath ? 'Descubrir mi video' : 'Abrir mi señal'}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="hs-mini-btn"
                        onClick={async () => {
                          await setSignalDropSavedForLater(activePrivateLayer.id, true);
                          setPrivateSheetOpen(false);
                        }}
                      >
                        <Bookmark size={12} /> Guardar para después
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="hs-secret-revealed">
                    {privateSignedVideoUrl && (
                      <video src={privateSignedVideoUrl} controls playsInline className="hs-rec-preview" />
                    )}
                    {activePrivateLayer.message && (
                      <p className="hs-secret-body">{activePrivateLayer.message}</p>
                    )}
                    <div className="hs-secret-btn-row">
                      <button
                        type="button"
                        className="hs-mini-btn"
                        onClick={async () => {
                          await setSignalDropSavedForLater(activePrivateLayer.id, true);
                          setPrivateSheetOpen(false);
                        }}
                      >
                        <Bookmark size={12} /> Guardar para después
                      </button>
                      <button
                        type="button"
                        className="hs-mini-btn danger"
                        onClick={async () => {
                          await dismissOrBlockSignalDrop(activePrivateLayer.id, true);
                          setActivePrivateLayer(null);
                          setPrivateSheetOpen(false);
                          await loadAll();
                        }}
                      >
                        <Ban size={12} /> No recibir más de este remitente
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>,
        document.body
      )}

      <style>{`
        .hs-section {
          margin: 12px 0 16px;
          padding: 10px 16px;
          border-radius: 18px;
          background: linear-gradient(145deg, rgba(16, 26, 46, 0.7), rgba(10, 14, 24, 0.74));
          border: 1px solid rgba(125, 211, 252, 0.24);
          backdrop-filter: blur(20px);
          -webkit-backdrop-filter: blur(20px);
          transition: border-color 0.18s ease, padding 0.18s ease;
        }
        .hs-section.is-open {
          padding: 13px 16px 16px;
          border-radius: 22px;
        }
        .hs-toggle-head {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 2px 0;
          border: 0;
          background: transparent;
          color: #ffffff;
          cursor: pointer;
          text-align: left;
        }
        .hs-title-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
        .hs-title-row h2 { margin: 0; font-size: 15px; font-weight: 780; color: #ffffff; letter-spacing: -0.02em; }
        .hs-count-pill {
          font-size: 11px; font-weight: 760; padding: 1px 8px; border-radius: 999px;
          background: rgba(125, 211, 252, 0.16); border: 1px solid rgba(125, 211, 252, 0.36); color: #bae6fd;
        }
        .hs-secret-pill {
          font-size: 10.5px; font-weight: 760; padding: 2px 9px; border-radius: 999px;
          background: linear-gradient(135deg, rgba(244, 114, 182, 0.26), rgba(56, 189, 248, 0.24));
          border: 1px solid rgba(244, 114, 182, 0.52); color: #fdf2f8;
        }
        .hs-chevron {
          display: inline-flex; align-items: center; justify-content: center;
          width: 28px; height: 28px; border-radius: 999px;
          background: rgba(255, 255, 255, 0.07);
          color: rgba(226, 232, 240, 0.86);
          transition: transform 0.2s ease, background 0.16s ease;
          flex-shrink: 0;
        }
        .hs-toggle-head:hover .hs-chevron { background: rgba(255, 255, 255, 0.14); color: #ffffff; }
        .hs-chevron.is-open { transform: rotate(180deg); }
        .hs-collapsible-body {
          margin-top: 10px;
          padding-top: 10px;
          border-top: 1px solid rgba(255, 255, 255, 0.08);
        }
        .hs-subtitle { margin: 0 0 12px; font-size: 12.2px; color: rgba(226, 232, 240, 0.76); }
        .hs-rail { display: flex; align-items: center; gap: 13px; overflow-x: auto; padding-bottom: 4px; scrollbar-width: none; }
        .hs-rail::-webkit-scrollbar { display: none; }
        .hs-bubble {
          display: flex; flex-direction: column; align-items: center; gap: 6px;
          background: transparent; border: 0; padding: 0; cursor: pointer; flex-shrink: 0; width: 74px;
        }
        .hs-ring {
          width: 68px; height: 68px; border-radius: 999px; padding: 2.5px;
          background: linear-gradient(135deg, #38bdf8, #0a84ff);
          display: flex; align-items: center; justify-content: center;
        }
        .hs-ring.is-add { background: rgba(125, 211, 252, 0.35); border: 1.5px dashed rgba(125, 211, 252, 0.75); }
        .hs-ring.is-secret-for-me {
          background: linear-gradient(135deg, #f472b6, #38bdf8, #a78bfa);
          box-shadow: 0 0 16px rgba(244, 114, 182, 0.55);
        }
        .hs-avatar {
          position: relative; width: 100%; height: 100%; border-radius: 999px; overflow: hidden;
          background: rgba(12, 18, 30, 0.9); display: flex; align-items: center; justify-content: center;
        }
        .hs-avatar img { width: 100%; height: 100%; object-fit: cover; }
        .hs-avatar-text { font-size: 9.5px; font-weight: 700; color: #ffffff; text-align: center; padding: 4px; line-height: 1.15; }
        .hs-dur-badge {
          position: absolute; bottom: 2px; right: 2px; font-size: 9px; font-weight: 800;
          padding: 1px 4px; border-radius: 999px; background: rgba(0, 0, 0, 0.78); color: #ffffff;
        }
        .hs-label {
          font-size: 11px; font-weight: 640; color: rgba(241, 245, 249, 0.9);
          max-width: 74px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }
        .hs-empty-hint { font-size: 12px; color: rgba(203, 213, 225, 0.76); line-height: 1.4; max-width: 420px; }

        /* MODAL CREAR */
        .hs-modal-backdrop, .hs-viewer-backdrop {
          position: fixed; inset: 0; z-index: 9999; background: rgba(4, 8, 16, 0.86);
          backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
          display: flex; align-items: center; justify-content: center; padding: 14px;
        }
        .hs-modal {
          width: 100%; max-width: 500px; max-height: 90vh; overflow-y: auto;
          border-radius: 22px; padding: 16px 18px; background: rgba(14, 20, 34, 0.96);
          border: 1px solid rgba(125, 211, 252, 0.32); box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
        }
        .hs-modal-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; margin-bottom: 12px; }
        .hs-modal-head h3 { margin: 0; font-size: 16px; color: #ffffff; }
        .hs-modal-head span { font-size: 11.5px; color: rgba(203, 213, 225, 0.75); }
        .hs-close-btn, .hs-v-icon {
          width: 32px; height: 32px; border-radius: 999px; border: 1px solid rgba(255, 255, 255, 0.2);
          background: rgba(255, 255, 255, 0.1); color: #ffffff; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
        }
        .hs-error {
          margin-bottom: 10px; padding: 8px 11px; border-radius: 10px;
          background: rgba(239, 68, 68, 0.22); border: 1px solid rgba(248, 113, 113, 0.55); color: #fecaca; font-size: 12px;
        }
        .hs-form { display: flex; flex-direction: column; gap: 10px; }
        .hs-type-tabs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
        .hs-type-tabs button {
          display: inline-flex; align-items: center; justify-content: center; gap: 5px; height: 35px;
          border-radius: 10px; border: 1px solid rgba(255, 255, 255, 0.16); background: rgba(255, 255, 255, 0.06);
          color: #e2e8f0; font-size: 12px; font-weight: 700; cursor: pointer;
        }
        .hs-type-tabs button.active { background: rgba(10, 132, 255, 0.3); border-color: #64d2ff; color: #ffffff; }
        .hs-field { display: flex; flex-direction: column; gap: 5px; }
        .hs-field > span { font-size: 11.5px; font-weight: 680; color: rgba(226, 232, 240, 0.85); }
        .hs-field input, .hs-field select, .hs-field textarea {
          width: 100%; box-sizing: border-box; padding: 9px 11px; border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.18); background: rgba(6, 10, 20, 0.72);
          color: #ffffff; font-size: 13px; font-family: inherit; outline: none;
        }
        .hs-file-btn {
          display: inline-flex; align-items: center; justify-content: center; gap: 7px; height: 40px;
          border-radius: 11px; border: 1px dashed rgba(125, 211, 252, 0.55); background: rgba(10, 132, 255, 0.14);
          color: #bae6fd; font-size: 12.5px; font-weight: 700; cursor: pointer;
        }
        .hs-photo-preview, .hs-rec-preview { width: 100%; max-height: 200px; border-radius: 11px; object-fit: cover; background: #000; }
        .hs-swatches { display: flex; gap: 8px; }
        .hs-swatch { width: 32px; height: 32px; border-radius: 999px; border: 2px solid transparent; cursor: pointer; }
        .hs-swatch.active { border-color: #ffffff; transform: scale(1.1); }
        .hs-row-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
        .hs-dur-toggle { display: flex; gap: 5px; }
        .hs-dur-toggle button {
          flex: 1; height: 36px; display: inline-flex; align-items: center; justify-content: center; gap: 4px;
          border-radius: 10px; border: 1px solid rgba(255, 255, 255, 0.16); background: rgba(255, 255, 255, 0.06);
          color: #cbd5e1; font-size: 11.5px; font-weight: 700; cursor: pointer;
        }
        .hs-dur-toggle button.active { background: rgba(10, 132, 255, 0.28); border-color: #64d2ff; color: #ffffff; }
        .hs-secret-toggle {
          display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 13px;
          border: 1px solid rgba(255, 255, 255, 0.16); background: rgba(255, 255, 255, 0.05); color: #ffffff; cursor: pointer;
        }
        .hs-secret-toggle.active { background: rgba(10, 132, 255, 0.2); border-color: #64d2ff; }
        .hs-secret-toggle strong { display: block; font-size: 12.5px; }
        .hs-secret-toggle span { font-size: 11px; color: rgba(203, 213, 225, 0.78); }
        .hs-pill-state { font-size: 10.5px; font-weight: 760; padding: 3px 8px; border-radius: 999px; background: rgba(255, 255, 255, 0.1); }
        .hs-pill-state.on { background: #0a84ff; color: #ffffff; }
        .hs-secret-box {
          padding: 11px; border-radius: 13px; background: rgba(6, 10, 20, 0.55);
          border: 1px solid rgba(100, 210, 255, 0.28); display: flex; flex-direction: column; gap: 8px;
        }
        .hs-rec-row { display: flex; gap: 8px; flex-wrap: wrap; }
        .hs-mini-btn {
          display: inline-flex; align-items: center; gap: 5px; height: 32px; padding: 0 11px;
          border-radius: 999px; border: 1px solid rgba(255, 255, 255, 0.2); background: rgba(255, 255, 255, 0.08);
          color: #f8fafc; font-size: 11.5px; font-weight: 700; cursor: pointer;
        }
        .hs-mini-btn.danger { background: rgba(239, 68, 68, 0.3); border-color: rgba(248, 113, 113, 0.65); color: #fecaca; }
        .hs-submit-btn {
          display: inline-flex; align-items: center; justify-content: center; gap: 7px; height: 40px; padding: 0 18px;
          border-radius: 999px; border: 1px solid #64d2ff; background: linear-gradient(135deg, #0071e3, #0a84ff);
          color: #ffffff; font-size: 13px; font-weight: 760; cursor: pointer;
        }

        /* VISOR STORIES */
        .hs-viewer-card {
          position: relative; width: 100%; max-width: 420px; height: min(86vh, 720px);
          border-radius: 24px; overflow: hidden; display: flex; flex-direction: column;
          border: 1px solid rgba(255, 255, 255, 0.22); box-shadow: 0 28px 70px rgba(0, 0, 0, 0.72);
        }
        .hs-viewer-top {
          position: relative; z-index: 4; display: flex; align-items: center; justify-content: space-between;
          padding: 12px 14px; background: linear-gradient(180deg, rgba(0, 0, 0, 0.72), transparent);
        }
        .hs-viewer-author strong { display: block; font-size: 14px; color: #ffffff; }
        .hs-viewer-author span { font-size: 11px; color: rgba(226, 232, 240, 0.8); }
        .hs-viewer-top-actions { display: inline-flex; gap: 6px; }
        .hs-viewer-stage { position: relative; flex: 1; display: flex; align-items: center; justify-content: center; overflow: hidden; }
        .hs-viewer-img { width: 100%; height: 100%; object-fit: cover; }
        .hs-viewer-iframe { width: 100%; aspect-ratio: 16 / 9; border: 0; }
        .hs-viewer-text-center { padding: 28px 22px; text-align: center; }
        .hs-viewer-text-center p { margin: 0; font-size: 22px; font-weight: 740; color: #ffffff; line-height: 1.35; }
        .hs-viewer-caption {
          position: absolute; left: 14px; right: 14px; bottom: 72px; z-index: 3;
          padding: 9px 12px; border-radius: 12px; background: rgba(0, 0, 0, 0.56);
          backdrop-filter: blur(8px); color: #ffffff; font-size: 13px; text-align: center;
        }
        .hs-nav-arrow {
          position: absolute; top: 50%; transform: translateY(-50%); z-index: 4;
          width: 34px; height: 34px; border-radius: 999px; border: 0;
          background: rgba(0, 0, 0, 0.45); color: #ffffff; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
        }
        .hs-nav-arrow.left { left: 8px; }
        .hs-nav-arrow.right { right: 8px; }
        .hs-secret-invite-bar {
          position: absolute; left: 14px; right: 14px; bottom: 16px; z-index: 6; display: flex; justify-content: center;
        }
        .hs-secret-invite-btn {
          display: inline-flex; align-items: center; gap: 7px; height: 40px; padding: 0 18px;
          border-radius: 999px; border: 1px solid rgba(244, 114, 182, 0.7);
          background: rgba(14, 20, 38, 0.88); backdrop-filter: blur(16px);
          color: #ffffff; font-size: 12.5px; font-weight: 760; cursor: pointer;
          box-shadow: 0 8px 28px rgba(244, 114, 182, 0.35);
        }
        .hs-secret-overlay {
          position: absolute; left: 12px; right: 12px; bottom: 12px; z-index: 8;
          padding: 14px; border-radius: 18px; background: rgba(10, 14, 26, 0.95);
          border: 1px solid rgba(125, 211, 252, 0.45); backdrop-filter: blur(20px);
          display: flex; flex-direction: column; gap: 10px; max-height: 70%; overflow-y: auto;
        }
        .hs-secret-overlay-head { display: flex; align-items: center; justify-content: space-between; font-size: 13px; font-weight: 760; color: #bae6fd; }
        .hs-secret-teaser-box blockquote {
          margin: 0 0 6px; padding-left: 10px; border-left: 2px solid #64d2ff;
          font-size: 15px; font-style: italic; color: #ffffff;
        }
        .hs-secret-teaser-box p, .hs-secret-body { margin: 0; font-size: 13px; color: #e2e8f0; line-height: 1.5; white-space: pre-wrap; }
        .hs-secret-btn-row { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 8px; }
        .hs-secret-revealed { display: flex; flex-direction: column; gap: 9px; }
      `}</style>
    </section>
  );
}

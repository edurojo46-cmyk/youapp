import { useEffect, useState } from 'react';
import { Eye, KeyRound, ExternalLink, Bookmark, Ban } from 'lucide-react';
import {
  discoverPrivateSignalsForMe,
  dismissOrBlockSignalDrop,
  getSignedPrivateVideoUrl,
  listMemoryQuestionsForSignal,
  setSignalDropSavedForLater,
  unlockMemorySignalDrop,
  type MemoryQuestionPrompt,
  type PrivateSignalDrop
} from '../../lib/tv/leaveSignalStore';

interface SignalSecretDiscoveryBannerProps {
  signalId?: string | null;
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

export function SignalSecretDiscoveryBanner({ signalId }: SignalSecretDiscoveryBannerProps) {
  const [drops, setDrops] = useState<PrivateSignalDrop[]>([]);
  const [memoryQuestions, setMemoryQuestions] = useState<MemoryQuestionPrompt[]>([]);
  const [openedId, setOpenedId] = useState<string | null>(null);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [memoryAnswers, setMemoryAnswers] = useState<Record<string, string>>({});
  const [memoryError, setMemoryError] = useState<string | null>(null);

  useEffect(() => {
    if (!signalId) {
      setDrops([]);
      setMemoryQuestions([]);
      return;
    }
    let cancelled = false;
    void Promise.all([
      discoverPrivateSignalsForMe(signalId),
      listMemoryQuestionsForSignal(signalId)
    ]).then(([foundDrops, foundQuestions]) => {
      if (cancelled) return;
      setDrops(foundDrops);
      setMemoryQuestions(foundQuestions);
    });
    return () => {
      cancelled = true;
    };
  }, [signalId]);

  if (drops.length === 0 && memoryQuestions.length === 0) return null;

  const handleToggleOpen = async (drop: PrivateSignalDrop) => {
    if (drop.isLockedByDate) return;
    const willOpen = openedId !== drop.id;
    setOpenedId(willOpen ? drop.id : null);
    if (willOpen && drop.videoStoragePath && !signedUrls[drop.id]) {
      const url = await getSignedPrivateVideoUrl(drop.videoStoragePath);
      if (url) setSignedUrls((prev) => ({ ...prev, [drop.id]: url }));
    }
  };

  const handleSaveForLater = async (drop: PrivateSignalDrop) => {
    const ok = await setSignalDropSavedForLater(drop.id, !drop.savedForLater);
    if (ok) {
      setDrops((prev) =>
        prev.map((d) => (d.id === drop.id ? { ...d, savedForLater: !drop.savedForLater } : d))
      );
      if (openedId === drop.id) setOpenedId(null);
    }
  };

  const handleUnlockMemory = async (q: MemoryQuestionPrompt) => {
    setMemoryError(null);
    const ans = memoryAnswers[q.id] || '';
    const unlocked = await unlockMemorySignalDrop(q.id, ans);
    if (!unlocked) {
      setMemoryError('Esa respuesta no coincide con la llave.');
      return;
    }
    setDrops((prev) => (prev.some((d) => d.id === unlocked.id) ? prev : [unlocked, ...prev]));
    setMemoryQuestions((prev) => prev.filter((item) => item.id !== q.id));
    if (!unlocked.isLockedByDate) {
      setOpenedId(unlocked.id);
      if (unlocked.videoStoragePath) {
        const url = await getSignedPrivateVideoUrl(unlocked.videoStoragePath);
        if (url) setSignedUrls((prev) => ({ ...prev, [unlocked.id]: url }));
      }
    }
    setMemoryOpen(false);
  };

  const handleDismiss = async (dropId: string, blockSender: boolean) => {
    await dismissOrBlockSignalDrop(dropId, blockSender);
    setDrops((prev) => prev.filter((d) => d.id !== dropId));
    if (openedId === dropId) setOpenedId(null);
  };

  return (
    <div className="ssdb-wrap" role="region" aria-label="Señal privada reservada">
      {drops.map((drop) => {
        const isOpen = openedId === drop.id;
        const hasVideo = Boolean(drop.videoStoragePath || drop.dropMode === 'video');
        return (
          <div key={drop.id} className="ssdb-card">
            <div className="ssdb-row">
              <div>
                <span className="ssdb-kicker">
                  {drop.isLockedByDate
                    ? `⏳ Cápsula temporal reservada · se abre el ${formatDateEs(drop.unlockAt)}`
                    : '✨ Hay una señal para vos'}
                </span>
                {drop.teaserPhrase && !isOpen && (
                  <blockquote className="ssdb-quote">«{drop.teaserPhrase}»</blockquote>
                )}
              </div>

              {!drop.isLockedByDate && (
                <div className="ssdb-actions">
                  <button
                    type="button"
                    className="ssdb-btn primary"
                    onClick={() => void handleToggleOpen(drop)}
                  >
                    <Eye size={12} />
                    <span>
                      {isOpen
                        ? 'Ocultar'
                        : hasVideo
                          ? 'Descubrir mi video'
                          : 'Abrir mi señal'}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="ssdb-btn"
                    title="Guardar para después"
                    onClick={() => void handleSaveForLater(drop)}
                  >
                    <Bookmark size={12} />
                  </button>
                </div>
              )}
            </div>

            {isOpen && !drop.isLockedByDate && (
              <div className="ssdb-secret">
                <strong>{drop.title}</strong>
                {drop.videoStoragePath && signedUrls[drop.id] && (
                  <video
                    src={signedUrls[drop.id]}
                    controls
                    playsInline
                    className="ssdb-video"
                  />
                )}
                {drop.message && <p>{drop.message}</p>}
                {drop.attachedMediaUrl && (
                  <a
                    href={drop.attachedMediaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ssdb-link"
                  >
                    <ExternalLink size={12} />
                    <span>Abrir recuerdo dedicado</span>
                  </a>
                )}
                <div className="ssdb-foot">
                  <span>{drop.senderDisplayName || 'Un creador en YOUAPP'}</span>
                  <button
                    type="button"
                    className="ssdb-block"
                    onClick={() => void handleDismiss(drop.id, true)}
                  >
                    <Ban size={11} />
                    <span>No recibir más de este remitente</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}

      {memoryQuestions.length > 0 && (
        <div className="ssdb-card">
          <div className="ssdb-row">
            <span className="ssdb-kicker">
              <KeyRound size={12} /> Hay una señal con Recuerdo Llave en este canal
            </span>
            <button
              type="button"
              className="ssdb-btn"
              onClick={() => setMemoryOpen((v) => !v)}
            >
              {memoryOpen ? 'Cerrar' : 'Probar llave'}
            </button>
          </div>
          {memoryOpen && (
            <div className="ssdb-mem-list">
              {memoryQuestions.map((q) => (
                <form
                  key={q.id}
                  className="ssdb-mem-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleUnlockMemory(q);
                  }}
                >
                  <label>{q.memoryQuestion}</label>
                  <div className="ssdb-mem-row">
                    <input
                      type="text"
                      value={memoryAnswers[q.id] || ''}
                      onChange={(e) =>
                        setMemoryAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                      }
                      placeholder="Tu respuesta…"
                    />
                    <button type="submit" className="ssdb-btn primary">
                      Abrir
                    </button>
                  </div>
                </form>
              ))}
              {memoryError && <span className="ssdb-err">{memoryError}</span>}
            </div>
          )}
        </div>
      )}

      <style>{`
        .ssdb-wrap { display: flex; flex-direction: column; gap: 8px; margin: 6px 8px 8px; }
        .ssdb-card {
          padding: 11px 13px; border-radius: 14px; background: rgba(14, 24, 44, 0.88);
          border: 1px solid rgba(125, 211, 252, 0.44); backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px); display: flex; flex-direction: column; gap: 8px;
        }
        .ssdb-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
        .ssdb-kicker { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 740; color: #bae6fd; }
        .ssdb-quote { margin: 4px 0 0; padding-left: 9px; border-left: 2px solid #64d2ff; font-size: 14px; font-style: italic; font-weight: 650; color: #ffffff; }
        .ssdb-actions { display: inline-flex; align-items: center; gap: 6px; }
        .ssdb-btn {
          display: inline-flex; align-items: center; gap: 5px; height: 29px; padding: 0 11px;
          border-radius: 999px; border: 1px solid rgba(255, 255, 255, 0.2); background: rgba(255, 255, 255, 0.08);
          color: #f8fafc; font-size: 11.5px; font-weight: 700; cursor: pointer;
        }
        .ssdb-btn.primary { background: linear-gradient(135deg, #0071e3, #0a84ff); border-color: #64d2ff; color: #ffffff; }
        .ssdb-secret { padding-top: 8px; border-top: 1px solid rgba(255, 255, 255, 0.14); display: flex; flex-direction: column; gap: 7px; }
        .ssdb-secret strong { font-size: 14px; color: #ffffff; }
        .ssdb-secret p { margin: 0; font-size: 13px; line-height: 1.5; color: #f1f5f9; white-space: pre-wrap; }
        .ssdb-video { width: 100%; max-height: 240px; border-radius: 11px; background: #000; }
        .ssdb-link {
          display: inline-flex; align-items: center; gap: 5px; align-self: flex-start; padding: 4px 10px;
          border-radius: 999px; background: rgba(16, 185, 129, 0.2); border: 1px solid rgba(52, 211, 153, 0.45);
          color: #a7f3d0; font-size: 11.5px; font-weight: 700; text-decoration: none;
        }
        .ssdb-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; font-size: 11px; color: rgba(203, 213, 225, 0.72); }
        .ssdb-block { display: inline-flex; align-items: center; gap: 4px; border: 0; background: transparent; color: rgba(252, 165, 165, 0.85); font-size: 11px; font-weight: 680; cursor: pointer; }
        .ssdb-mem-list { display: flex; flex-direction: column; gap: 8px; }
        .ssdb-mem-form { display: flex; flex-direction: column; gap: 5px; }
        .ssdb-mem-form label { font-size: 12px; color: #e2e8f0; font-weight: 650; }
        .ssdb-mem-row { display: flex; gap: 6px; }
        .ssdb-mem-row input { flex: 1; min-width: 0; height: 32px; padding: 0 10px; border-radius: 9px; border: 1px solid rgba(255, 255, 255, 0.2); background: rgba(0, 0, 0, 0.35); color: #ffffff; font-size: 12px; }
        .ssdb-err { font-size: 11.5px; color: #fca5a5; }
      `}</style>
    </div>
  );
}

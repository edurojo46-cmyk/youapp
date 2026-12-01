import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Plus,
  Radio,
  RadioTower,
  Play,
  RefreshCw,
  X,
  Loader2,
  Share2
} from 'lucide-react';
import {
  buildAtlasDraftSignal,
  buildShareableSignalUrl,
  convertAtlasDraftToCustomSignal,
  EDITORIAL_ROLE_LABELS,
  formatShortDuration,
  recordBuilderChannelFeedback,
  type AtlasDraftSignal,
  type AtlasSignalStyle
} from '../../lib/tv/atlasSignalBuilder';
import { shareContentUniversal } from '../ui/GlobalShareSheet';
import { useSignalStore } from '../../lib/tv/signalStore';
import { usePlayerStore } from '../../store/usePlayerStore';

interface Props {
  compact?: boolean;
  onSignalLaunched?: (signalId: string) => void;
  activeSignalName?: string;
  onAppendVideosToCurrentSignal?: (videos: AtlasDraftSignal['videos']) => void;
  launchButtonLabel?: string;
  onSubmitDraft?: (draft: AtlasDraftSignal, customTitle: string) => void;
}

const VIDEO_COUNT_OPTIONS = [3, 6, 9, 12, 18] as const;
const BUILDER_PREFS_KEY = 'youapp_atlas_builder_prefs_v1';

const STYLE_OPTIONS: Array<{ id: AtlasSignalStyle; label: string }> = [
  { id: 'general', label: 'General' },
  { id: 'noticias', label: 'Noticias' },
  { id: 'documental', label: 'Documental' },
  { id: 'pelicula', label: 'Película' },
  { id: 'tutorial', label: 'Tutorial' },
  { id: 'musica', label: 'Música / Vivo' }
];

function loadBuilderPrefs(): { style: AtlasSignalStyle; videoCount: number } {
  try {
    const raw = localStorage.getItem(BUILDER_PREFS_KEY);
    if (!raw) return { style: 'general', videoCount: 9 };
    const parsed = JSON.parse(raw);
    const validStyle = STYLE_OPTIONS.some((o) => o.id === parsed?.style)
      ? (parsed.style as AtlasSignalStyle)
      : 'general';
    const validCount = VIDEO_COUNT_OPTIONS.includes(parsed?.videoCount) ? Number(parsed.videoCount) : 9;
    return { style: validStyle, videoCount: validCount };
  } catch {
    return { style: 'general', videoCount: 9 };
  }
}

function saveBuilderPrefs(style: AtlasSignalStyle, videoCount: number): void {
  try {
    localStorage.setItem(BUILDER_PREFS_KEY, JSON.stringify({ style, videoCount }));
  } catch {
    // ignore
  }
}

export function AtlasBuildSignalBox({
  compact = false,
  onSignalLaunched,
  activeSignalName,
  onAppendVideosToCurrentSignal,
  launchButtonLabel,
  onSubmitDraft
}: Props) {
  const navigate = useNavigate();
  const setSignal = useSignalStore((s) => s.setSignal);

  const initialPrefs = loadBuilderPrefs();
  const [topic, setTopic] = useState('');
  const [style, setStyle] = useState<AtlasSignalStyle>(initialPrefs.style);
  const [videoCount, setVideoCount] = useState<number>(initialPrefs.videoCount);
  const [showOptions, setShowOptions] = useState(false);
  const [isBuilding, setIsBuilding] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [draft, setDraft] = useState<AtlasDraftSignal | null>(null);
  const [customTitle, setCustomTitle] = useState('');
  const [isLaunching, setIsLaunching] = useState(false);
  const [addedVideoIds, setAddedVideoIds] = useState<Record<string, boolean>>({});

  const runBuild = async (seedTopic?: string, seedStyle?: AtlasSignalStyle, seedCount?: number) => {
    const targetTopic = (seedTopic ?? topic).trim();
    const targetStyle = seedStyle ?? style;
    const targetCount = seedCount ?? videoCount;
    if (targetTopic.length < 2 || isBuilding) return;

    setTopic(targetTopic);
    setStyle(targetStyle);
    setVideoCount(targetCount);
    setErrorMsg(null);
    setIsBuilding(true);
    setProgressText(`ATLAS está buscando ${targetCount} videos reales sobre «${targetTopic}»…`);

    try {
      const built = await buildAtlasDraftSignal({
        topic: targetTopic,
        style: targetStyle,
        count: targetCount,
        onProgress: (_idx, label) => setProgressText(label)
      });
      if (!built || built.videos.length === 0) {
        setErrorMsg('No encontramos suficientes videos embebibles para ese tema. Probá con otra palabra clave.');
        return;
      }
      setDraft(built);
      setCustomTitle(built.title);
      setAddedVideoIds({});
    } catch {
      setErrorMsg('No se pudo armar la señal en este momento. Intentá de nuevo.');
    } finally {
      setIsBuilding(false);
      setProgressText('');
    }
  };

  const handleSwapVideo = (idx: number) => {
    if (!draft) return;
    if (draft.reservePool.length === 0) return;
    const [replacement, ...restReserve] = draft.reservePool;
    const current = draft.videos[idx];
    recordBuilderChannelFeedback(current.channelName, -1);
    const nextVideos = [...draft.videos];
    nextVideos[idx] = { ...replacement, role: current.role };
    setDraft({
      ...draft,
      coverVideoId: idx === 0 ? replacement.videoId : draft.coverVideoId,
      videos: nextVideos,
      reservePool: [...restReserve, current]
    });
  };

  const handleMoveVideo = (idx: number, dir: -1 | 1) => {
    if (!draft) return;
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= draft.videos.length) return;
    const nextVideos = [...draft.videos];
    const tmp = nextVideos[idx];
    nextVideos[idx] = nextVideos[targetIdx];
    nextVideos[targetIdx] = tmp;
    setDraft({
      ...draft,
      coverVideoId: nextVideos[0]?.videoId || draft.coverVideoId,
      videos: nextVideos
    });
  };

  const handleRemoveVideo = (idx: number) => {
    if (!draft || draft.videos.length <= 1) return;
    const removed = draft.videos[idx];
    if (removed) recordBuilderChannelFeedback(removed.channelName, -1);
    const nextVideos = draft.videos.filter((_, i) => i !== idx);
    setDraft({
      ...draft,
      coverVideoId: nextVideos[0]?.videoId || draft.coverVideoId,
      videos: nextVideos
    });
  };

  const handleLaunchSignal = async () => {
    if (!draft || isLaunching) return;
    setIsLaunching(true);
    try {
      for (const v of draft.videos.slice(0, 3)) {
        recordBuilderChannelFeedback(v.channelName, 1);
      }
      if (onSubmitDraft) {
        onSubmitDraft(draft, customTitle);
        setDraft(null);
        return;
      }
      const builtSignal = convertAtlasDraftToCustomSignal(draft, customTitle);
      usePlayerStore.getState().setIsMuted(false, true);
      setSignal(builtSignal, { saveToOwn: false });
      onSignalLaunched?.(builtSignal.id);
      navigate(`/misenal1?signal=${encodeURIComponent(builtSignal.id)}`);
    } finally {
      setIsLaunching(false);
    }
  };

  return (
    <section
      className={`abx-box ${compact ? 'is-compact' : ''}`}
      aria-label="Armá tu señal con ATLAS"
    >
      {/* OPCIÓN A — CINEMA STAGE (APPLE TV+ LIQUID GLASS FLOATING PILL) */}
      <form
        className="abx-cinema-bar"
        onSubmit={(e) => {
          e.preventDefault();
          void runBuild();
        }}
      >
        <input
          type="text"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="Ej: U2, Historia de Roma, Fútbol táctico, Asado…"
          aria-label="Tema para armar tu señal"
          disabled={isBuilding}
        />
        <button type="submit" className="abx-submit-btn" disabled={isBuilding || topic.trim().length < 2}>
          {isBuilding ? <Loader2 size={14} className="abx-spin" /> : <RadioTower size={15} />}
          <span className="abx-submit-label-full">{isBuilding ? 'Armando…' : 'Armar señal'}</span>
          <span className="abx-submit-label-short">{isBuilding ? '…' : 'Armar'}</span>
        </button>
      </form>

      {/* TIRADOR IDÉNTICO AL DESPLEGABLE DE BARRA INTELIGENTE DE MITV / REPRODUCTORES */}
      <div className="abx-handle-wrap">
        <button
          type="button"
          className={`abx-pcd-white-btn ${showOptions ? 'is-open' : ''}`}
          onClick={() => setShowOptions((v) => !v)}
          aria-expanded={showOptions}
          aria-label={showOptions ? 'Ocultar opciones de señal' : 'Desplegar opciones de señal'}
          title={showOptions ? 'Ocultar opciones' : 'Desplegar opciones'}
        >
          <span className="abx-pcd-grip" aria-hidden="true" />
          {showOptions ? <ChevronUp size={14} strokeWidth={2.5} /> : <ChevronDown size={14} strokeWidth={2.5} />}
        </button>
      </div>

      {showOptions && (
        <div className="abx-options-drawer">
          <div className="abx-cinema-modes">
            <div className="abx-styles" role="tablist" aria-label="Estilo de señal">
              {STYLE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={style === opt.id}
                  className={`abx-style-chip ${style === opt.id ? 'active' : ''}`}
                  onClick={() => {
                    setStyle(opt.id);
                    saveBuilderPrefs(opt.id, videoCount);
                  }}
                  disabled={isBuilding}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="abx-count-row" role="radiogroup" aria-label="Cantidad de videos por señal">
            <div className="abx-count-pills">
              {VIDEO_COUNT_OPTIONS.map((num) => (
                <button
                  key={num}
                  type="button"
                  role="radio"
                  aria-checked={videoCount === num}
                  className={`abx-count-pill ${videoCount === num ? 'active' : ''}`}
                  disabled={isBuilding}
                  onClick={() => {
                    setVideoCount(num);
                    saveBuilderPrefs(style, num);
                  }}
                >
                  {num}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {isBuilding && progressText && (
        <div className="abx-progress" role="status">
          <Loader2 size={14} className="abx-spin" color="#64d2ff" />
          <span>{progressText}</span>
        </div>
      )}

      {errorMsg && <div className="abx-error">{errorMsg}</div>}

      {draft && !isBuilding && (
        <div className="abx-preview">
          <div className="abx-preview-hero">
            <div className="abx-preview-cover">
              <img
                src={`https://i.ytimg.com/vi/${draft.coverVideoId}/hqdefault.jpg`}
                alt={customTitle || draft.title}
                referrerPolicy="no-referrer"
              />
              <div className="abx-preview-scrim" />
              <span className="abx-signal-badge">
                <Radio size={11} color="#64d2ff" />
                <span>Señal lista · {draft.videos.length} videos</span>
              </span>
            </div>

            <div className="abx-preview-meta">
              <label className="abx-name-label">
                <span>Nombre de tu señal</span>
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="Nombre de tu señal…"
                />
              </label>
              <p>{draft.subtitle}</p>
              <div className="abx-preview-actions">
                {onAppendVideosToCurrentSignal && (
                  <button
                    type="button"
                    className="abx-append-btn"
                    onClick={() => {
                      onAppendVideosToCurrentSignal(draft.videos);
                      const nextAdded: Record<string, boolean> = {};
                      for (const v of draft.videos) nextAdded[v.videoId] = true;
                      setAddedVideoIds((prev) => ({ ...prev, ...nextAdded }));
                    }}
                    title={`Agregar todos los resultados al final de ${activeSignalName || 'esta señal'} sin cortar lo que estás escuchando`}
                  >
                    <Plus size={14} strokeWidth={2.5} />
                    <span>Agregar a {activeSignalName ? `«${activeSignalName.slice(0, 22)}»` : 'esta señal'}</span>
                  </button>
                )}
                <button
                  type="button"
                  className="abx-launch-btn"
                  onClick={() => void handleLaunchSignal()}
                  disabled={isLaunching}
                >
                  <Play size={14} fill="#ffffff" color="#ffffff" />
                  <span>
                    {isLaunching
                      ? 'Sintonizando…'
                      : launchButtonLabel || 'Estrenar mi señal ahora'}
                  </span>
                </button>
                <button
                  type="button"
                  className="abx-ghost-btn"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                  onClick={() => {
                    const builtSignal = convertAtlasDraftToCustomSignal(draft, customTitle);
                    const url = buildShareableSignalUrl(builtSignal);
                    void shareContentUniversal({
                      title: `${builtSignal.name} · Mi señal en YOUAPP`,
                      text: `Mirá esta señal de ${draft.videos.length} videos armada con ATLAS en YOUAPP`,
                      url,
                      thumbnailUrl: `https://i.ytimg.com/vi/${draft.coverVideoId}/hqdefault.jpg`,
                      subtitle: `${draft.videos.length} videos · YOUAPP TV`,
                      badge: 'MI SEÑAL EN YOUAPP'
                    });
                  }}
                >
                  <Share2 size={12} />
                  <span>Compartir</span>
                </button>
                <button
                  type="button"
                  className="abx-ghost-btn"
                  onClick={() => setDraft(null)}
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>

          <div className="abx-video-list">
            {draft.videos.map((v, idx) => (
              <div key={`${v.videoId}-${idx}`} className="abx-video-row">
                <span className="abx-row-num">{idx + 1}</span>
                <img
                  src={v.thumbnailUrl}
                  alt={v.title}
                  className="abx-row-thumb"
                  loading="lazy"
                  referrerPolicy="no-referrer"
                />
                <div className="abx-row-info">
                  <div className="abx-row-meta">
                    <span className="abx-role-tag">{EDITORIAL_ROLE_LABELS[v.role]}</span>
                    <span className="abx-channel-name">{v.channelName}</span>
                    {v.publishedLabel && (
                      <span className="abx-meta-fresh">· {v.publishedLabel}</span>
                    )}
                    {v.durationSec > 0 && (
                      <span className="abx-meta-dur">· {formatShortDuration(v.durationSec)}</span>
                    )}
                  </div>
                  <strong>{v.title}</strong>
                </div>
                <div className="abx-row-btns">
                  {onAppendVideosToCurrentSignal && (
                    <button
                      type="button"
                      className={`abx-row-add-btn ${addedVideoIds[v.videoId] ? 'is-added' : ''}`}
                      onClick={() => {
                        onAppendVideosToCurrentSignal([v]);
                        setAddedVideoIds((prev) => ({ ...prev, [v.videoId]: true }));
                      }}
                      title={
                        addedVideoIds[v.videoId]
                          ? 'Agregado al final de la señal en pantalla'
                          : `Agregar al final de ${activeSignalName || 'la señal en pantalla'}`
                      }
                    >
                      {addedVideoIds[v.videoId] ? <Check size={12} /> : <Plus size={12} strokeWidth={2.5} />}
                      <span>{addedVideoIds[v.videoId] ? 'Agregado' : 'Agregar'}</span>
                    </button>
                  )}
                  {idx > 0 && (
                    <button
                      type="button"
                      className="abx-mini-btn"
                      onClick={() => handleMoveVideo(idx, -1)}
                      title="Subir video"
                      aria-label="Subir video"
                    >
                      <ChevronUp size={13} />
                    </button>
                  )}
                  {idx < draft.videos.length - 1 && (
                    <button
                      type="button"
                      className="abx-mini-btn"
                      onClick={() => handleMoveVideo(idx, 1)}
                      title="Bajar video"
                      aria-label="Bajar video"
                    >
                      <ChevronDown size={13} />
                    </button>
                  )}
                  {draft.reservePool.length > 0 && (
                    <button
                      type="button"
                      className="abx-mini-btn"
                      onClick={() => handleSwapVideo(idx)}
                      title="Cambiar este video por otra opción de ATLAS"
                      aria-label="Cambiar video"
                    >
                      <RefreshCw size={12} />
                    </button>
                  )}
                  {draft.videos.length > 1 && (
                    <button
                      type="button"
                      className="abx-mini-btn danger"
                      onClick={() => handleRemoveVideo(idx)}
                      title="Quitar de la señal"
                      aria-label="Quitar video"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <style>{`
        /* OPCIÓN A — CINEMA STAGE (Cápsula flotante limpia + botones afuera sobre el fondo) */
        .abx-box {
          padding: 0;
          background: transparent;
          border: 0;
          box-shadow: none;
          display: flex;
          flex-direction: column;
          gap: 11px;
          color: #ffffff;
        }
        .abx-box.is-compact {
          gap: 9px;
        }
        .abx-cinema-bar {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 6px 6px 6px 18px;
          border-radius: 999px;
          background: linear-gradient(
            155deg,
            rgba(255, 255, 255, 0.16) 0%,
            rgba(14, 18, 28, 0.62) 100%
          );
          border: 1px solid rgba(255, 255, 255, 0.34);
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.28),
            0 16px 38px rgba(0, 0, 0, 0.44);
          backdrop-filter: blur(26px) saturate(180%);
          -webkit-backdrop-filter: blur(26px) saturate(180%);
          transition: border-color 160ms ease-out, box-shadow 160ms ease-out, background 160ms ease-out;
        }
        .abx-cinema-bar:focus-within {
          background: rgba(12, 16, 26, 0.78);
          border-color: rgba(100, 210, 255, 0.92);
          box-shadow:
            0 0 0 3px rgba(0, 113, 227, 0.34),
            0 18px 42px rgba(0, 0, 0, 0.5);
        }
        .abx-cinema-bar input {
          flex: 1;
          min-width: 0;
          border: 0;
          background: transparent;
          color: #ffffff;
          font-size: 15px;
          font-weight: 500;
          outline: none;
        }
        .abx-cinema-bar input::placeholder {
          color: rgba(245, 245, 247, 0.68);
        }
        .abx-submit-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 9px 18px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.26);
          background: linear-gradient(135deg, #0071e3 0%, #0a84ff 100%);
          color: #ffffff;
          font-size: 13px;
          font-weight: 760;
          cursor: pointer;
          white-space: nowrap;
          flex-shrink: 0;
          box-shadow: 0 6px 20px rgba(0, 113, 227, 0.5);
          transition: filter 150ms ease-out, scale 150ms ease-out;
        }
        .abx-submit-label-short {
          display: none;
        }
        .abx-submit-btn:hover:not(:disabled) {
          filter: brightness(1.09);
        }
        .abx-submit-btn:active:not(:disabled) {
          scale: 0.97;
        }
        .abx-submit-btn:disabled {
          opacity: 0.48;
          cursor: not-allowed;
          box-shadow: none;
        }
        .abx-handle-wrap {
          display: flex;
          justify-content: center;
          margin-top: -1px;
        }
        .abx-pcd-white-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          height: 24px;
          min-width: 82px;
          padding: 0 14px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.36);
          background: linear-gradient(180deg, rgba(255, 255, 255, 0.28) 0%, rgba(255, 255, 255, 0.14) 100%);
          backdrop-filter: blur(16px) saturate(180%);
          -webkit-backdrop-filter: blur(16px) saturate(180%);
          color: rgba(255, 255, 255, 0.95);
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.48),
            0 4px 14px rgba(0, 0, 0, 0.26);
          cursor: pointer;
          touch-action: manipulation;
          transition: transform 0.14s ease, box-shadow 0.14s ease, background 0.14s ease;
        }
        .abx-pcd-white-btn:hover {
          transform: translateY(-1px);
          background: linear-gradient(180deg, rgba(255, 255, 255, 0.36) 0%, rgba(255, 255, 255, 0.2) 100%);
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.58),
            0 6px 18px rgba(0, 0, 0, 0.3);
        }
        .abx-pcd-white-btn:active {
          transform: scale(0.96);
        }
        .abx-pcd-grip {
          width: 24px;
          height: 3.5px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.88);
          box-shadow: 0 1px 2px rgba(0, 0, 0, 0.22);
        }
        .abx-options-drawer {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 9px;
        }
        .abx-cinema-modes {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 100%;
        }
        /* Barra segmentada unida estilo Cinema Stage (todos los modos dentro de una misma cápsula de vidrio) */
        .abx-styles {
          display: inline-flex;
          align-items: center;
          flex-wrap: nowrap;
          gap: 2px;
          padding: 4px;
          max-width: 100%;
          overflow-x: auto;
          scrollbar-width: none;
          -webkit-overflow-scrolling: touch;
          border-radius: 999px;
          background: rgba(12, 16, 26, 0.56);
          border: 1px solid rgba(255, 255, 255, 0.26);
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.18),
            0 8px 24px rgba(0, 0, 0, 0.34);
          backdrop-filter: blur(20px) saturate(160%);
          -webkit-backdrop-filter: blur(20px) saturate(160%);
        }
        .abx-styles::-webkit-scrollbar {
          display: none;
        }
        .abx-style-chip {
          padding: 6px 14px;
          border-radius: 999px;
          border: 0;
          background: transparent;
          color: rgba(255, 255, 255, 0.84);
          font-size: 12px;
          font-weight: 680;
          white-space: nowrap;
          flex-shrink: 0;
          cursor: pointer;
          transition: background 150ms ease-out, color 150ms ease-out, box-shadow 150ms ease-out;
        }
        .abx-style-chip:hover {
          background: rgba(255, 255, 255, 0.14);
          color: #ffffff;
        }
        .abx-style-chip.active {
          background: linear-gradient(135deg, #0071e3 0%, #0a84ff 100%);
          color: #ffffff;
          box-shadow: 0 3px 12px rgba(0, 113, 227, 0.5);
        }
        .abx-count-row {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          flex-wrap: wrap;
        }
        .abx-count-label {
          font-size: 11.5px;
          font-weight: 680;
          color: rgba(255, 255, 255, 0.78);
          letter-spacing: 0.01em;
        }
        .abx-count-pills {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          padding: 3px;
          border-radius: 999px;
          background: rgba(12, 16, 26, 0.54);
          border: 1px solid rgba(255, 255, 255, 0.24);
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
        }
        .abx-count-pill {
          min-width: 34px;
          height: 28px;
          padding: 0 10px;
          border-radius: 999px;
          border: 0;
          background: transparent;
          color: rgba(255, 255, 255, 0.86);
          font-size: 12px;
          font-weight: 740;
          cursor: pointer;
          transition: background 140ms ease-out, color 140ms ease-out, box-shadow 140ms ease-out;
        }
        .abx-count-pill:hover {
          background: rgba(255, 255, 255, 0.16);
          color: #ffffff;
        }
        .abx-count-pill.active {
          background: #ffffff;
          color: #0b1120;
          box-shadow: 0 2px 10px rgba(0, 0, 0, 0.32);
        }
        @media (max-width: 640px) {
          .abx-cinema-bar {
            padding: 4px 4px 4px 13px;
            gap: 6px;
          }
          .abx-cinema-bar input {
            font-size: 13.5px;
          }
          .abx-submit-btn {
            padding: 7px 12px;
            font-size: 11.5px;
            gap: 4px;
          }
          .abx-style-chip {
            padding: 5px 11px;
            font-size: 11px;
          }
        }
        @media (max-width: 480px) {
          .abx-submit-label-full {
            display: none;
          }
          .abx-submit-label-short {
            display: inline;
          }
        }
        .abx-progress {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 9px 12px;
          border-radius: 12px;
          background: rgba(10, 14, 24, 0.62);
          border: 1px solid rgba(100, 210, 255, 0.3);
          font-size: 12px;
          font-weight: 600;
          color: #d8f3ff;
        }
        .abx-spin {
          animation: abxSpin 0.9s linear infinite;
        }
        @keyframes abxSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .abx-error {
          padding: 8px 11px;
          border-radius: 11px;
          background: rgba(255, 69, 58, 0.18);
          border: 1px solid rgba(255, 69, 58, 0.42);
          color: #ffd3d0;
          font-size: 12px;
          font-weight: 600;
        }
        .abx-preview {
          display: flex;
          flex-direction: column;
          gap: 10px;
          padding: 14px;
          border-radius: 20px;
          background: rgba(12, 16, 26, 0.78);
          border: 1px solid rgba(255, 255, 255, 0.22);
          backdrop-filter: blur(22px);
          -webkit-backdrop-filter: blur(22px);
        }
        .abx-preview-hero {
          display: grid;
          grid-template-columns: 180px 1fr;
          gap: 12px;
          align-items: stretch;
        }
        .abx-preview-cover {
          position: relative;
          border-radius: 14px;
          overflow: hidden;
          aspect-ratio: 16 / 9;
          background: #0b101b;
        }
        .abx-preview-cover img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .abx-preview-scrim {
          position: absolute;
          inset: 0;
          background: linear-gradient(180deg, rgba(0,0,0,0.4) 0%, transparent 50%, rgba(0,0,0,0.7) 100%);
        }
        .abx-signal-badge {
          position: absolute;
          top: 7px;
          left: 7px;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 2px 7px;
          border-radius: 999px;
          background: rgba(10, 14, 22, 0.78);
          border: 1px solid rgba(100, 210, 255, 0.48);
          color: #ffffff;
          font-size: 10px;
          font-weight: 700;
        }
        .abx-preview-meta {
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          gap: 7px;
          min-width: 0;
        }
        .abx-name-label {
          display: flex;
          flex-direction: column;
          gap: 3px;
        }
        .abx-name-label span {
          font-size: 10.5px;
          font-weight: 700;
          color: rgba(245, 245, 247, 0.68);
        }
        .abx-name-label input {
          padding: 6px 10px;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.22);
          background: rgba(10, 14, 24, 0.62);
          color: #ffffff;
          font-size: 13.5px;
          font-weight: 720;
          outline: none;
        }
        .abx-name-label input:focus {
          border-color: #64d2ff;
        }
        .abx-preview-meta p {
          margin: 0;
          font-size: 11.5px;
          color: rgba(245, 245, 247, 0.76);
          line-height: 1.35;
        }
        .abx-preview-actions {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }
        .abx-launch-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 8px 16px;
          border-radius: 999px;
          border: 0;
          background: linear-gradient(135deg, #10b981 0%, #059669 100%);
          color: #ffffff;
          font-size: 12.5px;
          font-weight: 750;
          cursor: pointer;
          box-shadow: 0 6px 18px rgba(16, 185, 129, 0.35);
        }
        .abx-ghost-btn {
          padding: 7px 12px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.22);
          background: rgba(255, 255, 255, 0.08);
          color: rgba(245, 245, 247, 0.86);
          font-size: 11.5px;
          font-weight: 650;
          cursor: pointer;
        }
        .abx-video-list {
          display: flex;
          flex-direction: column;
          gap: 6px;
          max-height: 310px;
          overflow-y: auto;
          padding-right: 2px;
        }
        .abx-video-row {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 6px 8px;
          border-radius: 12px;
          background: rgba(10, 14, 24, 0.56);
          border: 1px solid rgba(255, 255, 255, 0.12);
        }
        .abx-row-num {
          width: 18px;
          text-align: center;
          font-size: 11px;
          font-weight: 750;
          color: rgba(245, 245, 247, 0.58);
          flex-shrink: 0;
        }
        .abx-row-thumb {
          width: 58px;
          height: 36px;
          border-radius: 8px;
          object-fit: cover;
          flex-shrink: 0;
          background: #000;
        }
        .abx-row-info {
          min-width: 0;
          flex: 1;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .abx-row-meta {
          display: flex;
          align-items: center;
          gap: 5px;
        }
        .abx-role-tag {
          font-size: 9.5px;
          font-weight: 750;
          padding: 1px 6px;
          border-radius: 999px;
          background: rgba(10, 132, 255, 0.24);
          color: #93c5fd;
        }
        .abx-channel-name {
          font-size: 10.5px;
          color: rgba(245, 245, 247, 0.65);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .abx-meta-fresh {
          font-size: 10.5px;
          font-weight: 720;
          color: #7dd3fc;
          white-space: nowrap;
          flex-shrink: 0;
        }
        .abx-meta-dur {
          font-size: 10.5px;
          color: rgba(245, 245, 247, 0.58);
          white-space: nowrap;
          flex-shrink: 0;
        }
        .abx-row-info strong {
          font-size: 12px;
          font-weight: 650;
          color: #ffffff;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .abx-row-btns {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          flex-shrink: 0;
        }
        .abx-mini-btn {
          width: 26px;
          height: 26px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.18);
          background: rgba(255, 255, 255, 0.08);
          color: #f5f5f7;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
        }
        .abx-mini-btn:hover {
          background: rgba(100, 210, 255, 0.24);
        }
        .abx-mini-btn.danger:hover {
          background: rgba(255, 69, 58, 0.28);
          color: #ffb4ae;
        }
        @media (max-width: 640px) {
          .abx-preview-hero {
            grid-template-columns: 1fr;
          }
          .abx-form input {
            font-size: 12px;
          }
          .abx-submit-btn {
            padding: 6px 11px;
            font-size: 11.5px;
          }
        }
        .abx-append-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 8px 14px;
          border-radius: 999px;
          border: 1px solid rgba(52, 211, 153, 0.52);
          background: linear-gradient(135deg, rgba(16, 185, 129, 0.88), rgba(5, 150, 105, 0.92));
          color: #ffffff;
          font-size: 12.5px;
          font-weight: 760;
          cursor: pointer;
          box-shadow: 0 6px 18px rgba(16, 185, 129, 0.28);
          transition: transform 0.16s ease, filter 0.16s ease;
        }
        .abx-append-btn:hover {
          filter: brightness(1.08);
          transform: translateY(-1px);
        }
        .abx-row-add-btn {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 4px 10px;
          border-radius: 999px;
          border: 1px solid rgba(56, 189, 248, 0.5);
          background: rgba(10, 132, 255, 0.26);
          color: #e0f2fe;
          font-size: 11px;
          font-weight: 740;
          cursor: pointer;
          white-space: nowrap;
          transition: background 0.15s ease, border-color 0.15s ease;
        }
        .abx-row-add-btn:hover {
          background: rgba(10, 132, 255, 0.45);
          color: #ffffff;
        }
        .abx-row-add-btn.is-added {
          border-color: rgba(52, 211, 153, 0.55);
          background: rgba(16, 185, 129, 0.26);
          color: #a7f3d0;
        }
      `}</style>
    </section>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import { Bookmark, Check, ChevronDown, ChevronUp, Pencil, Trash2, X } from 'lucide-react';
import {
  isAtlasQuickSaved,
  toggleAtlasQuickSave,
  type AtlasQuickSaveInput
} from '../../lib/tv/atlasQuickSave';
import {
  getVideoSubtitleEntry,
  resolveVideoSubtitleKey,
  setActiveSubtitleVideoKey,
  setVideoSubtitle,
  type VideoSubtitleEntry
} from '../../lib/tv/videoSubtitleStore';
import { usePlayerStore } from '../../store/usePlayerStore';
import { BackgroundAudioInlineBar } from './BackgroundAudioPlayer';

export interface PlayerControlsDrawerProps {
  children: React.ReactNode;
  className?: string;
  /** En escritorio (> 768px) arranca abierto; en celular (<= 768px) arranca plegado para ganar pantalla */
  defaultOpenDesktop?: boolean;
  /** Video / canción actual para el guardado inteligente con ATLAS */
  quickSaveItem?: AtlasQuickSaveInput | null;
  /** Estilo del botón desplegable: 'pill' (línea + flecha) o 'white-dot' (punto blanco) */
  handleVariant?: 'pill' | 'white-dot';
}

type SpeedRate = 1 | 2 | 4 | 16;
const SPEED_CYCLE: SpeedRate[] = [1, 2, 4, 16];

export const PlayerControlsDrawer: React.FC<PlayerControlsDrawerProps> = ({
  children,
  className = '',
  defaultOpenDesktop = true,
  quickSaveItem = null,
  handleVariant = 'white-dot'
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return defaultOpenDesktop;
    return window.innerWidth > 768 ? defaultOpenDesktop : false;
  });
  const [saved, setSaved] = useState<boolean>(() => isAtlasQuickSaved(quickSaveItem));
  const [atlasToast, setAtlasToast] = useState<string | null>(null);
  const [speedRate, setSpeedRate] = useState<SpeedRate>(1);
  const subtitleKey = resolveVideoSubtitleKey(quickSaveItem);
  const [savedSubtitleEntry, setSavedSubtitleEntry] = useState<VideoSubtitleEntry | null>(() =>
    getVideoSubtitleEntry(subtitleKey)
  );
  const [isEditingSubtitle, setIsEditingSubtitle] = useState(false);
  const [subtitleDraft, setSubtitleDraft] = useState('');
  const [subtitleUrlDraft, setSubtitleUrlDraft] = useState('');
  const rootRef = useRef<HTMLDivElement | null>(null);
  const turboTimerRef = useRef<number | null>(null);
  const turboCursorRef = useRef<number | null>(null);

  useEffect(() => {
    setSaved(isAtlasQuickSaved(quickSaveItem));
    setSpeedRate(1);
    const key = resolveVideoSubtitleKey(quickSaveItem);
    setActiveSubtitleVideoKey(key);
    setSavedSubtitleEntry(getVideoSubtitleEntry(key));
    setIsEditingSubtitle(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quickSaveItem?.id, quickSaveItem?.videoId, quickSaveItem?.sourceUrl]);

  useEffect(() => {
    return () => {
      setActiveSubtitleVideoKey('');
    };
  }, []);

  useEffect(() => {
    if (!atlasToast) return;
    const t = window.setTimeout(() => setAtlasToast(null), 2400);
    return () => window.clearTimeout(t);
  }, [atlasToast]);

  const postYtCommand = (func: string, args: unknown[] = []) => {
    const scope: ParentNode = rootRef.current?.closest('section') || document;
    const iframes = scope.querySelectorAll('iframe');
    const payload = JSON.stringify({ event: 'command', func, args });
    iframes.forEach((ifr) => {
      try {
        ifr.contentWindow?.postMessage(payload, '*');
      } catch {
        // ignore cross-origin postMessage errors
      }
    });
  };

  useEffect(() => {
    if (turboTimerRef.current) {
      window.clearInterval(turboTimerRef.current);
      turboTimerRef.current = null;
    }
    turboCursorRef.current = null;

    const scope: ParentNode = rootRef.current?.closest('section') || document;
    const nativeVideos = Array.from(scope.querySelectorAll('video'));
    for (const v of nativeVideos) {
      try {
        v.playbackRate = speedRate;
      } catch {
        // ignore unsupported rate
      }
    }

    const ytNativeRate = speedRate === 1 ? 1 : 2;
    postYtCommand('setPlaybackRate', [ytNativeRate]);

    if (nativeVideos.length === 0 && (speedRate === 4 || speedRate === 16)) {
      const extraJumpPerHalfSec = speedRate === 4 ? 1 : 7;
      turboTimerRef.current = window.setInterval(() => {
        const st = usePlayerStore.getState();
        const baseTime =
          turboCursorRef.current !== null && Math.abs(turboCursorRef.current - st.currentTime) < 12
            ? Math.max(turboCursorRef.current, st.currentTime)
            : st.currentTime;
        const nextSec = baseTime + extraJumpPerHalfSec + 1;
        if (st.duration > 0 && nextSec >= st.duration - 1) {
          setSpeedRate(1);
          return;
        }
        turboCursorRef.current = nextSec;
        if (st.playerApi?.seek) {
          void st.playerApi.seek(nextSec);
        } else {
          postYtCommand('seekTo', [nextSec, true]);
        }
      }, 500);
    }

    return () => {
      if (turboTimerRef.current) {
        window.clearInterval(turboTimerRef.current);
        turboTimerRef.current = null;
      }
    };
  }, [speedRate]);

  const handleCycleSpeed = () => {
    setSpeedRate((prev) => {
      const idx = SPEED_CYCLE.indexOf(prev);
      return SPEED_CYCLE[(idx + 1) % SPEED_CYCLE.length];
    });
  };

  const handleQuickSaveClick = () => {
    if (!quickSaveItem) return;
    const res = toggleAtlasQuickSave(quickSaveItem);
    setSaved(res.saved);
    setAtlasToast(res.saved ? `✓ ATLAS → ${res.label}` : 'Quitado de Mis Listas');
  };

  const handleOpenSubtitleEditor = () => {
    if (!subtitleKey) return;
    setSubtitleDraft(savedSubtitleEntry?.text || '');
    setSubtitleUrlDraft(savedSubtitleEntry?.url || '');
    setIsEditingSubtitle((v) => !v);
  };

  const handleSaveSubtitle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subtitleKey) return;
    setVideoSubtitle(subtitleKey, subtitleDraft, subtitleUrlDraft);
    const nextEntry = getVideoSubtitleEntry(subtitleKey);
    setSavedSubtitleEntry(nextEntry);
    setIsEditingSubtitle(false);
    setAtlasToast(nextEntry ? '✓ Subtítulo guardado' : 'Subtítulo quitado');
  };

  const handleClearSubtitle = () => {
    if (!subtitleKey) return;
    setVideoSubtitle(subtitleKey, '', '');
    setSavedSubtitleEntry(null);
    setSubtitleDraft('');
    setSubtitleUrlDraft('');
    setIsEditingSubtitle(false);
    setAtlasToast('Subtítulo quitado');
  };

  return (
    <div ref={rootRef} className={`yapp-pcd-root ${isOpen ? 'is-open' : 'is-collapsed'} ${className}`}>
      {isOpen && <div className="yapp-pcd-body">{children}</div>}

      {isOpen && isEditingSubtitle && subtitleKey && (
        <form className="yapp-pcd-sub-editor" onSubmit={handleSaveSubtitle}>
          <div className="yapp-pcd-sub-fields">
            <input
              type="text"
              value={subtitleDraft}
              onChange={(e) => setSubtitleDraft(e.target.value)}
              placeholder="Escribí un mensaje estilo subtítulo sobre este video…"
              maxLength={140}
              autoFocus
              aria-label="Mensaje estilo subtítulo sobre el video"
            />
            <input
              type="text"
              value={subtitleUrlDraft}
              onChange={(e) => setSubtitleUrlDraft(e.target.value)}
              placeholder="Link opcional (https://…)"
              maxLength={300}
              aria-label="Enlace opcional del subtítulo"
            />
          </div>
          <div className="yapp-pcd-sub-actions">
            <button type="submit" className="yapp-pcd-sub-save" title="Guardar mensaje">
              <Check size={13} />
              <span>Guardar</span>
            </button>
            {savedSubtitleEntry && (
              <button
                type="button"
                className="yapp-pcd-sub-icon danger"
                onClick={handleClearSubtitle}
                title="Quitar subtítulo"
                aria-label="Quitar subtítulo"
              >
                <Trash2 size={13} />
              </button>
            )}
            <button
              type="button"
              className="yapp-pcd-sub-icon"
              onClick={() => setIsEditingSubtitle(false)}
              title="Cerrar editor"
              aria-label="Cerrar editor"
            >
              <X size={13} />
            </button>
          </div>
        </form>
      )}

      <div className="yapp-pcd-bar">
        {isOpen && subtitleKey && (
          <button
            type="button"
            className={`yapp-pcd-edit-btn ${savedSubtitleEntry ? 'has-sub' : ''} ${isEditingSubtitle ? 'is-active' : ''}`}
            onClick={handleOpenSubtitleEditor}
            aria-expanded={isEditingSubtitle}
            title={
              savedSubtitleEntry
                ? 'Editar mensaje o link sobre este video'
                : 'Escribir mensaje o link estilo subtítulo sobre este video'
            }
          >
            <Pencil size={12} />
            <span>Editar</span>
          </button>
        )}

        <button
          type="button"
          className={
            handleVariant === 'white-dot'
              ? `yapp-pcd-dot-btn ${isOpen ? 'is-open' : ''}`
              : 'yapp-pcd-white-btn'
          }
          onClick={() => setIsOpen((v) => !v)}
          aria-expanded={isOpen}
          aria-label={isOpen ? 'Ocultar barra inteligente' : 'Desplegar barra inteligente y controles'}
          title={isOpen ? 'Ocultar barra inteligente' : 'Desplegar barra inteligente'}
        >
          {handleVariant === 'white-dot' ? (
            <span className="yapp-pcd-dot-core" aria-hidden="true" />
          ) : (
            <>
              <span className="yapp-pcd-grip" aria-hidden="true" />
              {isOpen ? <ChevronUp size={14} strokeWidth={2.5} /> : <ChevronDown size={14} strokeWidth={2.5} />}
            </>
          )}
        </button>

        {/* BARRA INVISIBLE DE VELOCIDAD AL LADO DEL PUNTO BLANCO (1 toque x2 -> x4 -> x16 -> 1x) */}
        <button
          type="button"
          className={`yapp-pcd-speed-zone ${speedRate > 1 ? 'is-active' : ''}`}
          onClick={handleCycleSpeed}
          aria-label={`Velocidad de reproducción x${speedRate}. Tocar para cambiar`}
          title={speedRate === 1 ? 'Tocar para acelerar (x2 · x4 · x16)' : `Velocidad x${speedRate} · Tocar para cambiar`}
        >
          {speedRate > 1 && <span className="yapp-pcd-speed-pill">x{speedRate}</span>}
        </button>

        {quickSaveItem && (!saved || atlasToast) && (
          <button
            type="button"
            className={`yapp-pcd-save-btn ${saved ? 'is-saved' : ''}`}
            onClick={saved ? undefined : handleQuickSaveClick}
            disabled={saved}
            aria-label="Guardar en Mis Listas con ATLAS"
            title="Guardar en Mis Listas (ATLAS organiza solo)"
          >
            {!saved && <Bookmark size={15} fill="none" strokeWidth={2.1} />}
            {atlasToast && <span className="yapp-pcd-toast-txt">{atlasToast}</span>}
          </button>
        )}
      </div>

      <BackgroundAudioInlineBar />

      <style>{`
        .yapp-pcd-root {
          width: 100%;
          display: flex;
          flex-direction: column;
        }
        .yapp-pcd-body {
          width: 100%;
          animation: yappPcdSlide 0.18s ease-out;
        }
        @keyframes yappPcdSlide {
          from { opacity: 0; transform: translateY(-4px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .yapp-pcd-bar {
          position: relative;
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 5px 10px 6px;
          box-sizing: border-box;
        }
        .yapp-pcd-white-btn {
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
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.48), 0 4px 14px rgba(0, 0, 0, 0.26);
          cursor: pointer;
          transition: transform 0.14s ease, box-shadow 0.14s ease, background 0.14s ease;
        }
        .yapp-pcd-white-btn:hover {
          transform: translateY(-1px);
          background: linear-gradient(180deg, rgba(255, 255, 255, 0.36) 0%, rgba(255, 255, 255, 0.2) 100%);
        }
        .yapp-pcd-white-btn:active { transform: scale(0.96); }
        .yapp-pcd-grip {
          width: 24px;
          height: 3.5px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.88);
          box-shadow: 0 1px 2px rgba(0, 0, 0, 0.22);
        }
        .yapp-pcd-dot-btn {
          position: relative;
          z-index: 2;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: 48px;
          min-height: 28px;
          padding: 3px;
          border: 0;
          background: transparent;
          cursor: pointer;
          -webkit-tap-highlight-color: transparent;
        }
        .yapp-pcd-dot-core {
          width: 17px;
          height: 17px;
          border-radius: 999px;
          background: #ffffff;
          box-shadow: 0 0 12px rgba(255, 255, 255, 0.72);
          transition: transform 0.16s ease, box-shadow 0.16s ease;
        }
        .yapp-pcd-dot-btn:hover .yapp-pcd-dot-core {
          transform: scale(1.15);
          box-shadow: 0 0 16px rgba(255, 255, 255, 0.95);
        }
        .yapp-pcd-dot-btn.is-open .yapp-pcd-dot-core {
          transform: scale(1.1);
          box-shadow: 0 0 0 4px rgba(100, 210, 255, 0.42), 0 0 16px #ffffff;
        }
        /* Zona táctil invisible a la derecha del punto blanco */
        .yapp-pcd-speed-zone {
          position: absolute;
          left: calc(50% + 28px);
          right: 46px;
          top: 2px;
          bottom: 2px;
          border: 0;
          padding: 0 8px;
          background: transparent;
          display: flex;
          align-items: center;
          justify-content: flex-start;
          cursor: pointer;
          -webkit-tap-highlight-color: transparent;
          z-index: 1;
        }
        .yapp-pcd-speed-pill {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          height: 21px;
          padding: 0 9px;
          border-radius: 999px;
          background: linear-gradient(135deg, #0071e3, #0a84ff);
          border: 1px solid rgba(255, 255, 255, 0.75);
          color: #ffffff;
          font-size: 11px;
          font-weight: 850;
          letter-spacing: -0.02em;
          box-shadow: 0 2px 10px rgba(10, 132, 255, 0.65);
        }
        .yapp-pcd-save-btn {
          position: absolute;
          right: 12px;
          z-index: 2;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          height: 26px;
          padding: 0 4px;
          border: none;
          background: transparent;
          color: rgba(255, 255, 255, 0.88);
          cursor: pointer;
          transition: transform 0.14s ease, color 0.16s ease, opacity 0.16s ease;
        }
        .yapp-pcd-save-btn:hover { transform: translateY(-1px); color: #ffffff; }
        .yapp-pcd-save-btn:active { transform: scale(0.92); }
        .yapp-pcd-save-btn.is-saved { color: #ffffff; }
        .yapp-pcd-toast-txt {
          font-size: 10.5px;
          font-weight: 700;
          color: #ffffff;
          white-space: nowrap;
        }
        .yapp-pcd-edit-btn {
          position: absolute;
          left: 12px;
          z-index: 2;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          height: 24px;
          padding: 0 10px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.22);
          background: rgba(255, 255, 255, 0.08);
          color: rgba(255, 255, 255, 0.9);
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
          transition: background 0.15s ease, border-color 0.15s ease;
        }
        .yapp-pcd-edit-btn:hover,
        .yapp-pcd-edit-btn.is-active {
          background: rgba(10, 132, 255, 0.34);
          border-color: rgba(100, 210, 255, 0.65);
          color: #ffffff;
        }
        .yapp-pcd-edit-btn.has-sub {
          border-color: rgba(100, 210, 255, 0.6);
          color: #bae6fd;
        }
        .yapp-pcd-sub-editor {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 6px;
          padding: 7px 10px;
          margin: 4px 10px 2px;
          border-radius: 12px;
          border: 1px solid rgba(100, 210, 255, 0.34);
          background: rgba(10, 16, 28, 0.88);
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
        }
        .yapp-pcd-sub-fields {
          flex: 1 1 240px;
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          min-width: 0;
        }
        .yapp-pcd-sub-actions {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          flex-shrink: 0;
        }
        .yapp-pcd-sub-editor input {
          flex: 1 1 150px;
          min-width: 0;
          height: 30px;
          padding: 0 10px;
          border-radius: 8px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.06);
          color: #ffffff;
          font-size: 12.5px;
          outline: none;
        }
        .yapp-pcd-sub-editor input:focus {
          border-color: rgba(100, 210, 255, 0.68);
        }
        .yapp-pcd-sub-save {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          height: 30px;
          padding: 0 11px;
          border-radius: 8px;
          border: 0;
          background: linear-gradient(135deg, #0071e3, #0a84ff);
          color: #ffffff;
          font-size: 11.5px;
          font-weight: 740;
          cursor: pointer;
          flex-shrink: 0;
        }
        .yapp-pcd-sub-icon {
          width: 28px;
          height: 28px;
          border-radius: 8px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.07);
          color: rgba(255, 255, 255, 0.85);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
        }
        .yapp-pcd-sub-icon.danger:hover {
          background: rgba(239, 68, 68, 0.3);
          border-color: rgba(248, 113, 113, 0.6);
          color: #fecaca;
        }
        .is-expanded .yapp-pcd-root,
        .is-fullscreen .yapp-pcd-root {
          display: none;
        }
      `}</style>
    </div>
  );
};

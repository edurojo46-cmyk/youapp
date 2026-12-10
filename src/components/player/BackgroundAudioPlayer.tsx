import React, { useEffect, useRef, useState } from 'react';
import { Music2, Pause, Play, Scissors, Share2, Volume2, VolumeX, X } from 'lucide-react';
import { shareContentUniversal, YOUAPP_TV_SHORT_DESC } from '../ui/GlobalShareSheet';
import { useSignalStore } from '../../lib/tv/signalStore';
import { usePlayerStore } from '../../store/usePlayerStore';
import { VoiceNoteBanner } from './VoiceNoteBanner';
import { openRemixEditor, RemixEditorDrawer } from './RemixEditorDrawer';
import { YouTrailerOverlay } from './YouTrailerOverlay';
import { AvatarSummaryOverlay } from './AvatarSummaryOverlay';

export interface BackgroundAudioTrack {
  videoId: string;
  title: string;
  author?: string;
}

export interface BackgroundAudioState {
  track: BackgroundAudioTrack | null;
  volume: number;
  isPlaying: boolean;
  isMuted: boolean;
}

const BG_AUDIO_EVENT = 'youapp:bg-audio-change';

let bgState: BackgroundAudioState = {
  track: null,
  volume: 22,
  isPlaying: true,
  isMuted: false
};

let inlineBarMounts = 0;

function notifyBgAudioListeners() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(BG_AUDIO_EVENT));
  }
}

export function getBackgroundAudioState(): BackgroundAudioState {
  return bgState;
}

export function getBackgroundAudioTrack(): BackgroundAudioTrack | null {
  return bgState.track;
}

export function setBackgroundAudioTrack(track: BackgroundAudioTrack | null): void {
  const valid = track && /^[A-Za-z0-9_-]{11}$/.test(track.videoId) ? track : null;
  bgState = {
    ...bgState,
    track: valid,
    isPlaying: Boolean(valid),
    isMuted: false
  };
  notifyBgAudioListeners();
}

export function stopBackgroundAudio(): void {
  bgState = { ...bgState, track: null, isPlaying: false };
  notifyBgAudioListeners();
}

export function setBackgroundAudioVolume(volume: number): void {
  const clamped = Math.max(0, Math.min(100, Math.round(volume)));
  bgState = {
    ...bgState,
    volume: clamped,
    isMuted: clamped === 0 ? bgState.isMuted : false
  };
  notifyBgAudioListeners();
}

export function toggleBackgroundAudioPlay(): void {
  if (!bgState.track) return;
  bgState = { ...bgState, isPlaying: !bgState.isPlaying };
  notifyBgAudioListeners();
}

export function toggleBackgroundAudioMute(): void {
  if (!bgState.track) return;
  bgState = { ...bgState, isMuted: !bgState.isMuted };
  notifyBgAudioListeners();
}

export function subscribeBackgroundAudio(
  cb: (track: BackgroundAudioTrack | null) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => cb(bgState.track);
  window.addEventListener(BG_AUDIO_EVENT, handler);
  return () => window.removeEventListener(BG_AUDIO_EVENT, handler);
}

function subscribeBackgroundAudioState(cb: (state: BackgroundAudioState) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => cb({ ...bgState });
  window.addEventListener(BG_AUDIO_EVENT, handler);
  return () => window.removeEventListener(BG_AUDIO_EVENT, handler);
}

const BackgroundAudioBarUI: React.FC<{ state: BackgroundAudioState; docked?: boolean }> = ({
  state,
  docked = false
}) => {
  if (!state.track) return null;
  const { isPlaying, isMuted, volume } = state;
  return (
    <div
      className={`yapp-bga-pill ${docked ? 'is-docked' : ''}`}
      role="region"
      aria-label="Música en segundo plano"
    >
      <span className={`yapp-bga-dot ${isPlaying && !isMuted ? 'is-live' : ''}`} aria-hidden="true" />
      <Music2 size={14} color="#64d2ff" style={{ flexShrink: 0 }} />

      <button
        type="button"
        className="yapp-bga-btn"
        onClick={toggleBackgroundAudioPlay}
        title={isPlaying ? 'Pausar música en segundo plano' : 'Reanudar música en segundo plano'}
        aria-label={isPlaying ? 'Pausar música en segundo plano' : 'Reanudar música en segundo plano'}
      >
        {isPlaying ? <Pause size={13} /> : <Play size={13} />}
      </button>

      <button
        type="button"
        className="yapp-bga-btn"
        onClick={toggleBackgroundAudioMute}
        title={isMuted ? 'Activar música en segundo plano' : 'Silenciar música en segundo plano'}
        aria-label={isMuted ? 'Activar música en segundo plano' : 'Silenciar música en segundo plano'}
      >
        {isMuted || volume === 0 ? <VolumeX size={13} /> : <Volume2 size={13} />}
      </button>

      <input
        type="range"
        min={0}
        max={100}
        value={isMuted ? 0 : volume}
        onChange={(e) => setBackgroundAudioVolume(Number(e.target.value))}
        className="yapp-bga-slider"
        aria-label="Volumen de música en segundo plano"
        title={`Volumen de música en segundo plano: ${volume}%`}
      />

      <span className="yapp-bga-pct" aria-hidden="true">
        {isMuted ? '0%' : `${volume}%`}
      </span>

      <button
        type="button"
        className="yapp-bga-btn"
        onClick={() => openRemixEditor()}
        title="Editar clip (recorte, audio, dedicatoria) antes de compartir"
        aria-label="Editar antes de compartir"
      >
        <Scissors size={13} />
      </button>

      <button
        type="button"
        className="yapp-bga-btn"
        onClick={() => {
          if (typeof window === 'undefined' || !state.track) return;
          try {
            const url = new URL(window.location.href);
            url.searchParams.set('bgVid', state.track.videoId);
            url.searchParams.set('bgVol', String(state.volume));
            const activeSignal = useSignalStore.getState().activeSignal;
            const currentBlock = usePlayerStore.getState().currentBlock;
            const isSignalRoute =
              /\/misenal1/i.test(url.pathname) || url.searchParams.has('signal') || url.searchParams.has('ids');

            const railThumbs: string[] = [];
            const seenThumb = new Set<string>();
            const pushThumb = (rawIdOrUrl?: string) => {
              const s = String(rawIdOrUrl || '').trim();
              if (!s) return;
              const thumbUrl = /^[A-Za-z0-9_-]{11}$/.test(s)
                ? `https://i.ytimg.com/vi/${s}/hqdefault.jpg`
                : /^https?:\/\//i.test(s)
                  ? s
                  : '';
              if (thumbUrl && !seenThumb.has(thumbUrl)) {
                seenThumb.add(thumbUrl);
                railThumbs.push(thumbUrl);
              }
            };

            const curYtId = currentBlock?.contentItem?.providerId || currentBlock?.contentItem?.id || '';
            if (/^[A-Za-z0-9_-]{11}$/.test(curYtId)) {
              pushThumb(curYtId);
              // Si estamos en MiTV o una ruta sin ?signal= ni ?v=, fijar el video exacto que se está viendo
              if (!url.searchParams.has('signal') && !url.searchParams.has('v')) {
                url.searchParams.set('v', curYtId);
              }
            } else if (currentBlock?.contentItem?.thumbnail) {
              pushThumb(currentBlock.contentItem.thumbnail);
            }

            if (isSignalRoute && activeSignal?.schedule?.length) {
              for (const blk of activeSignal.schedule) {
                if (railThumbs.length >= 4) break;
                const bId = blk?.contentItem?.providerId || blk?.contentItem?.id || '';
                if (/^[A-Za-z0-9_-]{11}$/.test(bId)) pushThumb(bId);
                else if (blk?.contentItem?.thumbnail) pushThumb(blk.contentItem.thumbnail);
              }
            }

            const shareTitle = isSignalRoute
              ? activeSignal?.name ||
                currentBlock?.contentItem?.title ||
                document.title.replace(/\s*[·|-]\s*YOUAPP.*$/i, '').trim() ||
                'YOUAPP TV'
              : currentBlock?.contentItem?.title ||
                document.title.replace(/\s*[·|-]\s*YOUAPP.*$/i, '').trim() ||
                'YOUAPP TV';

            void shareContentUniversal({
              title: shareTitle,
              text: `🎵 Con música en segundo plano · ${YOUAPP_TV_SHORT_DESC}`,
              url: url.toString(),
              thumbnailUrl: railThumbs[0],
              railThumbnails: isSignalRoute && railThumbs.length > 0 ? railThumbs.slice(0, 4) : undefined,
              badge: isSignalRoute ? 'Señal + Música · YOUAPP TV' : 'Video + Música · YOUAPP TV'
            });
          } catch {
            // ignore
          }
        }}
        title="Compartir este video + música en segundo plano por WhatsApp"
        aria-label="Compartir este video con música en segundo plano"
      >
        <Share2 size={13} />
      </button>

      <button
        type="button"
        className="yapp-bga-btn yapp-bga-close"
        onClick={() => stopBackgroundAudio()}
        title="Salir de música en segundo plano"
        aria-label="Salir de música en segundo plano"
      >
        <X size={13} />
        <span>Salir</span>
      </button>
    </div>
  );
};

/** Barra de Música en segundo plano pegada al reproductor abajo de todo */
export const BackgroundAudioInlineBar: React.FC = () => {
  const [state, setState] = useState<BackgroundAudioState>(() => getBackgroundAudioState());

  useEffect(() => {
    inlineBarMounts += 1;
    notifyBgAudioListeners();
    const unsub = subscribeBackgroundAudioState(setState);
    return () => {
      inlineBarMounts = Math.max(0, inlineBarMounts - 1);
      unsub();
      notifyBgAudioListeners();
    };
  }, []);

  if (!state.track) return null;

  return (
    <div className="yapp-bga-docked-wrap">
      <BackgroundAudioBarUI state={state} docked />
    </div>
  );
};

/** Motor global persistente de Música en segundo plano (iframe único + fallback abajo de todo cuando no hay reproductor visible) */
export const BackgroundAudioPlayer: React.FC = () => {
  const [state, setState] = useState<BackgroundAudioState>(() => getBackgroundAudioState());
  const [hasInlineBar, setHasInlineBar] = useState<boolean>(() => inlineBarMounts > 0);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const stateRef = useRef<BackgroundAudioState>(state);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncFromUrl = () => {
      try {
        const sp = new URLSearchParams(window.location.search);
        const bgVid = (sp.get('bgVid') || '').trim();
        if (!/^[A-Za-z0-9_-]{11}$/.test(bgVid)) return;
        const bgVolRaw = Number(sp.get('bgVol') || 22);
        const bgVol = Number.isFinite(bgVolRaw) ? Math.max(5, Math.min(100, Math.round(bgVolRaw))) : 22;
        if (bgState.track?.videoId !== bgVid) {
          setBackgroundAudioVolume(bgVol);
          setBackgroundAudioTrack({
            videoId: bgVid,
            title: 'Música en segundo plano'
          });
        }
      } catch {
        // ignore URL parse errors
      }
    };
    syncFromUrl();
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, []);

  useEffect(() => {
    return subscribeBackgroundAudioState((next) => {
      setState(next);
      setHasInlineBar(inlineBarMounts > 0);
    });
  }, []);

  const postYtCommand = (func: string, args: unknown[] = []) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    try {
      win.postMessage(
        JSON.stringify({ event: 'command', func, args }),
        'https://www.youtube.com'
      );
    } catch {
      // ignore cross-origin postMessage errors
    }
  };

  const trackVideoId = state.track?.videoId || '';

  const applyPlaybackNow = () => {
    const s = stateRef.current;
    if (!s.track) return;
    postYtCommand('unMute');
    postYtCommand('setVolume', [s.isMuted ? 0 : s.volume]);
    if (s.isPlaying) postYtCommand('playVideo');
  };

  useEffect(() => {
    if (!trackVideoId) return;
    const t1 = window.setTimeout(applyPlaybackNow, 500);
    const t2 = window.setTimeout(applyPlaybackNow, 1400);
    const t3 = window.setTimeout(applyPlaybackNow, 2800);

    // Si el navegador bloqueó el autoplay con audio al abrir desde WhatsApp,
    // desbloquear inmediatamente en el primer toque/clic en cualquier parte de la pantalla.
    let unlocked = false;
    const unlockOnFirstGesture = () => {
      if (unlocked) return;
      unlocked = true;
      applyPlaybackNow();
      window.removeEventListener('pointerdown', unlockOnFirstGesture, true);
      window.removeEventListener('touchstart', unlockOnFirstGesture, true);
      window.removeEventListener('click', unlockOnFirstGesture, true);
      window.removeEventListener('keydown', unlockOnFirstGesture, true);
    };
    window.addEventListener('pointerdown', unlockOnFirstGesture, true);
    window.addEventListener('touchstart', unlockOnFirstGesture, true);
    window.addEventListener('click', unlockOnFirstGesture, true);
    window.addEventListener('keydown', unlockOnFirstGesture, true);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.removeEventListener('pointerdown', unlockOnFirstGesture, true);
      window.removeEventListener('touchstart', unlockOnFirstGesture, true);
      window.removeEventListener('click', unlockOnFirstGesture, true);
      window.removeEventListener('keydown', unlockOnFirstGesture, true);
    };
  }, [trackVideoId]);

  useEffect(() => {
    if (!trackVideoId) return;
    postYtCommand('setVolume', [state.isMuted ? 0 : state.volume]);
  }, [state.volume, state.isMuted, trackVideoId]);

  useEffect(() => {
    if (!trackVideoId) return;
    postYtCommand(state.isPlaying ? 'playVideo' : 'pauseVideo');
  }, [state.isPlaying, trackVideoId]);

  if (!state.track) {
    return (
      <>
        <VoiceNoteBanner />
        <YouTrailerOverlay />
        <AvatarSummaryOverlay />
        <RemixEditorDrawer />
      </>
    );
  }

  const originParam =
    typeof window !== 'undefined' ? `&origin=${encodeURIComponent(window.location.origin)}` : '';
  const iframeSrc = `https://www.youtube.com/embed/${state.track.videoId}?autoplay=1&enablejsapi=1&controls=0&rel=0&playsinline=1&loop=1&playlist=${state.track.videoId}${originParam}`;

  return (
    <>
      <VoiceNoteBanner />
      <YouTrailerOverlay />
      <AvatarSummaryOverlay />
      <RemixEditorDrawer />
      <iframe
        ref={iframeRef}
        key={state.track.videoId}
        src={iframeSrc}
        title={`Música en segundo plano: ${state.track.title}`}
        allow="autoplay; encrypted-media"
        onLoad={applyPlaybackNow}
        className="yapp-bga-iframe"
      />

      {!hasInlineBar && (
        <div className="yapp-bga-wrap">
          <BackgroundAudioBarUI state={state} />
        </div>
      )}

      <style>{`
        .yapp-bga-iframe {
          position: fixed;
          width: 2px;
          height: 2px;
          left: -9999px;
          top: -9999px;
          opacity: 0.001;
          pointer-events: none;
          border: 0;
        }
        .yapp-bga-wrap {
          position: fixed;
          left: 12px;
          right: 12px;
          bottom: 10px;
          z-index: 950;
          max-width: 440px;
          margin: 0 auto;
          pointer-events: auto;
        }
        .yapp-bga-docked-wrap {
          width: 100%;
          padding: 0 8px 6px;
          box-sizing: border-box;
        }
        .yapp-bga-pill {
          display: flex;
          align-items: center;
          gap: 8px;
          width: 100%;
          box-sizing: border-box;
          padding: 7px 11px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.22);
          background: rgba(8, 10, 16, 0.92);
          backdrop-filter: blur(20px) saturate(180%);
          -webkit-backdrop-filter: blur(20px) saturate(180%);
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.42);
          color: #f5f5f7;
          font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", sans-serif;
        }
        .yapp-bga-pill.is-docked {
          border-radius: 12px;
          background: rgba(8, 10, 16, 0.86);
          border-color: rgba(255, 255, 255, 0.16);
          box-shadow: none;
          padding: 6px 10px;
        }
        .yapp-bga-dot {
          width: 9px;
          height: 9px;
          border-radius: 999px;
          background: #0b0d12;
          border: 1.5px solid rgba(255, 255, 255, 0.72);
          flex-shrink: 0;
        }
        .yapp-bga-dot.is-live {
          box-shadow: 0 0 0 2px rgba(100, 210, 255, 0.35), 0 0 8px rgba(100, 210, 255, 0.8);
        }
        .yapp-bga-btn {
          width: 28px;
          height: 28px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.08);
          color: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
        }
        .yapp-bga-btn:hover {
          background: rgba(255, 255, 255, 0.18);
        }
        .yapp-bga-close {
          width: auto;
          padding: 0 9px;
          gap: 3px;
          font-size: 11px;
          font-weight: 700;
          color: #fecaca;
          background: rgba(239, 68, 68, 0.22);
          border-color: rgba(239, 68, 68, 0.5);
        }
        .yapp-bga-close:hover {
          background: rgba(239, 68, 68, 0.36);
          border-color: rgba(239, 68, 68, 0.72);
        }
        .yapp-bga-slider {
          flex: 1;
          min-width: 72px;
          width: 100%;
          height: 7px;
          accent-color: #64d2ff;
          cursor: pointer;
        }
        .yapp-bga-pct {
          font-size: 11px;
          font-weight: 700;
          font-variant-numeric: tabular-nums;
          color: rgba(226, 232, 240, 0.85);
          min-width: 28px;
          text-align: right;
          flex-shrink: 0;
        }
        @media (max-width: 640px) {
          .yapp-bga-wrap {
            left: 8px;
            right: 8px;
            bottom: 8px;
            max-width: none;
          }
          .yapp-bga-pill {
            gap: 6px;
            padding: 6px 8px;
          }
          .yapp-bga-slider {
            min-width: 56px;
            height: 8px;
          }
        }
      `}</style>
    </>
  );
};

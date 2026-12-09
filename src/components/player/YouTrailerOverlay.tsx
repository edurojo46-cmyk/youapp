import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Scissors, Share2, SkipForward, X } from 'lucide-react';
import {
  generateYouTrailerScenes,
  type YouTrailerPresetSec,
  type YouTrailerScene
} from '../../lib/player/youTrailerEngine';
import { usePlayerStore } from '../../store/usePlayerStore';
import { useSignalStore } from '../../lib/tv/signalStore';
import { shareContentUniversal, YOUAPP_TV_SHORT_DESC } from '../ui/GlobalShareSheet';
import { openRemixEditor } from './RemixEditorDrawer';
import { getBackgroundAudioState } from './BackgroundAudioPlayer';

const START_YOU_TRAILER_EVENT = 'youapp:start-you-trailer';

export interface StartYouTrailerPayload {
  videoId?: string;
  title?: string;
  thumbnailUrl?: string;
  url?: string;
  targetSeconds?: YouTrailerPresetSec;
}

export function startInstantYouTrailer(payload?: StartYouTrailerPayload): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(START_YOU_TRAILER_EVENT, { detail: payload || {} }));
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

export const YouTrailerOverlay: React.FC = () => {
  const [active, setActive] = useState(false);
  const [presetSec, setPresetSec] = useState<YouTrailerPresetSec>(120);
  const [scenes, setScenes] = useState<YouTrailerScene[]>([]);
  const [sceneIdx, setSceneIdx] = useState(0);
  const [fadeFlash, setFadeFlash] = useState(false);
  const [meta, setMeta] = useState<StartYouTrailerPayload>({});

  const currentTime = usePlayerStore((s) => s.currentTime);
  const scenesRef = useRef<YouTrailerScene[]>([]);
  const sceneIdxRef = useRef(0);
  const lastJumpAtRef = useRef(0);
  const sceneStartedAtRef = useRef(0);
  const [wallElapsedSec, setWallElapsedSec] = useState(0);

  useEffect(() => {
    scenesRef.current = scenes;
  }, [scenes]);

  const seekActiveMedia = (targetStart: number) => {
    try {
      const api = usePlayerStore.getState().playerApi as any;
      if (typeof api?.seek === 'function') {
        void api.seek(targetStart);
      } else if (typeof api?.seekTo === 'function') {
        void api.seekTo(targetStart);
      }
      if (typeof api?.play === 'function') {
        void api.play();
      }
    } catch {
      // ignore
    }
    // Respaldo universal para YouTube iframes y <video> nativos (MiTV / MiSenal1 / Archive)
    try {
      const videos = document.querySelectorAll('video');
      videos.forEach((v) => {
        if (Number.isFinite(v.duration) && v.duration > 10) {
          v.currentTime = Math.min(targetStart, Math.max(0, v.duration - 2));
          void v.play().catch(() => {});
        }
      });
      const iframes = document.querySelectorAll('iframe[src*="youtube.com/embed"]');
      const seekPayload = JSON.stringify({ event: 'command', func: 'seekTo', args: [targetStart, true] });
      const playPayload = JSON.stringify({ event: 'command', func: 'playVideo', args: [] });
      iframes.forEach((ifr) => {
        try {
          (ifr as HTMLIFrameElement).contentWindow?.postMessage(seekPayload, '*');
          (ifr as HTMLIFrameElement).contentWindow?.postMessage(playPayload, '*');
        } catch {
          // ignore
        }
      });
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    sceneIdxRef.current = sceneIdx;
  }, [sceneIdx]);

  const triggerFadeAndSeek = (targetStart: number, nextIdx: number) => {
    const now = Date.now();
    lastJumpAtRef.current = now;
    sceneStartedAtRef.current = now;
    setWallElapsedSec(0);
    setFadeFlash(true);
    setSceneIdx(nextIdx);
    sceneIdxRef.current = nextIdx;
    seekActiveMedia(targetStart);
    window.setTimeout(() => setFadeFlash(false), 260);
  };

  const buildInstantFallbackScenes = (dur: number, targetSec: number): YouTrailerScene[] => {
    const safeDur = Math.max(60, Math.floor(dur || 600));
    const clampedTarget = Math.min(Math.floor(safeDur * 0.72), targetSec || 120);
    const count = safeDur >= 220 ? 5 : safeDur >= 130 ? 4 : 3;
    const segLen = Math.max(10, Math.min(48, Math.round(clampedTarget / count)));
    const ratios = count === 5 ? [0.03, 0.24, 0.48, 0.72, 0.88] : count === 4 ? [0.04, 0.28, 0.56, 0.82] : [0.03, 0.42, 0.78];
    const labels = count === 5 ? ['Gancho', 'Contexto', 'Clave', 'Clímax', 'Cierre'] : count === 4 ? ['Gancho', 'Desarrollo', 'Clímax', 'Cierre'] : ['Inicio', 'Clave', 'Final'];
    return ratios.map((r, i) => {
      const s = Math.max(0, Math.min(safeDur - 10, Math.floor(safeDur * r)));
      const e = Math.min(safeDur - 2, s + segLen);
      return { start: s, end: e > s + 4 ? e : Math.min(safeDur - 1, s + 12), label: labels[i] };
    });
  };

  const launchTrailer = async (payload: StartYouTrailerPayload, desiredSec: YouTrailerPresetSec) => {
    const st = usePlayerStore.getState();
    const vid =
      payload.videoId ||
      st.currentBlock?.providerContentId ||
      (st.currentBlock as any)?.contentItem?.providerId ||
      (st.currentBlock as any)?.contentItem?.id ||
      '';
    const dur =
      st.duration && st.duration > 30
        ? st.duration
        : st.currentBlock?.durationSec && st.currentBlock.durationSec > 30
          ? st.currentBlock.durationSec
          : 600;
    const title = payload.title || st.currentBlock?.title || (st.currentBlock as any)?.contentItem?.title || 'YOUAPP TV';

    // 1. Abrir AL INSTANTE (0 ms) con escenas inmediatas para que nunca parezca muerto
    const instantScenes = buildInstantFallbackScenes(dur, desiredSec);
    setMeta({
      ...payload,
      videoId: vid,
      title,
      thumbnailUrl:
        payload.thumbnailUrl ||
        (/^[A-Za-z0-9_-]{11}$/.test(vid)
          ? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`
          : (st.currentBlock as any)?.contentItem?.thumbnail)
    });
    setPresetSec(desiredSec);
    setScenes(instantScenes);
    scenesRef.current = instantScenes;
    setActive(true);
    triggerFadeAndSeek(instantScenes[0].start, 0);

    // 2. En segundo plano (máx. 2.2s), si hay escenas semánticas/Gemini pre-cacheadas, refinarlas sin cortar
    try {
      const res = await generateYouTrailerScenes({
        videoId: vid,
        durationSec: dur,
        targetSeconds: desiredSec,
        title
      });
      if (res.source === 'semantic' && res.scenes.length >= 3) {
        setScenes(res.scenes);
        scenesRef.current = res.scenes;
        if (sceneIdxRef.current === 0) {
          triggerFadeAndSeek(res.scenes[0].start, 0);
        }
      }
    } catch {
      // mantener escenas instantáneas
    }
  };

  useEffect(() => {
    const onStart = (ev: Event) => {
      const detail = (ev as CustomEvent<StartYouTrailerPayload>).detail || {};
      void launchTrailer(detail, detail.targetSeconds || 120);
    };
    window.addEventListener(START_YOU_TRAILER_EVENT, onStart);
    return () => window.removeEventListener(START_YOU_TRAILER_EVENT, onStart);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Motor en vivo que salta suavemente de escena en escena cada 250 ms (por currentTime O por reloj real)
  useEffect(() => {
    if (!active) return;
    const iv = window.setInterval(() => {
      const list = scenesRef.current;
      if (list.length === 0) return;
      const now = Date.now();
      const idx = sceneIdxRef.current;
      const cur = list[idx];
      if (!cur) return;
      const elapsed = Math.max(0, (now - (sceneStartedAtRef.current || now)) / 1000);
      setWallElapsedSec(elapsed);
      if (now - lastJumpAtRef.current < 900) return;
      const ct = usePlayerStore.getState().currentTime || 0;
      const sceneDur = Math.max(5, cur.end - cur.start);
      const reachedByPlayer = ct >= cur.end - 0.25 && ct >= cur.start;
      const reachedByClock = elapsed >= sceneDur;
      if (reachedByPlayer || reachedByClock) {
        const nextIdx = (idx + 1) % list.length;
        triggerFadeAndSeek(list[nextIdx].start, nextIdx);
      }
    }, 250);
    return () => window.clearInterval(iv);
  }, [active]);

  // Auto-arrancar YOU Trailer cuando el receptor abre un enlace compartido (?trailer=1&cuts=...)
  const autoOpenedUrlRef = useRef<string | null>(null);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('trailer') !== '1') return;
    const rawCuts = sp.get('cuts') || '';
    const sigKey = `${sp.get('v') || ''}|${rawCuts}`;
    if (autoOpenedUrlRef.current === sigKey) return;
    const parsedScenes: YouTrailerScene[] = rawCuts
      .split(',')
      .map((seg, idx) => {
        const [a, b] = seg.split('-').map((n) => Number(n));
        if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return null;
        return {
          start: Math.max(0, Math.floor(a)),
          end: Math.max(Math.floor(a) + 4, Math.floor(b)),
          label: `Escena ${idx + 1}`
        };
      })
      .filter((x): x is YouTrailerScene => Boolean(x));

    if (parsedScenes.length === 0) return;
    autoOpenedUrlRef.current = sigKey;
    const vid = sp.get('v') || '';
    const title = sp.get('name') || 'YOU Trailer';
    setMeta({ videoId: vid, title, url: window.location.href });
    setScenes(parsedScenes);
    setSceneIdx(0);
    sceneIdxRef.current = 0;
    scenesRef.current = parsedScenes;
    sceneStartedAtRef.current = Date.now();
    setWallElapsedSec(0);
    setActive(true);
    const t = window.setTimeout(() => {
      seekActivePlayer(parsedScenes[0].start);
    }, 900);
    return () => window.clearTimeout(t);
  }, []);

  if (!active || scenes.length === 0) return null;

  const curScene = scenes[sceneIdx] || scenes[0];
  const curLen = Math.max(1, curScene.end - curScene.start);
  const playerRel = currentTime >= curScene.start && currentTime <= curScene.end + 1 ? currentTime - curScene.start : -1;
  const effectiveElapsed = playerRel >= 0 ? playerRel : wallElapsedSec;
  const curProgressPct = Math.max(0, Math.min(100, Math.round((effectiveElapsed / curLen) * 100)));
  const totalTrailerSec = scenes.reduce((acc, s) => acc + Math.max(0, s.end - s.start), 0);

  const handleShareTrailerNow = () => {
    if (typeof window === 'undefined') return;
    try {
      const activeSignal = useSignalStore.getState().activeSignal;
      const curPath = window.location.pathname || '';
      const isMiTv = /^\/mitv\b/i.test(curPath);
      const basePath = isMiTv ? '/mitv' : '/misenal1';
      const u = new URL(basePath, window.location.origin);

      const curParams = new URLSearchParams(window.location.search);
      const signalParam = curParams.get('signal') || (!isMiTv && activeSignal?.id ? activeSignal.id : '');
      const validVideoId =
        (meta.videoId && /^[A-Za-z0-9_-]{11}$/.test(meta.videoId) ? meta.videoId : '') ||
        (() => {
          const blk = usePlayerStore.getState().currentBlock;
          const cid = String((blk?.contentItem as any)?.providerId || blk?.contentItem?.id || '').trim();
          return /^[A-Za-z0-9_-]{11}$/.test(cid) ? cid : '';
        })();

      if (!isMiTv) {
        u.searchParams.set('sharedSignal', '1');
        if (signalParam) u.searchParams.set('signal', signalParam);
        const scheduleIds = (activeSignal?.schedule || [])
          .map((b: any) => String(b?.contentItem?.providerId || b?.contentItem?.id || '').trim())
          .filter((id: string) => /^[A-Za-z0-9_-]{11}$/.test(id));
        const orderedIds = validVideoId
          ? [validVideoId, ...scheduleIds.filter((id: string) => id !== validVideoId)]
          : scheduleIds;
        if (orderedIds.length > 0) {
          u.searchParams.set('ids', orderedIds.slice(0, 12).join(','));
        }
        const shareName = (meta.title || activeSignal?.name || 'YOU Trailer').slice(0, 60);
        u.searchParams.set('name', shareName);
      }
      if (validVideoId) {
        u.searchParams.set('v', validVideoId);
      }
      u.searchParams.set('cuts', scenes.map((s) => `${s.start}-${s.end}`).join(','));
      u.searchParams.set('t', String(scenes[0].start));
      u.searchParams.set('end', String(scenes[0].end));
      u.searchParams.set('trailer', '1');
      const bg = getBackgroundAudioState();
      if (bg.track?.videoId && bg.track.videoId !== meta.videoId) {
        u.searchParams.set('bgVid', bg.track.videoId);
        u.searchParams.set('bgVol', String(bg.volume || 22));
      }

      const scheduleThumbs = (activeSignal?.schedule || [])
        .map((b: any) => String(b?.contentItem?.thumbnailUrl || b?.contentItem?.thumbnail || '').trim())
        .filter(Boolean);
      const coverThumb =
        meta.thumbnailUrl ||
        (meta.videoId && /^[A-Za-z0-9_-]{11}$/.test(meta.videoId)
          ? `https://i.ytimg.com/vi/${meta.videoId}/hqdefault.jpg`
          : '') ||
        scheduleThumbs[0] ||
        '';
      const railThumbnails = Array.from(new Set([coverThumb, ...scheduleThumbs].filter(Boolean))).slice(0, 4);

      void shareContentUniversal({
        title: meta.title || activeSignal?.name || 'YOU Trailer',
        text: `🎬 YOU Trailer (${formatClock(totalTrailerSec)}) · ${YOUAPP_TV_SHORT_DESC}`,
        url: u.toString(),
        thumbnailUrl: coverThumb || undefined,
        railThumbnails: railThumbnails.length > 0 ? railThumbnails : undefined,
        subtitle: activeSignal?.name ? `${activeSignal.name} · YOUAPP TV` : 'YOUAPP TV',
        badge: 'YOU Trailer · YOUAPP TV'
      });
    } catch {
      // ignore
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <>
      {/* Fundido cinematográfico suave al cambiar de escena */}
      {fadeFlash && <div className="yapp-tr-fade" aria-hidden="true" />}

      <div className="yapp-tr-wrap" role="region" aria-label="YOU Trailer en reproducción">
        <div className="yapp-tr-card">
          {/* BARRA ESTILO STORIES (5 SEGMENTOS) */}
          <div className="yapp-tr-bars" role="tablist" aria-label="Escenas del YOU Trailer">
            {scenes.map((sc, i) => {
              const fill = i < sceneIdx ? 100 : i === sceneIdx ? curProgressPct : 0;
              return (
                <button
                  key={`${sc.start}-${i}`}
                  type="button"
                  className="yapp-tr-seg"
                  onClick={() => triggerFadeAndSeek(sc.start, i)}
                  title={`${i + 1}. ${sc.label} (${formatClock(sc.start)}→${formatClock(sc.end)})`}
                  aria-label={`Ir a escena ${i + 1}: ${sc.label}`}
                >
                  <span className="yapp-tr-seg-fill" style={{ width: `${fill}%` }} />
                </button>
              );
            })}
          </div>

          {/* FILA PRINCIPAL: ESCENA ACTUAL + 1m/2m/4m + ACCIONES */}
          <div className="yapp-tr-row">
            <span className="yapp-tr-badge">🎬 TRAILER</span>
            <span className="yapp-tr-label">
              {sceneIdx + 1}/{scenes.length} · <strong>{curScene.label}</strong>
            </span>

            <div className="yapp-tr-presets">
              {([60, 120, 240] as YouTrailerPresetSec[]).map((sec) => (
                <button
                  key={sec}
                  type="button"
                  className={`yapp-tr-preset ${presetSec === sec ? 'is-on' : ''}`}
                  onClick={() => void launchTrailer(meta, sec)}
                  title={`Resumen de ${sec / 60} min`}
                >
                  {sec / 60}m
                </button>
              ))}
            </div>

            <button
              type="button"
              className="yapp-tr-btn"
              onClick={() => {
                const nextIdx = (sceneIdx + 1) % scenes.length;
                triggerFadeAndSeek(scenes[nextIdx].start, nextIdx);
              }}
              title="Saltar a la siguiente escena"
              aria-label="Siguiente escena"
            >
              <SkipForward size={13} />
            </button>

            <button
              type="button"
              className="yapp-tr-btn is-share"
              onClick={handleShareTrailerNow}
              title="Compartir este YOU Trailer por WhatsApp"
              aria-label="Compartir YOU Trailer"
            >
              <Share2 size={13} />
            </button>

            <button
              type="button"
              className="yapp-tr-btn"
              onClick={() => {
                setActive(false);
                openRemixEditor({ ...meta, autoTrailer: true });
              }}
              title="Personalizar con música, voz o encuesta"
              aria-label="Personalizar YOU Trailer"
            >
              <Scissors size={13} />
            </button>

            <button
              type="button"
              className="yapp-tr-btn is-close"
              onClick={() => setActive(false)}
              title="Salir del tráiler y ver video completo"
              aria-label="Ver video completo"
            >
              <X size={13} />
            </button>
          </div>
        </div>
      </div>

      <style>{`
        .yapp-tr-fade {
          position: fixed;
          inset: 0;
          z-index: 960;
          background: rgba(0, 0, 0, 0.74);
          pointer-events: none;
          animation: yappTrFadeOut 0.26s ease-out forwards;
        }
        @keyframes yappTrFadeOut {
          0% { opacity: 0.78; }
          100% { opacity: 0; }
        }
        .yapp-tr-wrap {
          position: fixed;
          bottom: max(10px, env(safe-area-inset-bottom));
          left: 10px;
          right: 10px;
          z-index: 9999;
          max-width: 500px;
          margin: 0 auto;
          pointer-events: auto;
        }
        .yapp-tr-card {
          display: flex;
          flex-direction: column;
          gap: 7px;
          padding: 8px 11px;
          border-radius: 16px;
          background: rgba(8, 12, 22, 0.93);
          border: 1px solid rgba(251, 191, 36, 0.45);
          box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55);
          backdrop-filter: blur(20px) saturate(180%);
          -webkit-backdrop-filter: blur(20px) saturate(180%);
          color: #f8fafc;
          font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", sans-serif;
        }
        .yapp-tr-bars {
          display: flex;
          gap: 4px;
          width: 100%;
        }
        .yapp-tr-seg {
          flex: 1;
          height: 5px;
          padding: 0;
          border: 0;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.2);
          overflow: hidden;
          cursor: pointer;
          position: relative;
        }
        .yapp-tr-seg-fill {
          display: block;
          height: 100%;
          border-radius: 999px;
          background: linear-gradient(90deg, #f59e0b, #fde047);
          transition: width 0.22s linear;
        }
        .yapp-tr-row {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
        }
        .yapp-tr-badge {
          font-size: 10px;
          font-weight: 850;
          letter-spacing: 0.04em;
          padding: 2px 7px;
          border-radius: 999px;
          background: linear-gradient(135deg, #f59e0b, #ea580c);
          color: #ffffff;
          flex-shrink: 0;
        }
        .yapp-tr-label {
          font-size: 11.5px;
          color: #f1f5f9;
          flex: 1;
          min-width: 90px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .yapp-tr-presets {
          display: inline-flex;
          gap: 3px;
          padding: 2px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.08);
        }
        .yapp-tr-preset {
          padding: 2px 7px;
          border-radius: 999px;
          border: 0;
          background: transparent;
          color: rgba(226, 232, 240, 0.78);
          font-size: 10.5px;
          font-weight: 750;
          cursor: pointer;
        }
        .yapp-tr-preset.is-on {
          background: rgba(251, 191, 36, 0.26);
          color: #fde68a;
        }
        .yapp-tr-btn {
          width: 26px;
          height: 26px;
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
        .yapp-tr-btn.is-share {
          background: linear-gradient(135deg, #10b981, #059669);
          border-color: rgba(52, 211, 153, 0.6);
        }
        .yapp-tr-btn.is-close:hover {
          background: rgba(239, 68, 68, 0.3);
        }
      `}</style>
    </>,
    document.body
  );
};

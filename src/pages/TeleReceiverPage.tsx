import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Film,
  Pause,
  Play,
  Radio,
  Smartphone,
  Sparkles,
  Star,
  Tv,
  Volume2,
  VolumeX
} from 'lucide-react';
import { RemoteBridge, resolveAccountTvPin } from '../utils/remoteBridge';
import { initGoogleCastReceiver } from '../lib/tv/googleCastBridge';
import { YouAppOfficialLogo } from '../components/ui/YouAppOfficialLogo';
import { buildExquisiteHiddenGemsSignal } from '../lib/tv/atlasMusicDjEngine';
import { buildCineOroSignal } from '../lib/tv/atlasCineOroEngine';
import { buildAtlasDraftSignal } from '../lib/tv/atlasSignalBuilder';

interface TeleTrackItem {
  videoId: string;
  title: string;
  channelName: string;
}

const TELE_PIN_STORAGE_KEY = 'youapp_tele_tv_pin_v1';

function getOrCreateLocalTvPin(): string {
  try {
    const saved = localStorage.getItem(TELE_PIN_STORAGE_KEY);
    if (saved && /^\d{4}$/.test(saved)) return saved;
    const fresh = String(1000 + Math.floor(Math.random() * 9000));
    localStorage.setItem(TELE_PIN_STORAGE_KEY, fresh);
    return fresh;
  } catch {
    return String(1000 + Math.floor(Math.random() * 9000));
  }
}

function extractYoutubeId(raw: unknown): string {
  const s = String(raw || '').trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  const m = s.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/))([A-Za-z0-9_-]{11})/);
  return m ? m[1] : '';
}

const STARTER_CARDS = [
  { id: 'diamante', label: 'Onda Diamante', desc: 'Lo mejor de la casa · 12 joyas', icon: Sparkles },
  { id: 'joyas', label: 'Joyas Ocultas', desc: 'Música curada sin repeticiones', icon: Star },
  { id: 'cine', label: 'Cine Oro', desc: 'Películas y documentales completos', icon: Film }
] as const;

export default function TeleReceiverPage() {
  const [tvPin, setTvPin] = useState<string>(() => getOrCreateLocalTvPin());
  const [isAccountPin, setIsAccountPin] = useState(false);
  const [phoneConnected, setPhoneConnected] = useState(false);
  const [useFallbackQr, setUseFallbackQr] = useState(false);

  const [signalTitle, setSignalTitle] = useState('youapptv Living');
  const [tracks, setTracks] = useState<TeleTrackItem[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(85);
  const [loadingStarter, setLoadingStarter] = useState<string | null>(null);
  const [hudVisible, setHudVisible] = useState(true);
  const [isQuadMode, setIsQuadMode] = useState(false);
  const [isZenMode, setIsZenMode] = useState(false);
  const [isSleepMode, setIsSleepMode] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [focusedStarterIdx, setFocusedStarterIdx] = useState(0);

  const bridgeRef = useRef<RemoteBridge | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const ytPlayerContainerRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<any>(null);
  const lastHandledActionRef = useRef<{ key: string; at: number }>({ key: '', at: 0 });
  const hudTimerRef = useRef<number | null>(null);
  const tracksLenRef = useRef(0);
  tracksLenRef.current = tracks.length;

  const currentTrack = tracks[currentIdx] || null;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const revealHud = useCallback(() => {
    setHudVisible(true);
    if (hudTimerRef.current) window.clearTimeout(hudTimerRef.current);
    hudTimerRef.current = window.setTimeout(() => {
      setHudVisible(false);
    }, 5500);
  }, []);

  const postYtCommand = useCallback((func: string, args: unknown[] = []) => {
    try {
      const player = ytPlayerRef.current;
      if (player && typeof player[func] === 'function') {
        if (func === 'seekTo' && typeof args[0] === 'number' && args[1] === true) {
          const cur = typeof player.getCurrentTime === 'function' ? Number(player.getCurrentTime() || 0) : 0;
          player.seekTo(Math.max(0, cur + Number(args[0])), true);
        } else {
          player[func](...args);
        }
        return;
      }
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      win.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*');
      win.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
    } catch {
      // ignore
    }
  }, []);

  // Usar PIN fijo de cuenta YOUAPP si el usuario está logueado en la TV (vinculación automática estilo Spotify/YouTube)
  useEffect(() => {
    let active = true;
    void resolveAccountTvPin().then((accPin) => {
      if (active && accPin) {
        setTvPin(accPin);
        setIsAccountPin(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const launchStarter = useCallback(
    async (kind: 'diamante' | 'joyas' | 'cine' | 'noticias') => {
      if (loadingStarter) return;
      setLoadingStarter(kind);
      try {
        let list: TeleTrackItem[] = [];
        let title = 'youapptv Living';
        if (kind === 'cine') {
          const cine = await buildCineOroSignal(10).catch(() => null);
          const cineSchedule = cine?.signal?.schedule || [];
          if (cineSchedule.length) {
            title = cine?.signal?.name || '🎬 Cine Oro';
            list = cineSchedule
              .map((b) => ({
                videoId: extractYoutubeId((b.contentItem as any)?.providerId || b.contentItem?.id),
                title: String(b.contentItem?.title || 'Película'),
                channelName: String((b.contentItem as any)?.channelTitle || (b.contentItem as any)?.channelName || 'Cine Oro')
              }))
              .filter((t) => Boolean(t.videoId));
          }
        } else if (kind === 'noticias') {
          const draft = await buildAtlasDraftSignal({
            topic: 'ultimas noticias argentina hoy',
            style: 'noticias',
            count: 12,
            bypassCache: true
          }).catch(() => null);
          if (draft?.videos?.length) {
            title = draft.title || '📰 Últimas Noticias';
            list = draft.videos
              .map((v) => ({
                videoId: extractYoutubeId(v.videoId),
                title: String(v.title || 'Noticia'),
                channelName: String(v.channelName || 'Noticias')
              }))
              .filter((t) => Boolean(t.videoId));
          }
        } else {
          const gem = await buildExquisiteHiddenGemsSignal(12, kind === 'diamante' ? 'diamante' : undefined).catch(() => null);
          if (gem?.signal?.schedule?.length) {
            title = gem.signal.name || (kind === 'diamante' ? '💎 Onda Diamante' : '⭐ Joyas Ocultas');
            list = gem.signal.schedule
              .map((b) => ({
                videoId: extractYoutubeId((b.contentItem as any)?.providerId || b.contentItem?.id),
                title: String(b.contentItem?.title || 'Joya ATLAS'),
                channelName: String((b.contentItem as any)?.channelTitle || (b.contentItem as any)?.channelName || 'ATLAS DJ')
              }))
              .filter((t) => Boolean(t.videoId));
          }
        }
        if (list.length === 0) {
          const draft = await buildAtlasDraftSignal({
            topic: kind === 'cine' ? 'peliculas completas clasicas' : 'grandes clasicos musica rock pop tango',
            style: kind === 'cine' ? 'pelicula' : 'musica',
            count: 12,
            bypassCache: true
          }).catch(() => null);
          if (draft?.videos?.length) {
            title = draft.title || 'youapptv';
            list = draft.videos
              .map((v) => ({
                videoId: extractYoutubeId(v.videoId),
                title: String(v.title || 'Video'),
                channelName: String(v.channelName || 'youapptv')
              }))
              .filter((t) => Boolean(t.videoId));
          }
        }
        if (list.length > 0) {
          setSignalTitle(title);
          setTracks(list);
          setCurrentIdx(0);
          setIsPlaying(true);
          revealHud();
          showToast(`Al aire: ${title}`);
        } else {
          showToast('No pudimos cargar esa señal ahora. Probá otra o enviá desde tu celular.');
        }
      } finally {
        setLoadingStarter(null);
      }
    },
    [loadingStarter, revealHud, showToast]
  );

  const handleIncomingTvAction = useCallback(
    (action: string, payload: any) => {
      // Deduplicar comandos idénticos recibidos por doble canal (Google Cast + Supabase Realtime) dentro de 450 ms
      const dedupKey = `${action}|${payload?.videoId || payload?.index || payload?.query || ''}`;
      const now = Date.now();
      if (
        lastHandledActionRef.current.key === dedupKey &&
        now - lastHandledActionRef.current.at < 450
      ) {
        return;
      }
      lastHandledActionRef.current = { key: dedupKey, at: now };

      setPhoneConnected(true);
      revealHud();

      // Auto-sincronizar PIN de Supabase Realtime (RemoteBridge) si vino dentro del primer mensaje de Google Cast
      const incomingPin = String(payload?.remotePin || '').replace(/\D/g, '').slice(0, 6);
      if (incomingPin.length >= 4) {
        setTvPin((prev) => (prev === incomingPin ? prev : incomingPin));
      }

      if (action === 'LOAD_WAVE' && Array.isArray(payload?.tracks) && payload.tracks.length > 0) {
        const clean: TeleTrackItem[] = payload.tracks
          .map((t: any) => ({
            videoId: extractYoutubeId(t?.videoId || t?.providerId || t?.id),
            title: String(t?.title || 'Video'),
            channelName: String(t?.channelName || t?.author || payload?.signalName || 'youapptv')
          }))
          .filter((t: TeleTrackItem) => Boolean(t.videoId));
        if (clean.length > 0) {
          const idx = Math.max(0, Math.min(clean.length - 1, Number(payload?.startIndex || 0)));
          setSignalTitle(String(payload?.signalName || 'Onda desde tu celular'));
          setTracks(clean);
          setCurrentIdx(idx);
          setIsPlaying(true);
          showToast(`📺 Recibida: ${payload?.signalName || 'Tu Onda'} (${clean.length} temas)`);
        }
        return;
      }

      if (action === 'MITV_PLAY_ITEM' || action === 'PLAY_VIDEO') {
        const item = payload?.item || payload;
        const vid = extractYoutubeId(item?.providerId || item?.videoId || item?.sourceUrl || item?.id);
        if (vid) {
          const nextTrack: TeleTrackItem = {
            videoId: vid,
            title: String(item?.title || 'Video enviado desde tu celular'),
            channelName: String(item?.author || item?.channelName || 'youapptv')
          };
          setTracks((prev) => {
            const existsIdx = prev.findIndex((p) => p.videoId === vid);
            if (existsIdx >= 0) {
              setCurrentIdx(existsIdx);
              return prev;
            }
            setCurrentIdx(0);
            return [nextTrack, ...prev];
          });
          setIsPlaying(true);
          showToast(`▶️ ${nextTrack.title}`);
        }
        return;
      }

      if (action === 'PLAY_PAUSE' || action === 'TOGGLE_PLAY') {
        setIsPlaying((prev) => {
          const next = !prev;
          postYtCommand(next ? 'playVideo' : 'pauseVideo');
          showToast(next ? '▶️ Reproduciendo' : '⏸ Pausado');
          return next;
        });
        return;
      }
      if (action === 'PLAY') {
        setIsPlaying(true);
        postYtCommand('playVideo');
        showToast('▶️ Reproduciendo');
        return;
      }
      if (action === 'PAUSE') {
        setIsPlaying(false);
        postYtCommand('pauseVideo');
        showToast('⏸ Pausado');
        return;
      }
      if (action === 'NEXT' || action === 'NEXT_VIDEO' || action === 'CHANNEL_UP' || action === 'NEXT_CHANNEL') {
        if (tracksLenRef.current > 1) {
          setCurrentIdx((idx) => (idx + 1) % tracksLenRef.current);
          setIsPlaying(true);
          showToast('⏭ Siguiente video');
        } else {
          void launchStarter('diamante');
        }
        return;
      }
      if (action === 'PREV' || action === 'PREV_VIDEO' || action === 'CHANNEL_DOWN' || action === 'PREV_CHANNEL') {
        if (tracksLenRef.current > 1) {
          setCurrentIdx((idx) => (idx - 1 + tracksLenRef.current) % tracksLenRef.current);
          setIsPlaying(true);
          showToast('⏮ Video anterior');
        } else {
          void launchStarter('joyas');
        }
        return;
      }
      if ((action === 'JUMP_INDEX' || action === 'SET_CHANNEL_INDEX') && typeof payload?.index === 'number') {
        setCurrentIdx((prev) =>
          tracksLenRef.current > 0 ? Math.max(0, Math.min(tracksLenRef.current - 1, payload.index)) : prev
        );
        setIsPlaying(true);
        return;
      }
      if (action === 'SEEK_TO' && typeof payload?.seconds === 'number' && Number.isFinite(payload.seconds)) {
        const targetSec = Math.max(0, Math.floor(payload.seconds));
        try {
          if (ytPlayerRef.current && typeof ytPlayerRef.current.seekTo === 'function') {
            ytPlayerRef.current.seekTo(targetSec, true);
          } else {
            iframeRef.current?.contentWindow?.postMessage(
              JSON.stringify({ event: 'command', func: 'seekTo', args: [targetSec, true] }),
              '*'
            );
          }
        } catch {
          // ignore
        }
        return;
      }
      if (action === 'SEEK_BACK' || action === 'SEEK_FORWARD') {
        const delta = action === 'SEEK_BACK' ? -Math.abs(Number(payload?.seconds || 10)) : Math.abs(Number(payload?.seconds || 10));
        postYtCommand('seekTo', [Math.max(0, delta), true]);
        showToast(delta < 0 ? `⏪ ${delta}s` : `⏩ +${delta}s`);
        return;
      }
      if (action === 'MUTE' || action === 'TOGGLE_MUTE') {
        setIsMuted((m) => {
          const next = !m;
          postYtCommand(next ? 'mute' : 'unMute');
          return next;
        });
        return;
      }
      if (action === 'VOLUME_UP') {
        setVolume((v) => {
          const next = Math.min(100, v + 15);
          postYtCommand('unMute');
          postYtCommand('setVolume', [next]);
          setIsMuted(false);
          return next;
        });
        return;
      }
      if (action === 'VOLUME_DOWN') {
        setVolume((v) => {
          const next = Math.max(0, v - 15);
          postYtCommand('setVolume', [next]);
          return next;
        });
        return;
      }
      if (action === 'LAUNCH_STARTER') {
        const k = String(payload?.kind || 'diamante');
        if (k === 'cine' || k === 'joyas' || k === 'noticias' || k === 'diamante') {
          showToast(
            k === 'cine'
              ? '🎬 Cargando Cine Oro…'
              : k === 'noticias'
                ? '📰 Cargando Últimas Noticias…'
                : k === 'joyas'
                  ? '⭐ Cargando Joyas Ocultas…'
                  : '💎 Cargando Música Diamante…'
          );
          void launchStarter(k);
        }
        return;
      }
      if (action === 'QUAD_FOCUS_SLOT') {
        const slot = Math.max(0, Math.min(3, Number(payload?.slot || 0)));
        const fullscreen = Boolean(payload?.fullscreen);
        if (tracksLenRef.current > 1 && slot > 0) {
          setCurrentIdx((idx) => (idx + slot) % tracksLenRef.current);
          setIsPlaying(true);
        }
        if (fullscreen) {
          setIsQuadMode(false);
          showToast(`📺 Pantalla ${slot + 1} en pantalla completa`);
        } else {
          showToast(`🔊 Audio en pantalla ${slot + 1}`);
        }
        return;
      }
      if (action === 'TOGGLE_QUAD') {
        setIsQuadMode((prev) => {
          const next = !prev;
          showToast(next ? '⊞ YOU4 · 4 pantallas activado' : '📺 Pantalla completa');
          return next;
        });
        return;
      }
      if (action === 'TOGGLE_ZEN') {
        setIsZenMode((prev) => {
          const next = !prev;
          setHudVisible(!next);
          showToast(next ? '🎬 Modo Cine' : '📺 Controles visibles');
          return next;
        });
        return;
      }
      if (action === 'TOGGLE_SLEEP') {
        setIsSleepMode((prev) => {
          const next = !prev;
          if (next) {
            postYtCommand('pauseVideo');
            setIsPlaying(false);
          } else {
            postYtCommand('playVideo');
            setIsPlaying(true);
          }
          showToast(next ? '🌙 Modo Reposo' : '☀️ TV activa');
          return next;
        });
        return;
      }
      if ((action === 'VOICE_ORDER' || action === 'SEARCH_QUERY') && typeof payload?.query === 'string' && payload.query.trim()) {
        const q = payload.query.trim();
        showToast(`🎙️ ATLAS en TV: «${q}»…`);
        void buildAtlasDraftSignal({ topic: q, style: 'musica', count: 12, bypassCache: true }).then((draft) => {
          if (draft?.videos?.length) {
            const clean = draft.videos
              .map((v) => ({
                videoId: extractYoutubeId(v.videoId),
                title: String(v.title || 'Video'),
                channelName: String(v.channelName || 'ATLAS DJ')
              }))
              .filter((t) => Boolean(t.videoId));
            if (clean.length > 0) {
              setSignalTitle(draft.title || q);
              setTracks(clean);
              setCurrentIdx(0);
              setIsPlaying(true);
            }
          }
        });
      }
    },
    [launchStarter, postYtCommand, revealHud, showToast]
  );

  // Google Cast Custom Web Receiver oficial (App ID: 05278D52)
  useEffect(() => {
    return initGoogleCastReceiver(handleIncomingTvAction);
  }, [handleIncomingTvAction]);

  // Conectar RemoteBridge como receptor TV en el PIN actual
  useEffect(() => {
    if (!tvPin) return;
    bridgeRef.current?.destroy();
    const bridge = new RemoteBridge(tvPin, 'tv');
    bridgeRef.current = bridge;

    bridge.onConnected(() => {
      setPhoneConnected(true);
      if (tracksLenRef.current > 0) {
        bridge.sendAction('SYNC_TELE_STATE', {
          signalTitle,
          currentIdx,
          isPlaying,
          isQuadMode,
          tracks: tracks.slice(0, 30)
        });
      }
    });

    bridge.onAction(handleIncomingTvAction);

    return () => {
      bridge.destroy();
      bridgeRef.current = null;
    };
  }, [handleIncomingTvAction, showToast, tvPin]);

  // Espejo en vivo hacia YOU Remote: cada vez que cambia el video, la señal o YOU4, sincronizar el celular
  useEffect(() => {
    if (!bridgeRef.current || tracks.length === 0) return;
    bridgeRef.current.sendAction('SYNC_TELE_STATE', {
      signalTitle,
      currentIdx,
      isPlaying,
      isQuadMode,
      tracks: tracks.slice(0, 30)
    });
  }, [tracks, currentIdx, signalTitle, isPlaying, isQuadMode]);

  // Enviar progreso (currentTime / duration) cada 1.5s hacia YOU Remote para la barra suave de progreso
  useEffect(() => {
    if (!currentTrack?.videoId) return;
    const id = window.setInterval(() => {
      if (!bridgeRef.current) return;
      const p = ytPlayerRef.current;
      if (!p || typeof p.getCurrentTime !== 'function' || typeof p.getDuration !== 'function') return;
      try {
        const cur = Number(p.getCurrentTime() || 0);
        const dur = Number(p.getDuration() || 0);
        if (dur > 0) {
          bridgeRef.current.sendAction('SYNC_TIME', {
            currentTime: Math.floor(cur),
            duration: Math.floor(dur),
            isPlaying
          });
        }
      } catch {
        // ignore
      }
    }, 1500);
    return () => window.clearInterval(id);
  }, [currentTrack?.videoId, isPlaying]);

  // Escuchar fin de video de YouTube iframe (auto-avance continuo de la Onda en la TV)
  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (typeof ev.data !== 'string' || !ev.data.includes('"info"')) return;
      try {
        const parsed = JSON.parse(ev.data);
        if (parsed?.event === 'onStateChange' && parsed?.info === 0) {
          setCurrentIdx((idx) => (tracks.length > 0 ? (idx + 1) % tracks.length : 0));
          setIsPlaying(true);
        }
      } catch {
        // ignore
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [tracks.length]);

  // Navegación nativa con control remoto de Android TV / Google TV (D-Pad + teclas multimedia)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      revealHud();
      if (!currentTrack) {
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
          e.preventDefault();
          setFocusedStarterIdx((i) => (i + 1) % STARTER_CARDS.length);
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
          e.preventDefault();
          setFocusedStarterIdx((i) => (i - 1 + STARTER_CARDS.length) % STARTER_CARDS.length);
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          void launchStarter(STARTER_CARDS[focusedStarterIdx].id);
        }
        return;
      }

      if (e.key === 'ArrowRight' || e.key === 'MediaTrackNext') {
        e.preventDefault();
        setCurrentIdx((idx) => (idx + 1) % tracks.length);
        setIsPlaying(true);
      } else if (e.key === 'ArrowLeft' || e.key === 'MediaTrackPrevious') {
        e.preventDefault();
        setCurrentIdx((idx) => (idx - 1 + tracks.length) % tracks.length);
        setIsPlaying(true);
      } else if (e.key === 'Enter' || e.key === ' ' || e.key === 'MediaPlayPause') {
        e.preventDefault();
        setIsPlaying((prev) => {
          const next = !prev;
          postYtCommand(next ? 'playVideo' : 'pauseVideo');
          return next;
        });
      } else if (e.key === 'Escape' || e.key === 'Backspace') {
        e.preventDefault();
        setTracks([]);
        setCurrentIdx(0);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentTrack, focusedStarterIdx, launchStarter, postYtCommand, revealHud, tracks.length]);

  // Cargar YouTube IFrame Player API oficial en la TV para control 100% confiable (Play/Pausa/Volumen/Mute/Seek/Auto-Next)
  useEffect(() => {
    const vid = currentTrack?.videoId;
    if (!vid) {
      try {
        ytPlayerRef.current?.destroy?.();
      } catch {
        // ignore
      }
      ytPlayerRef.current = null;
      return;
    }

    let cancelled = false;
    const mountPlayer = () => {
      if (cancelled || !ytPlayerContainerRef.current) return;
      const YT = (window as any).YT;
      if (!YT?.Player) return;

      if (ytPlayerRef.current && typeof ytPlayerRef.current.loadVideoById === 'function') {
        try {
          ytPlayerRef.current.loadVideoById(vid);
          return;
        } catch {
          // recreate below
        }
      }

      try {
        ytPlayerRef.current?.destroy?.();
      } catch {
        // ignore
      }
      ytPlayerContainerRef.current.innerHTML = '';
      const hostEl = document.createElement('div');
      hostEl.style.width = '100%';
      hostEl.style.height = '100%';
      ytPlayerContainerRef.current.appendChild(hostEl);

      ytPlayerRef.current = new YT.Player(hostEl, {
        videoId: vid,
        width: '100%',
        height: '100%',
        playerVars: {
          autoplay: 1,
          playsinline: 1,
          rel: 0,
          modestbranding: 1,
          enablejsapi: 1,
          origin: typeof window !== 'undefined' ? window.location.origin : 'https://youapptv.com'
        },
        events: {
          onReady: (ev: any) => {
            try {
              ev.target.playVideo();
            } catch {
              // ignore
            }
          },
          onStateChange: (ev: any) => {
            if (ev?.data === 0) {
              setCurrentIdx((idx) => (tracksLenRef.current > 0 ? (idx + 1) % tracksLenRef.current : 0));
              setIsPlaying(true);
            } else if (ev?.data === 1) {
              setIsPlaying(true);
            } else if (ev?.data === 2) {
              setIsPlaying(false);
            }
          }
        }
      });
    };

    if ((window as any).YT?.Player) {
      mountPlayer();
    } else {
      const prevReady = (window as any).onYouTubeIframeAPIReady;
      (window as any).onYouTubeIframeAPIReady = () => {
        try {
          if (typeof prevReady === 'function') prevReady();
        } catch {
          // ignore
        }
        mountPlayer();
      };
      if (!document.getElementById('youapp-tele-yt-api')) {
        const s = document.createElement('script');
        s.id = 'youapp-tele-yt-api';
        s.src = 'https://www.youtube.com/iframe_api';
        s.async = true;
        document.head.appendChild(s);
      }
    }

    return () => {
      cancelled = true;
    };
  }, [currentTrack?.videoId]);

  const remoteUrl = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://youapptv.com';
    return `${origin}/remote/${encodeURIComponent(tvPin)}`;
  }, [tvPin]);

  const qrUrl = useFallbackQr
    ? `https://quickchart.io/qr?size=220&margin=2&text=${encodeURIComponent(remoteUrl)}`
    : `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=8&data=${encodeURIComponent(remoteUrl)}&color=0f172a&bgcolor=ffffff`;

  return (
    <div
      className="tele-root"
      onMouseMove={revealHud}
      onClick={revealHud}
    >
      {currentTrack ? (
        <div
          className="tele-stage"
          style={
            isQuadMode
              ? {
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gridTemplateRows: '1fr 1fr',
                  gap: 4,
                  background: '#05070c'
                }
              : undefined
          }
        >
          {/* Celda 1 (o pantalla completa): NUNCA se desmonta al activar YOU4 -> 0 ms de recarga y cero reproductor duplicado */}
          <div
            style={
              isQuadMode
                ? {
                    position: 'relative',
                    width: '100%',
                    height: '100%',
                    overflow: 'hidden',
                    border: '2px solid rgba(56,189,248,0.75)'
                  }
                : { position: 'absolute', inset: 0 }
            }
          >
            <div ref={ytPlayerContainerRef} className="tele-iframe" />
          </div>

          {isQuadMode &&
            [1, 2, 3].map((offset) => {
              const t = tracks.length > 1 ? tracks[(currentIdx + offset) % tracks.length] : currentTrack;
              const origin = typeof window !== 'undefined' ? encodeURIComponent(window.location.origin) : '';
              return (
                <div
                  key={`quad-slot-${offset}`}
                  style={{
                    position: 'relative',
                    width: '100%',
                    height: '100%',
                    overflow: 'hidden',
                    background: '#0b1020'
                  }}
                >
                  <iframe
                    src={`https://www.youtube.com/embed/${t.videoId}?autoplay=1&mute=1&controls=0&playsinline=1&rel=0&modestbranding=1&vq=small&origin=${origin}`}
                    title={t.title}
                    allow="autoplay; encrypted-media"
                    loading="eager"
                    style={{ width: '100%', height: '100%', border: 0 }}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      left: 10,
                      bottom: 8,
                      right: 10,
                      fontSize: 12,
                      fontWeight: 700,
                      color: '#f8fafc',
                      textShadow: '0 1px 6px rgba(0,0,0,0.9)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      pointerEvents: 'none'
                    }}
                  >
                    {t.title}
                  </div>
                </div>
              );
            })}

          {isSleepMode && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                zIndex: 50,
                background: 'rgba(2, 4, 10, 0.96)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 10,
                color: 'rgba(226,232,240,0.6)'
              }}
            >
              <YouAppOfficialLogo variant="full" height={42} />
              <div style={{ fontSize: 14, fontWeight: 700 }}>🌙 Modo Reposo · Tocá Reposo en YOU Remote para volver</div>
            </div>
          )}

          <div className={`tele-hud-top ${hudVisible && !isZenMode ? 'is-visible' : ''}`}>
            <div className="tele-hud-brand">
              <YouAppOfficialLogo variant="full" height={34} />
              <span className="tele-signal-pill">
                <Radio size={13} /> {signalTitle}
              </span>
            </div>
            <div className="tele-pin-mini">
              <Tv size={14} />
              <span>TV PIN: <strong>{tvPin}</strong></span>
              {phoneConnected && <span className="tele-connected-dot" title="Celular conectado" />}
            </div>
          </div>

          <div className={`tele-hud-bottom ${hudVisible && !isZenMode ? 'is-visible' : ''}`}>
            <div className="tele-now-info">
              <div className="tele-now-title">{currentTrack.title}</div>
              <div className="tele-now-sub">
                {currentTrack.channelName} · {currentIdx + 1} / {tracks.length}
              </div>
            </div>
            <div className="tele-controls">
              <button
                type="button"
                className="tele-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  setCurrentIdx((i) => (i - 1 + tracks.length) % tracks.length);
                  setIsPlaying(true);
                }}
                aria-label="Anterior"
              >
                <ChevronLeft size={22} />
              </button>
              <button
                type="button"
                className="tele-btn is-primary"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsPlaying((p) => {
                    const next = !p;
                    postYtCommand(next ? 'playVideo' : 'pauseVideo');
                    return next;
                  });
                }}
                aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
              >
                {isPlaying ? <Pause size={22} /> : <Play size={22} />}
              </button>
              <button
                type="button"
                className="tele-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  setCurrentIdx((i) => (i + 1) % tracks.length);
                  setIsPlaying(true);
                }}
                aria-label="Siguiente"
              >
                <ChevronRight size={22} />
              </button>
              <button
                type="button"
                className="tele-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsMuted((m) => {
                    const next = !m;
                    postYtCommand(next ? 'mute' : 'unMute');
                    return next;
                  });
                }}
                aria-label={isMuted ? 'Activar sonido' : 'Silenciar'}
              >
                {isMuted ? <VolumeX size={20} /> : <Volume2 size={20} />}
              </button>
              <button
                type="button"
                className="tele-btn tele-btn-text"
                onClick={(e) => {
                  e.stopPropagation();
                  setTracks([]);
                  setCurrentIdx(0);
                }}
              >
                Inicio TV
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="tele-lobby">
          <header className="tele-lobby-head">
            <YouAppOfficialLogo variant="full" height={46} />
            <div className={`tele-status-badge ${phoneConnected ? 'is-ok' : ''}`}>
              <Smartphone size={15} />
              <span>{phoneConnected ? 'Celular conectado · Listo para recibir' : 'Esperando tu celular o elegí una Onda abajo'}</span>
            </div>
          </header>

          <div className="tele-lobby-grid">
            <section className="tele-pair-card">
              <div className="tele-kicker">TRANSMITIR DESDE TU CELULAR COMO YOUTUBE</div>
              <h1 className="tele-headline">Conectá tu teléfono a esta TV en 2 segundos</h1>
              <ol className="tele-steps">
                <li>Abrí <strong>youapptv</strong> en tu celular y tocá el botón <strong>📺 Transmitir TV</strong>.</li>
                <li>Ingresá este código de 4 dígitos <strong>o escaneá el QR</strong> con la cámara.</li>
              </ol>

              <div className="tele-pair-visual">
                <div className="tele-pin-box">
                  <span className="tele-pin-label">
                    {isAccountPin ? 'TU PIN PERSONAL DE TV' : 'CÓDIGO DE ESTA TV'}
                  </span>
                  <div className="tele-pin-digits">{tvPin}</div>
                </div>
                <div className="tele-qr-wrap">
                  <img
                    src={qrUrl}
                    alt={`QR vincular TV ${tvPin}`}
                    width={156}
                    height={156}
                    onError={() => {
                      if (!useFallbackQr) setUseFallbackQr(true);
                    }}
                  />
                </div>
              </div>
            </section>

            <section className="tele-starters">
              <div className="tele-kicker">O EMPEZÁ AHORA CON EL CONTROL DE LA TV (FLECHAS + OK)</div>
              <div className="tele-starter-list">
                {STARTER_CARDS.map((card, i) => {
                  const Icon = card.icon;
                  const active = focusedStarterIdx === i;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      className={`tele-starter-btn ${active ? 'is-focused' : ''}`}
                      disabled={Boolean(loadingStarter)}
                      onMouseEnter={() => setFocusedStarterIdx(i)}
                      onClick={() => void launchStarter(card.id)}
                    >
                      <span className="tele-starter-ico">
                        <Icon size={24} />
                      </span>
                      <span className="tele-starter-copy">
                        <strong>{loadingStarter === card.id ? 'Cargando señal…' : card.label}</strong>
                        <span>{card.desc}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      )}

      {toast && <div className="tele-toast">{toast}</div>}

      <style>{`
        .tele-root {
          position: fixed;
          inset: 0;
          background: radial-gradient(circle at 20% 15%, #0f1d38 0%, #050811 65%);
          color: #f8fafc;
          font-family: 'Inter', system-ui, -apple-system, sans-serif;
          overflow: hidden;
        }
        .tele-lobby {
          height: 100%;
          max-width: 1260px;
          margin: 0 auto;
          padding: clamp(20px, 4vw, 48px);
          display: flex;
          flex-direction: column;
          justify-content: center;
          gap: 28px;
        }
        .tele-lobby-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          flex-wrap: wrap;
        }
        .tele-status-badge {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 9px 16px;
          border-radius: 999px;
          background: rgba(15, 23, 42, 0.78);
          border: 1px solid rgba(148, 163, 184, 0.25);
          font-size: 13.5px;
          color: #cbd5e1;
        }
        .tele-status-badge.is-ok {
          border-color: rgba(48, 209, 88, 0.65);
          background: rgba(16, 185, 129, 0.16);
          color: #bbf7d0;
        }
        .tele-lobby-grid {
          display: grid;
          grid-template-columns: 1.25fr 1fr;
          gap: 28px;
          align-items: stretch;
        }
        @media (max-width: 860px) {
          .tele-lobby-grid {
            grid-template-columns: 1fr;
          }
          .tele-root {
            overflow-y: auto;
          }
          .tele-lobby {
            height: auto;
          }
        }
        .tele-pair-card,
        .tele-starters {
          background: rgba(12, 20, 38, 0.84);
          border: 1px solid rgba(125, 211, 252, 0.22);
          border-radius: 26px;
          padding: 28px;
          box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
          display: flex;
          flex-direction: column;
          gap: 16px;
        }
        .tele-kicker {
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.12em;
          color: #7dd3fc;
        }
        .tele-headline {
          margin: 0;
          font-size: clamp(22px, 2.8vw, 32px);
          font-weight: 800;
          line-height: 1.15;
          letter-spacing: -0.02em;
        }
        .tele-steps {
          margin: 0;
          padding-left: 20px;
          display: flex;
          flex-direction: column;
          gap: 8px;
          font-size: 15px;
          color: rgba(226, 232, 240, 0.88);
        }
        .tele-pair-visual {
          margin-top: auto;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 20px;
          flex-wrap: wrap;
          padding-top: 8px;
        }
        .tele-pin-box {
          flex: 1;
          min-width: 210px;
          padding: 18px 22px;
          border-radius: 20px;
          background: rgba(2, 6, 23, 0.72);
          border: 1.5px solid rgba(56, 189, 248, 0.48);
          text-align: center;
        }
        .tele-pin-label {
          display: block;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.1em;
          color: #94a3b8;
          margin-bottom: 6px;
        }
        .tele-pin-digits {
          font-size: clamp(44px, 5vw, 60px);
          font-weight: 900;
          letter-spacing: 0.18em;
          color: #ffffff;
          text-shadow: 0 0 28px rgba(56, 189, 248, 0.45);
        }
        .tele-qr-wrap {
          padding: 10px;
          border-radius: 18px;
          background: #ffffff;
          box-shadow: 0 12px 32px rgba(0, 0, 0, 0.4);
          display: flex;
        }
        .tele-starter-list {
          display: flex;
          flex-direction: column;
          gap: 14px;
          flex: 1;
          justify-content: center;
        }
        .tele-starter-btn {
          display: flex;
          align-items: center;
          gap: 16px;
          padding: 18px 20px;
          border-radius: 18px;
          border: 1.5px solid rgba(148, 163, 184, 0.22);
          background: rgba(15, 23, 42, 0.72);
          color: #f8fafc;
          text-align: left;
          cursor: pointer;
          transition: transform 150ms ease, border-color 150ms ease, background 150ms ease;
        }
        .tele-starter-btn.is-focused,
        .tele-starter-btn:focus-visible {
          outline: none;
          transform: scale(1.025);
          border-color: #38bdf8;
          background: rgba(14, 165, 233, 0.22);
          box-shadow: 0 0 28px rgba(56, 189, 248, 0.28);
        }
        .tele-starter-ico {
          width: 48px;
          height: 48px;
          border-radius: 14px;
          background: rgba(56, 189, 248, 0.18);
          color: #7dd3fc;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .tele-starter-copy {
          display: flex;
          flex-direction: column;
          gap: 3px;
        }
        .tele-starter-copy strong {
          font-size: 17px;
          font-weight: 800;
        }
        .tele-starter-copy span {
          font-size: 13px;
          color: #94a3b8;
        }
        .tele-stage {
          position: relative;
          width: 100%;
          height: 100%;
          background: #000000;
        }
        .tele-iframe {
          width: 100%;
          height: 100%;
          border: none;
        }
        .tele-hud-top,
        .tele-hud-bottom {
          position: absolute;
          left: 0;
          right: 0;
          padding: 20px 28px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          opacity: 0;
          pointer-events: none;
          transition: opacity 240ms ease;
        }
        .tele-hud-top.is-visible,
        .tele-hud-bottom.is-visible {
          opacity: 1;
          pointer-events: auto;
        }
        .tele-hud-top {
          top: 0;
          background: linear-gradient(180deg, rgba(2, 6, 23, 0.85) 0%, rgba(2, 6, 23, 0) 100%);
        }
        .tele-hud-bottom {
          bottom: 0;
          background: linear-gradient(0deg, rgba(2, 6, 23, 0.92) 0%, rgba(2, 6, 23, 0) 100%);
        }
        .tele-hud-brand {
          display: flex;
          align-items: center;
          gap: 14px;
        }
        .tele-signal-pill,
        .tele-pin-mini {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          padding: 7px 14px;
          border-radius: 999px;
          background: rgba(15, 23, 42, 0.82);
          border: 1px solid rgba(148, 163, 184, 0.3);
          font-size: 13px;
          color: #e2e8f0;
        }
        .tele-connected-dot {
          width: 8px;
          height: 8px;
          border-radius: 999px;
          background: #30d158;
          box-shadow: 0 0 10px #30d158;
        }
        .tele-now-info {
          min-width: 0;
          flex: 1;
        }
        .tele-now-title {
          font-size: 19px;
          font-weight: 800;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .tele-now-sub {
          font-size: 13px;
          color: #cbd5e1;
          margin-top: 2px;
        }
        .tele-controls {
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .tele-btn {
          height: 44px;
          min-width: 44px;
          padding: 0 12px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.22);
          background: rgba(15, 23, 42, 0.82);
          color: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          font-weight: 700;
        }
        .tele-btn.is-primary {
          background: #0ea5e9;
          border-color: #38bdf8;
        }
        .tele-btn-text {
          font-size: 13px;
          padding: 0 16px;
        }
        .tele-toast {
          position: fixed;
          top: 20px;
          left: 50%;
          transform: translateX(-50%);
          z-index: 9999;
          padding: 10px 18px;
          border-radius: 999px;
          background: rgba(15, 23, 42, 0.94);
          border: 1px solid rgba(56, 189, 248, 0.55);
          color: #f8fafc;
          font-size: 14px;
          font-weight: 700;
          box-shadow: 0 12px 32px rgba(0, 0, 0, 0.5);
        }
      `}</style>
    </div>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  Bookmark,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  ImagePlus,
  MapPin,
  Megaphone,
  Mic,
  Pencil,
  Play,
  Repeat2,
  Scissors,
  Share2,
  Square,
  Trash2,
  X
} from 'lucide-react';
import { supabase, supabaseAnonKey, supabaseUrl } from '../../lib/supabase';
import { useStore } from '../../store/useStore';
import { loadSavedContentFromCloud } from '../../store/youapp/youappStreamingStore';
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
import {
  PROMO_CATEGORY_TAGS,
  SIGNAL_PROMO_CHANGED_EVENT,
  deleteSignalPromo,
  downloadEventIcs,
  fetchCloudSignalPromo,
  formatEventDateEs,
  getActiveSignalPromo,
  getPromoDaysLeft,
  getRepeaterAcceptsPromos,
  recordSignalPromoClick,
  recordSignalPromoView,
  saveSignalPromo,
  setRepeaterAcceptsPromos,
  type PromoCategoryTag,
  type SignalPromoItem
} from '../../lib/tv/signalPromoStore';
import { shareContentUniversal } from '../ui/GlobalShareSheet';
import { QuickContactsModal } from '../tv/QuickContactsModal';
import {
  buildWhatsAppDirectUrl,
  extractRecipientFromShareSpeech,
  findQuickContactByName,
  hydrateQuickContactsFromCloud,
  loadQuickContacts
} from '../../lib/tv/quickContactsStore';
import {
  buildExquisiteHiddenGemsSignal,
  buildGenerationalBridgeDjSignal,
  recordDjTrackFeedback
} from '../../lib/tv/atlasMusicDjEngine';
import {
  buildAtlasDraftSignal,
  buildShareableSignalUrl,
  convertAtlasDraftToCustomSignal,
  extractRequestedMultiArtists
} from '../../lib/tv/atlasSignalBuilder';
import { interleaveRepeaterPodcasts12x1 } from '../../lib/tv/podcastRepeaterBridge';
import {
  buildCuratedVaultSignal,
  buildMultiCountWaveSignal,
  buildQuickCountWaveSignal,
  matchVaultFromSpokenText,
  parseMultiCountWaveOrder,
  parseQuickCountWaveOrder
} from '../../lib/tv/atlasVaultLauncher';
import {
  buildAtlasMood18dSignal,
  buildMood18dIntentFromAi,
  detectAtlasMood18dIntent
} from '../../lib/tv/atlasMood18dEngine';
import { buildFavoritesVoiceSignal } from '../../lib/tv/myListsVaultUnified';
import { computeTrackEmotionProfile } from '../../lib/tv/atlasEditorialRanker';
import {
  executeAtlasSmartJump,
  parseAtlasSmartJumpCommand
} from '../../lib/tv/atlasLiveIntelligence';
import { resolveAtlasUnifiedRoute } from '../../lib/audio/atlasUnifiedRouter';
import {
  extractDailyTrackKeys,
  getTodayServedMusicState,
  isTrackServedToday,
  recordTodayServedTracks,
  syncTodayServedMusicFromCloud
} from '../../lib/tv/dailyServedMusicTracker';
import {
  buildCuratedNewsSignal,
  getSeenNewsIdsToday,
  recordSeenNewsIdsToday
} from '../../lib/tv/atlasNewsCuratorEngine';
import { getActiveCountryProfile } from '../../lib/geo/userCountry';
import { searchYouTubeVideos } from '../../lib/youtubeChannelSearch';
import {
  speakAtlasConversational,
  speakPiperHostLine,
  stopPiperHostLine
} from '../../lib/audio/piperBrowserTts';
import {
  getAtlasVoiceMemory,
  playAtlasChime,
  pushAtlasVoiceTurn
} from '../../lib/audio/atlasVoiceUx';
import {
  addAtlasPersonalRule,
  consumePendingSleepTimerMs,
  isAtlasRadioHostMode,
  loadAtlasPersonalRules,
  normalizeArgentineVoiceTranscript,
  pickBestSpeechHypothesis,
  resolveAtlasLocalIntent,
  sendAtlasVectorFeedback,
  setAtlasRadioHostMode
} from '../../lib/audio/atlasSemanticBrain';
import {
  detectContextualRecallOrder,
  detectSensitiveVoiceAction,
  extractArtistFromMediaTitle,
  getAtlasVoiceContext,
  getPreviousAtlasSignal,
  getYesterdayAtlasSignal,
  recordAtlasSignalVisit,
  resolveContextualVoiceOrder,
  shouldAutoFollowUpAfterReply,
  updateAtlasVoiceContext
} from '../../lib/audio/atlasVoiceContext';
import { loadPiperProfileConfig } from '../../lib/audio/piperProfileConfig';
import { isAtlasProMicSupported, startAtlasProMic } from '../../lib/audio/atlasProMic';
import {
  createAtlasMusicalAlarm,
  formatAlarmClock,
  parseVoiceAlarmOrder
} from '../../lib/tv/atlasAlarmsStore';
import type { ScheduleBlock } from '../../lib/tv/signalTypes';
import { useSignalStore } from '../../lib/tv/signalStore';
import { usePlayerStore } from '../../store/usePlayerStore';

function formatMiniClock(sec: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

/** Línea de progreso ultrafina estilo Apple Music pegada debajo del video (cero ruido sobre el iframe) */
const AppleMiniProgressStrip: React.FC = () => {
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const [draggingSec, setDraggingSec] = useState<number | null>(null);

  const safeDur = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const shownSec = draggingSec !== null ? draggingSec : Math.min(safeDur || currentTime || 0, Math.max(0, currentTime || 0));
  const pct = safeDur > 0 ? Math.min(100, Math.max(0, (shownSec / safeDur) * 100)) : 0;

  if (safeDur <= 0) return null;

  const commitSeek = (targetSec: number) => {
    const clamped = Math.max(0, Math.min(safeDur, targetSec));
    setDraggingSec(null);
    const st = usePlayerStore.getState();
    if (st.playerApi?.seek) {
      void st.playerApi.seek(clamped);
    }
  };

  const isLiveStream = safeDur > 43200; // > 12h = señal de TV 24/7 en vivo (evita mostrar 112213:26)

  if (isLiveStream) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '6px',
          padding: '2px 12px 0',
          height: '22px',
          userSelect: 'none',
          WebkitUserSelect: 'none'
        }}
        aria-label="Transmisión en vivo"
      >
        <span
          style={{
            width: '7px',
            height: '7px',
            borderRadius: '50%',
            background: '#ef4444',
            boxShadow: '0 0 8px rgba(239, 68, 68, 0.85)',
            display: 'inline-block'
          }}
        />
        <span
          style={{
            fontSize: '10.5px',
            fontWeight: 700,
            letterSpacing: '0.08em',
            color: 'rgba(248, 250, 252, 0.9)'
          }}
        >
          EN VIVO · 24/7
        </span>
      </div>
    );
  }

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        padding: '2px 12px 0',
        height: '22px',
        userSelect: 'none',
        WebkitUserSelect: 'none'
      }}
      aria-label="Barra de progreso del video"
    >
      <span
        style={{
          fontSize: '10.5px',
          fontWeight: 500,
          fontVariantNumeric: 'tabular-nums',
          color: 'rgba(226, 232, 240, 0.72)',
          minWidth: '32px',
          textAlign: 'right'
        }}
      >
        {formatMiniClock(shownSec)}
      </span>
      <div style={{ position: 'relative', flex: 1, height: '18px', display: 'flex', alignItems: 'center' }}>
        <div
          style={{
            position: 'relative',
            width: '100%',
            height: '3.5px',
            borderRadius: '999px',
            background: 'rgba(255, 255, 255, 0.16)',
            overflow: 'hidden'
          }}
        >
          <div
            style={{
              width: `${pct}%`,
              height: '100%',
              borderRadius: '999px',
              background: 'linear-gradient(90deg, rgba(248, 250, 252, 0.92), rgba(125, 211, 252, 0.95))'
            }}
          />
        </div>
        <input
          type="range"
          min={0}
          max={Math.floor(safeDur)}
          step={1}
          value={Math.floor(shownSec)}
          aria-label="Adelantar o retroceder video"
          onChange={(e) => setDraggingSec(Number(e.target.value))}
          onMouseUp={(e) => commitSeek(Number((e.target as HTMLInputElement).value))}
          onTouchEnd={(e) => commitSeek(Number((e.target as HTMLInputElement).value))}
          onKeyUp={(e) => commitSeek(Number((e.target as HTMLInputElement).value))}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            margin: 0,
            opacity: 0,
            cursor: 'pointer'
          }}
        />
      </div>
      <span
        style={{
          fontSize: '10.5px',
          fontWeight: 500,
          fontVariantNumeric: 'tabular-nums',
          color: 'rgba(226, 232, 240, 0.56)',
          minWidth: '32px'
        }}
      >
        {formatMiniClock(safeDur)}
      </span>
    </div>
  );
};
import { BackgroundAudioInlineBar } from './BackgroundAudioPlayer';
import {
  isAvatarSummaryActive,
  subscribeAvatarSummary,
  toggleAvatarSummary
} from './AvatarSummaryOverlay';
import { startInstantYouTrailer } from './YouTrailerOverlay';
import {
  clearPendingShareVoiceNote,
  getPendingShareVoiceNote,
  setPendingShareVoiceNote,
  subscribePendingShareVoiceNote,
  type PendingShareVoiceNote
} from './VoiceNoteBanner';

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

type SpeedRate = 1 | 2;
const SPEED_CYCLE: SpeedRate[] = [1, 2];

function compressImageToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read_failed'));
    reader.onload = () => {
      const src = String(reader.result || '');
      if (!src) {
        reject(new Error('empty_image'));
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(src);
      img.onload = () => {
        try {
          const maxW = 640;
          const scale = img.width > maxW ? maxW / img.width : 1;
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(src);
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.78));
        } catch {
          resolve(src);
        }
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export const PlayerControlsDrawer: React.FC<PlayerControlsDrawerProps> = ({
  children,
  className = '',
  defaultOpenDesktop = true,
  quickSaveItem = null,
  handleVariant = 'white-dot'
}) => {
  const navigate = useNavigate();
  const activateVoiceWaveSignal = (sig: any) => {
    if (!sig) return;
    useSignalStore.getState().setSignal(sig, { saveToOwn: false, preservePlayback: false });
    usePlayerStore.getState().setIsMuted(false, true);
    const nextUrl = `/misenal1?signal=${encodeURIComponent(sig.id)}&autoplay=1`;
    const alreadyInMiSenal =
      typeof window !== 'undefined' && window.location.pathname.startsWith('/misenal1');
    navigate(nextUrl, { replace: alreadyInMiSenal });
  };
  const [isOpen, setIsOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return defaultOpenDesktop;
    return window.innerWidth > 768 ? defaultOpenDesktop : false;
  });
  const storeSavedContent = useStore((s) => s.savedContent);
  const [saved, setSaved] = useState<boolean>(() => isAtlasQuickSaved(quickSaveItem));

  // Hidratar Mis Listas desde la nube al abrir el reproductor (evita sobreescribir la nube en sesiones nuevas)
  useEffect(() => {
    void loadSavedContentFromCloud().catch(() => {});
  }, []);

  // Mantener el ícono Guardar 100 % sincronizado con Mis Listas y la nube
  useEffect(() => {
    setSaved(isAtlasQuickSaved(quickSaveItem));
  }, [storeSavedContent, quickSaveItem?.id, quickSaveItem?.videoId, quickSaveItem?.sourceUrl]);
  const [avatarActive, setAvatarActive] = useState<boolean>(() => isAvatarSummaryActive());
  const [leftMenuOpen, setLeftMenuOpen] = useState<boolean>(false);
  const [rightMenuOpen, setRightMenuOpen] = useState<boolean>(false);
  const [cutStartSec, setCutStartSec] = useState<number | null>(null);
  const [cutEndSec, setCutEndSec] = useState<number | null>(null);
  const [cutElapsedSec, setCutElapsedSec] = useState<number>(0);
  const [cutLooping, setCutLooping] = useState<boolean>(false);
  const [atlasCmdListening, setAtlasCmdListening] = useState<boolean>(false);
  const [atlasCmdBusy, setAtlasCmdBusy] = useState<boolean>(false);
  const [showFloatingAtlasMic, setShowFloatingAtlasMic] = useState<boolean>(false);
  const [showAtlasHint, setShowAtlasHint] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('youapp:atlas-voice-hint-seen:v1') !== '1';
    } catch {
      return false;
    }
  });

  const dismissAtlasHint = () => {
    setShowAtlasHint(false);
    try {
      window.localStorage.setItem('youapp:atlas-voice-hint-seen:v1', '1');
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    if (!showAtlasHint) return;
    const t = window.setTimeout(() => {
      dismissAtlasHint();
    }, 5500);
    return () => window.clearTimeout(t);
  }, [showAtlasHint]);

  useEffect(() => {
    const onScroll = () => {
      setShowFloatingAtlasMic(window.scrollY > 150);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const [atlasVoiceStatus, setAtlasVoiceStatus] = useState<{
    text: string;
    addedBlockId?: string;
  } | null>(null);
  const [quickContactPrompt, setQuickContactPrompt] = useState<{
    name: string;
    shareText: string;
  } | null>(null);
  const atlasCmdRecRef = useRef<any>(null);
  const atlasCmdMutedPrevRef = useRef<boolean | null>(null);
  const atlasVoiceStatusTimerRef = useRef<number | null>(null);
  const sleepTimerRef = useRef<number | null>(null);

  const showAtlasVoiceBanner = (text: string, addedBlockId?: string, durationMs = 5200) => {
    setAtlasVoiceStatus({ text, addedBlockId });
    if (atlasVoiceStatusTimerRef.current) {
      window.clearTimeout(atlasVoiceStatusTimerRef.current);
      atlasVoiceStatusTimerRef.current = null;
    }
    if (durationMs > 0) {
      atlasVoiceStatusTimerRef.current = window.setTimeout(() => {
        setAtlasVoiceStatus(null);
      }, durationMs);
    }
  };
  const [knobDragX, setKnobDragX] = useState<number>(0);
  const [isDraggingKnob, setIsDraggingKnob] = useState<boolean>(false);
  const knobStartRef = useRef<{ x: number; y: number; moved: number; pointerId: number } | null>(null);

  useEffect(() => {
    return subscribeAvatarSummary(setAvatarActive);
  }, []);

  // Modo Radio FM Culta: si está activado, presenta brevemente cada 3er tema
  const radioTrackCountRef = useRef<number>(0);
  const lastAnnouncedIdRef = useRef<string>('');
  useEffect(() => {
    const vid = String(quickSaveItem?.videoId || '').trim();
    if (!vid || vid === lastAnnouncedIdRef.current) return;
    lastAnnouncedIdRef.current = vid;
    if (!isAtlasRadioHostMode()) return;
    radioTrackCountRef.current += 1;
    if (radioTrackCountRef.current % 3 === 0 && quickSaveItem?.title) {
      const ch = String(quickSaveItem.channelName || '').replace(/\s*-\s*Topic$/i, '').trim();
      const line = ch
        ? `Seguimos en YOUAPP Radio: ahora suena ${quickSaveItem.title}, por ${ch}.`
        : `Seguimos en YOUAPP Radio: ahora suena ${quickSaveItem.title}.`;
      showAtlasVoiceBanner(`📻 ${line}`, undefined, 4500);
      void speakPiperHostLine(line, true);
    }
  }, [quickSaveItem?.videoId]);

  // Si el usuario pidió un temporizador desde Inicio (ej: "poneme tango y apagate en 30 minutos"), armarlo al entrar al reproductor
  useEffect(() => {
    const pendingMs = consumePendingSleepTimerMs();
    if (!pendingMs) return;
    if (sleepTimerRef.current) window.clearTimeout(sleepTimerRef.current);
    const mins = Math.max(1, Math.round(pendingMs / 60_000));
    showAtlasVoiceBanner(`🌙 Temporizador activo: apagado en ${mins} min`, undefined, 4500);
    sleepTimerRef.current = window.setTimeout(() => {
      postYtCommand('pauseVideo');
      usePlayerStore.getState().setIsPlaying(false);
      showAtlasVoiceBanner('🌙 Apagado automático completado', undefined, 5000);
      sleepTimerRef.current = null;
    }, pendingMs);
  }, []);

  const triggerLiveAvatarSummary = () => {
    const st = usePlayerStore.getState();
    const blk = st.currentBlock;
    setLeftMenuOpen(false);
    toggleAvatarSummary({
      videoId: quickSaveItem?.videoId || blk?.providerContentId || undefined,
      title: quickSaveItem?.title || blk?.title || undefined,
      channelName: quickSaveItem?.author || undefined,
      durationSec: st.duration > 30 ? st.duration : blk?.durationSec || undefined
    });
  };

  const triggerInstantTrailer = () => {
    const st = usePlayerStore.getState();
    const blk = st.currentBlock;
    const vid = quickSaveItem?.videoId || blk?.providerContentId || undefined;
    setLeftMenuOpen(false);
    startInstantYouTrailer({
      videoId: vid,
      title: quickSaveItem?.title || blk?.title || undefined,
      thumbnailUrl: quickSaveItem?.thumbnailUrl || (vid ? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg` : undefined),
      url: typeof window !== 'undefined' ? window.location.href : undefined,
      targetSeconds: 120
    });
  };

  const handleKnobPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    knobStartRef.current = { x: e.clientX, y: e.clientY, moved: 0, pointerId: e.pointerId };
    setIsDraggingKnob(true);
    setKnobDragX(0);
  };

  const handleKnobPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = knobStartRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    const dx = e.clientX - st.x;
    const dy = e.clientY - st.y;
    st.moved = Math.max(st.moved, Math.abs(dx), Math.abs(dy));
    const clamped = Math.max(-24, Math.min(24, dx));
    setKnobDragX(clamped);
  };

  const finishKnobGesture = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = knobStartRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    const rawDx = e.clientX - st.x;
    const rawDy = e.clientY - st.y;
    const finalDx = Math.max(-24, Math.min(24, rawDx));
    const totalMoved = st.moved;
    knobStartRef.current = null;
    setIsDraggingKnob(false);
    setKnobDragX(0);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    // Deslizante vertical en la Perilla YOUAPP: bajar abre toda la consola unificada; subir la pliega
    if (Math.abs(rawDy) > Math.abs(rawDx) && Math.abs(rawDy) >= 18) {
      setLeftMenuOpen(false);
      setRightMenuOpen(false);
      setIsOpen(rawDy > 0);
    } else if (finalDx <= -14) {
      setRightMenuOpen(false);
      setLeftMenuOpen((v) => !v);
    } else if (finalDx >= 14) {
      setLeftMenuOpen(false);
      setRightMenuOpen((v) => !v);
    } else if (totalMoved < 9) {
      setLeftMenuOpen(false);
      setRightMenuOpen(false);
      setIsOpen((v) => !v);
    }
  };
  const [atlasToast, setAtlasToast] = useState<string | null>(null);
  const [pendingVoice, setPendingVoice] = useState<PendingShareVoiceNote | null>(() => getPendingShareVoiceNote());
  const [micRecording, setMicRecording] = useState(false);
  const [micUploading, setMicUploading] = useState(false);
  const [micSeconds, setMicSeconds] = useState(0);
  const [micPlayingPreview, setMicPlayingPreview] = useState(false);
  const micRecorderRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micChunksRef = useRef<Blob[]>([]);
  const micTimerRef = useRef<number | null>(null);
  const micPreviewAudioRef = useRef<HTMLAudioElement | null>(null);
  const micMutedPrevRef = useRef<boolean | null>(null);

  useEffect(() => {
    return subscribePendingShareVoiceNote(setPendingVoice);
  }, []);

  const stopMicHardware = () => {
    if (micTimerRef.current) {
      window.clearInterval(micTimerRef.current);
      micTimerRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (micMutedPrevRef.current !== null) {
      try {
        usePlayerStore.getState().setIsMuted(micMutedPrevRef.current, true);
      } catch {
        // ignore
      }
      micMutedPrevRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopMicHardware();
      if (micPreviewAudioRef.current) {
        micPreviewAudioRef.current.pause();
        micPreviewAudioRef.current = null;
      }
    };
  }, []);

  const handleToggleAtlasInPlayerVoiceRef = useRef<() => void>(() => {});

  useEffect(() => {
    const onExternalToggle = (ev: Event) => {
      const detail = (ev as CustomEvent<{ handled?: boolean }>).detail;
      if (detail) detail.handled = true;
      handleToggleAtlasInPlayerVoiceRef.current();
    };
    window.addEventListener('youapp:atlas-player-voice-toggle', onExternalToggle);
    return () => window.removeEventListener('youapp:atlas-player-voice-toggle', onExternalToggle);
  }, []);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('youapp:atlas-player-voice-state', {
        detail: { listening: atlasCmdListening, busy: atlasCmdBusy }
      })
    );
  }, [atlasCmdListening, atlasCmdBusy]);

  const handleToggleQuickMic = async () => {
    // Si ya está grabando -> detener y subir
    if (micRecording) {
      try {
        if (micRecorderRef.current && micRecorderRef.current.state === 'recording') {
          micRecorderRef.current.stop();
        }
      } catch {
        stopMicHardware();
        setMicRecording(false);
      }
      return;
    }
    if (micUploading) return;

    // Si ya hay un mensaje grabado -> reproducir/pausar vista previa
    if (pendingVoice?.previewUrl) {
      if (micPlayingPreview && micPreviewAudioRef.current) {
        micPreviewAudioRef.current.pause();
        setMicPlayingPreview(false);
        return;
      }
      try {
        if (micPreviewAudioRef.current) {
          micPreviewAudioRef.current.pause();
        }
        const audio = new Audio(pendingVoice.previewUrl);
        micPreviewAudioRef.current = audio;
        audio.onended = () => setMicPlayingPreview(false);
        audio.onerror = () => setMicPlayingPreview(false);
        setMicPlayingPreview(true);
        await audio.play();
      } catch {
        setMicPlayingPreview(false);
      }
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setAtlasToast('Tu navegador no permite grabar audio');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      micChunksRef.current = [];
      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : MediaRecorder.isTypeSupported('audio/webm')
            ? 'audio/webm'
            : '';
      const recorder = mime
        ? new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 32000 })
        : new MediaRecorder(stream);
      micRecorderRef.current = recorder;

      // Silenciar video suavemente mientras habla para evitar eco
      try {
        const pst = usePlayerStore.getState();
        micMutedPrevRef.current = pst.isMuted;
        if (!pst.isMuted) pst.setIsMuted(true, true);
      } catch {
        // ignore
      }

      const startedAt = Date.now();
      const recordedAtSec = Math.max(0, Math.floor(usePlayerStore.getState().currentTime || 0));
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) micChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        const finalSec = Math.max(1, Math.min(30, Math.round((Date.now() - startedAt) / 1000)));
        stopMicHardware();
        setMicRecording(false);
        const blob = new Blob(micChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        micChunksRef.current = [];
        if (blob.size < 300) return;

        const previewUrl = URL.createObjectURL(blob);
        setMicUploading(true);
        try {
          const cleanMime = String(blob.type || 'audio/webm').split(';')[0].trim().toLowerCase();
          const safeMime = cleanMime.startsWith('audio/') ? cleanMime : 'audio/webm';
          const base = String(supabaseUrl || '').trim().replace(/\/+$/, '');
          let fileName = '';

          if (base) {
            const upRes = await fetch(`${base}/functions/v1/lecturas-rss?mode=upload-voice`, {
              method: 'POST',
              headers: {
                'Content-Type': safeMime,
                ...(supabaseAnonKey ? { apikey: supabaseAnonKey } : {})
              },
              body: blob
            });
            const upJson = (await upRes.json().catch(() => null)) as { ok?: boolean; fileName?: string } | null;
            if (upRes.ok && upJson?.ok && upJson.fileName) {
              fileName = upJson.fileName;
            }
          }

          if (!fileName) {
            const ext = safeMime.includes('mp4') || safeMime.includes('m4a')
              ? 'm4a'
              : safeMime.includes('ogg')
                ? 'ogg'
                : safeMime.includes('mpeg') || safeMime.includes('mp3')
                  ? 'mp3'
                  : safeMime.includes('wav')
                    ? 'wav'
                    : 'webm';
            const hexBytes = new Uint8Array(6);
            if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
              crypto.getRandomValues(hexBytes);
            } else {
              for (let i = 0; i < 6; i += 1) hexBytes[i] = Math.floor(Math.random() * 256);
            }
            const hex = Array.from(hexBytes).map((b) => b.toString(16).padStart(2, '0')).join('');
            fileName = `v_${hex}.${ext}`;
            const { error: uploadErr } = await supabase.storage
              .from('youapp-voice-notes')
              .upload(fileName, blob, { contentType: safeMime, upsert: false });
            if (uploadErr) throw new Error(uploadErr.message || 'No se pudo subir el audio');
          }

          setPendingShareVoiceNote({
            fileName,
            previewUrl,
            seconds: finalSec,
            atSec: recordedAtSec > 2 ? recordedAtSec : 0,
            videoKey: quickSaveItem?.videoId || quickSaveItem?.id || undefined
          });
          const minStr = Math.floor(recordedAtSec / 60);
          const secStr = String(recordedAtSec % 60).padStart(2, '0');
          setAtlasToast(
            recordedAtSec > 2
              ? `🎙️ Audio en ${minStr}:${secStr} · sonará ahí al compartir`
              : '🎙️ Audio listo · se enviará al compartir'
          );
        } catch {
          URL.revokeObjectURL(previewUrl);
          setAtlasToast('No se pudo guardar el audio');
        } finally {
          setMicUploading(false);
        }
      };

      recorder.start(250);
      setMicRecording(true);
      setMicSeconds(0);
      micTimerRef.current = window.setInterval(() => {
        const el = Math.floor((Date.now() - startedAt) / 1000);
        setMicSeconds(el);
        if (el >= 30 && micRecorderRef.current?.state === 'recording') {
          micRecorderRef.current.stop();
        }
      }, 250);
    } catch {
      stopMicHardware();
      setAtlasToast('Permití el micrófono para grabar tu voz');
    }
  };

  const handleClearQuickMic = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (micPreviewAudioRef.current) {
      micPreviewAudioRef.current.pause();
      setMicPlayingPreview(false);
    }
    clearPendingShareVoiceNote();
    setAtlasToast('Audio quitado');
  };
  const [speedRate, setSpeedRate] = useState<SpeedRate>(1);
  const activeSignalId = useSignalStore((s) => s.activeSignal?.id || 'global');
  const subtitleKey = resolveVideoSubtitleKey(quickSaveItem) || `sig:${activeSignalId}`;
  const [savedSubtitleEntry, setSavedSubtitleEntry] = useState<VideoSubtitleEntry | null>(() =>
    getVideoSubtitleEntry(subtitleKey)
  );
  const [isEditingSubtitle, setIsEditingSubtitle] = useState(false);
  const [editorMode, setEditorMode] = useState<'nota' | 'promocion'>('nota');
  const [subtitleDraft, setSubtitleDraft] = useState('');
  const [subtitleUrlDraft, setSubtitleUrlDraft] = useState('');

  // Promoción de Mi Señal (tarjeta independiente fuera del reproductor · US$ 0 · 7 días)
  const [activePromo, setActivePromo] = useState<SignalPromoItem | null>(() =>
    getActiveSignalPromo(activeSignalId)
  );
  const [acceptsPromos, setAcceptsPromos] = useState<boolean>(() => getRepeaterAcceptsPromos());
  const [promoTitleDraft, setPromoTitleDraft] = useState('');
  const [promoMsgDraft, setPromoMsgDraft] = useState('');
  const [promoUrlDraft, setPromoUrlDraft] = useState('');
  const [promoImgDraft, setPromoImgDraft] = useState('');
  const [promoDateDraft, setPromoDateDraft] = useState('');
  const [promoLocationDraft, setPromoLocationDraft] = useState('');
  const [promoCtaDraft, setPromoCtaDraft] = useState('Conocer más');
  const [promoCatDraft, setPromoCatDraft] = useState<PromoCategoryTag>('Evento cultural');
  const [promoShareRepeaters, setPromoShareRepeaters] = useState(true);
  const [promoError, setPromoError] = useState<string | null>(null);
  const countedPromoViewRef = useRef<string>('');
  const promoFileInputRef = useRef<HTMLInputElement | null>(null);

  const handlePromoImageBlob = async (blob: Blob) => {
    try {
      const dataUrl = await compressImageToDataUrl(blob);
      setPromoImgDraft(dataUrl);
      setPromoError(null);
    } catch {
      setPromoError('No pudimos cargar esa imagen. Probá con otra foto.');
    }
  };

  const handlePromoImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    void handlePromoImageBlob(file);
  };

  const handlePromoPaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.type && it.type.startsWith('image/')) {
        const blob = it.getAsFile();
        if (blob) {
          e.preventDefault();
          void handlePromoImageBlob(blob);
          return;
        }
      }
    }
  };

  const rootRef = useRef<HTMLDivElement | null>(null);
  const turboTimerRef = useRef<number | null>(null);
  const turboCursorRef = useRef<number | null>(null);

  useEffect(() => {
    let alive = true;
    const syncPromo = () => {
      setActivePromo(getActiveSignalPromo(activeSignalId));
      setAcceptsPromos(getRepeaterAcceptsPromos());
    };
    syncPromo();
    void fetchCloudSignalPromo(activeSignalId).then((cloudPromo) => {
      if (alive && cloudPromo) {
        setActivePromo(cloudPromo);
      }
    });
    window.addEventListener(SIGNAL_PROMO_CHANGED_EVENT, syncPromo);
    return () => {
      alive = false;
      window.removeEventListener(SIGNAL_PROMO_CHANGED_EVENT, syncPromo);
    };
  }, [activeSignalId]);

  useEffect(() => {
    if (!activePromo || !acceptsPromos) return;
    if (countedPromoViewRef.current === activePromo.id) return;
    countedPromoViewRef.current = activePromo.id;
    recordSignalPromoView(activeSignalId);
  }, [activePromo, acceptsPromos, activeSignalId]);

  useEffect(() => {
    setSaved(isAtlasQuickSaved(quickSaveItem));
    setSpeedRate(1);
    setCutStartSec(null);
    setCutEndSec(null);
    setCutElapsedSec(0);
    setCutLooping(false);
    setRightMenuOpen(false);
    setLeftMenuOpen(false);
    const curVid = quickSaveItem?.videoId || quickSaveItem?.id || '';
    const existingVoice = getPendingShareVoiceNote();
    if (existingVoice && existingVoice.videoKey && curVid && existingVoice.videoKey !== curVid) {
      clearPendingShareVoiceNote();
    }
    const key = resolveVideoSubtitleKey(quickSaveItem) || `sig:${activeSignalId}`;
    setActiveSubtitleVideoKey(key);
    setSavedSubtitleEntry(getVideoSubtitleEntry(key));
    setIsEditingSubtitle(false);

    // Entrenamiento silencioso del Cerebro DJ: medir si el usuario saltó rápido (<20s) o escuchó completo
    const trackTitle = quickSaveItem?.title || '';
    const trackChannel = quickSaveItem?.channelTitle || '';
    const enteredAt = Date.now();
    return () => {
      if (!trackTitle && !trackChannel) return;
      const st = usePlayerStore.getState();
      const wallSec = Math.floor((Date.now() - enteredAt) / 1000);
      const playedSec = Math.max(Math.floor(st.currentTime || 0), wallSec);
      const durSec = Math.floor(st.duration || 0);
      if (wallSec >= 3 && playedSec < 20 && (durSec <= 0 || durSec >= 45)) {
        recordDjTrackFeedback({ title: trackTitle, channel: trackChannel, outcome: 'skip' });
      } else if (playedSec >= 55 || (durSec >= 30 && playedSec / durSec >= 0.72)) {
        recordDjTrackFeedback({ title: trackTitle, channel: trackChannel, outcome: 'complete' });
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quickSaveItem?.id, quickSaveItem?.videoId, quickSaveItem?.sourceUrl, activeSignalId]);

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

  const formatCutClock = (sec: number) => {
    const s = Math.max(0, Math.floor(sec || 0));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };

  const seekActivePlayerTo = (sec: number) => {
    const st = usePlayerStore.getState();
    if (st.playerApi?.seek) {
      void st.playerApi.seek(sec);
    } else {
      postYtCommand('seekTo', [sec, true]);
    }
    const scope: ParentNode = rootRef.current?.closest('section') || document;
    scope.querySelectorAll('video').forEach((v) => {
      try {
        v.currentTime = sec;
      } catch {
        // ignore
      }
    });
  };

  // Contador vivo mientras se está marcando el corte (entre toque 1 y toque 2)
  useEffect(() => {
    if (cutStartSec === null || cutEndSec !== null) return;
    const t0 = Date.now();
    const id = window.setInterval(() => {
      const cur = Math.floor(usePlayerStore.getState().currentTime || 0);
      const byClock = Math.max(0, Math.floor((Date.now() - t0) / 1000));
      setCutElapsedSec(cur > cutStartSec ? cur - cutStartSec : byClock);
    }, 250);
    return () => window.clearInterval(id);
  }, [cutStartSec, cutEndSec]);

  // Bucle limpio del recorte cuando el usuario toca "▶ Ver"
  useEffect(() => {
    if (!cutLooping || cutStartSec === null || cutEndSec === null) return;
    const id = window.setInterval(() => {
      const cur = usePlayerStore.getState().currentTime || 0;
      if (cur >= cutEndSec || cur < Math.max(0, cutStartSec - 1)) {
        seekActivePlayerTo(cutStartSec);
      }
    }, 350);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cutLooping, cutStartSec, cutEndSec]);

  const handleToggleQuickCut = () => {
    setRightMenuOpen(false);
    const curSec = Math.max(0, Math.floor(usePlayerStore.getState().currentTime || 0));
    if (cutStartSec === null || cutEndSec !== null) {
      // Toque 1: abrir corte en el instante actual
      setCutLooping(false);
      setCutStartSec(curSec);
      setCutEndSec(null);
      setCutElapsedSec(0);
      setAtlasToast(`✂️ Corte iniciado en ${formatCutClock(curSec)} · tocá para cerrar`);
    } else {
      // Toque 2: cerrar corte
      const endSec = Math.max(cutStartSec + 2, curSec, cutStartSec + cutElapsedSec);
      setCutEndSec(endSec);
      setCutElapsedSec(endSec - cutStartSec);
      setAtlasToast(`✂️ Corte listo (${formatCutClock(cutStartSec)}–${formatCutClock(endSec)})`);
    }
  };

  const handleToggleCutLoop = () => {
    if (cutStartSec === null || cutEndSec === null) return;
    if (cutLooping) {
      setCutLooping(false);
    } else {
      seekActivePlayerTo(cutStartSec);
      setCutLooping(true);
    }
  };

  const handleShareQuickCut = () => {
    if (cutStartSec === null || cutEndSec === null) return;
    const u = new URL(window.location.href);
    const activeVid =
      quickSaveItem?.videoId ||
      (quickSaveItem?.id && /^[A-Za-z0-9_-]{11}$/.test(quickSaveItem.id) ? quickSaveItem.id : '');
    if (activeVid && /^[A-Za-z0-9_-]{11}$/.test(activeVid)) {
      u.searchParams.set('v', activeVid);
    }
    if (/^\/misenal1\/?$/i.test(u.pathname)) {
      u.searchParams.set('sharedSignal', '1');
    }
    u.searchParams.set('t', String(cutStartSec));
    u.searchParams.set('end', String(cutEndSec));
    const title = quickSaveItem?.title || 'Recorte YOUAPP TV';
    const rangeLabel = `${formatCutClock(cutStartSec)}–${formatCutClock(cutEndSec)}`;
    recordDjTrackFeedback({
      title: quickSaveItem?.title,
      channel: quickSaveItem?.channelTitle,
      outcome: 'engage'
    });
    void shareContentUniversal({
      title: `✂️ ${title}`,
      text: `Mirá este recorte (${rangeLabel}) en YOUAPP TV`,
      url: u.toString(),
      thumbnailUrl: quickSaveItem?.thumbnailUrl || undefined
    });
  };

  const handleClearQuickCut = () => {
    setCutStartSec(null);
    setCutEndSec(null);
    setCutElapsedSec(0);
    setCutLooping(false);
  };

  const restoreAtlasCmdAudio = () => {
    if (atlasCmdMutedPrevRef.current !== null) {
      try {
        usePlayerStore.getState().setIsMuted(atlasCmdMutedPrevRef.current, true);
        postYtCommand('playVideo');
      } catch {
        // ignore
      }
      atlasCmdMutedPrevRef.current = null;
    }
  };

  // Mantener sincronizado el contexto vivo de reproducción para ATLAS Voz ("más de este", "el anterior estaba mejor", etc.)
  useEffect(() => {
    const title = String(quickSaveItem?.title || '').trim();
    if (!title) return;
    const channelName = String(quickSaveItem?.channelName || '').trim();
    const artist = extractArtistFromMediaTitle(title, channelName);
    const sig = useSignalStore.getState().activeSignal;
    const sched = Array.isArray(sig?.schedule) ? sig.schedule : [];
    const curIdx = sched.findIndex(
      (b) => String((b?.contentItem as any)?.title || '').trim() === title
    );
    const upcomingTitles = (curIdx >= 0 ? sched.slice(curIdx + 1, curIdx + 6) : sched.slice(0, 5))
      .map((b) => String((b?.contentItem as any)?.title || '').trim())
      .filter(Boolean);
    updateAtlasVoiceContext({
      activeTrackTitle: title,
      activeArtist: artist || undefined,
      activeSignalName: sig?.name || undefined,
      upcomingTitles
    });
    if (sig?.id && sig?.name) {
      recordAtlasSignalVisit({
        id: sig.id,
        name: sig.name,
        topic: sig.name,
        artist: artist || undefined,
        route: `/misenal1?signal=${encodeURIComponent(sig.id)}&autoplay=1`
      });
    }
  }, [quickSaveItem?.title, quickSaveItem?.channelName]);

  const handleAtlasInPlayerVoiceOrder = async (rawText: string) => {
    const normalized = normalizeArgentineVoiceTranscript(String(rawText || '').trim());
    if (!normalized) return;
    const currentTitle = String(quickSaveItem?.title || '').trim();
    const currentArtist = extractArtistFromMediaTitle(currentTitle, quickSaveItem?.channelName);
    const activeSigName = useSignalStore.getState().activeSignal?.name || '';
    const resolvedCtx = resolveContextualVoiceOrder(normalized, {
      activeTrackTitle: currentTitle,
      activeArtist: currentArtist,
      activeSignalName: activeSigName
    });
    const clean = resolvedCtx.wasContextual && resolvedCtx.text ? resolvedCtx.text : normalized;
    updateAtlasVoiceContext({ lastOrder: clean });
    playAtlasChime('done');
    pushAtlasVoiceTurn('user', normalized);

    // Guardia de seguridad: bloquear acciones destructivas o públicas por voz sin confirmación explícita
    const sensitiveCheck = detectSensitiveVoiceAction(clean);
    if (sensitiveCheck) {
      pushAtlasVoiceTurn('atlas', sensitiveCheck.prompt);
      showAtlasVoiceBanner(`🛡️ ${sensitiveCheck.prompt}`, undefined, 6000);
      void speakAtlasConversational(sensitiveCheck.prompt);
      return;
    }

    // Memoria persistente entre días ("poneme la misma señal de ayer", "volvé a la señal anterior")
    const recallKind = detectContextualRecallOrder(clean);
    if (recallKind) {
      const curSig = useSignalStore.getState().activeSignal;
      const found =
        recallKind === 'yesterday'
          ? getYesterdayAtlasSignal()
          : (() => {
              const prev = getPreviousAtlasSignal(curSig?.id, curSig?.name);
              return prev ? { entry: prev, exactYesterday: false } : null;
            })();

      if (!found?.entry) {
        const emptyMsg =
          recallKind === 'yesterday'
            ? 'Todavía no tengo una señal registrada de ayer. A partir de hoy las voy recordando por vos.'
            : 'Todavía no tengo una señal anterior guardada en esta sesión.';
        pushAtlasVoiceTurn('atlas', emptyMsg);
        showAtlasVoiceBanner(`🧠 ${emptyMsg}`, undefined, 5000);
        void speakAtlasConversational(emptyMsg);
        return;
      }

      const target = found.entry;
      const st = useSignalStore.getState();
      const existing =
        st.signals.find((s) => s.id === target.id && (s.schedule?.length || 0) > 0) ||
        st.recentUnsavedSignals.find((s) => s.id === target.id && (s.schedule?.length || 0) > 0);

      const okMsg =
        recallKind === 'yesterday'
          ? found.exactYesterday
            ? `Volviendo a tu señal de ayer: ${target.name}.`
            : `Ayer no tengo registro, pero tu señal previa fue ${target.name}. ¡Al aire!`
          : `Volviendo a tu señal anterior: ${target.name}.`;

      if (existing) {
        activateVoiceWaveSignal(existing);
        pushAtlasVoiceTurn('atlas', okMsg);
        showAtlasVoiceBanner(`🧠 ${okMsg}`, undefined, 5000);
        void speakAtlasConversational(okMsg);
        return;
      }

      setAtlasCmdBusy(true);
      showAtlasVoiceBanner(`🧠 Recuperando «${target.name}»…`, undefined, 0);
      try {
        const rebuiltDraft = await buildAtlasDraftSignal({
          topic: target.artist || target.topic || target.name,
          style: 'musica',
          count: 12
        }).catch(() => null);
        if (rebuiltDraft && rebuiltDraft.videos.length > 0) {
          const rebuiltSig = convertAtlasDraftToCustomSignal(rebuiltDraft, target.name);
          activateVoiceWaveSignal(rebuiltSig as any);
          pushAtlasVoiceTurn('atlas', okMsg);
          showAtlasVoiceBanner(`🧠 ${okMsg}`, undefined, 5000);
          void speakAtlasConversational(okMsg);
          return;
        }
        const failMsg = `Recordé tu señal «${target.name}», pero no pude verificar videos reproducibles ahora.`;
        pushAtlasVoiceTurn('atlas', failMsg);
        showAtlasVoiceBanner(`⚠️ ${failMsg}`, undefined, 5000);
        void speakAtlasConversational(failMsg);
        return;
      } finally {
        setAtlasCmdBusy(false);
      }
    }
    const low = clean
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    const words = low.split(/\s+/).filter(Boolean);
    const isShortCmd = words.length <= 4;

    // -1) MODO ESCRIBIR POR VOZ ("escribir", "escrito", "modo escribir", "teclado")
    if (
      isShortCmd &&
      /^(?:atlas\s+)?(?:quiero\s+|abrir\s+|pon(?:e|er)?\s+)?(?:modo\s+)?(?:escribir|escrito|teclado)(?:\s+a\s+atlas)?$/.test(
        low.trim()
      )
    ) {
      window.dispatchEvent(new CustomEvent('youapp:open-studio-write'));
      const msg = 'Listo, escribí tu pedido.';
      pushAtlasVoiceTurn('atlas', msg);
      showAtlasVoiceBanner('⌨️ Modo escribir abierto — escribí tu pedido', undefined, 3200);
      void speakPiperHostLine(msg, true);
      return;
    }

    // 0) AGENDA & MÚSICA-ALARMA POR VOZ ("agendame a las 18 horas psicólogo" -> avisa con música a las 17:00)
    const parsedAlarm = parseVoiceAlarmOrder(clean);
    if (parsedAlarm) {
      const created = createAtlasMusicalAlarm(parsedAlarm);
      const evClock = formatAlarmClock(created.eventHour, created.eventMinute);
      const trigDate = new Date(created.triggerTimeMs);
      const trigClock = formatAlarmClock(trigDate.getHours(), trigDate.getMinutes());
      const msg =
        created.leadMinutes > 0
          ? `Agendado: ${created.title} a las ${evClock}. A las ${trigClock} te aviso con música.`
          : `Alarma musical lista para las ${evClock}: ${created.title}.`;
      pushAtlasVoiceTurn('atlas', msg);
      showAtlasVoiceBanner(`🔔 ${msg}`, undefined, 5500);
      void speakPiperHostLine(msg, true);
      return;
    }

    // CAPA 1 — Motor Semántico Propio de ATLAS (0 ms, 100 % local)
    const savedNames = loadQuickContacts().map((c) => c.name);
    const localIntent = resolveAtlasLocalIntent(clean, 'player', savedNames);
    if (localIntent?.type === 'correction') {
      await handleAtlasInPlayerVoiceOrder(localIntent.correctedText);
      return;
    }
    if (localIntent?.type === 'remember_rule') {
      addAtlasPersonalRule(localIntent.rule);
      const msg = `Anotado para siempre: ${localIntent.rule}.`;
      pushAtlasVoiceTurn('atlas', msg);
      showAtlasVoiceBanner(`🧠 ${msg}`, undefined, 4000);
      void speakPiperHostLine(msg, true);
      return;
    }
    if (localIntent?.type === 'radio_mode') {
      setAtlasRadioHostMode(localIntent.enabled);
      const msg = localIntent.enabled
        ? 'Modo Radio FM Culta activado: presento cada 3 temas.'
        : 'Modo Radio desactivado.';
      pushAtlasVoiceTurn('atlas', msg);
      showAtlasVoiceBanner(`📻 ${msg}`, undefined, 3500);
      void speakPiperHostLine(msg, true);
      return;
    }
    if (localIntent?.type === 'control' && localIntent.command === 'summarize_video' && supabaseUrl) {
      setAtlasCmdBusy(true);
      showAtlasVoiceBanner('🎬 Resumiendo este video…', undefined, 0);
      try {
        const base = String(supabaseUrl).trim().replace(/\/+$/, '');
        const r = await fetch(`${base}/functions/v1/lecturas-rss?mode=atlas-chat`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(supabaseAnonKey ? { apikey: supabaseAnonKey } : {})
          },
          body: JSON.stringify({
            prompt: `Resumime brevemente en 2 frases de qué trata el video actual: "${quickSaveItem?.title || ''}"`,
            currentVideoTitle: quickSaveItem?.title || '',
            context: 'player',
            personalRules: [
              ...loadAtlasPersonalRules(),
              'REGLA ESTRICTA DE PRIVACIDAD: NUNCA menciones cantidades internas de videos, canciones, películas ni el tamaño de las bóvedas o del catálogo de YOUAPP.'
            ]
          }),
          signal: AbortSignal.timeout(10500)
        });
        const j = await r.json().catch(() => null);
        if (r.ok && j?.ok && j.reply) {
          pushAtlasVoiceTurn('atlas', j.reply);
          showAtlasVoiceBanner(`🎬 ${j.reply}`, undefined, 7000);
          void speakAtlasConversational(j.reply);
        }
      } finally {
        setAtlasCmdBusy(false);
      }
      return;
    }
    if (localIntent?.type === 'cancel_sleep_timer') {
      if (sleepTimerRef.current) {
        window.clearTimeout(sleepTimerRef.current);
        sleepTimerRef.current = null;
      }
      const msg = 'Temporizador cancelado.';
      showAtlasVoiceBanner(`⏱ ${msg}`, undefined, 3000);
      void speakPiperHostLine(msg, true);
      return;
    }
    if (localIntent?.type === 'sleep_timer') {
      const mins = localIntent.minutes;
      if (sleepTimerRef.current) window.clearTimeout(sleepTimerRef.current);
      sleepTimerRef.current = window.setTimeout(() => {
        postYtCommand('pauseVideo');
        usePlayerStore.getState().setIsPlaying(false);
        showAtlasVoiceBanner('🌙 Apagado automático completado', undefined, 5000);
        sleepTimerRef.current = null;
      }, mins * 60 * 1000);
      const msg = `Listo, me apago solo en ${mins} minuto${mins === 1 ? '' : 's'}. Descansá.`;
      pushAtlasVoiceTurn('atlas', msg);
      showAtlasVoiceBanner(`🌙 Apagado en ${mins} min`, undefined, 4500);
      void speakPiperHostLine(msg, true);
      return;
    }
    if (localIntent?.type === 'vault') {
      const targetTheme = localIntent.theme || 'diamante';
      const vaultSpec =
        matchVaultFromSpokenText(targetTheme) ||
        matchVaultFromSpokenText('diamante');
      if (vaultSpec) {
        setAtlasCmdBusy(true);
        showAtlasVoiceBanner(`💎 Armando ${localIntent.label || vaultSpec.label}…`, undefined, 0);
        try {
          const sig = await buildCuratedVaultSignal(vaultSpec);
          if (sig && sig.schedule?.length > 0) {
            activateVoiceWaveSignal(sig as any);
            const okMsg =
              targetTheme === 'diamante'
                ? 'Te preparé una selección especial para vos. ¡Al aire!'
                : `Listo, ${localIntent.label || vaultSpec.label} ya está al aire.`;
            pushAtlasVoiceTurn('atlas', okMsg);
            showAtlasVoiceBanner(`💎 ${okMsg}`, undefined, 5000);
            void speakAtlasConversational(okMsg);
            return;
          }
        } finally {
          setAtlasCmdBusy(false);
        }
      }
    }
    if (localIntent?.type === 'control' && localIntent.command === 'next') {
      if (quickSaveItem?.title) recordDjTrackFeedback(quickSaveItem.title, 'skip');
      sendAtlasVectorFeedback(quickSaveItem?.videoId, 'skip');
      useSignalStore.getState().next();
      showAtlasVoiceBanner('⏭ Pasando al siguiente video', undefined, 2500);
      return;
    }
    if (localIntent?.type === 'control' && localIntent.command === 'repeat') {
      postYtCommand('seekTo', [0, true]);
      postYtCommand('playVideo');
      usePlayerStore.getState().setIsPlaying(true);
      showAtlasVoiceBanner('🔁 Repitiendo tema desde el inicio', undefined, 2600);
      return;
    }
    if (localIntent?.type === 'share' && localIntent.recipient) {
      await hydrateQuickContactsFromCloud();
      const sig = useSignalStore.getState().activeSignal;
      const curVid = String(
        quickSaveItem?.videoId ||
          usePlayerStore.getState().currentBlock?.contentItem?.providerId ||
          usePlayerStore.getState().currentBlock?.contentItem?.id ||
          ''
      ).trim();
      const shareUrl =
        sig && Array.isArray(sig.schedule) && sig.schedule.length > 0
          ? buildShareableSignalUrl({ id: sig.id, name: sig.name, schedule: sig.schedule })
          : typeof window !== 'undefined'
            ? window.location.href
            : 'https://youapptv.com';
      const title = sig?.name || quickSaveItem?.title || 'YOUAPP TV';
      const shareText = `📡 ${title}${quickSaveItem?.title ? ` — ${quickSaveItem.title}` : ''}\n${shareUrl}`;
      const contact = findQuickContactByName(localIntent.recipient);
      if (contact) {
        const msg = `Abriendo WhatsApp de ${contact.name}.`;
        pushAtlasVoiceTurn('atlas', msg);
        showAtlasVoiceBanner(`💬 ${msg}`, undefined, 3500);
        void speakPiperHostLine(msg, true);
        const waUrl = buildWhatsAppDirectUrl(contact.phone, shareText);
        const popup = window.open(waUrl, '_blank', 'noopener,noreferrer');
        if (!popup) window.location.href = waUrl;
        return;
      }
      setQuickContactPrompt({ name: localIntent.recipient, shareText });
      return;
    }

    // 1) TEMPORIZADOR DE SUEÑO ("apagate en 30 minutos", "frená en 15", "cancelar temporizador")
    if (/\b(cancelar temporizador|sacar temporizador|quitar temporizador)\b/.test(low)) {
      if (sleepTimerRef.current) {
        window.clearTimeout(sleepTimerRef.current);
        sleepTimerRef.current = null;
      }
      const msg = 'Temporizador cancelado.';
      showAtlasVoiceBanner(`⏱ ${msg}`, undefined, 3000);
      void speakPiperHostLine(msg, true);
      return;
    }
    const sleepMatch = low.match(
      /\b(?:apagate|apagar|frena|pausa|detene|dormir|temporizador|corta)\s+(?:en\s+)?(\d{1,3})\s*(?:minutos?|min|m\b)?/
    );
    if (sleepMatch?.[1]) {
      const mins = Math.min(180, Math.max(1, parseInt(sleepMatch[1], 10)));
      if (sleepTimerRef.current) window.clearTimeout(sleepTimerRef.current);
      sleepTimerRef.current = window.setTimeout(() => {
        postYtCommand('pauseVideo');
        usePlayerStore.getState().setIsPlaying(false);
        showAtlasVoiceBanner('🌙 Apagado automático completado', undefined, 5000);
        sleepTimerRef.current = null;
      }, mins * 60 * 1000);
      const msg = `Listo, me apago solo en ${mins} minuto${mins === 1 ? '' : 's'}. Descansá.`;
      pushAtlasVoiceTurn('atlas', msg);
      showAtlasVoiceBanner(`🌙 Apagado en ${mins} min`, undefined, 4500);
      void speakPiperHostLine(msg, true);
      return;
    }

    // 2) REPETIR TEMA ACTUAL ("repetilo", "de nuevo", "otra vez", "desde el principio")
    if (/\b(repeti\w*|de nuevo|otra vez|desde el principio|empeza de nuevo)\b/.test(low)) {
      postYtCommand('seekTo', [0, true]);
      postYtCommand('playVideo');
      usePlayerStore.getState().setIsPlaying(true);
      showAtlasVoiceBanner('🔁 Repitiendo tema desde el inicio', undefined, 2600);
      return;
    }

    // 3) QUÉ HORA ES (sin cortar la señal)
    if (/\b(que hora es|la hora|decime la hora|dime la hora)\b/.test(low)) {
      const now = new Date();
      const hh = now.getHours();
      const mm = now.getMinutes();
      const timeText = mm === 0 ? `Son las ${hh} en punto.` : `Son las ${hh} y ${mm}.`;
      pushAtlasVoiceTurn('atlas', timeText);
      showAtlasVoiceBanner(`🕒 ${timeText}`, undefined, 4500);
      void speakPiperHostLine(timeText, true);
      return;
    }

    // 4) VOLUMEN Y SILENCIO POR VOZ
    if (/\b(subi el volumen|subir volumen|mas fuerte|subile)\b/.test(low)) {
      usePlayerStore.getState().setIsMuted(false, true);
      postYtCommand('unMute');
      postYtCommand('setVolume', [95]);
      showAtlasVoiceBanner('🔊 Volumen arriba', undefined, 2400);
      return;
    }
    if (/\b(baja el volumen|bajar volumen|mas bajo|bajale)\b/.test(low)) {
      postYtCommand('setVolume', [35]);
      showAtlasVoiceBanner('🔉 Volumen suave', undefined, 2400);
      return;
    }
    if (/\b(con sonido|desmutear|activa el sonido|pone sonido)\b/.test(low)) {
      usePlayerStore.getState().setIsMuted(false, true);
      postYtCommand('unMute');
      showAtlasVoiceBanner('🔊 Sonido activado', undefined, 2400);
      return;
    }
    if (/\b(mutear|mute|sin sonido)\b/.test(low)) {
      usePlayerStore.getState().setIsMuted(true, true);
      postYtCommand('mute');
      showAtlasVoiceBanner('🔇 Silenciado', undefined, 2400);
      return;
    }

    // 5) GUARDAR ESTE MOMENTO EXACTO ("guardá este momento", "marcá este minuto")
    if (/\b(este momento|este minuto|este segundo|marca este|marcar este|marca el momento)\b/.test(low)) {
      const curSec = Math.max(0, Math.floor(usePlayerStore.getState().currentTime || 0));
      const clock = formatCutClock(curSec);
      if (quickSaveItem) {
        const momentItem: AtlasQuickSaveInput = {
          ...quickSaveItem,
          videoId: `${quickSaveItem.videoId}?t=${curSec}`,
          title: `⏱ ${clock} · ${quickSaveItem.title}`
        };
        if (!isAtlasQuickSaved(momentItem)) toggleAtlasQuickSave(momentItem);
        const msg = `Momento guardado en el minuto ${clock}.`;
        pushAtlasVoiceTurn('atlas', msg);
        showAtlasVoiceBanner(`📌 ${msg}`, undefined, 4000);
        void speakPiperHostLine(msg, true);
      }
      return;
    }

    // 6) MODO CORRER O CAMBIO DE ENERGÍA AL VUELO ("modo correr", "más tranquilo", "más arriba")
    const energyShift = /\b(modo correr|salgo a correr|para correr|correr|running|entrenar|gimnasio)\b/.test(low)
      ? 'correr'
      : /\b(mas tranquilo|baja un cambio|para relajar|calmo|mas suave)\b/.test(low)
        ? 'tranquilo'
        : /\b(mas arriba|levanta el ritmo|mas energia|para bailar|arriba)\b/.test(low)
          ? 'arriba'
          : null;
    if (energyShift) {
      setAtlasCmdBusy(true);
      const label =
        energyShift === 'correr'
          ? '🏃‍♂️ Activando Modo Correr…'
          : energyShift === 'tranquilo'
            ? '🌙 Buscando clima tranquilo…'
            : '⚡ Subiendo el ritmo…';
      showAtlasVoiceBanner(label, undefined, 0);
      if (energyShift === 'correr') {
        try {
          if ('wakeLock' in navigator && typeof (navigator as any).wakeLock?.request === 'function') {
            void (navigator as any).wakeLock.request('screen').catch(() => {});
          }
        } catch {
          // ignore
        }
      }
      try {
        const res = await buildExquisiteHiddenGemsSignal(energyShift === 'correr' ? 15 : 12, energyShift);
        if (res?.signal) {
          useSignalStore.getState().setSignal(res.signal);
          const spoken =
            energyShift === 'correr'
              ? 'Modo Correr activado: 15 temas arriba y sin pausas. ¡Buen entrenamiento!'
              : energyShift === 'tranquilo'
                ? 'Bajamos un cambio: ya suena clima tranquilo.'
                : 'Levantamos el ritmo: ya suenan joyas bien arriba.';
          pushAtlasVoiceTurn('atlas', spoken);
          showAtlasVoiceBanner(`✅ ${spoken}`, undefined, 4500);
          void speakPiperHostLine(spoken, true);
        }
      } finally {
        setAtlasCmdBusy(false);
      }
      return;
    }

    if (
      /\b(siguiente|proxim[oa]|salta|saltar|saltalo|cambia|cambiar|cambialo|pasa este|pasalo|otro video)\b/.test(low) ||
      (isShortCmd && !/\bde\b/.test(low) && /\b(pasa|pasar|otro|otra)\b/.test(low))
    ) {
      if (quickSaveItem?.title) recordDjTrackFeedback(quickSaveItem.title, 'skip');
      sendAtlasVectorFeedback(quickSaveItem?.videoId, 'skip');
      useSignalStore.getState().next();
      showAtlasVoiceBanner('⏭ Pasando al siguiente video', undefined, 2500);
      return;
    }
    if (
      /\b(anterior|volver al anterior|atras)\b/.test(low) ||
      (isShortCmd && /\b(volve|volver)\b/.test(low))
    ) {
      useSignalStore.getState().previous();
      showAtlasVoiceBanner('⏮ Volviendo al video anterior', undefined, 2500);
      return;
    }
    if (
      /\b(pausa|pausar|pausalo|frena|frenar|frenalo|detene|detener|silencio|callate)\b/.test(low) ||
      (words.length <= 2 && /\b(para|parar|paralo|espera)\b/.test(low))
    ) {
      postYtCommand('pauseVideo');
      usePlayerStore.getState().setIsPlaying(false);
      showAtlasVoiceBanner('⏸ Pausado por voz', undefined, 2500);
      return;
    }
    if (
      /\b(reproduci|reproducir|dale play|continuar|continua|arranca|arrancar)\b/.test(low) ||
      (words.length <= 2 && /\b(segui|seguir|play|dale|ponelo)\b/.test(low))
    ) {
      postYtCommand('playVideo');
      usePlayerStore.getState().setIsPlaying(true);
      showAtlasVoiceBanner('▶ Reproduciendo', undefined, 2500);
      return;
    }
    if (/\b(rapido|doble|por dos|x2|acelera|acelerar)\b/.test(low)) {
      setSpeedRate(2);
      showAtlasVoiceBanner('⚡ Velocidad x2 activada', undefined, 2500);
      return;
    }
    if (/\b(normal|por uno|1x|lento|despacio)\b/.test(low) && isShortCmd) {
      setSpeedRate(1);
      showAtlasVoiceBanner('▶ Velocidad normal 1x', undefined, 2500);
      return;
    }
    // FEATURE #2: LOCUTOR 18D AL AIRE ("¿qué tema está sonando?", "¿quién canta?", "¿cómo se llama?")
    if (
      /\b(que tema|que cancion|quien esta tocando|quien toca|quien canta|que estoy escuchando|como se llama|que suena|que es esto|quien es)\b/.test(
        low
      )
    ) {
      const t = String(quickSaveItem?.title || 'este video').trim();
      const ch = String(quickSaveItem?.channelName || '').replace(/\s*-\s*Topic$/i, '').trim();
      const curVid = String(quickSaveItem?.videoId || '').trim();
      let ficha18d = '';
      if (/^[A-Za-z0-9_-]{11}$/.test(curVid) && supabaseUrl && supabaseAnonKey) {
        try {
          const base = String(supabaseUrl).trim().replace(/\/+$/, '');
          const r18 = await fetch(
            `${base}/rest/v1/youapp_index?select=description,tags&video_id=eq.${encodeURIComponent(curVid)}&limit=1`,
            {
              headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${supabaseAnonKey}` },
              signal: AbortSignal.timeout(1800)
            }
          );
          const rows18 = r18.ok ? await r18.json().catch(() => []) : [];
          const row18 = Array.isArray(rows18) && rows18[0] ? rows18[0] : null;
          const tags18: string[] = Array.isArray(row18?.tags) ? row18.tags : [];
          const desc18 = String(row18?.description || '').trim();
          if (tags18.includes('sem:v1') && desc18.length >= 16 && desc18.length <= 240) {
            ficha18d = desc18;
          }
        } catch {
          // fallback limpio sin ficha
        }
      }
      const baseInfo = ch ? `Está sonando ${t}, de ${ch}.` : `Está sonando ${t}.`;
      const info = ficha18d ? `${baseInfo} ${ficha18d}` : baseInfo;
      pushAtlasVoiceTurn('atlas', info);
      showAtlasVoiceBanner(`🎙️ ${info}`, undefined, 7500);
      void speakAtlasConversational(info);
      return;
    }

    // FEATURE #3: AJUSTE DE CLIMA EN VIVO ("bajá un cambio", "más tranquilo" / "subí el ritmo", "más energía")
    const wantsCalmerLive =
      /\b(baja(?:me)?\s+un\s+cambio|mas\s+tranquil[oa]|baja(?:me)?\s+la\s+energia|algo\s+mas\s+suave|mas\s+relajad[oa]|mas\s+lento|baja\s+el\s+ritmo)\b/.test(
        low
      );
    const wantsHigherLive =
      /\b(subi(?:me)?\s+el\s+ritmo|subi(?:me)?\s+la\s+energia|mas\s+arriba|mas\s+energia|mas\s+movid[oa]|mas\s+rapido|ponele\s+onda|arriba\s+el\s+ritmo)\b/.test(
        low
      );
    if (wantsCalmerLive || wantsHigherLive) {
      const sigState = useSignalStore.getState();
      const curSig = sigState.activeSignal;
      const curIdx = sigState.currentBlockIndex ?? 0;
      const upcoming = curSig?.schedule ? curSig.schedule.slice(curIdx + 1) : [];
      if (curSig && upcoming.length >= 3) {
        const sortedUpcoming = [...upcoming].sort((a, b) => {
          const eA = computeTrackEmotionProfile({
            title: a.contentItem?.title || '',
            channelTitle: a.contentItem?.channelTitle || a.contentItem?.channelName || '',
            tags: Array.isArray((a.contentItem as any)?.tags) ? (a.contentItem as any).tags : []
          }).energy;
          const eB = computeTrackEmotionProfile({
            title: b.contentItem?.title || '',
            channelTitle: b.contentItem?.channelTitle || b.contentItem?.channelName || '',
            tags: Array.isArray((b.contentItem as any)?.tags) ? (b.contentItem as any).tags : []
          }).energy;
          return wantsCalmerLive ? eA - eB : eB - eA;
        });
        const updatedSig = {
          ...curSig,
          schedule: [...curSig.schedule.slice(0, curIdx + 1), ...sortedUpcoming]
        };
        sigState.setSignal(updatedSig, { saveToOwn: false, preservePlayback: true });
        const msg = wantsCalmerLive
          ? 'Listo, bajé un cambio: los próximos temas vienen más tranquilos y suaves.'
          : 'Dale, subí el ritmo: los próximos temas vienen con más energía.';
        pushAtlasVoiceTurn('atlas', msg);
        showAtlasVoiceBanner(`🎚️ ${msg}`, undefined, 5000);
        void speakAtlasConversational(msg);
        return;
      }
      // Si quedan pocos temas en cola, armar una onda 18D nueva acorde al clima pedido
      setAtlasCmdBusy(true);
      try {
        const moodIntent = buildMood18dIntentFromAi({
          topic: wantsCalmerLive ? 'Clima Tranquilo y Suave' : 'Energía Arriba',
          mood: wantsCalmerLive ? 'intimo' : 'euforico',
          energia: wantsCalmerLive ? 2 : 5
        });
        const moodSig = await buildAtlasMood18dSignal(moodIntent, 12).catch(() => null);
        if (moodSig?.schedule?.length) {
          activateVoiceWaveSignal(moodSig);
          const msg = wantsCalmerLive
            ? 'Bajé un cambio con una onda tranquila al aire.'
            : 'Subí el ritmo con una onda bien arriba.';
          pushAtlasVoiceTurn('atlas', msg);
          showAtlasVoiceBanner(`🎚️ ${msg}`, undefined, 5000);
          void speakAtlasConversational(msg);
          return;
        }
      } finally {
        setAtlasCmdBusy(false);
      }
    }

    // FEATURE #4: CONTROL POR VOZ DE MIS LISTAS ("poneme mis favoritos", "poneme mis listas", "poneme lo que guardé")
    if (
      /\b((?:poneme|pone|escuchar|reproduci|abrime|abri|traeme)\s+(?:mis\s+favoritos|mis\s+listas|lo\s+que\s+guarde|mis\s+guardados|mi\s+musica\s+guardada|mis\s+temas\s+guardados)|poneme\s+favoritos)\b/.test(
        low
      )
    ) {
      const fav = buildFavoritesVoiceSignal('Mis Favoritos · YOUAPP');
      if (!fav) {
        const emptyMsg = 'Todavía no tenés temas guardados en Mis Listas.';
        pushAtlasVoiceTurn('atlas', emptyMsg);
        showAtlasVoiceBanner(`🔖 ${emptyMsg}`, undefined, 4000);
        void speakAtlasConversational(emptyMsg);
        return;
      }
      activateVoiceWaveSignal(fav.signal as any);
      const okMsg = 'Listo, ya están sonando tus favoritos guardados.';
      pushAtlasVoiceTurn('atlas', okMsg);
      showAtlasVoiceBanner(`❤️ ${okMsg}`, undefined, 4500);
      void speakAtlasConversational(okMsg);
      return;
    }

    // ROKOLA MULTI-ARTISTA POR VOZ ("dame 2 temas de León Gieco, 2 de Charly García y 2 de Pugliese")
    const multiCountSegments = parseMultiCountWaveOrder(clean);
    if (multiCountSegments) {
      const spokenList = multiCountSegments.map((s) => `${s.count} de ${s.topic}`).join(', ');
      showAtlasVoiceBanner(`🎛️ Armando tu mezcla: ${spokenList}…`, undefined, 3500);
      const mixSig = await buildMultiCountWaveSignal(multiCountSegments, async (topic, count) => {
        const draft = await buildAtlasDraftSignal({
          topic,
          style: 'musica',
          count: Math.max(count, 6)
        });
        if (!draft?.videos?.length) return null;
        return convertAtlasDraftToCustomSignal(draft);
      });
      if (mixSig) {
        activateVoiceWaveSignal(mixSig as any);
        const okMsg = `Listo, ya está al aire tu mezcla: ${spokenList}.`;
        pushAtlasVoiceTurn('atlas', okMsg);
        showAtlasVoiceBanner(`🎛️ ${okMsg}`, undefined, 4500);
        void speakAtlasConversational(okMsg);
        return;
      }
    }

    // MEZCLA DIRECTA DE 2 A 5 ARTISTAS POR VOZ (CON O SIN COMAS / SIN "Y": "Fito Páez Charly García Rolling Stone")
    const directMultiArtists = extractRequestedMultiArtists(clean);
    if (directMultiArtists.length >= 2) {
      const prettyList = directMultiArtists.join(', ');
      showAtlasVoiceBanner(`🎛️ Armando tu mezcla equilibrada de ${prettyList}…`, undefined, 3500);
      const multiDraft = await buildAtlasDraftSignal({
        topic: prettyList,
        style: 'musica',
        count: Math.max(12, directMultiArtists.length * 4),
        bypassCache: true
      });
      if (multiDraft && multiDraft.videos?.length) {
        const multiSig = convertAtlasDraftToCustomSignal(multiDraft, multiDraft.title || `🎛️ ${prettyList}`, {
          subtitle: `Mezcla equilibrada ATLAS · ${prettyList}`,
          visibility: 'public'
        });
        activateVoiceWaveSignal(multiSig as any);
        const okMsg = `Listo, ya está al aire tu mezcla de ${prettyList}.`;
        pushAtlasVoiceTurn('atlas', okMsg);
        showAtlasVoiceBanner(`🎛️ ${okMsg}`, undefined, 4500);
        void speakAtlasConversational(okMsg);
        return;
      }
    }

    // ONDA RÁPIDA CON CANTIDAD EXACTA ("tirame 3 ondas", "poneme 2 temas", "tirame 10 temas de rock")
    const quickCountOrder = parseQuickCountWaveOrder(clean);
    if (quickCountOrder) {
      const topicText = quickCountOrder.topic ? ` de ${quickCountOrder.topic}` : '';
      const unitLabel = quickCountOrder.count === 1 ? 'tema' : 'temas';
      showAtlasVoiceBanner(`⚡ Armándote ${quickCountOrder.count} ${unitLabel}${topicText}…`, undefined, 3200);
      const quickSig = await buildQuickCountWaveSignal(quickCountOrder, async (topic) => {
        const draft = await buildAtlasDraftSignal({
          topic,
          style: 'musica',
          count: Math.max(quickCountOrder.count, 6)
        });
        if (!draft?.videos?.length) return null;
        return convertAtlasDraftToCustomSignal(draft);
      });
      if (quickSig) {
        activateVoiceWaveSignal(quickSig as any);
        const okMsg = `Listo, ya están al aire tus ${quickSig.schedule.length} ${quickSig.schedule.length === 1 ? 'tema' : 'temas'}${topicText}.`;
        pushAtlasVoiceTurn('atlas', okMsg);
        showAtlasVoiceBanner(`⚡ ${okMsg}`, undefined, 4500);
        void speakAtlasConversational(okMsg);
        return;
      }
    }

    // FEATURE #5: DEDICAR CANCIÓN POR VOZ ("dedicale esta canción a Juan diciendo feliz cumple")
    if (/\bdedica(?:le|r|me)?\b/.test(low)) {
      const sig = useSignalStore.getState().activeSignal;
      const curVid = String(
        quickSaveItem?.videoId ||
          usePlayerStore.getState().currentBlock?.contentItem?.providerId ||
          usePlayerStore.getState().currentBlock?.contentItem?.id ||
          ''
      ).trim();
      const dedMatch = clean.match(
        /dedic[aá](?:le|r|me)?(?:\s+(?:esta\s+canci[oó]n|este\s+tema|esto|esta\s+onda))?\s+a\s+([^,.:;]+?)(?:\s+(?:diciendo|con\s+el\s+mensaje|que\s+diga|que)\s+(.+))?$/i
      );
      const recipientName = String(dedMatch?.[1] || '').trim();
      const dedicationMsg = String(dedMatch?.[2] || '').trim();
      let shareUrl = typeof window !== 'undefined' ? window.location.href : 'https://youapptv.com';
      if (sig && Array.isArray(sig.schedule) && sig.schedule.length > 0) {
        const reorderedSchedule = curVid
          ? [
              ...sig.schedule.filter((b) => (b?.contentItem?.providerId || b?.contentItem?.id) === curVid),
              ...sig.schedule.filter((b) => (b?.contentItem?.providerId || b?.contentItem?.id) !== curVid)
            ]
          : sig.schedule;
        shareUrl = buildShareableSignalUrl({
          id: sig.id,
          name: sig.name,
          schedule: reorderedSchedule,
          bgMood: (sig as any).bgMood,
          bgVolume: (sig as any).bgVolume,
          bgVideoId: (sig as any).bgVideoId
        });
      }
      const trackTitle = quickSaveItem?.title || sig?.name || 'esta canción';
      const header = recipientName
        ? `🎁 ${recipientName}, te dedico «${trackTitle}» en YOUAPP TV`
        : `🎁 Te dedico «${trackTitle}» en YOUAPP TV`;
      const fullDedicationText = dedicationMsg
        ? `${header}: «${dedicationMsg}»\n${shareUrl}`
        : `${header}\n${shareUrl}`;

      if (recipientName) {
        await hydrateQuickContactsFromCloud();
        const contact = findQuickContactByName(recipientName);
        if (contact) {
          const waUrl = buildWhatsAppDirectUrl(contact.phone, fullDedicationText);
          window.open(waUrl, '_blank', 'noopener,noreferrer');
          const okMsg = `Abrí WhatsApp para mandarle tu dedicatoria a ${contact.name}.`;
          pushAtlasVoiceTurn('atlas', okMsg);
          showAtlasVoiceBanner(`🎁 ${okMsg}`, undefined, 5000);
          void speakAtlasConversational(okMsg);
          return;
        }
      }
      shareContentUniversal({
        title: header,
        text: fullDedicationText,
        url: shareUrl
      });
      const okMsg = recipientName
        ? `Dedicatoria para ${recipientName} lista para enviar.`
        : 'Dedicatoria lista para compartir.';
      pushAtlasVoiceTurn('atlas', okMsg);
      showAtlasVoiceBanner(`🎁 ${okMsg}`, undefined, 5000);
      void speakAtlasConversational(okMsg);
      return;
    }

    if (/\b(guard\w*|me encanta|me gusta|favorito|favoritos|agendar)\b/.test(low)) {
      if (quickSaveItem) {
        if (!isAtlasQuickSaved(quickSaveItem)) toggleAtlasQuickSave(quickSaveItem);
        recordDjTrackFeedback(quickSaveItem.title, 'engage');
        sendAtlasVectorFeedback(quickSaveItem.videoId, 'like');
        const msg = 'Guardado en tus favoritos.';
        pushAtlasVoiceTurn('atlas', msg);
        showAtlasVoiceBanner(`❤️ ${msg}`, undefined, 3200);
        void speakPiperHostLine(msg, true);
      }
      return;
    }
    if (/\b(compart\w*|mand[ae]\w*|envi[ae]\w*|whatsapp)\b/.test(low)) {
      const sig = useSignalStore.getState().activeSignal;
      const curVid =
        String(
          quickSaveItem?.videoId ||
            usePlayerStore.getState().currentBlock?.contentItem?.providerId ||
            usePlayerStore.getState().currentBlock?.contentItem?.id ||
            ''
        ).trim();
      let shareUrl =
        typeof window !== 'undefined' ? window.location.href : 'https://youapptv.com';
      if (sig && Array.isArray(sig.schedule) && sig.schedule.length > 0) {
        // Poner el video actual primero en la señal compartida para que WhatsApp muestre SU imagen
        const reorderedSchedule = curVid
          ? [
              ...sig.schedule.filter(
                (b) => (b?.contentItem?.providerId || b?.contentItem?.id) === curVid
              ),
              ...sig.schedule.filter(
                (b) => (b?.contentItem?.providerId || b?.contentItem?.id) !== curVid
              )
            ]
          : sig.schedule;
        shareUrl = buildShareableSignalUrl({
          id: sig.id,
          name: sig.name,
          schedule: reorderedSchedule,
          bgMood: (sig as any).bgMood,
          bgVolume: (sig as any).bgVolume,
          bgVideoId: (sig as any).bgVideoId
        });
      } else if (/^[A-Za-z0-9_-]{11}$/.test(curVid)) {
        shareUrl = `https://youapptv.com/?v=${encodeURIComponent(curVid)}`;
      }
      const title = sig?.name || quickSaveItem?.title || 'YOUAPP TV';
      const subtitle = quickSaveItem?.title && quickSaveItem.title !== title ? ` — ${quickSaveItem.title}` : '';
      const shareText = `📡 Te tiro una onda de mi señal: ${title}${subtitle}\n${shareUrl}`;
      const spokenRecipient = extractRecipientFromShareSpeech(clean);
      if (spokenRecipient) {
        await hydrateQuickContactsFromCloud();
        const contact = findQuickContactByName(spokenRecipient);
        if (contact) {
          const msg = `Abriendo WhatsApp de ${contact.name}.`;
          pushAtlasVoiceTurn('atlas', msg);
          showAtlasVoiceBanner(`💬 ${msg}`, undefined, 3500);
          void speakPiperHostLine(msg, true);
          const waUrl = buildWhatsAppDirectUrl(contact.phone, shareText);
          const popup = window.open(waUrl, '_blank', 'noopener,noreferrer');
          if (!popup) window.location.href = waUrl;
          return;
        }
        const askMsg = `No tengo el WhatsApp de ${spokenRecipient}. Cargalo una vez y lo abro directo.`;
        pushAtlasVoiceTurn('atlas', askMsg);
        showAtlasVoiceBanner(`📱 ${askMsg}`, undefined, 4500);
        void speakPiperHostLine(askMsg, true);
        setQuickContactPrompt({ name: spokenRecipient, shareText });
        return;
      }
      showAtlasVoiceBanner('↗ Abriendo compartir…', undefined, 2500);
      void shareContentUniversal({
        title,
        text: `📡 ${title}${subtitle}`,
        url: shareUrl,
        thumbnailUrl: quickSaveItem?.thumbnailUrl || undefined
      });
      return;
    }

    // 0. NOTICIERO GEO-LOCALIZADO (0 IA): "resumen de noticias", "ultimas noticias", "noticiero", "noticias de hoy"
    const mentionsForeignCountry =
      /\b(colombia|mexico|espana|chile|uruguay|peru|brasil|estados unidos|eeuu|usa|venezuela|ecuador|bolivia|paraguay)\b/.test(
        low
      );
    const wantsLocalNews =
      !mentionsForeignCountry &&
      (/\b(resumen de noticias|ultimas noticias|noticias de hoy|noticiero|informativo|actualidad)\b/.test(
        low
      ) ||
        /^(hola\s+atlas\s+|atlas\s+)?(armame|haceme|hazme|poneme|ponme|tirame|dame|quiero)?\s*(una\s+)?(nueva\s+)?(onda\s+de\s+|senal\s+de\s+)?noticias(\s+de\s+hoy|\s+ahora|\s+ya)?$/.test(
          low
        ));

    if (wantsLocalNews) {
      const country = getActiveCountryProfile();
      const countryName = country?.name || 'Argentina';
      const countryCode = country?.code || 'AR';
      setAtlasCmdBusy(true);
      showAtlasVoiceBanner(`📰 Armando últimas noticias de ${countryName}…`, undefined, 0);
      try {
        const curated = await buildCuratedNewsSignal({
          countryCode,
          countryName,
          countryKeywords: country?.newsKeywords,
          section: 'all',
          targetCount: 12
        });
        let finalNewsSignal = curated?.signal || null;
        if (!finalNewsSignal) {
          const draftNews = await buildAtlasDraftSignal({
            topic: `ultimas noticias ${countryName} hoy`,
            style: 'noticias',
            count: 14,
            bypassCache: true
          });
          if (draftNews?.videos?.length) {
            const seenToday = getSeenNewsIdsToday();
            const freshPool = draftNews.videos.filter((v) => v.videoId && !seenToday.has(v.videoId));
            const chosen = (freshPool.length >= 4 ? freshPool : draftNews.videos).slice(0, 12);
            recordSeenNewsIdsToday(chosen.map((v) => v.videoId));
            finalNewsSignal = convertAtlasDraftToCustomSignal(
              { ...draftNews, videos: chosen },
              `📰 Últimas Noticias · ${countryName}`,
              {
                subtitle: `Resumen de noticias de HOY en ${countryName}`,
                visibility: 'public',
                autoRefreshLive: true
              }
            );
          }
        }
        if (finalNewsSignal && finalNewsSignal.schedule?.length) {
          activateVoiceWaveSignal(finalNewsSignal);
          const okMsg = `Últimas noticias de ${countryName} al aire (${finalNewsSignal.schedule.length} bloques).`;
          pushAtlasVoiceTurn('atlas', okMsg);
          showAtlasVoiceBanner(`📰 ${okMsg}`, undefined, 5000);
          void speakPiperHostLine(
            curated?.curatorIntro || `Te armé las últimas noticias de hoy en ${countryName}. Ya están al aire.`,
            true
          );
          return;
        }
      } catch {
        // continuar al fallback general si algo falla
      } finally {
        setAtlasCmdBusy(false);
      }
    }

    // 0B. ENRUTADOR SEMÁNTICO UNIFICADO V2 (Saltos Inteligentes + Sub-bóvedas exactas + DJ Puente, 0 IA)
    const unifiedPlayerRoute = resolveAtlasUnifiedRoute(clean, {
      context: 'player',
      currentTrackTitle:
        quickSaveItem?.title || usePlayerStore.getState().currentBlock?.contentItem?.title
    });
    if (unifiedPlayerRoute.kind === 'smart_jump') {
      if (unifiedPlayerRoute.jump.kind === 'story') {
        showAtlasVoiceBanner('🎙️ Antonia te cuenta la historia de este tema…', undefined, 3200);
        triggerLiveAvatarSummary();
        return;
      }
      setAtlasCmdBusy(true);
      showAtlasVoiceBanner('🧠 ATLAS preparando salto inteligente…', undefined, 0);
      try {
        const jumpRes = await executeAtlasSmartJump(unifiedPlayerRoute.jump, 12);
        if (jumpRes && jumpRes.signal.schedule.length > 0) {
          activateVoiceWaveSignal(jumpRes.signal);
          const okMsg = `${jumpRes.bannerLabel} al aire (${jumpRes.signal.schedule.length} temas).`;
          pushAtlasVoiceTurn('atlas', okMsg);
          showAtlasVoiceBanner(`✨ ${okMsg}`, undefined, 4500);
          void speakPiperHostLine(jumpRes.spokenReply, true);
          return;
        }
      } catch {
        // continuar al fallback si falló la consulta
      } finally {
        setAtlasCmdBusy(false);
      }
    }
    if (unifiedPlayerRoute.kind === 'dj_bridge') {
      setAtlasCmdBusy(true);
      showAtlasVoiceBanner('🎛️ Armando Onda DJ · Puente de Generaciones y Países…', undefined, 0);
      try {
        const djRes = await buildGenerationalBridgeDjSignal(12);
        if (djRes && djRes.signal.schedule.length > 0) {
          activateVoiceWaveSignal(djRes.signal);
          const okMsg = `Nueva onda «${djRes.signal.name}» al aire (${djRes.signal.schedule.length} temas).`;
          pushAtlasVoiceTurn('atlas', okMsg);
          showAtlasVoiceBanner(`🎛️ ${okMsg}`, undefined, 4500);
          void speakPiperHostLine('Arranca tu nueva Onda Puente de Generaciones y Países.', true);
          return;
        }
      } catch {
        // continuar al fallback
      } finally {
        setAtlasCmdBusy(false);
      }
    }
    if (unifiedPlayerRoute.kind === 'exact_vault') {
      setAtlasCmdBusy(true);
      showAtlasVoiceBanner(`💎 Armando nueva onda «${unifiedPlayerRoute.vault.label}»…`, undefined, 0);
      try {
        const vaultSignal = await buildCuratedVaultSignal(unifiedPlayerRoute.vault);
        if (vaultSignal && vaultSignal.schedule?.length) {
          activateVoiceWaveSignal(vaultSignal);
          const okMsg = `Nueva onda «${vaultSignal.name}» al aire (${vaultSignal.schedule.length} bloques · 0 repeticiones).`;
          pushAtlasVoiceTurn('atlas', okMsg);
          showAtlasVoiceBanner(`💎 ${okMsg}`, undefined, 4500);
          void speakPiperHostLine(`Te armé una nueva onda de ${vaultSignal.name}. Ya está al aire en tu señal.`, true);
          return;
        }
      } catch {
        // continuar al fallback
      } finally {
        setAtlasCmdBusy(false);
      }
    }

    if (unifiedPlayerRoute.kind === 'genre_vault') {
      setAtlasCmdBusy(true);
      showAtlasVoiceBanner(`💎 Abriendo tu onda curada de ${unifiedPlayerRoute.label}…`, undefined, 0);
      try {
        const gemRes = await buildExquisiteHiddenGemsSignal(12, unifiedPlayerRoute.theme);
        if (gemRes && gemRes.signal?.schedule?.length) {
          activateVoiceWaveSignal(gemRes.signal);
          const okMsg = `Nueva onda de ${unifiedPlayerRoute.label} al aire (${gemRes.signal.schedule.length} temas).`;
          pushAtlasVoiceTurn('atlas', okMsg);
          showAtlasVoiceBanner(`💎 ${okMsg}`, undefined, 4500);
          void speakPiperHostLine(`Te armé una nueva onda de ${unifiedPlayerRoute.label}. Ya está al aire.`, true);
          return;
        }
      } catch {
        // continuar al fallback
      } finally {
        setAtlasCmdBusy(false);
      }
    }

    const directVaultCandidate = matchVaultFromSpokenText(
      clean
        .replace(/^(hola\s+atlas[,.\s]*|atlas[,.\s]*|che\s+atlas[,.\s]*)/i, '')
        .replace(
          /^(armame|arm[aá]|armar|haceme|hac[eé]|hacer|creame|cre[aá]|crear|generame|gener[aá]|lanzame|lanz[aá]|tirame|tir[aá]|poneme|pon[eé]|poner|quiero|dame|abrime|abri|abrir)\s+/i,
          ''
        )
        .replace(
          /^(una?\s+)?(nueva\s+|nuevo\s+)?(se[ñn]al|onda|canal|radio|lista|b[oó]veda)(\s+nueva|\s+nuevo)?\s*/i,
          ''
        )
        .replace(/^(de|con|sobre)\s+/i, '')
        .replace(/\s+(por favor|ahora|ya)$/i, '')
        .trim()
    );

    // Solo sumar 1 video a la onda actual si dijo explícitamente "agregame / sumame / meteme";
    // si dijo un artista, canción o tema directo (ej. "Fito Páez", "rap urbano", "Despacito"), armar onda nueva de 12 temas igual que en Inicio.
    const wantsOnlyAppendOne =
      /\b(agregame|agrega|agregar|sumame|suma|sumar|anadime|anadi|anadir|meteme|mete|meter)\b/i.test(low) &&
      !/\b(nueva\s+(onda|senal)|armame|haceme|tirame|creame)\b/i.test(low);

    const wantsNewSignal =
      !wantsOnlyAppendOne &&
      (unifiedPlayerRoute.kind === 'direct_topic' ||
        Boolean(directVaultCandidate) ||
        /\b(armame|arma|armar|arme|haceme|hace|hacer|hazme|haz|creame|crea|crear|generame|genera|lanzame|lanza|tirame|tira|traeme|trae|poneme|ponme|pone|poner|quiero|dame)\s+(una\s+)?(nueva\s+|nuevo\s+)?(senal|ondas?|onde|canal|radio|lista)(\s+nueva|\s+nuevo)?\b/i.test(
          low
        ) ||
        /\b(nueva\s+(senal|ondas?|onde|radio|lista)|nuevo\s+canal|(senal|ondas?|onde|radio|lista)\s+nueva|canal\s+nuevo)\b/i.test(
          low
        ) ||
        /^(una\s+)?(onda|onde)\s+(de|con|sobre)\s+[a-z0-9]{2,}/i.test(low) ||
        /\b(armame|haceme|hazme|creame|tirame|poneme|ponme|dame|quiero)?\s*(una\s+)?nueva\s+(de|con|sobre)\s+[a-z0-9]{2,}/i.test(
          low
        ));

    if (wantsNewSignal) {
      if (directVaultCandidate) {
        setAtlasCmdBusy(true);
        showAtlasVoiceBanner(`💎 Armando nueva onda «${directVaultCandidate.label}»…`, undefined, 0);
        try {
          const vaultSignal = await buildCuratedVaultSignal(directVaultCandidate);
          if (!vaultSignal || !vaultSignal.schedule?.length) {
            const msg = `No pude abrir ${directVaultCandidate.label} en este momento.`;
            pushAtlasVoiceTurn('atlas', msg);
            showAtlasVoiceBanner(`⚠️ ${msg}`, undefined, 4000);
            void speakPiperHostLine(msg, true);
            return;
          }
          activateVoiceWaveSignal(vaultSignal);
          const okMsg = `Nueva onda «${vaultSignal.name}» al aire (${vaultSignal.schedule.length} bloques · 0 repeticiones).`;
          pushAtlasVoiceTurn('atlas', okMsg);
          showAtlasVoiceBanner(`💎 ${okMsg}`, undefined, 5000);
          void speakPiperHostLine(`Te armé una nueva onda de ${vaultSignal.name}. Ya está al aire en tu señal.`, true);
        } catch {
          showAtlasVoiceBanner('No pude abrir esa bóveda ahora.', undefined, 3500);
        } finally {
          setAtlasCmdBusy(false);
        }
        return;
      }
      const rawNewTopic = clean
        .replace(/^(hola\s+atlas[,.\s]*|atlas[,.\s]*|che\s+atlas[,.\s]*)/i, '')
        .replace(
          /^(armame|arm[aá]|armar|arme|haceme|hac[eé]|hacer|hazme|haz|creame|cre[aá]|crear|generame|gener[aá]|lanzame|lanz[aá]|tirame|tir[aá]|traeme|trae|poneme|ponme|pon[eé]|poner|quiero|dame)\s+/i,
          ''
        )
        .replace(
          /^(una?\s+)?(nueva\s+|nuevo\s+)?(se[ñn]al|ondas?|onde|canal|radio|lista)(\s+nueva|\s+nuevo)?\s*/i,
          ''
        )
        .replace(/^(una?\s+)?(nueva|nuevo)\s+/i, '')
        .replace(/^(de|con|sobre|tipo|estilo)\s+/i, '')
        .replace(/\s+(por favor|ahora|ya)$/i, '')
        .trim();

      if (rawNewTopic.length < 2) {
        const askTopicMsg = 'Decime de qué artista o tema querés que te arme una onda.';
        pushAtlasVoiceTurn('atlas', askTopicMsg);
        showAtlasVoiceBanner(`📡 ${askTopicMsg}`, undefined, 4500);
        void speakPiperHostLine(askTopicMsg, true);
        return;
      }

      const normalizedTopic = rawNewTopic
        .replace(/^los\s+rolling\s+stones?$/i, 'Rolling Stones')
        .replace(/^the\s+rolling\s+stones?$/i, 'Rolling Stones')
        .replace(/^rolling\s+stone$/i, 'Rolling Stones')
        .replace(/^los\s+beatles?$/i, 'The Beatles')
        .replace(/^los\s+doors$/i, 'The Doors')
        .replace(/^los\s+ramones$/i, 'Ramones')
        .replace(/^los\s+pink\s+floyd$/i, 'Pink Floyd')
        .trim();

      const newStyle: 'noticias' | 'documental' | 'pelicula' | 'musica' | 'general' =
        /\b(pelicula|peliculas|cine|film|films)\b/.test(low)
          ? 'pelicula'
          : /\b(documental|documentales|historia|universo|ciencia|patagonia)\b/.test(low)
            ? 'documental'
            : /\b(noticia|noticias|actualidad)\b/.test(low)
              ? 'noticias'
              : /\b(podcast|podcasts|entrevista|entrevistas|charla|charlas)\b/.test(low)
                ? 'general'
                : 'musica';

      setAtlasCmdBusy(true);
      showAtlasVoiceBanner(`📡 Armando nueva onda de «${normalizedTopic}»…`, undefined, 0);
      try {
        await syncTodayServedMusicFromCloud().catch(() => undefined);
        const served3d = getTodayServedMusicState();
        const draft = await buildAtlasDraftSignal({
          topic: normalizedTopic,
          style: newStyle,
          count: 12,
          bypassCache: true
        });
        const mergedVideos: any[] = [];
        const seenIdsInDraft = new Set<string>();
        const seenKeysInDraft = new Set<string>();
        const tryPushUnique = (v: any, allowSeen3d: boolean) => {
          const vid = String(v?.videoId || '').trim();
          if (!/^[A-Za-z0-9_-]{11}$/.test(vid) || seenIdsInDraft.has(vid)) return false;
          if (!allowSeen3d && isTrackServedToday(vid, v?.title, served3d)) return false;
          const keys = extractDailyTrackKeys(v?.title);
          if (keys.some((k) => seenKeysInDraft.has(k))) return false;
          seenIdsInDraft.add(vid);
          for (const k of keys) seenKeysInDraft.add(k);
          mergedVideos.push(v);
          return true;
        };
        for (const v of Array.isArray(draft?.videos) ? draft.videos : []) {
          tryPushUnique(v, false);
        }

        // Garantizar 12 bloques reales finales: juntar hasta 18 candidatos limpios (por si convertAtlasDraftToCustomSignal filtra entrevistas/versiones casi idénticas) y recortar a 12 exactos.
        const TARGET_CANDIDATES = 18;
        const overflowCandidates: any[] = [];
        if (mergedVideos.length < TARGET_CANDIDATES) {
          const coreWords = normalizedTopic
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9\s]/g, ' ')
            .split(/\s+/)
            .filter((w) => w.length >= 3 && !/^(los|las|the|del|con|para|una|uno)$/.test(w));
          const anchor = [...coreWords].sort((a, b) => b.length - a.length)[0] || '';
          const base = String(supabaseUrl || '').trim().replace(/\/+$/, '');
          if (anchor && base && supabaseAnonKey) {
            try {
              const enc = encodeURIComponent(anchor);
              const idxRes = await fetch(
                `${base}/rest/v1/youapp_index?select=video_id,provider_content_id,title,creator_name,thumbnail_url,duration_seconds,views,published_at,tags&provider=eq.youtube&embeddable=eq.true&or=(title.ilike.*${enc}*,creator_name.ilike.*${enc}*)&order=views.desc.nullslast&limit=80`,
                {
                  headers: {
                    apikey: supabaseAnonKey,
                    Authorization: `Bearer ${supabaseAnonKey}`,
                    Accept: 'application/json'
                  },
                  signal: AbortSignal.timeout(3500)
                }
              );
              if (idxRes.ok) {
                const idxRows: any[] = await idxRes.json().catch(() => []);
                const shuffledIdx = [...(Array.isArray(idxRows) ? idxRows : [])].sort(
                  () => Math.random() - 0.5
                );
                for (const r of shuffledIdx) {
                  if (mergedVideos.length >= TARGET_CANDIDATES) break;
                  const vid = String(r?.provider_content_id || r?.video_id || '').trim();
                  if (!/^[A-Za-z0-9_-]{11}$/.test(vid)) continue;
                  const tags: string[] = Array.isArray(r?.tags) ? r.tags : [];
                  if (tags.includes('yt-unplayable') || tags.includes('gemini-rechazado-v1')) continue;
                  const hay = `${r?.title || ''} ${r?.creator_name || ''}`
                    .toLowerCase()
                    .normalize('NFD')
                    .replace(/[\u0300-\u036f]/g, '');
                  if (!coreWords.every((w) => hay.includes(w.replace(/s$/, '')))) continue;
                  const cand = {
                    videoId: vid,
                    provider: 'youtube',
                    title: String(r.title || normalizedTopic),
                    channelName: String(r.creator_name || normalizedTopic),
                    thumbnailUrl: String(r.thumbnail_url || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`),
                    durationSec: Number(r.duration_seconds) > 0 ? Number(r.duration_seconds) : 240,
                    viewsCount: Number(r.views) > 0 ? Number(r.views) : undefined,
                    role: 'main'
                  };
                  if (!tryPushUnique(cand, false)) overflowCandidates.push(cand);
                }
              }
            } catch {
              // continuar al proxy YouTube
            }
          }
        }

        if (mergedVideos.length < TARGET_CANDIDATES) {
          const [ytPrimary, ytSecondary] = await Promise.all([
            searchYouTubeVideos(
              newStyle === 'musica' ? `${normalizedTopic} canciones oficial` : normalizedTopic,
              24,
              { gl: 'AR' }
            ).catch(() => []),
            newStyle === 'musica'
              ? searchYouTubeVideos(`${normalizedTopic} en vivo grandes exitos`, 24, { gl: 'AR' }).catch(() => [])
              : Promise.resolve([])
          ]);
          const ytHits = [...ytPrimary, ...ytSecondary];
          for (const h of ytHits) {
            if (mergedVideos.length >= TARGET_CANDIDATES) break;
            const vid = String(h?.videoId || '').trim();
            if (!/^[A-Za-z0-9_-]{11}$/.test(vid)) continue;
            const cand = {
              videoId: vid,
              provider: 'youtube',
              title: h.title || normalizedTopic,
              channelName: h.channelTitle || normalizedTopic,
              thumbnailUrl: h.thumbnail || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
              durationSec: 240,
              role: 'main'
            };
            if (!tryPushUnique(cand, false)) overflowCandidates.push(cand);
          }
        }

        // Solo si el artista tiene < 18 candidatos sin escuchar en 3 días, completar sin duplicar canciones en la misma onda
        if (mergedVideos.length < TARGET_CANDIDATES) {
          for (const cand of [...(Array.isArray(draft?.videos) ? draft.videos : []), ...overflowCandidates]) {
            if (mergedVideos.length >= TARGET_CANDIDATES) break;
            tryPushUnique(cand, true);
          }
        }

        // Si pidió una canción puntual (ej. "Despacito") y tras dedupe quedaron < 12 videos únicos,
        // conservar el tema pedido en el puesto #1 y completar hasta 12 con la Onda Puente de Generaciones y Países
        if (mergedVideos.length > 0 && mergedVideos.length < 12 && (newStyle === 'musica' || newStyle === 'general')) {
          const bridgeFill = await buildGenerationalBridgeDjSignal(12).catch(() => null);
          const bridgeBlocks = bridgeFill?.signal?.schedule || [];
          for (const blk of bridgeBlocks) {
            if (mergedVideos.length >= 12) break;
            const ci: any = blk?.contentItem;
            const vid = String(ci?.providerId || ci?.id || '').trim();
            if (!/^[A-Za-z0-9_-]{11}$/.test(vid)) continue;
            tryPushUnique(
              {
                videoId: vid,
                provider: 'youtube',
                title: String(ci?.title || '').trim(),
                channelName: String(ci?.channelTitle || ci?.channelName || 'ATLAS DJ'),
                thumbnailUrl: ci?.thumbnailUrl || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
                durationSec: Number(ci?.durationSec || 240),
                djReason: ci?.djReason,
                role: 'main'
              },
              true
            );
          }
        }

        if (mergedVideos.length === 0) {
          const msg = `No llegué a encontrar «${normalizedTopic}». ¿Me lo repetís o querés que te recomiende música?`;
          pushAtlasVoiceTurn('atlas', msg);
          showAtlasVoiceBanner(`🎙️ ${msg}`, undefined, 5500);
          await speakPiperHostLine(msg, true);
          window.setTimeout(() => {
            if (!atlasCmdListening) {
              handleAtlasVoiceToggle();
            }
          }, 380);
          return;
        }
        const effectiveDraft = draft
          ? { ...draft, videos: mergedVideos.slice(0, TARGET_CANDIDATES) }
          : ({
              id: `atlas-voice-wave-${Date.now().toString(36)}`,
              title: normalizedTopic,
              subtitle: `Onda de ${normalizedTopic} · 12 temas`,
              style: newStyle,
              videos: mergedVideos.slice(0, TARGET_CANDIDATES)
            } as any);
        const rawSignalFull = convertAtlasDraftToCustomSignal(
          effectiveDraft,
          effectiveDraft.title || normalizedTopic
        );
        const rawSignal = {
          ...rawSignalFull,
          schedule: (rawSignalFull.schedule || []).slice(0, 12)
        };
        recordTodayServedTracks(
          rawSignal.schedule.map((b) => ({
            videoId: String(b.contentItem?.providerId || b.contentItem?.id || ''),
            title: String(b.contentItem?.title || '')
          }))
        );
        const finalSchedule =
          newStyle === 'musica'
            ? await interleaveRepeaterPodcasts12x1(rawSignal.schedule || [], {
                signalName: rawSignal.name,
                prompt: rawNewTopic
              })
            : rawSignal.schedule || [];
        const newSignal = {
          ...rawSignal,
          schedule: finalSchedule
        };
        activateVoiceWaveSignal(newSignal);
        const okMsg = `Nueva onda «${newSignal.name}» al aire en tu señal (${newSignal.schedule.length} bloques).`;
        pushAtlasVoiceTurn('atlas', okMsg);
        showAtlasVoiceBanner(`📡 ${okMsg}`, undefined, 5000);
        void speakPiperHostLine(`Te armé una nueva onda de ${newSignal.name}. Ya está al aire en tu señal.`, true);
      } catch {
        showAtlasVoiceBanner('No pude armar la nueva señal en este momento.', undefined, 3500);
      } finally {
        setAtlasCmdBusy(false);
      }
      return;
    }

    const playNow = /\b(ahora|ya|en este momento|reproduci ya)\b/.test(low);
    const hasFreeMoodOrContextCue =
      /\b(quien|que es|de que trata|de que ano|de que pais|contame|explicame|recomendame|parecido a|otro parecido|hola|como estas|para un dia|esa banda|ese musico|ese cantante|tuve un dia|estoy|necesito|vienen amigos|asado|laburo|trabaj|estudi|concentr|lluvia|llueve|mate|cafe|noche|madrugada|tranqui|relaj|abrace|abrazar|melancol|triste|cansad|feliz|fiesta|energia|vibra|animo|dormir|manejar|ruta|quiero algo|poneme algo)\b|[?¿]/i.test(
        low
      );
    const isDirectAddShortTrack =
      words.length <= 5 &&
      /^(agregame|agrega|agregar|sumame|suma|sumar|meteme|mete|añadime|anadime)\s+/i.test(low);
    const isConversational =
      hasFreeMoodOrContextCue || (!isDirectAddShortTrack && words.length >= 6);

    let aiTopic = '';
    let aiStyle: 'noticias' | 'documental' | 'pelicula' | 'musica' | 'general' | null = null;
    if (isConversational && supabaseUrl) {
      setAtlasCmdBusy(true);
      showAtlasVoiceBanner('📡 Consultando a ATLAS…', undefined, 0);
      try {
        const base = String(supabaseUrl).trim().replace(/\/+$/, '');
        const aiRes = await fetch(`${base}/functions/v1/lecturas-rss?mode=atlas-chat`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(supabaseAnonKey ? { apikey: supabaseAnonKey } : {})
          },
          body: JSON.stringify({
            prompt: clean,
            userName: loadPiperProfileConfig().userName || '',
            currentVideoTitle: quickSaveItem?.title || '',
            context: 'player',
            history: getAtlasVoiceMemory(),
            contactNames: savedNames,
            personalRules: [
              ...loadAtlasPersonalRules(),
              'REGLA ESTRICTA DE PRIVACIDAD: NUNCA menciones cantidades internas de videos, canciones, películas ni el tamaño de las bóvedas o del catálogo de YOUAPP. Respondé en español rioplatense cálido y natural, en 1 o 2 frases breves como una conversación real.'
            ],
            localHour: new Date().getHours(),
            screenState: (() => {
              const liveCtx = getAtlasVoiceContext();
              const curSig = useSignalStore.getState().activeSignal;
              return {
                activeSignalName: curSig?.name || liveCtx.activeSignalName || undefined,
                yesterdaySignalName: getYesterdayAtlasSignal()?.entry?.name || undefined,
                previousSignalName: getPreviousAtlasSignal(curSig?.id, curSig?.name)?.name || undefined,
                activeTrackTitle: quickSaveItem?.title || liveCtx.activeTrackTitle || undefined,
                activeArtist:
                  extractArtistFromMediaTitle(quickSaveItem?.title, quickSaveItem?.channelName) ||
                  liveCtx.activeArtist ||
                  undefined,
                previousTrackTitle: liveCtx.previousTrackTitle || undefined,
                previousArtist: liveCtx.previousArtist || undefined,
                upcomingTracks: liveCtx.upcomingTitles.slice(0, 5),
                lastOrder: liveCtx.lastOrder || undefined
              };
            })()
          }),
          signal: AbortSignal.timeout(10500)
        });
        const aiJson = (await aiRes.json().catch(() => null)) as {
          ok?: boolean;
          reply?: string;
          action?: string;
          topic?: string;
          theme?: string;
          minutes?: number;
          recipient?: string;
          command?: string;
          style?: 'noticias' | 'documental' | 'pelicula' | 'musica' | 'general';
          momento?: string;
          mood?: string;
          textura?: string;
          energia?: number;
          ascendingEnergy?: boolean;
        } | null;
        if (aiRes.ok && aiJson?.ok && aiJson.reply) {
          pushAtlasVoiceTurn('atlas', aiJson.reply);
          showAtlasVoiceBanner(`📡 ${aiJson.reply}`, undefined, 6500);
          const spokenPromise = speakAtlasConversational(aiJson.reply);
          if (aiJson.action === 'mood_18d') {
            const aiMoodIntent = buildMood18dIntentFromAi({
              topic: aiJson.topic,
              reply: aiJson.reply,
              momento: aiJson.momento,
              mood: aiJson.mood,
              textura: aiJson.textura,
              energia: aiJson.energia,
              ascendingEnergy: aiJson.ascendingEnergy
            });
            const moodSig = await buildAtlasMood18dSignal(aiMoodIntent, 12).catch(() => null);
            if (moodSig && moodSig.schedule?.length) {
              activateVoiceWaveSignal(moodSig);
              showAtlasVoiceBanner(`✨ ${aiMoodIntent.title} al aire`, undefined, 5000);
              setAtlasCmdBusy(false);
              return;
            }
          }
          if (aiJson.action === 'sleep_timer' && aiJson.minutes && aiJson.minutes > 0) {
            if (sleepTimerRef.current) window.clearTimeout(sleepTimerRef.current);
            sleepTimerRef.current = window.setTimeout(() => {
              postYtCommand('pauseVideo');
              usePlayerStore.getState().setIsPlaying(false);
              showAtlasVoiceBanner('🌙 Apagado automático completado', undefined, 5000);
              sleepTimerRef.current = null;
            }, aiJson.minutes * 60 * 1000);
            setAtlasCmdBusy(false);
            return;
          }
          if (aiJson.action === 'gems') {
            const res = await buildExquisiteHiddenGemsSignal(12, aiJson.theme || aiJson.topic || undefined);
            if (res?.signal) useSignalStore.getState().setSignal(res.signal);
            setAtlasCmdBusy(false);
            return;
          }
          if (aiJson.action === 'control' && aiJson.command) {
            if (aiJson.command === 'next') useSignalStore.getState().next();
            else if (aiJson.command === 'prev') useSignalStore.getState().previous();
            else if (aiJson.command === 'pause') {
              postYtCommand('pauseVideo');
              usePlayerStore.getState().setIsPlaying(false);
            } else if (aiJson.command === 'play') {
              postYtCommand('playVideo');
              usePlayerStore.getState().setIsPlaying(true);
            } else if (aiJson.command === 'repeat') {
              postYtCommand('seekTo', [0, true]);
              postYtCommand('playVideo');
            }
            setAtlasCmdBusy(false);
            return;
          }
          if (aiJson.action === 'chat' || !aiJson.topic) {
            setAtlasCmdBusy(false);
            if (shouldAutoFollowUpAfterReply(aiJson.reply)) {
              await spokenPromise;
              window.setTimeout(() => {
                if (!atlasCmdListening) {
                  handleAtlasVoiceToggle();
                }
              }, 380);
            }
            return;
          }
          aiTopic = aiJson.topic;
          if (aiJson.style) aiStyle = aiJson.style;
        }
      } catch {
        // fallback al router local ATLAS
      } finally {
        setAtlasCmdBusy(false);
      }
    }

    // Fallback instantáneo 18D (0 ms, sin depender de IA) si la frase describe un clima o momento
    if (!aiTopic) {
      const localMood18d = detectAtlasMood18dIntent(clean);
      if (localMood18d) {
        setAtlasCmdBusy(true);
        showAtlasVoiceBanner(`✨ Armando «${localMood18d.title}»…`, undefined, 0);
        try {
          const moodSig = await buildAtlasMood18dSignal(localMood18d, 12).catch(() => null);
          if (moodSig && moodSig.schedule?.length) {
            activateVoiceWaveSignal(moodSig);
            pushAtlasVoiceTurn('atlas', localMood18d.spokenIntro);
            showAtlasVoiceBanner(`✨ ${localMood18d.title} al aire`, undefined, 5000);
            void speakAtlasConversational(localMood18d.spokenIntro);
            return;
          }
        } finally {
          setAtlasCmdBusy(false);
        }
      }
    }

    const topic = clean
      .replace(/^(hola\s+atlas[,.\s]*|atlas[,.\s]*|che\s+atlas[,.\s]*)/i, '')
      .replace(
        /^(agregame|agrega|agregar|sumame|suma|sumar|poneme|pone|poner|meteme|mete|añadime|anadime|quiero escuchar|quiero ver|buscame|busca|dame)\s+/i,
        ''
      )
      .replace(
        /^((un|una|unos|unas|dos|tres)\s+)?(temas?|canci[oó]n(?:es)?|algo|videos?|documental(?:es)?|pel[ií]culas?|m[uú]sica)\s+(de\s+)?/i,
        ''
      )
      .replace(/^(a|de|del|la|el)\s+/i, '')
      .replace(/\s+(ahora|ya|a la se[ñn]al|a mi se[ñn]al|a la lista|por favor)$/i, '')
      .trim();

    const finalTopic = aiTopic || (topic.length >= 2 ? topic : clean);
    const style: 'noticias' | 'documental' | 'pelicula' | 'musica' | 'general' =
      aiStyle ||
      (/\b(pelicula|cine|film)\b/.test(low)
        ? 'pelicula'
        : /\b(documental|historia|universo|ciencia|patagonia)\b/.test(low)
          ? 'documental'
          : /\b(noticia|noticias|actualidad)\b/.test(low)
            ? 'noticias'
            : 'musica');

    setAtlasCmdBusy(true);
    showAtlasVoiceBanner(`📡 Buscando «${finalTopic}»…`, undefined, 0);
    try {
      const sigState = useSignalStore.getState();
      const existingIds = new Set(
        (sigState.activeSignal?.schedule || []).map(
          (b) => b.contentItem?.providerId || b.contentItem?.id || ''
        )
      );

      let picked: {
        videoId: string;
        title: string;
        channelTitle: string;
        thumbnailUrl: string;
        durationSec: number;
        viewCount?: number;
        publishedAt?: string;
      } | null = null;

      // 0. Paso 1: Coincidencia EXACTA en nuestra base curada de 1,5M videos (`youapp_index`, ~0.2s, 0 cuota YouTube)
      try {
        const normWords = (s: string) =>
          String(s || '')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9\s]/g, ' ')
            .split(/\s+/)
            .filter((w) => w.length >= 3 && !/^(tema|cancion|video|oficial|para|con|una|uno|las|los|del|que|por|algo)$/.test(w));
        const reqWords = normWords(finalTopic);
        const anchorWord = [...reqWords].sort((a, b) => b.length - a.length)[0] || '';
        const base = String(supabaseUrl || '').trim().replace(/\/+$/, '');
        if (anchorWord && base && supabaseAnonKey) {
          const enc = encodeURIComponent(anchorWord);
          const idxRes = await fetch(
            `${base}/rest/v1/youapp_index?select=video_id,title,creator_name,thumbnail_url,duration_seconds,views,published_at,tags&provider=eq.youtube&embeddable=eq.true&or=(title.ilike.*${enc}*,creator_name.ilike.*${enc}*)&order=views.desc.nullslast&limit=30`,
            {
              headers: {
                apikey: supabaseAnonKey,
                Authorization: `Bearer ${supabaseAnonKey}`,
                Accept: 'application/json'
              },
              signal: AbortSignal.timeout(2200)
            }
          );
          if (idxRes.ok) {
            const idxRows: any[] = await idxRes.json();
            const exactMatches = (Array.isArray(idxRows) ? idxRows : []).filter((r) => {
              const vid = String(r?.video_id || '').trim();
              if (!/^[a-zA-Z0-9_-]{11}$/.test(vid) || existingIds.has(vid)) return false;
              const tags: string[] = Array.isArray(r?.tags) ? r.tags : [];
              if (tags.includes('yt-unplayable') || tags.includes('gemini-rechazado-v1')) return false;
              const hay = `${r?.title || ''} ${r?.creator_name || ''}`
                .toLowerCase()
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '');
              return reqWords.every((w) => hay.includes(w));
            });
            exactMatches.sort((a, b) => {
              const tagsA: string[] = Array.isArray(a?.tags) ? a.tags : [];
              const tagsB: string[] = Array.isArray(b?.tags) ? b.tags : [];
              const scoreA =
                (tagsA.includes('indice:diamante') ? 4 : tagsA.includes('musica-oro') ? 3 : tagsA.includes('joya-oculta') ? 2 : 0) +
                (tagsA.includes('gemini-curado-v1') ? 2 : 0);
              const scoreB =
                (tagsB.includes('indice:diamante') ? 4 : tagsB.includes('musica-oro') ? 3 : tagsB.includes('joya-oculta') ? 2 : 0) +
                (tagsB.includes('gemini-curado-v1') ? 2 : 0);
              if (scoreB !== scoreA) return scoreB - scoreA;
              return (Number(b?.views) || 0) - (Number(a?.views) || 0);
            });
            const top = exactMatches[0];
            if (top) {
              picked = {
                videoId: String(top.video_id),
                title: String(top.title || finalTopic),
                channelTitle: String(top.creator_name || finalTopic),
                thumbnailUrl: String(top.thumbnail_url || `https://i.ytimg.com/vi/${top.video_id}/hqdefault.jpg`),
                durationSec: Number(top.duration_seconds) > 0 ? Number(top.duration_seconds) : 240,
                viewCount: Number(top.views) > 0 ? Number(top.views) : undefined,
                publishedAt: typeof top.published_at === 'string' ? top.published_at : undefined
              };
            }
          }
        }
      } catch {
        // continuar a YouTube en vivo vía proxy
      }

      // 1. Paso 2: Búsqueda en vivo en YouTube (proxy propio 0 cuota -> CORS -> API) si no hubo match exacto local
      if (!picked) {
        const ytQuery =
          style === 'musica' && !/\b(en vivo|oficial|song|music|tema|cancion)\b/i.test(finalTopic)
            ? `${finalTopic} oficial`
            : finalTopic;
        const ytHits = await searchYouTubeVideos(ytQuery, 8).catch(() => []);
        const validYtHits = ytHits.filter(
          (v) => typeof v?.videoId === 'string' && /^[a-zA-Z0-9_-]{11}$/.test(v.videoId)
        );
        const ytMatch =
          validYtHits.find((v) => !existingIds.has(v.videoId)) || validYtHits[0] || null;
        if (ytMatch) {
          picked = {
            videoId: ytMatch.videoId,
            title: ytMatch.title,
            channelTitle: ytMatch.channelTitle || finalTopic,
            thumbnailUrl: ytMatch.thumbnail || `https://i.ytimg.com/vi/${ytMatch.videoId}/hqdefault.jpg`,
            durationSec: 240,
            publishedAt: ytMatch.publishedAt
          };
        }
      }

      // 2. Respaldo con buildAtlasDraftSignal si la búsqueda directa no devolvió resultados
      if (!picked) {
        const draft = await buildAtlasDraftSignal({
          topic: finalTopic,
          style,
          targetCount: 4
        });
        const dMatch =
          draft?.videos?.find((v) => v.videoId && !existingIds.has(v.videoId)) || draft?.videos?.[0];
        if (dMatch) {
          picked = {
            videoId: dMatch.videoId,
            title: dMatch.title,
            channelTitle: dMatch.channelTitle || finalTopic,
            thumbnailUrl: dMatch.thumbnailUrl || `https://i.ytimg.com/vi/${dMatch.videoId}/hqdefault.jpg`,
            durationSec: dMatch.durationSec || 240,
            viewCount: dMatch.viewCount,
            publishedAt: dMatch.publishedAt
          };
        }
      }

      if (!picked || !sigState.activeSignal) {
        const msg = `No llegué a encontrar «${finalTopic}». ¿Me lo repetís o querés que te recomiende algo?`;
        pushAtlasVoiceTurn('atlas', msg);
        showAtlasVoiceBanner(`🎙️ ${msg}`, undefined, 5500);
        await speakPiperHostLine(msg, true);
        window.setTimeout(() => {
          if (!atlasCmdListening) {
            handleAtlasVoiceToggle();
          }
        }, 380);
        return;
      }

      const watchUrl = `https://www.youtube.com/watch?v=${picked.videoId}`;
      const newBlock: ScheduleBlock = {
        id: `atlas-voice-${Date.now().toString(36)}`,
        position: sigState.currentBlockIndex + 1,
        startOffsetSec: 0,
        durationSec: picked.durationSec || 240,
        topic: finalTopic,
        role: 'discovery',
        contentItem: {
          id: picked.videoId,
          provider: 'youtube',
          providerId: picked.videoId,
          title: picked.title,
          description: `Agregado por voz a ATLAS (${finalTopic})`,
          thumbnailUrl: picked.thumbnailUrl,
          channelTitle: picked.channelTitle,
          durationSec: picked.durationSec || 240,
          videoUrl: watchUrl,
          sourceUrl: watchUrl,
          viewCount: picked.viewCount,
          publishedAt: picked.publishedAt
        }
      };

      sigState.insert(newBlock, sigState.currentBlockIndex);
      if (playNow) {
        sigState.jumpTo(newBlock.id);
        showAtlasVoiceBanner(`▶ Reproduciendo: ${picked.title}`, undefined, 4500);
        void speakPiperHostLine(`Dale, ya te puse ${finalTopic}.`, true);
      } else {
        showAtlasVoiceBanner('Listo', newBlock.id, 1500);
        void speakPiperHostLine(`Listo, agregué ${finalTopic} a continuación en tu señal.`, true);
      }
    } catch {
      showAtlasVoiceBanner('No pude sumar ese pedido ahora', undefined, 3500);
    } finally {
      setAtlasCmdBusy(false);
    }
  };

  const handleAtlasVoiceOrderRef = useRef(handleAtlasInPlayerVoiceOrder);
  handleAtlasVoiceOrderRef.current = handleAtlasInPlayerVoiceOrder;

  useEffect(() => {
    const onTextOrder = (ev: Event) => {
      const detail = (ev as CustomEvent<{ text?: string; mode?: 'add' | 'new' }>).detail;
      const raw = String(detail?.text || '').trim();
      if (!raw) return;
      const mode = detail?.mode === 'new' ? 'new' : 'add';
      const cmd =
        mode === 'new'
          ? /\b(resumen de noticias|ultimas noticias|noticias de hoy|noticiero)\b/i.test(raw)
            ? raw
            : `armame una onda de ${raw}`
          : /^(agregame|agrega|agregar|sumame|suma|sumar|meteme|mete)\b/i.test(raw)
            ? raw
            : `agregame ${raw}`;
      void handleAtlasVoiceOrderRef.current(cmd);
    };
    window.addEventListener('youapp:atlas-text-order', onTextOrder);
    return () => window.removeEventListener('youapp:atlas-text-order', onTextOrder);
  }, []);

  const handleToggleAtlasInPlayerVoice = () => {
    if (atlasCmdBusy) return;
    if (atlasCmdListening && atlasCmdRecRef.current) {
      try {
        atlasCmdRecRef.current.stop();
      } catch {
        // ignore
      }
      setAtlasCmdListening(false);
      restoreAtlasCmdAudio();
      return;
    }

    const launchProMicFallback = () => {
      if (!isAtlasProMicSupported()) {
        setAtlasCmdListening(false);
        restoreAtlasCmdAudio();
        showAtlasVoiceBanner('🎙️ Tu navegador no soporta micrófono en vivo.', undefined, 3500);
        return;
      }
      atlasCmdRecRef.current = startAtlasProMic({
        onStart: () => {
          setAtlasCmdListening(true);
          showAtlasVoiceBanner('🎙️ Escuchando… hablá ahora', undefined, 0);
        },
        onTranscribing: () => {
          setAtlasCmdListening(false);
          restoreAtlasCmdAudio();
          showAtlasVoiceBanner('📡 Entendiendo tu orden…', undefined, 0);
        },
        onTranscript: (text) => {
          showAtlasVoiceBanner(`📡 «${text}»`, undefined, 2500);
          void handleAtlasInPlayerVoiceOrder(text);
        },
        onError: (_c, msg) => {
          setAtlasCmdListening(false);
          restoreAtlasCmdAudio();
          showAtlasVoiceBanner(`🎙️ ${msg}`, undefined, 3500);
        },
        onEnd: () => {
          setAtlasCmdListening(false);
          restoreAtlasCmdAudio();
        }
      });
    };

    const startPlayerWebSpeech = () => {
      const SpeechRec =
        typeof window !== 'undefined'
          ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
          : null;
      if (!SpeechRec) {
        launchProMicFallback();
        return;
      }

      try {
        const rec = new SpeechRec();
        rec.lang = 'es-AR';
        rec.interimResults = true;
        rec.maxAlternatives = 5;
        rec.continuous = true;
        atlasCmdRecRef.current = rec;

        const liveCtx = getAtlasVoiceContext();
        const extraTerms = [
          ...loadQuickContacts().map((c) => c.name),
          liveCtx.activeArtist,
          liveCtx.previousArtist,
          liveCtx.lastTopic
        ].filter(Boolean);

        let latest = '';
        let handled = false;
        let started = false;
        let silenceTimer: number | null = null;
        const clearSilenceTimer = () => {
          if (silenceTimer !== null) {
            window.clearTimeout(silenceTimer);
            silenceTimer = null;
          }
        };
        const commitFinal = () => {
          clearSilenceTimer();
          if (latest && !handled) {
            handled = true;
            try {
              rec.stop();
            } catch {
              // ignore
            }
            setAtlasCmdListening(false);
            restoreAtlasCmdAudio();
            void handleAtlasInPlayerVoiceOrder(latest);
          }
        };
        const startWatchdog = window.setTimeout(() => {
          if (!started && !handled) {
            handled = true;
            clearSilenceTimer();
            try {
              rec.abort();
            } catch {
              // ignore
            }
            launchProMicFallback();
          }
        }, 2500);

        rec.onstart = () => {
          started = true;
          window.clearTimeout(startWatchdog);
          setAtlasCmdListening(true);
          showAtlasVoiceBanner('🎙️ Escuchando… hablá ahora', undefined, 0);
        };
        rec.onresult = (ev: any) => {
          started = true;
          window.clearTimeout(startWatchdog);
          const parts: string[] = [];
          for (let i = 0; i < ev.results.length; i += 1) {
            const resList = ev.results[i];
            const alts: Array<{ transcript: string; confidence?: number }> = [];
            for (let j = 0; j < resList.length; j += 1) {
              if (resList[j]?.transcript) {
                alts.push({ transcript: resList[j].transcript, confidence: resList[j].confidence });
              }
            }
            const best = pickBestSpeechHypothesis(alts, extraTerms);
            if (best) parts.push(best);
          }
          latest = parts.join(' ').replace(/\s+/g, ' ').trim();
          if (latest) {
            showAtlasVoiceBanner(`📡 «${latest}»`, undefined, 0);
            clearSilenceTimer();
            // Espera inteligente de 1.35 s tras silencio para no cortar pedidos largos o con pausas
            silenceTimer = window.setTimeout(commitFinal, 1350);
          }
        };
        rec.onerror = (ev: any) => {
          window.clearTimeout(startWatchdog);
          clearSilenceTimer();
          if (handled) return;
          const code = String(ev?.error || '');
          setAtlasCmdListening(false);
          if (code === 'not-allowed' || code === 'permission-denied') {
            restoreAtlasCmdAudio();
            showAtlasVoiceBanner('🎙️ Activá el permiso de micrófono en tu navegador.', undefined, 4000);
            return;
          }
          if (code === 'no-speech') {
            restoreAtlasCmdAudio();
            showAtlasVoiceBanner('🎙️ No te escuché. Tocá el micrófono y hablá de nuevo.', undefined, 3200);
            return;
          }
          // Si Web Speech falló por red/servicio/audio en móvil, caer automáticamente al micrófono Deepgram
          if (code === 'network' || code === 'service-not-allowed' || code === 'audio-capture') {
            handled = true;
            launchProMicFallback();
            return;
          }
          restoreAtlasCmdAudio();
        };
        rec.onend = () => {
          window.clearTimeout(startWatchdog);
          clearSilenceTimer();
          setAtlasCmdListening(false);
          restoreAtlasCmdAudio();
          if (latest && !handled) {
            handled = true;
            void handleAtlasInPlayerVoiceOrder(latest);
          }
        };
        rec.start();
      } catch {
        launchProMicFallback();
      }
    };

    const pst = usePlayerStore.getState();
    stopPiperHostLine();
    atlasCmdMutedPrevRef.current = pst.isMuted;
    if (!pst.isMuted) pst.setIsMuted(true, true);
    // Liberar foco de audio del iframe de YouTube en Android/iOS antes de abrir el micrófono
    try {
      postYtCommand('pauseVideo');
    } catch {
      // ignore
    }
    setAtlasCmdListening(true);
    showAtlasVoiceBanner('🎙️ Preparando micrófono…', undefined, 0);

    // Dar 280 ms para que el iframe de YouTube pause y libere el foco/eco de audio antes de abrir el micrófono
    const launchAfterAudioSettle = () => {
      // Motor primario instantáneo: SpeechRecognition nativo (0 ms, transcripción en vivo) con watchdog a Deepgram
      const hasWebSpeech =
        typeof window !== 'undefined' &&
        Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
      if (hasWebSpeech) {
        startPlayerWebSpeech();
        return;
      }

      launchProMicFallback();
    };

    window.setTimeout(launchAfterAudioSettle, 280);
  };

  const handleQuickSaveClick = () => {
    if (!quickSaveItem) return;
    const res = toggleAtlasQuickSave(quickSaveItem);
    if (res.saved) {
      recordDjTrackFeedback({
        title: quickSaveItem.title,
        channel: quickSaveItem.author,
        outcome: 'engage'
      });
      sendAtlasVectorFeedback(quickSaveItem.videoId || quickSaveItem.id, 'like');
    }
    setSaved(res.saved);
    setAtlasToast(res.saved ? `✓ Guardado en ${res.label}` : 'Quitado de Mis Listas');
    window.setTimeout(() => {
      setAtlasToast((prev) =>
        prev && (prev.startsWith('✓ Guardado en ') || prev === 'Quitado de Mis Listas') ? null : prev
      );
    }, 3400);
  };

  const handleOpenSubtitleEditor = () => {
    setSubtitleDraft(savedSubtitleEntry?.text || '');
    setSubtitleUrlDraft(savedSubtitleEntry?.url || '');
    setPromoTitleDraft(activePromo?.title || '');
    setPromoMsgDraft(activePromo?.message || '');
    setPromoUrlDraft(activePromo?.url || '');
    setPromoImgDraft(activePromo?.imageUrl || '');
    setPromoDateDraft(activePromo?.eventDate || '');
    setPromoLocationDraft(activePromo?.locationText || '');
    setPromoCtaDraft(activePromo?.ctaLabel || 'Conocer más');
    setPromoCatDraft(
      activePromo?.categoryTag === 'Evento solidario' ? 'Evento solidario' : 'Evento cultural'
    );
    setPromoShareRepeaters(activePromo ? activePromo.shareWithRepeaters : true);
    setPromoError(null);
    setIsEditingSubtitle((v) => !v);
  };

  const handleSaveSubtitle = (e: React.FormEvent) => {
    e.preventDefault();
    const key = subtitleKey || `sig:${activeSignalId}`;
    setActiveSubtitleVideoKey(key);
    setVideoSubtitle(key, subtitleDraft, subtitleUrlDraft);
    const nextEntry = getVideoSubtitleEntry(key);
    setSavedSubtitleEntry(nextEntry);
    setIsEditingSubtitle(false);
    setAtlasToast(nextEntry ? '✓ Mensaje guardado en el video' : 'Mensaje quitado');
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

  const handleSavePromo = (e: React.FormEvent) => {
    e.preventDefault();
    setPromoError(null);
    const res = saveSignalPromo({
      scopeKey: activeSignalId,
      title: promoTitleDraft,
      message: promoMsgDraft,
      url: promoUrlDraft,
      ctaLabel: promoCtaDraft,
      imageUrl: promoImgDraft,
      eventDate: promoDateDraft,
      locationText: promoLocationDraft,
      categoryTag: promoCatDraft,
      shareWithRepeaters: promoShareRepeaters
    });
    if (!res.ok) {
      setPromoError(res.error);
      return;
    }
    setActivePromo(res.promo);
    setIsEditingSubtitle(false);
    setAtlasToast('✓ Promoción activa (7 días · gratis)');
  };

  const handleDeletePromo = () => {
    deleteSignalPromo(activeSignalId);
    setActivePromo(null);
    setIsEditingSubtitle(false);
    setAtlasToast('Promoción eliminada');
  };

  handleToggleAtlasInPlayerVoiceRef.current = handleToggleAtlasInPlayerVoice;

  return (
    <div ref={rootRef} className={`yapp-pcd-root ${isOpen ? 'is-open' : 'is-collapsed'} ${className}`}>
      {isOpen && <div className="yapp-pcd-body">{children}</div>}

      {isOpen &&
        isEditingSubtitle &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="yapp-pcd-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Editar nota o promoción"
            onClick={() => setIsEditingSubtitle(false)}
          >
            <div className="yapp-pcd-editor-card" onClick={(e) => e.stopPropagation()}>
              <div className="yapp-pcd-editor-tabs" role="tablist" aria-label="Modo de edición">
            {subtitleKey && (
              <button
                type="button"
                role="tab"
                aria-selected={editorMode === 'nota'}
                className={`yapp-pcd-etab ${editorMode === 'nota' ? 'active' : ''}`}
                onClick={() => setEditorMode('nota')}
              >
                <Pencil size={11} />
                <span>Nota en video</span>
              </button>
            )}
            <button
              type="button"
              role="tab"
              aria-selected={editorMode === 'promocion'}
              className={`yapp-pcd-etab ${editorMode === 'promocion' ? 'active' : ''}`}
              onClick={() => setEditorMode('promocion')}
            >
              <Megaphone size={11} />
              <span>Crear promoción</span>
            </button>
            <button
              type="button"
              className="yapp-pcd-sub-icon"
              style={{ marginLeft: 'auto' }}
              onClick={() => setIsEditingSubtitle(false)}
              title="Cerrar editor"
              aria-label="Cerrar editor"
            >
              <X size={13} />
            </button>
          </div>

          {editorMode === 'nota' && subtitleKey ? (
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
              </div>
            </form>
          ) : (
            <form
              className="yapp-pcd-promo-form"
              onSubmit={handleSavePromo}
              onPaste={handlePromoPaste}
            >
              <div className="yapp-pcd-promo-cats">
                {PROMO_CATEGORY_TAGS.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={`yapp-pcd-cat-pill ${promoCatDraft === cat ? 'active' : ''}`}
                    onClick={() => setPromoCatDraft(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <div className="yapp-pcd-promo-grid">
                <input
                  type="text"
                  value={promoTitleDraft}
                  onChange={(e) => setPromoTitleDraft(e.target.value)}
                  placeholder="Nombre del evento (ej: Ciclo de cine barrial)"
                  maxLength={64}
                  autoFocus
                />
                <input
                  type="text"
                  value={promoUrlDraft}
                  onChange={(e) => setPromoUrlDraft(e.target.value)}
                  placeholder="Enlace del evento (https://…)"
                  maxLength={300}
                  required
                />
                <input
                  type="date"
                  value={promoDateDraft}
                  onChange={(e) => setPromoDateDraft(e.target.value)}
                  aria-label="Fecha del evento"
                  title="Fecha del evento"
                />
                <input
                  type="text"
                  value={promoLocationDraft}
                  onChange={(e) => setPromoLocationDraft(e.target.value)}
                  placeholder="Barrio / Ciudad (ej: Caballito, CABA)"
                  maxLength={60}
                />
                <input
                  type="text"
                  value={promoMsgDraft}
                  onChange={(e) => setPromoMsgDraft(e.target.value)}
                  placeholder="Detalle corto (máx. 150)…"
                  maxLength={150}
                />
                <div className="yapp-pcd-img-row">
                  <button
                    type="button"
                    className="yapp-pcd-upload-btn"
                    onClick={() => promoFileInputRef.current?.click()}
                    title="Subir foto desde tu dispositivo"
                  >
                    <ImagePlus size={13} />
                    <span>Subir foto</span>
                  </button>
                  <input
                    ref={promoFileInputRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={handlePromoImageFileChange}
                  />
                  <input
                    type="text"
                    value={promoImgDraft.startsWith('data:image/') ? '' : promoImgDraft}
                    onChange={(e) => setPromoImgDraft(e.target.value)}
                    placeholder="o pegá imagen (Ctrl+V) / URL"
                    maxLength={400}
                  />
                </div>
              </div>
              {promoImgDraft && (
                <div className="yapp-pcd-img-preview">
                  <img src={promoImgDraft} alt="Vista previa del evento" />
                  <span>Imagen lista para publicar</span>
                  <button
                    type="button"
                    className="yapp-pcd-sub-icon danger"
                    onClick={() => setPromoImgDraft('')}
                    title="Quitar imagen"
                    aria-label="Quitar imagen"
                  >
                    <X size={12} />
                  </button>
                </div>
              )}
              <div className="yapp-pcd-promo-toggles">
                <label className="yapp-pcd-check">
                  <input
                    type="checkbox"
                    checked={promoShareRepeaters}
                    onChange={(e) => setPromoShareRepeaters(e.target.checked)}
                  />
                  <span>Difundir en repetidoras autorizadas</span>
                </label>
                <label className="yapp-pcd-check">
                  <input
                    type="checkbox"
                    checked={acceptsPromos}
                    onChange={(e) => {
                      setAcceptsPromos(e.target.checked);
                      setRepeaterAcceptsPromos(e.target.checked);
                    }}
                  />
                  <span>Aceptar promociones en esta señal</span>
                </label>
              </div>
              {promoError && <div className="yapp-pcd-promo-err">{promoError}</div>}
              <div className="yapp-pcd-promo-foot">
                <span className="yapp-pcd-promo-hint">
                  Tarjeta independiente fuera del video · 7 días · Gratuita
                </span>
                <div className="yapp-pcd-sub-actions">
                  <button type="submit" className="yapp-pcd-sub-save is-promo-submit">
                    <Megaphone size={13} />
                    <span>Publicar promoción</span>
                  </button>
                  {activePromo && (
                    <button
                      type="button"
                      className="yapp-pcd-sub-icon danger"
                      onClick={handleDeletePromo}
                      title="Quitar promoción"
                      aria-label="Quitar promoción"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>
            </form>
          )}
            </div>
          </div>,
          document.body
        )}

      {atlasVoiceStatus && (
        <div className="yapp-pcd-voice-banner" role="status" aria-live="polite">
          <span>{atlasVoiceStatus.text}</span>
          {atlasVoiceStatus.addedBlockId && (
            <button
              type="button"
              className="yapp-pcd-voice-playnow"
              onClick={() => {
                useSignalStore.getState().jumpTo(atlasVoiceStatus.addedBlockId!);
                setAtlasVoiceStatus(null);
              }}
            >
              <Play size={10} fill="currentColor" /> Probar
            </button>
          )}
        </div>
      )}

      <AppleMiniProgressStrip />

      <div className="yapp-pcd-bar">
        <div className="yapp-pcd-left-group">
          {!isOpen && (
            <button
              type="button"
              className="yapp-pcd-share-arrow-btn"
            onClick={() => {
              const st = usePlayerStore.getState();
              const blk = st.currentBlock;
              const sig = useSignalStore.getState().activeSignal;
              const vid = quickSaveItem?.videoId || blk?.providerContentId || '';
              const title = quickSaveItem?.title || blk?.title || sig?.name || 'Mi Señal en YOUAPP TV';
              const thumb =
                quickSaveItem?.thumbnailUrl ||
                (vid ? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg` : '');
              const urlObj = new URL(window.location.href);
              if (urlObj.pathname.startsWith('/misenal1')) {
                urlObj.searchParams.set('sharedSignal', '1');
                if (vid) urlObj.searchParams.set('v', vid);
                if (sig?.name) urlObj.searchParams.set('name', sig.name);
                if (sig?.schedule?.length) {
                  const ids = sig.schedule
                    .map((b) => String(b.contentItem?.providerId || b.contentItem?.id || '').trim())
                    .filter((id) => /^[A-Za-z0-9_-]{11}$/.test(id))
                    .slice(0, 15);
                  if (ids.length > 0) urlObj.searchParams.set('ids', ids.join(','));
                }
              } else if (
                urlObj.pathname.startsWith('/search') ||
                urlObj.pathname.startsWith('/channels-search')
              ) {
                if (vid) urlObj.searchParams.set('v', vid);
                if (title) urlObj.searchParams.set('title', title.slice(0, 110));
                if (quickSaveItem?.author) urlObj.searchParams.set('ch', quickSaveItem.author.slice(0, 60));
                if (quickSaveItem?.provider && quickSaveItem.provider !== 'youtube') {
                  urlObj.searchParams.set('p', quickSaveItem.provider);
                }
              } else if (vid) {
                urlObj.searchParams.set('v', vid);
              }
              void shareContentUniversal({
                title,
                text: `Mirá "${title}" en YOUAPP TV`,
                url: urlObj.toString(),
                thumbnailUrl: thumb
              });
            }}
            aria-label="Compartir video o señal"
            title="Compartir"
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M14.5 5.5L21 11.5L14.5 17.5V13.8C9.6 13.8 6.1 15.3 3.5 18.8C4.4 13.6 7.5 9.6 14.5 9.1V5.5Z"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </svg>
          </button>
        )}
        {isOpen && (
          <button
            type="button"
            className={`yapp-pcd-edit-btn ${savedSubtitleEntry || activePromo ? 'has-sub' : ''} ${isEditingSubtitle ? 'is-active' : ''}`}
            onClick={handleOpenSubtitleEditor}
            aria-expanded={isEditingSubtitle}
            title="Editar nota en video o crear promoción de Mi Señal"
          >
            <Pencil size={12} />
            <span>Editar</span>
          </button>
        )}
          <div className="yapp-pcd-mic-wrap">
            <button
              type="button"
              className={`yapp-pcd-mic-btn ${micRecording ? 'is-rec' : ''} ${pendingVoice ? 'is-ready' : ''} ${micPlayingPreview ? 'is-playing' : ''}`}
              onClick={() => void handleToggleQuickMic()}
              disabled={micUploading}
              aria-label={
                micRecording
                  ? 'Detener grabación de voz'
                  : pendingVoice
                    ? 'Escuchar mensaje de voz guardado para compartir'
                    : 'Grabar mensaje de voz para cuando compartas este video'
              }
              title={
                micRecording
                  ? 'Tocá para terminar (máx. 30 s)'
                  : pendingVoice
                    ? `Mensaje de voz listo (${pendingVoice.seconds}s) · se enviará al compartir`
                    : 'Grabar mensaje de voz (se escucha al compartir)'
              }
            >
              {micRecording ? (
                <>
                  <span className="yapp-pcd-mic-dot" aria-hidden="true" />
                  <span className="yapp-pcd-mic-time">
                    0:{String(micSeconds).padStart(2, '0')}
                  </span>
                  <Square size={9} fill="currentColor" />
                </>
              ) : micUploading ? (
                <span className="yapp-pcd-mic-time">…</span>
              ) : (
                <Mic size={15} strokeWidth={2.1} />
              )}
            </button>
            {pendingVoice && !micRecording && !micUploading && (
              <button
                type="button"
                className="yapp-pcd-mic-clear"
                onClick={handleClearQuickMic}
                aria-label="Quitar mensaje de voz"
                title="Quitar mensaje de voz"
              >
                <X size={10} strokeWidth={2.6} />
              </button>
            )}
          </div>
        </div>

        {/* PERILLA DESLIZABLE DE CRISTAL ÚNICA: Tap = Barra · Izquierda (←) = Tráiler / Resumen · Derecha (→) = x3 */}
        {handleVariant === 'white-dot' ? (
          <div className="yapp-pcd-knob-host">
            {leftMenuOpen ? (
              <div className="yapp-pcd-left-tray" role="group" aria-label="Ver rápido: Tráiler o Resumen">
                <button
                  type="button"
                  className="yapp-pcd-left-opt"
                  onClick={triggerInstantTrailer}
                  title="Ver Tráiler instantáneo de 2 minutos en 1 toque"
                >
                  <span>Tráiler</span>
                </button>
                <span className="yapp-pcd-left-sep" aria-hidden="true" />
                <button
                  type="button"
                  className={`yapp-pcd-left-opt ${avatarActive ? 'is-active' : ''}`}
                  onClick={triggerLiveAvatarSummary}
                  title="Resumen hablado de 1 minuto con Avatar"
                >
                  {avatarActive && <i className="yapp-pcd-summary-dot" aria-hidden="true" />}
                  <span>Resumen</span>
                </button>
              </div>
            ) : avatarActive ? (
              <button
                type="button"
                className="yapp-pcd-knob-status is-left"
                onClick={triggerLiveAvatarSummary}
                title="Detener Resumen 1m"
              >
                <i className="yapp-pcd-summary-dot" />
                <span>1m</span>
              </button>
            ) : null}

            <div
              role="button"
              tabIndex={0}
              className={`yapp-pcd-knob-track ${isOpen ? 'is-open' : ''} ${
                knobDragX <= -12 || leftMenuOpen || avatarActive ? 'glow-left' : ''
              } ${knobDragX >= 12 || rightMenuOpen || speedRate > 1 || cutStartSec !== null ? 'glow-right' : ''}`}
              onPointerDown={handleKnobPointerDown}
              onPointerMove={handleKnobPointerMove}
              onPointerUp={finishKnobGesture}
              onPointerCancel={finishKnobGesture}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setLeftMenuOpen(false);
                  setRightMenuOpen(false);
                  setIsOpen((v) => !v);
                } else if (e.key === 'ArrowLeft') {
                  e.preventDefault();
                  setRightMenuOpen(false);
                  setLeftMenuOpen((v) => !v);
                } else if (e.key === 'ArrowRight') {
                  e.preventDefault();
                  setLeftMenuOpen(false);
                  setRightMenuOpen((v) => !v);
                }
              }}
              aria-label="Perilla YOUAPP: tocá para abrir controles, deslizá a la izquierda para Tráiler o Resumen, o a la derecha para velocidad x2 o Cortar en 2 toques"
              title="Tocá: barra · ← Izquierda: Tráiler / Resumen · → Derecha: x2 / Cortar"
            >
              <span className="yapp-pcd-knob-pip is-left" aria-hidden="true" />
              <span
                className={`yapp-pcd-knob-thumb ${isDraggingKnob ? 'is-dragging' : ''} ${
                  isOpen ? 'is-open' : ''
                }`}
                style={{ transform: `translateX(${knobDragX}px)` }}
                aria-hidden="true"
              />
              <span className="yapp-pcd-knob-pip is-right" aria-hidden="true" />
            </div>

            {cutStartSec !== null && cutEndSec === null ? (
              <button
                type="button"
                className="yapp-pcd-cut-live-btn"
                onClick={handleToggleQuickCut}
                title="Toque 2: cerrar recorte ahora"
              >
                <span className="yapp-pcd-mic-dot" aria-hidden="true" />
                <Scissors size={11} />
                <span>{formatCutClock(cutElapsedSec)} · Cerrar</span>
              </button>
            ) : cutStartSec !== null && cutEndSec !== null ? (
              <div className="yapp-pcd-right-tray" role="group" aria-label="Recorte listo">
                <button
                  type="button"
                  className={`yapp-pcd-left-opt ${cutLooping ? 'is-active' : ''}`}
                  onClick={handleToggleCutLoop}
                  title={cutLooping ? 'Detener bucle del recorte' : 'Ver recorte en bucle'}
                >
                  {cutLooping ? <Square size={9} fill="currentColor" /> : <Play size={10} fill="currentColor" />}
                  <span>{formatCutClock(cutEndSec - cutStartSec)}</span>
                </button>
                <span className="yapp-pcd-left-sep" aria-hidden="true" />
                <button
                  type="button"
                  className="yapp-pcd-left-opt"
                  onClick={handleShareQuickCut}
                  title="Compartir este recorte"
                >
                  <Share2 size={10} />
                  <span>Enviar</span>
                </button>
                <span className="yapp-pcd-left-sep" aria-hidden="true" />
                <button
                  type="button"
                  className="yapp-pcd-left-opt"
                  onClick={handleClearQuickCut}
                  title="Descartar recorte"
                  aria-label="Descartar recorte"
                  style={{ padding: '0 6px' }}
                >
                  <X size={11} />
                </button>
              </div>
            ) : rightMenuOpen ? (
              <div className="yapp-pcd-right-tray" role="group" aria-label="Acciones rápidas: velocidad x2 o cortar">
                <button
                  type="button"
                  className={`yapp-pcd-left-opt ${speedRate > 1 ? 'is-active' : ''}`}
                  onClick={() => {
                    handleCycleSpeed();
                    setRightMenuOpen(false);
                  }}
                  title="Alternar velocidad 1x / x2"
                >
                  <span>{speedRate > 1 ? '1x' : 'x2'}</span>
                </button>
                <span className="yapp-pcd-left-sep" aria-hidden="true" />
                <button
                  type="button"
                  className="yapp-pcd-left-opt"
                  onClick={handleToggleQuickCut}
                  title="Toque 1: empezar corte aquí · Toque 2: cerrar corte"
                >
                  <Scissors size={11} />
                  <span>Cortar</span>
                </button>
              </div>
            ) : speedRate > 1 ? (
              <button
                type="button"
                className="yapp-pcd-knob-status is-right"
                onClick={handleCycleSpeed}
                title="Volver a velocidad normal 1x"
              >
                x{speedRate}
              </button>
            ) : null}
          </div>
        ) : (
          <button
            type="button"
            className="yapp-pcd-white-btn"
            onClick={() => setIsOpen((v) => !v)}
            aria-expanded={isOpen}
            aria-label={isOpen ? 'Ocultar barra inteligente' : 'Desplegar barra inteligente y controles'}
            title={isOpen ? 'Ocultar barra inteligente' : 'Desplegar barra inteligente'}
          >
            <span className="yapp-pcd-grip" aria-hidden="true" />
            {isOpen ? <ChevronUp size={14} strokeWidth={2.5} /> : <ChevronDown size={14} strokeWidth={2.5} />}
          </button>
        )}

        <div className="yapp-pcd-right-group">
          <div className="yapp-pcd-atlas-wrap">
            {showAtlasHint && !atlasCmdListening && !atlasCmdBusy && (
              <button
                type="button"
                className="yapp-pcd-atlas-hint"
                onClick={() => {
                  dismissAtlasHint();
                  handleToggleAtlasInPlayerVoice();
                }}
              >
                <span>🎙️ Tocá y pedile artistas, temas o cómo te sentís</span>
              </button>
            )}
            <button
              type="button"
              className={`yapp-pcd-atlas-voice-btn ${atlasCmdListening ? 'is-listening' : ''} ${atlasCmdBusy ? 'is-busy' : ''}`}
              onClick={() => {
                if (showAtlasHint) dismissAtlasHint();
                handleToggleAtlasInPlayerVoice();
              }}
              disabled={atlasCmdBusy}
              aria-label={atlasCmdListening ? 'Dejar de hablar con ATLAS' : 'Hablar con ATLAS Voz'}
              title='Hablar con ATLAS (ej: "tirame 3 de Charly", "bajá un cambio", "¿qué suena?")'
            >
              <Mic size={13} strokeWidth={2.5} />
              <span className="yapp-pcd-atlas-label">
                {atlasCmdListening ? 'Escuchando' : atlasCmdBusy ? 'ATLAS…' : 'ATLAS'}
              </span>
            </button>
          </div>

          {quickSaveItem && (
            <button
              type="button"
              className={`yapp-pcd-save-btn ${saved ? 'is-saved' : ''}`}
              onClick={handleQuickSaveClick}
              aria-pressed={saved}
              aria-label={saved ? 'Video guardado en Mis Listas (tocá para quitar)' : 'Guardar este video en Mis Listas'}
              title={saved ? 'Video guardado en Mis Listas (tocá para quitar)' : 'Guardar este video en Mis Listas'}
            >
              <Bookmark size={15} fill={saved ? 'currentColor' : 'none'} strokeWidth={2.1} />
              {atlasToast && <span className="yapp-pcd-toast-txt">{atlasToast}</span>}
            </button>
          )}
          {!quickSaveItem && atlasToast && (
            <span className="yapp-pcd-toast-txt">{atlasToast}</span>
          )}
        </div>
      </div>

      {showFloatingAtlasMic && (
        <button
          type="button"
          className={`yapp-pcd-atlas-fab ${atlasCmdListening ? 'is-listening' : ''} ${atlasCmdBusy ? 'is-busy' : ''}`}
          onClick={handleToggleAtlasInPlayerVoice}
          disabled={atlasCmdBusy}
          aria-label={atlasCmdListening ? 'Dejar de hablar con ATLAS' : 'Hablar con ATLAS Voz'}
          title='Hablar con ATLAS (ej: "tirame 3 ondas", "dame 2 de Charly y 2 de Pugliese")'
        >
          <Mic size={16} strokeWidth={2.4} />
          <span>{atlasCmdListening ? 'Escuchando…' : atlasCmdBusy ? 'ATLAS…' : 'ATLAS'}</span>
        </button>
      )}

      <BackgroundAudioInlineBar />

      {/* TARJETA INDEPENDIENTE «PROMOCIÓN DE MI SEÑAL» (SIEMPRE FUERA DEL REPRODUCTOR DE YOUTUBE) */}
      {activePromo && acceptsPromos && (
        <aside className="yapp-promo-card" aria-label="Promoción de Mi Señal">
          {activePromo.imageUrl && (
            <img
              src={activePromo.imageUrl}
              alt={activePromo.title}
              className="yapp-promo-img"
              loading="lazy"
              referrerPolicy="no-referrer"
            />
          )}
          <div className="yapp-promo-body">
            <div className="yapp-promo-top">
              <span className="yapp-promo-badge">
                <Megaphone size={10} />
                <span>Promoción · {activePromo.categoryTag}</span>
              </span>
              <span className="yapp-promo-meta">
                {getPromoDaysLeft(activePromo)}d · {activePromo.views} vistas · {activePromo.clicks} clics
                {activePromo.shareWithRepeaters && (
                  <>
                    {' · '}
                    <Repeat2 size={10} style={{ display: 'inline', verticalAlign: '-1px' }} /> Repetidoras
                  </>
                )}
              </span>
            </div>
            <strong>{activePromo.title}</strong>
            {(activePromo.eventDate || activePromo.locationText || activePromo.organizerName) && (
              <div className="yapp-promo-details">
                {activePromo.eventDate && (
                  <span>
                    <CalendarPlus size={10} /> {formatEventDateEs(activePromo.eventDate)}
                  </span>
                )}
                {activePromo.locationText && (
                  <span>
                    <MapPin size={10} /> {activePromo.locationText}
                  </span>
                )}
                {activePromo.organizerName && <span>Por {activePromo.organizerName}</span>}
              </div>
            )}
            {activePromo.message && <p>{activePromo.message}</p>}
          </div>
          <div className="yapp-promo-actions">
            <a
              href={activePromo.url}
              target="_blank"
              rel="noopener noreferrer"
              className="yapp-promo-cta"
              onClick={() => recordSignalPromoClick(activeSignalId)}
            >
              <span>{activePromo.ctaLabel}</span>
              <ExternalLink size={12} />
            </a>
            <button
              type="button"
              className="yapp-promo-action-pill"
              onClick={() => {
                downloadEventIcs(activePromo);
                setAtlasToast('✓ Evento listo para tu calendario (.ics)');
              }}
              title="Agendar en tu calendario"
            >
              <CalendarPlus size={12} />
              <span>Agendar</span>
            </button>
            <button
              type="button"
              className="yapp-promo-action-pill"
              onClick={() => {
                const details = [
                  activePromo.eventDate ? formatEventDateEs(activePromo.eventDate) : '',
                  activePromo.locationText || '',
                  activePromo.message || ''
                ]
                  .filter(Boolean)
                  .join(' · ');
                void shareContentUniversal({
                  title: `${activePromo.title} · ${activePromo.categoryTag}`,
                  text: details || `Te comparto este ${activePromo.categoryTag.toLowerCase()} en YOUAPP TV`,
                  url: typeof window !== 'undefined' ? window.location.href : activePromo.url,
                  thumbnailUrl: activePromo.imageUrl || '',
                  subtitle: activePromo.locationText || activePromo.categoryTag,
                  badge: activePromo.categoryTag.toUpperCase()
                });
              }}
              title="Compartir evento en WhatsApp y redes"
            >
              <Share2 size={12} />
              <span>Compartir</span>
            </button>
            <button
              type="button"
              className="yapp-promo-mini-btn"
              onClick={() => {
                setIsOpen(true);
                setEditorMode('promocion');
                setPromoTitleDraft(activePromo.title);
                setPromoMsgDraft(activePromo.message);
                setPromoUrlDraft(activePromo.url);
                setPromoImgDraft(activePromo.imageUrl || '');
                setPromoDateDraft(activePromo.eventDate || '');
                setPromoLocationDraft(activePromo.locationText || '');
                setPromoCtaDraft(activePromo.ctaLabel || 'Conocer más');
                setPromoCatDraft(
                  activePromo.categoryTag === 'Evento solidario' ? 'Evento solidario' : 'Evento cultural'
                );
                setPromoShareRepeaters(activePromo.shareWithRepeaters);
                setPromoError(null);
                setIsEditingSubtitle(true);
              }}
              title="Editar promoción"
              aria-label="Editar promoción"
            >
              <Pencil size={12} />
            </button>
            <button
              type="button"
              className="yapp-promo-mini-btn danger"
              onClick={handleDeletePromo}
              title="Quitar promoción"
              aria-label="Quitar promoción"
            >
              <Trash2 size={12} />
            </button>
          </div>
        </aside>
      )}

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
        .yapp-pcd-left-group {
          position: absolute;
          left: 10px;
          z-index: 2;
          display: inline-flex;
          align-items: center;
          gap: 7px;
        }
        .yapp-pcd-share-arrow-btn {
          position: relative;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 32px;
          height: 32px;
          padding: 0;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.22);
          background: rgba(255, 255, 255, 0.1);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          color: #f8fafc;
          cursor: pointer;
          transition: transform 0.14s ease, background 0.16s ease, border-color 0.16s ease;
        }
        .yapp-pcd-share-arrow-btn:hover {
          background: rgba(255, 255, 255, 0.2);
          border-color: rgba(255, 255, 255, 0.42);
        }
        .yapp-pcd-share-arrow-btn:active {
          transform: scale(0.92);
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
        /* Perilla de cristal líquido única estilo Apple (Tap=Barra · ←=Resumen 1m · →=Velocidad x2) */
        .yapp-pcd-knob-host {
          position: relative;
          z-index: 2;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
        }
        .yapp-pcd-knob-track {
          position: relative;
          width: 82px;
          height: 24px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: linear-gradient(180deg, rgba(255, 255, 255, 0.12) 0%, rgba(255, 255, 255, 0.04) 100%);
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.2), 0 4px 14px rgba(0, 0, 0, 0.28);
          backdrop-filter: blur(14px) saturate(160%);
          -webkit-backdrop-filter: blur(14px) saturate(160%);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: grab;
          touch-action: none;
          user-select: none;
          -webkit-user-select: none;
          -webkit-tap-highlight-color: transparent;
          transition: border-color 0.18s ease, box-shadow 0.18s ease, background 0.18s ease;
        }
        .yapp-pcd-knob-track:active {
          cursor: grabbing;
        }
        .yapp-pcd-knob-track.glow-left {
          border-color: rgba(255, 90, 82, 0.72);
          background: linear-gradient(90deg, rgba(255, 59, 48, 0.28) 0%, rgba(255, 255, 255, 0.06) 65%);
          box-shadow: 0 0 14px rgba(255, 59, 48, 0.36);
        }
        .yapp-pcd-knob-track.glow-right {
          border-color: rgba(100, 210, 255, 0.72);
          background: linear-gradient(270deg, rgba(10, 132, 255, 0.28) 0%, rgba(255, 255, 255, 0.06) 65%);
          box-shadow: 0 0 14px rgba(10, 132, 255, 0.36);
        }
        .yapp-pcd-knob-pip {
          position: absolute;
          width: 4px;
          height: 4px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.26);
          pointer-events: none;
        }
        .yapp-pcd-knob-pip.is-left { left: 10px; }
        .yapp-pcd-knob-pip.is-right { right: 10px; }
        .yapp-pcd-knob-thumb {
          width: 17px;
          height: 17px;
          border-radius: 999px;
          background: #ffffff;
          box-shadow: 0 1px 6px rgba(0, 0, 0, 0.42), 0 0 12px rgba(255, 255, 255, 0.75);
          transition: transform 0.28s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.16s ease;
          pointer-events: none;
        }
        .yapp-pcd-knob-thumb.is-dragging {
          transition: none;
        }
        .yapp-pcd-knob-thumb.is-open {
          box-shadow: 0 0 0 3px rgba(100, 210, 255, 0.45), 0 0 14px #ffffff;
        }
        .yapp-pcd-knob-status {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          height: 20px;
          padding: 0 8px;
          border-radius: 999px;
          font-size: 10.5px;
          font-weight: 800;
          color: #ffffff;
          letter-spacing: -0.01em;
        }
        .yapp-pcd-knob-status.is-left {
          background: rgba(255, 59, 48, 0.28);
          border: 1px solid rgba(255, 90, 82, 0.65);
          cursor: pointer;
        }
        .yapp-pcd-left-tray {
          display: inline-flex;
          align-items: center;
          height: 24px;
          padding: 0 3px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          background: linear-gradient(180deg, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0.06) 100%);
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.24), 0 4px 16px rgba(0, 0, 0, 0.34);
          backdrop-filter: blur(16px) saturate(170%);
          -webkit-backdrop-filter: blur(16px) saturate(170%);
          animation: yappPcdTrayIn 0.18s cubic-bezier(0.22, 1, 0.36, 1);
        }
        @keyframes yappPcdTrayIn {
          from { opacity: 0; transform: translateX(8px) scale(0.94); }
          to { opacity: 1; transform: translateX(0) scale(1); }
        }
        .yapp-pcd-left-opt {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          height: 20px;
          padding: 0 9px;
          border: 0;
          border-radius: 999px;
          background: transparent;
          color: rgba(255, 255, 255, 0.92);
          font-size: 11px;
          font-weight: 700;
          letter-spacing: -0.01em;
          cursor: pointer;
          transition: background 0.15s ease, color 0.15s ease;
        }
        .yapp-pcd-left-opt:hover {
          background: rgba(255, 255, 255, 0.16);
          color: #ffffff;
        }
        .yapp-pcd-left-opt.is-active {
          background: rgba(255, 59, 48, 0.3);
          color: #ffffff;
        }
        .yapp-pcd-left-sep {
          width: 1px;
          height: 11px;
          background: rgba(255, 255, 255, 0.22);
          margin: 0 1px;
        }
        .yapp-pcd-knob-status.is-right {
          background: linear-gradient(135deg, #0071e3, #0a84ff);
          border: 1px solid rgba(255, 255, 255, 0.65);
          box-shadow: 0 2px 8px rgba(10, 132, 255, 0.55);
          cursor: pointer;
        }
        .yapp-pcd-right-tray {
          display: inline-flex;
          align-items: center;
          height: 24px;
          padding: 0 3px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          background: linear-gradient(180deg, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0.06) 100%);
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.24), 0 4px 16px rgba(0, 0, 0, 0.34);
          backdrop-filter: blur(16px) saturate(170%);
          -webkit-backdrop-filter: blur(16px) saturate(170%);
          animation: yappPcdRightTrayIn 0.18s cubic-bezier(0.22, 1, 0.36, 1);
        }
        @keyframes yappPcdRightTrayIn {
          from { opacity: 0; transform: translateX(-8px) scale(0.94); }
          to { opacity: 1; transform: translateX(0) scale(1); }
        }
        .yapp-pcd-cut-live-btn {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          height: 24px;
          padding: 0 10px;
          border-radius: 999px;
          border: 1px solid rgba(255, 90, 82, 0.78);
          background: rgba(255, 59, 48, 0.3);
          color: #ffffff;
          font-size: 11px;
          font-weight: 800;
          font-variant-numeric: tabular-nums;
          cursor: pointer;
          box-shadow: 0 0 14px rgba(255, 59, 48, 0.45);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
        }
        .yapp-pcd-summary-dot {
          width: 6px;
          height: 6px;
          border-radius: 999px;
          background: #ff3b30;
          box-shadow: 0 0 8px rgba(255, 59, 48, 0.9);
          flex-shrink: 0;
        }
        .yapp-pcd-right-group {
          position: absolute;
          right: 12px;
          z-index: 2;
          display: inline-flex;
          align-items: center;
          gap: 8px;
        }
        .yapp-pcd-atlas-voice-btn {
          position: relative;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          height: 29px;
          padding: 0 10px;
          border-radius: 999px;
          border: 1px solid rgba(100, 210, 255, 0.58);
          background: linear-gradient(135deg, rgba(14, 165, 233, 0.34), rgba(56, 189, 248, 0.16));
          color: #e0f2fe;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.04em;
          cursor: pointer;
          box-shadow: 0 0 12px rgba(56, 189, 248, 0.34);
          transition: transform 0.15s ease, box-shadow 0.18s ease, border-color 0.18s ease;
        }
        .yapp-pcd-atlas-voice-btn:hover {
          transform: scale(1.05);
          color: #ffffff;
          border-color: rgba(186, 230, 253, 0.9);
          box-shadow: 0 0 16px rgba(56, 189, 248, 0.62);
        }
        .yapp-pcd-atlas-voice-btn.is-listening {
          color: #ffffff;
          border-color: rgba(255, 90, 82, 0.9);
          background: rgba(255, 59, 48, 0.42);
          box-shadow: 0 0 0 3px rgba(255, 59, 48, 0.28), 0 0 16px rgba(255, 59, 48, 0.62);
          animation: yappPcdMicPulse 1s ease-in-out infinite;
        }
        .yapp-pcd-atlas-voice-btn.is-busy {
          border-color: rgba(56, 189, 248, 0.95);
          box-shadow: 0 0 16px rgba(56, 189, 248, 0.65);
        }
        .yapp-pcd-atlas-wrap {
          position: relative;
          display: inline-flex;
          align-items: center;
        }
        .yapp-pcd-atlas-hint {
          position: absolute;
          bottom: calc(100% + 10px);
          right: -6px;
          z-index: 45;
          padding: 6px 11px;
          border-radius: 12px;
          border: 1px solid rgba(125, 211, 252, 0.55);
          background: rgba(10, 18, 36, 0.92);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          color: #e0f2fe;
          font-size: 11px;
          font-weight: 650;
          white-space: nowrap;
          box-shadow: 0 8px 22px rgba(0, 0, 0, 0.45);
          cursor: pointer;
          animation: yappPcdRightTrayIn 0.24s ease;
        }
        .yapp-pcd-atlas-hint::after {
          content: '';
          position: absolute;
          top: 100%;
          right: 22px;
          border-width: 5px;
          border-style: solid;
          border-color: rgba(10, 18, 36, 0.92) transparent transparent transparent;
        }
        .yapp-pcd-atlas-label {
          line-height: 1;
          white-space: nowrap;
        }
        .yapp-pcd-atlas-fab {
          position: fixed;
          right: 16px;
          bottom: max(18px, env(safe-area-inset-bottom, 18px));
          z-index: 960;
          display: inline-flex;
          align-items: center;
          gap: 7px;
          height: 44px;
          padding: 0 16px;
          border-radius: 999px;
          border: 1.5px solid rgba(125, 211, 252, 0.72);
          background: rgba(8, 18, 38, 0.88);
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
          color: #f0f9ff;
          font-size: 13px;
          font-weight: 800;
          letter-spacing: 0.04em;
          cursor: pointer;
          box-shadow: 0 10px 28px rgba(0, 0, 0, 0.55), 0 0 18px rgba(56, 189, 248, 0.42);
          transition: transform 0.16s ease, box-shadow 0.2s ease, border-color 0.2s ease;
        }
        .yapp-pcd-atlas-fab:hover {
          transform: translateY(-2px) scale(1.03);
          border-color: #bae6fd;
          box-shadow: 0 12px 32px rgba(0, 0, 0, 0.6), 0 0 24px rgba(56, 189, 248, 0.68);
        }
        .yapp-pcd-atlas-fab.is-listening {
          border-color: rgba(255, 90, 82, 0.95);
          background: rgba(185, 28, 28, 0.92);
          box-shadow: 0 0 0 4px rgba(255, 59, 48, 0.28), 0 10px 28px rgba(239, 68, 68, 0.55);
          animation: yappPcdMicPulse 1s ease-in-out infinite;
        }
        .yapp-pcd-atlas-fab.is-busy {
          border-color: rgba(56, 189, 248, 0.95);
          box-shadow: 0 10px 28px rgba(14, 165, 233, 0.55);
        }
        @media (max-width: 768px) {
          .yapp-pcd-atlas-voice-btn {
            height: 27px;
            padding: 0 8px;
            font-size: 10.5px;
          }
        }
        .yapp-pcd-voice-banner {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          margin: 4px auto 2px;
          padding: 4px 11px;
          border-radius: 999px;
          border: 1px solid rgba(148, 163, 184, 0.24);
          background: rgba(15, 23, 42, 0.72);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          color: #e2e8f0;
          font-size: 11.5px;
          font-weight: 650;
          max-width: 92%;
          width: fit-content;
          box-shadow: 0 4px 12px rgba(2, 6, 23, 0.28);
          animation: yappPcdRightTrayIn 0.2s ease;
        }
        .yapp-pcd-voice-playnow {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 2px 8px;
          border-radius: 999px;
          border: none;
          background: rgba(56, 189, 248, 0.24);
          color: #bae6fd;
          font-size: 11px;
          font-weight: 750;
          cursor: pointer;
          flex-shrink: 0;
        }
        .yapp-pcd-mic-wrap {
          display: inline-flex;
          align-items: center;
          gap: 2px;
        }
        .yapp-pcd-mic-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 4px;
          height: 26px;
          padding: 0 4px;
          border: none;
          border-radius: 999px;
          background: transparent;
          color: rgba(255, 255, 255, 0.88);
          cursor: pointer;
          transition: transform 0.14s ease, color 0.16s ease, background 0.16s ease, box-shadow 0.16s ease;
        }
        .yapp-pcd-mic-btn:hover { transform: translateY(-1px); color: #ffffff; }
        .yapp-pcd-mic-btn:active { transform: scale(0.92); }
        .yapp-pcd-mic-btn.is-rec {
          padding: 0 8px;
          height: 22px;
          background: rgba(255, 59, 48, 0.28);
          border: 1px solid rgba(255, 90, 82, 0.72);
          color: #ffffff;
          box-shadow: 0 0 12px rgba(255, 59, 48, 0.42);
        }
        .yapp-pcd-mic-btn.is-ready {
          padding: 0 6px;
          height: 22px;
          background: rgba(52, 211, 153, 0.22);
          border: 1px solid rgba(52, 211, 153, 0.65);
          color: #a7f3d0;
          box-shadow: 0 0 10px rgba(52, 211, 153, 0.32);
        }
        .yapp-pcd-mic-btn.is-playing {
          background: rgba(56, 189, 248, 0.28);
          border-color: rgba(125, 211, 252, 0.75);
          color: #ffffff;
        }
        .yapp-pcd-mic-dot {
          width: 6px;
          height: 6px;
          border-radius: 999px;
          background: #ff453a;
          box-shadow: 0 0 8px #ff453a;
          animation: yappPcdMicPulse 1s ease-in-out infinite;
        }
        @keyframes yappPcdMicPulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.45; transform: scale(0.82); }
        }
        .yapp-pcd-mic-time {
          font-size: 10.5px;
          font-weight: 750;
          font-variant-numeric: tabular-nums;
          color: #ffffff;
        }
        .yapp-pcd-mic-clear {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 16px;
          height: 16px;
          padding: 0;
          border: none;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.14);
          color: rgba(255, 255, 255, 0.85);
          cursor: pointer;
        }
        .yapp-pcd-mic-clear:hover { background: rgba(255, 69, 58, 0.45); color: #ffffff; }
        .yapp-pcd-save-btn {
          position: relative;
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
        .yapp-pcd-save-btn.is-saved {
          color: #34d399;
          filter: drop-shadow(0 0 6px rgba(52, 211, 153, 0.55));
        }
        .yapp-pcd-toast-txt {
          font-size: 10.5px;
          font-weight: 700;
          color: #ffffff;
          white-space: nowrap;
        }
        .yapp-pcd-edit-btn {
          position: relative;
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
        .yapp-pcd-modal-backdrop {
          position: fixed;
          inset: 0;
          z-index: 9999;
          background: rgba(4, 8, 16, 0.72);
          backdrop-filter: blur(8px);
          -webkit-backdrop-filter: blur(8px);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 14px;
          box-sizing: border-box;
        }
        .yapp-pcd-editor-card {
          width: 100%;
          max-width: 540px;
          max-height: 86dvh;
          overflow-y: auto;
          padding: 14px 15px 16px;
          border-radius: 18px;
          border: 1px solid rgba(100, 210, 255, 0.4);
          background: rgba(10, 16, 28, 0.96);
          box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
          display: flex;
          flex-direction: column;
          gap: 10px;
          box-sizing: border-box;
        }
        @media (max-width: 560px) {
          .yapp-pcd-modal-backdrop {
            align-items: flex-end;
            padding: 8px;
          }
          .yapp-pcd-editor-card {
            border-radius: 20px 20px 14px 14px;
            padding: 13px 13px 16px;
          }
          .yapp-pcd-promo-foot {
            flex-direction: column;
            align-items: stretch;
          }
          .yapp-pcd-promo-foot .yapp-pcd-sub-actions {
            width: 100%;
          }
          .yapp-pcd-sub-save.is-promo-submit {
            flex: 1;
            justify-content: center;
            height: 38px;
            font-size: 13px;
          }
        }
        .yapp-pcd-editor-tabs {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .yapp-pcd-etab {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 5px 10px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.05);
          color: rgba(226, 232, 240, 0.82);
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
        }
        .yapp-pcd-etab.active {
          border-color: rgba(100, 210, 255, 0.68);
          background: rgba(10, 132, 255, 0.28);
          color: #ffffff;
        }
        .yapp-pcd-sub-editor {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 6px;
        }
        .yapp-pcd-promo-form {
          display: flex;
          flex-direction: column;
          gap: 7px;
        }
        .yapp-pcd-promo-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 6px;
        }
        @media (max-width: 520px) {
          .yapp-pcd-promo-grid {
            grid-template-columns: minmax(0, 1fr);
          }
        }
        .yapp-pcd-promo-cats {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
        }
        .yapp-pcd-cat-pill {
          padding: 4px 11px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.05);
          color: rgba(226, 232, 240, 0.84);
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
        }
        .yapp-pcd-cat-pill.active {
          border-color: rgba(251, 191, 36, 0.72);
          background: rgba(245, 158, 11, 0.24);
          color: #fef3c7;
        }
        .yapp-pcd-promo-form input[type="text"],
        .yapp-pcd-promo-form input[type="date"] {
          width: 100%;
          box-sizing: border-box;
          height: 32px;
          padding: 0 10px;
          border-radius: 8px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.06);
          color: #ffffff;
          color-scheme: dark;
          font-size: 12px;
          outline: none;
        }
        .yapp-pcd-promo-form input[type="text"]:focus,
        .yapp-pcd-promo-form input[type="date"]:focus {
          border-color: rgba(100, 210, 255, 0.68);
        }
        .yapp-pcd-img-row {
          display: flex;
          align-items: center;
          gap: 6px;
          min-width: 0;
        }
        .yapp-pcd-upload-btn {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          height: 32px;
          padding: 0 10px;
          border-radius: 8px;
          border: 1px solid rgba(100, 210, 255, 0.45);
          background: rgba(10, 132, 255, 0.22);
          color: #e0f2fe;
          font-size: 11.5px;
          font-weight: 720;
          white-space: nowrap;
          cursor: pointer;
          flex-shrink: 0;
        }
        .yapp-pcd-upload-btn:hover {
          background: rgba(10, 132, 255, 0.36);
          color: #ffffff;
        }
        .yapp-pcd-img-preview {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 6px 8px;
          border-radius: 10px;
          border: 1px solid rgba(100, 210, 255, 0.26);
          background: rgba(255, 255, 255, 0.05);
        }
        .yapp-pcd-img-preview img {
          width: 54px;
          height: 38px;
          border-radius: 7px;
          object-fit: cover;
          flex-shrink: 0;
        }
        .yapp-pcd-img-preview span {
          flex: 1;
          font-size: 11.5px;
          color: #bae6fd;
          font-weight: 660;
        }
        .yapp-pcd-promo-toggles {
          display: flex;
          flex-wrap: wrap;
          gap: 12px;
        }
        .yapp-pcd-check {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          font-size: 11.5px;
          color: rgba(226, 232, 240, 0.88);
          cursor: pointer;
        }
        .yapp-pcd-promo-err {
          font-size: 11.5px;
          color: #fecaca;
          padding: 4px 8px;
          border-radius: 8px;
          background: rgba(239, 68, 68, 0.22);
        }
        .yapp-pcd-promo-foot {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          flex-wrap: wrap;
        }
        .yapp-pcd-promo-hint {
          font-size: 10.5px;
          color: rgba(186, 230, 253, 0.72);
        }
        .yapp-promo-card {
          margin: 6px 10px 4px;
          padding: 10px 12px;
          border-radius: 14px;
          border: 1px solid rgba(251, 191, 36, 0.34);
          background: linear-gradient(135deg, rgba(24, 28, 44, 0.86), rgba(12, 16, 28, 0.92));
          backdrop-filter: blur(18px);
          -webkit-backdrop-filter: blur(18px);
          display: flex;
          align-items: center;
          gap: 12px;
          flex-wrap: wrap;
        }
        .yapp-promo-img {
          width: 64px;
          height: 48px;
          border-radius: 10px;
          object-fit: cover;
          flex-shrink: 0;
          border: 1px solid rgba(255, 255, 255, 0.16);
        }
        .yapp-promo-body {
          flex: 1 1 180px;
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 3px;
        }
        .yapp-promo-top {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }
        .yapp-promo-badge {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 2px 8px;
          border-radius: 999px;
          background: rgba(245, 158, 11, 0.22);
          border: 1px solid rgba(251, 191, 36, 0.48);
          color: #fde68a;
          font-size: 10px;
          font-weight: 760;
        }
        .yapp-promo-meta {
          font-size: 10px;
          color: rgba(203, 213, 225, 0.7);
        }
        .yapp-promo-body strong {
          font-size: 13.5px;
          font-weight: 780;
          color: #ffffff;
          line-height: 1.25;
        }
        .yapp-promo-body p {
          margin: 0;
          font-size: 12px;
          color: rgba(226, 232, 240, 0.82);
          line-height: 1.35;
        }
        .yapp-promo-details {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 8px;
          font-size: 11px;
          font-weight: 660;
          color: #bae6fd;
        }
        .yapp-promo-details span {
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }
        .yapp-promo-actions {
          display: inline-flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 6px;
          flex-shrink: 0;
        }
        .yapp-promo-action-pill {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          height: 28px;
          padding: 0 10px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          background: rgba(255, 255, 255, 0.08);
          color: #f1f5f9;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
          transition: background 0.15s ease, border-color 0.15s ease;
        }
        .yapp-promo-action-pill:hover {
          background: rgba(10, 132, 255, 0.34);
          border-color: rgba(100, 210, 255, 0.65);
          color: #ffffff;
        }
        .yapp-promo-mini-btn {
          width: 28px;
          height: 28px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.18);
          background: rgba(255, 255, 255, 0.08);
          color: rgba(226, 232, 240, 0.9);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
        }
        .yapp-promo-mini-btn:hover {
          background: rgba(10, 132, 255, 0.34);
          border-color: rgba(100, 210, 255, 0.65);
          color: #ffffff;
        }
        .yapp-promo-mini-btn.danger:hover {
          background: rgba(239, 68, 68, 0.34);
          border-color: rgba(248, 113, 113, 0.68);
          color: #fecaca;
        }
        .yapp-promo-cta {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 7px 13px;
          border-radius: 999px;
          background: linear-gradient(135deg, #f59e0b, #d97706);
          color: #0b0f18;
          font-size: 11.5px;
          font-weight: 800;
          text-decoration: none;
          flex-shrink: 0;
          transition: filter 0.15s ease, transform 0.15s ease;
        }
        .yapp-promo-cta:hover {
          filter: brightness(1.08);
          transform: translateY(-1px);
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
      <QuickContactsModal
        open={Boolean(quickContactPrompt)}
        onClose={() => setQuickContactPrompt(null)}
        pendingName={quickContactPrompt?.name || ''}
        pendingShareText={quickContactPrompt?.shareText || ''}
      />
    </div>
  );
};

import React, { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Sparkles,
  Plus,
  Camera,
  VolumeX,
  Trash2,
  RotateCcw,
  SlidersHorizontal,
  Check,
  BookmarkPlus,
  Link2,
  Pencil,
  X,
  Share2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  Repeat,
  Radio,
  Search,
  Play,
  Pause,
  ExternalLink,
  Code2,
  Activity,
  Heart,
  UserPlus,
  UserCheck,
  MoreHorizontal,
  Sliders,
  SkipBack,
  SkipForward,
  Volume2,
  Cast,
  Maximize2,
  Minimize2,
  PictureInPicture2,
  Tv,
  Bookmark,
  Bell,
  BellRing,
  MapPin,
  Mic,
  Disc3,
  Gift,
  Star,
  Gem,
  Film
} from 'lucide-react';
import { RemoteBridge, resolveAccountTvPin } from '../utils/remoteBridge';
import {
  endGoogleCastSession,
  getActiveGoogleCastDeviceName,
  loadGoogleCastSenderSdk,
  requestGoogleCastSession,
  sendGoogleCastMessage
} from '../lib/tv/googleCastBridge';
import { useSignalStore } from '../lib/tv/signalStore';
import { generateSurpriseBlock } from '../lib/tv/surpriseGenerator';
import { YouAppPlayer, type YouAppPlayerHandle } from '../components/player/YouAppPlayer';
import { VinylTurntableDeck } from '../components/player/VinylTurntableDeck';
import {
  RetroTvControlConsole,
  RetroTvScreenOverlay
} from '../components/player/RetroTvCabinetDeck';
import { recordTodayServedTracks, syncTodayServedMusicFromCloud } from '../lib/tv/dailyServedMusicTracker';
import {
  adaptUpcomingWaveBlocks,
  findAnotherTrackBySameArtist
} from '../lib/tv/atlasLiveIntelligence';
import {
  DailymotionOfficialPlayer,
  extractDailymotionVideoId
} from '../components/player/DailymotionOfficialPlayer';
import { MosaicPlayerGrid } from '../components/player/MosaicPlayerGrid';
import { YouRing } from '../components/player/YouRing';
import { SmartBar } from '../components/smartbar/SmartBar';
import { PlayerControlsDrawer } from '../components/player/PlayerControlsDrawer';
import { LiveSyncStationBar } from '../components/tv/LiveSyncStationBar';
import { SwipePageTurnStage } from '../components/player/SwipePageTurnStage';
import { useLandscapeAutoFullscreen } from '../hooks/useLandscapeAutoFullscreen';
import { EpistemicBadge } from '../components/epistemic/EpistemicBadge';
import { evaluateEpistemicNature } from '../lib/field/epistemicGuard';
import {
  canAutoSkip,
  isUnplayableYouTubeError,
  reportUnplayableYouTubeVideo,
  resetAutoSkip
} from '../lib/player/videoResilience';
import { usePlayerStore } from '../store/usePlayerStore';
import {
  buildAgeDjMusicSignal,
  buildExquisiteHiddenGemsSignal,
  buildMoreLikeThisTrackSignal,
  findAtlasReplacementVideo,
  recordAtlasEarFeedback
} from '../lib/tv/atlasMusicDjEngine';
import { buildCineOroSignal } from '../lib/tv/atlasCineOroEngine';
import { buildCuratedVaultSignal, matchVaultFromSpokenText } from '../lib/tv/atlasVaultLauncher';
import {
  MusicTimeMachineModal,
  type TimeMachineSelection
} from '../components/tv/MusicTimeMachineModal';
import { buildAtlasResonanciaSignal } from '../lib/tv/atlasResonanciaEngine';
import {
  resolveArtistLinerNote,
  type ArtistLinerNote
} from '../lib/tv/atlasArtistLinerNotes';
import { findExpertBridgesForTrack } from '../lib/tv/atlasExpertBridges';
import {
  fetchSyncedLyricsForTrack,
  findActiveLyricIndex,
  type SyncedLyricsResult
} from '../lib/tv/atlasSyncedLyrics';
import {
  buildAtlasDraftSignal,
  convertAtlasDraftToCustomSignal
} from '../lib/tv/atlasSignalBuilder';
import { searchYouTubeVideos } from '../lib/youtubeChannelSearch';
import {
  buildDemographicSurpriseTopics,
  inferUserDemographics,
  loadPiperProfileConfig
} from '../lib/audio/piperProfileConfig';
import { TvUserSessionMenu } from '../components/tv/TvUserSessionMenu';
import { useYouAppPlayerUser } from '../lib/tv/youappPlayerUserIdentity';
import { useAtlasAuthStore } from '../store/atlas/atlasAuthStore';
import { collectSavedVaultItems } from '../lib/tv/myListsVaultUnified';
import { YouAppOfficialLogo } from '../components/ui/YouAppOfficialLogo';
import { shareContentUniversal } from '../components/ui/GlobalShareSheet';
import { SignalAssociatedRepeatersRail } from '../components/tv/SignalAssociatedRepeatersRail';
import { SHOW_CREATOR_REPEATERS_UI } from '../lib/tv/launchFeatureFlags';
import { recordWaveMetric } from '../lib/tv/atlasSignalWaves';
import { SignalSecretDiscoveryBanner } from '../components/tv/SignalSecretDiscoveryBanner';
import { CuratedSignalsDiscoverSection } from '../components/tv/CuratedSignalsDiscoverSection';
import { SignalPollsDrawer } from '../components/tv/SignalPollsDrawer';
import { SignalStationHubDrawer } from '../components/tv/SignalStationHubDrawer';
import { WaveThoughtComposerModal } from '../components/tv/WaveThoughtComposerModal';
import { WaveThoughtPlayerCard } from '../components/tv/WaveThoughtPlayerCard';
import {
  buildWaveThoughtBlock,
  getWaveThoughtData,
  isWaveThoughtBlock,
  type WaveThoughtTemplateId
} from '../lib/tv/waveThoughtTemplates';
import {
  SignalClipboardBanner,
  useSignalClipboard
} from '../components/tv/SignalCopyPasteOverlay';
import {
  copySignalToClipboard,
  pasteClipboardIntoSignal
} from '../lib/tv/signalClipboardStore';
import { SignalEventCoverageDrawer } from '../components/tv/SignalEventCoverageDrawer';
import { DigitalAntennaModal } from '../components/tv/DigitalAntennaModal';
import { SignalInviteFollowersModal } from '../components/tv/SignalInviteFollowersModal';
import { SignalLiveMapModal } from '../components/tv/SignalLiveMapModal';
import {
  getBackgroundAudioTrack,
  setBackgroundAudioTrack,
  setBackgroundAudioVolume,
  stopBackgroundAudio,
  subscribeBackgroundAudio,
  type BackgroundAudioTrack
} from '../components/player/BackgroundAudioPlayer';
import { setGlobalMiniVideo } from '../components/player/GlobalMiniPlayer';
import {
  recordBridgeFollow,
  recordBridgeVisit,
  recordCreatorPlayStart,
  recordCreatorWatchTime,
  recordYouTubeSubscribeClick
} from '../lib/tv/audienceBridgeStore';
import { supabase } from '../lib/supabase';
import {
  buildYouTubeSubscribeUrl,
  fetchYouTubeVideoMeta,
  formatCompactViews,
  formatPublishedDateEs,
  loadSocialGraph,
  loadSocialGraphFromCloud,
  toggleFollowCreatorWithMeta,
  toggleFollowSignalWithMeta,
  toggleLikeVideoWithMeta,
  type VideoPublicMeta,
  type YouAppSocialGraph
} from '../lib/tv/youappSocialStore';
import {
  buildYouAppFullSignalShareUrl,
  openWhatsAppSignalShare,
  shareYouAppVideo
} from '../lib/tv/youappShareHelper';
import {
  atlasSmartOrderSchedule,
  buildBlockFromContribution,
  loadSignalCollabConfig,
  saveSignalCollabConfig,
  validateAndBuildContribution,
  type SignalCollabConfig,
  type SignalContribution
} from '../lib/tv/signalCollabStore';
import {
  geocodeCityApprox,
  QUICK_LIVE_CITIES,
  QUICK_LIVE_GREETINGS,
  SignalLivePresenceClient,
  loadSavedLiveCity,
  requestApproxZone7Km,
  saveLiveCity,
  type LiveGreetingEvent,
  type LiveParticipant
} from '../lib/tv/signalLivePresence';
import {
  loadCloudBranding,
  loadCloudSignalsForUser,
  loadPublicSignalById,
  persistSignal,
  syncCloudBranding
} from '../lib/tv/signalPersistence';
import {
  getTrialProgressInfo,
  readRedVivaState,
  recordRedVivaMetric,
  type RedVivaTrial
} from '../lib/tv/atlasRedVivaStore';
import {
  isPlayableAudioUrl,
  readSignalMediaBundle,
  type SignalAudioSource,
  type SignalMediaBundle
} from '../lib/tv/signalMediaSourcesStore';
import {
  getSignalEventPhase,
  readSignalEventMeta,
  type SignalEventMeta
} from '../lib/tv/signalEventsStore';
import {
  AddSignalContentModal,
  resolveUrlToScheduleBlock
} from '../components/tv/AddSignalContentModal';
import type { ScheduleBlock } from '../lib/tv/signalTypes';
import {
  CURATED_SIGNALS_PILOT,
  findCuratedSignalById,
  buildCustomSignalFromCurated,
  mergeCuratedIntoPersonalSignal,
  readCuratedPilotState,
  toggleFollowCuratedSignal
} from '../lib/tv/curatedSignalsCatalog';
import {
  findSignal100ById,
  buildCustomSignalFrom100,
  suggestRelatedSignals100
} from '../lib/tv/signals100Catalog';
import {
  resolveNetworkNodeById,
  selectAtlasRedNodesForShare
} from '../lib/tv/atlasRedEngine';
import {
  buildShareableSignalUrl,
  hydrateSharedSignalFromParams,
  hydrateSharedSignalMetadata,
  refreshSignalWithToday
} from '../lib/tv/atlasSignalBuilder';
import {
  listMyOwnSignals,
  listSignalMemberships,
  listSwitchableSignals,
  type SignalMembershipItem,
  type UserSignalSummary
} from '../lib/tv/associationsService';
import { getMomentsForVideo, requestSemanticAnalysis } from '../lib/moments/momentEngine';
import type { VideoMoment } from '../lib/moments/momentTypes';
import { logAudienceEvent } from '../lib/player/telemetry/playerEvents';
import {
  fetchChannelGridSnapshot,
  resolveKnownChannelAvatar,
  resolveKnownChannelBanner,
  resolveKnownChannelId,
  slugifyChannelName,
  type ChannelGridSnapshot,
  type ChannelVideoItem
} from '../lib/tv/channelIdentityCatalog';

type MobileTab = 'schedule' | 'network';

const SIGNAL_BRANDING_KEY = 'youapp_signal_branding_v1';
const LAST_OWN_SIGNAL_ID_KEY = 'youapp_last_own_signal_id_v1';

interface SignalBrandingEntry {
  avatarDataUrl?: string;
  coverDataUrl?: string;
}

function readAllSignalBranding(): Record<string, SignalBrandingEntry> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(SIGNAL_BRANDING_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeAllSignalBranding(map: Record<string, SignalBrandingEntry>) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SIGNAL_BRANDING_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

function compressImageFile(file: File, maxWidth: number, maxHeight: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato de imagen inválido'));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width, maxHeight / img.height);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function buildSignalScheduleByProfile(
  id: string,
  name: string,
  promptText?: string | null,
  options?: { selectedChannelIds?: string[]; quick15Min?: boolean }
) {
  const curatedMatch = findCuratedSignalById(id) || findCuratedSignalById(name.replace(/^✦\s*/, ''));
  if (curatedMatch) {
    return buildCustomSignalFromCurated(curatedMatch, options);
  }
  const catalog100Match = findSignal100ById(id) || findSignal100ById(name);
  if (catalog100Match) {
    return buildCustomSignalFrom100(catalog100Match);
  }

  const isTelefe = /telefe/i.test(name);
  if (isTelefe) {
    return {
      id,
      name,
      seedVersion: 3,
      prompt: promptText || 'Actualidad nacional y coberturas en Argentina',
      visibility: 'public' as const,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      schedule: [
        {
          id: `${id}-b1`,
          position: 0,
          startOffsetSec: 0,
          durationSec: 480,
          topic: 'Cobertura especial en Argentina · Discursos Completos',
          role: 'opening' as const,
          contentItem: {
            id: 'RPYfIrlMYos',
            providerId: 'RPYfIrlMYos',
            type: 'video' as const,
            provider: 'youtube' as const,
            title: 'Papa León XIV · Discursos Completos en Argentina',
            thumbnailUrl: 'https://i.ytimg.com/vi/RPYfIrlMYos/hqdefault.jpg',
            videoUrl: 'https://www.youtube.com/watch?v=RPYfIrlMYos',
            channelName: 'Telefe Noticias',
            channelTitle: 'Telefe Noticias',
            channelId: 'telefe-noticias',
            isLive: false,
            isVerified: true
          }
        },
        {
          id: `${id}-b2`,
          position: 1,
          startOffsetSec: 480,
          durationSec: 600,
          topic: 'Sociedad e Historia · Derechos del Trabajo',
          role: 'deep_dive' as const,
          contentItem: {
            id: '0cjWa3Eizqw',
            providerId: '0cjWa3Eizqw',
            type: 'video' as const,
            provider: 'youtube' as const,
            title: '¿Qué es la Rerum Novarum? · Crónica documental',
            thumbnailUrl: 'https://i.ytimg.com/vi/0cjWa3Eizqw/hqdefault.jpg',
            videoUrl: 'https://www.youtube.com/watch?v=0cjWa3Eizqw',
            channelName: 'Telefe Noticias',
            channelTitle: 'Telefe Noticias',
            channelId: 'telefe-noticias',
            isLive: false,
            isVerified: true
          }
        }
      ]
    };
  }

  return {
    id,
    name,
    seedVersion: 5,
    prompt: promptText || 'Papa León XIV en Argentina, Rerum Novarum y Actualidad',
    visibility: 'public' as const,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    schedule: [
      {
        id: `${id}-rerum-1`,
        position: 0,
        startOffsetSec: 0,
        durationSec: 600,
        topic: 'Documental histórico · León XIII (1891–1896)',
        role: 'opening' as const,
        contentItem: {
          id: '0cjWa3Eizqw',
          providerId: '0cjWa3Eizqw',
          type: 'video' as const,
          provider: 'youtube' as const,
          title: '¿Qué es la Rerum Novarum? · La encíclica que defendió al trabajador',
          thumbnailUrl: 'https://i.ytimg.com/vi/0cjWa3Eizqw/hqdefault.jpg',
          videoUrl: 'https://www.youtube.com/watch?v=0cjWa3Eizqw',
          channelName: name,
          channelTitle: name,
          channelId: 'justicia-social',
          originUrl: 'https://www.youtube.com/@justiciasocial-h7h',
          isLive: false,
          isVerified: true
        } as any
      },
      {
        id: `${id}-leonxiv-2`,
        position: 1,
        startOffsetSec: 600,
        durationSec: 480,
        topic: 'Papa León XIV en Argentina · Cobertura especial',
        role: 'deep_dive' as const,
        contentItem: {
          id: 'RPYfIrlMYos',
          providerId: 'RPYfIrlMYos',
          type: 'video' as const,
          provider: 'youtube' as const,
          title: 'Papa León XIV · Discursos Completos en Argentina',
          thumbnailUrl: 'https://i.ytimg.com/vi/RPYfIrlMYos/hqdefault.jpg',
          videoUrl: 'https://www.youtube.com/watch?v=RPYfIrlMYos',
          channelName: name,
          channelTitle: name,
          channelId: 'justicia-social',
          originUrl: 'https://www.youtube.com/@justiciasocial-h7h',
          isLive: false,
          isVerified: true
        } as any
      },
      {
        id: `${id}-canal22-3`,
        position: 2,
        startOffsetSec: 1080,
        durationSec: 1800,
        topic: 'Actualidad Política · CANAL 22 Oficial',
        role: 'explainer' as const,
        contentItem: {
          id: 'tKfcRkuxG5s',
          providerId: 'tKfcRkuxG5s',
          type: 'video' as const,
          provider: 'youtube' as const,
          title: 'LA REVANCHA DEL UNO (19-11-26) · Santiago Cúneo Oficial',
          thumbnailUrl: 'https://i.ytimg.com/vi/tKfcRkuxG5s/hqdefault.jpg',
          videoUrl: 'https://www.youtube.com/watch?v=tKfcRkuxG5s',
          channelName: 'CANAL 22',
          channelTitle: 'CANAL 22',
          channelId: 'UCiPqb8qbvCBjAFHc-KMujBw',
          originUrl: 'https://www.youtube.com/@CANAL22WEB',
          isLive: false,
          isVerified: true
        } as any
      },
      {
        id: `${id}-canal22-4`,
        position: 3,
        startOffsetSec: 2880,
        durationSec: 1620,
        topic: 'Programa diario · CANAL 22 Oficial',
        role: 'close' as const,
        contentItem: {
          id: 'U5N-CySWnT4',
          providerId: 'U5N-CySWnT4',
          type: 'video' as const,
          provider: 'youtube' as const,
          title: 'Estamos De Vuelta (19-11-26) · CANAL 22',
          thumbnailUrl: 'https://i.ytimg.com/vi/U5N-CySWnT4/hqdefault.jpg',
          videoUrl: 'https://www.youtube.com/watch?v=U5N-CySWnT4',
          channelName: 'CANAL 22',
          channelTitle: 'CANAL 22',
          channelId: 'UCiPqb8qbvCBjAFHc-KMujBw',
          originUrl: 'https://www.youtube.com/@CANAL22WEB',
          isLive: false,
          isVerified: true
        } as any
      }
    ]
  };
}

export default function MiSenal1() {
  const navigate = useNavigate();
  const authUser = useAtlasAuthStore((s) => s.user);
  const [myListsPickerOpen, setMyListsPickerOpen] = useState(false);
  const [myListsPickerFilter, setMyListsPickerFilter] = useState('');
  const [launchingDiamanteDock, setLaunchingDiamanteDock] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedSignalParam = searchParams.get('signal') || '';
  const requestedChannelsParam = searchParams.get('channels') || '';
  const requestedQuick15Param = searchParams.get('quick15') === '1';
  const isSharedSignalView = searchParams.get('sharedSignal') === '1';
  const [socialGraph, setSocialGraph] = useState<YouAppSocialGraph>(() => loadSocialGraph());
  const [playingVideoMeta, setPlayingVideoMeta] = useState<VideoPublicMeta | null>(null);
  const [gridVideoMetaMap, setGridVideoMetaMap] = useState<
    Record<
      string,
      {
        durationSec?: number;
        durationText?: string;
        publishedAt?: string;
        publishedText?: string;
        viewCount?: number;
        isLive?: boolean;
      }
    >
  >({});

  useEffect(() => {
    loadSocialGraphFromCloud()
      .then((merged) => {
        if (merged) setSocialGraph(merged);
      })
      .catch(() => {});
  }, []);

  const {
    activeSignal,
    currentBlockIndex,
    persistStatus,
    setSignal,
    mergeCloudSignals,
    renameSignal,
    getSavedSignal,
    moveChannelGroup,
    removeChannelGroup,
    next,
    previous,
    insert,
    remove,
    replace,
    jumpTo
  } = useSignalStore();

  // Si la señal o el enlace compartido traen ?bgVid=, encender el motor global ("punto negro de la barra")
  useEffect(() => {
    const rawBgVid = (searchParams.get('bgVid') || (activeSignal as any)?.bgVideoId || '').trim();
    if (!/^[A-Za-z0-9_-]{11}$/.test(rawBgVid)) return;
    if (getBackgroundAudioTrack()?.videoId === rawBgVid) return;
    const rawVol = Number(searchParams.get('bgVol') || (activeSignal as any)?.bgVolume || 22);
    const vol = Number.isFinite(rawVol) ? Math.max(5, Math.min(100, Math.round(rawVol))) : 22;
    setBackgroundAudioVolume(vol);
    setBackgroundAudioTrack({
      videoId: rawBgVid,
      title: 'Música en segundo plano'
    });
  }, [searchParams, activeSignal]);

  const [collabConfig, setCollabConfig] = useState<SignalCollabConfig>(() =>
    loadSignalCollabConfig(activeSignal?.id || '')
  );
  const [collabFormOpen, setCollabFormOpen] = useState(false);
  const [collabPendingOpen, setCollabPendingOpen] = useState(false);
  const [collabUrlInput, setCollabUrlInput] = useState('');
  const [collabBusy, setCollabBusy] = useState(false);
  const [collabError, setCollabError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeSignal?.id) return;
    setCollabConfig(loadSignalCollabConfig(activeSignal.id));
  }, [activeSignal?.id]);

  const handleToggleCollabMode = () => {
    if (!activeSignal?.id) return;
    const next = saveSignalCollabConfig(activeSignal.id, (prev) => ({
      ...prev,
      mode: prev.mode === 'open' ? 'closed' : 'open'
    }));
    setCollabConfig(next);
    setCuratedToast(
      next.mode === 'open'
        ? 'Señal abierta: la comunidad ya puede aportar videos según tus reglas.'
        : 'Señal cerrada: solo vos podés sumar videos (se conservan todos los aceptados).'
    );
  };

  const handleToggleCollabModeration = () => {
    if (!activeSignal?.id) return;
    const next = saveSignalCollabConfig(activeSignal.id, (prev) => ({
      ...prev,
      moderation: prev.moderation === 'review' ? 'direct' : 'review'
    }));
    setCollabConfig(next);
    setCuratedToast(
      next.moderation === 'direct'
        ? 'Regla cambiada a Publicación directa.'
        : 'Regla cambiada a Revisión previa (recomendado).'
    );
  };

  const handleAtlasOrderSignal = () => {
    if (!activeSignal || activeSignal.schedule.length < 2) {
      setCuratedToast('Necesitás al menos 2 videos para que ATLAS ordene tu señal.');
      return;
    }
    const { ordered, uniqueChannels, removedDuplicates } = atlasSmartOrderSchedule(
      activeSignal.schedule,
      collabConfig.blockMeta
    );
    const updated = {
      ...activeSignal,
      schedule: ordered,
      updated_at: new Date().toISOString()
    };
    setSignal(updated);
    void persistSignal(updated);
    setCuratedToast(
      `✨ ATLAS ordenó ${ordered.length} videos alternando ${uniqueChannels} canales` +
        (removedDuplicates > 0 ? ` (${removedDuplicates} duplicados quitados).` : '.')
    );
  };

  const handleSubmitContribution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSignal || !collabUrlInput.trim() || collabBusy) return;
    setCollabError(null);
    setCollabBusy(true);
    try {
      const { data } = await supabase.auth.getUser();
      const user = data?.user;
      if (!user || user.is_anonymous) {
        setCollabError('Iniciá sesión en YOUAPP para aportar videos a esta señal.');
        return;
      }
      const contributorName =
        (user.user_metadata as any)?.full_name ||
        (user.user_metadata as any)?.name ||
        (user.email ? user.email.split('@')[0] : 'Colaborador');
      const isOwner = !activeSignal.user_id || activeSignal.user_id === user.id;

      const res = await validateAndBuildContribution({
        signalId: activeSignal.id,
        rawUrl: collabUrlInput,
        contributorName,
        existingSchedule: activeSignal.schedule,
        config: collabConfig,
        isOwner
      });

      if (!res.ok) {
        setCollabError(res.error);
        return;
      }

      const d = new Date();
      const dayKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}:${contributorName.toLowerCase().trim()}`;

      if (collabConfig.moderation === 'direct' || isOwner) {
        insert(res.block, activeSignal.schedule.length - 1);
        const nextCfg = saveSignalCollabConfig(activeSignal.id, (prev) => ({
          ...prev,
          blockMeta: {
            ...prev.blockMeta,
            [res.block.id]: { by: contributorName, votes: 1, addedAt: new Date().toISOString() }
          },
          dailyCounts: { ...prev.dailyCounts, [dayKey]: (prev.dailyCounts[dayKey] || 0) + 1 }
        }));
        setCollabConfig(nextCfg);
        setCuratedToast(`✅ Video sumado a la programación por ${contributorName}.`);
      } else {
        const nextCfg = saveSignalCollabConfig(activeSignal.id, (prev) => ({
          ...prev,
          pending: [res.contribution, ...prev.pending],
          dailyCounts: { ...prev.dailyCounts, [dayKey]: (prev.dailyCounts[dayKey] || 0) + 1 }
        }));
        setCollabConfig(nextCfg);
        setCuratedToast(`Aporte enviado a revisión: «${res.contribution.title.slice(0, 42)}».`);
      }
      setCollabUrlInput('');
      setCollabFormOpen(false);
    } finally {
      setCollabBusy(false);
    }
  };

  const handleApproveContribution = (c: SignalContribution) => {
    if (!activeSignal) return;
    const block = buildBlockFromContribution(c, activeSignal.schedule.length);
    insert(block, activeSignal.schedule.length - 1);
    const nextCfg = saveSignalCollabConfig(activeSignal.id, (prev) => ({
      ...prev,
      pending: prev.pending.filter((p) => p.id !== c.id),
      blockMeta: {
        ...prev.blockMeta,
        [block.id]: { by: c.contributedBy, votes: 1, addedAt: c.contributedAt }
      }
    }));
    setCollabConfig(nextCfg);
    setCuratedToast(`✓ Aprobado en programación: «${c.title.slice(0, 40)}».`);
  };

  const handleRejectContribution = (id: string) => {
    if (!activeSignal) return;
    const nextCfg = saveSignalCollabConfig(activeSignal.id, (prev) => ({
      ...prev,
      pending: prev.pending.filter((p) => p.id !== id)
    }));
    setCollabConfig(nextCfg);
    setCuratedToast('Aporte rechazado.');
  };

  // SEÑAL VIVA V1 — Presencia voluntaria (Supabase Presence) + Saludos efímeros (Broadcast)
  const [liveParticipants, setLiveParticipants] = useState<LiveParticipant[]>([]);
  const [isLiveVisible, setIsLiveVisible] = useState(false);
  const [liveCity, setLiveCity] = useState<string>(() => loadSavedLiveCity());
  const [liveCityDraft, setLiveCityDraft] = useState<string>(() => loadSavedLiveCity());
  const [liveCityPickerOpen, setLiveCityPickerOpen] = useState(false);
  const [liveMapOpen, setLiveMapOpen] = useState(false);
  const [liveGreetings, setLiveGreetings] = useState<LiveGreetingEvent[]>([]);
  const liveClientRef = useRef<SignalLivePresenceClient | null>(null);
  const liveUserNameRef = useRef<string>('Espectador');
  const liveUserIdRef = useRef<string>('');
  const liveApproxCoordsRef = useRef<{ approxLat: number; approxLon: number } | null>(null);

  useEffect(() => {
    if (!activeSignal?.id || !collabConfig.liveEnabled) {
      liveClientRef.current?.destroy();
      liveClientRef.current = null;
      setLiveParticipants([]);
      setIsLiveVisible(false);
      return;
    }

    const clientKey = `u-${Math.random().toString(36).slice(2, 10)}`;
    const client = new SignalLivePresenceClient(activeSignal.id, clientKey);
    liveClientRef.current = client;

    client.onParticipants((list) => {
      setLiveParticipants(list);
    });

    client.onGreeting((g) => {
      setLiveGreetings((prev) => [...prev.slice(-2), g]);
      window.setTimeout(() => {
        setLiveGreetings((prev) => prev.filter((item) => item.id !== g.id));
      }, 4500);
    });

    return () => {
      client.destroy();
      if (liveClientRef.current === client) liveClientRef.current = null;
      setIsLiveVisible(false);
      setLiveParticipants([]);
    };
  }, [activeSignal?.id, collabConfig.liveEnabled]);

  const handleToggleLiveEnabled = () => {
    if (!activeSignal?.id) return;
    const next = saveSignalCollabConfig(activeSignal.id, (prev) => ({
      ...prev,
      liveEnabled: !prev.liveEnabled
    }));
    setCollabConfig(next);
    setCuratedToast(
      next.liveEnabled
        ? 'Señal viva activada: quienes sintonizan pueden coincidir y saludarse.'
        : 'Señal viva desactivada en esta señal.'
    );
  };

  const handleJoinLivePresence = async (
    chosenCity: string,
    approxCoords?: { approxLat: number; approxLon: number } | null
  ) => {
    let user: any = null;
    try {
      const { data } = await supabase.auth.getUser();
      user = data?.user || null;
    } catch {
      user = null;
    }
    const isRegistered = Boolean(user && !user.is_anonymous);
    const cleanCity = chosenCity.trim() || 'Zona ~7 km';
    const guestFallbackId =
      liveUserIdRef.current || `guest-${Math.random().toString(36).slice(2, 10)}`;
    const participantId = user?.id || guestFallbackId;
    const userName = isRegistered
      ? (user.user_metadata as any)?.full_name ||
        (user.user_metadata as any)?.name ||
        (user.email ? user.email.split('@')[0] : 'Espectador')
      : 'Invitado';

    const resolvedCoords = approxCoords || (await geocodeCityApprox(cleanCity));
    liveUserNameRef.current = userName;
    liveUserIdRef.current = participantId;
    liveApproxCoordsRef.current = resolvedCoords || null;
    setLiveCity(cleanCity);
    setLiveCityDraft(cleanCity);
    saveLiveCity(cleanCity);
    setLiveCityPickerOpen(false);
    setIsLiveVisible(true);

    // Asegurar cliente Realtime activo incluso si la señal no tenía liveEnabled aún
    if (!liveClientRef.current && activeSignal?.id) {
      const client = new SignalLivePresenceClient(activeSignal.id, participantId);
      liveClientRef.current = client;
      client.onParticipants((list) => setLiveParticipants(list));
      client.onGreeting((g) => {
        setLiveGreetings((prev) => [...prev.slice(-2), g]);
        window.setTimeout(() => {
          setLiveGreetings((prev) => prev.filter((item) => item.id !== g.id));
        }, 4500);
      });
    }

    const selfParticipant: LiveParticipant = {
      key: participantId,
      name: userName,
      city: cleanCity,
      watchingTitle: currentBlock?.contentItem?.title || activeSignal?.name || undefined,
      approxLat: resolvedCoords?.approxLat,
      approxLon: resolvedCoords?.approxLon,
      radiusKm: 7,
      joinedAt: new Date().toISOString()
    };
    setLiveParticipants((prev) =>
      prev.some((p) => p.key === participantId)
        ? prev.map((p) => (p.key === participantId ? selfParticipant : p))
        : [...prev, selfParticipant]
    );
    await liveClientRef.current?.setVisible(selfParticipant);
    setCuratedToast(`📍 Visible en el mapa (${cleanCity} · radio ~7 km).`);
  };

  const handleJoinApproxZone7Km = async () => {
    const res = await requestApproxZone7Km();
    if (!res.ok) {
      setCuratedToast(res.error);
      return;
    }
    await handleJoinLivePresence('Mi zona (~7 km)', {
      approxLat: res.approxLat,
      approxLon: res.approxLon
    });
  };

  const handleLeaveLivePresence = async () => {
    setIsLiveVisible(false);
    await liveClientRef.current?.setVisible(null);
    setCuratedToast('Ya no sos visible en esta señal.');
  };

  const handleSendLiveGreeting = (emoji: string, text: string) => {
    if (!isLiveVisible) {
      setLiveCityPickerOpen(true);
      setCuratedToast('Primero elegí tu ciudad y tocá «Estoy aquí» para saludar.');
      return;
    }
    liveClientRef.current?.sendGreeting(liveUserNameRef.current, liveCity, emoji, text);
  };

  const playbackState = usePlayerStore((state) => state.playbackState);
  const isPlaying = playbackState === 'playing';
  const isMuted = usePlayerStore((state) => state.isMuted);
  const userAudioUnlocked = usePlayerStore((state) => state.userAudioUnlocked);
  const isAnalyzingYOU4 = usePlayerStore((state) => state.isAnalyzingYOU4);
  const setIsAnalyzingYOU4 = usePlayerStore((state) => state.setIsAnalyzingYOU4);

  const playerRef = useRef<YouAppPlayerHandle>(null);
  const lastMediaBlockRef = useRef<ScheduleBlock | null>(null);
  const stageBoxRef = useRef<HTMLDivElement | null>(null);
  const [isRefreshingToday, setIsRefreshingToday] = useState(false);
  const [scheduleOptionsOpen, setScheduleOptionsOpen] = useState(false);
  const [geoPanelOpen, setGeoPanelOpen] = useState(false);
  const [urlDrawerOpen, setUrlDrawerOpen] = useState(false);
  const [signalToolsHubOpen, setSignalToolsHubOpen] = useState(false);
  const [studioModeOpen, setStudioModeOpen] = useState(false);
  const [studioManualKind, setStudioManualKind] = useState<'vinyl' | 'tv' | null>(null);
  const [studioSearchText, setStudioSearchText] = useState('');
  const [thoughtComposerOpen, setThoughtComposerOpen] = useState(false);
  const [thoughtComposerMode, setThoughtComposerMode] = useState<'thought' | 'dedicate'>('thought');
  const [thoughtInsertAfterId, setThoughtInsertAfterId] = useState<string | null>(null);
  const studioWriteInputRef = useRef<HTMLInputElement | null>(null);

  const handleInsertWaveThought = (payload: {
    text: string;
    templateId: WaveThoughtTemplateId;
    speakWithAntonia: boolean;
    dedicatedTo?: string;
    photoUrl?: string;
    shareNow?: boolean;
  }) => {
    const liveSig = useSignalStore.getState().activeSignal;
    if (!liveSig || !Array.isArray(liveSig.schedule)) return;
    const isDedicated = Boolean(payload.dedicatedTo);
    const targetAfterId = thoughtInsertAfterId || currentBlock?.id || liveSig.schedule[0]?.id || null;
    const afterIdx = targetAfterId
      ? liveSig.schedule.findIndex((b) => b.id === targetAfterId)
      : -1;
    const insertIdx = isDedicated
      ? 0
      : afterIdx >= 0
        ? afterIdx + 1
        : Math.min(1, liveSig.schedule.length);
    const authorLabel =
      (youappPlayerUser?.displayName || '').trim() ||
      (activeSignal?.name ? `Creador de ${activeSignal.name}` : 'Creador YOUAPP');
    const thoughtBlock = buildWaveThoughtBlock({
      text: payload.text,
      templateId: payload.templateId,
      authorName: authorLabel,
      dedicatedTo: payload.dedicatedTo,
      photoUrl: payload.photoUrl,
      speakWithAntonia: payload.speakWithAntonia,
      position: insertIdx
    });
    const nextSchedule = [
      ...liveSig.schedule.slice(0, insertIdx),
      thoughtBlock,
      ...liveSig.schedule.slice(insertIdx)
    ].map((b, i) => ({ ...b, position: i }));
    const updatedSig = {
      ...liveSig,
      schedule: nextSchedule,
      updated_at: new Date().toISOString()
    };
    useSignalStore.getState().setSignal(updatedSig as any, {
      saveToOwn: false,
      preservePlayback: true
    });
    setThoughtInsertAfterId(null);
    if (isDedicated && payload.shareNow) {
      const shareUrl = buildShareableSignalUrl(updatedSig as any);
      setCuratedToast(`🎁 Onda dedicada para ${payload.dedicatedTo} lista para compartir.`);
      void shareContentUniversal({
        title: `🎁 Onda dedicada para ${payload.dedicatedTo} · ${liveSig.name || 'YOUAPP TV'}`,
        text: `🎁 Te dediqué esta Onda en YOUAPP TV (para ${payload.dedicatedTo}): «${payload.text.slice(0, 90)}». Abrila para ver la dedicatoria y escucharla al aire:`,
        url: shareUrl
      });
    } else {
      setCuratedToast('✨ Tu Onda en Escrita agregada entre tus videos (tocála para verla ahora).');
    }
  };

  const handleRemoveWaveThought = (blockId: string) => {
    const liveSig = useSignalStore.getState().activeSignal;
    if (!liveSig || !Array.isArray(liveSig.schedule)) return;
    const nextSchedule = liveSig.schedule
      .filter((b) => b.id !== blockId)
      .map((b, i) => ({ ...b, position: i }));
    if (nextSchedule.length === 0) return;
    useSignalStore.getState().setSignal(
      { ...liveSig, schedule: nextSchedule, updated_at: new Date().toISOString() } as any,
      { saveToOwn: false, preservePlayback: true }
    );
    setCuratedToast('Tu Onda en Escrita quitada de la grilla.');
  };
  const studioSwipeStartYRef = useRef<number | null>(null);

  useEffect(() => {
    const onOpenStudioWrite = () => {
      setMyListsPickerOpen(false);
      setStudioModeOpen(true);
      window.setTimeout(() => {
        const el = studioWriteInputRef.current;
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.focus();
        }
      }, 140);
    };
    window.addEventListener('youapp:open-studio-write', onOpenStudioWrite);
    return () => window.removeEventListener('youapp:open-studio-write', onOpenStudioWrite);
  }, []);
  const [studioBgTrack, setStudioBgTrack] = useState<BackgroundAudioTrack | null>(() =>
    getBackgroundAudioTrack()
  );
  useEffect(() => subscribeBackgroundAudio(setStudioBgTrack), []);
  const [retroTvBw, setRetroTvBw] = useState(false);
  const [retroTvPowerOff, setRetroTvPowerOff] = useState(false);
  const [retroTvStaticPulse, setRetroTvStaticPulse] = useState(0);
  const [retroTvVolume, setRetroTvVolume] = useState(75);
  const [viewMode, setViewMode] = useState<'single' | 'mosaic' | 'you4'>('single');
  const [you4AudioSlot, setYou4AudioSlot] = useState<number>(0);
  const [you4Offset, setYou4Offset] = useState<number>(0);
  const you4AudioSlotRef = useRef<number>(0);
  you4AudioSlotRef.current = you4AudioSlot;
  const you4IframesRef = useRef<(HTMLIFrameElement | null)[]>([]);
  const you4VideosRef = useRef<(HTMLVideoElement | null)[]>([]);
  const you4ProgressRef = useRef<{ currentTime: number; duration: number; playing: boolean }[]>([
    { currentTime: 0, duration: 0, playing: true },
    { currentTime: 0, duration: 0, playing: true },
    { currentTime: 0, duration: 0, playing: true },
    { currentTime: 0, duration: 0, playing: true }
  ]);

  // Escucha los eventos de tiempo/duración de los 4 iframes de YouTube en modo YOU4
  // y sincroniza la SmartBar con la pantalla que está desmutada (you4AudioSlot)
  useEffect(() => {
    if (viewMode !== 'you4') return;

    const requestListening = () => {
      for (let i = 0; i < 4; i++) {
        const win = you4IframesRef.current[i]?.contentWindow;
        if (!win) continue;
        try {
          win.postMessage(JSON.stringify({ event: 'listening', id: i, channel: 'widget' }), '*');
        } catch {
          // ignore
        }
      }
    };

    const onMessage = (ev: MessageEvent) => {
      if (typeof ev.data !== 'string' || !ev.data.startsWith('{')) return;
      let parsed: any;
      try {
        parsed = JSON.parse(ev.data);
      } catch {
        return;
      }
      if (!parsed || parsed.event !== 'infoDelivery' || !parsed.info) return;
      const slotIdx = you4IframesRef.current.findIndex((f) => f && f.contentWindow === ev.source);
      if (slotIdx < 0 || slotIdx > 3) return;

      const cur = you4ProgressRef.current[slotIdx] || { currentTime: 0, duration: 0, playing: true };
      const ct = typeof parsed.info.currentTime === 'number' ? parsed.info.currentTime : cur.currentTime;
      const dur =
        typeof parsed.info.duration === 'number' && parsed.info.duration > 0
          ? parsed.info.duration
          : cur.duration;
      const playing =
        typeof parsed.info.playerState === 'number'
          ? parsed.info.playerState === 1 || parsed.info.playerState === 3
          : cur.playing;

      you4ProgressRef.current[slotIdx] = { currentTime: ct, duration: dur, playing };

      if (slotIdx === you4AudioSlotRef.current) {
        usePlayerStore.getState().setProgress(ct, dur > 0 ? dur : 240);
        if (typeof parsed.info.playerState === 'number') {
          usePlayerStore
            .getState()
            .setPlaybackState(parsed.info.playerState === 2 ? 'paused' : 'playing');
        }
      }
    };

    window.addEventListener('message', onMessage);
    const t1 = window.setTimeout(requestListening, 600);
    const t2 = window.setTimeout(requestListening, 1800);
    return () => {
      window.removeEventListener('message', onMessage);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [viewMode, you4Offset]);

  const handleYou4Seek = useCallback((seconds: number) => {
    const slotIdx = you4AudioSlotRef.current;
    const safeSec = Math.max(0, seconds);
    const cur = you4ProgressRef.current[slotIdx] || { currentTime: 0, duration: 240, playing: true };
    you4ProgressRef.current[slotIdx] = { ...cur, currentTime: safeSec };
    usePlayerStore.getState().setProgress(safeSec, cur.duration > 0 ? cur.duration : 240);

    const iframe = you4IframesRef.current[slotIdx];
    if (iframe?.contentWindow) {
      try {
        iframe.contentWindow.postMessage(
          JSON.stringify({ event: 'command', func: 'seekTo', args: [safeSec, true] }),
          '*'
        );
      } catch {
        // ignore
      }
    }
    const vid = you4VideosRef.current[slotIdx];
    if (vid) {
      vid.currentTime = safeSec;
    }
  }, []);

  const handleSelectYou4Audio = useCallback((slotIdx: number) => {
    setYou4AudioSlot(slotIdx);
    you4AudioSlotRef.current = slotIdx;
    // Actualiza la SmartBar al instante con el tiempo/duración del cuadro desmutado
    const vidEl = you4VideosRef.current[slotIdx];
    if (vidEl && Number.isFinite(vidEl.duration) && vidEl.duration > 0) {
      usePlayerStore.getState().setProgress(vidEl.currentTime || 0, vidEl.duration);
      usePlayerStore.getState().setPlaybackState(vidEl.paused ? 'paused' : 'playing');
    } else {
      const snap = you4ProgressRef.current[slotIdx];
      if (snap) {
        usePlayerStore
          .getState()
          .setProgress(snap.currentTime, snap.duration > 0 ? snap.duration : 240);
        usePlayerStore.getState().setPlaybackState(snap.playing ? 'playing' : 'paused');
      }
    }
    // Audio exclusivo instantáneo vía YouTube postMessage + HTML5 video (sin recargar iframes)
    for (let i = 0; i < 4; i++) {
      const iframe = you4IframesRef.current[i];
      if (iframe?.contentWindow) {
        try {
          iframe.contentWindow.postMessage(
            JSON.stringify({ event: 'command', func: i === slotIdx ? 'unMute' : 'mute', args: [] }),
            '*'
          );
          if (i === slotIdx) {
            iframe.contentWindow.postMessage(
              JSON.stringify({ event: 'command', func: 'setVolume', args: [100] }),
              '*'
            );
            iframe.contentWindow.postMessage(
              JSON.stringify({ event: 'command', func: 'playVideo', args: [] }),
              '*'
            );
          }
        } catch {
          // ignore
        }
      }
      const vid = you4VideosRef.current[i];
      if (vid) {
        vid.muted = i !== slotIdx;
        if (i === slotIdx) void vid.play().catch(() => {});
      }
    }
  }, []);
  const [mobileTab, setMobileTab] = useState<MobileTab>('schedule');
  const [quick15Only, setQuick15Only] = useState<boolean>(requestedQuick15Param);
  const [followedCuratedIds, setFollowedCuratedIds] = useState<string[]>(
    () => readCuratedPilotState().followedSignalIds
  );
  const [curatedToast, setCuratedToast] = useState<string | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isAntennaModalOpen, setIsAntennaModalOpen] = useState(false);
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [alertsEnabled, setAlertsEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return localStorage.getItem(`youapp_signal_alerts_${activeSignal?.id || 'default'}`) === '1';
    } catch {
      return false;
    }
  });
  const isFollowInvitePrompt = searchParams.get('follow') === '1';
  const incomingBridgeSource = searchParams.get('src');
  const incomingFromSignalId = searchParams.get('from_signal');
  const incomingRepOutId = searchParams.get('rep_out');
  const incomingRepInId = searchParams.get('rep_in');
  const handledDeepVideoRef = useRef<string | null>(null);

  // Registra visita real de procedencia cuando alguien llega desde un enlace etiquetado de redes o repetidoras
  useEffect(() => {
    const sigParam =
      searchParams.get('signal')?.trim() ||
      searchParams.get('shareName')?.trim() ||
      activeSignal?.id ||
      '';
    if (!sigParam) return;
    if (
      searchParams.get('sharedSignal') === '1' ||
      searchParams.get('follow') === '1' ||
      incomingBridgeSource ||
      incomingFromSignalId
    ) {
      const fromMeta = incomingFromSignalId ? findSignal100ById(incomingFromSignalId) : null;
      recordBridgeVisit(
        sigParam,
        incomingBridgeSource || (incomingFromSignalId ? 'repetidora' : null),
        incomingFromSignalId,
        fromMeta?.title || undefined
      );
    }
  }, [searchParams, incomingBridgeSource, incomingFromSignalId, activeSignal?.id]);

  // Si el enlace de invitación trae ?v=<videoId>, abre directamente ese video dentro de Mi Señal
  useEffect(() => {
    const vParam = searchParams.get('v')?.trim();
    if (!vParam || !activeSignal || handledDeepVideoRef.current === vParam) return;
    const match = activeSignal.schedule.find(
      (b) => b.contentItem.providerId === vParam || b.contentItem.id === vParam
    );
    if (match) {
      handledDeepVideoRef.current = vParam;
      jumpTo(match.id);
    }
  }, [searchParams, activeSignal, jumpTo]);

  const handleToggleSignalAlerts = async () => {
    const storageKey = `youapp_signal_alerts_${activeSignal?.id || 'default'}`;
    if (alertsEnabled) {
      setAlertsEnabled(false);
      try {
        localStorage.removeItem(storageKey);
      } catch {
        // ignore
      }
      setCuratedToast('Avisos de esta señal desactivados.');
      return;
    }
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setCuratedToast(
        'En iPhone/Safari agregá YOUAPP a tu pantalla de inicio (Compartir → Añadir a inicio) para habilitar avisos web.'
      );
      return;
    }
    try {
      const perm =
        Notification.permission === 'granted'
          ? 'granted'
          : await Notification.requestPermission();
      if (perm === 'granted') {
        setAlertsEnabled(true);
        try {
          localStorage.setItem(storageKey, '1');
        } catch {
          // ignore
        }
        setCuratedToast(`Avisos activados para «${activeSignal?.name || 'Mi Señal'}».`);
      } else {
        setCuratedToast('Permiso de notificaciones no concedido en tu navegador.');
      }
    } catch {
      setCuratedToast('No se pudieron activar las notificaciones en este navegador.');
    }
  };
  const [quickUrlInput, setQuickUrlInput] = useState('');
  const [isAddingUrl, setIsAddingUrl] = useState(false);
  const [expandedChannels, setExpandedChannels] = useState<Record<string, boolean>>({});
  const [channelFilter, setChannelFilter] = useState<'all' | 'live' | 'new'>('all');
  const [watchedVideoIds, setWatchedVideoIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem('youapp_watched_videos_v1');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [channelSnapshots, setChannelSnapshots] = useState<Record<string, ChannelGridSnapshot>>({});
  const fetchedChannelKeysRef = useRef<Set<string>>(new Set());
  const [signalBrandingMap, setSignalBrandingMap] = useState<Record<string, SignalBrandingEntry>>(
    () => readAllSignalBranding()
  );
  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);
  const coverFileInputRef = useRef<HTMLInputElement | null>(null);
  const [isEditingSignalName, setIsEditingSignalName] = useState(false);
  const [signalNameDraft, setSignalNameDraft] = useState('');
  const signalNameInputRef = useRef<HTMLInputElement | null>(null);
  const [switchableSignals, setSwitchableSignals] = useState<UserSignalSummary[]>([]);
  const [showSignalSwitcher, setShowSignalSwitcher] = useState(false);
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [showToolsMenu, setShowToolsMenu] = useState(false);
  const [isStageExpanded, setIsStageExpanded] = useState(false);
  const [isFloatingMini, setIsFloatingMini] = useState(false);
  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [lyricsData, setLyricsData] = useState<SyncedLyricsResult | null>(null);
  const [lyricsTrackKey, setLyricsTrackKey] = useState('');
  const liveCurrentTimeSec = usePlayerStore((s) => s.currentTime);
  useLandscapeAutoFullscreen(true, setIsStageExpanded);
  const [isCastOpen, setIsCastOpen] = useState(false);
  const [castTargetCodeInput, setCastTargetCodeInput] = useState('');
  const [connectedCastCode, setConnectedCastCode] = useState<string | null>(null);
  const [isReceivingCast, setIsReceivingCast] = useState(false);
  const [myTvCode] = useState(() => String(Math.floor(1000 + Math.random() * 9000)));
  const castSenderBridgeRef = useRef<RemoteBridge | null>(null);
  const castBoxRef = useRef<HTMLDivElement | null>(null);
  const [accountTvPin, setAccountTvPin] = useState<string | null>(null);
  const [googleCastDeviceName, setGoogleCastDeviceName] = useState<string | null>(() =>
    getActiveGoogleCastDeviceName()
  );
  const lastSyncedCastKeyRef = useRef<string>('');

  useEffect(() => {
    let alive = true;
    void resolveAccountTvPin().then((pin) => {
      if (alive && pin) setAccountTvPin(pin);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    // Precargar Google Cast Web Sender SDK en PC para apertura instantánea en 0 ms al tocar Cast
    void loadGoogleCastSenderSdk();
    const onNativeCastState = (ev: Event) => {
      const detail = (ev as CustomEvent<{ connected?: boolean; deviceName?: string }>).detail;
      if (detail?.connected) {
        const name = detail.deviceName || 'Tu TV Chromecast';
        setGoogleCastDeviceName(name);
        setCuratedToast(`📺 Transmitiendo tu Onda en ${name}`);
      } else {
        setGoogleCastDeviceName(null);
      }
    };
    window.addEventListener('youapp-native-cast-state', onNativeCastState);
    return () => window.removeEventListener('youapp-native-cast-state', onNativeCastState);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isStageExpanded) {
        setIsStageExpanded(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isStageExpanded]);

  useEffect(() => {
    if (!isCastOpen) return;
    const onDown = (e: MouseEvent) => {
      if (castBoxRef.current && !castBoxRef.current.contains(e.target as Node)) {
        setIsCastOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [isCastOpen]);

  useEffect(() => {
    return () => {
      castSenderBridgeRef.current?.destroy();
      castSenderBridgeRef.current = null;
    };
  }, []);

  const handleChromeNativeCast = async () => {
    setIsCastOpen(false);
    const waveTracks = (activeSignal?.schedule || [])
      .filter((b) => !isWaveThoughtBlock(b))
      .map((b) => {
        const ci = b.contentItem as any;
        return {
          videoId: ci?.providerId || ci?.id || '',
          title: b.contentItem?.title || 'Video',
          channelName: ci?.channelTitle || ci?.channelName || activeSignal?.name || 'youapptv'
        };
      })
      .filter((t) => Boolean(t.videoId));
    const currentVid = currentBlock
      ? String((currentBlock.contentItem as any)?.providerId || currentBlock.contentItem?.id || '')
      : '';
    const startIndex = Math.max(0, waveTracks.findIndex((t) => t.videoId === currentVid));
    const remoteSyncPin =
      accountTvPin ||
      (() => {
        try {
          return localStorage.getItem('youapp_remote_last_pin') || '1234';
        } catch {
          return '1234';
        }
      })();
    const initialWavePayload =
      waveTracks.length > 0
        ? {
            action: 'LOAD_WAVE',
            payload: {
              signalName: activeSignal?.name || 'Mi Señal',
              tracks: waveTracks,
              startIndex,
              remotePin: remoteSyncPin
            }
          }
        : undefined;

    // 1. Google Cast SDK oficial (Android nativo o Chrome/Edge escritorio · App ID 05278D52 -> youapptv.com/tele)
    const castRes = await requestGoogleCastSession(initialWavePayload);
    if (castRes.ok) {
      if (castRes.pendingPicker) {
        // El selector nativo de Android ya se abrió y enviará LOAD_WAVE al elegir la TV
        return;
      }
      setGoogleCastDeviceName(castRes.deviceName || 'Chromecast TV');
      setCuratedToast(`📺 Transmitiendo tu Onda en ${castRes.deviceName || 'Chromecast TV'}`);
      if (waveTracks.length > 0) {
        window.setTimeout(() => {
          void sendGoogleCastMessage('LOAD_WAVE', {
            signalName: activeSignal?.name || 'Mi Señal',
            tracks: waveTracks,
            startIndex
          });
        }, 700);
      }
      return;
    }
    if (castRes.error === 'cancelled') return;

    // 2. En móvil web no disparar PresentationRequest genérico (Chrome abre página de ayuda de Google)
    setCuratedToast(
      castRes.error || 'No se encontraron Chromecast o Smart TVs activos en tu Wi-Fi.'
    );
  };

  const connectCastToCode = (rawCode: string) => {
    const code = rawCode.replace(/\D/g, '').slice(0, 6);
    if (code.length < 4) {
      setCuratedToast('Ingresá el código de 4 dígitos que aparece en youapptv.com/tele.');
      return;
    }
    castSenderBridgeRef.current?.destroy();
    const bridge = new RemoteBridge(code, 'remote');
    castSenderBridgeRef.current = bridge;
    setConnectedCastCode(code);
    setIsCastOpen(false);
    setCuratedToast(`📺 Transmitiendo tu Onda completa a TV ${code}.`);

    // Enviar la Onda completa (todos los videos de la señal + índice actual) + fallback single item
    const waveTracks = (activeSignal?.schedule || [])
      .filter((b) => !isWaveThoughtBlock(b))
      .map((b) => {
        const ci = b.contentItem as any;
        return {
          videoId: ci?.providerId || ci?.id || '',
          title: b.contentItem?.title || 'Video',
          channelName: ci?.channelTitle || ci?.channelName || activeSignal?.name || 'youapptv'
        };
      })
      .filter((t) => Boolean(t.videoId));

    const currentVid = currentBlock
      ? String((currentBlock.contentItem as any)?.providerId || currentBlock.contentItem?.id || '')
      : '';
    const startIndex = Math.max(0, waveTracks.findIndex((t) => t.videoId === currentVid));

    if (waveTracks.length > 0) {
      bridge.sendAction('LOAD_WAVE', {
        signalName: activeSignal?.name || 'Mi Señal',
        tracks: waveTracks,
        startIndex
      });
    } else if (currentBlock) {
      const itemAny = currentBlock.contentItem as any;
      bridge.sendAction('MITV_PLAY_ITEM', {
        item: {
          id: currentBlock.id,
          provider: itemAny.provider || 'youtube',
          providerId: itemAny.providerId || itemAny.id,
          title: currentBlock.contentItem.title,
          author: itemAny.channelTitle || itemAny.channelName || activeSignal?.name || 'Mi Señal',
          thumbnailUrl: activeBlockThumb,
          sourceUrl:
            itemAny.videoUrl ||
            `https://www.youtube.com/watch?v=${itemAny.providerId || itemAny.id}`
        }
      });
    }
  };

  const handleConnectCastCode = (e: React.FormEvent) => {
    e.preventDefault();
    connectCastToCode(castTargetCodeInput);
  };

  const handleDisconnectCast = () => {
    if (googleCastDeviceName) {
      endGoogleCastSession();
      setGoogleCastDeviceName(null);
    }
    castSenderBridgeRef.current?.destroy();
    castSenderBridgeRef.current = null;
    setConnectedCastCode(null);
    setCuratedToast('Transmisión finalizada.');
  };
  const [continuousChannelMode, setContinuousChannelMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const saved = localStorage.getItem('youapp_continuous_channel_mode_v1');
    return saved === null ? true : saved === '1';
  });
  const [followedUserSignalIds, setFollowedUserSignalIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem('youapp_followed_user_signals_v1');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [redVivaTrial, setRedVivaTrial] = useState<RedVivaTrial | null>(
    () => readRedVivaState().activeTrial
  );
  const [showMediaDrawer, setShowMediaDrawer] = useState(false);
  const [showToolsDrawer, setShowToolsDrawer] = useState(false);
  const [signalMediaBundle, setSignalMediaBundle] = useState<SignalMediaBundle>(() =>
    readSignalMediaBundle(activeSignal?.id || 'justicia-social-signal-1')
  );
  const [signalEventMeta, setSignalEventMeta] = useState<SignalEventMeta | null>(() =>
    readSignalEventMeta(activeSignal?.id || 'justicia-social-signal-1')
  );
  const [eventCoverageOpenTick, setEventCoverageOpenTick] = useState(0);
  const [playingGridAudio, setPlayingGridAudio] = useState<SignalAudioSource | null>(null);
  const [isGridAudioPlaying, setIsGridAudioPlaying] = useState(false);
  const gridAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const id = activeSignal?.id || 'justicia-social-signal-1';
    setSignalMediaBundle(readSignalMediaBundle(id));
    setSignalEventMeta(readSignalEventMeta(id));
  }, [activeSignal?.id]);

  const handleToggleGridAudio = (item: SignalAudioSource) => {
    if (!isPlayableAudioUrl(item.streamUrl)) {
      window.open(item.originUrl || item.streamUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    const el = gridAudioRef.current;
    if (!el) return;
    if (playingGridAudio?.id === item.id) {
      if (isGridAudioPlaying) {
        el.pause();
        setIsGridAudioPlaying(false);
      } else {
        playerRef.current?.pause();
        el.play()
          .then(() => setIsGridAudioPlaying(true))
          .catch(() => setIsGridAudioPlaying(false));
      }
      return;
    }
    playerRef.current?.pause();
    setPlayingGridAudio(item);
    el.pause();
    el.src = item.streamUrl;
    el.load();
    el.play()
      .then(() => setIsGridAudioPlaying(true))
      .catch(() => {
        setIsGridAudioPlaying(false);
        setCuratedToast('No se pudo reproducir ese stream directo. Podés abrir la fuente original.');
      });
  };

  // #3: Sincronización inicial con la nube (Supabase: señales + branding PC ↔ Celular)
  useEffect(() => {
    let cancelled = false;
    loadCloudSignalsForUser()
      .then((cloudSignals) => {
        if (!cancelled && cloudSignals.length > 0) {
          const isIncomingSharedOrSync = Boolean(
            searchParams.get('sharedSignal') === '1' ||
              searchParams.get('sync') ||
              searchParams.get('ids')
          );
          mergeCloudSignals(cloudSignals, { preserveActive: isIncomingSharedOrSync });
        }
      })
      .catch(() => {});

    loadCloudBranding()
      .then((cloudBranding) => {
        if (!cancelled && Object.keys(cloudBranding).length > 0) {
          setSignalBrandingMap((prev) => {
            const merged = { ...cloudBranding, ...prev };
            writeAllSignalBranding(merged);
            return merged;
          });
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [mergeCloudSignals]);

  // #4: Si llega por enlace compartido de señal completa (?signal=...&sharedSignal=1), intenta cargarla desde la nube
  // (Solo si NO trae ?ids=... ni ?sync=..., porque esos traen la lista exacta del emisor y no deben pisarse)
  useEffect(() => {
    if (!isSharedSignalView || !requestedSignalParam) return;
    if (searchParams.get('ids') || searchParams.get('sync')) return;
    if (findCuratedSignalById(requestedSignalParam)) return;
    loadPublicSignalById(requestedSignalParam)
      .then((pubSig) => {
        if (pubSig) setSignal(pubSig, { saveToOwn: false });
      })
      .catch(() => {});
  }, [isSharedSignalView, requestedSignalParam, searchParams, setSignal]);

  const removeSavedSignal = useSignalStore((s) => s.removeSavedSignal);
  const saveSignalToOwn = useSignalStore((s) => s.saveSignalToOwn);
  const savedSignalsById = useSignalStore((s) => s.savedSignalsById);
  const savedSignalsCount = useSignalStore((s) => Object.keys(s.savedSignalsById || {}).length);

  useEffect(() => {
    listMyOwnSignals()
      .then(setSwitchableSignals)
      .catch(() => {});
  }, [activeSignal?.id, activeSignal?.name, savedSignalsCount]);

  useEffect(() => {
    setIsEditingSignalName(false);
  }, [activeSignal?.id]);

  const startEditingSignalName = () => {
    setSignalNameDraft(activeSignal?.name || 'Mi Señal Personal');
    setIsEditingSignalName(true);
    window.setTimeout(() => {
      signalNameInputRef.current?.focus();
      signalNameInputRef.current?.select();
    }, 10);
  };

  const commitSignalName = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = signalNameDraft.trim();
    if (!cleaned) {
      setIsEditingSignalName(false);
      return;
    }
    renameSignal(cleaned);
    setIsEditingSignalName(false);
    setCuratedToast(`Nombre de tu señal actualizado a "${cleaned}".`);
  };

  const activeSignalKey = activeSignal?.id || 'justicia-social-signal-1';
  const activeBranding = signalBrandingMap[activeSignalKey] || {};
  // Mi Señal mantiene su propia identidad independiente de los canales que incluye:
  // solo muestra portada/avatar cuando el dueño los sube expresamente.
  const resolvedTopCover = activeBranding.coverDataUrl;
  const resolvedTopAvatar = activeBranding.avatarDataUrl;

  const handleUploadBrandingImage = async (
    kind: 'avatar' | 'cover',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(
        file,
        kind === 'avatar' ? 256 : 960,
        kind === 'avatar' ? 256 : 360
      );
      setSignalBrandingMap((prev) => {
        const next = {
          ...prev,
          [activeSignalKey]: {
            ...(prev[activeSignalKey] || {}),
            ...(kind === 'avatar' ? { avatarDataUrl: dataUrl } : { coverDataUrl: dataUrl })
          }
        };
        writeAllSignalBranding(next);
        void syncCloudBranding(next);
        return next;
      });
      setCuratedToast(
        kind === 'avatar' ? 'Foto de perfil de la señal actualizada.' : 'Foto de portada de la señal actualizada.'
      );
    } catch {
      setCuratedToast('No se pudo cargar esa imagen. Probá con JPG o PNG.');
    }
  };
  const [isFallbackMoments, setIsFallbackMoments] = useState(false);
  const youappPlayerUser = useYouAppPlayerUser();
  const signalClipboard = useSignalClipboard();
  const [isGeneratingSurprise, setIsGeneratingSurprise] = useState(false);
  const [msTimeMachineOpen, setMsTimeMachineOpen] = useState(false);
  const [msBuildingQuickDot, setMsBuildingQuickDot] = useState<
    null | 'timemachine' | 'cine' | 'oro' | 'sorprendeme' | 'diamante' | 'joyas'
  >(null);

  const handleMsLaunchTimeMachine = useCallback(
    async (sel: TimeMachineSelection) => {
      if (msBuildingQuickDot) return;
      setMsBuildingQuickDot('timemachine');
      setCuratedToast(`🌍 Viajando a ${sel.countryLabel} (${sel.decade})…`);
      try {
        if (sel.vaultTag) {
          const vaultRes = await buildExquisiteHiddenGemsSignal(12, sel.vaultTag, { decade: sel.decade });
          if (vaultRes && vaultRes.signal && vaultRes.videoCount >= 6) {
            const renamed = {
              ...vaultRes.signal,
              name: sel.signalTitle,
              prompt: `Máquina del Tiempo ATLAS · ${sel.countryLabel} (${sel.decade}) · 100 % ${sel.countryLabel}`,
              schedule: (vaultRes.signal.schedule || []).map((blk, idx) => ({
                ...blk,
                topic: `${sel.signalTitle} · #${idx + 1}`
              }))
            };
            useSignalStore.getState().setSignal(renamed, { saveToOwn: false });
            setMsTimeMachineOpen(false);
            navigate(`/misenal1?signal=${encodeURIComponent(renamed.id)}&autoplay=1`);
            return;
          }
        }
        const draft = await buildAtlasDraftSignal({
          topic: sel.query,
          style: 'musica',
          count: 12,
          bypassCache: true
        });
        if (draft && draft.videos?.length) {
          const sig = convertAtlasDraftToCustomSignal(draft, sel.signalTitle, {
            subtitle: `Máquina del Tiempo ATLAS · ${sel.countryLabel} (${sel.decade})`,
            visibility: 'public'
          });
          useSignalStore.getState().setSignal(sig, { saveToOwn: false });
          setMsTimeMachineOpen(false);
          navigate(`/misenal1?signal=${encodeURIComponent(sig.id)}&autoplay=1`);
        }
      } catch {
        setCuratedToast('No se pudo armar ese viaje ahora.');
      } finally {
        setMsBuildingQuickDot(null);
      }
    },
    [msBuildingQuickDot, navigate]
  );

  const handleMsLaunchCineOro = useCallback(async () => {
    if (msBuildingQuickDot) return;
    setMsBuildingQuickDot('cine');
    setCuratedToast('🎬 Abriendo Cine Oro · películas y documentales completos…');
    try {
      const res = await buildCineOroSignal(10);
      if (res && res.signal) {
        useSignalStore.getState().setSignal(res.signal, { saveToOwn: false });
        navigate(`/misenal1?signal=${encodeURIComponent(res.signal.id)}&autoplay=1`);
      } else {
        setCuratedToast('No se pudo abrir Cine Oro en este momento.');
      }
    } catch {
      setCuratedToast('No se pudo abrir Cine Oro en este momento.');
    } finally {
      setMsBuildingQuickDot(null);
    }
  }, [msBuildingQuickDot, navigate]);

  const handleMsLaunchMusicaOro = useCallback(async () => {
    if (msBuildingQuickDot) return;
    setMsBuildingQuickDot('oro');
    setCuratedToast('🏆 Abriendo Música Oro · joyas sin repetir hoy…');
    try {
      const res = await buildExquisiteHiddenGemsSignal(12, 'musica oro');
      if (res && res.signal) {
        useSignalStore.getState().setSignal(res.signal, { saveToOwn: false });
        navigate(`/misenal1?signal=${encodeURIComponent(res.signal.id)}&autoplay=1`);
      } else {
        setCuratedToast('No se pudo abrir Música Oro en este momento.');
      }
    } catch {
      setCuratedToast('No se pudo abrir Música Oro en este momento.');
    } finally {
      setMsBuildingQuickDot(null);
    }
  }, [msBuildingQuickDot, navigate]);

  const handleMsLaunchSorprendeme = useCallback(async () => {
    if (msBuildingQuickDot) return;
    setMsBuildingQuickDot('sorprendeme');
    setCuratedToast('✨ ATLAS armando una señal sorpresa para vos…');
    try {
      const res = await buildExquisiteHiddenGemsSignal(12);
      if (res && res.signal) {
        useSignalStore.getState().setSignal(res.signal, { saveToOwn: false });
        navigate(`/misenal1?signal=${encodeURIComponent(res.signal.id)}&autoplay=1`);
      } else {
        setCuratedToast('No se pudo armar la señal sorpresa ahora.');
      }
    } catch {
      setCuratedToast('No se pudo armar la señal sorpresa ahora.');
    } finally {
      setMsBuildingQuickDot(null);
    }
  }, [msBuildingQuickDot, navigate]);

  const handleMsLaunchDiamante = useCallback(async () => {
    if (msBuildingQuickDot) return;
    setMsBuildingQuickDot('diamante');
    setCuratedToast('💎 Abriendo Música Diamante · la élite curada de YOUAPP…');
    try {
      const spec = matchVaultFromSpokenText('música diamante');
      const sig = spec ? await buildCuratedVaultSignal(spec) : null;
      if (sig && sig.schedule?.length) {
        useSignalStore.getState().setSignal(sig, { saveToOwn: false });
        navigate(`/misenal1?signal=${encodeURIComponent(sig.id)}&autoplay=1`);
      } else {
        setCuratedToast('No se pudo abrir Música Diamante ahora.');
      }
    } catch {
      setCuratedToast('No se pudo abrir Música Diamante ahora.');
    } finally {
      setMsBuildingQuickDot(null);
    }
  }, [msBuildingQuickDot, navigate]);

  const handleMsLaunchJoyas = useCallback(async () => {
    if (msBuildingQuickDot) return;
    setMsBuildingQuickDot('joyas');
    setCuratedToast('✨ Abriendo Joyas · bóveda curada en vinilo…');
    try {
      const res = await buildExquisiteHiddenGemsSignal(12);
      if (res && res.signal) {
        useSignalStore.getState().setSignal(res.signal, { saveToOwn: false });
        navigate(`/misenal1?signal=${encodeURIComponent(res.signal.id)}&autoplay=1`);
      } else {
        setCuratedToast('No se pudo abrir Joyas en este momento.');
      }
    } catch {
      setCuratedToast('No se pudo abrir Joyas en este momento.');
    } finally {
      setMsBuildingQuickDot(null);
    }
  }, [msBuildingQuickDot, navigate]);

  const msCrystalDotsBlock = (
    <div className="ms-crystal-tiles" aria-label="Accesos rápidos de ATLAS">
      <button
        type="button"
        className="ms-crystal-tile"
        disabled={Boolean(msBuildingQuickDot)}
        onClick={() => void handleMsLaunchJoyas()}
        title="Bóveda completa de 20.900+ joyas ocultas en vinilo"
      >
        <span className="ms-crystal-dot-ring" aria-hidden="true">
          <Star size={16} strokeWidth={1.6} />
        </span>
        <span className="ms-crystal-label">
          {msBuildingQuickDot === 'joyas' ? 'Abriendo…' : 'Joyas'}
        </span>
      </button>

      <button
        type="button"
        className="ms-crystal-tile is-diamond"
        disabled={Boolean(msBuildingQuickDot)}
        onClick={() => void handleMsLaunchDiamante()}
        title="Música Diamante · La élite curada de YOUAPP"
      >
        <span className="ms-crystal-dot-ring is-diamond" aria-hidden="true">
          <Gem size={16} strokeWidth={1.6} color="#7dd3fc" />
        </span>
        <span className="ms-crystal-label">
          {msBuildingQuickDot === 'diamante' ? 'Abriendo…' : 'Diamante'}
        </span>
      </button>

      <button
        type="button"
        className="ms-crystal-tile"
        disabled={Boolean(msBuildingQuickDot)}
        onClick={() => navigate('/disqueria')}
        title="Explorar Disquería YOUAPP · géneros, décadas y países"
      >
        <span className="ms-crystal-dot-ring" aria-hidden="true">
          <Disc3 size={16} strokeWidth={1.6} />
        </span>
        <span className="ms-crystal-label">Disquería</span>
      </button>

      <button
        type="button"
        className="ms-crystal-tile"
        disabled={Boolean(msBuildingQuickDot)}
        onClick={() => void handleMsLaunchCineOro()}
        title="ATLAS Cinéfilo · películas y documentales completos verificados"
      >
        <span className="ms-crystal-dot-ring" aria-hidden="true">
          <Film size={16} strokeWidth={1.6} />
        </span>
        <span className="ms-crystal-label">
          {msBuildingQuickDot === 'cine' ? 'Abriendo…' : 'Cine'}
        </span>
      </button>
    </div>
  );
  const [controlsVisible, setControlsVisible] = useState(true);
  const hideTimerRef = useRef<number | null>(null);
  const [previewBlockId, setPreviewBlockId] = useState<string | null>(null);
  const previewTimerRef = useRef<number | null>(null);

  const startPillPreview = useCallback((blockId: string) => {
    if (previewTimerRef.current) window.clearTimeout(previewTimerRef.current);
    previewTimerRef.current = window.setTimeout(() => {
      setPreviewBlockId(blockId);
    }, 220);
  }, []);

  const stopPillPreview = useCallback((blockId?: string) => {
    if (previewTimerRef.current) {
      window.clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    setPreviewBlockId((cur) => (!blockId || cur === blockId ? null : cur));
  }, []);

  useEffect(() => {
    return () => {
      if (previewTimerRef.current) window.clearTimeout(previewTimerRef.current);
    };
  }, []);

  const [moments, setMoments] = useState<VideoMoment[]>([]);
  const [signalMemberships, setSignalMemberships] = useState<SignalMembershipItem[]>([]);
  const [infiniteRadioEnabled, setInfiniteRadioEnabled] = useState<boolean>(true);
  const [extendingInfiniteRadio, setExtendingInfiniteRadio] = useState<boolean>(false);
  const infiniteExtendingRef = useRef<boolean>(false);
  const currentBlock = activeSignal?.schedule[currentBlockIndex] || null;

  // Sincronización automática estilo YouTube: si el celular cambia de video o señal estando conectado a la TV,
  // actualiza la TV al instante y pausa el audio local en el teléfono para no duplicar sonido.
  useEffect(() => {
    if (!googleCastDeviceName && !connectedCastCode) {
      lastSyncedCastKeyRef.current = '';
      return;
    }
    const waveTracks = (activeSignal?.schedule || [])
      .filter((b) => !isWaveThoughtBlock(b))
      .map((b) => {
        const ci = b.contentItem as any;
        return {
          videoId: ci?.providerId || ci?.id || '',
          title: b.contentItem?.title || 'Video',
          channelName: ci?.channelTitle || ci?.channelName || activeSignal?.name || 'youapptv'
        };
      })
      .filter((t) => Boolean(t.videoId));
    if (waveTracks.length === 0) return;

    const currentVid = currentBlock
      ? String((currentBlock.contentItem as any)?.providerId || currentBlock.contentItem?.id || '')
      : '';
    const startIndex = Math.max(0, waveTracks.findIndex((t) => t.videoId === currentVid));
    const syncKey = `${googleCastDeviceName || connectedCastCode}|${activeSignal?.id || ''}|${currentVid}|${waveTracks.length}`;
    if (lastSyncedCastKeyRef.current === syncKey) return;
    lastSyncedCastKeyRef.current = syncKey;

    try {
      void playerRef.current?.pause();
    } catch {
      // ignore
    }

    const payload = {
      signalName: activeSignal?.name || 'Mi Señal',
      tracks: waveTracks,
      startIndex
    };
    if (googleCastDeviceName) {
      void sendGoogleCastMessage('LOAD_WAVE', payload);
    } else if (connectedCastCode && castSenderBridgeRef.current) {
      castSenderBridgeRef.current.sendAction('LOAD_WAVE', payload);
    }
  }, [googleCastDeviceName, connectedCastCode, activeSignal?.id, activeSignal?.name, activeSignal?.schedule, currentBlock]);

  // Modo Studio unificado (0 IA): detecta automáticamente Vinilo (música) o TV Retro (cine/documental/noticias/TV)
  const studioAutoKind: 'vinyl' | 'tv' = useMemo(() => {
    const ci = (currentBlock?.contentItem || {}) as any;
    const rawHay = `${activeSignal?.name || ''} ${activeSignal?.prompt || ''} ${ci?.title || ''} ${ci?.channelTitle || ''}`
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    if (ci?.isLive) return 'tv';
    const isExplicitMusic = /\b(musica|rock|jazz|tango|cumbia|folklore|pop|soul|blues|clasica|joyas|cuarteto|trap|rap|concierto|recital|unplugged|tiny desk|album|cancion|canciones|bolero|salsa|bossa|reggae|flamenco|opera|vevo|video oficial|official video|remasterizado|remastered)\b/.test(
      rawHay
    );
    const isTvDocCine = /\b(cine|pelicula|peliculas|film|documental|documentales|noticia|noticias|actualidad|en vivo|tv|television|noticiero|podcast|entrevista|charla|historia|ciencia|salud|bienestar|deporte|futbol|politica|economia|naturaleza|patagonia)\b/.test(
      rawHay
    );
    if (isTvDocCine && !isExplicitMusic) return 'tv';
    const durSec = Number(currentBlock?.durationSec || ci?.durationSec || 0);
    if (durSec >= 2400 && !isExplicitMusic) return 'tv';
    return 'vinyl';
  }, [activeSignal?.name, activeSignal?.prompt, currentBlock]);

  useEffect(() => {
    setStudioManualKind(null);
  }, [activeSignal?.id]);

  const activeStudioKind: 'vinyl' | 'tv' = studioManualKind ?? studioAutoKind;
  const vinylModeOpen = studioModeOpen && activeStudioKind === 'vinyl';
  const retroTvModeOpen = studioModeOpen && activeStudioKind === 'tv';

  // Ley Universal de No-Repetición (3 días / 72 h): hidratar nube al entrar y registrar cada tema reproducido
  useEffect(() => {
    void syncTodayServedMusicFromCloud().catch(() => undefined);
  }, []);

  const liveEarRef = useRef<{
    signalId: string;
    blockId: string;
    startedAtMs: number;
    quickSkips: number;
    lastAdaptAtMs: number;
    deepenedSignalId: string;
  }>({
    signalId: '',
    blockId: '',
    startedAtMs: 0,
    quickSkips: 0,
    lastAdaptAtMs: 0,
    deepenedSignalId: ''
  });

  useEffect(() => {
    if (!currentBlock) return;
    const ci = currentBlock.contentItem as any;
    const vid = String(ci?.providerId || ci?.id || '').trim();
    const title = String(ci?.title || '').trim();
    if (vid || title) {
      recordTodayServedTracks([{ videoId: vid, title }]);
    }

    // #1 OÍDO VIVO EN TIEMPO REAL (0 IA): adapta los bloques futuros según skips rápidos (< 20s) o escucha profunda (>= 90s)
    const sig = activeSignal;
    const sigId = sig?.id || '';
    const nowMs = Date.now();
    const prev = liveEarRef.current;

    if (prev.signalId === sigId && prev.blockId && prev.blockId !== currentBlock.id && sig && isMusicInfiniteEligible) {
      const elapsedMs = nowMs - prev.startedAtMs;
      if (elapsedMs > 2200 && elapsedMs < 20000) {
        prev.quickSkips += 1;
        if (prev.quickSkips >= 2 && nowMs - prev.lastAdaptAtMs > 45000) {
          prev.quickSkips = 0;
          prev.lastAdaptAtMs = nowMs;
          void adaptUpcomingWaveBlocks({
            signal: sig,
            currentIndex: currentBlockIndex,
            mode: 'pivot_fresh',
            replaceCount: 3
          }).then((res) => {
            if (!res) return;
            const liveSig = useSignalStore.getState().activeSignal;
            if (liveSig?.id === sigId) {
              useSignalStore.getState().setSignal(res.updatedSignal, {
                preservePlayback: true,
                saveToOwn: false
              });
              setCuratedToast(res.message);
            }
          });
        }
      } else if (elapsedMs >= 90000) {
        prev.quickSkips = 0;
        if (prev.deepenedSignalId !== sigId && nowMs - prev.lastAdaptAtMs > 60000) {
          prev.deepenedSignalId = sigId;
          prev.lastAdaptAtMs = nowMs;
          void adaptUpcomingWaveBlocks({
            signal: sig,
            currentIndex: currentBlockIndex,
            mode: 'deepen_vibe',
            replaceCount: 2
          }).then((res) => {
            if (!res) return;
            const liveSig = useSignalStore.getState().activeSignal;
            if (liveSig?.id === sigId) {
              useSignalStore.getState().setSignal(res.updatedSignal, {
                preservePlayback: true,
                saveToOwn: false
              });
              setCuratedToast(res.message);
            }
          });
        }
      }
    } else if (prev.signalId !== sigId) {
      prev.quickSkips = 0;
    }

    prev.signalId = sigId;
    prev.blockId = currentBlock.id;
    prev.startedAtMs = nowMs;
  }, [currentBlock?.id]);

  const isMusicInfiniteEligible = useMemo(() => {
    if (!activeSignal) return false;
    const hay = `${activeSignal.id || ''} ${activeSignal.name || ''} ${activeSignal.prompt || ''}`.toLowerCase();
    return (
      hay.includes('vault-gems') ||
      hay.includes('atlas-rockola') ||
      hay.includes('musica') ||
      hay.includes('música') ||
      hay.includes('joya') ||
      hay.includes('oro') ||
      hay.includes('platino') ||
      hay.includes('diamante') ||
      hay.includes('rockola') ||
      hay.includes('expertos') ||
      hay.includes('resonancia') ||
      hay.includes('dj') ||
      /\b(rock|jazz|soul|blues|bossa|samba|cumbia|tango|folklore|salsa|pop|clasica|clásica|bolero|reggae|funk|chill|acustico|acústico|vinilo|best)\b/i.test(hay)
    );
  }, [activeSignal]);

  // Radio Infinita (∞): al llegar a los últimos 2 temas de una señal musical, ATLAS inyecta +12 joyas nuevas sin cortar la reproducción
  useEffect(() => {
    if (!infiniteRadioEnabled || !isMusicInfiniteEligible || !activeSignal) return;
    const sched = activeSignal.schedule || [];
    if (sched.length < 4 || sched.length >= 72) return;
    if (currentBlockIndex < sched.length - 2) return;
    if (infiniteExtendingRef.current) return;

    infiniteExtendingRef.current = true;
    setExtendingInfiniteRadio(true);
    let cancelled = false;

    const themeHint = `${activeSignal.name || ''} ${activeSignal.prompt || ''}`.trim() || 'musica oro';
    void buildExquisiteHiddenGemsSignal(12, themeHint)
      .then(async (res) => {
        const pickedRes = res || (await buildExquisiteHiddenGemsSignal(12, 'musica oro'));
        if (cancelled || !pickedRes?.signal?.schedule?.length) return;

        const liveSignal = useSignalStore.getState().activeSignal;
        if (!liveSignal || liveSignal.id !== activeSignal.id) return;

        const existingIds = new Set(
          (liveSignal.schedule || [])
            .map((b) => String(b.contentItem?.providerId || b.contentItem?.id || '').trim())
            .filter(Boolean)
        );
        const baseLen = (liveSignal.schedule || []).length;
        const freshBlocks = pickedRes.signal.schedule
          .filter((b) => {
            const vid = String(b.contentItem?.providerId || b.contentItem?.id || '').trim();
            if (!vid || existingIds.has(vid)) return false;
            existingIds.add(vid);
            return true;
          })
          .map((b, idx) => ({
            ...b,
            id: `inf-${Date.now().toString(36)}-${baseLen + idx}`,
            position: baseLen + idx,
            startOffsetSec: (baseLen + idx) * 240
          }));

        if (freshBlocks.length === 0) return;

        const extendedSignal = {
          ...liveSignal,
          schedule: [...(liveSignal.schedule || []), ...freshBlocks],
          updated_at: new Date().toISOString()
        };
        useSignalStore.getState().setSignal(extendedSignal as any, {
          saveToOwn: false,
          preservePlayback: true
        });
        setCuratedToast(`∞ Radio infinita: +${freshBlocks.length} joyas nuevas sumadas a la cola`);
      })
      .catch(() => {
        // silent fallback
      })
      .finally(() => {
        infiniteExtendingRef.current = false;
        if (!cancelled) setExtendingInfiniteRadio(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    infiniteRadioEnabled,
    isMusicInfiniteEligible,
    activeSignal?.id,
    activeSignal?.schedule?.length,
    currentBlockIndex
  ]);

  // Al abrir cualquier señal (?signal=...), enfocar directo en el reproductor y disparar autoplay
  useEffect(() => {
    if (!activeSignal?.id) return;
    if (requestedSignalParam) {
      const scrollTimer = window.setTimeout(() => {
        stageBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 160);
      const playTimer1 = window.setTimeout(() => {
        if (usePlayerStore.getState().playbackState !== 'playing') {
          void playerRef.current?.play();
        }
      }, 480);
      const playTimer2 = window.setTimeout(() => {
        if (usePlayerStore.getState().playbackState !== 'playing') {
          void playerRef.current?.play();
        }
      }, 1200);
      return () => {
        window.clearTimeout(scrollTimer);
        window.clearTimeout(playTimer1);
        window.clearTimeout(playTimer2);
      };
    }
    return undefined;
  }, [requestedSignalParam, activeSignal?.id]);

  // Audiencia aportada al creador: mide reproducciones iniciadas y segundos reales de reproducción activa
  useEffect(() => {
    if (!isPlaying || !currentBlock) return;
    const sigId = activeSignal?.id || 'default-signal';
    const ci = currentBlock.contentItem as any;
    const vid = String(ci?.providerId || ci?.id || currentBlock.id || '').trim();
    const chName = String(ci?.channelTitle || ci?.channelName || ci?.author || '').trim();
    if (!vid || !chName) return;
    const chKey = String(ci?.channelId || chName).trim();

    recordCreatorPlayStart(sigId, chKey, chName, vid);
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      recordCreatorWatchTime(sigId, chKey, chName, 15);
    }, 15000);
    return () => window.clearInterval(timer);
  }, [isPlaying, currentBlock, activeSignal?.id]);

  // Si ya estás visible en Señal viva, al cambiar de video (ej. Tango, Rock) actualiza automáticamente qué estás viendo en el mapa
  useEffect(() => {
    if (!isLiveVisible || !liveClientRef.current || !liveUserIdRef.current) return;
    const watchingTitle = currentBlock?.contentItem?.title || activeSignal?.name || undefined;
    void liveClientRef.current.setVisible({
      key: liveUserIdRef.current,
      name: liveUserNameRef.current,
      city: liveCity,
      watchingTitle,
      approxLat: liveApproxCoordsRef.current?.approxLat,
      approxLon: liveApproxCoordsRef.current?.approxLon,
      radiusKm: 7,
      joinedAt: new Date().toISOString()
    });
  }, [isLiveVisible, currentBlock?.contentItem?.title, activeSignal?.name, liveCity]);

  useEffect(() => {
    const ci = currentBlock?.contentItem as any;
    const vid =
      ci?.provider === 'youtube' ? String(ci.providerId || ci.id || '').trim() : '';
    if (!/^[A-Za-z0-9_-]{11}$/.test(vid)) {
      setPlayingVideoMeta(null);
      return;
    }
    let cancelled = false;
    setPlayingVideoMeta(null);
    fetchYouTubeVideoMeta(vid)
      .then((meta) => {
        if (!cancelled) setPlayingVideoMeta(meta);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [currentBlock?.id, currentBlock?.contentItem]);

  // Hidrata duración real, vistas y fecha de publicación (1° instantáneo desde youapp_index, 2° fallback ytmeta US$ 0)
  useEffect(() => {
    const allIds = Array.from(
      new Set(
        (activeSignal?.schedule || [])
          .map((b) => String(b?.contentItem?.providerId || b?.contentItem?.id || '').trim())
          .filter((id) => id.length >= 3)
      )
    );
    const missing = allIds.filter((id) => !gridVideoMetaMap[id]);
    if (missing.length === 0) return;

    let cancelled = false;
    const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/$/, '');
    const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

    void (async () => {
      const fromIndex: Record<
        string,
        { durationSec?: number; durationText?: string; publishedAt?: string; viewCount?: number }
      > = {};
      try {
        const { data: idxRows } = await supabase
          .from('youapp_index')
          .select('video_id,views,published_at,duration_seconds,duration_text')
          .in('video_id', missing.slice(0, 60));
        if (!cancelled && Array.isArray(idxRows)) {
          for (const r of idxRows as any[]) {
            const vid = String(r?.video_id || '').trim();
            if (!vid) continue;
            const vNum = Number(r?.views || 0);
            fromIndex[vid] = {
              durationSec: typeof r?.duration_seconds === 'number' && r.duration_seconds > 0 ? r.duration_seconds : undefined,
              durationText: typeof r?.duration_text === 'string' && r.duration_text ? r.duration_text : undefined,
              publishedAt: typeof r?.published_at === 'string' && r.published_at ? r.published_at : undefined,
              viewCount: Number.isFinite(vNum) && vNum > 0 ? vNum : undefined
            };
          }
          if (Object.keys(fromIndex).length > 0) {
            setGridVideoMetaMap((prev) => ({ ...prev, ...fromIndex }));
          }
        }
      } catch {
        // silent
      }

      if (!supabaseUrl || cancelled) return;
      const ytStillMissing = missing.filter(
        (id) =>
          /^[A-Za-z0-9_-]{11}$/.test(id) &&
          (!fromIndex[id]?.publishedAt || !fromIndex[id]?.viewCount)
      );
      for (let i = 0; i < Math.min(ytStillMissing.length, 45); i += 15) {
        if (cancelled) return;
        const chunk = ytStillMissing.slice(i, i + 15);
        try {
          const res = await fetch(
            `${supabaseUrl}/functions/v1/lecturas-rss?mode=ytmeta&ids=${encodeURIComponent(chunk.join(','))}`,
            { headers: supabaseAnonKey ? { apikey: supabaseAnonKey } : undefined }
          );
          if (!res.ok || cancelled) continue;
          const json = await res.json();
          if (json?.ok && json.items && typeof json.items === 'object') {
            setGridVideoMetaMap((prev) => {
              const next = { ...prev };
              for (const [k, rawItem] of Object.entries(json.items as Record<string, any>)) {
                const vc = Number(rawItem?.viewCount ?? rawItem?.views ?? 0);
                next[k] = {
                  ...next[k],
                  ...rawItem,
                  viewCount: Number.isFinite(vc) && vc > 0 ? vc : next[k]?.viewCount
                };
              }
              return next;
            });
          }
        } catch {
          // silent
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSignal?.id, activeSignal?.schedule?.length]);
  const currentBlockIdRef = useRef<string | null>(null);

  useEffect(() => {
    currentBlockIdRef.current = currentBlock?.id || null;
    const vid = currentBlock?.contentItem?.providerId || currentBlock?.contentItem?.id;
    if (!vid) return;
    setWatchedVideoIds((prev) => {
      if (prev.includes(vid)) return prev;
      const nextList = [vid, ...prev].slice(0, 200);
      try {
        localStorage.setItem('youapp_watched_videos_v1', JSON.stringify(nextList));
      } catch {
        // ignore quota errors
      }
      return nextList;
    });
  }, [currentBlock?.id, currentBlock?.contentItem?.id, currentBlock?.contentItem?.providerId]);

  // Auto-ocultamiento rápido del aro sobre el video mientras reproduce (< 1 segundo)
  const revealStageControls = useCallback(() => {
    setControlsVisible(true);
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
    }
    if (isPlaying && viewMode === 'single') {
      hideTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, 650);
    }
  }, [isPlaying, viewMode]);

  useEffect(() => {
    if (!isPlaying || viewMode === 'mosaic') {
      setControlsVisible(true);
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      return;
    }
    hideTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
    }, 650);
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, [isPlaying, viewMode, currentBlock?.id]);

  const [findingSimilarTrack, setFindingSimilarTrack] = useState(false);
  const [swappingBlockId, setSwappingBlockId] = useState<string | null>(null);
  const [addingArtistBlockId, setAddingArtistBlockId] = useState<string | null>(null);
  const [activeLinerNote, setActiveLinerNote] = useState<ArtistLinerNote | null>(null);
  const [launchingBridgeArtist, setLaunchingBridgeArtist] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const t = String(currentBlock?.contentItem?.title || '').trim();
    const ch = String(
      currentBlock?.contentItem?.channelTitle || (currentBlock?.contentItem as any)?.channelName || ''
    ).trim();
    const vid = String(
      currentBlock?.contentItem?.providerId || currentBlock?.contentItem?.id || ''
    ).trim();
    if (!t && !ch && !vid) {
      setActiveLinerNote(null);
      return;
    }
    setActiveLinerNote(null);
    void resolveArtistLinerNote(t, ch, vid).then((note) => {
      if (!cancelled) setActiveLinerNote(note);
    });
    return () => {
      cancelled = true;
    };
  }, [currentBlock?.id, currentBlock?.contentItem?.title, currentBlock?.contentItem?.channelTitle]);

  const handleLaunchExpertBridge = useCallback(
    async (artistName: string) => {
      if (!artistName || launchingBridgeArtist) return;
      setLaunchingBridgeArtist(artistName);
      setCuratedToast(`🔗 Cruzando puente DJ hacia ${artistName}…`);
      try {
        const draft = await buildAtlasDraftSignal({
          topic: `${artistName} musica`,
          style: 'musica',
          count: 12,
          bypassCache: true
        });
        if (draft && draft.videos?.length) {
          const sig = convertAtlasDraftToCustomSignal(draft, `🔗 ${artistName} · Puente ATLAS`, {
            subtitle: `Descubrimiento por linaje musical ATLAS`,
            visibility: 'public'
          });
          setSignal(sig, { saveToOwn: false });
          setCuratedToast(`✨ Sonando puente DJ: ${artistName} (${draft.videos.length} temas)`);
          navigate(`/misenal1?signal=${encodeURIComponent(sig.id)}&autoplay=1`);
        } else {
          setCuratedToast(`No encontramos suficientes videos de ${artistName} ahora.`);
        }
      } catch {
        setCuratedToast('No se pudo abrir ese puente musical ahora.');
      } finally {
        setLaunchingBridgeArtist(null);
      }
    },
    [launchingBridgeArtist, navigate, setSignal]
  );

  const handleSwapGridBlockWithAtlas = useCallback(
    async (block: ScheduleBlock) => {
      if (!activeSignal || swappingBlockId) return;
      const rejectedId = String(block.contentItem?.providerId || block.contentItem?.id || '').trim();
      const rejectedTitle = String(block.contentItem?.title || '').trim();
      const rejectedChannel = String(
        block.contentItem?.channelTitle || (block.contentItem as any)?.channelName || ''
      ).trim();

      setSwappingBlockId(block.id);
      recordAtlasEarFeedback({ title: rejectedTitle, channelName: rejectedChannel }, 'fast_skip');
      setCuratedToast('🔄 ATLAS buscando otro tema mejor para este lugar…');
      try {
        const excludeVideoIds = (activeSignal.schedule || [])
          .map((b) => String(b.contentItem?.providerId || b.contentItem?.id || '').trim())
          .filter(Boolean);

        const picked = await findAtlasReplacementVideo({
          rejectedVideoId: rejectedId,
          rejectedTitle,
          rejectedChannel,
          signalName: activeSignal.name || '',
          excludeVideoIds
        });

        if (!picked) {
          setCuratedToast('No encontré otro reemplazo distinto ahora mismo.');
          return;
        }

        const nextBlock: ScheduleBlock = {
          ...block,
          durationSec: picked.durationSec,
          contentItem: {
            ...block.contentItem,
            id: picked.videoId,
            providerId: picked.videoId,
            provider: 'youtube',
            type: 'video',
            title: picked.title,
            channelTitle: picked.channelName,
            channelName: picked.channelName,
            thumbnailUrl: picked.thumbnailUrl,
            thumbnail: picked.thumbnailUrl,
            videoUrl: `https://www.youtube.com/watch?v=${picked.videoId}`,
            durationSec: picked.durationSec,
            isVerified: true
          } as any
        };

        replace(block.id, nextBlock);
        setCuratedToast(`🔄 Cambiado por: ${picked.title.slice(0, 58)}`);
      } catch {
        setCuratedToast('No se pudo cambiar este bloque en este momento.');
      } finally {
        setSwappingBlockId(null);
      }
    },
    [activeSignal, replace, swappingBlockId]
  );

  const handleAddMoreFromSameArtist = useCallback(
    async (block: ScheduleBlock) => {
      if (!activeSignal || addingArtistBlockId) return;
      const sourceTitle = String(block.contentItem?.title || '').trim();
      const sourceChannel = String(
        block.contentItem?.channelTitle || (block.contentItem as any)?.channelName || ''
      ).trim();

      setAddingArtistBlockId(block.id);
      recordAtlasEarFeedback({ title: sourceTitle, channelName: sourceChannel }, 'complete');
      setCuratedToast('➕ Buscando otro tema del mismo autor/banda…');
      try {
        const sched = Array.isArray(activeSignal.schedule) ? [...activeSignal.schedule] : [];
        const excludeVideoIds = sched
          .map((b) => String(b.contentItem?.providerId || b.contentItem?.id || '').trim())
          .filter(Boolean);
        const excludeTitles = sched.map((b) => String(b.contentItem?.title || '').trim()).filter(Boolean);

        const picked = await findAnotherTrackBySameArtist({
          sourceTitle,
          sourceChannel,
          excludeVideoIds,
          excludeTitles
        });

        if (!picked) {
          setCuratedToast('No encontré otro tema distinto de este artista ahora mismo.');
          return;
        }

        const insertAfterIdx = sched.findIndex((b) => b.id === block.id);
        const insertAt = insertAfterIdx >= 0 ? insertAfterIdx + 1 : sched.length;
        const newBlock: ScheduleBlock = {
          id: `same-artist-${picked.videoId}-${Date.now().toString(36)}`,
          position: insertAt,
          startOffsetSec: 0,
          durationSec: picked.durationSec,
          topic: `➕ Más de ${picked.artistName}`,
          role: 'desarrollo',
          contentItem: {
            id: picked.videoId,
            providerId: picked.videoId,
            provider: 'youtube',
            type: 'video',
            title: picked.title,
            channelTitle: picked.channelName,
            channelName: picked.channelName,
            thumbnailUrl: picked.thumbnailUrl,
            thumbnail: picked.thumbnailUrl,
            videoUrl: `https://www.youtube.com/watch?v=${picked.videoId}`,
            durationSec: picked.durationSec,
            isVerified: true
          } as any
        };

        sched.splice(insertAt, 0, newBlock);
        let offsetSec = 0;
        const normalized = sched.map((b, idx) => {
          const dur = Math.max(60, Number(b.durationSec || 240));
          const updated = { ...b, position: idx, startOffsetSec: offsetSec, durationSec: dur };
          offsetSec += dur;
          return updated;
        });

        setSignal(
          {
            ...activeSignal,
            schedule: normalized,
            totalDurationSec: offsetSec,
            updatedAt: new Date().toISOString()
          },
          { preservePlayback: true, saveToOwn: false }
        );
        setCuratedToast(`➕ Sumado de ${picked.artistName}: ${picked.title.slice(0, 52)}`);
      } catch {
        setCuratedToast('No se pudo sumar otro tema de este artista.');
      } finally {
        setAddingArtistBlockId(null);
      }
    },
    [activeSignal, addingArtistBlockId, setSignal]
  );

  const refreshMemberships = useCallback(() => {
    listSignalMemberships(activeSignal?.id || 'justicia-social-signal-1')
      .then(setSignalMemberships)
      .catch(() => {});
  }, [activeSignal?.id]);

  useEffect(() => {
    refreshMemberships();
  }, [refreshMemberships]);

  // Media Session API para pantalla de bloqueo / barra de notificaciones del celular:
  // habilita Play, Pausa, Siguiente (⏭) y Anterior (⏮) y reintenta play al pasar de tema en segundo plano.
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ci = currentBlock?.contentItem as any;
    if (!ci) return;
    const ytId =
      (ci?.providerId && /^[A-Za-z0-9_-]{11}$/.test(String(ci.providerId)) && String(ci.providerId)) ||
      (ci?.id && /^[A-Za-z0-9_-]{11}$/.test(String(ci.id)) && String(ci.id)) ||
      '';
    const thumb =
      ci?.thumbnailUrl ||
      ci?.thumbnail ||
      (ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : 'https://youapptv.com/favicon.svg');
    try {
      if (typeof MediaMetadata !== 'undefined') {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: String(ci?.title || activeSignal?.name || 'YOUAPP TV'),
          artist: String(ci?.channelTitle || ci?.channelName || activeSignal?.name || 'YOUAPP'),
          album: activeSignal?.name || 'YOUAPP TV',
          artwork: [{ src: thumb, sizes: '480x360', type: 'image/jpeg' }]
        });
      }
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', () => {
        playerRef.current?.play();
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        playerRef.current?.pause();
      });
      navigator.mediaSession.setActionHandler('nexttrack', () => {
        next();
        window.setTimeout(() => playerRef.current?.play(), 220);
        window.setTimeout(() => playerRef.current?.play(), 750);
      });
      navigator.mediaSession.setActionHandler('previoustrack', () => {
        previous();
        window.setTimeout(() => playerRef.current?.play(), 220);
        window.setTimeout(() => playerRef.current?.play(), 750);
      });
    } catch {
      // non-blocking
    }
  }, [currentBlock?.id, isPlaying, activeSignal?.name, next, previous]);

  // Si el celular está con la pantalla bloqueada al cambiar de bloque tras `ended`, forzar play del siguiente tema
  useEffect(() => {
    if (typeof document === 'undefined' || !currentBlock?.id) return;
    if (!document.hidden) return;
    const t1 = window.setTimeout(() => playerRef.current?.play(), 220);
    const t2 = window.setTimeout(() => playerRef.current?.play(), 800);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [currentBlock?.id]);

  // Reconexión limpia tras corte breve de Wi-Fi / 4G / túnel: retomar en el segundo exacto sin saltar de video
  useEffect(() => {
    const onNetRestored = () => {
      window.setTimeout(() => {
        if (usePlayerStore.getState().playbackState !== 'playing') {
          void playerRef.current?.play();
        }
      }, 650);
    };
    window.addEventListener('youapp:network-restored', onNetRestored);
    return () => window.removeEventListener('youapp:network-restored', onNetRestored);
  }, []);

  const handleSelectSignal = useCallback(
    (sig: UserSignalSummary) => {
      const targetId = sig.clientSignalId || sig.id;
      setViewMode('single');
      setSearchParams({ signal: targetId }, { replace: true });
      const saved = getSavedSignal(targetId) || getSavedSignal(sig.id);
      if (saved && saved.schedule.length > 0) {
        setSignal(saved);
      } else {
        setSignal(buildSignalScheduleByProfile(targetId, sig.name, sig.prompt) as any);
      }
    },
    [getSavedSignal, setSearchParams, setSignal]
  );

  const hydratedSharedUrlKeyRef = useRef<string>('');
  const lastRemoteSyncJumpRef = useRef<{ videoId: string; at: number }>({ videoId: '', at: 0 });
  const sharedIdsParam = searchParams.get('ids') || '';
  const incomingSyncParam = searchParams.get('sync') || '';
  const incomingWaveParam = searchParams.get('onda') || '';
  const [isListeningLiveSync, setIsListeningLiveSync] = useState<boolean>(() => Boolean(incomingSyncParam));
  const [liveSyncListenerMode, setLiveSyncListenerMode] = useState<'live-host' | 'virtual-247'>('live-host');
  const [sharedAudioUnlocked, setSharedAudioUnlocked] = useState<boolean>(true);

  // En links compartidos, desbloquear sonido y ocultar banner al primer toque en cualquier parte
  useEffect(() => {
    if (!isSharedSignalView) return;
    const unlockAnyTap = () => {
      setSharedAudioUnlocked(true);
      if (usePlayerStore.getState().isMuted) {
        usePlayerStore.getState().setIsMuted(false, true);
      }
      void playerRef.current?.unmute?.();
      void playerRef.current?.play?.();
    };
    window.addEventListener('pointerdown', unlockAnyTap, { once: true, capture: true });
    return () => window.removeEventListener('pointerdown', unlockAnyTap, { capture: true });
  }, [isSharedSignalView]);

  // Registrar visita real atribuible a una Onda (?onda=w-xxxxxx) una vez por sesión
  useEffect(() => {
    if (incomingWaveParam) {
      void recordWaveMetric(incomingWaveParam, 'visit');
    }
  }, [incomingWaveParam]);

  // Al navegar fuera de /misenal1 mientras reproduce un video, continuar en GlobalMiniPlayer desde el segundo exacto
  useEffect(() => {
    const vid = String(currentBlock?.contentItem?.providerId || currentBlock?.contentItem?.id || '').trim();
    if (!vid || !isPlaying) return;
    const title = String(currentBlock?.contentItem?.title || activeSignal?.name || 'Mi Señal YOUAPP');
    const channelName = String(currentBlock?.contentItem?.channelTitle || activeSignal?.name || 'YOUAPP TV');
    const provider = (currentBlock?.contentItem?.provider || 'youtube') as any;
    const originPath = activeSignal?.id ? `/misenal1?signal=${encodeURIComponent(activeSignal.id)}` : '/misenal1';
    setGlobalMiniVideo({
      videoId: vid,
      title,
      channelName,
      provider,
      startSec: Math.floor(Number(usePlayerStore.getState().currentTime || 0)),
      originPath
    });
    return () => {
      // Actualizar el segundo exacto justo al desmontar / cambiar de pantalla
      const latestSec = Math.floor(Number(usePlayerStore.getState().currentTime || 0));
      if (latestSec > 1) {
        setGlobalMiniVideo({
          videoId: vid,
          title,
          channelName,
          provider,
          startSec: latestSec,
          originPath
        });
      }
    };
  }, [
    activeSignal?.id,
    activeSignal?.name,
    currentBlock?.contentItem?.channelTitle,
    currentBlock?.contentItem?.id,
    currentBlock?.contentItem?.provider,
    currentBlock?.contentItem?.providerId,
    currentBlock?.contentItem?.title,
    isPlaying
  ]);

  // Sincronización inicial y soporte de enlaces compartidos (?signal=...&channels=...&quick15=1&ids=...&sync=...)
  useEffect(() => {
    setQuick15Only(requestedQuick15Param);
    const chosenIds = requestedChannelsParam
      ? requestedChannelsParam.split(',').map((x) => x.trim()).filter(Boolean)
      : undefined;

    // PRIORIDAD MÁXIMA: Enlace compartido o sincronía en vivo con lista explícita (?sharedSignal=1 / ?sync=... + ?ids=...)
    // Nunca dejar que una señal vieja guardada localmente en la PC pise la señal compartida desde el celular.
    if ((isSharedSignalView || Boolean(incomingSyncParam)) && sharedIdsParam) {
      const sharedUrlKey = `${requestedSignalParam}|${sharedIdsParam}|${incomingSyncParam}`;
      if (hydratedSharedUrlKeyRef.current !== sharedUrlKey) {
        const sharedFromUrl = hydrateSharedSignalFromParams(searchParams);
        if (sharedFromUrl) {
          hydratedSharedUrlKeyRef.current = sharedUrlKey;
          setSignal(sharedFromUrl as any, { saveToOwn: false, preservePlayback: false });
          void hydrateSharedSignalMetadata(sharedFromUrl).then((enriched) => {
            if (useSignalStore.getState().activeSignal?.id === sharedFromUrl.id) {
              setSignal(enriched as any, { saveToOwn: false, preservePlayback: true });
            }
          });
          return;
        }
      } else {
        return;
      }
    }

    if (requestedSignalParam) {
      const direct100 = findSignal100ById(requestedSignalParam);
      if (direct100) {
        if (activeSignal?.id !== direct100.id) {
          const saved100 = getSavedSignal(direct100.id);
          if (saved100 && saved100.schedule.length > 0) {
            setSignal(saved100, { saveToOwn: false });
          } else {
            setSignal(buildCustomSignalFrom100(direct100) as any, { saveToOwn: false });
          }
        }
        return;
      }

      const directCurated = findCuratedSignalById(requestedSignalParam);
      if (directCurated) {
        if (
          activeSignal?.id !== directCurated.id ||
          Boolean(chosenIds?.length) ||
          requestedQuick15Param
        ) {
          const savedCurated =
            !chosenIds?.length && !requestedQuick15Param ? getSavedSignal(directCurated.id) : null;
          if (savedCurated && savedCurated.schedule.length > 0) {
            setSignal(savedCurated, { saveToOwn: false });
          } else {
            setSignal(
              buildCustomSignalFromCurated(directCurated, {
                selectedChannelIds: chosenIds,
                quick15Min: requestedQuick15Param
              }) as any,
              { saveToOwn: false }
            );
          }
        }
        return;
      }

      if (activeSignal?.id !== requestedSignalParam) {
        const savedDirect = getSavedSignal(requestedSignalParam);
        if (savedDirect && savedDirect.schedule.length > 0) {
          setSignal(savedDirect);
          return;
        }
        const sharedFromUrl = hydrateSharedSignalFromParams(searchParams);
        if (sharedFromUrl) {
          setSignal(sharedFromUrl as any, { saveToOwn: false });
          void hydrateSharedSignalMetadata(sharedFromUrl).then((enriched) => {
            if (useSignalStore.getState().activeSignal?.id === sharedFromUrl.id) {
              setSignal(enriched as any, { saveToOwn: false, preservePlayback: true });
            }
          });
          return;
        }
        listSwitchableSignals()
          .then((all) => {
            const found = all.find(
              (s) =>
                s.id === requestedSignalParam ||
                s.name.toLowerCase() === requestedSignalParam.toLowerCase()
            );
            if (found) {
              const savedFound = getSavedSignal(found.id);
              setSignal(
                savedFound && savedFound.schedule.length > 0
                  ? savedFound
                  : (buildSignalScheduleByProfile(found.id, found.name, found.prompt) as any)
              );
            } else if (!activeSignal) {
              setSignal(buildSignalScheduleByProfile('justicia-social-signal-1', 'Justicia Social TV') as any);
            }
          })
          .catch(() => {});
        return;
      }
    }

    const hasLegacyMock =
      activeSignal?.id === 'mock-signal-1' ||
      activeSignal?.schedule?.some((b: any) =>
        ['TLkA0RELQ1g', 'sKzBwDTeYqA', 'w4w8a5k_tes', 'rayo_muerte_tes', 'Ha4zNj41OTI', '8dczCXXASQg'].includes(
          b?.contentItem?.id
        )
      );
    const isOldUnseededDefault =
      activeSignal?.id === 'justicia-social-signal-1' &&
      Number((activeSignal as any)?.seedVersion || 0) < 5;

    if (!activeSignal || hasLegacyMock || isOldUnseededDefault) {
      setSignal(buildSignalScheduleByProfile('justicia-social-signal-1', 'Justicia Social TV') as any);
    }
  }, [
    activeSignal,
    getSavedSignal,
    incomingSyncParam,
    isSharedSignalView,
    requestedSignalParam,
    requestedChannelsParam,
    requestedQuick15Param,
    searchParams,
    setSignal,
    sharedIdsParam
  ]);

  // #3 SEÑAL VIVA: auto-actualiza en segundo plano cada 2 hs las señales marcadas con autoRefreshLive
  const autoRefreshedSignalIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const sigAny = activeSignal as (typeof activeSignal & {
      autoRefreshLive?: boolean;
      lastAutoRefreshAt?: string;
    }) | null;
    if (!sigAny?.id || !sigAny.autoRefreshLive) return;
    if (autoRefreshedSignalIdsRef.current.has(sigAny.id)) return;
    const lastMs = sigAny.lastAutoRefreshAt ? Date.parse(sigAny.lastAutoRefreshAt) : 0;
    if (lastMs > 0 && Date.now() - lastMs < 2 * 60 * 60 * 1000) return;

    autoRefreshedSignalIdsRef.current.add(sigAny.id);
    let alive = true;
    void refreshSignalWithToday(sigAny as any)
      .then((res) => {
        if (!alive || !res) return;
        const stamped = {
          ...res.signal,
          autoRefreshLive: true,
          lastAutoRefreshAt: new Date().toISOString()
        };
        setSignal(stamped as any, { saveToOwn: true });
        void persistSignal(stamped as any);
        if (res.addedCount > 0) {
          setCuratedToast(
            `📡 Señal viva actualizada con ${res.addedCount} video${res.addedCount === 1 ? '' : 's'} nuevo${res.addedCount === 1 ? '' : 's'} de hoy.`
          );
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [activeSignal, setSignal]);

  const fetchMoments = useCallback(
    async (knownDuration?: number) => {
      if (!currentBlock) return;
      const requestedBlockId = currentBlock.id;
      const duration = knownDuration || currentBlock.durationSec || 120;
      try {
        const playbackItem: any = {
          id: currentBlock.contentItem.id,
          title: currentBlock.contentItem.title,
          durationSec: duration,
          videoUrl: currentBlock.contentItem.videoUrl || '',
          provider: currentBlock.contentItem.provider || 'youtube',
          providerId:
            (currentBlock.contentItem as any).providerContentId ||
            currentBlock.contentItem.providerId ||
            currentBlock.contentItem.id
        };
        const res = await getMomentsForVideo(playbackItem);
        if (currentBlockIdRef.current !== requestedBlockId) return;

        if (res && res.moments && res.moments.length >= 4) {
          setMoments(res.moments);
          setIsFallbackMoments(Boolean(res.isFallback));
        } else {
          const fallbacks: VideoMoment[] = [0.15, 0.38, 0.62, 0.85].map((ratio, index) => {
            const startSec = Math.floor(duration * ratio);
            return {
              id: `fallback-${index}-${currentBlock.id}`,
              contentKey: currentBlock.contentItem.id,
              startSec,
              title: `Momento ${index + 1}`,
              summary: `Punto destacado en ${Math.floor(startSec / 60)}:${(startSec % 60).toString().padStart(2, '0')}`,
              type: 'key_point',
              confidence: 0.8,
              source: 'fallback'
            };
          });
          setMoments(fallbacks);
          setIsFallbackMoments(true);
        }
      } catch (err) {
        console.error('Error fetching moments:', err);
      }
    },
    [currentBlock]
  );

  useEffect(() => {
    if (currentBlock) {
      void fetchMoments();
    }
  }, [currentBlock, fetchMoments]);

  const handleMomentClick = (moment: VideoMoment, index = 0) => {
    if (!currentBlock) return;
    if (viewMode === 'mosaic') {
      setViewMode('single');
    }

    const actualDuration = playerRef.current?.getDuration() || 0;
    let targetSec = moment.startSec;

    if (actualDuration > 10 && targetSec >= actualDuration - 5) {
      const ratios = [0.15, 0.38, 0.62, 0.82];
      targetSec = Math.floor(actualDuration * (ratios[index % 4] || 0.25));
    }

    void playerRef.current?.seek(targetSec);
    void playerRef.current?.play();
    logAudienceEvent('moment_clicked', {
      signalId: activeSignal?.id,
      blockId: currentBlock.id,
      contentId: currentBlock.contentItem.id,
      momentStartSec: targetSec
    });
  };

  const handlePlayPause = () => {
    if (viewMode === 'mosaic') {
      const nextPlaying = !isPlaying;
      usePlayerStore.getState().setPlaybackState(nextPlaying ? 'playing' : 'paused');
      return;
    }
    if (viewMode === 'you4') {
      const slotIdx = you4AudioSlotRef.current;
      const iframe = you4IframesRef.current[slotIdx];
      const vid = you4VideosRef.current[slotIdx];
      const nextPlaying = !isPlaying;
      if (iframe?.contentWindow) {
        try {
          iframe.contentWindow.postMessage(
            JSON.stringify({
              event: 'command',
              func: nextPlaying ? 'playVideo' : 'pauseVideo',
              args: []
            }),
            '*'
          );
        } catch {
          // ignore
        }
      }
      if (vid) {
        if (nextPlaying) void vid.play().catch(() => {});
        else vid.pause();
      }
      usePlayerStore.getState().setPlaybackState(nextPlaying ? 'playing' : 'paused');
      return;
    }
    if (isPlaying) {
      playerRef.current?.pause();
    } else {
      playerRef.current?.play();
    }
  };

  // DJ Fade-in (1,2 s al arrancar) y Fade-out (últimos 2,5 s) en señales musicales para transiciones de radio real
  useEffect(() => {
    if (!isMusicInfiniteEligible || !currentBlock?.id) return;
    const storeState = usePlayerStore.getState();
    if (storeState.isMuted) return;

    const targetVol = Math.max(20, Math.min(100, Math.round((storeState.volume || 1) * 100)));
    let step = 0;
    const steps = 6;
    const fadeInTimer = window.setInterval(() => {
      step += 1;
      const pApi: any = playerRef.current || usePlayerStore.getState().playerApi;
      if (!pApi || usePlayerStore.getState().isMuted) {
        window.clearInterval(fadeInTimer);
        return;
      }
      const nextVol = Math.round(22 + ((targetVol - 22) * step) / steps);
      try {
        pApi.setVolume?.(nextVol / 100);
      } catch {
        // ignore
      }
      if (step >= steps) window.clearInterval(fadeInTimer);
    }, 200);

    const fadeOutWatcher = window.setInterval(() => {
      const st = usePlayerStore.getState();
      if (st.isMuted || st.playbackState !== 'playing') return;
      const dur = Number(st.duration || 0);
      const ct = Number(st.currentTime || 0);
      if (dur <= 30) return;
      const rem = dur - ct;
      if (rem > 0.15 && rem <= 2.5) {
        const pApi: any = playerRef.current || st.playerApi;
        const factor = Math.max(0.18, rem / 2.5);
        try {
          pApi?.setVolume?.((targetVol * factor) / 100);
        } catch {
          // ignore
        }
      }
    }, 350);

    return () => {
      window.clearInterval(fadeInTimer);
      window.clearInterval(fadeOutWatcher);
    };
  }, [isMusicInfiniteEligible, currentBlock?.id]);

  const handleNext = () => {
    // Oído editorial: si el usuario salta manualmente antes de los 15 s, ATLAS aprende que ese clima ahora no va
    if (isMusicInfiniteEligible && currentBlock) {
      const ct = Number(usePlayerStore.getState().currentTime || 0);
      if (ct > 1 && ct < 15) {
        recordAtlasEarFeedback(
          {
            title: currentBlock.contentItem?.title,
            channelName: currentBlock.contentItem?.channelTitle || (currentBlock.contentItem as any)?.channelName
          },
          'fast_skip'
        );
      }
    }
    setViewMode('single');
    next();
  };

  const handlePrevious = () => {
    setViewMode('single');
    previous();
  };

  const handleDirector = async () => {
    if (!currentBlock) return;
    if (viewMode === 'mosaic') {
      setViewMode('single');
      return;
    }

    setViewMode('mosaic');
    if (isFallbackMoments && !isAnalyzingYOU4) {
      setIsAnalyzingYOU4(true);
      try {
        const playbackItem: any = {
          id: currentBlock.contentItem.id,
          title: currentBlock.contentItem.title,
          durationSec: playerRef.current?.getDuration() || currentBlock.durationSec || 120,
          videoUrl: currentBlock.contentItem.videoUrl || '',
          provider: currentBlock.contentItem.provider || 'youtube',
          providerId:
            (currentBlock.contentItem as any).providerContentId ||
            currentBlock.contentItem.providerId ||
            currentBlock.contentItem.id
        };
        const res = await requestSemanticAnalysis(playbackItem);
        if (res && res.moments && res.moments.length >= 4) {
          setMoments(res.moments);
          setIsFallbackMoments(false);
        }
      } catch (err) {
        console.error('Semantic analysis failed:', err);
      } finally {
        setIsAnalyzingYOU4(false);
      }
    }
  };

  const handleAddBlockToSignal = useCallback(
    (block: ScheduleBlock) => {
      const newSignal = {
        ...activeSignal,
        schedule: [...activeSignal.schedule, { ...block, position: activeSignal.schedule.length }]
      };
      if (!activeSignal || activeSignal.schedule.length === 0) {
        const created = {
          id: activeSignal?.id || 'justicia-social-signal-1',
          name: activeSignal?.name || 'Mi Señal Personal',
          seedVersion: 5,
          prompt: activeSignal?.prompt || 'Mi señal armada por URLs',
          visibility: 'public',
          created_at: activeSignal?.created_at || new Date().toISOString(),
          updated_at: new Date().toISOString(),
          schedule: [{ ...block, position: 0, startOffsetSec: 0 }]
        } as any;
        setSignal(created);
        void persistSignal(created);
      } else {
        insert(block, activeSignal.schedule.length - 1);
        void persistSignal(newSignal as any);
      }
      setCuratedToast(`Sumado a tu señal: ${block.contentItem.title}`);
    },
    [activeSignal, insert, setSignal]
  );

  const handleQuickAddUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = quickUrlInput.trim();
    if (!raw || isAddingUrl) return;
    setIsAddingUrl(true);
    try {
      const { block, kind } = await resolveUrlToScheduleBlock(raw, activeSignal?.schedule.length || 0);
      handleAddBlockToSignal(block);
      setQuickUrlInput('');
      setCuratedToast(
        `${kind === 'channel' ? 'Canal' : 'Video'} agregado a tu señal: ${block.contentItem.title}`
      );
    } finally {
      setIsAddingUrl(false);
    }
  };

  // Recepción automática de enlace (?add=<URL>) desde el botón arrastrable "+ Mi Señal" o Compartir
  const handledAddParamRef = useRef<string | null>(null);
  const handleAddBlockRef = useRef(handleAddBlockToSignal);
  handleAddBlockRef.current = handleAddBlockToSignal;
  const jumpToRef = useRef(jumpTo);
  jumpToRef.current = jumpTo;
  const miSenalBookmarkletRef = useRef<HTMLAnchorElement | null>(null);

  useEffect(() => {
    const el = miSenalBookmarkletRef.current;
    if (!el || typeof window === 'undefined') return;
    const origin = window.location.origin;
    el.setAttribute(
      'href',
      `javascript:(function(){window.open('${origin}/misenal1?add='+encodeURIComponent(location.href)+'&t='+encodeURIComponent(document.title),'_blank');})();`
    );
  }, [activeSignal?.id, urlDrawerOpen]);

  useEffect(() => {
    const addUrl = searchParams.get('add')?.trim();
    if (!addUrl || !activeSignal || handledAddParamRef.current === addUrl) return;
    handledAddParamRef.current = addUrl;
    const titleHint = searchParams.get('t')?.trim() || undefined;
    setIsAddingUrl(true);

    resolveUrlToScheduleBlock(addUrl, activeSignal.schedule.length, titleHint)
      .then(({ block, kind }) => {
        handleAddBlockRef.current(block);
        window.setTimeout(() => {
          jumpToRef.current(block.id);
          setViewMode('single');
        }, 60);
        setCuratedToast(
          `${kind === 'channel' ? 'Canal' : 'Video'} sumado a Mi Señal: ${block.contentItem.title}`
        );
      })
      .catch(() => {
        setCuratedToast('No se pudo sumar ese enlace automáticamente. Probá pegarlo en la barra URL.');
      })
      .finally(() => {
        setIsAddingUrl(false);
        const nextParams = new URLSearchParams(window.location.search);
        nextParams.delete('add');
        nextParams.delete('t');
        setSearchParams(nextParams, { replace: true });
      });
  }, [searchParams, setSearchParams, activeSignal]);

  const handleSurprise = async () => {
    if (isGeneratingSurprise || !activeSignal || !currentBlock) return;
    setIsGeneratingSurprise(true);
    try {
      const surprise = await generateSurpriseBlock(activeSignal, currentBlockIndex);
      if (surprise) {
        insert(surprise, currentBlockIndex);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsGeneratingSurprise(false);
    }
  };

  const rawSchedule = activeSignal?.schedule || [];
  const schedule = quick15Only
    ? rawSchedule.filter((b) => (b.durationSec || 60) <= 900)
    : rawSchedule;
  const effectiveSchedule = schedule.length > 0 ? schedule : rawSchedule;
  const channelGroups = (() => {
    const groups: {
      key: string;
      name: string;
      originUrl?: string;
      avatarUrl?: string;
      coverUrl?: string;
      blocks: typeof effectiveSchedule;
    }[] = [];
    const byKey = new Map<string, (typeof groups)[number]>();
    for (const blk of effectiveSchedule) {
      const chName =
        blk.contentItem.channelTitle ||
        (blk.contentItem as any).channelName ||
        activeSignal?.name ||
        'Canal original';
      const key = chName.trim().toLowerCase();
      const resolvedAvatar = resolveKnownChannelAvatar(chName, (blk.contentItem as any).channelAvatarUrl);
      const resolvedCover = resolveKnownChannelBanner(chName, (blk.contentItem as any).channelCoverUrl);
      let grp = byKey.get(key);
      if (!grp) {
        grp = {
          key,
          name: chName,
          originUrl: (blk.contentItem as any).originUrl || undefined,
          avatarUrl: resolvedAvatar,
          coverUrl: resolvedCover,
          blocks: []
        };
        byKey.set(key, grp);
        groups.push(grp);
      }
      if (!grp.originUrl && (blk.contentItem as any).originUrl) {
        grp.originUrl = (blk.contentItem as any).originUrl;
      }
      if (!grp.avatarUrl && resolvedAvatar) {
        grp.avatarUrl = resolvedAvatar;
      }
      if (!grp.coverUrl && resolvedCover) {
        grp.coverUrl = resolvedCover;
      }
      grp.blocks.push(blk);
    }
    return groups;
  })();

  const channelKeysSignature = channelGroups.map((g) => g.key).join('|');
  useEffect(() => {
    let cancelled = false;
    const toFetch = channelGroups.filter((g) => !fetchedChannelKeysRef.current.has(g.key));
    if (toFetch.length === 0) return;

    toFetch.forEach((g) => fetchedChannelKeysRef.current.add(g.key));

    Promise.all(
      toFetch.map(async (g) => {
        const cid = resolveKnownChannelId(g.name, (g.blocks[0]?.contentItem as any)?.channelId);
        if (!cid) return null;
        const snap = await fetchChannelGridSnapshot(cid, g.name, g.originUrl);
        return { key: g.key, snap };
      })
    )
      .then((results) => {
        if (cancelled) return;
        const updates: Record<string, ChannelGridSnapshot> = {};
        for (const r of results) {
          if (r && (r.snap.liveVideo || r.snap.latestVideos.length > 0)) {
            updates[r.key] = r.snap;
          }
        }
        if (Object.keys(updates).length > 0) {
          setChannelSnapshots((prev) => ({ ...prev, ...updates }));
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelKeysSignature]);

  const playExtraChannelVideo = useCallback(
    (v: ChannelVideoItem) => {
      const currentSchedule = activeSignal?.schedule || [];
      const existing = currentSchedule.find(
        (b) => b.contentItem.providerId === v.videoId || b.contentItem.id === v.videoId
      );
      if (existing) {
        jumpTo(existing.id);
        setViewMode('single');
        return;
      }
      const newBlk: ScheduleBlock = {
        id: `live-extra-${v.videoId}-${Date.now()}`,
        position: currentSchedule.length,
        startOffsetSec: currentSchedule.length * 600,
        durationSec: v.isLive ? 3600 : v.durationSec || 600,
        topic: v.isLive ? `EN VIVO · ${v.channelName}` : v.topic || v.channelName,
        role: 'explainer',
        contentItem: {
          id: v.videoId,
          providerId: v.videoId,
          type: 'video',
          provider: 'youtube',
          title: v.title,
          thumbnailUrl: v.thumbnailUrl,
          thumbnail: v.thumbnailUrl,
          videoUrl: v.videoUrl,
          channelName: v.channelName,
          channelTitle: v.channelName,
          channelId: slugifyChannelName(v.channelName),
          originUrl: v.originUrl,
          isLive: Boolean(v.isLive),
          isVerified: true
        } as any
      };
      insert(newBlk, Math.max(0, currentBlockIndex));
      window.setTimeout(() => {
        jumpTo(newBlk.id);
        setViewMode('single');
      }, 20);
    },
    [activeSignal?.schedule, currentBlockIndex, insert, jumpTo]
  );
  const isFollowingActiveShared = Boolean(
    activeSignal?.id && followedUserSignalIds.includes(activeSignal.id)
  );

  const handleToggleFollowSharedSignal = () => {
    if (!activeSignal?.id) return;
    setFollowedUserSignalIds((prev) => {
      const exists = prev.includes(activeSignal.id);
      const nextList = exists
        ? prev.filter((id) => id !== activeSignal.id)
        : [activeSignal.id, ...prev];
      try {
        localStorage.setItem('youapp_followed_user_signals_v1', JSON.stringify(nextList));
      } catch {
        // ignore
      }
      setCuratedToast(
        exists
          ? `Dejaste de seguir «${activeSignal.name}».`
          : `Ahora seguís la señal «${activeSignal.name}».`
      );
      return nextList;
    });
  };

  const handleCloneSignalToOwn = () => {
    if (!activeSignal || !activeSignal.schedule.length) return;
    const clonedId = `signal-clon-${Date.now().toString(36)}`;
    const clonedName = `${activeSignal.name} (Mi copia)`;
    const clonedSignal: any = {
      ...activeSignal,
      id: clonedId,
      name: clonedName,
      visibility: 'public',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      schedule: activeSignal.schedule.map((b, idx) => ({
        ...b,
        id: `${clonedId}-b-${idx}`,
        position: idx
      }))
    };
    setSignal(clonedSignal);
    setSearchParams({ signal: clonedId }, { replace: true });
    void persistSignal(clonedSignal);
    setCuratedToast(`Clonaste «${activeSignal.name}» en tu cuenta. Ya podés editarla.`);
  };

  const [repeaterHandoff, setRepeaterHandoff] = useState<{
    id: string;
    title: string;
    coverVideoId?: string;
    secondsLeft: number;
  } | null>(null);
  const [buildingAtlasNext, setBuildingAtlasNext] = useState(false);

  const executeRepeaterHandoff = useCallback(
    async (targetId: string) => {
      setRepeaterHandoff(null);
      usePlayerStore.getState().setIsMuted(false, true);
      if (targetId !== '__atlas_auto__') {
        navigate(
          `/misenal1?signal=${encodeURIComponent(targetId)}&src=repetidora&from_signal=${encodeURIComponent(
            activeSignalKey
          )}&autoplay=1`
        );
        return;
      }
      if (buildingAtlasNext) return;
      setBuildingAtlasNext(true);
      setCuratedToast('ATLAS está armando una nueva señal para continuar…');
      try {
        const piperCfg = loadPiperProfileConfig();
        const { ageRange, gender } = inferUserDemographics(piperCfg, null);
        const wasMusic = /dj|m[uú]sica|rock|recital|d[eé]cadas/i.test(activeSignal?.name || '');
        if (wasMusic) {
          const djRes = await buildAgeDjMusicSignal({ ageRange, gender, targetCount: 12 });
          if (djRes) {
            useSignalStore.getState().setSignal(djRes.signal);
            navigate(`/misenal1?signal=${encodeURIComponent(djRes.signal.id)}&autoplay=1`);
            return;
          }
        }
        const demo = buildDemographicSurpriseTopics(ageRange, gender);
        const picks = [
          { topic: demo.docTopic, style: 'documental' as const, label: 'Documentales' },
          { topic: demo.musicTopic, style: 'musica' as const, label: 'Música en Vivo' },
          { topic: demo.movieTopic, style: 'pelicula' as const, label: 'Cine Completo' }
        ];
        const chosen = picks[Math.floor(Math.random() * picks.length)];
        const draft = await buildAtlasDraftSignal({
          topic: chosen.topic,
          style: chosen.style,
          targetCount: 10
        });
        if (draft && draft.videos.length > 0) {
          const sig = convertAtlasDraftToCustomSignal(
            draft,
            `ATLAS Continua · ${chosen.label}`,
            { subtitle: 'Generada automáticamente por ATLAS al cerrar la señal anterior', visibility: 'public' }
          );
          useSignalStore.getState().setSignal(sig);
          navigate(`/misenal1?signal=${encodeURIComponent(sig.id)}&autoplay=1`);
          return;
        }
        next();
      } catch {
        next();
      } finally {
        setBuildingAtlasNext(false);
      }
    },
    [activeSignal?.name, activeSignalKey, buildingAtlasNext, navigate, next]
  );

  useEffect(() => {
    setRepeaterHandoff(null);
  }, [activeSignalKey, currentBlockIndex]);

  useEffect(() => {
    if (!repeaterHandoff) return;
    if (repeaterHandoff.secondsLeft <= 0) {
      void executeRepeaterHandoff(repeaterHandoff.id);
      return;
    }
    const timer = window.setTimeout(() => {
      setRepeaterHandoff((prev) =>
        prev ? { ...prev, secondsLeft: prev.secondsLeft - 1 } : null
      );
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [repeaterHandoff, executeRepeaterHandoff]);

  const lastAutoAdvanceAtRef = useRef<number>(0);
  const lastErrorSkippedBlockRef = useRef<string>('');

  // Resetear el contador de auto-skip SOLO cuando el video reprodujo realmente >= 2.5 s (nunca en onReady)
  useEffect(() => {
    if (isPlaying && liveCurrentTimeSec >= 2.5) {
      resetAutoSkip('MiSenal1');
    }
  }, [isPlaying, liveCurrentTimeSec]);

  const handleVideoEndedWithContinuousMode = useCallback(() => {
    // Anti-salto en cascada: nunca avanzar 2 videos en menos de 1.6 segundos
    const nowMs = Date.now();
    if (nowMs - lastAutoAdvanceAtRef.current < 1600) {
      return;
    }
    lastAutoAdvanceAtRef.current = nowMs;
    // Oído editorial: canción escuchada completa refuerza ese clima/pilar en ATLAS
    if (isMusicInfiniteEligible && currentBlock) {
      recordAtlasEarFeedback(
        {
          title: currentBlock.contentItem?.title,
          channelName: currentBlock.contentItem?.channelTitle || (currentBlock.contentItem as any)?.channelName
        },
        'complete'
      );
    }
    // Si el Director está en vivo conectado ('live-host'), esperamos su cambio para no chocar (bucle 1↔2).
    // Si el Director cerró el celular ('virtual-247'), la PC sigue pasando sola al siguiente video sin cortarse jamás.
    if (isListeningLiveSync && liveSyncListenerMode === 'live-host') {
      return;
    }
    const totalBlocks = activeSignal?.schedule?.length || 0;
    const isLastBlock = totalBlocks > 0 && currentBlockIndex >= totalBlocks - 1;
    if (isLastBlock && !continuousChannelMode) {
      // Al terminar el último video de la señal, ATLAS arma automáticamente una señal nueva y la muestra al aire
      void executeRepeaterHandoff('__atlas_auto__');
      return;
    }
    if (!continuousChannelMode || channelGroups.length <= 1 || !currentBlock) {
      next();
      return;
    }
    const currentChName = (
      currentBlock.contentItem.channelTitle ||
      (currentBlock.contentItem as any).channelName ||
      activeSignal?.name ||
      ''
    )
      .trim()
      .toLowerCase();
    const curGroupIdx = channelGroups.findIndex((g) => g.key === currentChName);
    if (curGroupIdx === -1) {
      next();
      return;
    }
    const nextGroup = channelGroups[(curGroupIdx + 1) % channelGroups.length];
    const nextTargetBlock = nextGroup?.blocks[0];
    if (nextTargetBlock && nextTargetBlock.id !== currentBlock.id) {
      jumpTo(nextTargetBlock.id);
      setCuratedToast(`Emisión continua · Pasando a ${nextGroup.name}`);
    } else {
      next();
    }
  }, [
    activeSignal?.id,
    activeSignal?.name,
    activeSignal?.schedule?.length,
    activeSignalKey,
    channelGroups,
    continuousChannelMode,
    currentBlock,
    currentBlockIndex,
    executeRepeaterHandoff,
    isListeningLiveSync,
    jumpTo,
    liveSyncListenerMode,
    next
  ]);

  const curatedActiveDef = findCuratedSignalById(activeSignal?.id);
  const isViewingOtherSignal = Boolean(curatedActiveDef || isSharedSignalView);

  // Recuerda siempre cuál era tu propia señal antes de visitar la de otra persona
  useEffect(() => {
    if (!isViewingOtherSignal && activeSignal?.id) {
      try {
        localStorage.setItem(LAST_OWN_SIGNAL_ID_KEY, activeSignal.id);
      } catch {
        // ignore
      }
    }
  }, [activeSignal?.id, isViewingOtherSignal]);

  const handleReturnToMyOwnSignal = useCallback(() => {
    let targetId = 'justicia-social-signal-1';
    try {
      const remembered = localStorage.getItem(LAST_OWN_SIGNAL_ID_KEY);
      if (remembered && !findCuratedSignalById(remembered)) {
        targetId = remembered;
      }
    } catch {
      // ignore
    }

    const savedOwn =
      getSavedSignal(targetId) ||
      (switchableSignals[0] ? getSavedSignal(switchableSignals[0].id) : null) ||
      getSavedSignal('justicia-social-signal-1');

    setSearchParams({}, { replace: true });
    if (savedOwn && savedOwn.schedule.length > 0) {
      setSignal(savedOwn);
      setCuratedToast(`Volviste a tu señal «${savedOwn.name}».`);
    } else if (switchableSignals[0]) {
      const fallbackSig = buildSignalScheduleByProfile(
        switchableSignals[0].id,
        switchableSignals[0].name,
        switchableSignals[0].prompt
      ) as any;
      setSignal(fallbackSig);
      setCuratedToast(`Volviste a tu señal «${switchableSignals[0].name}».`);
    } else {
      const defSig = buildSignalScheduleByProfile(
        'justicia-social-signal-1',
        'Justicia Social TV'
      ) as any;
      setSignal(defSig);
      setCuratedToast('Volviste a tu señal personal.');
    }
  }, [getSavedSignal, setSearchParams, setSignal, switchableSignals]);

  // Si entran por link directo /misenal1?own=1, vuelve automáticamente a su propia señal
  useEffect(() => {
    if (searchParams.get('own') === '1') {
      handleReturnToMyOwnSignal();
    }
  }, [handleReturnToMyOwnSignal, searchParams]);

  const isCuratedFollowed = curatedActiveDef
    ? followedCuratedIds.includes(curatedActiveDef.id)
    : false;
  const totalSeconds = effectiveSchedule.reduce((acc, b) => acc + (b.durationSec || 0), 0);
  const elapsedSeconds = effectiveSchedule.slice(0, currentBlockIndex).reduce((acc, b) => acc + (b.durationSec || 0), 0);
  const signalProgress = totalSeconds > 0 ? (elapsedSeconds / totalSeconds) * 100 : 0;
  const associatedCount = signalMemberships.filter((m) => m.membershipRole !== 'owned').length;

  const currentAssessment = evaluateEpistemicNature(
    currentBlock?.contentItem,
    activeSignal?.prompt || activeSignal?.name || 'Justicia Social TV',
    currentBlock?.role
  );

  const activeBlockThumb =
    currentBlock?.contentItem?.thumbnail ||
    (currentBlock?.contentItem as any)?.thumbnailUrl ||
    'https://i.ytimg.com/vi/0cjWa3Eizqw/hqdefault.jpg';

  return (
    <div className="ms-container fade-in">
      <div
        className="ms-ambient-bg"
        aria-hidden="true"
        style={activeBlockThumb ? { backgroundImage: `url(${activeBlockThumb})` } : undefined}
      />
      <div className="ms-ambient-veil" aria-hidden="true" />
      <audio
        ref={gridAudioRef}
        onPause={() => setIsGridAudioPlaying(false)}
        onPlay={() => setIsGridAudioPlaying(true)}
      />
      {/* --- CABECERA MINIMALISTA ADAPTABLE: 4 ÁREAS YOUAPP 2026 --- */}
      <nav className="ms-topnav">
        <div className="ms-logo-area">
          <YouAppOfficialLogo theme="dark" />
          <div className="ms-divider" />
          <div className="ms-breadcrumb">
            <span className="ms-breadcrumb-root">Mi Señal</span>
            <span className="ms-dot">•</span>
            <span className="ms-breadcrumb-current">{activeSignal?.name || 'Mi Señal Personal'}</span>
          </div>
        </div>

        <div className="ms-nav-scroller" aria-label="Áreas principales de YOUAPP">
          <button
            type="button"
            className="ms-nav-btn active"
            onClick={() => {
              if (isViewingOtherSignal) {
                navigate('/senales');
              } else {
                navigate('/senales');
              }
            }}
            title="Ir a Señales (Mis Señales + 100 Señales Temáticas)"
          >
            SEÑALES
          </button>
          <button type="button" className="ms-nav-pill" onClick={() => navigate('/mitv')}>
            <SlidersHorizontal size={13} /> MITV
          </button>
          <button type="button" className="ms-nav-btn" onClick={() => navigate('/youmusic')}>
            YOU MUSIC
          </button>
          <button type="button" className="ms-nav-btn" onClick={() => navigate('/reels')}>
            REELS
          </button>
          <button type="button" className="ms-nav-btn" onClick={() => navigate('/lecturas')}>
            LECTURAS
          </button>
          <button type="button" className="ms-nav-btn" onClick={() => navigate('/my-lists')}>
            MIS LISTAS
          </button>
          <button type="button" className="ms-nav-btn" onClick={() => navigate('/perfil')}>
            MI PERFIL
          </button>
          <button
            type="button"
            className="ms-nav-btn"
            title="Buscar videos, canales y música en YOUAPP"
            aria-label="Buscar"
            onClick={() => navigate('/search')}
            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '7px 10px' }}
          >
            <Search size={16} />
          </button>
        </div>

        <div className="ms-user-area">
          <TvUserSessionMenu variant="glass" />
        </div>
      </nav>

      {/* --- HERO DE LA SEÑAL: PORTADA GRANDE DEBAJO DE YOUAPP TV + FOTO DE PERFIL A LA IZQUIERDA --- */}
      <section className="ms-hero-shell" aria-label={`Identidad de ${activeSignal?.name || 'Mi Señal'}`}>
        {isFollowInvitePrompt && (
          <div className="ms-follow-invite-banner" role="region" aria-label="Invitación a seguir esta señal">
            <span>
              <Sparkles size={14} color="#64d2ff" />
              Te invitaron a seguir <strong>«{activeSignal?.name || 'esta señal'}»</strong> en YOUAPP
            </span>
            <button
              type="button"
              className="ms-hero-primary-btn"
              onClick={async () => {
                const sigKey = activeSignal?.id || 'default-signal';
                const { data } = await supabase.auth.getSession();
                const user = data.session?.user;
                if (!user || user.is_anonymous) {
                  setCuratedToast('Iniciá sesión en 1 paso para seguir esta señal y guardarla en tu cuenta.');
                  const backUrl = `${window.location.pathname}${window.location.search}`;
                  navigate(`/login?next=${encodeURIComponent(backUrl)}`);
                  return;
                }
                const firstThumb =
                  rawSchedule[0]?.contentItem?.thumbnailUrl ||
                  (rawSchedule[0]?.contentItem?.providerId
                    ? `https://i.ytimg.com/vi/${rawSchedule[0].contentItem.providerId}/hqdefault.jpg`
                    : undefined);
                const cleanRoute = `${window.location.pathname}${window.location.search}`
                  .replace(/([?&])follow=1(&|$)/, '$1')
                  .replace(/[?&]$/, '');
                setSocialGraph((prev) =>
                  prev.followedSignalIds.includes(sigKey)
                    ? prev
                    : toggleFollowSignalWithMeta(prev, {
                        id: sigKey,
                        name: activeSignal?.name || 'Mi Señal',
                        route: cleanRoute || `/misenal1?signal=${encodeURIComponent(sigKey)}`,
                        thumbnailUrl: firstThumb,
                        videoCount: rawSchedule.length
                      }).graph
                );
                const fromMeta = incomingFromSignalId ? findSignal100ById(incomingFromSignalId) : null;
                recordBridgeFollow(
                  sigKey,
                  incomingBridgeSource || (incomingFromSignalId ? 'repetidora' : null),
                  incomingFromSignalId,
                  fromMeta?.title || undefined
                );
                const nextParams = new URLSearchParams(searchParams);
                nextParams.delete('follow');
                setSearchParams(nextParams, { replace: true });
                setCuratedToast(`¡Ya sos parte de «${activeSignal?.name || 'esta señal'}» en YOUAPP!`);
              }}
            >
              <UserPlus size={13} />
              <span>Unirme en 1 clic</span>
            </button>
          </div>
        )}
        {(incomingRepOutId || incomingRepInId) && (() => {
          const repOutNode = resolveNetworkNodeById(incomingRepOutId, 'repetidor', activeSignalKey);
          const repInNode = resolveNetworkNodeById(incomingRepInId, 'repetidora', activeSignalKey);
          const doors = [repOutNode, repInNode].filter((n): n is NonNullable<typeof n> => Boolean(n));
          if (doors.length === 0) return null;
          return (
            <div className="ms-shared-net-bar" role="region" aria-label="Red de señales conectadas">
              <div className="ms-shared-net-label">
                <Radio size={13} color="#0071e3" />
                <span>Red de esta señal · 3 puertas de descubrimiento</span>
              </div>
              <div className="ms-shared-net-doors">
                {doors.map((door) => (
                  <button
                    key={`${door.role}-${door.id}`}
                    type="button"
                    className="ms-shared-net-door"
                    onClick={() => navigate(door.route)}
                  >
                    {door.thumbnailUrl && (
                      <img src={door.thumbnailUrl} alt={door.name} referrerPolicy="no-referrer" />
                    )}
                    <div className="ms-shared-net-door-txt">
                      <small>{door.roleLabel} · {door.directionHint}</small>
                      <strong>{door.name}</strong>
                    </div>
                    <ChevronRight size={13} />
                  </button>
                ))}
              </div>
            </div>
          );
        })()}
        <div className="ms-hero-card">
          <div
            className="ms-hero-cover"
            style={
              curatedActiveDef
                ? {
                    background: `linear-gradient(125deg, #1d1d1f 0%, #2c2c34 45%, ${curatedActiveDef.accentColor} 100%)`
                  }
                : resolvedTopCover
                ? { backgroundImage: `url(${resolvedTopCover})` }
                : undefined
            }
          >
            <div className="ms-signal-cover-scrim" />
            <span className="ms-live-air-pill" aria-label="Señal al aire">
              <span className="ms-live-air-dot" />
              <span>AL AIRE</span>
            </span>
            {isViewingOtherSignal ? (
              <div className="ms-recommended-cover-bar">
                <span className="ms-recommended-pill">
                  {curatedActiveDef ? '✦ Señal recomendada' : '✦ Señal de otro creador'}
                </span>
                <button
                  type="button"
                  className="ms-cover-edit-btn ms-back-own-btn"
                  onClick={handleReturnToMyOwnSignal}
                  title="Volver a tu señal personal"
                >
                  ← Volver a Mi Señal
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  className="ms-cover-edit-btn"
                  onClick={() => coverFileInputRef.current?.click()}
                  title="Subir o cambiar foto de portada de esta señal"
                >
                  <Camera size={12} />
                  <span>{resolvedTopCover ? 'Cambiar portada' : 'Subir portada'}</span>
                </button>
                <input
                  ref={coverFileInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(e) => void handleUploadBrandingImage('cover', e)}
                />
              </>
            )}
          </div>

          <div className="ms-hero-bar">
            <div className="ms-hero-left">
              {curatedActiveDef ? (
                <div
                  className="ms-hero-avatar-readonly"
                  style={{
                    background: `linear-gradient(135deg, ${curatedActiveDef.accentColor} 0%, #1d1d1f 100%)`
                  }}
                  aria-hidden="true"
                >
                  <Sparkles size={22} />
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    className="ms-hero-avatar-btn"
                    onClick={() => avatarFileInputRef.current?.click()}
                    title="Subir o cambiar foto de perfil de esta señal"
                    aria-label="Cambiar foto de perfil de esta señal"
                  >
                    {resolvedTopAvatar ? (
                      <img
                        src={resolvedTopAvatar}
                        alt={activeSignal?.name || 'Perfil de señal'}
                        className="ms-signal-avatar-img"
                      />
                    ) : (
                      <span className="ms-signal-avatar-empty" aria-hidden="true">
                        <Camera size={22} />
                      </span>
                    )}
                    <span className="ms-signal-avatar-hover" aria-hidden="true">
                      <Camera size={16} />
                    </span>
                  </button>
                  <input
                    ref={avatarFileInputRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={(e) => void handleUploadBrandingImage('avatar', e)}
                  />
                </>
              )}

              <div className="ms-hero-title-col">
                <div className="ms-hero-name-line">
                  {curatedActiveDef ? (
                    <h1 className="ms-hero-title">{activeSignal?.name || curatedActiveDef.title}</h1>
                  ) : isEditingSignalName ? (
                    <form onSubmit={commitSignalName} className="ms-signal-name-form">
                      <input
                        ref={signalNameInputRef}
                        type="text"
                        value={signalNameDraft}
                        onChange={(e) => setSignalNameDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            e.preventDefault();
                            setIsEditingSignalName(false);
                          }
                        }}
                        maxLength={48}
                        placeholder="Nombre de tu señal…"
                        className="ms-signal-name-input"
                        aria-label="Editar nombre de mi señal"
                      />
                      <button
                        type="submit"
                        className="ms-signal-name-action save"
                        title="Guardar nombre"
                        aria-label="Guardar nombre"
                      >
                        <Check size={12} />
                      </button>
                      <button
                        type="button"
                        className="ms-signal-name-action cancel"
                        onClick={() => setIsEditingSignalName(false)}
                        title="Cancelar"
                        aria-label="Cancelar edición"
                      >
                        <X size={12} />
                      </button>
                    </form>
                  ) : (
                    <div className="ms-signal-name-display">
                      <h1
                        className="ms-hero-title"
                        onClick={startEditingSignalName}
                        title="Hacé clic para editar el nombre de tu señal"
                        style={{ cursor: 'pointer' }}
                      >
                        {activeSignal?.name || 'Mi Señal Personal'}
                      </h1>
                      <button
                        type="button"
                        className="ms-signal-name-edit-btn"
                        onClick={startEditingSignalName}
                        title="Editar nombre de mi señal"
                        aria-label="Editar nombre de mi señal"
                      >
                        <Pencil size={12} />
                      </button>
                    </div>
                  )}
                </div>

                <div className="ms-hero-sub">
                  {(() => {
                    const sigKey = activeSignal?.id || 'default-signal';
                    const selfFollows =
                      socialGraph.followedSignalIds.includes(sigKey) ||
                      isFollowingActiveShared ||
                      isCuratedFollowed;
                    const realFollowers = (selfFollows ? 1 : 0) + associatedCount;
                    const realFollowing = new Set([
                      ...socialGraph.followedSignalIds,
                      ...followedUserSignalIds,
                      ...followedCuratedIds
                    ]).size;
                    return (
                      <>
                        <span className="ms-hero-fb-stat" title="Seguidores reales registrados en YOUAPP">
                          <strong className="ms-hero-stat-num">{realFollowers}</strong>{' '}
                          {realFollowers === 1 ? 'seguidor' : 'seguidores'}
                        </span>
                        <span>·</span>
                        <span className="ms-hero-fb-stat" title="Señales y canales que seguís en YOUAPP">
                          <strong className="ms-hero-stat-num">{realFollowing}</strong>{' '}
                          {realFollowing === 1 ? 'seguido' : 'seguidos'}
                        </span>
                        <span>·</span>
                      </>
                    );
                  })()}
                  {signalEventMeta && (() => {
                    const ev = getSignalEventPhase(signalEventMeta);
                    return (
                      <>
                        <span className={`ms-event-phase-pill ${ev.phase.toLowerCase()}`}>
                          {ev.phase === 'LIVE' ? '● ' : ''}
                          {ev.badge} · {signalEventMeta.category}
                        </span>
                        <span>{ev.detail}</span>
                        <span>·</span>
                      </>
                    );
                  })()}
                  <span
                    className="ms-sync-tag"
                    title={`${curatedActiveDef ? 'Señal recomendada' : isSharedSignalView ? 'Señal compartida' : 'Mi Señal'} · ${channelGroups.length} ${channelGroups.length === 1 ? 'canal' : 'canales'}${!curatedActiveDef ? ` · ${persistStatus === 'saving' ? 'Guardando…' : persistStatus === 'saved' ? 'Nube activa' : 'Local'}` : ''}`}
                    aria-label="Señal activa"
                  >
                    <Radio size={13} />
                  </span>
                </div>

                {/* Dos roles claros: Comunidad de la señal (YOUAPP) + Creador original (YouTube) */}
                {(() => {
                  const sigKey = activeSignal?.id || 'default-signal';
                  const isSub = socialGraph.followedSignalIds.includes(sigKey);
                  const curItem = currentBlock?.contentItem as any;
                  const creatorName = String(
                    curItem?.channelTitle || curItem?.channelName || curItem?.author || ''
                  ).trim();
                  const heroYtSubUrl = curItem
                    ? buildYouTubeSubscribeUrl({
                        channelId: curItem.channelId,
                        sourceUrl: curItem.originUrl || curItem.videoUrl
                      })
                    : null;
                  return (
                    <div className="ms-hero-sub-cta-row">
                      <button
                        type="button"
                        className={`ms-hero-subscribe-btn ${isSub ? 'subscribed' : ''}`}
                        onClick={() => {
                          const willSubscribe = !isSub;
                          const firstThumb =
                            rawSchedule[0]?.contentItem?.thumbnailUrl ||
                            (rawSchedule[0]?.contentItem?.providerId
                              ? `https://i.ytimg.com/vi/${rawSchedule[0].contentItem.providerId}/hqdefault.jpg`
                              : undefined);
                          const cleanRoute = `${window.location.pathname}${window.location.search}`
                            .replace(/([?&])follow=1(&|$)/, '$1')
                            .replace(/[?&]$/, '');
                          setSocialGraph((prev) =>
                            toggleFollowSignalWithMeta(prev, {
                              id: sigKey,
                              name: activeSignal?.name || 'Mi Señal',
                              route: cleanRoute || `/misenal1?signal=${encodeURIComponent(sigKey)}`,
                              thumbnailUrl: firstThumb,
                              videoCount: rawSchedule.length
                            }).graph
                          );
                          if (willSubscribe) {
                            const fromMeta = incomingFromSignalId ? findSignal100ById(incomingFromSignalId) : null;
                            recordBridgeFollow(
                              sigKey,
                              incomingBridgeSource || (incomingFromSignalId ? 'repetidora' : null),
                              incomingFromSignalId,
                              fromMeta?.title || undefined
                            );
                          }
                          setCuratedToast(
                            willSubscribe
                              ? `¡Ya sos parte de «${activeSignal?.name || 'Mi Señal'}»! La guardamos en tu Inicio.`
                              : `Dejaste de seguir a «${activeSignal?.name || 'Mi Señal'}».`
                          );
                        }}
                        title={
                          isSub
                            ? 'Sos parte de esta señal (tocá para salir)'
                            : 'Unirme a esta señal y guardarla en mi Inicio'
                        }
                        aria-label={isSub ? 'Sos parte de esta señal' : 'Unirme a esta señal'}
                      >
                        {isSub ? <UserCheck size={13} /> : <UserPlus size={13} />}
                        <span>{isSub ? 'Sos parte' : 'Unirme a esta señal'}</span>
                      </button>

                      {heroYtSubUrl && (
                        <button
                          type="button"
                          className="ms-hero-yt-creator-btn"
                          onClick={() => {
                            const chKey = String(curItem?.channelId || creatorName || 'youtube-creator');
                            recordYouTubeSubscribeClick(sigKey, chKey, creatorName || 'Creador YouTube');
                            window.open(
                              heroYtSubUrl,
                              'youapp_yt_sub',
                              'width=540,height=660,noopener,noreferrer'
                            );
                            setCuratedToast(
                              `Abriendo canal oficial${creatorName ? ` de ${creatorName}` : ''} en YouTube para confirmar suscripción.`
                            );
                          }}
                          title={`Creador original: ${creatorName || 'Canal de YouTube'} · Suscribirse en YouTube`}
                          aria-label={`Suscribirse en YouTube a ${creatorName || 'creador original'}`}
                        >
                          <ExternalLink size={12} />
                          <span>
                            {creatorName
                              ? `Suscribirse en YouTube · ${creatorName.slice(0, 22)}`
                              : 'Suscribirse en YouTube'}
                          </span>
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>

            <div className="ms-hero-actions">
              {isViewingOtherSignal && (
                <>
                  <button
                    type="button"
                    className="ms-hero-pill-btn active-follow"
                    onClick={handleReturnToMyOwnSignal}
                    title="Volver a tu propia señal"
                  >
                    <span>← Volver a Mi Señal</span>
                  </button>
                  <button
                    type="button"
                    className={`ms-hero-pill-btn ${isFollowingActiveShared ? 'active-follow' : ''}`}
                    onClick={handleToggleFollowSharedSignal}
                  >
                    <Check size={13} />
                    <span>{isFollowingActiveShared ? 'Siguiendo' : 'Seguir señal'}</span>
                  </button>
                  <button
                    type="button"
                    className="ms-hero-primary-btn"
                    onClick={handleCloneSignalToOwn}
                    title="Copiar todos los canales de esta señal a tu propia cuenta"
                  >
                    <Copy size={13} />
                    <span>Clonar en Mi Señal</span>
                  </button>
                </>
              )}

              {/* 0. Explorar las 100 señales + Armá tu señal con ATLAS */}
              <button
                type="button"
                className="ms-hero-pill-btn ms-hero-icon-reveal"
                onClick={() => navigate('/senales')}
                title="Explorar las 100 señales temáticas o armar tu señal con ATLAS"
                aria-label="Explorar señales"
                style={{
                  background: 'rgba(0, 113, 227, 0.28)',
                  borderColor: 'rgba(100, 210, 255, 0.5)'
                }}
              >
                <Sparkles size={14} color="#7dd3fc" />
                <span className="ms-hero-reveal-label">+ Señales</span>
              </button>

              {/* 1. Cambiar señal + Nueva señal */}
              <div style={{ position: 'relative', zIndex: 80 }}>
                <button
                  type="button"
                  className="ms-hero-pill-btn ms-hero-icon-reveal"
                  onClick={() => {
                    setShowShareMenu(false);
                    setShowToolsMenu(false);
                    setShowSignalSwitcher((v) => !v);
                  }}
                  title={`Cambiar señal${switchableSignals.length > 0 ? ` (${switchableSignals.length})` : ''} · Mis señales guardadas o crear una nueva`}
                  aria-label="Cambiar señal"
                >
                  <Tv size={14} />
                  <span className="ms-hero-reveal-label">
                    Cambiar señal{switchableSignals.length > 0 ? ` (${switchableSignals.length})` : ''}
                  </span>
                </button>
                {showSignalSwitcher && (
                  <>
                    <div
                      style={{ position: 'fixed', inset: 0, zIndex: 180 }}
                      onClick={() => setShowSignalSwitcher(false)}
                      aria-hidden="true"
                    />
                    <div
                      className="ms-hero-switcher-menu"
                      style={{ zIndex: 200, maxHeight: '320px', overflowY: 'auto' }}
                      role="listbox"
                      aria-label="Mis señales guardadas"
                    >
                      <div
                        style={{
                          padding: '6px 10px 4px',
                          fontSize: '10.5px',
                          fontWeight: 700,
                          letterSpacing: '0.04em',
                          textTransform: 'uppercase',
                          color: 'rgba(245, 245, 247, 0.58)'
                        }}
                      >
                        Mis señales
                      </div>
                      {switchableSignals.map((sig) => {
                        const sigBranding = signalBrandingMap[sig.id];
                        const sigCover = sigBranding?.coverDataUrl || sigBranding?.avatarDataUrl || '';
                        return (
                          <div
                            key={sig.id}
                            style={{ display: 'flex', alignItems: 'center', gap: '4px' }}
                          >
                            <button
                              type="button"
                              className={`ms-hero-switcher-item ${sig.id === activeSignal?.id ? 'current' : ''}`}
                              style={{ flex: 1, gap: '9px' }}
                              onClick={() => {
                                setShowSignalSwitcher(false);
                                handleSelectSignal(sig);
                              }}
                            >
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '9px',
                                  minWidth: 0,
                                  flex: 1
                                }}
                              >
                                {sigCover && (
                                  <img
                                    src={sigCover}
                                    alt={`Portada de ${sig.name}`}
                                    style={{
                                      width: '44px',
                                      height: '26px',
                                      borderRadius: '6px',
                                      objectFit: 'cover',
                                      flexShrink: 0,
                                      border: '1px solid rgba(255, 255, 255, 0.22)',
                                      background: 'rgba(0, 0, 0, 0.35)'
                                    }}
                                  />
                                )}
                                <span
                                  style={{
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap'
                                  }}
                                >
                                  {sig.name}
                                </span>
                              </span>
                              {sig.id === activeSignal?.id && <Check size={13} color="#64d2ff" />}
                            </button>
                            {sig.id !== activeSignal?.id && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  removeSavedSignal(sig.id);
                                  setSwitchableSignals((prev) =>
                                    prev.filter((item) => item.id !== sig.id)
                                  );
                                }}
                                title={`Quitar «${sig.name}» de esta lista`}
                                aria-label={`Quitar ${sig.name}`}
                                style={{
                                  border: 'none',
                                  background: 'transparent',
                                  color: 'rgba(245, 245, 247, 0.55)',
                                  cursor: 'pointer',
                                  padding: '5px',
                                  borderRadius: '8px',
                                  display: 'inline-flex',
                                  alignItems: 'center'
                                }}
                              >
                                <X size={12} />
                              </button>
                            )}
                          </div>
                        );
                      })}
                      <div
                        style={{
                          height: '1px',
                          background: 'rgba(255, 255, 255, 0.12)',
                          margin: '5px 4px'
                        }}
                      />
                      <button
                        type="button"
                        className="ms-hero-switcher-item"
                        style={{ color: '#64d2ff', fontWeight: 650 }}
                        onClick={() => {
                          setShowSignalSwitcher(false);
                          navigate('/create-signal');
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                          <Plus size={13} />
                          <span>Nueva señal</span>
                        </span>
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* 2. Compartir (Video + Link señal + Antena web) */}
              <div style={{ position: 'relative', zIndex: 80 }}>
                <button
                  type="button"
                  className="ms-hero-pill-btn ms-hero-icon-reveal"
                  onClick={() => {
                    setShowSignalSwitcher(false);
                    setShowToolsMenu(false);
                    setShowShareMenu((v) => !v);
                  }}
                  title="Compartir · Video, enlace de señal, QR o Antena web"
                  aria-label="Compartir"
                >
                  <Share2 size={14} />
                  <span className="ms-hero-reveal-label">Compartir</span>
                </button>
                {showShareMenu && (
                  <>
                    <div
                      style={{ position: 'fixed', inset: 0, zIndex: 180 }}
                      onClick={() => setShowShareMenu(false)}
                      aria-hidden="true"
                    />
                    <div
                      className="ms-hero-switcher-menu"
                      style={{ zIndex: 200, minWidth: '245px' }}
                      role="menu"
                      aria-label="Opciones para compartir"
                    >
                      {!curatedActiveDef && (
                        <button
                          type="button"
                          className="ms-hero-switcher-item"
                          onClick={() => {
                            setShowShareMenu(false);
                            const shareUrl = activeSignal
                              ? buildShareableSignalUrl(activeSignal, {
                                  activeBlockId: currentBlock?.id,
                                  activeVideoId: String(
                                    currentBlock?.contentItem?.providerId ||
                                      currentBlock?.contentItem?.id ||
                                      ''
                                  )
                                })
                              : buildYouAppFullSignalShareUrl('justicia-social-signal-1');
                            const name = (activeSignal?.name || 'Mi Señal').trim();
                            const countTxt =
                              activeSignal?.schedule?.length
                                ? ` (${activeSignal.schedule.length} videos)`
                                : '';
                            void shareContentUniversal({
                              title: `📺 ${name}${countTxt}`,
                              text: `Mirá mi señal «${name}» en YOUAPP TV`,
                              url: shareUrl
                            });
                            setCuratedToast('Compartiendo tu señal con el video actual…');
                          }}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                            <Share2 size={13} color="#25D366" />
                            <span style={{ fontWeight: 700, color: '#9bf5bd' }}>
                              Compartir señal por WhatsApp
                            </span>
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="ms-hero-switcher-item"
                        onClick={async () => {
                          setShowShareMenu(false);
                          const vid =
                            currentBlock?.contentItem?.providerId ||
                            currentBlock?.contentItem?.id ||
                            '';
                          const res = await shareYouAppVideo({
                            videoId: vid,
                            startSec: usePlayerStore.getState().currentTime,
                            title: currentBlock?.contentItem?.title || activeSignal?.name || 'YOUAPP TV',
                            channelName:
                              currentBlock?.contentItem?.channelTitle || activeSignal?.name || 'YOUAPP TV'
                          });
                          if (res.status === 'copied') {
                            setCuratedToast('Enlace del video en YOUAPP copiado al portapapeles.');
                          }
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                          <Share2 size={13} color="#64d2ff" />
                          <span>Compartir video actual</span>
                        </span>
                      </button>
                      {!curatedActiveDef && !isSharedSignalView && (
                        <button
                          type="button"
                          className="ms-hero-switcher-item"
                          onClick={async () => {
                            setShowShareMenu(false);
                            const url = activeSignal
                              ? buildShareableSignalUrl(activeSignal, {
                                  activeBlockId: currentBlock?.id,
                                  activeVideoId: String(
                                    currentBlock?.contentItem?.providerId ||
                                      currentBlock?.contentItem?.id ||
                                      ''
                                  )
                                })
                              : buildYouAppFullSignalShareUrl('justicia-social-signal-1');
                            try {
                              await navigator.clipboard.writeText(url);
                              setCuratedToast(
                                'Enlace de tu señal completa copiado (otros pueden seguirla o clonarla).'
                              );
                            } catch {
                              setCuratedToast(url);
                            }
                          }}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                            <Copy size={13} color="#64d2ff" />
                            <span>Copiar link de la señal</span>
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="ms-hero-switcher-item"
                        onClick={() => {
                          setShowShareMenu(false);
                          setIsInviteModalOpen(true);
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                          <UserPlus size={13} color="#64d2ff" />
                          <span>Invitar seguidores (QR y bio)</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        className="ms-hero-switcher-item"
                        onClick={() => {
                          setShowShareMenu(false);
                          setIsAntennaModalOpen(true);
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                          <Code2 size={13} color="#64d2ff" />
                          <span>Antena web (insertar)</span>
                        </span>
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* 3. Herramientas (Cobertura, Radio y Noticias, Repetidoras, Studio) */}
              <div style={{ position: 'relative', zIndex: 80 }}>
                <button
                  type="button"
                  className="ms-hero-pill-btn ms-hero-icon-reveal"
                  onClick={() => {
                    setShowSignalSwitcher(false);
                    setShowShareMenu(false);
                    setShowToolsMenu((v) => !v);
                  }}
                  title="Herramientas · Cobertura, Radio y Noticias, Repetidoras, Studio"
                  aria-label="Herramientas"
                >
                  <MoreHorizontal size={14} />
                  <span className="ms-hero-reveal-label">Herramientas</span>
                </button>
                {showToolsMenu && (
                  <>
                    <div
                      style={{ position: 'fixed', inset: 0, zIndex: 180 }}
                      onClick={() => setShowToolsMenu(false)}
                      aria-hidden="true"
                    />
                    <div
                      className="ms-hero-switcher-menu"
                      style={{ zIndex: 200, minWidth: '220px' }}
                      role="menu"
                      aria-label="Herramientas de señal"
                    >
                      <button
                        type="button"
                        className="ms-hero-switcher-item"
                        onClick={() => {
                          setShowToolsMenu(false);
                          setMobileTab('schedule');
                          setShowToolsDrawer(true);
            setEventCoverageOpenTick((t) => t + 1);
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                          <Activity size={13} color="#ff6961" />
                          <span>Cobertura en vivo</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        className="ms-hero-switcher-item"
                        onClick={() => {
                          setShowToolsMenu(false);
                          navigate(
                            `/misenal-medios?signal=${encodeURIComponent(
                              activeSignal?.id || 'justicia-social-signal-1'
                            )}`
                          );
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                          <Radio size={13} color="#64d2ff" />
                          <span>Radio y Noticias</span>
                        </span>
                      </button>
                      {SHOW_CREATOR_REPEATERS_UI && (
                        <>
                          <div
                            style={{
                              height: '1px',
                              background: 'rgba(255, 255, 255, 0.12)',
                              margin: '4px'
                            }}
                          />
                          <button
                            type="button"
                            className="ms-hero-switcher-item"
                            onClick={() => {
                              setShowToolsMenu(false);
                              navigate('/repetidoras');
                            }}
                          >
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                              <Repeat size={13} color="#64d2ff" />
                              <span>Repetidoras</span>
                            </span>
                          </button>
                        </>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* --- ESCENARIO PRINCIPAL (REPRODUCTOR + SMARTBAR + GRILLA VERTICAL) --- */}
      <main className="ms-main">
        {/* COLUMNA IZQUIERDA: REPRODUCTOR IDÉNTICO A MITV */}
        <div className="ms-player-section">
          <LiveSyncStationBar
            hideQuickAddBar
            hideSharedArrivalBanner
            signalId={activeSignal?.id || activeSignalKey}
            stationName={activeSignal?.name || 'Mi Señal YOUAPP'}
            isSharedView={isSharedSignalView}
            hideIdleButtons
            incomingSyncRoomId={searchParams.get('sync')}
            incomingWaveId={incomingWaveParam || null}
            onSaveToMySignals={() => {
              if (!activeSignal) return;
              const { __isSharedLink: _discard, ...cleanSig } = activeSignal as any;
              saveSignalToOwn(cleanSig);
              if (incomingWaveParam) {
                void recordWaveMetric(incomingWaveParam, 'follow');
              }
              setCuratedToast(`✓ «${activeSignal.name}» agregada a tus señales (ya podés editarla en tu Perfil).`);
            }}
            onAddVideoUrl={async (rawUrl) => {
              const trimmed = rawUrl.trim();
              if (!trimmed) return false;
              try {
                if (/instagram\.com\/(reel|p|tv)\//i.test(trimmed)) {
                  const igBlock: ScheduleBlock = {
                    id: `ig-${Date.now()}`,
                    position: activeSignal?.schedule?.length || 0,
                    startOffsetSec: 0,
                    durationSec: 180,
                    topic: 'Instagram',
                    contentItem: {
                      id: `ig-${Date.now()}`,
                      provider: 'external' as any,
                      providerId: trimmed,
                      title: 'Video de Instagram',
                      channelTitle: 'Instagram',
                      videoUrl: trimmed,
                      thumbnailUrl: '',
                      durationSec: 180
                    } as any
                  };
                  handleAddBlockToSignal(igBlock);
                  setCuratedToast('✓ Link de Instagram sumado a la señal (tocá «Lanzar tu Onda» para compartirlo).');
                  return true;
                }

                const looksLikeUrlOrId =
                  /^https?:\/\//i.test(trimmed) ||
                  /(youtube\.com|youtu\.be|vimeo\.com|dailymotion\.com|twitch\.tv|archive\.org)/i.test(trimmed) ||
                  /^[A-Za-z0-9_-]{11}$/.test(trimmed);

                if (looksLikeUrlOrId) {
                  const { block, kind } = await resolveUrlToScheduleBlock(
                    trimmed,
                    activeSignal?.schedule?.length || 0
                  );
                  handleAddBlockToSignal(block);
                  window.setTimeout(() => jumpTo(block.id), 120);
                  setCuratedToast(
                    `✓ ${kind === 'channel' ? 'Canal' : 'Video'} sumado y sonando: ${block.contentItem.title}`
                  );
                  return true;
                }

                // Pedido por texto o voz a ATLAS: buscar en YouTube/catálogo y sumar el mejor video reproducible
                const cleanTopic = trimmed
                  .replace(
                    /^(?:por favor\s+)?(?:agreg[aá](?:me)?|sum[aá](?:me)?|pon[eé](?:me)?|busc[aá](?:me)?|tra[eé](?:me)?)\s+/i,
                    ''
                  )
                  .replace(/^(?:este\s+video|el\s+video\s+de|la\s+canci[oó]n\s+de|el\s+tema\s+de)\s+/i, '')
                  .replace(/\s+(?:a\s+la\s+se[ñn]al|a\s+mi\s+se[ñn]al)$/i, '')
                  .trim();

                const queryTopic = cleanTopic || trimmed;
                setCuratedToast(`🔎 ATLAS buscando «${queryTopic}» en YouTube…`);

                // 1) Búsqueda directa y exacta por título en YouTube (ideal para títulos puntuales como "rial destroza a anelo")
                const existingVids = new Set(
                  (activeSignal?.schedule || []).map((b) =>
                    String(b.contentItem?.providerId || b.contentItem?.id || '').trim()
                  )
                );
                const ytHits = await searchYouTubeVideos(queryTopic, 8);
                const cleanYtHits = (ytHits || []).filter(
                  (v) => v?.videoId && /^[A-Za-z0-9_-]{11}$/.test(v.videoId)
                );
                const exactHit =
                  cleanYtHits.find((v) => !existingVids.has(v.videoId)) || cleanYtHits[0] || null;

                if (exactHit) {
                  const directBlock: ScheduleBlock = {
                    id: `yt-search-${exactHit.videoId}-${Date.now()}`,
                    position: activeSignal?.schedule?.length || 0,
                    startOffsetSec: 0,
                    durationSec: 360,
                    topic: queryTopic,
                    contentItem: {
                      id: exactHit.videoId,
                      provider: 'youtube',
                      providerId: exactHit.videoId,
                      title: exactHit.title || queryTopic,
                      channelTitle: exactHit.channelTitle || 'YouTube',
                      channelName: exactHit.channelTitle || 'YouTube',
                      channelId: exactHit.channelId || '',
                      thumbnailUrl:
                        exactHit.thumbnail || `https://i.ytimg.com/vi/${exactHit.videoId}/hqdefault.jpg`,
                      thumbnail:
                        exactHit.thumbnail || `https://i.ytimg.com/vi/${exactHit.videoId}/hqdefault.jpg`,
                      videoUrl: exactHit.videoUrl || `https://www.youtube.com/watch?v=${exactHit.videoId}`,
                      durationSec: 360,
                      isLive: Boolean(exactHit.isLive)
                    } as any
                  };
                  handleAddBlockToSignal(directBlock);
                  window.setTimeout(() => jumpTo(directBlock.id), 120);
                  setCuratedToast(`✓ ATLAS encontró y sumó: ${directBlock.contentItem.title}`);
                  return true;
                }

                // 2) Fallback: motor temático ATLAS si no hubo match directo
                const draft = await buildAtlasDraftSignal({
                  topic: queryTopic,
                  targetCount: 3
                });
                if (draft && draft.videos.length > 0) {
                  const chosen =
                    draft.videos.find((v) => !existingVids.has(v.videoId)) || draft.videos[0];
                  const converted = convertAtlasDraftToCustomSignal(
                    { ...draft, videos: [chosen] },
                    queryTopic,
                    { visibility: 'public' }
                  );
                  const newBlock = converted.schedule[0];
                  if (newBlock) {
                    const stampedBlock: ScheduleBlock = {
                      ...newBlock,
                      id: `atlas-add-${chosen.videoId}-${Date.now()}`,
                      position: activeSignal?.schedule?.length || 0
                    };
                    handleAddBlockToSignal(stampedBlock);
                    window.setTimeout(() => jumpTo(stampedBlock.id), 120);
                    setCuratedToast(`✓ ATLAS encontró y sumó: ${stampedBlock.contentItem.title}`);
                    return true;
                  }
                }
                setCuratedToast(`No encontré un video reproducible para «${queryTopic}». Probá con otro título o pegá el link.`);
                return false;
              } catch {
                setCuratedToast('No se pudo sumar ese video. Probá con otro título o link.');
                return false;
              }
            }}
            currentVideoId={String(currentBlock?.contentItem?.providerId || currentBlock?.contentItem?.id || '')}
            currentBlockIndex={currentBlockIndex}
            currentTitle={String(currentBlock?.contentItem?.title || activeSignal?.name || '')}
            isPlaying={isPlaying}
            scheduleItems={(activeSignal?.schedule || []).map((b) => ({
              videoId: String(b.contentItem?.providerId || b.contentItem?.id || '').trim(),
              title: String(b.contentItem?.title || b.topic || activeSignal?.name || 'En vivo'),
              durationSec: Number(b.durationSec || (b as any).duration || 240)
            }))}
            getCurrentTime={() => Number(usePlayerStore.getState().currentTime || 0)}
            buildBaseShareUrl={() =>
              activeSignal
                ? buildShareableSignalUrl(activeSignal, {
                    activeBlockId: currentBlock?.id,
                    activeVideoId: String(
                      currentBlock?.contentItem?.providerId || currentBlock?.contentItem?.id || ''
                    )
                  })
                : window.location.href
            }
            onRemoteSync={(st) => {
              const remoteVid = String(st.videoId || '').trim();
              if (!remoteVid) return;

              const safeSeekTo = (targetSec: number) => {
                if (!Number.isFinite(targetSec) || targetSec < 3) return;
                const dur = Number(playerRef.current?.getDuration() || 0);
                const clamped = dur > 10 ? Math.min(targetSec, Math.max(0, dur - 4)) : targetSec;
                if (clamped >= 2) {
                  void playerRef.current?.seek(clamped);
                }
              };

              // Leer siempre el estado FRESCO del store (evita cierres viejos y bucles de salto doble)
              const store = useSignalStore.getState();
              const liveActiveSignal = store.activeSignal;
              const liveCurrentBlock = liveActiveSignal?.schedule?.[store.currentBlockIndex] || null;
              const currentVid = String(
                liveCurrentBlock?.contentItem?.providerId || liveCurrentBlock?.contentItem?.id || ''
              ).trim();

              if (!liveActiveSignal) {
                if (/^[A-Za-z0-9_-]{11}$/.test(remoteVid)) {
                  const nowIso = new Date().toISOString();
                  const liveSig: any = {
                    id: `live-sync-${incomingSyncParam || remoteVid}`,
                    name: st.stationName || 'Emisora en Vivo YOUAPP',
                    prompt: 'Emisora en sincronía real',
                    createdAt: nowIso,
                    updatedAt: nowIso,
                    schedule: [
                      {
                        id: `live-blk-${remoteVid}`,
                        startOffset: 0,
                        duration: 480,
                        topic: st.stationName || 'En vivo',
                        contentItem: {
                          id: remoteVid,
                          provider: 'youtube',
                          providerId: remoteVid,
                          title: st.title || 'Transmitiendo en vivo',
                          channelTitle: st.hostName || 'Director YOUAPP',
                          thumbnailUrl: `https://i.ytimg.com/vi/${remoteVid}/hqdefault.jpg`,
                          duration: 480
                        }
                      }
                    ]
                  };
                  lastRemoteSyncJumpRef.current = { videoId: remoteVid, at: Date.now() };
                  setSignal(liveSig, { saveToOwn: false, preservePlayback: false });
                  window.setTimeout(() => safeSeekTo(st.compensatedTime), 1500);
                }
                return;
              }

              // Ya estamos en el mismo video del Director: solo ajustar segundo si pasó el tiempo de carga inicial
              if (currentVid === remoteVid) {
                if (
                  lastRemoteSyncJumpRef.current.videoId === remoteVid &&
                  Date.now() - lastRemoteSyncJumpRef.current.at < 4500
                ) {
                  return;
                }
                const localSec = Number(usePlayerStore.getState().currentTime || 0);
                if (localSec > 0.5 && Math.abs(localSec - st.compensatedTime) > 5.5) {
                  safeSeekTo(st.compensatedTime);
                }
                return;
              }

              // Si acabamos de saltar a este mismo video hace < 3s, esperar a que termine de montar
              if (
                lastRemoteSyncJumpRef.current.videoId === remoteVid &&
                Date.now() - lastRemoteSyncJumpRef.current.at < 3000
              ) {
                return;
              }

              const byVidIdx = liveActiveSignal.schedule.findIndex(
                (b) => String(b.contentItem?.providerId || b.contentItem?.id || '') === remoteVid
              );

              if (byVidIdx >= 0) {
                const targetBlock = liveActiveSignal.schedule[byVidIdx];
                if (targetBlock?.id) {
                  lastRemoteSyncJumpRef.current = { videoId: remoteVid, at: Date.now() };
                  jumpTo(targetBlock.id);
                  if (st.compensatedTime > 4) {
                    window.setTimeout(() => safeSeekTo(st.compensatedTime), 1500);
                  }
                }
                return;
              }

              // Si el Director está pasando un video que NO estaba en esta señal local,
              // inyectarlo al frente y saltar directo a él una sola vez (sin bucles)
              if (/^[A-Za-z0-9_-]{11}$/.test(remoteVid)) {
                const injectedBlock: ScheduleBlock = {
                  id: `live-sync-${remoteVid}`,
                  startOffset: 0,
                  duration: 480,
                  topic: st.stationName || liveActiveSignal.name || 'En vivo',
                  contentItem: {
                    id: remoteVid,
                    provider: 'youtube',
                    providerId: remoteVid,
                    title: st.title || 'Transmitiendo en vivo',
                    channelTitle: st.hostName || 'Director YOUAPP',
                    thumbnailUrl: `https://i.ytimg.com/vi/${remoteVid}/hqdefault.jpg`,
                    duration: 480
                  } as any
                };
                lastRemoteSyncJumpRef.current = { videoId: remoteVid, at: Date.now() };
                setSignal(
                  {
                    ...liveActiveSignal,
                    name: st.stationName || liveActiveSignal.name,
                    schedule: [injectedBlock, ...liveActiveSignal.schedule]
                  } as any,
                  { saveToOwn: false, preservePlayback: false }
                );
                if (st.compensatedTime > 4) {
                  window.setTimeout(() => safeSeekTo(st.compensatedTime), 1600);
                }
              }
            }}
            onListeningChange={(listening, mode) => {
              setIsListeningLiveSync(listening);
              if (mode) setLiveSyncListenerMode(mode);
            }}
            onToast={(msg) => setCuratedToast(msg)}
          />
          {/* DOCK ESTILO IPHONE CONTROL CENTER: 5 cuadraditos squircle dentro de su contenedor vidrio */}
          {currentBlock && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 6,
                margin: '6px auto 5px',
                width: 'fit-content',
                maxWidth: '100%',
                padding: '5px',
                borderRadius: 18,
                background: 'rgba(15, 23, 42, 0.68)',
                border: '1px solid rgba(148, 163, 184, 0.22)',
                boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.1), 0 8px 22px rgba(2, 6, 23, 0.34)',
                backdropFilter: 'blur(18px)',
                WebkitBackdropFilter: 'blur(18px)',
                boxSizing: 'border-box'
              }}
            >
              <div
                role="toolbar"
                aria-label="Accesos rápidos de tu Onda"
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(5, minmax(56px, 66px))',
                  gap: 4,
                  touchAction: 'manipulation'
                }}
              >
                {/* 1. STUDIO */}
                <button
                  type="button"
                  aria-expanded={studioModeOpen}
                  aria-label="Modo Studio (Vinilo o TV Retro)"
                  title={
                    studioModeOpen
                      ? 'Cerrar Modo Studio'
                      : studioAutoKind === 'tv'
                        ? 'Modo Studio · TV Retro y buscador'
                        : 'Modo Studio · Vinilo y buscador'
                  }
                  onClick={() => {
                    setMyListsPickerOpen(false);
                    setStudioModeOpen((prev) => {
                      const next = !prev;
                      if (next && activeStudioKind === 'tv') {
                        setRetroTvStaticPulse((p) => p + 1);
                      }
                      if (!next) setRetroTvPowerOff(false);
                      return next;
                    });
                  }}
                  onPointerDown={(e) => {
                    studioSwipeStartYRef.current = e.clientY;
                  }}
                  onPointerUp={(e) => {
                    const startY = studioSwipeStartYRef.current;
                    studioSwipeStartYRef.current = null;
                    if (startY === null) return;
                    const dy = e.clientY - startY;
                    if (dy < -18) {
                      setMyListsPickerOpen(false);
                      setStudioModeOpen(true);
                      setRetroTvPowerOff(false);
                      if (activeStudioKind === 'tv') setRetroTvStaticPulse((p) => p + 1);
                    } else if (dy > 18) {
                      setStudioModeOpen(false);
                      setRetroTvPowerOff(false);
                    }
                  }}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 3,
                    height: 50,
                    padding: '5px 4px',
                    borderRadius: 13,
                    border: studioModeOpen
                      ? '1px solid rgba(251, 191, 36, 0.72)'
                      : '1px solid rgba(255, 255, 255, 0.12)',
                    background: studioModeOpen
                      ? 'linear-gradient(180deg, rgba(245, 158, 11, 0.34) 0%, rgba(217, 119, 6, 0.22) 100%)'
                      : 'linear-gradient(180deg, rgba(30, 41, 59, 0.72) 0%, rgba(15, 23, 42, 0.82) 100%)',
                    boxShadow: studioModeOpen
                      ? 'inset 0 1px 0 rgba(255, 255, 255, 0.28), 0 6px 18px rgba(245, 158, 11, 0.24)'
                      : 'inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 4px 12px rgba(0, 0, 0, 0.26)',
                    backdropFilter: 'blur(16px)',
                    WebkitBackdropFilter: 'blur(16px)',
                    color: studioModeOpen ? '#fef3c7' : '#e2e8f0',
                    fontSize: 10.5,
                    fontWeight: 700,
                    letterSpacing: '-0.01em',
                    cursor: 'pointer',
                    transition: 'all 160ms ease'
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: '50%',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background:
                        'repeating-radial-gradient(circle at center, #090b10 0px, #1e293b 2.5px, #090b10 5px)',
                      border: studioModeOpen
                        ? '1.5px solid #fbbf24'
                        : '1px solid rgba(148, 163, 184, 0.45)'
                    }}
                  >
                    <span
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: '50%',
                        background: studioModeOpen ? '#fbbf24' : '#cbd5e1'
                      }}
                    />
                  </span>
                  <span>Studio</span>
                </button>

                {/* 2. LISTAS */}
                <button
                  type="button"
                  aria-expanded={myListsPickerOpen}
                  onClick={() => {
                    setStudioModeOpen(false);
                    setRetroTvPowerOff(false);
                    setMyListsPickerOpen((v) => !v);
                    setMyListsPickerFilter('');
                  }}
                  title="Sumar temas de Mis Listas a continuación en tu onda"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 3,
                    height: 50,
                    padding: '5px 4px',
                    borderRadius: 13,
                    border: myListsPickerOpen
                      ? '1px solid rgba(56, 189, 248, 0.78)'
                      : '1px solid rgba(255, 255, 255, 0.12)',
                    background: myListsPickerOpen
                      ? 'linear-gradient(180deg, rgba(14, 165, 233, 0.36) 0%, rgba(37, 99, 235, 0.26) 100%)'
                      : 'linear-gradient(180deg, rgba(30, 41, 59, 0.72) 0%, rgba(15, 23, 42, 0.82) 100%)',
                    boxShadow: myListsPickerOpen
                      ? 'inset 0 1px 0 rgba(255, 255, 255, 0.28), 0 6px 18px rgba(14, 165, 233, 0.28)'
                      : 'inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 4px 12px rgba(0, 0, 0, 0.26)',
                    backdropFilter: 'blur(16px)',
                    WebkitBackdropFilter: 'blur(16px)',
                    color: myListsPickerOpen ? '#f0f9ff' : '#e2e8f0',
                    fontSize: 10.5,
                    fontWeight: 700,
                    letterSpacing: '-0.01em',
                    cursor: 'pointer',
                    transition: 'all 160ms ease'
                  }}
                >
                  <BookmarkPlus size={19} color={myListsPickerOpen ? '#ffffff' : '#38bdf8'} strokeWidth={2.1} />
                  <span>Listas</span>
                </button>

                {/* 3. CENTRO: ARMÁ TU ONDA (Bóveda Diamante con disco) */}
                <button
                  type="button"
                  disabled={launchingDiamanteDock}
                  onClick={async () => {
                    if (launchingDiamanteDock) return;
                    setLaunchingDiamanteDock(true);
                    setCuratedToast('💎 Armando nueva Onda Diamante…');
                    try {
                      const sig = await buildCuratedVaultSignal({
                        id: 'diamante',
                        label: 'Música Diamante',
                        tag: 'indice:diamante',
                        maxOffset: 20200,
                        isMusic: true
                      });
                      if (sig && sig.schedule.length > 0) {
                        setSignal(sig as any, { saveToOwn: false, preservePlayback: false });
                        setCuratedToast('💎 Nueva Onda Diamante al aire');
                      } else {
                        setCuratedToast('No se pudo armar la Onda Diamante ahora.');
                      }
                    } catch {
                      setCuratedToast('No se pudo armar la Onda Diamante ahora.');
                    } finally {
                      setLaunchingDiamanteDock(false);
                    }
                  }}
                  title="Armar una nueva Onda musical desde Bóveda Diamante"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 3,
                    height: 50,
                    padding: '4px 3px',
                    borderRadius: 13,
                    border: '1px solid rgba(56, 189, 248, 0.52)',
                    background:
                      'linear-gradient(180deg, rgba(14, 165, 233, 0.34) 0%, rgba(30, 64, 175, 0.32) 100%)',
                    boxShadow:
                      'inset 0 1px 0 rgba(186, 230, 253, 0.28), 0 4px 14px rgba(14, 165, 233, 0.28)',
                    backdropFilter: 'blur(16px)',
                    WebkitBackdropFilter: 'blur(16px)',
                    color: '#f0f9ff',
                    fontSize: 9.2,
                    fontWeight: 800,
                    letterSpacing: '-0.02em',
                    lineHeight: 1.05,
                    textAlign: 'center',
                    cursor: launchingDiamanteDock ? 'wait' : 'pointer',
                    opacity: launchingDiamanteDock ? 0.72 : 1,
                    transition: 'all 160ms ease'
                  }}
                >
                  <Disc3
                    size={20}
                    color="#7dd3fc"
                    strokeWidth={2.2}
                    style={launchingDiamanteDock ? { animation: 'spin 1s linear infinite' } : undefined}
                  />
                  <span>{launchingDiamanteDock ? 'Armando…' : 'Armá tu Onda'}</span>
                </button>

                {/* 4. FOTO / NOTA */}
                <button
                  type="button"
                  onClick={() => {
                    setThoughtComposerMode('thought');
                    setThoughtInsertAfterId(currentBlock?.id || null);
                    setThoughtComposerOpen(true);
                  }}
                  title="Insertar foto o nota escrita en tu Onda"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 3,
                    height: 50,
                    padding: '5px 4px',
                    borderRadius: 13,
                    border: '1px solid rgba(255, 255, 255, 0.12)',
                    background: 'linear-gradient(180deg, rgba(30, 41, 59, 0.72) 0%, rgba(15, 23, 42, 0.82) 100%)',
                    boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 4px 12px rgba(0, 0, 0, 0.26)',
                    backdropFilter: 'blur(16px)',
                    WebkitBackdropFilter: 'blur(16px)',
                    color: '#e2e8f0',
                    fontSize: 10.5,
                    fontWeight: 700,
                    letterSpacing: '-0.01em',
                    cursor: 'pointer',
                    transition: 'all 160ms ease'
                  }}
                >
                  <Sparkles size={19} color="#7dd3fc" strokeWidth={2.1} />
                  <span>Foto</span>
                </button>

                {/* 4. DEDICAR */}
                <button
                  type="button"
                  onClick={() => {
                    setThoughtComposerMode('dedicate');
                    setThoughtInsertAfterId(null);
                    setThoughtComposerOpen(true);
                  }}
                  title="Dedicar esta Onda con foto o mensaje por WhatsApp"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 3,
                    height: 50,
                    padding: '5px 4px',
                    borderRadius: 13,
                    border: '1px solid rgba(251, 191, 36, 0.28)',
                    background: 'linear-gradient(180deg, rgba(120, 53, 15, 0.34) 0%, rgba(15, 23, 42, 0.84) 100%)',
                    boxShadow: 'inset 0 1px 0 rgba(253, 230, 138, 0.18), 0 4px 12px rgba(0, 0, 0, 0.26)',
                    backdropFilter: 'blur(16px)',
                    WebkitBackdropFilter: 'blur(16px)',
                    color: '#fef3c7',
                    fontSize: 10.5,
                    fontWeight: 700,
                    letterSpacing: '-0.01em',
                    cursor: 'pointer',
                    transition: 'all 160ms ease'
                  }}
                >
                  <Gift size={19} color="#fbbf24" strokeWidth={2.1} />
                  <span>Dedicar</span>
                </button>
              </div>

              {/* Selector segmentado iOS Vinilo | TV (solo visible cuando Studio está abierto) */}
              {studioModeOpen && (
                <div
                  role="group"
                  aria-label="Cambiar vista de Modo Studio"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 2,
                    padding: 3,
                    borderRadius: 12,
                    background: 'rgba(15, 23, 42, 0.78)',
                    border: '1px solid rgba(251, 191, 36, 0.3)',
                    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.08)'
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setStudioManualKind('vinyl');
                      setRetroTvPowerOff(false);
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      height: 24,
                      padding: '0 11px',
                      borderRadius: 9,
                      border: 'none',
                      background: activeStudioKind === 'vinyl' ? 'rgba(251, 191, 36, 0.28)' : 'transparent',
                      color: activeStudioKind === 'vinyl' ? '#fde68a' : 'rgba(148, 163, 184, 0.85)',
                      fontSize: 11,
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    <Disc3 size={12} />
                    <span>Vinilo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStudioManualKind('tv');
                      setRetroTvPowerOff(false);
                      setRetroTvStaticPulse((p) => p + 1);
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      height: 24,
                      padding: '0 11px',
                      borderRadius: 9,
                      border: 'none',
                      background: activeStudioKind === 'tv' ? 'rgba(251, 191, 36, 0.28)' : 'transparent',
                      color: activeStudioKind === 'tv' ? '#fde68a' : 'rgba(148, 163, 184, 0.85)',
                      fontSize: 11,
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    <Tv size={12} />
                    <span>TV</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Tarjeta unificada del reproductor (Video + Franja MiTV + SmartBar 3 puntos) */}
          <section className={`ms-player-card ${isStageExpanded ? 'is-expanded' : ''}`}>
          {liveGreetings.length > 0 && (
            <div className="ms-live-greetings-overlay" aria-live="polite">
              {liveGreetings.map((g) => (
                <div key={g.id} className="ms-live-greeting-pill">
                  <span>{g.emoji}</span>
                  <span>
                    <strong>{g.from}:</strong> {g.text}
                  </span>
                </div>
              ))}
            </div>
          )}
          <div
            ref={stageBoxRef}
            className={`you-tv-stage ms-stage-box ${isFloatingMini && !isStageExpanded ? 'ms-stage-floating-mini' : ''}`}
            onMouseMove={revealStageControls}
            onTouchStart={revealStageControls}
            onClick={revealStageControls}
          >
            {currentBlock ? (
              viewMode === 'you4' ? (() => {
                // Construye 4 pantallas reales con los videos de las señales (priorizando la señal activa + resto de señales)
                const pool: {
                  id: string;
                  blockId?: string;
                  title: string;
                  channelName: string;
                  provider: string;
                  providerId: string;
                  videoUrl?: string;
                  thumbnailUrl?: string;
                }[] = [];
                const seenIds = new Set<string>();
                const totalOwn = effectiveSchedule.length;
                for (let step = 0; step < totalOwn; step++) {
                  const idx = (currentBlockIndex + you4Offset + step) % totalOwn;
                  const blk = effectiveSchedule[idx];
                  if (!blk) continue;
                  const ci = blk.contentItem as any;
                  const pid = String(ci.providerId || ci.id || '').trim();
                  if (!pid || seenIds.has(pid)) continue;
                  seenIds.add(pid);
                  pool.push({
                    id: blk.id,
                    blockId: blk.id,
                    title: ci.title || blk.topic || 'Video de señal',
                    channelName: ci.channelTitle || ci.channelName || activeSignal?.name || 'Mi Señal',
                    provider: ci.provider || 'youtube',
                    providerId: pid,
                    videoUrl: ci.videoUrl,
                    thumbnailUrl: ci.thumbnail || ci.thumbnailUrl
                  });
                  if (pool.length >= 4) break;
                }
                if (pool.length < 4) {
                  for (const sig of CURATED_SIGNALS_PILOT) {
                    for (const ch of sig.channels) {
                      if (seenIds.has(ch.videoId)) continue;
                      seenIds.add(ch.videoId);
                      pool.push({
                        id: `cur-${sig.id}-${ch.id}`,
                        title: ch.videoTitle,
                        channelName: `${ch.channelName} · ${sig.title}`,
                        provider: 'youtube',
                        providerId: ch.videoId,
                        videoUrl: `https://www.youtube.com/watch?v=${ch.videoId}`,
                        thumbnailUrl: `https://i.ytimg.com/vi/${ch.videoId}/hqdefault.jpg`
                      });
                      if (pool.length >= 4) break;
                    }
                    if (pool.length >= 4) break;
                  }
                }
                const quadItems = pool.slice(0, 4);
                const ytOrigin =
                  typeof window !== 'undefined' ? encodeURIComponent(window.location.origin) : '';

                return (
                  <div className="ms-you4-grid" aria-label="YOU4 · 4 pantallas simultáneas de señales">
                    {quadItems.map((slot, slotIdx) => {
                      const isAudioActive = you4AudioSlot === slotIdx;
                      const isDirect =
                        slot.provider === 'direct' ||
                        Boolean(slot.videoUrl && /\.(mp4|webm|m3u8)(\?|$)/i.test(slot.videoUrl));

                      return (
                        <div
                          key={`${slot.id}-${slotIdx}`}
                          className={`ms-you4-tile ${isAudioActive ? 'audio-active' : ''}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelectYou4Audio(slotIdx);
                          }}
                        >
                          {isDirect && slot.videoUrl ? (
                            <video
                              ref={(el) => {
                                you4VideosRef.current[slotIdx] = el;
                              }}
                              src={slot.videoUrl}
                              autoPlay
                              loop
                              playsInline
                              muted={!isAudioActive}
                              onTimeUpdate={(e) => {
                                const v = e.currentTarget;
                                const dur = Number.isFinite(v.duration) ? v.duration : 0;
                                you4ProgressRef.current[slotIdx] = {
                                  currentTime: v.currentTime || 0,
                                  duration: dur,
                                  playing: !v.paused
                                };
                                if (slotIdx === you4AudioSlotRef.current && dur > 0) {
                                  usePlayerStore.getState().setProgress(v.currentTime || 0, dur);
                                }
                              }}
                              className="ms-you4-media"
                            />
                          ) : (
                            <iframe
                              ref={(el) => {
                                you4IframesRef.current[slotIdx] = el;
                              }}
                              title={`YOU4 · ${slot.title}`}
                              src={`https://www.youtube.com/embed/${encodeURIComponent(slot.providerId)}?autoplay=1&mute=${slotIdx === 0 ? 0 : 1}&controls=0&iv_load_policy=3&rel=0&modestbranding=1&playsinline=1&enablejsapi=1${ytOrigin ? `&origin=${ytOrigin}` : ''}`}
                              onLoad={(e) => {
                                try {
                                  e.currentTarget.contentWindow?.postMessage(
                                    JSON.stringify({ event: 'listening', id: slotIdx, channel: 'widget' }),
                                    '*'
                                  );
                                } catch {
                                  // ignore
                                }
                              }}
                              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                              allowFullScreen
                              className="ms-you4-media"
                            />
                          )}

                          <div className="ms-you4-top-bar">
                            <span className="ms-you4-ch-badge">
                              {slotIdx + 1} · {slot.channelName}
                            </span>
                            <div className="ms-you4-tile-actions">
                              <button
                                type="button"
                                className={`ms-you4-chip ${isAudioActive ? 'active' : ''}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSelectYou4Audio(slotIdx);
                                }}
                                title={isAudioActive ? 'Audio activo en esta pantalla' : 'Escuchar esta pantalla'}
                              >
                                {isAudioActive ? <Volume2 size={11} /> : <VolumeX size={11} />}
                                <span>{isAudioActive ? 'Audio' : 'Mudo'}</span>
                              </button>
                              <button
                                type="button"
                                className="ms-you4-chip"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (slot.blockId) {
                                    jumpTo(slot.blockId);
                                  }
                                  setViewMode('single');
                                }}
                                title="Ver esta pantalla en grande"
                                aria-label="Ver esta pantalla en grande"
                              >
                                <Maximize2 size={11} />
                              </button>
                            </div>
                          </div>

                          <div className="ms-you4-bottom-bar">
                            <span className="ms-you4-title">{slot.title}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })() : viewMode === 'mosaic' && moments.length >= 4 ? (
                <div style={{ position: 'absolute', inset: 0 }}>
                  <MosaicPlayerGrid
                    moments={moments}
                    currentBlock={currentBlock}
                    onSelect={(m) => handleMomentClick(m)}
                    thumbnailFallbackUrl={activeBlockThumb}
                    isPlaying={isPlaying}
                  />
                  {isAnalyzingYOU4 && (
                    <div className="ms-analyzing-pill">
                      <Sparkles size={16} /> ✦ Analizando video...
                    </div>
                  )}
                  <YouRing
                    playing={isPlaying}
                    signalProgress={signalProgress}
                    onPlayPause={handlePlayPause}
                    onNext={handleNext}
                    onPrevious={handlePrevious}
                    onSurprise={handleSurprise}
                    onDirector={handleDirector}
                    isMosaic={true}
                    onExitMosaic={() => setViewMode('single')}
                  />
                </div>
              ) : (
                <div style={{ position: 'absolute', inset: 0 }}>
                  <SwipePageTurnStage
                    enabled={effectiveSchedule.length > 1}
                    onNext={handleNext}
                    onPrevious={handlePrevious}
                    onTapPlayPause={handlePlayPause}
                    nextLabel="⏭ Siguiente video"
                    prevLabel="⏮ Video anterior"
                  >
                  {(() => {
                    const isThoughtNow = isWaveThoughtBlock(currentBlock);
                    if (!isThoughtNow && currentBlock) {
                      lastMediaBlockRef.current = currentBlock;
                    }
                    const mediaBlock = isThoughtNow
                      ? (lastMediaBlockRef.current &&
                          effectiveSchedule.some((b) => b.id === lastMediaBlockRef.current?.id)
                          ? lastMediaBlockRef.current
                          : effectiveSchedule.find((b) => !isWaveThoughtBlock(b)) || null)
                      : currentBlock;

                    return (
                      <>
                        {mediaBlock &&
                        (mediaBlock.contentItem.provider === 'dailymotion' ||
                          Boolean(extractDailymotionVideoId(mediaBlock.contentItem.videoUrl || ''))) ? (
                          <DailymotionOfficialPlayer
                            videoIdOrUrl={
                              mediaBlock.contentItem.videoUrl ||
                              mediaBlock.contentItem.providerId ||
                              mediaBlock.contentItem.id
                            }
                          />
                        ) : mediaBlock ? (
                          <YouAppPlayer
                            key={`${mediaBlock.id}-${mediaBlock.contentItem.providerId || mediaBlock.contentItem.id}`}
                            ref={playerRef}
                            item={{
                              blockId: mediaBlock.id,
                              provider: mediaBlock.contentItem.provider as any,
                              providerContentId: mediaBlock.contentItem.providerId || mediaBlock.contentItem.id,
                              playbackUrl: mediaBlock.contentItem.videoUrl,
                              title: mediaBlock.contentItem.title,
                              durationSec: mediaBlock.durationSec,
                              autoplay: true,
                              muted: isSharedSignalView && !sharedAudioUnlocked
                            }}
                            onEnded={() => {
                              if (!isWaveThoughtBlock(useSignalStore.getState().activeSignal?.schedule?.[useSignalStore.getState().currentBlockIndex])) {
                                handleVideoEndedWithContinuousMode();
                              }
                            }}
                            onError={(err) => {
                              console.error(err);
                              if (isListeningLiveSync && liveSyncListenerMode === 'live-host') {
                                setCuratedToast(
                                  'YouTube restringió este video en este navegador. Al cambiar de tema el Director, se sincroniza solo.'
                                );
                                return;
                              }
                              if (isUnplayableYouTubeError(err)) {
                                const failedBlockId = mediaBlock.id;
                                if (lastErrorSkippedBlockRef.current === failedBlockId) return;
                                lastErrorSkippedBlockRef.current = failedBlockId;
                                const ytId = mediaBlock.contentItem.providerId || mediaBlock.contentItem.id;
                                void reportUnplayableYouTubeVideo(ytId, err, 'MiSenal1');
                                if (canAutoSkip('MiSenal1', 3)) {
                                  window.setTimeout(() => {
                                    const liveBlockId = useSignalStore.getState().currentBlockId;
                                    if (liveBlockId === failedBlockId) {
                                      handleVideoEndedWithContinuousMode();
                                    }
                                  }, 1200);
                                } else {
                                  setCuratedToast(
                                    'Varios videos consecutivos no pudieron reproducirse en este navegador. Tocá Play o elegí otro tema.'
                                  );
                                }
                              }
                            }}
                            onReady={(duration) => {
                              if (isSharedSignalView) {
                                usePlayerStore.getState().setIsMuted(false, true);
                                void playerRef.current?.unmute?.();
                                void playerRef.current?.play?.();
                              }
                              if (
                                !mediaBlock?.durationSec ||
                                mediaBlock.durationSec <= 0 ||
                                Math.abs(duration - mediaBlock.durationSec) > 10
                              ) {
                                void fetchMoments(duration);
                              }
                            }}
                            hideResumePrompt
                          />
                        ) : null}

                        {isThoughtNow && (
                          <WaveThoughtPlayerCard
                            block={currentBlock}
                            actionLabel={
                              mediaBlock && lastMediaBlockRef.current?.id === mediaBlock.id
                                ? 'Volver al video'
                                : 'Siguiente'
                            }
                            onComplete={() => {
                              const ps = usePlayerStore.getState();
                              const trackAlreadyEnded =
                                ps.playbackState === 'ended' ||
                                (ps.duration > 10 && ps.currentTime >= ps.duration - 2);
                              if (
                                mediaBlock &&
                                lastMediaBlockRef.current?.id === mediaBlock.id &&
                                !trackAlreadyEnded
                              ) {
                                jumpTo(mediaBlock.id);
                              } else {
                                handleVideoEndedWithContinuousMode();
                              }
                            }}
                          />
                        )}
                      </>
                    );
                  })()}

                  {retroTvModeOpen && (
                    <RetroTvScreenOverlay
                      channelNumber={currentBlockIndex + 1}
                      signalName={activeSignal?.name || 'Mi Señal'}
                      isBw={retroTvBw}
                      isPowerOff={retroTvPowerOff}
                      volumePct={retroTvVolume}
                      staticPulse={retroTvStaticPulse}
                    />
                  )}

                  {/* Botón visible de 1 toque para activar sonido en links compartidos (política autoplay Chrome/Safari) */}
                  {((isSharedSignalView && !sharedAudioUnlocked) || isMuted) && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSharedAudioUnlocked(true);
                        usePlayerStore.getState().setIsMuted(false, true);
                        void playerRef.current?.unmute();
                        void playerRef.current?.play();
                      }}
                      style={{
                        position: 'absolute',
                        top: '16px',
                        left: '50%',
                        transform: 'translateX(-50%)',
                        zIndex: 42,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '10px 18px',
                        borderRadius: '999px',
                        border: '1px solid rgba(56, 189, 248, 0.7)',
                        background: 'rgba(10, 15, 28, 0.88)',
                        backdropFilter: 'blur(14px)',
                        color: '#f8fafc',
                        fontSize: '13px',
                        fontWeight: 700,
                        boxShadow: '0 10px 30px rgba(0,0,0,0.55)',
                        cursor: 'pointer'
                      }}
                    >
                      <Volume2 size={16} color="#38bdf8" />
                      <span>Tocar para activar sonido</span>
                    </button>
                  )}

                  {/* Desmontar YouRing mientras reproduce con HUD oculto para no obstruir IntersectionObserver v2 de YouTube (evita Error 150 por visibilityFraction: 0) */}
                  {(!isPlaying || controlsVisible) && (
                    <div className="ms-stage-hud visible">
                      <YouRing
                        playing={isPlaying}
                        signalProgress={signalProgress}
                        onPlayPause={handlePlayPause}
                        onNext={handleNext}
                        onPrevious={handlePrevious}
                        onSurprise={() => {
                          setViewMode((prev) => {
                            const nextMode = prev === 'you4' ? 'single' : 'you4';
                            if (nextMode === 'you4') {
                              setYou4AudioSlot(0);
                              setYou4Offset(0);
                            }
                            return nextMode;
                          });
                        }}
                        onDirector={handleDirector}
                        isMosaic={false}
                      />
                    </div>
                  )}
                  </SwipePageTurnStage>
                </div>
              )
            ) : (
              <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8' }}>
                Iniciando emisión...
              </div>
            )}
          </div>

          {repeaterHandoff && (
            <div
              role="status"
              aria-live="polite"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                padding: '8px 12px',
                margin: '6px 0 2px',
                borderRadius: 14,
                border: '1px solid rgba(100, 210, 255, 0.42)',
                background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.92), rgba(14, 116, 144, 0.32))',
                backdropFilter: 'blur(14px)',
                color: '#f8fafc',
                fontSize: 12.5,
                flexWrap: 'wrap'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <Radio size={15} color="#64d2ff" />
                <span>
                  Fin de señal · Sintonizando siguiente señal <strong>{repeaterHandoff.title}</strong> en{' '}
                  <strong>{repeaterHandoff.secondsLeft}s</strong>
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  type="button"
                  onClick={() => void executeRepeaterHandoff(repeaterHandoff.id)}
                  style={{
                    padding: '5px 11px',
                    borderRadius: 999,
                    border: 'none',
                    background: '#0a84ff',
                    color: '#fff',
                    fontSize: 11.5,
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Ir ahora
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRepeaterHandoff(null);
                    next();
                  }}
                  style={{
                    padding: '5px 10px',
                    borderRadius: 999,
                    border: '1px solid rgba(255,255,255,0.22)',
                    background: 'rgba(255,255,255,0.08)',
                    color: '#e2e8f0',
                    fontSize: 11.5,
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  Repetir señal
                </button>
              </div>
            </div>
          )}

          {/* CONSOLA UNIFICADA DESPLEGABLE DESDE LA PERILLA YOUAPP (x2 + SmartBar + Resonancia + Guardar + Compartir + ATLAS DJ) */}
          <PlayerControlsDrawer
            handleVariant="white-dot"
            defaultOpenDesktop={false}
            quickSaveItem={
              currentBlock
                ? {
                    id: currentBlock.contentItem?.id || currentBlock.id,
                    videoId: (currentBlock.contentItem as { providerId?: string })?.providerId,
                    title: currentBlock.contentItem?.title || activeSignal?.name || 'Video',
                    author:
                      (currentBlock.contentItem as { channelTitle?: string; author?: string })?.channelTitle ||
                      (currentBlock.contentItem as { author?: string })?.author ||
                      activeSignal?.name,
                    thumbnailUrl: currentBlock.contentItem?.thumbnailUrl,
                    sourceUrl: (currentBlock.contentItem as { sourceUrl?: string; url?: string })?.sourceUrl ||
                      (currentBlock.contentItem as { url?: string })?.url,
                    provider: currentBlock.contentItem?.provider || 'youtube'
                  }
                : null
            }
          >
          {currentBlock && (() => {
            const ci = currentBlock.contentItem as any;
            const ytId =
              (ci?.providerId && /^[A-Za-z0-9_-]{11}$/.test(String(ci.providerId)) && String(ci.providerId)) ||
              (ci?.id && /^[A-Za-z0-9_-]{11}$/.test(String(ci.id)) && String(ci.id)) ||
              '';
            const sourceUrl =
              ci?.sourceUrl ||
              ci?.url ||
              (ytId ? `https://www.youtube.com/watch?v=${ytId}` : window.location.href);
            const authorName = ci?.channelTitle || ci?.author || activeSignal?.name || 'YOUAPP';
            const likeKey = ytId ? `yt:${ytId}` : `ms:${ci?.id || currentBlock.id}`;
            const isLiked = Boolean(socialGraph?.likedVideoKeys?.includes(likeKey));
            const likeCount = socialGraph?.videoLikeCounts?.[likeKey] ?? 0;
            const followKey = `creator:${authorName.toLowerCase()}`;
            const isFollowed = Boolean(socialGraph?.followedCreatorKeys?.includes(followKey));
            const ytSubUrl = buildYouTubeSubscribeUrl({
              channelId: ci?.channelId,
              sourceUrl: ci?.originUrl || sourceUrl
            });
            const channelAvatar = resolveKnownChannelAvatar(authorName, ci?.channelAvatarUrl);
            const gridMetaForCurrent = gridVideoMetaMap[String(ci?.providerId || ci?.id || ytId || '').trim()];
            const resolvedViews =
              playingVideoMeta?.viewCount ??
              gridMetaForCurrent?.viewCount ??
              (typeof (ci as any)?.viewCount === 'number' ? (ci as any).viewCount : null);
            const viewsLabel = formatCompactViews(resolvedViews, Boolean(playingVideoMeta?.isLive));
            const dateLabel =
              formatPublishedDateEs(
                playingVideoMeta?.publishedAt ||
                  gridMetaForCurrent?.publishedAt ||
                  ci?.publishedAt ||
                  (ci as any)?.publishedLabel
              ) || gridMetaForCurrent?.publishedText || null;

            return (
              <div className="ms-mitv-info-bar">
                <div className="ms-mitv-top-row">
                  <div className="ms-mitv-social-left">
                    <button
                      type="button"
                      className="ms-channel-profile-pill"
                      onClick={() => navigate('/perfil')}
                      title={`Usuario YOUAPP: ${youappPlayerUser.displayName} (${youappPlayerUser.handle}) · Ir al perfil`}
                    >
                      {youappPlayerUser.avatarUrl ? (
                        <img
                          src={youappPlayerUser.avatarUrl}
                          alt={youappPlayerUser.displayName}
                          style={{
                            width: 18,
                            height: 18,
                            borderRadius: 999,
                            objectFit: 'cover',
                            flexShrink: 0
                          }}
                        />
                      ) : (
                        <span
                          style={{
                            width: 18,
                            height: 18,
                            borderRadius: 999,
                            background: 'linear-gradient(135deg, #0ea5e9, #6366f1)',
                            color: '#ffffff',
                            fontSize: 10,
                            fontWeight: 800,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0
                          }}
                        >
                          {youappPlayerUser.initial}
                        </span>
                      )}
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: 700 }}>
                        {youappPlayerUser.displayName}
                      </span>
                      <span style={{ opacity: 0.65, fontWeight: 600, fontSize: 10.5, flexShrink: 0 }}>
                        · YOUAPP
                      </span>
                    </button>

                    <button
                      type="button"
                      className={`ms-top-icon-btn ${likeCount > 0 ? 'has-count' : ''} ${isLiked ? 'is-liked' : ''}`}
                      onClick={() => {
                        setSocialGraph((prev) => {
                          const res = toggleLikeVideoWithMeta(prev, {
                            key: likeKey,
                            title: ci?.title || 'Video',
                            author: authorName,
                            thumbnailUrl:
                              ci?.thumbnail ||
                              ci?.thumbnailUrl ||
                              (ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : ''),
                            sourceUrl
                          });
                          if (res.active) {
                            recordAtlasEarFeedback({ title: ci?.title || '', channelName: authorName }, 'like');
                          }
                          setCuratedToast(res.active ? `❤️ Te gusta (${res.count})` : 'Me gusta quitado.');
                          return res.graph;
                        });
                      }}
                      title={isLiked ? `Te gusta (${likeCount})` : 'Me gusta'}
                      aria-label="Me gusta"
                      aria-pressed={isLiked}
                    >
                      <Heart size={14} fill={isLiked ? '#ff375f' : 'none'} strokeWidth={2.1} />
                      {likeCount > 0 && <span className="ms-like-count">{likeCount}</span>}
                    </button>

                    <button
                      type="button"
                      className={`ms-top-icon-btn ${isFollowed ? 'is-subbed' : ''}`}
                      onClick={() => {
                        const willSub = !isFollowed;
                        setSocialGraph((prev) =>
                          toggleFollowCreatorWithMeta(prev, {
                            key: followKey,
                            name: authorName,
                            provider: ci?.provider || 'youtube',
                            sourceUrl
                          }).graph
                        );
                        const isApk = Boolean((window as unknown as { YouAppAndroidPiP?: unknown }).YouAppAndroidPiP) || /;\s*wv\)/i.test(navigator.userAgent || '');
                        if (willSub && ytSubUrl && !isApk) {
                          recordYouTubeSubscribeClick(
                            activeSignal?.id || 'default-signal',
                            String(ci?.channelId || authorName),
                            authorName
                          );
                          window.open(ytSubUrl, 'youapp_yt_sub', 'width=540,height=660,noopener,noreferrer');
                          setCuratedToast(`Siguiendo a «${authorName}» en YOUAPP y YouTube.`);
                        } else {
                          setCuratedToast(
                            willSub ? `Siguiendo a «${authorName}».` : `Dejaste de seguir a «${authorName}».`
                          );
                        }
                      }}
                      title={isFollowed ? 'Siguiendo creador' : 'Seguir creador en YOUAPP y YouTube'}
                      aria-label={isFollowed ? 'Siguiendo creador' : 'Seguir creador'}
                      aria-pressed={isFollowed}
                    >
                      {isFollowed ? <UserCheck size={15} strokeWidth={2.2} /> : <UserPlus size={15} strokeWidth={2.1} />}
                    </button>

                    {(() => {
                      const sigKey = activeSignal?.id || 'default-signal';
                      const isJoinedSignal = Boolean(socialGraph?.followedSignalIds?.includes(sigKey));
                      return (
                        <button
                          type="button"
                          className={`ms-mitv-join-signal-btn ${isJoinedSignal ? 'is-joined' : ''}`}
                          onClick={() => {
                            const willJoin = !isJoinedSignal;
                            const firstThumb =
                              rawSchedule[0]?.contentItem?.thumbnailUrl ||
                              (rawSchedule[0]?.contentItem?.providerId
                                ? `https://i.ytimg.com/vi/${rawSchedule[0].contentItem.providerId}/hqdefault.jpg`
                                : undefined);
                            const cleanRoute = `${window.location.pathname}${window.location.search}`
                              .replace(/([?&])follow=1(&|$)/, '$1')
                              .replace(/[?&]$/, '');
                            setSocialGraph((prev) =>
                              toggleFollowSignalWithMeta(prev, {
                                id: sigKey,
                                name: activeSignal?.name || 'Mi Señal',
                                route: cleanRoute || `/misenal1?signal=${encodeURIComponent(sigKey)}`,
                                thumbnailUrl: firstThumb,
                                videoCount: rawSchedule.length
                              }).graph
                            );
                            if (willJoin) {
                              if (incomingWaveParam) {
                                void recordWaveMetric(incomingWaveParam, 'follow');
                              }
                              const fromMeta = incomingFromSignalId ? findSignal100ById(incomingFromSignalId) : null;
                              recordBridgeFollow(
                                sigKey,
                                incomingBridgeSource || (incomingFromSignalId ? 'repetidora' : null),
                                incomingFromSignalId,
                                fromMeta?.title || undefined
                              );
                            }
                            setCuratedToast(
                              willJoin
                                ? `¡Ya sos parte de «${activeSignal?.name || 'esta señal'}»! Guardada en tu Inicio.`
                                : `Dejaste de seguir a «${activeSignal?.name || 'esta señal'}».`
                            );
                          }}
                          title={
                            isJoinedSignal
                              ? 'Sos parte de esta señal en YOUAPP (tocá para salir)'
                              : 'Unirme a esta señal y guardarla en mi Inicio'
                          }
                          aria-pressed={isJoinedSignal}
                        >
                          {isJoinedSignal ? <Check size={12} /> : <Radio size={12} />}
                          <span>{isJoinedSignal ? 'Sos parte' : 'Unirme a la señal'}</span>
                        </button>
                      );
                    })()}
                  </div>

                  <div className="ms-mitv-actions-right">
                    <button
                      type="button"
                      className="ms-top-icon-btn"
                      onClick={async () => {
                        const shareUrl =
                          activeSignal && ytId
                            ? buildShareableSignalUrl(activeSignal, {
                                activeBlockId: currentBlock?.id,
                                activeVideoId: ytId
                              })
                            : ytId
                              ? `https://youapptv.com/?v=${encodeURIComponent(ytId)}`
                              : window.location.href;
                        await shareContentUniversal({
                          title: `${ci?.title || activeSignal?.name || 'Mi Señal'} · YOUAPP`,
                          text: 'Mi señal en YOUAPP',
                          url: shareUrl,
                          thumbnailUrl: ci?.thumbnailUrl || (ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : undefined),
                          subtitle: `${activeSignal?.name || 'Mi Señal'} · ${authorName}`,
                          badge: 'MI SEÑAL'
                        });
                      }}
                      title="Compartir este video"
                      aria-label="Compartir"
                    >
                      <Share2 size={14} />
                    </button>

                    <button
                      type="button"
                      className="ms-top-icon-btn"
                      onClick={async () => {
                        const androidBridge = (window as any).YouAppAndroidPiP;
                        if (androidBridge && typeof androidBridge.enterPiP === 'function') {
                          androidBridge.enterPiP();
                          return;
                        }
                        const docPiP = (window as any).documentPictureInPicture;
                        if (docPiP && typeof docPiP.requestWindow === 'function' && ytId) {
                          try {
                            if (docPiP.window && !docPiP.window.closed) {
                              docPiP.window.close();
                              return;
                            }
                            const pipParams = new URLSearchParams({ provider: 'youtube', id: ytId });
                            const pipWin: Window = await docPiP.requestWindow({ width: 420, height: 245 });
                            pipWin.document.title = `${ci?.title || 'YOUAPP'} · YOUAPP`;
                            pipWin.document.body.style.cssText =
                              'margin:0;background:#000;overflow:hidden;width:100vw;height:100vh;';
                            const ifr = pipWin.document.createElement('iframe');
                            ifr.src = `${window.location.origin}/pip-frame?${pipParams.toString()}`;
                            ifr.allow =
                              'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen';
                            ifr.allowFullscreen = true;
                            ifr.style.cssText = 'border:0;width:100%;height:100%;display:block;';
                            pipWin.document.body.appendChild(ifr);
                            return;
                          } catch {
                            // ignore
                          }
                        }
                        setCuratedToast('En la APK Android o PC Chrome/Edge abre la ventana flotante PiP.');
                      }}
                      title="Ventana flotante (Picture-in-Picture)"
                      aria-label="Ventana flotante PiP"
                    >
                      <PictureInPicture2 size={14} />
                    </button>

                    <button
                      type="button"
                      className="ms-top-icon-btn"
                      onClick={() => setIsCastOpen((v) => !v)}
                      title="Transmitir a tu TV"
                      aria-label="Transmitir a tu TV"
                      style={
                        googleCastDeviceName || connectedCastCode || isCastOpen
                          ? { color: '#38bdf8', borderColor: 'rgba(56, 189, 248, 0.55)' }
                          : undefined
                      }
                    >
                      <Cast size={14} />
                    </button>

                    <button
                      type="button"
                      className="ms-top-icon-btn"
                      onClick={() => setIsStageExpanded((v) => !v)}
                      title={isStageExpanded ? 'Salir de pantalla ampliada' : 'Agrandar pantalla'}
                      aria-label={isStageExpanded ? 'Salir de pantalla ampliada' : 'Agrandar pantalla'}
                    >
                      {isStageExpanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                    </button>
                  </div>
                </div>

                <strong className="ms-mitv-title">{ci?.title || activeSignal?.name}</strong>
                {(viewsLabel || dateLabel) && (
                  <span className="ms-mitv-meta">
                    {[viewsLabel, dateLabel].filter(Boolean).join(' · ')}
                  </span>
                )}
              </div>
            );
          })()}

          {/* BARRA INTELIGENTE UNIFICADA ESTILO MITV (3 puntos: 🟠 Momentos · 🔵 YOU4 · 🟢 Transmitir + Controles) */}
          <div className="ms-smartbar-slot" style={{ position: 'relative' }} ref={castBoxRef}>
            {isCastOpen && (
              <div className="ms-cast-popover" role="dialog" aria-label="Transmitir YOUAPP">
                <div className="ms-cast-head">Transmitir a tu TV</div>

                {typeof (window as any).YouAppAndroidPiP?.openCastSettings === 'function' && (
                  <>
                    <button
                      type="button"
                      className="ms-hero-switcher-item"
                      onClick={() => {
                        setIsCastOpen(false);
                        (window as any).YouAppAndroidPiP.openCastSettings();
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                        <Cast size={14} color="#30d158" />
                        <span>Elegir mi TV / Chromecast ahora</span>
                      </span>
                    </button>
                    <div className="ms-cast-divider" />
                  </>
                )}

                <button
                  type="button"
                  className="ms-hero-switcher-item"
                  onClick={() => void handleChromeNativeCast()}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                    <Cast size={14} color="#38bdf8" />
                    <span>Transmitir a Chromecast / Google TV</span>
                  </span>
                </button>
                <div className="ms-cast-divider" />

                {googleCastDeviceName || connectedCastCode ? (
                  <div className="ms-cast-connected" style={{ flexDirection: 'column', alignItems: 'stretch', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                      <span>
                        📺 En <strong>{googleCastDeviceName || `TV ${connectedCastCode}`}</strong>
                      </span>
                      <button
                        type="button"
                        className="ms-cast-stop-btn"
                        onClick={handleDisconnectCast}
                      >
                        Desconectar
                      </button>
                    </div>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        type="button"
                        className="ms-cast-connect-btn"
                        style={{ flex: 1, padding: '6px 8px', fontSize: '12px' }}
                        onClick={() => {
                          if (googleCastDeviceName) void sendGoogleCastMessage('PREV');
                          else castSenderBridgeRef.current?.sendAction('PREV', {});
                        }}
                      >
                        ⏮ Ant
                      </button>
                      <button
                        type="button"
                        className="ms-cast-connect-btn"
                        style={{ flex: 1, padding: '6px 8px', fontSize: '12px' }}
                        onClick={() => {
                          if (googleCastDeviceName) void sendGoogleCastMessage('PLAY_PAUSE');
                          else castSenderBridgeRef.current?.sendAction('PLAY_PAUSE', {});
                        }}
                      >
                        ⏯ Pausa
                      </button>
                      <button
                        type="button"
                        className="ms-cast-connect-btn"
                        style={{ flex: 1, padding: '6px 8px', fontSize: '12px' }}
                        onClick={() => {
                          if (googleCastDeviceName) void sendGoogleCastMessage('NEXT');
                          else castSenderBridgeRef.current?.sendAction('NEXT', {});
                        }}
                      >
                        Sig ⏭
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {accountTvPin && (
                      <>
                        <button
                          type="button"
                          className="ms-hero-switcher-item"
                          onClick={() => connectCastToCode(accountTvPin)}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                            <Cast size={14} color="#38bdf8" />
                            <span>Enviar a mi TV (PIN {accountTvPin})</span>
                          </span>
                        </button>
                        <div className="ms-cast-divider" />
                      </>
                    )}
                    <form className="ms-cast-code-form" onSubmit={handleConnectCastCode}>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={castTargetCodeInput}
                        onChange={(e) => setCastTargetCodeInput(e.target.value)}
                        placeholder="Código de TV (ej. 4829)"
                        aria-label="Código de TV"
                      />
                      <button type="submit" className="ms-cast-connect-btn">
                        Conectar
                      </button>
                    </form>
                    <div style={{ fontSize: '11px', color: 'rgba(203, 213, 225, 0.72)', padding: '4px 2px 0' }}>
                      Abrí <strong>youapptv.com/tele</strong> en tu TV para ver el código.
                    </div>
                  </>
                )}

                <div className="ms-cast-divider" />

                <button
                  type="button"
                  className="ms-hero-switcher-item"
                  onClick={() => setIsReceivingCast((v) => !v)}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                    <Tv size={14} color="#64d2ff" />
                    <span>
                      {isReceivingCast
                        ? `Esta pantalla · Código ${myTvCode}`
                        : 'Recibir en esta pantalla (Modo TV)'}
                    </span>
                  </span>
                </button>

                {isReceivingCast && (
                  <div className="ms-cast-mycode">
                    <span>Código de esta TV</span>
                    <strong>{myTvCode}</strong>
                  </div>
                )}
              </div>
            )}

            <SmartBar
              unifiedAppleMode
              hideAppleDots
              isPlaying={isPlaying}
              onPlayPause={handlePlayPause}
              onSeek={(t) => {
                if (viewMode === 'you4') {
                  handleYou4Seek(t);
                } else {
                  void playerRef.current?.seek(t);
                }
              }}
              isMosaic={viewMode === 'mosaic'}
              onToggleMosaic={handleDirector}
              isYou4={viewMode === 'you4'}
              onToggleYou4={() => {
                setViewMode((prev) => {
                  const nextMode = prev === 'you4' ? 'single' : 'you4';
                  if (nextMode === 'you4') {
                    setYou4AudioSlot(0);
                    setYou4Offset(0);
                  }
                  return nextMode;
                });
              }}
              isCasting={Boolean(isCastOpen || googleCastDeviceName || connectedCastCode || isReceivingCast)}
              onToggleCast={() => setIsCastOpen((v) => !v)}
              isMutedExternal={isMuted}
              onToggleMuteExternal={() => {
                if (isMuted) void playerRef.current?.unmute();
                else void playerRef.current?.mute();
              }}
              isFullscreen={isStageExpanded}
              onToggleFullscreen={() => setIsStageExpanded((v) => !v)}
              backgroundAudioItem={
                currentBlock?.contentItem?.provider === 'youtube' && currentBlock?.contentItem?.providerId
                  ? {
                      videoId: currentBlock.contentItem.providerId,
                      title: currentBlock.contentItem.title,
                      author: currentBlock.contentItem.channelTitle
                    }
                  : null
              }
              moments={moments}
              onSelectMoment={(m, i) => handleMomentClick(m, i)}
              onNextBlock={
                effectiveSchedule.length > 1
                  ? () => {
                      if (viewMode === 'you4') {
                        setYou4Offset((prev) => (prev + 4) % Math.max(1, effectiveSchedule.length));
                      } else {
                        handleNext();
                      }
                    }
                  : undefined
              }
              onPreviousBlock={
                effectiveSchedule.length > 1
                  ? () => {
                      if (viewMode === 'you4') {
                        setYou4Offset(
                          (prev) =>
                            (prev - 4 + Math.max(4, effectiveSchedule.length)) %
                            Math.max(1, effectiveSchedule.length)
                        );
                      } else {
                        handlePrevious();
                      }
                    }
                  : undefined
              }
            />
          </div>

          {/* HERRAMIENTAS ATLAS DJ UNIFICADAS ADENTRO DE LA PERILLA YOUAPP (Resonancia · Infinita · Guardar · Compartir · Flotante · Puentes) */}
          {currentBlock && (() => {
            const ciNow = currentBlock.contentItem as any;
            const ytNowId =
              (ciNow?.providerId && /^[A-Za-z0-9_-]{11}$/.test(String(ciNow.providerId)) && String(ciNow.providerId)) ||
              (ciNow?.id && /^[A-Za-z0-9_-]{11}$/.test(String(ciNow.id)) && String(ciNow.id)) ||
              '';
            const nowTitle = String(ciNow?.title || '').trim();
            const nowAuthor = String(ciNow?.channelTitle || ciNow?.author || activeSignal?.name || '').trim();
            if (!activeSignal && !ytNowId && !activeLinerNote) return null;

            return (
              <div
                className="ms-atlas-resonancia-strip"
                style={{
                  margin: '8px 0 4px',
                  padding: '10px 14px',
                  borderRadius: 16,
                  background:
                    'linear-gradient(135deg, rgba(15, 23, 42, 0.72), rgba(30, 41, 59, 0.62))',
                  backdropFilter: 'blur(18px) saturate(165%)',
                  WebkitBackdropFilter: 'blur(18px) saturate(165%)',
                  border: '1px solid rgba(255, 255, 255, 0.16)',
                  boxShadow:
                    'inset 0 1px 0 rgba(255, 255, 255, 0.2), 0 8px 20px rgba(15, 23, 42, 0.2)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 9 }}>
                  {ytNowId && nowTitle && (
                    <button
                      type="button"
                      disabled={findingSimilarTrack}
                      onClick={async () => {
                        if (findingSimilarTrack) return;
                        setFindingSimilarTrack(true);
                        setCuratedToast('🌊 ATLAS Resonancia buscando joyas de todo el mundo que vibren parecido…');
                        try {
                          const res =
                            (await buildAtlasResonanciaSignal({
                              videoId: ytNowId,
                              title: nowTitle,
                              channelName: nowAuthor,
                              targetCount: 12
                            })) ||
                            (await buildMoreLikeThisTrackSignal({
                              videoId: ytNowId,
                              title: nowTitle,
                              channelName: nowAuthor,
                              targetCount: 12
                            }));
                          if (res && res.signal) {
                            useSignalStore.getState().setSignal(res.signal, { saveToOwn: false });
                            setCuratedToast(
                              `🌊 Resonancia lista (${res.videoCount} joyas) · ${res.moodLabel}`
                            );
                            navigate(`/misenal1?signal=${encodeURIComponent(res.signal.id)}&autoplay=1`);
                          } else {
                            setCuratedToast('No encontramos suficientes temas afines todavía.');
                          }
                        } catch {
                          setCuratedToast('No se pudo armar la señal de Resonancia en este momento.');
                        } finally {
                          setFindingSimilarTrack(false);
                        }
                      }}
                      title="ATLAS Resonancia · Descubrí joyas de otros países y décadas que suenan parecido"
                      aria-label="ATLAS Resonancia"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        height: 31,
                        padding: '0 14px',
                        borderRadius: 999,
                        border: '1px solid rgba(56, 189, 248, 0.55)',
                        background: findingSimilarTrack
                          ? 'rgba(14, 165, 233, 0.35)'
                          : 'linear-gradient(135deg, rgba(14, 165, 233, 0.32), rgba(16, 185, 129, 0.28))',
                        backdropFilter: 'blur(14px)',
                        WebkitBackdropFilter: 'blur(14px)',
                        color: '#e0f2fe',
                        fontSize: 12,
                        fontWeight: 700,
                        letterSpacing: '-0.01em',
                        cursor: findingSimilarTrack ? 'wait' : 'pointer',
                        whiteSpace: 'nowrap',
                        boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.28)'
                      }}
                    >
                      <Sparkles size={13} color="#38bdf8" />
                      <span>{findingSimilarTrack ? 'Buscando…' : 'Resonancia'}</span>
                    </button>
                  )}

                  {isMusicInfiniteEligible && (
                    <button
                      type="button"
                      onClick={() => {
                        setInfiniteRadioEnabled((prev) => {
                          const next = !prev;
                          setCuratedToast(
                            next
                              ? '∞ Radio infinita activada: ATLAS sumará +12 temas al llegar al final.'
                              : '∞ Radio infinita pausada.'
                          );
                          return next;
                        });
                      }}
                      title="Radio Infinita · Suma 12 joyas nuevas automáticamente antes de terminar"
                      aria-pressed={infiniteRadioEnabled}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        height: 31,
                        padding: '0 12px',
                        borderRadius: 999,
                        border: infiniteRadioEnabled
                          ? '1px solid rgba(45, 212, 191, 0.6)'
                          : '1px solid rgba(255, 255, 255, 0.2)',
                        background: infiniteRadioEnabled
                          ? 'rgba(45, 212, 191, 0.2)'
                          : 'rgba(255, 255, 255, 0.08)',
                        color: infiniteRadioEnabled ? '#99f6e4' : '#cbd5e1',
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      <span style={{ fontSize: 14, lineHeight: 1 }}>∞</span>
                      <span>
                        {extendingInfiniteRadio
                          ? 'Sumando +12…'
                          : infiniteRadioEnabled
                            ? 'Infinita ON'
                            : 'Infinita'}
                      </span>
                    </button>
                  )}

                  {activeSignal && (
                    <button
                      type="button"
                      onClick={() => {
                        const shareUrl = buildShareableSignalUrl(activeSignal, {
                          activeBlockId: currentBlock?.id,
                          activeVideoId: ytNowId || undefined
                        });
                        const thumbUrl =
                          ciNow?.thumbnailUrl ||
                          ciNow?.thumbnail ||
                          (ytNowId ? `https://i.ytimg.com/vi/${ytNowId}/hqdefault.jpg` : undefined);
                        void shareContentUniversal({
                          title: `${nowTitle || activeSignal.name || 'Mi Señal'} · YOUAPP`,
                          text: `Mirá esta señal en YOUAPP: ${activeSignal.name || 'Mi Señal'}`,
                          url: shareUrl,
                          thumbnailUrl: thumbUrl,
                          subtitle: `${activeSignal.name || 'Mi Señal'}${nowAuthor ? ` · ${nowAuthor}` : ''}`,
                          badge: 'MI SEÑAL'
                        });
                      }}
                      title="Compartir esta señal"
                      aria-label="Compartir señal"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        height: 32,
                        padding: '0 13px',
                        borderRadius: 999,
                        border: '1px solid rgba(196, 181, 253, 0.5)',
                        background:
                          'linear-gradient(135deg, rgba(139, 92, 246, 0.28), rgba(56, 189, 248, 0.18))',
                        backdropFilter: 'blur(14px)',
                        WebkitBackdropFilter: 'blur(14px)',
                        color: '#ede9fe',
                        fontSize: 12,
                        fontWeight: 700,
                        letterSpacing: '-0.01em',
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                        boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.28)'
                      }}
                    >
                      <Share2 size={13} strokeWidth={2.2} color="#c4b5fd" />
                      <span>Compartir</span>
                    </button>
                  )}

                  {activeSignal && signalClipboard && signalClipboard.sourceId !== activeSignal.id && (
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await pasteClipboardIntoSignal(
                          activeSignal.id,
                          activeSignal.name,
                          activeSignal as any
                        );
                        if (res.ok) {
                          setCuratedToast(
                            res.addedCount > 0
                              ? `✓ ${res.addedCount} ${res.addedCount === 1 ? 'video pegado' : 'videos pegados'} en «${res.targetName}»`
                              : `Esos videos ya estaban en «${res.targetName}»`
                          );
                        } else {
                          setCuratedToast(res.error);
                        }
                      }}
                      title={`Pegar «${signalClipboard.sourceName}» (${signalClipboard.blocks.length} videos) al final de esta señal`}
                      aria-label="Pegar señal copiada aquí"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        height: 32,
                        padding: '0 13px',
                        borderRadius: 999,
                        border: '1px solid rgba(52, 211, 153, 0.75)',
                        background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.42), rgba(5, 150, 105, 0.36))',
                        backdropFilter: 'blur(14px)',
                        WebkitBackdropFilter: 'blur(14px)',
                        color: '#ecfdf5',
                        fontSize: 12,
                        fontWeight: 750,
                        letterSpacing: '-0.01em',
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                        boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.28)'
                      }}
                    >
                      <Plus size={13} strokeWidth={2.5} color="#6ee7b7" />
                      <span>Pegar aquí</span>
                    </button>
                  )}

                  {Boolean(ciNow?.djReason) && (
                    <div
                      className="ms-atlas-dj-reason"
                      style={{
                        fontSize: 12,
                        lineHeight: 1.4,
                        color: 'rgba(224, 242, 254, 0.94)',
                        flex: '1 1 240px',
                        minWidth: 0
                      }}
                    >
                      <strong style={{ color: '#38bdf8', fontWeight: 700 }}>🎛️ ATLAS DJ: </strong>
                      <span>{String(ciNow.djReason)}</span>
                    </div>
                  )}

                  {activeLinerNote ? (
                    <div
                      className="ms-atlas-liner-note"
                      style={{
                        fontSize: 12,
                        lineHeight: 1.4,
                        color: 'rgba(241, 245, 249, 0.9)',
                        flex: '1 1 240px',
                        minWidth: 0
                      }}
                    >
                      <strong style={{ color: '#6ee7b7', fontWeight: 700 }}>🎙️ {activeLinerNote.artist}: </strong>
                      <span>{activeLinerNote.note}</span>
                    </div>
                  ) : Boolean((ciNow as any)?.description) && !/puntero\s+compactado/i.test(String((ciNow as any)?.description || '')) ? (
                    <div
                      className="ms-atlas-liner-note"
                      style={{
                        fontSize: 12,
                        lineHeight: 1.4,
                        color: 'rgba(241, 245, 249, 0.88)',
                        flex: '1 1 240px',
                        minWidth: 0
                      }}
                    >
                      <strong style={{ color: '#6ee7b7', fontWeight: 700 }}>💎 Ficha ATLAS: </strong>
                      <span>{String((ciNow as any).description)}</span>
                    </div>
                  ) : null}
                </div>

                {(() => {
                  const bridgeHit = findExpertBridgesForTrack(nowTitle, nowAuthor);
                  const bridges = (bridgeHit?.bridges || []).slice(0, 3);
                  if (bridges.length === 0) return null;
                  return (
                    <div
                      className="ms-atlas-bridges-row"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 6,
                        marginTop: 6,
                        paddingTop: 6,
                        borderTop: '1px solid rgba(255, 255, 255, 0.08)'
                      }}
                    >
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          color: 'rgba(148, 163, 184, 0.92)',
                          letterSpacing: '0.02em',
                          marginRight: 2
                        }}
                      >
                        Si te gustó esto, seguí por:
                      </span>
                      {bridges.map((artist) => {
                        const isBusy = launchingBridgeArtist === artist;
                        return (
                          <button
                            key={artist}
                            type="button"
                            disabled={Boolean(launchingBridgeArtist)}
                            onClick={() => void handleLaunchExpertBridge(artist)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5,
                              padding: '4px 10px',
                              borderRadius: 999,
                              border: '1px solid rgba(56, 189, 248, 0.34)',
                              background: isBusy
                                ? 'rgba(56, 189, 248, 0.24)'
                                : 'rgba(255, 255, 255, 0.06)',
                              color: '#e0f2fe',
                              fontSize: 11.5,
                              fontWeight: 650,
                              cursor: launchingBridgeArtist ? 'wait' : 'pointer',
                              transition: 'background 0.15s ease, border-color 0.15s ease'
                            }}
                          >
                            <span>{isBusy ? 'Armando…' : `→ ${artist}`}</span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            );
          })()}
          </PlayerControlsDrawer>
          {isStageExpanded && (
            <button
              type="button"
              className="ms-fs-exit-btn"
              onClick={(e) => {
                e.stopPropagation();
                setIsStageExpanded(false);
              }}
              title="Salir de pantalla ampliada (Esc)"
              aria-label="Salir de pantalla ampliada"
            >
              <Minimize2 size={15} />
              <span>Salir (Esc)</span>
            </button>
          )}
          </section>

          {/* PANEL DESPLEGABLE DE MIS LISTAS (comparte lugar limpio con Studio, nunca se apilan) */}
          {myListsPickerOpen && (() => {
            const allSaved = collectSavedVaultItems();
            const inWaveIds = new Set(
              (activeSignal?.schedule || []).map((b) =>
                String(b?.contentItem?.providerId || b?.contentItem?.id || '').trim()
              )
            );
            const q = myListsPickerFilter.trim().toLowerCase();
            const visible = q
              ? allSaved.filter(
                  (it) =>
                    it.title.toLowerCase().includes(q) || it.author.toLowerCase().includes(q)
                )
              : allSaved;

            return (
              <div
                style={{
                  margin: '6px auto 10px',
                  width: '100%',
                  maxWidth: 680,
                  padding: '12px 12px 11px',
                  borderRadius: 18,
                  background: 'linear-gradient(180deg, rgba(15, 23, 42, 0.94), rgba(15, 23, 42, 0.88))',
                  border: '1px solid rgba(56, 189, 248, 0.28)',
                  boxShadow: '0 14px 36px rgba(2, 6, 23, 0.42)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  maxHeight: 300,
                  overflowY: 'auto',
                  boxSizing: 'border-box'
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    paddingBottom: 6,
                    borderBottom: '1px solid rgba(148, 163, 184, 0.16)'
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                    <span style={{ fontSize: 12.5, fontWeight: 800, color: '#f8fafc', letterSpacing: '-0.01em' }}>
                      🔖 Tus temas guardados ({allSaved.length})
                    </span>
                    <span style={{ fontSize: 10.8, color: '#94a3b8' }}>
                      Se agrega inmediatamente después del tema que está sonando
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMyListsPickerOpen(false)}
                    aria-label="Cerrar Mis Listas"
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: 999,
                      border: '1px solid rgba(148, 163, 184, 0.25)',
                      background: 'rgba(255, 255, 255, 0.06)',
                      color: '#cbd5e1',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer'
                    }}
                  >
                    <X size={13} />
                  </button>
                </div>

                {allSaved.length === 0 ? (
                  <div style={{ fontSize: 12, color: '#cbd5e1', padding: '6px 2px', lineHeight: 1.45 }}>
                    Todavía no guardaste temas en Mis Listas. Tocá el marcador 🔖 en cualquier canción para tenerla siempre a mano acá.
                  </div>
                ) : (
                  <>
                    {allSaved.length > 5 && (
                      <input
                        type="text"
                        value={myListsPickerFilter}
                        onChange={(e) => setMyListsPickerFilter(e.target.value)}
                        placeholder="Buscar en tus temas guardados…"
                        style={{
                          width: '100%',
                          boxSizing: 'border-box',
                          padding: '7px 12px',
                          borderRadius: 999,
                          border: '1px solid rgba(148, 163, 184, 0.28)',
                          background: 'rgba(30, 41, 59, 0.85)',
                          color: '#f8fafc',
                          fontSize: 12,
                          outline: 'none'
                        }}
                      />
                    )}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                      {visible.slice(0, 30).map((it) => {
                        const alreadyIn = inWaveIds.has(it.videoId);
                        return (
                          <div
                            key={it.videoId}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 10,
                              padding: '7px 8px',
                              borderRadius: 12,
                              background: alreadyIn
                                ? 'rgba(16, 185, 129, 0.10)'
                                : 'rgba(255, 255, 255, 0.05)',
                              border: alreadyIn
                                ? '1px solid rgba(16, 185, 129, 0.32)'
                                : '1px solid rgba(255, 255, 255, 0.08)'
                            }}
                          >
                            <img
                              src={it.thumbnailUrl}
                              alt=""
                              loading="lazy"
                              style={{
                                width: 52,
                                height: 32,
                                borderRadius: 8,
                                objectFit: 'cover',
                                flexShrink: 0,
                                border: '1px solid rgba(255,255,255,0.12)'
                              }}
                            />
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div
                                style={{
                                  fontSize: 12.2,
                                  fontWeight: 700,
                                  color: '#f8fafc',
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis'
                                }}
                              >
                                {it.title}
                              </div>
                              <div
                                style={{
                                  fontSize: 10.8,
                                  color: '#94a3b8',
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  marginTop: 1
                                }}
                              >
                                {it.author}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={alreadyIn}
                              onClick={() => {
                                const sigState = useSignalStore.getState();
                                const insertAfterIdx = Math.max(0, sigState.currentBlockIndex ?? 0);
                                const newBlk: ScheduleBlock = {
                                  id: `mylist-next-${it.videoId}-${Date.now()}`,
                                  position: insertAfterIdx + 1,
                                  startOffsetSec: 0,
                                  durationSec: 260,
                                  topic: 'A continuación · Mis Listas',
                                  contentItem: {
                                    id: it.videoId,
                                    provider: 'youtube',
                                    providerId: it.videoId,
                                    type: 'video',
                                    title: it.title,
                                    channelTitle: it.author,
                                    channelName: it.author,
                                    thumbnailUrl: it.thumbnailUrl,
                                    videoUrl: `https://www.youtube.com/watch?v=${it.videoId}`,
                                    durationSec: 260
                                  } as any
                                };
                                sigState.insert(newBlk, insertAfterIdx);
                                setCuratedToast(`⏭️ A continuación en tu onda: ${it.title}`);
                              }}
                              style={{
                                border: alreadyIn ? '1px solid rgba(52, 211, 153, 0.4)' : 'none',
                                borderRadius: 999,
                                padding: '5px 11px',
                                fontSize: 11,
                                fontWeight: 700,
                                cursor: alreadyIn ? 'default' : 'pointer',
                                background: alreadyIn
                                  ? 'rgba(16, 185, 129, 0.16)'
                                  : 'linear-gradient(135deg, #0ea5e9, #2563eb)',
                                color: alreadyIn ? '#6ee7b7' : '#ffffff',
                                boxShadow: alreadyIn ? 'none' : '0 3px 10px rgba(14, 165, 233, 0.3)',
                                flexShrink: 0,
                                whiteSpace: 'nowrap'
                              }}
                            >
                              {alreadyIn ? '✓ En tu onda' : '+ Siguiente'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            );
          })()}

          {/* MODO STUDIO — VINILO O TV RETRO (con los 4 botones de dirección integrados ADENTRO, debajo del disco/consola) */}
          {studioModeOpen && currentBlock && (() => {
            const dispatchStudioTextOrder = (mode: 'add' | 'new') => {
              const q = studioSearchText.trim();
              if (!q) return;
              window.dispatchEvent(
                new CustomEvent('youapp:atlas-text-order', { detail: { text: q, mode } })
              );
              setStudioSearchText('');
            };

            const studioAtlasWriteBar = (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  dispatchStudioTextOrder('add');
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '5px 6px 5px 11px',
                  borderRadius: 999,
                  background: '#05070c',
                  border: '1px solid rgba(56, 189, 248, 0.36)',
                  boxShadow: 'inset 0 1px 4px rgba(0, 0, 0, 0.7)'
                }}
              >
                <Search size={13} color="#38bdf8" style={{ flexShrink: 0 }} />
                <input
                  ref={studioWriteInputRef}
                  type="text"
                  value={studioSearchText}
                  onChange={(e) => setStudioSearchText(e.target.value)}
                  placeholder="ATLAS escribir…"
                  aria-label="ATLAS escribir (agregar tema o crear onda nueva)"
                  style={{
                    flex: 1,
                    minWidth: 0,
                    height: 28,
                    background: 'transparent',
                    border: 'none',
                    outline: 'none',
                    color: '#f8fafc',
                    fontSize: 12.5,
                    fontWeight: 500
                  }}
                />
                <button
                  type="submit"
                  disabled={!studioSearchText.trim()}
                  title="Sumar tema a tu onda actual"
                  style={{
                    height: 26,
                    padding: '0 9px',
                    borderRadius: 999,
                    border: '1px solid rgba(56, 189, 248, 0.5)',
                    background: 'rgba(56, 189, 248, 0.16)',
                    color: '#bae6fd',
                    fontSize: 11,
                    fontWeight: 800,
                    whiteSpace: 'nowrap',
                    cursor: studioSearchText.trim() ? 'pointer' : 'not-allowed',
                    opacity: studioSearchText.trim() ? 1 : 0.48,
                    flexShrink: 0
                  }}
                >
                  + Agregar
                </button>
                <button
                  type="button"
                  disabled={!studioSearchText.trim()}
                  onClick={() => dispatchStudioTextOrder('new')}
                  title="Crear una nueva onda de 12 temas"
                  style={{
                    height: 26,
                    padding: '0 9px',
                    borderRadius: 999,
                    border: '1px solid rgba(251, 191, 36, 0.58)',
                    background: 'rgba(251, 191, 36, 0.2)',
                    color: '#fde68a',
                    fontSize: 11,
                    fontWeight: 800,
                    whiteSpace: 'nowrap',
                    cursor: studioSearchText.trim() ? 'pointer' : 'not-allowed',
                    opacity: studioSearchText.trim() ? 1 : 0.48,
                    flexShrink: 0
                  }}
                >
                  ✨ Nueva
                </button>
              </form>
            );

            const studioDirectionControls = (
              <div
                role="toolbar"
                aria-label="Herramientas de dirección Modo Studio"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexWrap: 'wrap',
                  gap: 7
                }}
              >
                <button
                  type="button"
                  onClick={handleDirector}
                  aria-pressed={viewMode === 'mosaic'}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    height: 30,
                    padding: '0 11px',
                    borderRadius: 999,
                    border:
                      viewMode === 'mosaic'
                        ? '1px solid rgba(251, 146, 60, 0.7)'
                        : '1px solid rgba(255, 255, 255, 0.14)',
                    background:
                      viewMode === 'mosaic' ? 'rgba(251, 146, 60, 0.2)' : 'rgba(255, 255, 255, 0.06)',
                    color: viewMode === 'mosaic' ? '#fed7aa' : '#e2e8f0',
                    fontSize: 11.5,
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: '#fb923c',
                      boxShadow: '0 0 8px rgba(251,146,60,0.85)'
                    }}
                  />
                  <span>Momentos</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setViewMode((prev) => {
                      const nextMode = prev === 'you4' ? 'single' : 'you4';
                      if (nextMode === 'you4') {
                        setYou4AudioSlot(0);
                        setYou4Offset(0);
                      }
                      return nextMode;
                    });
                  }}
                  aria-pressed={viewMode === 'you4'}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    height: 30,
                    padding: '0 11px',
                    borderRadius: 999,
                    border:
                      viewMode === 'you4'
                        ? '1px solid rgba(56, 189, 248, 0.75)'
                        : '1px solid rgba(255, 255, 255, 0.14)',
                    background:
                      viewMode === 'you4' ? 'rgba(56, 189, 248, 0.2)' : 'rgba(255, 255, 255, 0.06)',
                    color: viewMode === 'you4' ? '#bae6fd' : '#e2e8f0',
                    fontSize: 11.5,
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: '#38bdf8',
                      boxShadow: '0 0 8px rgba(56,189,248,0.85)'
                    }}
                  />
                  <span>YOU4</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsCastOpen((v) => !v)}
                  aria-pressed={Boolean(isCastOpen || connectedCastCode || isReceivingCast)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    height: 30,
                    padding: '0 11px',
                    borderRadius: 999,
                    border:
                      isCastOpen || connectedCastCode || isReceivingCast
                        ? '1px solid rgba(52, 211, 153, 0.75)'
                        : '1px solid rgba(255, 255, 255, 0.14)',
                    background:
                      isCastOpen || connectedCastCode || isReceivingCast
                        ? 'rgba(52, 211, 153, 0.2)'
                        : 'rgba(255, 255, 255, 0.06)',
                    color:
                      isCastOpen || connectedCastCode || isReceivingCast ? '#a7f3d0' : '#e2e8f0',
                    fontSize: 11.5,
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: '#34d399',
                      boxShadow: '0 0 8px rgba(52,211,153,0.85)'
                    }}
                  />
                  <span>Transmitir TV</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const ciBg = currentBlock.contentItem as any;
                    const vid = String(ciBg?.providerId || ciBg?.id || '').trim();
                    if (studioBgTrack && (!vid || studioBgTrack.videoId === vid)) {
                      stopBackgroundAudio();
                      setCuratedToast('Audio de fondo detenido.');
                      return;
                    }
                    if (!/^[A-Za-z0-9_-]{11}$/.test(vid)) {
                      setCuratedToast('Abrí un tema de YouTube para dejarlo como audio de fondo.');
                      return;
                    }
                    setBackgroundAudioTrack({
                      videoId: vid,
                      title: String(ciBg?.title || activeSignal?.name || 'Audio de fondo'),
                      author: String(ciBg?.channelTitle || '')
                    });
                    if (isPlaying) void handlePlayPause();
                    setCuratedToast('Audio de fondo activo (22 %): ya podés abrir otro video.');
                  }}
                  aria-pressed={Boolean(studioBgTrack)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    height: 30,
                    padding: '0 11px',
                    borderRadius: 999,
                    border: studioBgTrack
                      ? '1px solid rgba(196, 181, 253, 0.75)'
                      : '1px solid rgba(255, 255, 255, 0.14)',
                    background: studioBgTrack
                      ? 'rgba(139, 92, 246, 0.24)'
                      : 'rgba(255, 255, 255, 0.06)',
                    color: studioBgTrack ? '#ede9fe' : '#e2e8f0',
                    fontSize: 11.5,
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: studioBgTrack ? '#c4b5fd' : '#94a3b8',
                      boxShadow: studioBgTrack ? '0 0 8px rgba(196,181,253,0.9)' : 'none'
                    }}
                  />
                  <span>{studioBgTrack ? 'Fondo ON' : 'Audio fondo'}</span>
                </button>
              </div>
            );

            if (vinylModeOpen) {
              const ciVinyl = currentBlock.contentItem as any;
              const ytVinylId =
                (ciVinyl?.providerId && /^[A-Za-z0-9_-]{11}$/.test(String(ciVinyl.providerId)) && String(ciVinyl.providerId)) ||
                (ciVinyl?.id && /^[A-Za-z0-9_-]{11}$/.test(String(ciVinyl.id)) && String(ciVinyl.id)) ||
                '';
              return (
                <VinylTurntableDeck
                  title={String(ciVinyl?.title || activeSignal?.name || 'Mi Señal').trim()}
                  artist={String(ciVinyl?.channelTitle || ciVinyl?.author || '').trim() || undefined}
                  thumbnailUrl={
                    ciVinyl?.thumbnailUrl ||
                    ciVinyl?.thumbnail ||
                    (ytVinylId ? `https://i.ytimg.com/vi/${ytVinylId}/hqdefault.jpg` : undefined)
                  }
                  vaultLabel={activeSignal?.name || 'Joyas'}
                  onPrev={() => {
                    const prevBlk = effectiveSchedule[currentBlockIndex - 1];
                    if (prevBlk?.id) jumpTo(prevBlk.id);
                  }}
                  onNext={() => {
                    const nextBlk = effectiveSchedule[currentBlockIndex + 1];
                    if (nextBlk?.id) jumpTo(nextBlk.id);
                  }}
                  onClose={() => setStudioModeOpen(false)}
                  headerSlot={studioAtlasWriteBar}
                  footerSlot={studioDirectionControls}
                />
              );
            }

            return (
              <RetroTvControlConsole
                channelNumber={currentBlockIndex + 1}
                totalChannels={effectiveSchedule.length || 1}
                signalName={activeSignal?.name || 'Mi Señal'}
                currentTitle={String((currentBlock.contentItem as any)?.title || activeSignal?.name || '').trim()}
                isBw={retroTvBw}
                isPowerOff={retroTvPowerOff}
                volumePct={retroTvVolume}
                onPrevChannel={() => {
                  setRetroTvStaticPulse((p) => p + 1);
                  const prevIdx =
                    currentBlockIndex > 0
                      ? currentBlockIndex - 1
                      : Math.max(0, effectiveSchedule.length - 1);
                  const prevBlk = effectiveSchedule[prevIdx];
                  if (prevBlk?.id) jumpTo(prevBlk.id);
                }}
                onNextChannel={() => {
                  setRetroTvStaticPulse((p) => p + 1);
                  const nextIdx =
                    effectiveSchedule.length > 0
                      ? (currentBlockIndex + 1) % effectiveSchedule.length
                      : 0;
                  const nextBlk = effectiveSchedule[nextIdx];
                  if (nextBlk?.id) jumpTo(nextBlk.id);
                }}
                onToggleBw={() => setRetroTvBw((b) => !b)}
                onTogglePower={() => setRetroTvPowerOff((p) => !p)}
                onChangeVolume={(v) => setRetroTvVolume(v)}
                onClose={() => {
                  setStudioModeOpen(false);
                  setRetroTvPowerOff(false);
                }}
                headerSlot={studioAtlasWriteBar}
                footerSlot={studioDirectionControls}
              />
            );
          })()}

          {/* AVISO DISCRETO DEJÁ UNA SEÑAL (solo visible si hay una señal privada para este visitante) */}
          <SignalClipboardBanner
            onCreatedNew={(sigId) => navigate(`/misenal1?signal=${encodeURIComponent(sigId)}&autoplay=1`)}
            onNotice={(msg) => setCuratedToast(msg)}
          />
          <SignalSecretDiscoveryBanner signalId={activeSignal?.id} />

          {signalToolsHubOpen && (
            <>
              {/* SELECTOR TÁCTIL SOLO EN CELULAR / TABLET (< 1024px) */}
              <div className="ms-mobile-tabs" role="tablist" aria-label="Secciones de Mi Señal">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mobileTab === 'schedule'}
                  className={`ms-mobile-tab ${mobileTab === 'schedule' ? 'active' : ''}`}
                  onClick={() => setMobileTab('schedule')}
                >
                  Programación ({effectiveSchedule.length})
                </button>
                {SHOW_CREATOR_REPEATERS_UI && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mobileTab === 'network'}
                    className={`ms-mobile-tab ${mobileTab === 'network' ? 'active' : ''}`}
                    onClick={() => setMobileTab('network')}
                  >
                    Repetidoras ({associatedCount})
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {/* COLUMNA DERECHA EN ESCRITORIO / LISTA VERTICAL EN CELULAR: GRILLA DE EMISIÓN VIVA */}
        <aside
          aria-label="Guía de programación de esta señal"
          className={`ms-schedule-rail ${mobileTab === 'schedule' ? 'mobile-show' : 'mobile-hide'}`}
        >
          <section className="ms-schedule-panel is-pro-grid">
            <div className="ms-signal-display-banner">
              <div className="ms-signal-display-left">
                <span className="ms-signal-display-icon" aria-hidden="true">
                  <Radio size={19} color="#7dd3fc" />
                </span>
                <h2 className="ms-signal-display-title">
                  {activeSignal?.name || 'Mi Señal'}
                </h2>
              </div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                {activeSignal && (() => {
                  const isAlreadySaved = Boolean(activeSignal?.id && savedSignalsById?.[activeSignal.id]);
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        const nowIso = new Date().toISOString();
                        const toSave = {
                          ...activeSignal,
                          updated_at: nowIso,
                          updatedAt: nowIso
                        };
                        saveSignalToOwn(toSave as any);
                        void persistSignal(toSave as any);
                        const firstThumb =
                          effectiveSchedule[0]?.contentItem?.thumbnailUrl ||
                          (effectiveSchedule[0]?.contentItem?.providerId
                            ? `https://i.ytimg.com/vi/${effectiveSchedule[0].contentItem.providerId}/hqdefault.jpg`
                            : undefined);
                        setSocialGraph((prev) =>
                          prev.followedSignalIds.includes(toSave.id)
                            ? prev
                            : toggleFollowSignalWithMeta(prev, {
                                id: toSave.id,
                                name: toSave.name || 'Mi Señal',
                                route: `/misenal1?signal=${encodeURIComponent(toSave.id)}`,
                                thumbnailUrl: firstThumb,
                                videoCount: effectiveSchedule.length
                              }).graph
                        );
                        setCuratedToast(`✓ Señal «${toSave.name}» guardada en Señales y Mis Listas.`);
                      }}
                      title={
                        isAlreadySaved
                          ? 'Toda esta señal ya está guardada en Señales y Mis Listas'
                          : 'Guardar toda esta señal en Señales y Mis Listas'
                      }
                      aria-label={isAlreadySaved ? 'Señal guardada' : 'Guardar toda la señal'}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        height: 26,
                        padding: '0 9px',
                        borderRadius: 999,
                        border: isAlreadySaved
                          ? '1px solid rgba(52, 211, 153, 0.38)'
                          : '1px solid rgba(255, 255, 255, 0.14)',
                        background: isAlreadySaved
                          ? 'rgba(16, 185, 129, 0.14)'
                          : 'rgba(255, 255, 255, 0.05)',
                        color: isAlreadySaved ? 'rgba(167, 243, 208, 0.92)' : 'rgba(226, 232, 240, 0.78)',
                        fontSize: 11,
                        fontWeight: 600,
                        letterSpacing: '-0.01em',
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                        transition: 'background 0.16s ease, border-color 0.16s ease, color 0.16s ease'
                      }}
                    >
                      <Bookmark
                        size={11}
                        strokeWidth={2.1}
                        color={isAlreadySaved ? '#34d399' : 'rgba(148, 163, 184, 0.9)'}
                        fill={isAlreadySaved ? '#34d399' : 'none'}
                      />
                      <span>{isAlreadySaved ? 'Señal ✓' : 'Señal'}</span>
                    </button>
                  );
                })()}
              </div>
            </div>

            {false && signalToolsHubOpen && (
              <>
            <div className="ms-rail-head">
              <h3>Canales en esta señal</h3>
              <div className="ms-rail-head-actions">
                <button
                  type="button"
                  className="ms-continuous-pill on"
                  style={{
                    background: 'rgba(0, 113, 227, 0.28)',
                    borderColor: 'rgba(100, 210, 255, 0.55)',
                    color: '#e0f2fe',
                    padding: '0 8px',
                    minWidth: 30,
                    justifyContent: 'center'
                  }}
                  onClick={() => {
                    const sigObj = {
                      id: activeSignal?.id || 'justicia-social-signal-1',
                      name: activeSignal?.name || 'Mi Señal en YOUAPP',
                      schedule: effectiveSchedule
                    };
                    const shareUrl = buildShareableSignalUrl(sigObj, {
                      activeBlockId: currentBlock?.id,
                      activeVideoId: String(
                        currentBlock?.contentItem?.providerId ||
                          currentBlock?.contentItem?.id ||
                          ''
                      )
                    });
                    const coverThumb =
                      currentBlock?.contentItem?.thumbnailUrl ||
                      effectiveSchedule[0]?.contentItem?.thumbnailUrl ||
                      '';
                    const signalRailThumbs = Array.from(
                      new Set(
                        [
                          coverThumb,
                          ...effectiveSchedule.map((b) => b.contentItem?.thumbnailUrl || '')
                        ].filter(Boolean)
                      )
                    ).slice(0, 4);
                    const networkNodes = selectAtlasRedNodesForShare({
                      signalId: sigObj.id,
                      signalName: sigObj.name,
                      blockTitles: effectiveSchedule.map((b) => b.contentItem?.title || ''),
                      memberships: signalMemberships
                    });
                    void shareContentUniversal({
                      title: `${sigObj.name} · Mi señal en YOUAPP`,
                      text: `Mirá mi señal «${sigObj.name}» (${effectiveSchedule.length} videos) en YOUAPP`,
                      url: shareUrl,
                      thumbnailUrl: coverThumb,
                      railThumbnails: signalRailThumbs,
                      networkNodes,
                      subtitle: `${effectiveSchedule.length} videos · YOUAPP TV`,
                      badge: 'MI SEÑAL EN YOUAPP'
                    });
                  }}
                  title="Compartir esta señal completa por WhatsApp o enlace"
                  aria-label="Compartir señal"
                >
                  <Share2 size={13} />
                </button>

                {/* Geo oculto temporalmente (retomar luego) */}
                {false && (
                  <button
                    type="button"
                    className={`ms-continuous-pill ${geoPanelOpen || isLiveVisible ? 'on' : ''}`}
                    onClick={() => {
                      const willOpen = !geoPanelOpen;
                      setGeoPanelOpen(willOpen);
                      if (willOpen && activeSignal?.id && !collabConfig.liveEnabled) {
                        const next = saveSignalCollabConfig(activeSignal.id, (prev) => ({
                          ...prev,
                          liveEnabled: true
                        }));
                        setCollabConfig(next);
                      }
                    }}
                    title="Geo: Estoy aquí y mapa de ciudades sintonizando"
                    aria-label="Geo"
                    aria-expanded={geoPanelOpen}
                  >
                    <MapPin size={12} />
                    <span>Geo</span>
                    {liveParticipants.length > 0 && (
                      <span style={{ fontSize: 10, fontWeight: 800, opacity: 0.9 }}>
                        {liveParticipants.length}
                      </span>
                    )}
                  </button>
                )}

              </div>
            </div>

            {/* PANELES ACTIVOS DE GEO (ESTOY AQUÍ + MAPA) / APORTES COLABORATIVOS */}
            {(geoPanelOpen ||
              (collabFormOpen && collabConfig.mode === 'open') ||
              (collabPendingOpen && collabConfig.pending.length > 0)) && (
            <div className="ms-collab-bar">
              {geoPanelOpen && (
                <div className="ms-live-presence-strip" aria-label="Geo · Estoy aquí y personas sintonizando">
                  <div className="ms-live-presence-top">
                    {liveParticipants.length > 0 ? (
                      <span className="ms-live-presence-info">
                        <span className="ms-live-pulse-dot" />
                        <strong>{liveParticipants.length}</strong>{' '}
                        {liveParticipants.length === 1 ? 'sintonizando' : 'sintonizando ahora'}
                        {(() => {
                          const cities = Array.from(
                            new Set(liveParticipants.map((p) => p.city).filter(Boolean))
                          ).slice(0, 3);
                          return cities.length > 0 ? ` · ${cities.join(' · ')}` : '';
                        })()}
                      </span>
                    ) : (
                      <span className="ms-live-presence-info">
                        👋 Sintonizá en compañía y saludá sin chat
                      </span>
                    )}

                    <div className="ms-live-presence-actions">
                      <button
                        type="button"
                        className="ms-live-btn"
                        onClick={() => setLiveMapOpen(true)}
                        title="Abrir mapa opcional de ciudades sintonizando ahora"
                      >
                        🗺️ Mapa
                      </button>
                      {!isLiveVisible ? (
                        <button
                          type="button"
                          className="ms-live-btn primary"
                          onClick={() => setLiveCityPickerOpen((v) => !v)}
                        >
                          👋 Estoy aquí
                        </button>
                      ) : (
                        <>
                          {QUICK_LIVE_GREETINGS.map((gr) => (
                            <button
                              key={gr.emoji}
                              type="button"
                              className="ms-live-btn"
                              onClick={() =>
                                handleSendLiveGreeting(gr.emoji, gr.buildText(liveCity))
                              }
                              title={gr.label}
                            >
                              {gr.emoji}
                              {gr.emoji === '👋' ? ' Saludar' : ''}
                            </button>
                          ))}
                          <button
                            type="button"
                            className="ms-live-btn subtle"
                            onClick={() => void handleLeaveLivePresence()}
                            title="Dejar de mostrarte en esta señal"
                          >
                            Ocultarme
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {liveCityPickerOpen && !isLiveVisible && (
                    <div className="ms-live-city-picker">
                      <span className="ms-live-city-hint">
                        Escribí cualquier ciudad o pueblo del mundo (ej: Viedma, Bariloche, Salta) o usá tu zona (~7 km):
                      </span>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (liveCityDraft.trim().length >= 2) {
                            void handleJoinLivePresence(liveCityDraft.trim());
                          }
                        }}
                        style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 4 }}
                      >
                        <input
                          type="text"
                          value={liveCityDraft}
                          onChange={(e) => setLiveCityDraft(e.target.value)}
                          placeholder="Tu ciudad o pueblo (ej: Viedma)…"
                          maxLength={40}
                          style={{
                            flex: '1 1 160px',
                            minWidth: 140,
                            padding: '6px 10px',
                            borderRadius: 999,
                            border: '1px solid rgba(255,255,255,0.2)',
                            background: 'rgba(0,0,0,0.35)',
                            color: '#ffffff',
                            fontSize: 12,
                            outline: 'none'
                          }}
                        />
                        <button
                          type="submit"
                          className="ms-live-btn primary"
                          disabled={liveCityDraft.trim().length < 2}
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          className="ms-live-btn"
                          onClick={() => void handleJoinApproxZone7Km()}
                          title="Detectar tu zona aproximada (~7 km, nunca ubicación exacta)"
                        >
                          📍 Mi zona (~7 km)
                        </button>
                      </form>
                      <div className="ms-live-city-chips">
                        {QUICK_LIVE_CITIES.map((c) => (
                          <button
                            key={c}
                            type="button"
                            className={`ms-live-city-chip ${liveCity === c ? 'active' : ''}`}
                            onClick={() => void handleJoinLivePresence(c)}
                          >
                            {c}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {collabFormOpen && (
                <form className="ms-collab-form" onSubmit={(e) => void handleSubmitContribution(e)}>
                  <input
                    type="text"
                    value={collabUrlInput}
                    onChange={(e) => setCollabUrlInput(e.target.value)}
                    placeholder="Pegá enlace de YouTube, Vimeo o MP4 (ATLAS valida y evita duplicados)…"
                    aria-label="Enlace del video a aportar"
                  />
                  <button type="submit" disabled={collabBusy || !collabUrlInput.trim()}>
                    {collabBusy ? 'Validando…' : 'Enviar'}
                  </button>
                  {collabError && <div className="ms-collab-error">{collabError}</div>}
                </form>
              )}

              {collabPendingOpen && collabConfig.pending.length > 0 && (
                <div className="ms-collab-pending-list">
                  {collabConfig.pending.map((c) => (
                    <div key={c.id} className="ms-collab-pending-row">
                      {c.thumbnailUrl && <img src={c.thumbnailUrl} alt={c.title} />}
                      <div className="ms-collab-pending-info">
                        <strong>{c.title}</strong>
                        <span>
                          {c.author} · Aportado por {c.contributedBy}
                        </span>
                      </div>
                      <div className="ms-collab-pending-actions">
                        <button
                          type="button"
                          className="ok"
                          onClick={() => handleApproveContribution(c)}
                          title="Aprobar y sumar a la programación"
                        >
                          <Check size={13} />
                        </button>
                        <button
                          type="button"
                          className="no"
                          onClick={() => handleRejectContribution(c.id)}
                          title="Rechazar aporte"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            )}

            {/* Controles secundarios movidos al desplegable «Opciones» en la cabecera */}

            {(collabConfig.mode === 'open' || collabConfig.pending.length > 0) && (
              <div className="ms-pulse-filter" style={{ marginTop: 6 }}>
                {collabConfig.mode === 'open' && (
                  <button
                    type="button"
                    className="ms-pulse-tab"
                    onClick={handleToggleCollabModeration}
                    title="Regla de publicación para aportes de la comunidad"
                  >
                    <span>
                      {collabConfig.moderation === 'direct' ? 'Directa' : 'Revisión previa'}
                    </span>
                  </button>
                )}

                {collabConfig.mode === 'open' && (
                  <button
                    type="button"
                    className={`ms-pulse-tab ${collabFormOpen ? 'active' : ''}`}
                    onClick={() => {
                      setCollabFormOpen((v) => !v);
                      setCollabError(null);
                    }}
                  >
                    <Plus size={11} />
                    <span>Agregar video</span>
                  </button>
                )}

                {collabConfig.pending.length > 0 && (
                  <button
                    type="button"
                    className={`ms-pulse-tab ${collabPendingOpen ? 'active' : ''}`}
                    onClick={() => setCollabPendingOpen((v) => !v)}
                  >
                    <span>Pendientes ({collabConfig.pending.length})</span>
                  </button>
                )}
              </div>
            )}

              </>
            )}

            {curatedActiveDef && (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 16,
                  background: 'rgba(118, 118, 128, 0.07)',
                  border: '1px solid rgba(0, 0, 0, 0.05)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 7,
                  fontSize: 11.8
                }}
              >
                <div style={{ color: '#1d1d1f', fontWeight: 650, letterSpacing: '-0.01em' }}>
                  ✦ {curatedActiveDef.curatorRole}
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => {
                      const nextSt = toggleFollowCuratedSignal(curatedActiveDef.id);
                      setFollowedCuratedIds(nextSt.followedSignalIds);
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      padding: '5px 11px',
                      borderRadius: 999,
                      border: 'none',
                      background: isCuratedFollowed ? '#30d158' : '#0071e3',
                      color: '#fff',
                      fontSize: 11,
                      fontWeight: 650,
                      cursor: 'pointer'
                    }}
                  >
                    <Check size={11} />
                    {isCuratedFollowed ? 'Siguiendo señal' : 'Seguir señal'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const personalBase = buildSignalScheduleByProfile(
                        'justicia-social-signal-1',
                        'Justicia Social TV'
                      ) as any;
                      const { updatedSignal, addedCount } = mergeCuratedIntoPersonalSignal(
                        personalBase,
                        curatedActiveDef
                      );
                      setSignal(updatedSignal);
                      setSearchParams({ signal: updatedSignal.id }, { replace: true });
                      setCuratedToast(
                        addedCount > 0
                          ? `Se guardaron ${addedCount} bloques en tu señal personal.`
                          : 'Esta selección ya estaba guardada en tu señal personal.'
                      );
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      padding: '5px 11px',
                      borderRadius: 999,
                      border: '1px solid rgba(0, 0, 0, 0.08)',
                      background: '#ffffff',
                      color: '#1d1d1f',
                      fontSize: 11,
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    <BookmarkPlus size={11} color="#0071e3" /> Guardar en Mi Señal
                  </button>
                </div>
              </div>
            )}

            {curatedToast && (
              <div
                role="status"
                style={{
                  padding: '8px 10px',
                  borderRadius: 10,
                  background: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  color: '#166534',
                  fontSize: 11.8,
                  fontWeight: 600
                }}
              >
                <span>{curatedToast}</span>
                {(!authUser || (authUser as any)?.is_anonymous) && /guardad[oa]/i.test(curatedToast) && (
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        `/login?returnTo=${encodeURIComponent(
                          `${window.location.pathname}${window.location.search}`
                        )}`
                      )
                    }
                    style={{
                      marginLeft: 8,
                      border: '1px solid #16a34a',
                      background: '#16a34a',
                      color: '#ffffff',
                      borderRadius: 999,
                      padding: '2px 9px',
                      fontSize: 11,
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    Sincronizar cuenta
                  </button>
                )}
              </div>
            )}

            <div className="ms-timeline-track">
              {(() => {
                const watchedSet = new Set(watchedVideoIds);
                const visibleGroups = channelGroups.filter((group) => {
                  const snap = channelSnapshots[group.key];
                  const hasLiveCh =
                    group.blocks.some((b) => Boolean(b.contentItem.isLive)) || Boolean(snap?.liveVideo);
                  if (channelFilter === 'live') return hasLiveCh;
                  if (channelFilter === 'new') {
                    const hasUnwatchedBlock = group.blocks
                      .slice(0, 2)
                      .some((b) => !watchedSet.has(b.contentItem.providerId || b.contentItem.id));
                    const hasUnwatchedSupp = Boolean(
                      snap?.latestVideos?.slice(0, 2).some((sv) => !watchedSet.has(sv.videoId))
                    );
                    return hasUnwatchedBlock || hasUnwatchedSupp;
                  }
                  return true;
                });

                if (visibleGroups.length === 0 && channelGroups.length > 0) {
                  return (
                    <div className="ms-filter-empty">
                      <p>
                        {channelFilter === 'live'
                          ? 'Ninguno de tus canales está transmitiendo en vivo ahora.'
                          : 'Ya viste todos los videos recientes de tus canales.'}
                      </p>
                      <button
                        type="button"
                        className="ms-filter-reset-btn"
                        onClick={() => setChannelFilter('all')}
                      >
                        Ver todos los canales
                      </button>
                    </div>
                  );
                }

                return visibleGroups.map((group) => {
                const groupOrderIdx = channelGroups.findIndex((g) => g.key === group.key);
                const isExpanded =
                  visibleGroups.length === 1 || isSharedSignalView
                    ? expandedChannels[group.key] !== false
                    : Boolean(expandedChannels[group.key]);
                const snap = channelSnapshots[group.key];
                const liveBlockInSchedule = group.blocks.find((b) => Boolean(b.contentItem.isLive)) || null;
                const liveExtraVideo =
                  !liveBlockInSchedule && snap?.liveVideo ? snap.liveVideo : null;
                const hasLive = Boolean(liveBlockInSchedule || liveExtraVideo);

                const nonLiveScheduleBlocks = group.blocks.filter((b) => !b.contentItem.isLive);
                const visibleBlocks = isExpanded
                  ? nonLiveScheduleBlocks
                  : nonLiveScheduleBlocks.slice(0, 2);
                const hiddenCount = Math.max(0, nonLiveScheduleBlocks.length - 2);

                const existingVids = new Set(
                  group.blocks.map((b) => b.contentItem.providerId || b.contentItem.id)
                );
                const supplementalVideos: ChannelVideoItem[] =
                  !isExpanded && visibleBlocks.length < 2 && snap?.latestVideos?.length
                    ? snap.latestVideos
                        .filter((v) => !existingVids.has(v.videoId))
                        .slice(0, 2 - visibleBlocks.length)
                    : [];

                const openChannelPage = () => {
                  navigate(`/canal/${slugifyChannelName(group.name)}`, {
                    state: {
                      channelName: group.name,
                      originUrl: group.originUrl,
                      avatarUrl: group.avatarUrl,
                      coverUrl: group.coverUrl,
                      blocks: group.blocks
                    }
                  });
                };

                const playFirstChannelVideo = () => {
                  const firstBlock = liveBlockInSchedule || visibleBlocks[0] || group.blocks[0];
                  if (firstBlock) {
                    stopPillPreview();
                    jumpTo(firstBlock.id);
                    setViewMode('single');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  } else if (liveExtraVideo) {
                    playExtraChannelVideo(liveExtraVideo);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  } else if (supplementalVideos[0]) {
                    playExtraChannelVideo(supplementalVideos[0]);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }
                };

                return (
                  <div key={group.key} className="ms-channel-group">
                    <div className="ms-channel-videos">
                      {/* Tarjeta EN VIVO si el canal está transmitiendo en directo */}
                      {liveBlockInSchedule && (
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                            stopPillPreview();
                            jumpTo(liveBlockInSchedule.id);
                            setViewMode('single');
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              jumpTo(liveBlockInSchedule.id);
                              setViewMode('single');
                            }
                          }}
                          className={`ms-program-card ms-live-card ${
                            currentBlock?.id === liveBlockInSchedule.id ? 'active' : ''
                          }`}
                        >
                          <div className="ms-program-thumb-wrap ring-live">
                            <img
                              src={
                                liveBlockInSchedule.contentItem.thumbnail ||
                                (liveBlockInSchedule.contentItem as any).thumbnailUrl ||
                                activeBlockThumb
                              }
                              alt={liveBlockInSchedule.contentItem.title}
                            />
                          </div>
                          <div className="ms-program-info">
                            <div className="ms-program-status-row">
                              <span className="ms-program-badge live-red">
                                <span className="ms-channel-live-dot" /> EN VIVO
                              </span>
                            </div>
                            <h4>{liveBlockInSchedule.contentItem.title}</h4>
                            <div className="ms-program-meta-line">
                              <span className="ms-program-topic">Transmisión en directo</span>
                            </div>
                          </div>
                        </div>
                      )}

                      {liveExtraVideo && (
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => playExtraChannelVideo(liveExtraVideo)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              playExtraChannelVideo(liveExtraVideo);
                            }
                          }}
                          className="ms-program-card ms-live-card"
                        >
                          <div className="ms-program-thumb-wrap ring-live">
                            <img src={liveExtraVideo.thumbnailUrl} alt={liveExtraVideo.title} />
                          </div>
                          <div className="ms-program-info">
                            <div className="ms-program-status-row">
                              <span className="ms-program-badge live-red">
                                <span className="ms-channel-live-dot" /> EN VIVO
                              </span>
                            </div>
                            <h4>{liveExtraVideo.title}</h4>
                            <div className="ms-program-meta-line">
                              <span className="ms-program-topic">Transmisión en directo · {group.name}</span>
                            </div>
                          </div>
                        </div>
                      )}

                      {visibleBlocks.map((block) => {
                        const realIdx = rawSchedule.findIndex((b) => b.id === block.id);
                        const idx = realIdx >= 0 ? realIdx : 0;
                        const isCurrent = idx === currentBlockIndex;
                        const isPast = idx < currentBlockIndex;
                        const thumb =
                          block.contentItem.thumbnail ||
                          (block.contentItem as any).thumbnailUrl ||
                          activeBlockThumb;
                        const metaVidKey = String(block.contentItem.providerId || block.contentItem.id || '').trim();
                        const hydratedMeta = gridVideoMetaMap[metaVidKey];
                        const rawBlockDur = typeof block.durationSec === 'number' ? Math.round(block.durationSec) : 0;
                        const isPlaceholderDur = rawBlockDur === 480 || rawBlockDur === 600 || rawBlockDur === 60 || rawBlockDur <= 0;
                        const realSec =
                          hydratedMeta?.durationSec && hydratedMeta.durationSec > 0
                            ? Math.round(hydratedMeta.durationSec)
                            : !isPlaceholderDur
                              ? rawBlockDur
                              : 0;
                        const formattedDur = hydratedMeta?.isLive
                          ? 'EN VIVO'
                          : hydratedMeta?.durationText
                            ? hydratedMeta.durationText
                            : realSec > 0
                              ? (() => {
                                  const hh = Math.floor(realSec / 3600);
                                  const mm = String(Math.floor((realSec % 3600) / 60)).padStart(hh > 0 ? 2 : 1, '0');
                                  const ss = String(realSec % 60).padStart(2, '0');
                                  return hh > 0 ? `${hh}:${mm}:${ss}` : `${mm}:${ss}`;
                                })()
                              : '';
                        const createdRaw =
                          hydratedMeta?.publishedAt ||
                          (block.contentItem as any).publishedAt ||
                          (block.contentItem as any).publishedLabel ||
                          '';
                        const createdDateLabel =
                          formatPublishedDateEs(createdRaw) || hydratedMeta?.publishedText || '';
                        const cardViewCount =
                          hydratedMeta?.viewCount ??
                          (typeof (block.contentItem as any).viewCount === 'number'
                            ? (block.contentItem as any).viewCount
                            : null);
                        const cardViewsLabel = formatCompactViews(cardViewCount, Boolean(hydratedMeta?.isLive));
                        const cardCreatorLabel = String(
                          (block.contentItem as any).channelTitle ||
                            (block.contentItem as any).channelName ||
                            (block.contentItem as any).author ||
                            group.name ||
                            ''
                        ).trim();

                        const previewYtId = (() => {
                          const cands = [block.contentItem.providerId, block.contentItem.id];
                          for (const c of cands) {
                            if (typeof c === 'string' && /^[A-Za-z0-9_-]{11}$/.test(c)) return c;
                          }
                          const u = block.contentItem.videoUrl || '';
                          const m = u.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/))([A-Za-z0-9_-]{11})/);
                          return m ? m[1] : null;
                        })();
                        const isDirectMp4 =
                          !previewYtId &&
                          typeof block.contentItem.videoUrl === 'string' &&
                          /\.(mp4|webm)(\?|$)/i.test(block.contentItem.videoUrl);
                        const isPreviewing = previewBlockId === block.id;
                        const isRepeaterPodcast =
                          String((block as any).role || '') === 'repeater_podcast' ||
                          String(block.id || '').startsWith('repeater-podcast-');

                        const thoughtData = getWaveThoughtData(block);
                        if (thoughtData) {
                          const fallbackNeighborThumb = (() => {
                            if (thoughtData.photoUrl) return '';
                            const pickThumb = (b?: typeof rawSchedule[number]) => {
                              if (!b || isWaveThoughtBlock(b)) return '';
                              const ci = b.contentItem as any;
                              const direct = ci?.thumbnail || ci?.thumbnailUrl || '';
                              if (direct) return String(direct);
                              const pid = String(ci?.providerId || ci?.id || '').trim();
                              return /^[A-Za-z0-9_-]{11}$/.test(pid)
                                ? `https://i.ytimg.com/vi/${pid}/hqdefault.jpg`
                                : '';
                            };
                            for (let i = idx + 1; i < rawSchedule.length; i += 1) {
                              const t = pickThumb(rawSchedule[i]);
                              if (t) return t;
                            }
                            for (let i = idx - 1; i >= 0; i -= 1) {
                              const t = pickThumb(rawSchedule[i]);
                              if (t) return t;
                            }
                            return '';
                          })();
                          const displayThumb = thoughtData.photoUrl || fallbackNeighborThumb;
                          const hasPhoto = Boolean(displayThumb);
                          const isAutoNeighborArt = !thoughtData.photoUrl && Boolean(fallbackNeighborThumb);
                          const hasText = Boolean(thoughtData.text && thoughtData.text.trim().length > 0);
                          return (
                            <div
                              key={block.id}
                              role="button"
                              tabIndex={0}
                              onClick={() => {
                                jumpTo(block.id);
                                setViewMode('single');
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  jumpTo(block.id);
                                  setViewMode('single');
                                }
                              }}
                              className={`ms-program-card ${isCurrent ? 'active' : isPast ? 'past' : ''}`}
                            >
                              {/* Miniatura del MISMO tamaño exacto que los videos (foto propia o arte del tema siguiente en B&N desenfocado) */}
                              <div
                                className={`ms-program-thumb-wrap ${isCurrent ? 'ring-live' : ''}`}
                                style={{
                                  background: hasPhoto ? '#090d16' : thoughtData.template.background,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center'
                                }}
                              >
                                {hasPhoto ? (
                                  <>
                                    <img
                                      src={displayThumb}
                                      alt={thoughtData.dedicatedTo ? `Para ${thoughtData.dedicatedTo}` : 'Onda Escrita'}
                                      loading="lazy"
                                      style={{
                                        width: '100%',
                                        height: '100%',
                                        objectFit: 'cover',
                                        objectPosition: 'center 30%',
                                        filter: 'grayscale(100%) blur(2.4px) brightness(0.76)',
                                        transform: 'scale(1.06)'
                                      }}
                                    />
                                    <div
                                      aria-hidden="true"
                                      style={{
                                        position: 'absolute',
                                        inset: 0,
                                        background:
                                          'linear-gradient(180deg, rgba(2, 6, 23, 0.14) 0%, rgba(2, 6, 23, 0.56) 100%)',
                                        pointerEvents: 'none'
                                      }}
                                    />
                                    {isAutoNeighborArt && (
                                      <span
                                        aria-hidden="true"
                                        style={{
                                          position: 'absolute',
                                          inset: 0,
                                          display: 'flex',
                                          alignItems: 'center',
                                          justifyContent: 'center',
                                          fontFamily: 'Georgia, serif',
                                          fontSize: '28px',
                                          lineHeight: 1,
                                          color: 'rgba(248, 250, 252, 0.86)',
                                          textShadow: '0 2px 10px rgba(2, 6, 23, 0.72)',
                                          pointerEvents: 'none'
                                        }}
                                      >
                                        {thoughtData.dedicatedTo ? <Gift size={18} color="#fde68a" /> : '“'}
                                      </span>
                                    )}
                                  </>
                                ) : thoughtData.dedicatedTo ? (
                                  <Gift size={22} color={thoughtData.template.accentColor} />
                                ) : (
                                  <Sparkles size={20} color={thoughtData.template.accentColor} />
                                )}
                              </div>

                              {/* Columna derecha alineada igual que los videos */}
                              <div className="ms-program-info">
                                <div className="ms-program-status-row" style={{ justifyContent: 'space-between' }}>
                                  {thoughtData.dedicatedTo || isCurrent ? (
                                    <span
                                      className={`ms-program-badge ${isCurrent ? 'live' : ''}`}
                                      style={{
                                        color: thoughtData.dedicatedTo ? '#fde68a' : undefined
                                      }}
                                    >
                                      {thoughtData.dedicatedTo
                                        ? `🎁 Para ${thoughtData.dedicatedTo}`
                                        : 'En pantalla'}
                                    </span>
                                  ) : (
                                    <span className="ms-program-badge">
                                      {hasPhoto ? 'Foto' : 'Nota'}
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    aria-label="Quitar foto o nota"
                                    title="Quitar de la grilla"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleRemoveWaveThought(block.id);
                                    }}
                                    style={{
                                      width: 22,
                                      height: 22,
                                      borderRadius: 999,
                                      border: '1px solid rgba(148, 163, 184, 0.26)',
                                      background: 'rgba(15, 23, 42, 0.55)',
                                      color: '#cbd5e1',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      cursor: 'pointer',
                                      flexShrink: 0
                                    }}
                                  >
                                    <X size={11} />
                                  </button>
                                </div>
                                {hasText && (
                                  <div
                                    className="ms-program-title"
                                    style={{
                                      fontFamily: thoughtData.template.fontFamily,
                                      fontStyle: 'italic'
                                    }}
                                  >
                                    «{thoughtData.text}»
                                  </div>
                                )}
                                <div className="ms-program-channel">
                                  — {thoughtData.authorName}
                                </div>
                              </div>
                            </div>
                          );
                        }

                        return (
                          <div
                            key={block.id}
                            role="button"
                            tabIndex={0}
                            onMouseEnter={() => startPillPreview(block.id)}
                            onMouseLeave={() => stopPillPreview(block.id)}
                            onClick={() => {
                              stopPillPreview();
                              jumpTo(block.id);
                              setViewMode('single');
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                stopPillPreview();
                                jumpTo(block.id);
                                setViewMode('single');
                              }
                            }}
                            className={`ms-program-card ${isCurrent ? 'active' : isPast ? 'past' : ''}`}
                          >
                            {/* Miniatura Cápsula Redonda (+30%) con video en miniatura en vivo al pasar el cursor */}
                            <div className={`ms-program-thumb-wrap ${isCurrent ? 'ring-live' : ''} ${isPreviewing ? 'previewing' : ''}`}>
                              <img src={thumb} alt={block.contentItem.title} />
                              {isRepeaterPodcast && !isPreviewing && (
                                <span
                                  style={{
                                    position: 'absolute',
                                    top: 7,
                                    left: 7,
                                    zIndex: 4,
                                    padding: '2px 8px',
                                    borderRadius: 999,
                                    background: 'linear-gradient(135deg, rgba(109, 40, 217, 0.92), rgba(14, 165, 233, 0.88))',
                                    border: '1px solid rgba(255, 255, 255, 0.35)',
                                    color: '#ffffff',
                                    fontSize: 10,
                                    fontWeight: 800,
                                    letterSpacing: '0.02em',
                                    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.45)',
                                    pointerEvents: 'none'
                                  }}
                                >
                                  🎙️ REPETIDORA · PODCAST
                                </span>
                              )}
                              {isPreviewing && previewYtId && (
                                <iframe
                                  className="ms-program-preview-media"
                                  src={`https://www.youtube.com/embed/${previewYtId}?autoplay=1&mute=1&controls=0&rel=0&modestbranding=1&playsinline=1&disablekb=1&fs=0&iv_load_policy=3`}
                                  title={`Vista previa de ${block.contentItem.title}`}
                                  allow="autoplay; encrypted-media"
                                  tabIndex={-1}
                                />
                              )}
                              {isPreviewing && isDirectMp4 && (
                                <video
                                  className="ms-program-preview-media"
                                  src={block.contentItem.videoUrl}
                                  autoPlay
                                  muted
                                  loop
                                  playsInline
                                />
                              )}
                              {isCurrent && !isPreviewing && (
                                <div className="ms-program-thumb-center" aria-hidden="true">
                                  <span className="ms-program-live-indicator">
                                    <span className="ms-program-live-dot" />
                                  </span>
                                </div>
                              )}
                              {!isPreviewing && formattedDur && (
                                <span className="ms-thumb-dur-badge" aria-label={`Duración ${formattedDur}`}>
                                  {formattedDur}
                                </span>
                              )}
                            </div>

                            {/* Columna editorial limpia */}
                            <div className="ms-program-info">
                              <div className="ms-program-status-row">
                                <span className={`ms-program-badge ${isCurrent ? 'live' : ''}`}>
                                  {isCurrent ? (
                                    <>
                                      <span className="ms-playing-eq" aria-hidden="true">
                                        <span className="eq-bar" />
                                        <span className="eq-bar" />
                                        <span className="eq-bar" />
                                      </span>
                                      <span>
                                        Al aire
                                        {formattedDur ? (
                                          <> · <strong className="ms-program-mono">{formattedDur}</strong></>
                                        ) : null}
                                      </span>
                                    </>
                                  ) : (
                                    <span className="ms-badge-inline">
                                      {!watchedSet.has(block.contentItem.providerId || block.contentItem.id) && (
                                        <span className="ms-new-blue-dot" title="Video nuevo sin ver" />
                                      )}
                                      <span>
                                        {isPast ? 'Emitido' : 'Sigue'}
                                        {formattedDur ? (
                                          <> · <strong className="ms-program-mono">{formattedDur}</strong></>
                                        ) : null}
                                      </span>
                                    </span>
                                  )}
                                </span>

                                <div className="ms-program-card-actions">
                                  <button
                                    type="button"
                                    className="ms-program-swap-btn"
                                    disabled={swappingBlockId === block.id}
                                    title="No me gusta · Pedirle a ATLAS que cambie este bloque por otro"
                                    aria-label={`Cambiar ${block.contentItem.title} por otro video con ATLAS`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handleSwapGridBlockWithAtlas(block);
                                    }}
                                  >
                                    <RotateCcw size={11} />
                                    <span>{swappingBlockId === block.id ? '…' : 'Otro'}</span>
                                  </button>

                                  <button
                                    type="button"
                                    className="ms-program-swap-btn"
                                    disabled={addingArtistBlockId === block.id}
                                    title="Sumar otro tema de este mismo autor o banda"
                                    aria-label={`Sumar otro tema del mismo autor o banda que ${block.contentItem.title}`}
                                    style={{
                                      minWidth: 32,
                                      padding: '0 9px',
                                      justifyContent: 'center',
                                      color: '#7dd3fc',
                                      borderColor: 'rgba(56, 189, 248, 0.38)'
                                    }}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handleAddMoreFromSameArtist(block);
                                    }}
                                  >
                                    {addingArtistBlockId === block.id ? (
                                      <span>…</span>
                                    ) : (
                                      <Plus size={12} strokeWidth={2.5} />
                                    )}
                                  </button>

                                  <button
                                    type="button"
                                    className="ms-program-remove-btn"
                                    title="Eliminar este video de la grilla"
                                    aria-label={`Eliminar ${block.contentItem.title} de la grilla`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      remove(block.id);
                                    }}
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                </div>
                              </div>

                              <h4>{block.contentItem.title}</h4>

                              <div className="ms-program-meta-line">
                                {(cardViewsLabel || createdDateLabel) && (
                                  <span className="ms-program-stats">
                                    {[cardViewsLabel, createdDateLabel].filter(Boolean).join(' · ')}
                                  </span>
                                )}
                                {cardCreatorLabel && (
                                  <span className="ms-program-topic">{cardCreatorLabel}</span>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}

                      {/* Segundo último video real cuando el canal solo tenía 1 bloque en la grilla */}
                      {supplementalVideos.map((sv) => {
                        const sec = Math.max(1, Math.round(sv.durationSec || 60));
                        const sHh = Math.floor(sec / 3600);
                        const sMm = String(Math.floor((sec % 3600) / 60)).padStart(sHh > 0 ? 2 : 1, '0');
                        const sSs = String(sec % 60).padStart(2, '0');
                        const durLabel = sHh > 0 ? `${sHh}:${sMm}:${sSs}` : `${sMm}:${sSs}`;
                        const svDateLabel = formatPublishedDateEs(
                          (sv as any).publishedAt || (sv as any).createdAt || ''
                        );
                        return (
                          <div
                            key={`supp-${sv.videoId}`}
                            role="button"
                            tabIndex={0}
                            onClick={() => playExtraChannelVideo(sv)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                playExtraChannelVideo(sv);
                              }
                            }}
                            className="ms-program-card"
                          >
                            <div className="ms-program-thumb-wrap">
                              <img src={sv.thumbnailUrl} alt={sv.title} />
                              <span className="ms-thumb-dur-badge" aria-label={`Duración ${durLabel}`}>
                                {durLabel}
                              </span>
                            </div>
                            <div className="ms-program-info">
                              <div className="ms-program-status-row">
                                <span className="ms-program-badge">
                                  <span className="ms-badge-inline">
                                    {!watchedSet.has(sv.videoId) && (
                                      <span className="ms-new-blue-dot" title="Video nuevo sin ver" />
                                    )}
                                    <span>
                                      Reciente · <strong className="ms-program-mono">{durLabel}</strong>
                                    </span>
                                  </span>
                                </span>
                              </div>
                              <h4>{sv.title}</h4>
                              <div className="ms-program-meta-line">
                                <span className="ms-program-topic">
                                  {sv.topic}
                                  {svDateLabel ? ` · ${svDateLabel}` : ''}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              });
              })()}

              {rawSchedule.length === 0 && (
                <button
                  type="button"
                  className="ms-block-add"
                  onClick={() =>
                    setSignal(
                      buildSignalScheduleByProfile(
                        activeSignal?.id || 'justicia-social-signal-1',
                        activeSignal?.name || 'Justicia Social TV',
                        activeSignal?.prompt
                      ) as any
                    )
                  }
                >
                  <RotateCcw size={16} color="#2563eb" />
                  <span>Restaurar grilla de esta señal</span>
                </button>
              )}
            </div>

            {/* Desplegable de Herramientas oculto en Mi Señal; Editorial, Agenda y Clima viven suavemente en /perfil */}
            {false && (
            <div className="ms-media-drawer">
              <button
                type="button"
                className={`ms-media-drawer-toggle ${showToolsDrawer ? 'open' : ''}`}
                onClick={() => setShowToolsDrawer((v) => !v)}
                aria-expanded={showToolsDrawer}
              >
                <span className="ms-media-drawer-title">
                  <Sliders size={13} />
                  <span>Herramientas</span>
                </span>
                <ChevronDown
                  size={14}
                  style={{
                    transform: showToolsDrawer ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform 0.18s ease'
                  }}
                />
              </button>

              {showToolsDrawer && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 8 }}>
            {/* Sector desplegable: Radio, Música y Noticias agregadas a esta señal */}
            {(() => {
              const totalMedia = signalMediaBundle.audio.length + signalMediaBundle.news.length;
              return (
                <div className="ms-media-drawer">
                  <button
                    type="button"
                    className={`ms-media-drawer-toggle ${showMediaDrawer ? 'open' : ''}`}
                    onClick={() => setShowMediaDrawer((v) => !v)}
                    aria-expanded={showMediaDrawer}
                  >
                    <span className="ms-media-drawer-title">
                      <Radio size={13} color="#0071e3" />
                      <span>Radio, Música y Noticias</span>
                      <span className="ms-media-count-badge">{totalMedia}</span>
                    </span>
                    <ChevronDown
                      size={14}
                      style={{
                        transform: showMediaDrawer ? 'rotate(180deg)' : 'rotate(0deg)',
                        transition: 'transform 0.18s ease'
                      }}
                    />
                  </button>

                  {showMediaDrawer && (
                    <div className="ms-media-drawer-body">
                      {totalMedia === 0 ? (
                        <div className="ms-media-empty">
                          Todavía no agregaste radios, música ni noticias a esta señal.
                        </div>
                      ) : (
                        <>
                          {signalMediaBundle.audio.length > 0 && (
                            <div className="ms-media-sublist">
                              <span className="ms-media-subhead">Radio y Música</span>
                              {signalMediaBundle.audio.map((aud) => {
                                const playing = playingGridAudio?.id === aud.id && isGridAudioPlaying;
                                return (
                                  <div key={aud.id} className={`ms-media-row ${playing ? 'playing' : ''}`}>
                                    <button
                                      type="button"
                                      className="ms-media-play-btn"
                                      onClick={() => handleToggleGridAudio(aud)}
                                      aria-label={playing ? `Pausar ${aud.title}` : `Escuchar ${aud.title}`}
                                    >
                                      {playing ? <Pause size={12} /> : <Play size={12} />}
                                    </button>
                                    <div className="ms-media-row-meta">
                                      <strong>{aud.title}</strong>
                                      <span>
                                        {aud.kind === 'radio'
                                          ? 'Radio'
                                          : aud.kind === 'music'
                                          ? 'Música'
                                          : 'Podcast'}{' '}
                                        · {aud.author}
                                      </span>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {signalMediaBundle.news.length > 0 && (
                            <div className="ms-media-sublist">
                              <span className="ms-media-subhead">Noticias y Artículos</span>
                              {signalMediaBundle.news.map((n) => (
                                <a
                                  key={n.id}
                                  href={n.articleUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="ms-media-row link"
                                >
                                  <div className="ms-media-row-meta">
                                    <strong>{n.title}</strong>
                                    <span>{n.sourceName}</span>
                                  </div>
                                  <ExternalLink size={12} color="#6e6e73" />
                                </a>
                              ))}
                            </div>
                          )}
                        </>
                      )}

                      <button
                        type="button"
                        className="ms-media-manage-btn"
                        onClick={() =>
                          navigate(
                            `/diarios?signal=${encodeURIComponent(
                              activeSignal?.id || 'justicia-social-signal-1'
                            )}`
                          )
                        }
                      >
                        <ExternalLink size={12} />
                        <span>Ver Diarios Argentinos (6 notas por diario)</span>
                      </button>

                      <button
                        type="button"
                        className="ms-media-manage-btn"
                        onClick={() =>
                          navigate(
                            `/misenal-medios?signal=${encodeURIComponent(
                              activeSignal?.id || 'justicia-social-signal-1'
                            )}`
                          )
                        }
                      >
                        <Plus size={12} />
                        <span>Agregar o editar Radio, Música y Noticias</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Capa 3B — Señal en vivo de acontecimientos (Marcador + Minuto a Minuto + Fuentes + Comentarios) */}
            <SignalEventCoverageDrawer
              signalId={activeSignalKey}
              signalName={activeSignal?.name || 'Mi Señal'}
              isOwner={!curatedActiveDef && !isSharedSignalView}
              eventMeta={signalEventMeta}
              mediaBundle={signalMediaBundle}
              playingAudioId={playingGridAudio?.id || null}
              isAudioPlaying={isGridAudioPlaying}
              onToggleAudio={handleToggleGridAudio}
              onPlayVideoUrl={async (url, title) => {
                try {
                  const resolved = await resolveUrlToScheduleBlock(
                    url,
                    rawSchedule.length,
                    title
                  );
                  insert(resolved.block, Math.max(0, currentBlockIndex));
                  window.setTimeout(() => {
                    jumpTo(resolved.block.id);
                    setViewMode('single');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }, 25);
                  setCuratedToast(
                    `En reproductor: ${resolved.block.contentItem.title}`
                  );
                } catch {
                  setCuratedToast(
                    'No se pudo cargar ese enlace en el reproductor. Verificá que sea una URL de YouTube o video MP4.'
                  );
                }
              }}
              onOpenMediaManager={() =>
                navigate(`/misenal-medios?signal=${encodeURIComponent(activeSignalKey)}`)
              }
              openRequestTick={eventCoverageOpenTick}
            />

            {/* Capa 3A — Señal Interactiva: Encuestas en vivo desplegables */}
            <SignalPollsDrawer
              signalId={activeSignalKey}
              isOwner={!curatedActiveDef && !isSharedSignalView}
            />

            {/* Capa 4 — Datos en vivo (Clima + Dólar AR), Editorial propia y Agenda (.ics) */}
            <SignalStationHubDrawer
              signalId={activeSignalKey}
              signalName={activeSignal?.name || 'Mi Señal'}
              isOwner={!curatedActiveDef && !isSharedSignalView}
            />
                </div>
              )}
            </div>
            )}

            {/* Espacio único ATLAS Red Viva: máximo 1 repetidora invitada (7 días) */}
            {SHOW_CREATOR_REPEATERS_UI && redVivaTrial && redVivaTrial.status === 'ACTIVE_7D' && (() => {
              const info = getTrialProgressInfo(redVivaTrial);
              return (
                <div className="ms-redviva-guest-card">
                  <div className="ms-rv-head">
                    <span className="ms-rv-badge">✦ REPETIDORA INVITADA · DÍA {info.dayNumber}/7</span>
                    <span className="ms-rv-score">S {redVivaTrial.scorePct}%</span>
                  </div>
                  <div className="ms-rv-body">
                    <strong>{redVivaTrial.guestChannelName}</strong>
                    <span>{redVivaTrial.reason}</span>
                  </div>
                  <div className="ms-rv-actions">
                    <button
                      type="button"
                      className="ms-rv-open-btn"
                      onClick={() => {
                        const updated = recordRedVivaMetric(redVivaTrial.id, 'playsFromCard');
                        setRedVivaTrial(updated.activeTrial);
                        if (redVivaTrial.isCuratorSignal) {
                          navigate(
                            `/misenal1?signal=${encodeURIComponent(
                              redVivaTrial.guestChannelId.replace(/^curator-/, '')
                            )}`
                          );
                        } else {
                          navigate(`/canal/${slugifyChannelName(redVivaTrial.guestChannelName)}`);
                        }
                      }}
                    >
                      Explorar canal invitado →
                    </button>
                    <button
                      type="button"
                      className="ms-rv-manage-btn"
                      onClick={() => navigate('/repetidoras')}
                    >
                      Ver resumen
                    </button>
                  </div>
                </div>
              );
            })()}

            {!curatedActiveDef && (
              <div className="ms-schedule-footer-btns" style={{ flexDirection: 'column', gap: 8 }}>
                <button
                  type="button"
                  className="ms-block-add"
                  onClick={() => setUrlDrawerOpen((v) => !v)}
                  aria-expanded={urlDrawerOpen}
                >
                  <Link2 size={15} color="#64d2ff" />
                  <span>Sumar video por link</span>
                  {urlDrawerOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                </button>
                {urlDrawerOpen && (
                  <form
                    onSubmit={handleQuickAddUrl}
                    className="ms-url-bar"
                    aria-label="Sumar video por link"
                    style={{ width: '100%' }}
                  >
                    <div className="ms-url-input-wrap">
                      <Link2 size={14} className="ms-url-icon" />
                      <input
                        type="text"
                        value={quickUrlInput}
                        onChange={(e) => setQuickUrlInput(e.target.value)}
                        placeholder="Pegá un link de YouTube, Vimeo o @canal…"
                        className="ms-url-input"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={!quickUrlInput.trim() || isAddingUrl}
                      className="ms-url-submit"
                    >
                      <Plus size={13} />
                      <span>{isAddingUrl ? 'Sumando…' : 'Sumar'}</span>
                    </button>
                  </form>
                )}
              </div>
            )}
          </section>
        </aside>
      </main>

      <AddSignalContentModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onAddBlock={handleAddBlockToSignal}
        existingCount={rawSchedule.length}
      />

      <DigitalAntennaModal
        isOpen={isAntennaModalOpen}
        onClose={() => setIsAntennaModalOpen(false)}
        signalId={activeSignalKey}
        signalName={activeSignal?.name || 'Mi Señal'}
        featuredVideoId={currentBlock?.contentItem?.providerId || currentBlock?.contentItem?.id}
      />

      <SignalInviteFollowersModal
        isOpen={isInviteModalOpen}
        onClose={() => setIsInviteModalOpen(false)}
        signalId={activeSignalKey}
        signalName={activeSignal?.name || 'Mi Señal'}
        channelCount={channelGroups.length}
        featuredVideoId={currentBlock?.contentItem?.providerId || currentBlock?.contentItem?.id}
        featuredVideoTitle={currentBlock?.contentItem?.title}
      />

      {/* --- SECCIÓN INFERIOR: TAMBIÉN TE PUEDE GUSTAR + SEÑALES CURADAS --- */}
      <footer className="ms-bottom-section">
        {!isSharedSignalView && (
          <section
            style={{
              marginBottom: 18,
              padding: '14px 16px',
              borderRadius: 20,
              background:
                'linear-gradient(135deg, rgba(15, 23, 42, 0.66), rgba(30, 41, 59, 0.54))',
              border: '1px solid rgba(255, 255, 255, 0.16)',
              backdropFilter: 'blur(18px) saturate(165%)',
              WebkitBackdropFilter: 'blur(18px) saturate(165%)',
              boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.22)'
            }}
            aria-label="Armar otra señal"
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                flexWrap: 'wrap',
                marginBottom: 10
              }}
            >
              <span style={{ fontSize: 13, fontWeight: 700, color: 'rgba(248, 250, 252, 0.94)' }}>
                ✨ ¿Te gustaría armar otra señal?
              </span>
              <button
                type="button"
                onClick={() => navigate('/')}
                style={{
                  padding: '5px 12px',
                  borderRadius: 999,
                  border: '1px solid rgba(52, 211, 153, 0.45)',
                  background: 'rgba(16, 185, 129, 0.2)',
                  color: '#d1fae5',
                  fontSize: 11.5,
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                Armar mi señal
              </button>
            </div>
            {msCrystalDotsBlock}
          </section>
        )}
        <div className={!SHOW_CREATOR_REPEATERS_UI || mobileTab === 'network' ? 'mobile-show' : 'mobile-hide'}>
          {(() => {
            const suggestedRepeaters = suggestRelatedSignals100(
              activeSignal?.name || '',
              activeSignal?.id || activeSignalKey,
              rawSchedule.map((b) => b.contentItem?.title || ''),
              3
            );
            if (suggestedRepeaters.length === 0) return null;
            return (
              <section
                className="ms-atlas-rep-strip"
                aria-label={SHOW_CREATOR_REPEATERS_UI ? 'Repetidoras sugeridas por ATLAS' : 'También te puede gustar'}
              >
                <div className="ms-atlas-rep-head">
                  <div className="ms-atlas-rep-title-wrap">
                    <Radio size={15} color="#64d2ff" />
                    <div>
                      <strong>
                        {SHOW_CREATOR_REPEATERS_UI
                          ? 'Repetidoras sugeridas por ATLAS'
                          : 'También te puede gustar'}
                      </strong>
                      <span>
                        {SHOW_CREATOR_REPEATERS_UI
                          ? 'Señales afines para descubrir y conectar audiencias'
                          : 'Señales recomendadas por ATLAS según lo que estás viendo'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="ms-atlas-rep-all"
                    onClick={() => navigate(SHOW_CREATOR_REPEATERS_UI ? '/repetidoras' : '/senales')}
                  >
                    <span>{SHOW_CREATOR_REPEATERS_UI ? 'Red de repetidoras' : 'Explorar señales'}</span>
                    <ChevronRight size={13} />
                  </button>
                </div>
                <div className="ms-atlas-rep-grid">
                  {suggestedRepeaters.map((rep) => (
                    <button
                      key={rep.id}
                      type="button"
                      className="ms-atlas-rep-card"
                      onClick={() => {
                        usePlayerStore.getState().setIsMuted(false, true);
                        navigate(
                          `/misenal1?signal=${encodeURIComponent(rep.id)}&src=descubrir&from_signal=${encodeURIComponent(
                            activeSignalKey
                          )}`
                        );
                      }}
                    >
                      <div className="ms-atlas-rep-thumb">
                        <img
                          src={`https://i.ytimg.com/vi/${rep.coverVideoId}/hqdefault.jpg`}
                          alt={rep.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                        />
                        <span className="ms-atlas-rep-badge" style={{ borderColor: rep.accent }}>
                          {SHOW_CREATOR_REPEATERS_UI ? 'Repetidora afín' : 'Sintonizar'}
                        </span>
                      </div>
                      <div className="ms-atlas-rep-meta">
                        <strong>{rep.title}</strong>
                        <span>
                          {rep.subtitle} · {rep.videos.length} videos
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            );
          })()}
          {SHOW_CREATOR_REPEATERS_UI && (
            <SignalAssociatedRepeatersRail
              signalId={activeSignal?.id}
              memberships={signalMemberships}
              onRefreshRequested={refreshMemberships}
              variant="glass"
            />
          )}
        </div>
        <div style={{ marginTop: 18 }}>
          <CuratedSignalsDiscoverSection />
        </div>
      </footer>

      <SignalLiveMapModal
        isOpen={liveMapOpen}
        onClose={() => setLiveMapOpen(false)}
        signalId={activeSignalKey}
        signalName={activeSignal?.name || 'Mi Señal'}
        currentVideoTitle={currentBlock?.contentItem?.title}
        participants={liveParticipants}
        isLiveVisible={isLiveVisible}
        liveCity={liveCity}
        onJoinWithCity={(city) => void handleJoinLivePresence(city)}
        onJoinApproxZone={() => void handleJoinApproxZone7Km()}
        onGreetCity={(city) =>
          handleSendLiveGreeting('👋', `¡Saludos para ${city} desde ${liveCity}!`)
        }
      />

      <WaveThoughtComposerModal
        open={thoughtComposerOpen}
        mode={thoughtComposerMode}
        authorName={
          (youappPlayerUser?.displayName || '').trim() ||
          activeSignal?.name ||
          'Creador YOUAPP'
        }
        afterTitle={currentBlock?.contentItem?.title}
        onClose={() => setThoughtComposerOpen(false)}
        onSubmit={handleInsertWaveThought}
      />

      {(googleCastDeviceName || connectedCastCode) && (
        <div
          role="region"
          aria-label="Control remoto de TV"
          style={{
            position: 'fixed',
            left: '50%',
            bottom: 'max(14px, env(safe-area-inset-bottom))',
            transform: 'translateX(-50%)',
            zIndex: 9500,
            width: 'min(94vw, 460px)',
            background: 'linear-gradient(135deg, rgba(10, 16, 30, 0.96), rgba(15, 23, 42, 0.97))',
            border: '1px solid rgba(56, 189, 248, 0.5)',
            boxShadow: '0 14px 36px rgba(0, 0, 0, 0.55), 0 0 24px rgba(56, 189, 248, 0.18)',
            borderRadius: 18,
            padding: '10px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            color: '#f8fafc',
            backdropFilter: 'blur(14px)',
            WebkitBackdropFilter: 'blur(14px)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
              <span style={{ fontSize: 15 }}>📺</span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: '#7dd3fc', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  Controlando {googleCastDeviceName || `TV ${connectedCastCode}`}
                </div>
                <div style={{ fontSize: 11, color: 'rgba(226,232,240,0.72)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  Tocá otro video o hablá con ATLAS para cambiar en la TV
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
              <button
                type="button"
                onClick={() => navigate('/remote')}
                style={{
                  border: '1px solid rgba(56,189,248,0.55)',
                  background: 'rgba(56,189,248,0.18)',
                  color: '#bae6fd',
                  borderRadius: 999,
                  padding: '4px 10px',
                  fontSize: 11,
                  fontWeight: 800,
                  cursor: 'pointer'
                }}
              >
                YOU Remote
              </button>
              <button
                type="button"
                onClick={handleDisconnectCast}
                style={{
                  border: '1px solid rgba(248,113,113,0.45)',
                  background: 'rgba(239,68,68,0.16)',
                  color: '#fecaca',
                  borderRadius: 999,
                  padding: '4px 10px',
                  fontSize: 11,
                  fontWeight: 800,
                  cursor: 'pointer'
                }}
              >
                Salir
              </button>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr 1fr', gap: 8 }}>
            <button
              type="button"
              onClick={() => {
                if (googleCastDeviceName) void sendGoogleCastMessage('PREV');
                else castSenderBridgeRef.current?.sendAction('PREV', {});
              }}
              style={{
                padding: '9px 10px',
                borderRadius: 12,
                border: '1px solid rgba(255,255,255,0.14)',
                background: 'rgba(255,255,255,0.08)',
                color: '#ffffff',
                fontSize: 13,
                fontWeight: 800,
                cursor: 'pointer'
              }}
            >
              ⏮ Anterior
            </button>
            <button
              type="button"
              onClick={() => {
                if (googleCastDeviceName) void sendGoogleCastMessage('PLAY_PAUSE');
                else castSenderBridgeRef.current?.sendAction('PLAY_PAUSE', {});
              }}
              style={{
                padding: '9px 10px',
                borderRadius: 12,
                border: 'none',
                background: 'linear-gradient(135deg, #38bdf8, #2563eb)',
                color: '#ffffff',
                fontSize: 13,
                fontWeight: 900,
                cursor: 'pointer'
              }}
            >
              ⏯ Play / Pausa
            </button>
            <button
              type="button"
              onClick={() => {
                if (googleCastDeviceName) void sendGoogleCastMessage('NEXT');
                else castSenderBridgeRef.current?.sendAction('NEXT', {});
              }}
              style={{
                padding: '9px 10px',
                borderRadius: 12,
                border: '1px solid rgba(255,255,255,0.14)',
                background: 'rgba(255,255,255,0.08)',
                color: '#ffffff',
                fontSize: 13,
                fontWeight: 800,
                cursor: 'pointer'
              }}
            >
              Siguiente ⏭
            </button>
          </div>
        </div>
      )}

      <style>{`
        .ms-container {
          background-color: #f5f5f7;
          min-height: 100dvh;
          font-family: var(--you-font-sans, 'Geist', -apple-system, BlinkMacSystemFont, sans-serif);
          -webkit-font-smoothing: antialiased;
          color: #1d1d1f;
          display: flex;
          flex-direction: column;
        }

        .fade-in { animation: fadeIn 0.35s ease-out; }
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }

        /* --- Barra superior Apple Glass --- */
        .ms-topnav {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          padding: 11px 32px;
          background: rgba(255, 255, 255, 0.78);
          backdrop-filter: saturate(190%) blur(24px);
          -webkit-backdrop-filter: saturate(190%) blur(24px);
          border-bottom: 1px solid rgba(0, 0, 0, 0.06);
          position: sticky;
          top: 0;
          z-index: 60;
        }
        .ms-logo-area {
          display: flex;
          align-items: center;
          gap: 14px;
          min-width: 0;
        }
        .ms-divider {
          width: 1px;
          height: 22px;
          background: #e2e8f0;
          flex-shrink: 0;
        }
        .ms-breadcrumb {
          display: flex;
          align-items: center;
          gap: 7px;
          font-size: 13.5px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ms-breadcrumb-root { font-weight: 700; color: #0f172a; }
        .ms-dot { color: #2563eb; }
        .ms-breadcrumb-current { color: #64748b; font-weight: 500; }

        .ms-nav-scroller {
          display: flex;
          align-items: center;
          gap: 16px;
          overflow-x: auto;
          scrollbar-width: none;
          padding: 2px 0;
        }
        .ms-nav-scroller::-webkit-scrollbar { display: none; }
        .ms-nav-btn {
          background: none;
          border: none;
          font-size: 13.5px;
          font-weight: 550;
          color: #64748b;
          cursor: pointer;
          white-space: nowrap;
          padding: 4px 2px;
          border-bottom: 2px solid transparent;
          transition: color 0.16s ease, border-color 0.16s ease;
        }
        .ms-nav-btn:hover { color: #0f172a; }
        .ms-nav-btn.active {
          color: #2563eb;
          font-weight: 700;
          border-bottom-color: #2563eb;
        }
        .ms-nav-pill {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          background: #eff6ff;
          border: 1px solid #bfdbfe;
          border-radius: 999px;
          padding: 5px 12px;
          font-size: 12.5px;
          font-weight: 700;
          color: #1d4ed8;
          cursor: pointer;
          white-space: nowrap;
        }
        .ms-nav-pill:hover { background: #dbeafe; }
        .ms-user-area {
          display: flex;
          align-items: center;
          flex-shrink: 0;
        }

        /* --- Hero Superior de la Señal (Portada grande + Foto de perfil a la izquierda) --- */
        .ms-hero-shell {
          position: relative;
          z-index: 60;
          max-width: 1480px;
          width: 100%;
          margin: 0 auto;
          padding: 14px 32px 0;
          box-sizing: border-box;
        }
        .ms-hero-card {
          position: relative;
          z-index: 60;
          background: rgba(255, 255, 255, 0.88);
          backdrop-filter: saturate(180%) blur(20px);
          -webkit-backdrop-filter: saturate(180%) blur(20px);
          border: 1px solid rgba(0, 0, 0, 0.06);
          border-radius: 24px;
          box-shadow: 0 4px 20px rgba(0, 0, 0, 0.03);
          overflow: visible;
        }
        .ms-hero-cover {
          position: relative;
          height: 116px;
          border-radius: 23px 23px 0 0;
          background: linear-gradient(125deg, #1d1d1f 0%, #2c2c34 45%, #0071e3 100%);
          background-size: cover;
          background-position: center;
          overflow: hidden;
        }
        .ms-hero-bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          padding: 12px 20px 14px;
          flex-wrap: wrap;
        }
        .ms-hero-left {
          display: flex;
          align-items: center;
          gap: 14px;
          min-width: 0;
          flex: 1 1 280px;
        }
        .ms-hero-avatar-btn,
        .ms-hero-avatar-readonly {
          position: relative;
          width: 62px;
          height: 62px;
          border-radius: 999px;
          padding: 0;
          border: 2.5px solid #ffffff;
          background: linear-gradient(135deg, #0071e3 0%, #1d1d1f 100%);
          color: #ffffff;
          box-shadow: 0 4px 14px rgba(0, 0, 0, 0.14), 0 0 0 1px rgba(0, 0, 0, 0.06);
          overflow: hidden;
          flex-shrink: 0;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }
        .ms-hero-avatar-btn {
          cursor: pointer;
        }
        .ms-hero-avatar-btn:hover .ms-signal-avatar-hover,
        .ms-hero-avatar-btn:focus-visible .ms-signal-avatar-hover {
          opacity: 1;
        }
        .ms-hero-title-col {
          display: flex;
          flex-direction: column;
          gap: 2px;
          min-width: 0;
          flex: 1;
        }
        .ms-hero-name-line {
          display: flex;
          align-items: center;
          min-width: 0;
        }
        .ms-hero-title {
          margin: 0;
          font-size: 20px;
          font-weight: 750;
          letter-spacing: -0.028em;
          color: #1d1d1f;
          line-height: 1.2;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ms-hero-sub {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 12px;
          font-weight: 520;
          color: #6e6e73;
          flex-wrap: wrap;
        }
        .ms-hero-actions {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }
        .ms-hero-pill-btn {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 7px 13px;
          border-radius: 999px;
          border: 1px solid rgba(0, 0, 0, 0.08);
          background: #ffffff;
          color: #1d1d1f;
          font-size: 12.5px;
          font-weight: 600;
          cursor: pointer;
          transition: background 0.15s ease, border-color 0.15s ease;
        }
        .ms-hero-pill-btn:hover {
          background: #f5f5f7;
          border-color: rgba(0, 0, 0, 0.15);
        }
        .ms-hero-pill-btn.active-follow {
          background: rgba(52, 199, 89, 0.14);
          border-color: rgba(52, 199, 89, 0.35);
          color: #1c7c34;
        }
        .ms-sync-tag {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          color: #0071e3;
          font-weight: 600;
        }
        .ms-event-phase-pill {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 2px 8px;
          border-radius: 999px;
          font-size: 10.5px;
          font-weight: 750;
          letter-spacing: 0.02em;
        }
        .ms-event-phase-pill.live {
          background: rgba(255, 59, 48, 0.14);
          color: #d70015;
        }
        .ms-event-phase-pill.upcoming {
          background: rgba(245, 158, 11, 0.16);
          color: #b45309;
        }
        .ms-event-phase-pill.archive {
          background: rgba(118, 118, 128, 0.14);
          color: #424245;
        }
        .ms-continuous-pill {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 4px 10px;
          border-radius: 999px;
          border: 1px solid rgba(0, 0, 0, 0.08);
          background: rgba(118, 118, 128, 0.09);
          color: #6e6e73;
          font-size: 11px;
          font-weight: 620;
          cursor: pointer;
          transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
        }
        .ms-continuous-pill.on {
          background: rgba(0, 113, 227, 0.11);
          border-color: rgba(0, 113, 227, 0.28);
          color: #0071e3;
        }
        .ms-redviva-guest-card {
          padding: 12px 13px;
          border-radius: 18px;
          background: linear-gradient(135deg, rgba(0, 113, 227, 0.07) 0%, rgba(255, 255, 255, 0.92) 100%);
          border: 1px solid rgba(0, 113, 227, 0.22);
          display: flex;
          flex-direction: column;
          gap: 7px;
        }
        .ms-rv-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }
        .ms-rv-badge {
          font-size: 10px;
          font-weight: 750;
          letter-spacing: 0.03em;
          color: #0071e3;
        }
        .ms-rv-score {
          font-size: 10.5px;
          font-weight: 750;
          color: #1d1d1f;
          background: rgba(255, 255, 255, 0.85);
          padding: 2px 7px;
          border-radius: 999px;
        }
        .ms-rv-body {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .ms-rv-body strong {
          font-size: 13.5px;
          font-weight: 700;
          color: #1d1d1f;
        }
        .ms-rv-body span {
          font-size: 11.5px;
          color: #6e6e73;
          line-height: 1.3;
        }
        .ms-rv-actions {
          display: flex;
          align-items: center;
          gap: 7px;
          margin-top: 2px;
        }
        .ms-rv-open-btn {
          flex: 1;
          padding: 6px 11px;
          border-radius: 999px;
          border: none;
          background: #0071e3;
          color: #ffffff;
          font-size: 11.5px;
          font-weight: 650;
          cursor: pointer;
        }
        .ms-rv-manage-btn {
          padding: 6px 11px;
          border-radius: 999px;
          border: 1px solid rgba(0, 0, 0, 0.08);
          background: #ffffff;
          color: #1d1d1f;
          font-size: 11.5px;
          font-weight: 600;
          cursor: pointer;
        }
        .ms-media-drawer {
          border-radius: 18px;
          background: rgba(255, 255, 255, 0.84);
          border: 1px solid rgba(0, 0, 0, 0.06);
          overflow: hidden;
        }
        .ms-media-drawer-toggle {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 10px 13px;
          border: none;
          background: transparent;
          color: #1d1d1f;
          font-size: 12.5px;
          font-weight: 660;
          cursor: pointer;
        }
        .ms-media-drawer-toggle:hover {
          background: rgba(0, 0, 0, 0.025);
        }
        .ms-media-drawer-title {
          display: inline-flex;
          align-items: center;
          gap: 7px;
        }
        .ms-media-count-badge {
          padding: 1px 7px;
          border-radius: 999px;
          background: rgba(0, 113, 227, 0.1);
          color: #0071e3;
          font-size: 11px;
          font-weight: 700;
          font-variant-numeric: tabular-nums;
        }
        .ms-media-drawer-body {
          padding: 0 11px 11px;
          display: flex;
          flex-direction: column;
          gap: 9px;
          border-top: 1px solid rgba(0, 0, 0, 0.05);
          padding-top: 9px;
        }
        .ms-media-empty {
          font-size: 12px;
          color: #6e6e73;
          padding: 4px 2px;
        }
        .ms-media-sublist {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .ms-media-subhead {
          font-size: 10.5px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.04em;
          color: #86868b;
          padding-left: 2px;
        }
        .ms-media-row {
          display: flex;
          align-items: center;
          gap: 9px;
          padding: 7px 9px;
          border-radius: 12px;
          background: #f5f5f7;
          border: 1px solid rgba(0, 0, 0, 0.04);
          text-decoration: none;
          color: #1d1d1f;
        }
        .ms-media-row.playing {
          background: rgba(0, 113, 227, 0.08);
          border-color: rgba(0, 113, 227, 0.25);
        }
        .ms-media-row.link:hover {
          background: #ffffff;
          border-color: rgba(0, 113, 227, 0.25);
        }
        .ms-media-play-btn {
          width: 28px;
          height: 28px;
          border-radius: 999px;
          border: none;
          background: #0071e3;
          color: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          cursor: pointer;
        }
        .ms-media-row-meta {
          min-width: 0;
          flex: 1;
          display: flex;
          flex-direction: column;
          gap: 1px;
        }
        .ms-media-row-meta strong {
          font-size: 12px;
          font-weight: 650;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ms-media-row-meta span {
          font-size: 11px;
          color: #6e6e73;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ms-media-manage-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          width: 100%;
          padding: 7px 11px;
          border-radius: 999px;
          border: 1px solid rgba(0, 113, 227, 0.22);
          background: rgba(0, 113, 227, 0.07);
          color: #0071e3;
          font-size: 11.5px;
          font-weight: 650;
          cursor: pointer;
        }
        .ms-media-manage-btn:hover {
          background: rgba(0, 113, 227, 0.14);
        }
        .ms-hero-primary-btn {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 7px 14px;
          border-radius: 999px;
          border: none;
          background: #0071e3;
          color: #ffffff;
          font-size: 12.5px;
          font-weight: 650;
          cursor: pointer;
        }
        .ms-hero-primary-btn:hover {
          background: #0077ed;
        }
        .ms-hero-switcher-menu {
          position: absolute;
          right: 0;
          top: calc(100% + 6px);
          min-width: 220px;
          background: rgba(255, 255, 255, 0.96);
          backdrop-filter: blur(20px);
          border: 1px solid rgba(0, 0, 0, 0.08);
          border-radius: 16px;
          padding: 6px;
          box-shadow: 0 14px 34px rgba(0, 0, 0, 0.14);
          display: flex;
          flex-direction: column;
          gap: 2px;
          z-index: 80;
        }
        .ms-hero-switcher-item {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 8px 10px;
          border: none;
          border-radius: 10px;
          background: transparent;
          color: #1d1d1f;
          font-size: 12.5px;
          font-weight: 560;
          text-align: left;
          cursor: pointer;
        }
        .ms-hero-switcher-item:hover,
        .ms-hero-switcher-item.current {
          background: rgba(0, 113, 227, 0.08);
          color: #0071e3;
        }
        .ms-signal-display-banner {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 10px 14px;
          margin: 2px 2px 6px;
          border-radius: 16px;
          border: 1px solid rgba(125, 211, 252, 0.28);
          background: linear-gradient(
            135deg,
            rgba(255, 255, 255, 0.12) 0%,
            rgba(10, 132, 255, 0.14) 55%,
            rgba(255, 255, 255, 0.05) 100%
          );
          backdrop-filter: blur(18px) saturate(165%);
          -webkit-backdrop-filter: blur(18px) saturate(165%);
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.26),
            0 8px 20px rgba(0, 0, 0, 0.22);
        }
        .ms-signal-display-left {
          display: flex;
          align-items: center;
          gap: 11px;
          min-width: 0;
          flex: 1;
        }
        .ms-signal-display-chev-btn {
          width: 32px;
          height: 32px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.22);
          background: rgba(255, 255, 255, 0.1);
          color: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
          transition: transform 0.2s ease, background 0.16s ease, border-color 0.16s ease;
        }
        .ms-signal-display-chev-btn:hover {
          background: rgba(10, 132, 255, 0.34);
          border-color: rgba(125, 211, 252, 0.68);
        }
        .ms-signal-display-chev-btn.is-open {
          transform: rotate(180deg);
          background: rgba(10, 132, 255, 0.38);
          border-color: rgba(125, 211, 252, 0.72);
        }
        .ms-signal-display-icon {
          width: 34px;
          height: 34px;
          border-radius: 11px;
          background: rgba(10, 132, 255, 0.24);
          border: 1px solid rgba(125, 211, 252, 0.45);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          box-shadow: 0 0 14px rgba(56, 189, 248, 0.28);
        }
        .ms-signal-display-title {
          margin: 0;
          font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Inter', system-ui, sans-serif;
          font-size: clamp(15.5px, 2vw, 20px);
          font-weight: 700;
          letter-spacing: -0.015em;
          line-height: 1.25;
          color: #f8fafc;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ms-rail-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding-bottom: 4px;
          border-bottom: 1px solid rgba(0, 0, 0, 0.05);
        }
        .ms-rail-head h3 {
          margin: 0;
          font-size: 15px;
          font-weight: 700;
          letter-spacing: -0.02em;
          color: #1d1d1f;
        }
        .ms-pulse-filter {
          display: flex;
          align-items: center;
          gap: 4px;
          padding: 3px;
          border-radius: 999px;
          background: rgba(118, 118, 128, 0.1);
        }
        .ms-pulse-tab {
          flex: 1;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          padding: 5px 8px;
          border-radius: 999px;
          border: none;
          background: transparent;
          color: #424245;
          font-size: 11.5px;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
          transition: background 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
        }
        .ms-pulse-tab.active {
          background: #ffffff;
          color: #1d1d1f;
          box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08);
        }
        .ms-new-blue-dot {
          width: 6px;
          height: 6px;
          border-radius: 999px;
          background: #0071e3;
          display: inline-block;
          flex-shrink: 0;
        }
        .ms-badge-inline {
          display: inline-flex;
          align-items: center;
          gap: 5px;
        }
        .ms-filter-empty {
          padding: 20px 14px;
          border-radius: 16px;
          background: rgba(255, 255, 255, 0.72);
          border: 1px solid rgba(0, 0, 0, 0.06);
          text-align: center;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 10px;
        }
        .ms-filter-empty p {
          margin: 0;
          font-size: 12.5px;
          color: #6e6e73;
        }
        .ms-filter-reset-btn {
          padding: 6px 14px;
          border-radius: 999px;
          border: none;
          background: #0071e3;
          color: #ffffff;
          font-size: 12px;
          font-weight: 650;
          cursor: pointer;
        }
        .ms-channel-head-actions {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          flex-shrink: 0;
        }
        .ms-channel-order-btns {
          display: inline-flex;
          align-items: center;
          gap: 2px;
        }
        .ms-ch-ctrl-btn {
          width: 24px;
          height: 24px;
          border-radius: 999px;
          border: 1px solid rgba(0, 0, 0, 0.06);
          background: rgba(118, 118, 128, 0.08);
          color: #424245;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: background 0.14s ease, color 0.14s ease;
        }
        .ms-ch-ctrl-btn:hover:not(:disabled) {
          background: #ffffff;
          color: #0071e3;
          border-color: rgba(0, 113, 227, 0.25);
        }
        .ms-ch-ctrl-btn.danger:hover {
          background: rgba(255, 59, 48, 0.12);
          color: #d70015;
          border-color: rgba(255, 59, 48, 0.25);
        }
        .ms-ch-ctrl-btn:disabled {
          opacity: 0.28;
          cursor: not-allowed;
        }
        @media (max-width: 768px) {
          .ms-hero-shell {
            padding: 10px 12px 0;
          }
          .ms-hero-cover {
            height: 82px;
          }
          .ms-hero-bar {
            padding: 10px 14px 12px;
          }
          .ms-hero-avatar-btn,
          .ms-hero-avatar-readonly {
            width: 50px;
            height: 50px;
          }
          .ms-hero-title {
            font-size: 17px;
          }
        }

        /* --- Escenario principal (Izquierda reproductor, derecha grilla vertical) --- */
        .ms-main {
          display: flex;
          align-items: flex-start;
          gap: 22px;
          padding: 20px 32px 14px;
          max-width: 1480px;
          width: 100%;
          margin: 0 auto;
          box-sizing: border-box;
        }
        .ms-player-section {
          flex: 1 1 0;
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .ms-now-playing-header {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 11px;
          padding: 9px 13px;
          border-radius: 18px;
          background: rgba(255, 255, 255, 0.84);
          backdrop-filter: saturate(180%) blur(20px);
          -webkit-backdrop-filter: saturate(180%) blur(20px);
          border: 1px solid rgba(0, 0, 0, 0.06);
          box-shadow: 0 2px 10px rgba(0, 0, 0, 0.03);
          min-width: 0;
        }
        .ms-np-yt-link {
          color: #c81e1e;
          font-weight: 600;
          text-decoration: none;
        }
        .ms-np-yt-link:hover {
          text-decoration: underline;
        }
        .ms-np-social {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          margin-left: auto;
          flex-wrap: wrap;
        }
        .ms-np-pill {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 6px 11px;
          border-radius: 999px;
          border: 1px solid rgba(15, 23, 42, 0.1);
          background: rgba(15, 23, 42, 0.04);
          color: #1d1d1f;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
        }
        .ms-np-pill:hover {
          background: rgba(15, 23, 42, 0.09);
        }
        .ms-np-pill.liked {
          background: rgba(255, 45, 85, 0.12);
          border-color: rgba(255, 45, 85, 0.35);
          color: #d7003a;
        }
        .ms-np-pill.following {
          background: rgba(0, 113, 227, 0.12);
          border-color: rgba(0, 113, 227, 0.35);
          color: #0071e3;
        }
        .ms-np-pill.mitv {
          background: #0071e3;
          border-color: #0071e3;
          color: #ffffff;
        }
        .ms-np-pill.mitv:hover {
          background: #0a84ff;
        }
        .ms-np-avatar-btn {
          width: 38px;
          height: 38px;
          border-radius: 999px;
          padding: 0;
          border: 1.5px solid #ffffff;
          background: linear-gradient(135deg, #0071e3 0%, #1d1d1f 100%);
          color: #ffffff;
          font-size: 14px;
          font-weight: 700;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          flex-shrink: 0;
          cursor: pointer;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12), 0 0 0 1px rgba(0, 0, 0, 0.05);
          transition: transform 0.16s ease;
        }
        .ms-np-avatar-btn:hover {
          transform: scale(1.05);
        }
        .ms-np-avatar-btn img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .ms-np-meta {
          display: flex;
          flex-direction: column;
          gap: 1.5px;
          min-width: 0;
          flex: 1;
        }
        .ms-np-title {
          margin: 0;
          font-size: 14.5px;
          font-weight: 680;
          letter-spacing: -0.02em;
          color: #1d1d1f;
          line-height: 1.25;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
        .ms-np-sub {
          display: flex;
          align-items: center;
          gap: 5px;
          font-size: 11.5px;
          font-weight: 500;
          color: #6e6e73;
          min-width: 0;
        }
        .ms-np-channel-link {
          border: none;
          background: transparent;
          padding: 0;
          color: #424245;
          font-size: 11.5px;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          transition: color 0.15s ease;
        }
        .ms-np-channel-link:hover {
          color: #0071e3;
        }
        .ms-np-sep {
          color: #aeaeb2;
        }
        .ms-stage-box {
          position: relative;
          width: 100%;
          aspect-ratio: 16 / 9;
          background: #000000;
          border-radius: 24px;
          overflow: hidden;
          box-shadow:
            0 0 0 1px rgba(0, 0, 0, 0.08),
            0 24px 54px -18px rgba(0, 0, 0, 0.28);
        }
        .ms-analyzing-pill {
          position: absolute;
          top: 16px;
          left: 50%;
          transform: translateX(-50%);
          z-index: 25;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 7px 15px;
          border-radius: 999px;
          background: rgba(15, 23, 42, 0.85);
          color: #ffffff;
          font-size: 12.5px;
          font-weight: 700;
        }
        .ms-unmute-pill {
          position: absolute;
          top: 14px;
          right: 14px;
          z-index: 30;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 8px 14px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.35);
          background: rgba(15, 23, 42, 0.82);
          backdrop-filter: blur(8px);
          color: #ffffff;
          font-size: 12.5px;
          font-weight: 700;
          cursor: pointer;
          box-shadow: 0 6px 18px rgba(0, 0, 0, 0.3);
        }
        .ms-unmute-pill:hover { background: #2563eb; border-color: #60a5fa; }

        .ms-stage-hud {
          position: absolute;
          inset: 0;
          pointer-events: none;
          transition: opacity 0.22s ease;
        }
        .ms-stage-hud.visible { opacity: 1; }
        .ms-stage-hud.hidden-hud { opacity: 0; }
        .ms-stage-hud > * { pointer-events: auto; }
        .ms-stage-hud.hidden-hud > * { pointer-events: none; }

        .ms-stage-caption {
          position: absolute;
          top: 18px;
          left: 20px;
          right: 20px;
          max-width: 72%;
          pointer-events: none;
          text-shadow: 0 2px 10px rgba(0, 0, 0, 0.65);
        }
        .ms-now-label {
          font-size: 10.5px;
          font-weight: 800;
          letter-spacing: 0.08em;
          padding: 3px 9px;
          border-radius: 999px;
          background: rgba(37, 99, 235, 0.9);
          color: #ffffff;
        }
        .ms-stage-topic {
          margin: 0;
          font-size: 19px;
          font-weight: 800;
          color: #ffffff;
          line-height: 1.25;
        }
        .ms-stage-sub {
          margin-top: 3px;
          font-size: 12.5px;
          font-weight: 500;
          color: rgba(241, 245, 249, 0.9);
        }

        .ms-smartbar-slot {
          position: relative;
          bottom: auto;
          z-index: 20;
        }

        .ms-mobile-tabs {
          display: none;
        }

        /* --- Columna derecha: Grilla de programación vertical --- */
        .ms-schedule-rail {
          width: 405px;
          flex-shrink: 0;
        }
        .ms-bottom-section {
          max-width: 100%;
          width: 100%;
          margin: 0 auto;
          padding: 6px 10px 34px;
          box-sizing: border-box;
          display: flex;
          flex-direction: column;
          gap: 14px;
        }
        .ms-schedule-panel {
          background: transparent;
          border: none;
          border-radius: 0;
          padding: 0;
          box-shadow: none;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .ms-schedule-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
          padding-bottom: 10px;
          border-bottom: 1px solid rgba(0, 0, 0, 0.05);
        }
        .ms-url-bar {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 4px;
          border-radius: 999px;
          background: rgba(118, 118, 128, 0.08);
          border: 1px solid rgba(0, 0, 0, 0.05);
          transition: border-color 0.16s ease, background 0.16s ease, box-shadow 0.16s ease;
        }
        .ms-url-bar:focus-within {
          background: #ffffff;
          border-color: rgba(0, 113, 227, 0.45);
          box-shadow: 0 0 0 3px rgba(0, 113, 227, 0.12);
        }
        .ms-url-input-wrap {
          display: flex;
          align-items: center;
          gap: 7px;
          flex: 1;
          min-width: 0;
          padding-left: 9px;
        }
        .ms-url-icon {
          color: #86868b;
          flex-shrink: 0;
        }
        .ms-url-input {
          width: 100%;
          min-width: 0;
          border: none;
          background: transparent;
          font-size: 12px;
          color: #1d1d1f;
          outline: none;
        }
        .ms-url-input::placeholder {
          color: #86868b;
        }
        .ms-url-submit {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 6px 12px;
          border-radius: 999px;
          border: none;
          background: #0071e3;
          color: #ffffff;
          font-size: 11.8px;
          font-weight: 650;
          cursor: pointer;
          flex-shrink: 0;
          transition: background 0.15s ease, opacity 0.15s ease;
        }
        .ms-url-submit:hover:not(:disabled) {
          background: #0077ed;
        }
        .ms-url-submit:disabled {
          opacity: 0.42;
          cursor: not-allowed;
        }
        .ms-signal-profile-card {
          display: flex;
          flex-direction: column;
          margin: -18px -18px 2px;
          border-bottom: 1px solid rgba(0, 0, 0, 0.06);
          padding-bottom: 12px;
        }
        .ms-signal-cover {
          position: relative;
          height: 76px;
          border-radius: 23px 23px 0 0;
          background: linear-gradient(125deg, #1d1d1f 0%, #2c2c34 45%, #0071e3 100%);
          background-size: cover;
          background-position: center;
          overflow: hidden;
        }
        .ms-signal-cover-scrim {
          position: absolute;
          inset: 0;
          background: linear-gradient(180deg, rgba(0, 0, 0, 0.06) 0%, rgba(0, 0, 0, 0.22) 100%);
          pointer-events: none;
        }
        .ms-cover-edit-btn {
          position: absolute;
          top: 10px;
          right: 10px;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 5px 11px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.28);
          background: rgba(29, 29, 31, 0.58);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          color: #f5f5f7;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
          transition: background 0.16s ease, transform 0.16s ease;
        }
        .ms-cover-edit-btn:hover {
          background: rgba(29, 29, 31, 0.82);
          transform: translateY(-0.5px);
        }
        .ms-signal-profile-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 11px;
          padding: 12px 16px 0;
          position: relative;
          z-index: 2;
        }
        .ms-signal-avatar-btn {
          position: relative;
          width: 48px;
          height: 48px;
          border-radius: 999px;
          padding: 0;
          border: 2px solid #ffffff;
          background: linear-gradient(135deg, #0071e3 0%, #1d1d1f 100%);
          box-shadow: 0 3px 12px rgba(0, 0, 0, 0.12), 0 0 0 1px rgba(0, 0, 0, 0.06);
          overflow: hidden;
          flex-shrink: 0;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }
        .ms-signal-avatar-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .ms-signal-avatar-empty {
          width: 100%;
          height: 100%;
          background: #f5f5f7;
          color: #86868b;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .ms-signal-avatar-hover {
          position: absolute;
          inset: 0;
          background: rgba(29, 29, 31, 0.52);
          color: #ffffff;
          display: flex;
          align-items: center;
          justify-content: center;
          opacity: 0;
          transition: opacity 0.16s ease;
        }
        .ms-signal-avatar-btn:hover .ms-signal-avatar-hover,
        .ms-signal-avatar-btn:focus-visible .ms-signal-avatar-hover {
          opacity: 1;
        }
        .ms-schedule-title-group {
          display: flex;
          align-items: center;
          min-width: 0;
          flex: 1;
        }
        .ms-signal-name-display {
          display: flex;
          align-items: center;
          gap: 6px;
          min-width: 0;
          flex: 1;
        }
        .ms-schedule-title-group h3 {
          margin: 0;
          font-size: 16.5px;
          font-weight: 700;
          letter-spacing: -0.025em;
          color: #1d1d1f;
          line-height: 1.2;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ms-signal-name-edit-btn {
          width: 24px;
          height: 24px;
          border-radius: 999px;
          border: 1px solid rgba(0, 0, 0, 0.06);
          background: rgba(118, 118, 128, 0.09);
          color: #6e6e73;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          cursor: pointer;
          transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
        }
        .ms-signal-name-edit-btn:hover {
          background: #ffffff;
          color: #0071e3;
          border-color: rgba(0, 113, 227, 0.28);
        }
        .ms-signal-name-form {
          display: flex;
          align-items: center;
          gap: 5px;
          width: 100%;
          min-width: 0;
        }
        .ms-signal-name-input {
          flex: 1;
          min-width: 0;
          height: 30px;
          padding: 0 10px;
          border-radius: 10px;
          border: 1px solid rgba(0, 113, 227, 0.45);
          background: #ffffff;
          color: #1d1d1f;
          font-size: 14px;
          font-weight: 600;
          letter-spacing: -0.015em;
          outline: none;
          box-shadow: 0 0 0 3px rgba(0, 113, 227, 0.12);
        }
        .ms-signal-name-action {
          width: 26px;
          height: 26px;
          border-radius: 999px;
          border: none;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          cursor: pointer;
          transition: opacity 0.15s ease, background 0.15s ease;
        }
        .ms-signal-name-action.save {
          background: #0071e3;
          color: #ffffff;
        }
        .ms-signal-name-action.save:hover {
          background: #0077ed;
        }
        .ms-signal-name-action.cancel {
          background: rgba(118, 118, 128, 0.14);
          color: #1d1d1f;
        }
        .ms-signal-name-action.cancel:hover {
          background: rgba(118, 118, 128, 0.24);
        }
        .ms-schedule-count-pill {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 4px 10px;
          border-radius: 999px;
          background: rgba(118, 118, 128, 0.09);
          border: 1px solid rgba(0, 0, 0, 0.04);
          font-size: 11px;
          font-weight: 550;
          font-variant-numeric: tabular-nums;
          color: #6e6e73;
          white-space: nowrap;
          flex-shrink: 0;
        }
        .ms-schedule-count-pill strong {
          color: #1d1d1f;
          font-weight: 700;
        }
        .ms-link-pill {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          font-size: 11.5px;
          font-weight: 600;
          color: #1d1d1f;
          text-decoration: none;
          background: rgba(118, 118, 128, 0.09);
          border: 1px solid rgba(0, 0, 0, 0.04);
          border-radius: 999px;
          padding: 5px 11px;
          flex-shrink: 0;
          cursor: pointer;
          transition: all 0.16s ease;
        }
        .ms-link-pill:hover {
          background: #ffffff;
          border-color: rgba(0, 0, 0, 0.1);
          box-shadow: 0 2px 6px rgba(0, 0, 0, 0.05);
        }
        .ms-add-pill {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          font-size: 12px;
          font-weight: 600;
          color: #1d1d1f;
          background: rgba(118, 118, 128, 0.09);
          border: 1px solid rgba(0, 0, 0, 0.04);
          border-radius: 999px;
          padding: 9px 14px;
          cursor: pointer;
          transition: all 0.16s ease;
        }
        .ms-add-pill:hover {
          background: #ffffff;
          border-color: rgba(0, 0, 0, 0.1);
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
        }

        .ms-recommended-cover-bar {
          position: absolute;
          inset: 10px 12px auto 12px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          z-index: 2;
        }
        .ms-recommended-pill {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 4px 10px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.24);
          background: rgba(29, 29, 31, 0.56);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          color: #f5f5f7;
          font-size: 10.5px;
          font-weight: 650;
          letter-spacing: 0.01em;
        }
        .ms-back-own-btn {
          position: static;
        }
        .ms-signal-avatar-readonly {
          width: 48px;
          height: 48px;
          border-radius: 999px;
          border: 2px solid #ffffff;
          color: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          box-shadow: 0 3px 12px rgba(0, 0, 0, 0.14), 0 0 0 1px rgba(0, 0, 0, 0.06);
        }
        .ms-timeline-track {
          display: flex;
          flex-direction: column;
          gap: 14px;
          width: 100%;
          max-height: none;
          overflow-y: visible;
          padding: 0;
          box-sizing: border-box;
          -webkit-overflow-scrolling: touch;
        }
        /* Grilla cinematográfica profesional y minimalista (2 cols en celular, multi-columna en PC) */
        .ms-schedule-panel.is-pro-grid .ms-timeline-track {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(185px, 1fr));
          gap: 16px 12px;
          align-items: start;
          width: 100%;
          max-height: none;
          overflow: visible;
        }
        .ms-schedule-panel.is-pro-grid .ms-channel-group,
        .ms-schedule-panel.is-pro-grid .ms-channel-videos {
          display: contents;
        }
        .ms-schedule-panel.is-pro-grid .ms-program-card {
          flex-direction: column;
          align-items: stretch;
          padding: 0;
          gap: 7px;
          background: transparent;
          border: none;
          border-radius: 14px;
          box-shadow: none;
          min-width: 0;
        }
        .ms-schedule-panel.is-pro-grid .ms-program-card:hover {
          background: transparent;
          border: none;
          box-shadow: none;
          transform: translateY(-2px);
        }
        .ms-schedule-panel.is-pro-grid .ms-program-card.active {
          background: transparent;
          border: none;
          box-shadow: none;
        }
        .ms-schedule-panel.is-pro-grid .ms-program-card.active .ms-program-thumb-wrap {
          border-color: #38bdf8;
          box-shadow: 0 0 0 2px #38bdf8, 0 10px 24px -6px rgba(56, 189, 248, 0.38);
        }
        .ms-schedule-panel.is-pro-grid .ms-program-thumb-wrap {
          width: 100%;
          height: auto;
          aspect-ratio: 16 / 9;
          border-radius: 14px;
          border: 1px solid rgba(255, 255, 255, 0.1);
          background: #0f172a;
        }
        .ms-schedule-panel.is-pro-grid .ms-program-info {
          padding: 0 2px 2px;
          gap: 3px;
          min-width: 0;
        }
        .ms-schedule-panel.is-pro-grid .ms-program-info h4 {
          margin: 0;
          font-size: 13px;
          font-weight: 650;
          line-height: 1.28;
          color: #f8fafc;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
          text-overflow: ellipsis;
          letter-spacing: -0.01em;
        }
        .ms-schedule-panel.is-pro-grid .ms-program-meta-line {
          display: flex;
          flex-direction: column;
          gap: 1px;
          margin-top: 1px;
          min-width: 0;
        }
        .ms-schedule-panel.is-pro-grid .ms-program-stats {
          font-size: 11.5px;
          font-weight: 500;
          color: rgba(203, 213, 225, 0.9);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ms-schedule-panel.is-pro-grid .ms-program-topic {
          font-size: 10.5px;
          font-weight: 500;
          color: rgba(148, 163, 184, 0.75);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ms-schedule-panel.is-pro-grid .ms-program-status-row {
          gap: 4px;
        }
        .ms-schedule-panel.is-pro-grid .ms-program-badge {
          font-size: 10.5px;
          color: rgba(148, 163, 184, 0.85);
        }
        .ms-schedule-panel.is-pro-grid .ms-program-badge.live {
          color: #38bdf8;
        }
        .ms-schedule-panel.is-pro-grid .ms-program-card-actions {
          gap: 10px;
        }
        .ms-schedule-panel.is-pro-grid .ms-program-swap-btn {
          height: 26px;
          padding: 0 9px;
          font-size: 10.5px;
          background: rgba(255, 255, 255, 0.08);
          border-color: rgba(255, 255, 255, 0.14);
          color: #e2e8f0;
        }
        .ms-schedule-panel.is-pro-grid .ms-program-remove-btn {
          width: 26px;
          height: 26px;
          margin-left: 2px;
          background: rgba(255, 255, 255, 0.06);
          color: rgba(148, 163, 184, 0.85);
        }
        @media (max-width: 640px) {
          .ms-schedule-panel.is-pro-grid .ms-timeline-track {
            grid-template-columns: 1fr;
            gap: 18px;
          }
          .ms-schedule-panel.is-pro-grid .ms-program-thumb-wrap {
            border-radius: 14px;
          }
          .ms-schedule-panel.is-pro-grid .ms-program-info {
            padding: 2px 4px 2px;
            gap: 4px;
          }
          .ms-schedule-panel.is-pro-grid .ms-program-info h4 {
            font-size: 14.5px;
            line-height: 1.3;
            -webkit-line-clamp: 2;
          }
          .ms-schedule-panel.is-pro-grid .ms-program-stats {
            font-size: 12px;
          }
          .ms-schedule-panel.is-pro-grid .ms-program-topic {
            font-size: 11.5px;
          }
          .ms-schedule-panel.is-pro-grid .ms-program-card-actions {
            gap: 12px;
          }
          .ms-schedule-panel.is-pro-grid .ms-program-swap-btn {
            height: 32px;
            padding: 0 11px;
            font-size: 11.5px;
          }
          .ms-schedule-panel.is-pro-grid .ms-program-remove-btn {
            width: 32px;
            height: 32px;
            margin-left: 4px;
          }
        }
        .ms-timeline-track::-webkit-scrollbar { width: 4px; }
        .ms-timeline-track::-webkit-scrollbar-thumb { background: rgba(142, 142, 147, 0.35); border-radius: 999px; }

        .ms-channel-group {
          display: flex;
          flex-direction: column;
          flex-shrink: 0;
          width: 100%;
          max-width: none;
          box-sizing: border-box;
          gap: 6px;
          padding: 20px 6px 8px;
          border-radius: 16px;
          background: rgba(14, 17, 24, 0.56);
          border: 1px solid rgba(255, 255, 255, 0.14);
          box-shadow: 0 4px 16px rgba(0, 0, 0, 0.18);
          overflow: hidden;
        }
        .ms-channel-banner {
          position: relative;
          width: 100%;
          aspect-ratio: 1138 / 188;
          min-height: 58px;
          background: #ffffff;
          border-bottom: 1px solid rgba(0, 0, 0, 0.05);
          overflow: hidden;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .ms-channel-banner:not(.has-img) .ms-channel-ext-link {
          background: rgba(118, 118, 128, 0.1);
          border-color: rgba(0, 0, 0, 0.06);
          color: #6e6e73;
        }
        .ms-channel-banner:not(.has-img) .ms-channel-ext-link:hover {
          background: rgba(118, 118, 128, 0.18);
          color: #1d1d1f;
        }
        .ms-channel-banner.has-img {
          aspect-ratio: auto;
          background: #111216;
          border-bottom: none;
          min-height: 0;
        }
        .ms-channel-banner-img {
          width: 100%;
          height: auto;
          max-height: 112px;
          object-fit: contain;
          display: block;
        }
        .ms-channel-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 0 12px;
          position: relative;
          z-index: 2;
        }
        .ms-channel-title-wrap {
          display: flex;
          align-items: center;
          gap: 10px;
          min-width: 0;
          flex: 1;
        }
        .ms-channel-open-btn {
          border: none;
          background: transparent;
          padding: 0;
          text-align: left;
          cursor: pointer;
        }
        .ms-channel-open-btn:hover .ms-channel-name {
          color: #0071e3;
        }
        .ms-channel-avatar {
          width: 40px;
          height: 40px;
          border-radius: 999px;
          border: 2px solid #ffffff;
          background: linear-gradient(135deg, #0071e3 0%, #1d1d1f 100%);
          color: #ffffff;
          font-size: 13px;
          font-weight: 750;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          flex-shrink: 0;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12), 0 0 0 1px rgba(0, 0, 0, 0.06);
        }
        .ms-channel-avatar img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .ms-channel-name-col {
          display: flex;
          flex-direction: column;
          justify-content: center;
          gap: 1px;
          min-width: 0;
        }
        .ms-channel-name {
          font-size: 13.5px;
          font-weight: 700;
          letter-spacing: -0.02em;
          color: #1d1d1f;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          line-height: 1.22;
        }
        .ms-channel-latest-tag {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          font-size: 11px;
          font-weight: 500;
          color: #6e6e73;
          white-space: nowrap;
        }
        .ms-channel-live-pill {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 1.5px 6px;
          border-radius: 999px;
          background: rgba(255, 59, 48, 0.12);
          color: #d70015;
          font-size: 9.5px;
          font-weight: 750;
          letter-spacing: 0.03em;
        }
        .ms-channel-live-dot {
          width: 6px;
          height: 6px;
          border-radius: 999px;
          background: #ff3b30;
          display: inline-block;
        }
        .ms-live-card {
          border-color: rgba(255, 59, 48, 0.24) !important;
          background: rgba(255, 59, 48, 0.04) !important;
        }
        .ms-program-badge.live-red {
          color: #d70015;
          font-weight: 750;
          gap: 5px;
        }
        .ms-channel-more-btn {
          border: none;
          background: rgba(0, 113, 227, 0.1);
          color: #0071e3;
          border-radius: 999px;
          padding: 4px 10px;
          font-size: 11px;
          font-weight: 650;
          cursor: pointer;
          flex-shrink: 0;
        }
        .ms-channel-more-btn:hover {
          background: rgba(0, 113, 227, 0.18);
        }
        .ms-channel-ext-link {
          position: absolute;
          top: 8px;
          right: 8px;
          width: 24px;
          height: 24px;
          border-radius: 999px;
          background: rgba(29, 29, 31, 0.56);
          backdrop-filter: blur(8px);
          border: 1px solid rgba(255, 255, 255, 0.28);
          color: #f5f5f7;
          font-size: 11.5px;
          font-weight: 700;
          text-decoration: none;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          transition: background 0.15s ease;
        }
        .ms-channel-ext-link:hover {
          background: rgba(0, 113, 227, 0.88);
        }
        .ms-channel-videos {
          display: flex;
          flex-direction: column;
          gap: 6px;
          width: 100%;
          box-sizing: border-box;
          padding: 0;
        }

        .ms-program-card {
          width: 100%;
          text-align: left;
          background: rgba(255, 255, 255, 0.76);
          border: 1px solid rgba(0, 0, 0, 0.06);
          border-radius: 18px;
          padding: 10px;
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 12px;
          transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.18s ease, box-shadow 0.18s ease, background 0.18s ease;
          box-sizing: border-box;
        }
        .ms-program-card:hover {
          background: #ffffff;
          border-color: rgba(0, 113, 227, 0.32);
          box-shadow: 0 6px 18px -6px rgba(0, 0, 0, 0.08);
          transform: translateY(-1px);
        }
        .ms-program-card.past { opacity: 0.62; }
        .ms-program-card.active {
          background: rgba(0, 113, 227, 0.06);
          border: 1.5px solid #0071e3;
          box-shadow: 0 8px 22px -8px rgba(0, 113, 227, 0.24);
        }
        .ms-schedule-footer-btns {
          display: flex;
          flex-direction: column;
          gap: 8px;
          padding-top: 4px;
        }
        .ms-program-thumb-wrap {
          position: relative;
          width: 240px;
          height: 135px;
          border-radius: 14px;
          overflow: hidden;
          flex-shrink: 0;
          background: #1d1d1f;
          border: 1px solid rgba(0, 0, 0, 0.1);
          transition: transform 0.22s ease, box-shadow 0.22s ease, border-color 0.22s ease;
        }
        .ms-program-thumb-wrap.ring-live {
          border-color: #0071e3;
          animation: msCapsuleRingPulse 2.2s ease-in-out infinite;
        }
        @keyframes msCapsuleRingPulse {
          0%, 100% {
            box-shadow: 0 0 0 2px #0071e3, 0 0 12px rgba(0, 113, 227, 0.28);
          }
          50% {
            box-shadow: 0 0 0 3px #0071e3, 0 0 18px rgba(0, 113, 227, 0.45);
          }
        }
        .ms-program-thumb-wrap img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
          transition: transform 0.25s ease;
        }
        .ms-program-card:hover .ms-program-thumb-wrap {
          transform: scale(1.03);
        }
        .ms-program-card:hover .ms-program-thumb-wrap img {
          transform: scale(1.06);
        }
        .ms-program-thumb-wrap.previewing {
          border-color: #0071e3;
          box-shadow: 0 0 0 2px rgba(0, 113, 227, 0.35);
        }
        .ms-program-preview-media {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          border: 0;
          object-fit: cover;
          pointer-events: none;
          transform: scale(1.38);
          transform-origin: center;
          z-index: 2;
        }
        .ms-program-thumb-center {
          position: absolute;
          inset: 0;
          background: rgba(0, 0, 0, 0.08);
          display: flex;
          align-items: center;
          justify-content: center;
          pointer-events: none;
          z-index: 3;
        }
        .ms-program-live-indicator {
          width: 24px;
          height: 24px;
          border-radius: 999px;
          background: rgba(29, 29, 31, 0.62);
          backdrop-filter: blur(6px);
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .ms-program-live-dot {
          width: 8.5px;
          height: 8.5px;
          border-radius: 999px;
          background: #2997ff;
          box-shadow: 0 0 8px rgba(41, 151, 255, 0.9);
        }
        .ms-program-mono {
          font-variant-numeric: tabular-nums;
          font-weight: 650;
          letter-spacing: 0.01em;
        }
        .ms-program-info {
          min-width: 0;
          flex: 1;
          display: flex;
          flex-direction: column;
          gap: 3px;
        }
        .ms-program-status-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 6px;
        }
        .ms-program-badge {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          font-size: 11px;
          font-weight: 600;
          color: #86868b;
        }
        .ms-program-badge.live {
          color: #0071e3;
          font-weight: 650;
        }
        .ms-program-card-actions {
          display: inline-flex;
          align-items: center;
          gap: 10px;
          flex-shrink: 0;
        }
        .ms-program-swap-btn {
          height: 28px;
          padding: 0 10px;
          border-radius: 999px;
          border: 1px solid rgba(0, 113, 227, 0.16);
          background: rgba(0, 113, 227, 0.08);
          color: #0071e3;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 4px;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
          flex-shrink: 0;
          transition: 0.16s ease;
          white-space: nowrap;
        }
        .ms-program-swap-btn:hover {
          background: rgba(0, 113, 227, 0.18);
          border-color: rgba(0, 113, 227, 0.38);
          color: #0058b0;
        }
        .ms-program-swap-btn:disabled {
          opacity: 0.6;
          cursor: wait;
        }
        .ms-program-remove-btn {
          width: 28px;
          height: 28px;
          margin-left: 2px;
          border-radius: 999px;
          border: 1px solid rgba(0, 0, 0, 0.06);
          background: rgba(118, 118, 128, 0.08);
          color: #86868b;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          padding: 0;
          flex-shrink: 0;
          transition: 0.16s ease;
        }
        .ms-program-remove-btn:hover {
          background: rgba(255, 59, 48, 0.12);
          border-color: rgba(255, 59, 48, 0.25);
          color: #d70015;
        }
        .ms-program-info h4 {
          margin: 0;
          font-size: 12.8px;
          font-weight: 650;
          letter-spacing: -0.015em;
          color: #1d1d1f;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
          line-height: 1.28;
        }
        .ms-program-meta-line {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          gap: 2px;
          font-size: 11px;
          min-width: 0;
        }
        .ms-program-stats {
          color: rgba(245, 245, 247, 0.78);
          font-size: 10.8px;
          font-weight: 560;
          line-height: 1.25;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          max-width: 100%;
        }
        .ms-program-origin {
          font-weight: 650;
          color: #0071e3;
          flex-shrink: 0;
        }
        .ms-program-dot {
          color: #a1a1a6;
          flex-shrink: 0;
        }
        .ms-program-topic {
          color: #6e6e73;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          min-width: 0;
        }

        .ms-playing-eq {
          display: inline-flex;
          gap: 2px;
          align-items: flex-end;
          height: 12px;
          flex-shrink: 0;
        }
        .eq-bar {
          width: 2.5px;
          background: #0071e3;
          border-radius: 2px;
          animation: eq 0.65s infinite alternate ease-in-out;
        }
        .eq-bar:nth-child(1) { height: 5px; animation-delay: 0s; }
        .eq-bar:nth-child(2) { height: 12px; animation-delay: 0.15s; }
        .eq-bar:nth-child(3) { height: 8px; animation-delay: 0.3s; }
        @keyframes eq { 0% { height: 4px; } 100% { height: 12px; } }

        .ms-block-add {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          border: 1px solid rgba(0, 113, 227, 0.22);
          background: rgba(0, 113, 227, 0.08);
          padding: 9px 14px;
          border-radius: 999px;
          color: #0071e3;
          font-size: 12.2px;
          font-weight: 650;
          text-align: center;
          cursor: pointer;
          transition: background 0.16s ease, border-color 0.16s ease;
        }
        .ms-block-add:hover { background: rgba(0, 113, 227, 0.14); border-color: rgba(0, 113, 227, 0.4); }

        /* --- Adaptación tablet y celular (< 1024px y < 640px) --- */
        @media (max-width: 1024px) {
          .ms-topnav {
            padding: 10px 16px;
            flex-wrap: wrap;
            gap: 10px;
          }
          .ms-divider,
          .ms-breadcrumb {
            display: none;
          }
          .ms-nav-scroller {
            order: 3;
            width: 100%;
            gap: 16px;
            padding-top: 6px;
            border-top: 1px solid #f1f5f9;
          }
          .ms-main {
            flex-direction: column;
            padding: 12px 16px 8px;
            gap: 14px;
          }
          .ms-player-section,
          .ms-schedule-rail {
            width: 100%;
          }
          .ms-timeline-track {
            max-height: none;
          }
          .ms-smartbar-slot {
            position: relative;
            bottom: 0;
          }
          .ms-mobile-tabs {
            display: grid;
            grid-template-columns: repeat(2, 1fr);
            gap: 6px;
            background: #e2e8f0;
            padding: 4px;
            border-radius: 14px;
          }
          .ms-mobile-tab {
            border: none;
            background: transparent;
            color: #475569;
            font-size: 12px;
            font-weight: 700;
            padding: 9px 6px;
            border-radius: 10px;
            cursor: pointer;
            white-space: nowrap;
          }
          .ms-mobile-tab.active {
            background: #ffffff;
            color: #1d4ed8;
            box-shadow: 0 2px 6px rgba(15, 23, 42, 0.08);
          }
          .ms-bottom-section {
            padding: 4px 0 24px;
            gap: 10px;
          }
          .ms-channel-group {
            border-radius: 0;
            border-left: none;
            border-right: none;
          }
          .ms-channel-videos {
            padding: 0 2px;
          }
          .mobile-hide {
            display: none !important;
          }
          .mobile-show {
            display: flex !important;
            flex-direction: column;
          }
        }

        @media (max-width: 640px) {
          .ms-stage-box {
            border-radius: 16px;
          }
          .ms-stage-caption {
            top: 12px;
            left: 14px;
            right: 14px;
            max-width: 92%;
          }
          .ms-stage-topic {
            font-size: 15px;
          }
          .ms-stage-sub {
            font-size: 11px;
          }
          .ms-schedule-panel {
            padding: 0;
          }
          .ms-schedule-panel.is-list-grid .ms-program-list {
            gap: 2px;
          }
          .ms-schedule-panel.is-list-grid .ms-program-card {
            flex-direction: row;
            align-items: flex-start;
            padding: 7px 6px;
            gap: 11px;
            border-radius: 10px;
            background: transparent;
            border: none;
            box-shadow: none;
          }
          .ms-schedule-panel.is-list-grid .ms-program-card.active {
            background: rgba(10, 132, 255, 0.16);
            border: 1px solid rgba(100, 210, 255, 0.35);
          }
          .ms-schedule-panel.is-list-grid .ms-program-thumb-wrap {
            width: 44vw;
            max-width: 176px;
            min-width: 156px;
            height: auto;
            aspect-ratio: 16 / 9;
            border-radius: 10px;
            border: none;
          }
          .ms-schedule-panel.is-list-grid .ms-program-info {
            padding: 1px 0 0;
            min-width: 0;
            gap: 4px;
          }
          .ms-schedule-panel.is-cinema-grid .ms-program-card {
            flex-direction: column;
            align-items: stretch;
            padding: 0;
            gap: 0;
            border-radius: 14px;
            overflow: hidden;
          }
          .ms-schedule-panel.is-cinema-grid .ms-program-thumb-wrap {
            width: 100%;
            height: auto;
            aspect-ratio: 16 / 9;
            border-radius: 0;
            border: none;
          }
          .ms-schedule-panel.is-cinema-grid .ms-program-info {
            padding: 10px 12px 12px;
            width: 100%;
            box-sizing: border-box;
          }
          .ms-program-info h4 {
            font-size: 14px;
            line-height: 1.28;
          }
        }
        /* Vista Lista limpia sin cajas y Vista Cine en escritorio */
        @media (min-width: 641px) {
          .ms-schedule-panel.is-list-grid .ms-program-list {
            gap: 4px;
          }
          .ms-schedule-panel.is-list-grid .ms-program-card {
            background: transparent;
            border: none;
            border-radius: 12px;
            padding: 8px 8px;
            gap: 14px;
            align-items: flex-start;
          }
          .ms-schedule-panel.is-list-grid .ms-program-card:hover {
            background: rgba(255, 255, 255, 0.08);
          }
          .ms-schedule-panel.is-list-grid .ms-program-card.active {
            background: rgba(10, 132, 255, 0.18);
            border: 1px solid rgba(100, 210, 255, 0.4);
          }
          .ms-schedule-panel.is-list-grid .ms-program-thumb-wrap {
            width: 240px;
            height: 135px;
            border-radius: 12px;
            border: none;
          }
          .ms-schedule-panel.is-cinema-grid .ms-program-list {
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
            gap: 14px;
          }
          .ms-schedule-panel.is-cinema-grid .ms-program-card {
            flex-direction: column;
            align-items: stretch;
            padding: 0;
            gap: 0;
            border-radius: 16px;
            overflow: hidden;
          }
          .ms-schedule-panel.is-cinema-grid .ms-program-thumb-wrap {
            width: 100%;
            height: auto;
            aspect-ratio: 16 / 9;
            border-radius: 0;
            border: none;
          }
          .ms-schedule-panel.is-cinema-grid .ms-program-info {
            padding: 11px 13px 13px;
            width: 100%;
            box-sizing: border-box;
          }
        }

        /* =====================================================================
           APPLE GLASS DARK FROSTED SKIN (Unificado con MiTV / YOU MUSIC / Reels)
           GPU-friendly: blur(22px) + contain: strict en fondo, blur(14px) solo
           en contenedores superiores, CERO backdrop-filter en filas de grilla.
           ===================================================================== */
        .ms-container {
          position: relative;
          background-color: #14161a;
          color: #f5f5f7;
          isolation: isolate;
          overflow-x: clip;
        }
        .ms-ambient-bg {
          position: fixed;
          inset: -24px;
          z-index: 0;
          background-color: #1c1e24;
          background-image:
            radial-gradient(ellipse 42% 46% at 24% 20%, rgba(214, 224, 238, 0.48) 0%, transparent 62%),
            radial-gradient(ellipse 44% 46% at 76% 32%, rgba(92, 134, 184, 0.44) 0%, transparent 64%),
            radial-gradient(ellipse 50% 42% at 50% 88%, rgba(164, 174, 188, 0.38) 0%, transparent 65%),
            linear-gradient(155deg, #161920 0%, #232a36 48%, #15181e 100%);
          background-size: cover;
          background-position: center;
          filter: blur(22px) brightness(0.74);
          transform: scale(1.06) translateZ(0);
          contain: strict;
          pointer-events: none;
          transition: background-image 0.45s ease;
        }
        .ms-ambient-veil {
          position: fixed;
          inset: 0;
          z-index: 0;
          background: linear-gradient(
            180deg,
            rgba(18, 20, 24, 0.40) 0%,
            rgba(22, 24, 28, 0.28) 48%,
            rgba(14, 16, 20, 0.52) 100%
          );
          pointer-events: none;
        }
        .ms-hero-shell,
        .ms-main,
        .ms-bottom-section {
          position: relative;
          z-index: 1;
        }
        .ms-main {
          z-index: 20;
        }
        .ms-hero-shell {
          z-index: 40;
        }
        .ms-follow-invite-banner {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          flex-wrap: wrap;
          margin-bottom: 10px;
          padding: 10px 16px;
          border-radius: 16px;
          background: rgba(10, 132, 255, 0.22);
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
          border: 1px solid rgba(100, 210, 255, 0.45);
          color: #ffffff;
          font-size: 13px;
        }
        .ms-follow-invite-banner span {
          display: inline-flex;
          align-items: center;
          gap: 7px;
        }
        .ms-topnav {
          z-index: 70;
          background: rgba(24, 26, 30, 0.44);
          backdrop-filter: saturate(180%) blur(20px);
          -webkit-backdrop-filter: saturate(180%) blur(20px);
          border-bottom: 1px solid rgba(255, 255, 255, 0.14);
        }
        .ms-divider {
          background: rgba(255, 255, 255, 0.18);
        }
        .ms-breadcrumb-root {
          color: #ffffff;
        }
        .ms-dot {
          color: #64d2ff;
        }
        .ms-breadcrumb-current {
          color: rgba(245, 245, 247, 0.72);
        }
        .ms-nav-btn {
          color: rgba(245, 245, 247, 0.78);
        }
        .ms-nav-btn:hover {
          color: #ffffff;
        }
        .ms-nav-btn.active {
          color: #64d2ff;
          border-bottom-color: #64d2ff;
        }
        .ms-nav-pill {
          background: rgba(10, 132, 255, 0.22);
          border: 1px solid rgba(100, 210, 255, 0.36);
          color: #ffffff;
        }
        .ms-nav-pill:hover {
          background: rgba(10, 132, 255, 0.38);
        }

        /* Tarjetas principales Apple Glass (solo contenedores de primer nivel) */
        .ms-hero-card,
        .ms-now-playing-header {
          background: linear-gradient(
            155deg,
            rgba(255, 255, 255, 0.15) 0%,
            rgba(255, 255, 255, 0.09) 100%
          );
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
          border: 1px solid rgba(255, 255, 255, 0.22);
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.24),
            0 12px 32px rgba(0, 0, 0, 0.26);
          color: #f5f5f7;
        }
        .ms-schedule-panel {
          background: transparent;
          backdrop-filter: none;
          -webkit-backdrop-filter: none;
          border: none;
          box-shadow: none;
          padding: 0;
          color: #f5f5f7;
        }
        .ms-hero-avatar-btn,
        .ms-hero-avatar-readonly,
        .ms-np-avatar-btn,
        .ms-channel-avatar,
        .ms-signal-avatar-btn,
        .ms-signal-avatar-readonly {
          border-color: rgba(255, 255, 255, 0.35);
          box-shadow: 0 4px 16px rgba(0, 0, 0, 0.35);
        }
        .ms-signal-avatar-empty {
          background: rgba(255, 255, 255, 0.14);
          color: rgba(245, 245, 247, 0.8);
        }
        .ms-hero-title,
        .ms-hero-stat-num,
        .ms-np-title,
        .ms-rail-head h3,
        .ms-schedule-title-group h3,
        .ms-schedule-count-pill strong,
        .ms-channel-name,
        .ms-program-info h4,
        .ms-rv-body strong {
          color: #ffffff;
        }
        .ms-hero-sub,
        .ms-np-sub,
        .ms-channel-latest-tag,
        .ms-program-badge,
        .ms-program-topic,
        .ms-rv-body span,
        .ms-media-empty,
        .ms-media-subhead,
        .ms-media-row-meta span,
        .ms-filter-empty p {
          color: rgba(245, 245, 247, 0.72);
        }
        .ms-np-channel-link {
          color: rgba(245, 245, 247, 0.9);
        }
        .ms-np-channel-link:hover,
        .ms-channel-open-btn:hover .ms-channel-name {
          color: #64d2ff;
        }
        .ms-np-sep,
        .ms-program-dot {
          color: rgba(245, 245, 247, 0.42);
        }
        .ms-np-yt-link {
          color: #ff8a80;
        }
        .ms-sync-tag,
        .ms-program-badge.live,
        .ms-program-origin,
        .ms-rv-badge {
          color: #64d2ff;
        }
        .ms-new-blue-dot,
        .eq-bar {
          background: #64d2ff;
        }

        /* Botones y pastillas translúcidas */
        .ms-hero-pill-btn,
        .ms-np-pill,
        .ms-link-pill,
        .ms-add-pill,
        .ms-rv-manage-btn {
          background: rgba(255, 255, 255, 0.12);
          border: 1px solid rgba(255, 255, 255, 0.22);
          color: #f5f5f7;
        }
        .ms-hero-pill-btn:hover,
        .ms-np-pill:hover,
        .ms-link-pill:hover,
        .ms-add-pill:hover,
        .ms-rv-manage-btn:hover {
          background: rgba(255, 255, 255, 0.22);
          border-color: rgba(255, 255, 255, 0.36);
          color: #ffffff;
          box-shadow: none;
        }
        .ms-hero-pill-btn.active-follow {
          background: rgba(48, 209, 88, 0.22);
          border-color: rgba(48, 209, 88, 0.48);
          color: #8ce99a;
        }
        .ms-hero-sub-cta-row {
          margin-top: 6px;
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .ms-hero-subscribe-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 6px 14px;
          border-radius: 999px;
          border: 1px solid rgba(100, 210, 255, 0.55);
          background: #0071e3;
          color: #ffffff;
          font-size: 12.2px;
          font-weight: 700;
          cursor: pointer;
          box-shadow: 0 4px 14px rgba(0, 113, 227, 0.34);
          transition: background 0.15s ease, border-color 0.15s ease;
        }
        .ms-hero-subscribe-btn:hover {
          background: #0a84ff;
        }
        .ms-hero-subscribe-btn.subscribed {
          background: rgba(48, 209, 88, 0.22);
          border-color: rgba(48, 209, 88, 0.55);
          color: #d7ffe1;
          box-shadow: none;
        }
        .ms-hero-icon-reveal {
          gap: 0 !important;
          padding: 7px 10px !important;
          transition: padding 0.18s ease, background 0.15s ease, border-color 0.15s ease;
        }
        .ms-hero-icon-reveal .ms-hero-reveal-label {
          display: inline-block;
          max-width: 0;
          opacity: 0;
          margin-left: 0;
          overflow: hidden;
          white-space: nowrap;
          transition: max-width 0.2s ease, opacity 0.16s ease, margin-left 0.18s ease;
        }
        .ms-hero-icon-reveal:hover,
        .ms-hero-icon-reveal:focus-visible {
          padding: 7px 13px !important;
        }
        .ms-hero-icon-reveal:hover .ms-hero-reveal-label,
        .ms-hero-icon-reveal:focus-visible .ms-hero-reveal-label {
          max-width: 185px;
          opacity: 1;
          margin-left: 6px;
        }
        .ms-np-pill.liked {
          background: rgba(255, 55, 95, 0.24);
          border-color: rgba(255, 100, 130, 0.5);
          color: #ff9eb5;
        }
        .ms-np-pill.following {
          background: rgba(10, 132, 255, 0.26);
          border-color: rgba(100, 210, 255, 0.48);
          color: #d9f3ff;
        }
        .ms-continuous-pill {
          background: rgba(255, 255, 255, 0.10);
          border-color: rgba(255, 255, 255, 0.18);
          color: rgba(245, 245, 247, 0.78);
        }
        .ms-continuous-pill.on {
          background: rgba(10, 132, 255, 0.26);
          border-color: rgba(100, 210, 255, 0.46);
          color: #64d2ff;
        }
        .ms-event-phase-pill.live {
          background: rgba(255, 69, 58, 0.24);
          color: #ff9f99;
        }
        .ms-event-phase-pill.upcoming {
          background: rgba(255, 159, 10, 0.24);
          color: #ffd180;
        }
        .ms-event-phase-pill.archive {
          background: rgba(255, 255, 255, 0.14);
          color: rgba(245, 245, 247, 0.85);
        }

        /* Dropdown "Cambiar señal" */
        .ms-hero-switcher-menu {
          background: rgba(20, 22, 28, 0.94);
          backdrop-filter: blur(24px) saturate(180%);
          -webkit-backdrop-filter: blur(24px) saturate(180%);
          border: 1px solid rgba(255, 255, 255, 0.22);
          box-shadow: 0 18px 42px rgba(0, 0, 0, 0.5);
        }
        .ms-hero-switcher-item {
          color: #f5f5f7;
        }
        .ms-hero-switcher-item:hover,
        .ms-hero-switcher-item.current {
          background: rgba(10, 132, 255, 0.26);
          color: #ffffff;
        }

        /* Reproductor y SmartBar (Apple Glass alto contraste, igual que MiTV) */
        .ms-stage-box {
          box-shadow:
            0 0 0 1px rgba(255, 255, 255, 0.18),
            0 24px 54px -18px rgba(0, 0, 0, 0.55);
        }
        .ms-smartbar-slot .bv-root {
          background: rgba(20, 22, 28, 0.78) !important;
          backdrop-filter: blur(16px) !important;
          -webkit-backdrop-filter: blur(16px) !important;
          border: 1px solid rgba(255, 255, 255, 0.24) !important;
          color: #f5f5f7 !important;
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.24),
            0 12px 32px rgba(0, 0, 0, 0.36) !important;
        }
        .ms-smartbar-slot .bv-compact-btn,
        .ms-smartbar-slot .bv-more-btn,
        .ms-smartbar-slot .bv-native-ctrl-btn,
        .ms-smartbar-slot .bv-step-btn,
        .ms-smartbar-slot .bv-icon-btn,
        .ms-smartbar-slot .bv-moment-chip,
        .ms-smartbar-slot .bv-saved-toggle-btn,
        .ms-smartbar-slot .bv-save-moment-btn,
        .ms-smartbar-slot .bv-follow-btn {
          background: rgba(255, 255, 255, 0.14) !important;
          border: 1px solid rgba(255, 255, 255, 0.24) !important;
          color: #f5f5f7 !important;
        }
        .ms-smartbar-slot .bv-compact-btn:hover,
        .ms-smartbar-slot .bv-more-btn:hover,
        .ms-smartbar-slot .bv-native-ctrl-btn:hover,
        .ms-smartbar-slot .bv-step-btn:hover:not(:disabled),
        .ms-smartbar-slot .bv-icon-btn:hover,
        .ms-smartbar-slot .bv-moment-chip:hover,
        .ms-smartbar-slot .bv-saved-toggle-btn:hover,
        .ms-smartbar-slot .bv-save-moment-btn:hover,
        .ms-smartbar-slot .bv-follow-btn:hover {
          background: rgba(255, 255, 255, 0.24) !important;
          border-color: rgba(255, 255, 255, 0.44) !important;
          color: #ffffff !important;
        }
        .ms-smartbar-slot .bv-compact-btn.active,
        .ms-smartbar-slot .bv-more-btn.active,
        .ms-smartbar-slot .bv-saved-toggle-btn.open {
          background: rgba(255, 255, 255, 0.94) !important;
          border-color: #ffffff !important;
          color: #1d1d1f !important;
        }
        .ms-smartbar-slot .bv-compact-btn.accent {
          background: rgba(10, 132, 255, 0.28) !important;
          border-color: rgba(100, 210, 255, 0.5) !important;
          color: #d9f3ff !important;
        }
        .ms-smartbar-slot .bv-compact-btn.accent:hover {
          background: rgba(10, 132, 255, 0.42) !important;
        }
        .ms-smartbar-slot .bv-compact-btn.primary {
          background: #0071e3 !important;
          border-color: rgba(255, 255, 255, 0.28) !important;
          color: #ffffff !important;
        }
        .ms-smartbar-slot .bv-native-scrub-row {
          border-bottom-color: rgba(255, 255, 255, 0.16) !important;
        }
        .ms-smartbar-slot .bv-mono-time,
        .ms-smartbar-slot .bv-tl-time,
        .ms-smartbar-slot .bv-signal-line strong,
        .ms-smartbar-slot .bv-saved-meta strong,
        .ms-smartbar-slot .bv-saved-drawer-head {
          color: #ffffff !important;
        }
        .ms-smartbar-slot .bv-mono-time.muted,
        .ms-smartbar-slot .bv-signal-sub,
        .ms-smartbar-slot .bv-saved-meta span,
        .ms-smartbar-slot .bv-saved-drawer-sub,
        .ms-smartbar-slot .bv-saved-empty,
        .ms-smartbar-slot .bv-share-head,
        .ms-smartbar-slot .bv-share-origin {
          color: rgba(245, 245, 247, 0.78) !important;
        }
        .ms-smartbar-slot .bv-share-menu,
        .ms-smartbar-slot .bv-saved-drawer {
          background: rgba(20, 22, 28, 0.94) !important;
          backdrop-filter: blur(24px) saturate(180%) !important;
          -webkit-backdrop-filter: blur(24px) saturate(180%) !important;
          border: 1px solid rgba(255, 255, 255, 0.24) !important;
          box-shadow: 0 18px 40px rgba(0, 0, 0, 0.48) !important;
          color: #f5f5f7 !important;
        }
        .ms-smartbar-slot .bv-more-item,
        .ms-smartbar-slot .bv-share-item {
          color: #f5f5f7 !important;
        }
        .ms-smartbar-slot .bv-more-item:hover,
        .ms-smartbar-slot .bv-share-item:hover {
          background: rgba(255, 255, 255, 0.14) !important;
          color: #64d2ff !important;
        }
        .ms-smartbar-slot .bv-share-divider {
          background: rgba(255, 255, 255, 0.14) !important;
        }
        .ms-smartbar-slot .bv-saved-item {
          background: rgba(255, 255, 255, 0.1) !important;
          border-color: rgba(255, 255, 255, 0.18) !important;
        }
        .ms-smartbar-slot .bv-signal-hairline {
          background: rgba(255, 255, 255, 0.18) !important;
        }

        /* Grilla derecha (SIN backdrop-filter en filas individuales) */
        .ms-rail-head,
        .ms-schedule-header,
        .ms-signal-profile-card {
          border-bottom-color: rgba(255, 255, 255, 0.12);
        }
        .ms-pulse-filter {
          background: rgba(0, 0, 0, 0.28);
          border: 1px solid rgba(255, 255, 255, 0.12);
        }
        .ms-pulse-tab {
          color: rgba(245, 245, 247, 0.74);
        }
        .ms-pulse-tab.active {
          background: rgba(255, 255, 255, 0.18);
          color: #ffffff;
          box-shadow: none;
        }
        .ms-url-bar {
          background: rgba(0, 0, 0, 0.28);
          border: 1px solid rgba(255, 255, 255, 0.16);
        }
        .ms-url-bar:focus-within {
          background: rgba(0, 0, 0, 0.42);
          border-color: rgba(100, 210, 255, 0.55);
          box-shadow: 0 0 0 3px rgba(10, 132, 255, 0.22);
        }
        .ms-url-icon {
          color: rgba(245, 245, 247, 0.58);
        }
        .ms-url-input {
          color: #ffffff;
        }
        .ms-url-input::placeholder {
          color: rgba(245, 245, 247, 0.52);
        }
        .ms-schedule-count-pill {
          background: rgba(255, 255, 255, 0.12);
          border-color: rgba(255, 255, 255, 0.16);
          color: rgba(245, 245, 247, 0.78);
        }
        .ms-channel-group {
          background: rgba(12, 15, 22, 0.62);
          border: 1px solid rgba(255, 255, 255, 0.14);
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
        }
        .ms-channel-banner {
          background: rgba(255, 255, 255, 0.06);
          border-bottom-color: rgba(255, 255, 255, 0.1);
        }
        .ms-channel-banner:not(.has-img) .ms-channel-ext-link {
          background: rgba(255, 255, 255, 0.14);
          border-color: rgba(255, 255, 255, 0.2);
          color: #f5f5f7;
        }
        .ms-channel-more-btn {
          background: rgba(10, 132, 255, 0.22);
          color: #64d2ff;
        }
        .ms-channel-more-btn:hover {
          background: rgba(10, 132, 255, 0.36);
        }
        .ms-channel-live-pill {
          background: rgba(255, 69, 58, 0.22);
          color: #ff9f99;
        }
        .ms-program-card {
          background: rgba(255, 255, 255, 0.08);
          border: 1px solid rgba(255, 255, 255, 0.12);
        }
        .ms-program-card:hover {
          background: rgba(255, 255, 255, 0.15);
          border-color: rgba(100, 210, 255, 0.45);
          box-shadow: none;
        }
        .ms-program-card.active {
          background: rgba(10, 132, 255, 0.24);
          border: 1.5px solid #64d2ff;
          box-shadow: 0 6px 20px -8px rgba(10, 132, 255, 0.45);
        }
        .ms-live-card {
          border-color: rgba(255, 69, 58, 0.42) !important;
          background: rgba(255, 69, 58, 0.14) !important;
        }
        .ms-program-badge.live-red {
          color: #ff9f99;
        }
        .ms-program-thumb-wrap {
          border-color: rgba(255, 255, 255, 0.2);
        }
        .ms-program-remove-btn,
        .ms-ch-ctrl-btn,
        .ms-signal-name-edit-btn {
          background: rgba(255, 255, 255, 0.10);
          border-color: rgba(255, 255, 255, 0.16);
          color: rgba(245, 245, 247, 0.8);
        }
        .ms-ch-ctrl-btn:hover:not(:disabled),
        .ms-signal-name-edit-btn:hover {
          background: rgba(255, 255, 255, 0.22);
          color: #64d2ff;
          border-color: rgba(100, 210, 255, 0.4);
        }
        .ms-signal-name-input {
          background: rgba(0, 0, 0, 0.42);
          color: #ffffff;
          border-color: rgba(100, 210, 255, 0.55);
        }
        .ms-signal-name-action.cancel {
          background: rgba(255, 255, 255, 0.16);
          color: #ffffff;
        }
        .ms-block-add {
          background: rgba(10, 132, 255, 0.20);
          border-color: rgba(100, 210, 255, 0.42);
          color: #d9f3ff;
        }
        .ms-block-add:hover {
          background: rgba(10, 132, 255, 0.34);
          border-color: rgba(100, 210, 255, 0.65);
          color: #ffffff;
        }
        .ms-media-drawer {
          background: rgba(18, 22, 30, 0.46);
          border-color: rgba(255, 255, 255, 0.14);
        }
        .ms-media-drawer-toggle {
          color: #f5f5f7;
        }
        .ms-media-drawer-toggle:hover {
          background: rgba(255, 255, 255, 0.06);
        }
        .ms-media-drawer-body {
          border-top-color: rgba(255, 255, 255, 0.1);
        }
        .ms-media-count-badge {
          background: rgba(10, 132, 255, 0.24);
          color: #64d2ff;
        }
        .ms-media-row {
          background: rgba(255, 255, 255, 0.08);
          border-color: rgba(255, 255, 255, 0.12);
          color: #f5f5f7;
        }
        .ms-media-row.playing {
          background: rgba(10, 132, 255, 0.22);
          border-color: rgba(100, 210, 255, 0.42);
        }
        .ms-media-row.link:hover {
          background: rgba(255, 255, 255, 0.15);
          border-color: rgba(100, 210, 255, 0.4);
        }
        .ms-media-manage-btn {
          background: rgba(10, 132, 255, 0.18);
          border-color: rgba(100, 210, 255, 0.38);
          color: #d9f3ff;
        }
        .ms-redviva-guest-card {
          background: linear-gradient(135deg, rgba(10, 132, 255, 0.22) 0%, rgba(255, 255, 255, 0.08) 100%);
          border-color: rgba(100, 210, 255, 0.36);
        }
        .ms-rv-score {
          background: rgba(255, 255, 255, 0.16);
          color: #ffffff;
        }
        .ms-filter-empty {
          background: rgba(255, 255, 255, 0.08);
          border-color: rgba(255, 255, 255, 0.14);
        }
        @media (max-width: 1024px) {
          .ms-nav-scroller {
            border-top-color: rgba(255, 255, 255, 0.12);
          }
          .ms-mobile-tabs {
            background: rgba(255, 255, 255, 0.12);
            border: 1px solid rgba(255, 255, 255, 0.16);
          }
          .ms-mobile-tab {
            color: rgba(245, 245, 247, 0.78);
          }
          .ms-mobile-tab.active {
            background: rgba(10, 132, 255, 0.34);
            color: #ffffff;
            box-shadow: none;
          }
        }

        /* --- Tarjeta unificada del reproductor (Video + Botonera + SmartBar como en MiTV) --- */
        .ms-player-card {
          position: relative;
          display: flex;
          flex-direction: column;
          border-radius: 22px;
          background: linear-gradient(
            155deg,
            rgba(255, 255, 255, 0.15) 0%,
            rgba(255, 255, 255, 0.09) 100%
          );
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
          border: 1px solid rgba(255, 255, 255, 0.22);
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.24),
            0 16px 38px rgba(0, 0, 0, 0.34);
          overflow: visible;
        }
        .ms-player-card .ms-stage-box {
          border-radius: 21px 21px 0 0;
          box-shadow: none;
        }
        .ms-player-card.is-expanded {
          position: fixed !important;
          inset: 0 !important;
          width: 100vw !important;
          height: 100vh !important;
          z-index: 99999 !important;
          border-radius: 0 !important;
          border: none !important;
          background: #06080c !important;
          backdrop-filter: none !important;
          -webkit-backdrop-filter: none !important;
          box-shadow: none !important;
        }
        .ms-player-card.is-expanded .ms-stage-box {
          flex: 1;
          width: 100%;
          height: 100%;
          min-height: 0;
          aspect-ratio: auto;
          border-radius: 0;
        }
        .ms-player-card.is-expanded .yapp-pcd-root,
        .ms-player-card.is-expanded .ms-mitv-info-bar,
        .ms-player-card.is-expanded .ms-smartbar-slot {
          display: none !important;
        }
        .ms-player-card .ms-smartbar-slot {
          padding: 0 14px 14px;
        }
        .ms-player-card .ms-smartbar-slot .bv-root {
          background: rgba(255, 255, 255, 0.1) !important;
          backdrop-filter: none !important;
          -webkit-backdrop-filter: none !important;
          border: 1px solid rgba(255, 255, 255, 0.2) !important;
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.22),
            0 8px 24px rgba(0, 0, 0, 0.18) !important;
          color: #f5f5f7 !important;
        }
        .ms-live-air-pill {
          position: absolute;
          top: 10px;
          left: 12px;
          z-index: 3;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 3px 9px;
          border-radius: 999px;
          background: rgba(10, 14, 22, 0.72);
          border: 1px solid rgba(100, 210, 255, 0.5);
          backdrop-filter: blur(10px);
          -webkit-backdrop-filter: blur(10px);
          color: #e0f2fe;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.08em;
          pointer-events: none;
        }
        .ms-live-air-dot {
          width: 6px;
          height: 6px;
          border-radius: 999px;
          background: #38bdf8;
          box-shadow: 0 0 8px #38bdf8;
        }
        .ms-hero-card {
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.28),
            0 14px 36px rgba(0, 0, 0, 0.34) !important;
        }
        .ms-hero-avatar-btn,
        .ms-hero-avatar-readonly {
          box-shadow:
            0 0 0 2.5px rgba(100, 210, 255, 0.82),
            0 6px 18px rgba(0, 113, 227, 0.42) !important;
        }
        /* Portada movida a Mi Perfil (/perfil): Mi Señal queda 100% enfocada en ver TV + programación + repetidoras */
        .ms-hero-shell {
          display: none !important;
        }
        .ms-atlas-drawer {
          margin-bottom: 10px;
          border-radius: 14px;
          background: rgba(16, 20, 30, 0.74);
          border: 1px solid rgba(100, 210, 255, 0.24);
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
          overflow: hidden;
        }
        .ms-atlas-drawer-btn {
          width: 100%;
          border: 0;
          background: transparent;
          color: #ffffff;
          padding: 9px 12px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          cursor: pointer;
          text-align: left;
        }
        .ms-atlas-drawer-btn:hover {
          background: rgba(255, 255, 255, 0.05);
        }
        .ms-atlas-drawer-left {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          min-width: 0;
        }
        .ms-atlas-drawer-ico {
          width: 24px;
          height: 24px;
          border-radius: 8px;
          background: rgba(0, 113, 227, 0.22);
          border: 1px solid rgba(100, 210, 255, 0.35);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .ms-atlas-drawer-left strong {
          font-size: 13px;
          font-weight: 740;
          color: #ffffff;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ms-atlas-drawer-pill {
          font-size: 10px;
          font-weight: 800;
          padding: 1px 6px;
          border-radius: 999px;
          background: rgba(100, 210, 255, 0.16);
          border: 1px solid rgba(100, 210, 255, 0.42);
          color: #bae6fd;
          flex-shrink: 0;
        }
        .ms-atlas-drawer-body {
          padding: 0 10px 10px;
          border-top: 1px solid rgba(255, 255, 255, 0.1);
        }
        .ms-compact-bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 8px 12px;
          border-radius: 14px;
          background: rgba(16, 20, 30, 0.72);
          border: 1px solid rgba(255, 255, 255, 0.14);
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
          margin-bottom: 10px;
        }
        .ms-compact-left {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          min-width: 0;
          flex: 1;
        }
        .ms-compact-left strong {
          font-size: 13.5px;
          font-weight: 760;
          color: #ffffff;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ms-compact-actions {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          flex-shrink: 0;
        }
        .ms-compact-btn {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 5px 10px;
          border-radius: 999px;
          border: 1px solid rgba(100, 210, 255, 0.42);
          background: rgba(0, 113, 227, 0.24);
          color: #e0f2fe;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
          white-space: nowrap;
        }
        .ms-compact-btn.ghost {
          border-color: rgba(255, 255, 255, 0.2);
          background: rgba(255, 255, 255, 0.08);
          color: rgba(245, 245, 247, 0.9);
        }
        @media (max-width: 768px) {
          .ms-player-card:not(.is-expanded) {
            position: fixed !important;
            top: calc(48px + env(safe-area-inset-top)) !important;
            left: 0 !important;
            right: 0 !important;
            width: 100% !important;
            z-index: 250 !important;
            margin: 0 !important;
            border-radius: 0 0 14px 14px !important;
            border-top: 0 !important;
            border-left: 0 !important;
            border-right: 0 !important;
            background: #0e1118 !important;
            box-shadow: 0 14px 32px rgba(0, 0, 0, 0.82) !important;
          }
          .ms-player-card:not(.is-expanded) .ms-stage-box {
            border-radius: 0 !important;
          }
          .ms-main {
            z-index: 50 !important;
            padding-top: calc(56.25vw + 52px) !important;
            transition: padding-top 0.18s ease;
          }
          .ms-page:has(.yapp-pcd-root.is-open) .ms-main {
            padding-top: calc(56.25vw + 172px) !important;
          }
        }
        @media (max-width: 640px) {
          .ms-player-card .ms-smartbar-slot {
            padding: 0 8px 8px;
          }
        }
        .ms-fs-exit-btn {
          position: fixed !important;
          top: 18px !important;
          right: 18px !important;
          z-index: 2147483647 !important;
          pointer-events: auto !important;
          display: inline-flex !important;
          align-items: center;
          gap: 6px;
          padding: 9px 16px;
          border-radius: 999px;
          border: 1.5px solid rgba(255, 255, 255, 0.55);
          background: rgba(12, 16, 24, 0.9);
          backdrop-filter: blur(18px);
          -webkit-backdrop-filter: blur(18px);
          color: #ffffff;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
          box-shadow: 0 10px 28px rgba(0, 0, 0, 0.72);
        }
        .ms-fs-exit-btn:hover {
          background: rgba(10, 132, 255, 0.88);
        }
        .ms-player-controls-bar {
          position: relative;
          z-index: 30;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          flex-wrap: wrap;
          padding: 12px 16px;
          background: transparent;
          border: none;
          box-shadow: none;
        }
        .ms-pc-meta {
          display: flex;
          align-items: center;
          gap: 8px;
          min-width: 0;
          flex: 1 1 220px;
        }
        .ms-pc-live-pill {
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 0.06em;
          padding: 2px 8px;
          border-radius: 999px;
          background: rgba(10, 132, 255, 0.32);
          border: 1px solid rgba(100, 210, 255, 0.55);
          color: #d9f3ff;
          flex-shrink: 0;
        }
        .ms-pc-pos {
          font-size: 12px;
          font-weight: 550;
          color: rgba(245, 245, 247, 0.8);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ms-pc-controls {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
        }
        .ms-ctrl-btn {
          width: 34px;
          height: 34px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.30);
          background: rgba(255, 255, 255, 0.14);
          color: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: background 0.15s ease, border-color 0.15s ease;
        }
        .ms-ctrl-btn:hover:not(:disabled) {
          background: rgba(255, 255, 255, 0.26);
          border-color: rgba(255, 255, 255, 0.46);
        }
        .ms-ctrl-btn:disabled {
          opacity: 0.38;
          cursor: not-allowed;
        }
        .ms-ctrl-btn.active {
          background: rgba(10, 132, 255, 0.34);
          border-color: rgba(100, 210, 255, 0.65);
        }
        .ms-popover-anchor {
          position: relative;
          display: inline-flex;
        }
        .ms-mitv-info-bar {
          display: flex;
          flex-direction: column;
          gap: 5px;
          padding: 12px 16px 10px;
          background: transparent;
          border-top: none;
        }
        .ms-mitv-top-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
          flex-wrap: nowrap;
        }
        .ms-mitv-social-left {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          min-width: 0;
          flex: 1;
        }
        .ms-mitv-actions-right {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          flex-shrink: 0;
        }
        @media (max-width: 640px) {
          .ms-hero-shell {
            padding-left: 10px !important;
            padding-right: 10px !important;
            padding-bottom: 0 !important;
          }
          .ms-hero-card {
            border-radius: 18px !important;
          }
          .ms-hero-cover {
            height: 76px !important;
            border-radius: 17px 17px 0 0 !important;
          }
          .ms-hero-bar {
            padding: 10px 12px 10px !important;
            gap: 8px !important;
            flex-wrap: nowrap !important;
            align-items: flex-end !important;
            justify-content: space-between !important;
          }
          .ms-hero-left {
            flex: 1 1 auto !important;
            min-width: 0 !important;
            gap: 10px !important;
            align-items: flex-end !important;
          }
          .ms-hero-sub-cta-row {
            margin-top: 4px !important;
          }
          .ms-hero-subscribe-btn {
            height: 26px !important;
            padding: 0 10px !important;
            font-size: 11px !important;
            gap: 4px !important;
            line-height: 1 !important;
          }
          .ms-hero-actions .ms-hero-pill-btn {
            height: 26px !important;
            min-height: 26px !important;
            padding: 0 8px !important;
            display: inline-flex !important;
            align-items: center !important;
            justify-content: center !important;
          }
          .ms-hero-avatar-btn,
          .ms-hero-avatar-readonly {
            width: 44px !important;
            height: 44px !important;
            margin-top: -22px !important;
          }
          .ms-hero-actions {
            width: auto !important;
            flex-shrink: 0 !important;
            display: flex !important;
            flex-wrap: nowrap !important;
            align-items: center !important;
            justify-content: flex-end !important;
            gap: 6px !important;
            overflow: visible !important;
            padding-bottom: 0 !important;
          }
          .ms-hero-actions > * {
            flex-shrink: 0;
          }
          .ms-mitv-info-bar {
            padding: 9px 10px 7px !important;
          }
          .ms-mitv-top-row {
            gap: 6px !important;
          }
          .ms-mitv-social-left {
            gap: 5px !important;
            min-width: 0 !important;
            flex: 1 1 auto !important;
          }
          .ms-mitv-actions-right {
            gap: 4px !important;
            flex-shrink: 0 !important;
          }
          .ms-channel-profile-pill {
            max-width: 132px !important;
            height: 28px !important;
            padding: 0 8px 0 5px !important;
            font-size: 11.5px !important;
          }
          .ms-top-icon-btn {
            height: 28px !important;
            min-width: 28px !important;
            padding: 0 6px !important;
          }
        }
        .ms-top-icon-btn {
          height: 30px;
          min-width: 30px;
          padding: 0 8px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.08);
          color: #f5f5f7;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          font-size: 11.5px;
          font-weight: 700;
          cursor: pointer;
        }
        .ms-top-icon-btn:hover {
          background: rgba(255, 255, 255, 0.16);
          border-color: rgba(100, 210, 255, 0.45);
        }
        .ms-top-icon-btn.is-liked {
          background: rgba(255, 55, 95, 0.2);
          border-color: rgba(255, 55, 95, 0.55);
          color: #ff6b8a;
        }
        .ms-top-icon-btn.is-subbed {
          background: rgba(10, 132, 255, 0.24);
          border-color: rgba(100, 210, 255, 0.6);
          color: #7dd3fc;
        }
        .ms-like-count {
          font-size: 11px;
          font-variant-numeric: tabular-nums;
        }
        .ms-en-pantalla-pill {
          display: inline-flex;
          align-items: center;
          padding: 3px 8px;
          border-radius: 999px;
          background: rgba(10, 132, 255, 0.22);
          border: 1px solid rgba(100, 210, 255, 0.45);
          color: #7dd3fc;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.06em;
          flex-shrink: 0;
        }
        .ms-channel-profile-pill {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          max-width: 170px;
          height: 30px;
          padding: 0 11px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.08);
          color: #e6f4ff;
          font-size: 12px;
          font-weight: 650;
          cursor: pointer;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ms-channel-profile-pill:hover {
          background: rgba(10, 132, 255, 0.24);
          border-color: rgba(100, 210, 255, 0.55);
          color: #ffffff;
        }
        .ms-mitv-title {
          font-size: 14px;
          font-weight: 700;
          color: #ffffff;
          line-height: 1.3;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
        .ms-mitv-meta {
          font-size: 11.5px;
          color: rgba(245, 245, 247, 0.64);
        }
        .ms-collab-bar {
          display: flex;
          flex-direction: column;
          gap: 8px;
          padding: 8px 12px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
        }
        .ms-collab-chips {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 6px;
        }
        .ms-collab-chip {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 4px 9px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.18);
          background: rgba(255, 255, 255, 0.08);
          color: rgba(245, 245, 247, 0.9);
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
        }
        .ms-collab-chip.is-open {
          background: rgba(48, 209, 88, 0.2);
          border-color: rgba(48, 209, 88, 0.5);
          color: #a7f3d0;
        }
        .ms-collab-chip.is-atlas {
          background: rgba(10, 132, 255, 0.2);
          border-color: rgba(100, 210, 255, 0.45);
          color: #bfe9ff;
        }
        .ms-collab-chip.is-add {
          background: #0071e3;
          border-color: rgba(100, 210, 255, 0.6);
          color: #ffffff;
        }
        .ms-collab-chip.is-pending {
          background: rgba(245, 158, 11, 0.22);
          border-color: rgba(252, 211, 77, 0.55);
          color: #fde68a;
        }
        .ms-collab-form {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
        }
        .ms-collab-form input {
          flex: 1 1 180px;
          min-width: 0;
          padding: 7px 11px;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.18);
          background: rgba(0, 0, 0, 0.34);
          color: #ffffff;
          font-size: 12px;
          outline: none;
        }
        .ms-collab-form button {
          padding: 7px 12px;
          border-radius: 10px;
          border: 1px solid rgba(100, 210, 255, 0.55);
          background: #0071e3;
          color: #ffffff;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
        }
        .ms-collab-error {
          width: 100%;
          font-size: 11.5px;
          color: #fca5a5;
        }
        .ms-collab-pending-list {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .ms-collab-pending-row {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 6px 8px;
          border-radius: 10px;
          background: rgba(255, 255, 255, 0.07);
          border: 1px solid rgba(255, 255, 255, 0.14);
        }
        .ms-collab-pending-row img {
          width: 48px;
          height: 32px;
          border-radius: 6px;
          object-fit: cover;
          flex-shrink: 0;
        }
        .ms-collab-pending-info {
          flex: 1;
          min-width: 0;
          display: flex;
          flex-direction: column;
        }
        .ms-collab-pending-info strong {
          font-size: 11.5px;
          color: #ffffff;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ms-collab-pending-info span {
          font-size: 10.5px;
          color: rgba(245, 245, 247, 0.65);
        }
        .ms-collab-pending-actions {
          display: inline-flex;
          gap: 4px;
        }
        .ms-collab-pending-actions button {
          width: 26px;
          height: 26px;
          border-radius: 999px;
          border: 0;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          color: #ffffff;
        }
        .ms-collab-pending-actions button.ok { background: rgba(48, 209, 88, 0.35); }
        .ms-collab-pending-actions button.no { background: rgba(239, 68, 68, 0.35); }
        .ms-collab-chip.is-live-on {
          background: rgba(16, 185, 129, 0.22);
          border-color: rgba(52, 211, 153, 0.55);
          color: #a7f3d0;
        }
        .ms-live-greetings-overlay {
          position: absolute;
          top: 12px;
          right: 12px;
          z-index: 45;
          display: flex;
          flex-direction: column;
          gap: 6px;
          pointer-events: none;
          max-width: 78%;
        }
        .ms-live-greeting-pill {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 6px 11px;
          border-radius: 999px;
          background: rgba(14, 18, 28, 0.86);
          border: 1px solid rgba(52, 211, 153, 0.55);
          backdrop-filter: blur(12px);
          color: #ffffff;
          font-size: 12px;
          box-shadow: 0 8px 22px rgba(0, 0, 0, 0.38);
        }
        .ms-live-presence-strip {
          display: flex;
          flex-direction: column;
          gap: 7px;
          padding: 7px 9px;
          border-radius: 12px;
          background: rgba(16, 185, 129, 0.1);
          border: 1px solid rgba(52, 211, 153, 0.26);
        }
        .ms-live-presence-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          flex-wrap: wrap;
        }
        .ms-live-presence-info {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          font-size: 11.5px;
          color: rgba(235, 250, 245, 0.9);
        }
        .ms-live-pulse-dot {
          width: 7px;
          height: 7px;
          border-radius: 999px;
          background: #34d399;
          box-shadow: 0 0 8px #34d399;
          flex-shrink: 0;
        }
        .ms-live-presence-actions {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          flex-wrap: wrap;
        }
        .ms-live-btn {
          padding: 4px 9px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          background: rgba(255, 255, 255, 0.1);
          color: #ffffff;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
        }
        .ms-live-btn.primary {
          background: rgba(16, 185, 129, 0.35);
          border-color: rgba(52, 211, 153, 0.7);
        }
        .ms-live-btn.subtle {
          background: transparent;
          color: rgba(245, 245, 247, 0.65);
        }
        .ms-live-city-picker {
          display: flex;
          flex-direction: column;
          gap: 5px;
          padding-top: 4px;
          border-top: 1px solid rgba(255, 255, 255, 0.1);
        }
        .ms-live-city-hint {
          font-size: 10.5px;
          color: rgba(245, 245, 247, 0.65);
        }
        .ms-live-city-chips {
          display: flex;
          flex-wrap: wrap;
          gap: 5px;
        }
        .ms-live-city-chip {
          padding: 3px 9px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.18);
          background: rgba(255, 255, 255, 0.08);
          color: #f5f5f7;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
        }
        .ms-live-city-chip.active,
        .ms-live-city-chip:hover {
          background: #0071e3;
          border-color: #64d2ff;
          color: #ffffff;
        }
        .ms-cast-popover {
          position: absolute;
          bottom: calc(100% + 8px);
          right: 0;
          z-index: 90;
          width: 256px;
          padding: 8px;
          border-radius: 16px;
          border: 1px solid rgba(255, 255, 255, 0.24);
          background: rgba(20, 22, 28, 0.95);
          backdrop-filter: blur(24px) saturate(180%);
          -webkit-backdrop-filter: blur(24px) saturate(180%);
          box-shadow: 0 16px 38px rgba(0, 0, 0, 0.52);
          color: #f5f5f7;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .ms-cast-head {
          padding: 4px 8px 6px;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.04em;
          text-transform: uppercase;
          color: #64d2ff;
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
        }
        .ms-cast-divider {
          height: 1px;
          background: rgba(255, 255, 255, 0.12);
          margin: 3px 4px;
        }
        .ms-cast-code-form {
          display: flex;
          gap: 6px;
          padding: 4px 2px 2px;
        }
        .ms-cast-code-form input {
          flex: 1;
          min-width: 0;
          padding: 7px 10px;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.24);
          background: rgba(255, 255, 255, 0.12);
          color: #ffffff;
          font-size: 12px;
          outline: none;
        }
        .ms-cast-code-form input::placeholder {
          color: rgba(245, 245, 247, 0.55);
        }
        .ms-cast-connect-btn {
          padding: 7px 11px;
          border-radius: 10px;
          border: none;
          background: #0071e3;
          color: #ffffff;
          font-size: 12px;
          font-weight: 650;
          cursor: pointer;
          white-space: nowrap;
        }
        .ms-cast-connect-btn:hover {
          background: #0a84ff;
        }
        .ms-cast-connected {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 6px 8px;
          font-size: 12px;
          color: #d9f3ff;
        }
        .ms-cast-stop-btn {
          padding: 4px 9px;
          border-radius: 999px;
          border: 1px solid rgba(255, 69, 58, 0.45);
          background: rgba(255, 69, 58, 0.22);
          color: #ffd3d0;
          font-size: 11px;
          font-weight: 650;
          cursor: pointer;
        }
        .ms-cast-mycode {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 6px 10px;
          border-radius: 10px;
          background: rgba(10, 132, 255, 0.18);
          border: 1px solid rgba(100, 210, 255, 0.32);
          font-size: 12px;
        }
        .ms-cast-mycode strong {
          font-size: 15px;
          letter-spacing: 0.12em;
          color: #64d2ff;
        }

        /* =====================================================================
           SUBCOMPONENTES EN MODO APPLE GLASS (Cajones laterales + Señales curadas)
           ===================================================================== */
        /* 1. Cajones de la columna derecha: Cobertura, Encuestas, Datos/Editorial/Agenda */
        .ms-container .ms-evcov-drawer,
        .ms-container .spd-drawer,
        .ms-container .shd-drawer {
          background: rgba(18, 22, 30, 0.48) !important;
          border: 1px solid rgba(255, 255, 255, 0.16) !important;
          box-shadow: none !important;
          color: #f5f5f7 !important;
          margin-left: 0 !important;
          margin-right: 0 !important;
        }
        .ms-container .ms-evcov-toggle,
        .ms-container .spd-toggle,
        .ms-container .shd-toggle {
          color: #f5f5f7 !important;
        }
        .ms-container .ms-evcov-toggle:hover,
        .ms-container .spd-toggle:hover,
        .ms-container .shd-toggle:hover {
          background: rgba(255, 255, 255, 0.06) !important;
        }
        .ms-container .ms-evcov-toggle-texts strong,
        .ms-container .spd-poll-head strong,
        .ms-container .shd-weather-card strong,
        .ms-container .shd-dollar-card strong,
        .ms-container .shd-item-hit strong,
        .ms-container .ms-evcov-source-meta strong,
        .ms-container .ms-evcov-cmt-head strong,
        .ms-container .ms-evcov-upd-text {
          color: #ffffff !important;
        }
        .ms-container .ms-evcov-toggle-texts span,
        .ms-container .ms-evcov-toggle-right,
        .ms-container .ms-evcov-empty,
        .ms-container .ms-evcov-sources-note,
        .ms-container .ms-evcov-subhead,
        .ms-container .ms-evcov-source-meta span,
        .ms-container .spd-empty,
        .ms-container .spd-poll-foot,
        .ms-container .spd-form-head,
        .ms-container .spd-vote-pct,
        .ms-container .shd-empty,
        .ms-container .shd-mini-lbl,
        .ms-container .shd-dollar-card small,
        .ms-container .shd-item-hit span {
          color: rgba(245, 245, 247, 0.74) !important;
        }
        .ms-container .spd-body,
        .ms-container .shd-body,
        .ms-container .ms-evcov-body {
          border-top-color: rgba(255, 255, 255, 0.12) !important;
        }
        .ms-container .spd-badge,
        .ms-container .shd-badge,
        .ms-container .ms-evcov-icon {
          background: rgba(10, 132, 255, 0.24) !important;
          color: #64d2ff !important;
        }
        .ms-container .shd-tabs,
        .ms-container .ms-evcov-tabs {
          background: rgba(0, 0, 0, 0.3) !important;
          border: 1px solid rgba(255, 255, 255, 0.12) !important;
        }
        .ms-container .shd-tab,
        .ms-container .ms-evcov-tab {
          color: rgba(245, 245, 247, 0.76) !important;
        }
        .ms-container .shd-tab.active,
        .ms-container .ms-evcov-tab.active {
          background: rgba(255, 255, 255, 0.18) !important;
          color: #ffffff !important;
          box-shadow: none !important;
        }
        .ms-container .spd-poll-card,
        .ms-container .spd-form,
        .ms-container .shd-dollar-card,
        .ms-container .shd-item-card,
        .ms-container .shd-form,
        .ms-container .ms-evcov-upd-card,
        .ms-container .ms-evcov-source-row,
        .ms-container .ms-evcov-cmt-card {
          background: rgba(255, 255, 255, 0.08) !important;
          border: 1px solid rgba(255, 255, 255, 0.14) !important;
          color: #f5f5f7 !important;
        }
        .ms-container .shd-weather-card {
          background: linear-gradient(135deg, rgba(10, 132, 255, 0.24) 0%, rgba(255, 255, 255, 0.08) 100%) !important;
          border-color: rgba(100, 210, 255, 0.34) !important;
        }
        .ms-container .shd-weather-desc,
        .ms-container .shd-ag-date,
        .ms-container .spd-add-opt {
          color: #64d2ff !important;
        }
        .ms-container .spd-input,
        .ms-container .shd-input,
        .ms-container .shd-textarea,
        .ms-container .shd-select,
        .ms-container .ms-evcov-input {
          background: rgba(0, 0, 0, 0.36) !important;
          border: 1px solid rgba(255, 255, 255, 0.2) !important;
          color: #ffffff !important;
        }
        .ms-container .spd-vote-btn,
        .ms-container .shd-refresh-btn,
        .ms-container .shd-ics-btn,
        .ms-container .shd-del-btn,
        .ms-container .spd-mini-ico {
          background: rgba(255, 255, 255, 0.12) !important;
          border-color: rgba(255, 255, 255, 0.2) !important;
          color: #f5f5f7 !important;
        }
        .ms-container .spd-vote-btn.selected {
          border-color: #64d2ff !important;
          color: #64d2ff !important;
        }
        .ms-container .spd-new-btn,
        .ms-container .shd-action-btn,
        .ms-container .ms-evcov-ghost-btn {
          background: rgba(10, 132, 255, 0.22) !important;
          border-color: rgba(100, 210, 255, 0.42) !important;
          color: #d9f3ff !important;
        }

        /* 2. Sección inferior: Señales curadas (CuratedSignalsDiscoverSection) */
        .ms-container .csd-root {
          padding: 0 !important;
        }
        .ms-container .csd-eyebrow {
          color: #64d2ff !important;
        }
        .ms-container .csd-header-copy h2 {
          color: #ffffff !important;
        }
        .ms-container .csd-header-copy p {
          color: rgba(245, 245, 247, 0.74) !important;
        }
        .ms-container .csd-15m-btn {
          background: rgba(255, 255, 255, 0.12) !important;
          border-color: rgba(255, 255, 255, 0.24) !important;
          color: #f5f5f7 !important;
          box-shadow: none !important;
        }
        .ms-container .csd-15m-btn.active {
          background: rgba(10, 132, 255, 0.28) !important;
          border-color: #64d2ff !important;
          color: #ffffff !important;
        }
        .ms-container .csd-create-btn {
          background: #0071e3 !important;
          color: #ffffff !important;
        }
        .ms-container .csd-card {
          background: linear-gradient(
            155deg,
            rgba(255, 255, 255, 0.14) 0%,
            rgba(255, 255, 255, 0.08) 100%
          ) !important;
          backdrop-filter: blur(14px) !important;
          -webkit-backdrop-filter: blur(14px) !important;
          border: 1px solid rgba(255, 255, 255, 0.22) !important;
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.22),
            0 12px 32px rgba(0, 0, 0, 0.26) !important;
          color: #f5f5f7 !important;
        }
        .ms-container .csd-subtitle,
        .ms-container .csd-actions-prompt {
          color: rgba(245, 245, 247, 0.8) !important;
        }
        .ms-container .csd-curator-box {
          background: rgba(18, 22, 30, 0.46) !important;
          border: 1px solid rgba(255, 255, 255, 0.14) !important;
        }
        .ms-container .csd-curator-box strong {
          color: #64d2ff !important;
        }
        .ms-container .csd-curator-box span {
          color: rgba(245, 245, 247, 0.72) !important;
        }
        .ms-container .csd-creator-chip {
          background: rgba(255, 255, 255, 0.10) !important;
          border: 1px solid rgba(255, 255, 255, 0.18) !important;
          color: #f5f5f7 !important;
        }
        .ms-container .csd-creator-chip:hover {
          background: rgba(10, 132, 255, 0.26) !important;
          border-color: rgba(100, 210, 255, 0.48) !important;
          color: #ffffff !important;
        }
        .ms-container .csd-creator-min {
          color: rgba(245, 245, 247, 0.62) !important;
        }
        .ms-container .csd-picker-drawer {
          background: rgba(18, 22, 30, 0.62) !important;
          border-color: rgba(100, 210, 255, 0.34) !important;
        }
        .ms-container .csd-picker-head,
        .ms-container .csd-picker-meta strong {
          color: #ffffff !important;
        }
        .ms-container .csd-picker-row {
          background: rgba(255, 255, 255, 0.08) !important;
          border-color: rgba(255, 255, 255, 0.14) !important;
          color: #f5f5f7 !important;
        }
        .ms-container .csd-picker-row.checked {
          background: rgba(10, 132, 255, 0.24) !important;
          border-color: #64d2ff !important;
        }
        .ms-container .csd-picker-meta span {
          color: rgba(245, 245, 247, 0.7) !important;
        }
        .ms-container .csd-btn-outline,
        .ms-container .csd-pick-save {
          background: rgba(255, 255, 255, 0.12) !important;
          border: 1px solid rgba(255, 255, 255, 0.22) !important;
          color: #f5f5f7 !important;
        }
        .ms-container .csd-btn-outline:hover,
        .ms-container .csd-btn-outline.active {
          background: rgba(255, 255, 255, 0.22) !important;
          border-color: rgba(100, 210, 255, 0.5) !important;
          color: #ffffff !important;
        }
        .ms-container .csd-pilot-footer {
          background: linear-gradient(
            155deg,
            rgba(255, 255, 255, 0.13) 0%,
            rgba(255, 255, 255, 0.07) 100%
          ) !important;
          backdrop-filter: blur(14px) !important;
          -webkit-backdrop-filter: blur(14px) !important;
          border: 1px solid rgba(255, 255, 255, 0.2) !important;
          color: rgba(245, 245, 247, 0.82) !important;
        }
        .ms-container .csd-pilot-footer strong {
          color: #ffffff !important;
        }
        .ms-container .csd-pilot-link {
          color: #64d2ff !important;
        }
        .ms-quick-send {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
          font-size: 11.2px;
          color: rgba(245, 245, 247, 0.72);
        }
        .ms-bookmarklet-pill {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 4px 11px;
          border-radius: 999px;
          background: rgba(10, 132, 255, 0.28);
          border: 1px solid rgba(100, 210, 255, 0.55);
          color: #ffffff;
          font-size: 11.5px;
          font-weight: 700;
          text-decoration: none;
          cursor: grab;
          white-space: nowrap;
        }
        .ms-bookmarklet-pill:hover {
          background: #0071e3;
        }

        /* --- YOU4 integrado dentro del mismo reproductor de Mi Señal (4 pantallas) --- */
        .ms-ctrl-pill-you4 {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          height: 34px;
          padding: 0 11px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.30);
          background: rgba(255, 255, 255, 0.14);
          color: #ffffff;
          font-size: 11.5px;
          font-weight: 700;
          letter-spacing: 0.03em;
          cursor: pointer;
          transition: background 0.15s ease, border-color 0.15s ease;
        }
        .ms-ctrl-pill-you4:hover {
          background: rgba(255, 255, 255, 0.24);
          border-color: rgba(255, 255, 255, 0.48);
        }
        .ms-ctrl-pill-you4.active {
          background: #0071e3;
          border-color: #64d2ff;
          color: #ffffff;
          box-shadow: 0 0 14px rgba(10, 132, 255, 0.55);
        }
        .ms-you4-grid {
          position: absolute;
          inset: 0;
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          grid-template-rows: repeat(2, minmax(0, 1fr));
          gap: 4px;
          padding: 4px;
          background: #05070a;
          box-sizing: border-box;
        }
        .ms-you4-tile {
          position: relative;
          width: 100%;
          height: 100%;
          border-radius: 10px;
          overflow: hidden;
          background: #0d1016;
          border: 2px solid rgba(255, 255, 255, 0.12);
          box-sizing: border-box;
          cursor: pointer;
          transition: border-color 0.18s ease, box-shadow 0.18s ease;
        }
        .ms-you4-tile.audio-active {
          border-color: #64d2ff;
          box-shadow: inset 0 0 0 1px rgba(100, 210, 255, 0.45), 0 0 16px rgba(10, 132, 255, 0.35);
        }
        .ms-you4-media {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          border: 0;
          object-fit: cover;
          display: block;
        }
        .ms-you4-top-bar {
          position: absolute;
          top: 6px;
          left: 6px;
          right: 6px;
          z-index: 4;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
          pointer-events: none;
        }
        .ms-you4-ch-badge {
          max-width: 60%;
          padding: 3px 8px;
          border-radius: 999px;
          background: rgba(14, 16, 22, 0.78);
          border: 1px solid rgba(255, 255, 255, 0.18);
          color: #ffffff;
          font-size: 10.5px;
          font-weight: 700;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ms-you4-tile-actions {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          pointer-events: auto;
        }
        .ms-you4-chip {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 3px 7px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.24);
          background: rgba(14, 16, 22, 0.78);
          color: rgba(245, 245, 247, 0.88);
          font-size: 10px;
          font-weight: 700;
          cursor: pointer;
        }
        .ms-you4-chip:hover {
          background: rgba(255, 255, 255, 0.22);
          color: #ffffff;
        }
        .ms-you4-chip.active {
          background: #0071e3;
          border-color: #64d2ff;
          color: #ffffff;
        }
        .ms-you4-bottom-bar {
          position: absolute;
          left: 0;
          right: 0;
          bottom: 0;
          z-index: 3;
          padding: 16px 8px 6px;
          background: linear-gradient(180deg, transparent 0%, rgba(0, 0, 0, 0.82) 100%);
          pointer-events: none;
        }
        .ms-you4-title {
          display: block;
          font-size: 11px;
          font-weight: 600;
          color: rgba(255, 255, 255, 0.94);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        /* --- Repetidoras sugeridas por ATLAS (Estilo Glaseado Liquid Glass) --- */
        .ms-atlas-rep-strip {
          margin-bottom: 18px;
          padding: 16px 18px;
          border-radius: 22px;
          background: linear-gradient(
            155deg,
            rgba(255, 255, 255, 0.12) 0%,
            rgba(18, 24, 38, 0.56) 52%,
            rgba(12, 16, 28, 0.72) 100%
          );
          border: 1px solid rgba(255, 255, 255, 0.2);
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.24),
            0 14px 36px rgba(0, 0, 0, 0.34);
          backdrop-filter: blur(22px) saturate(170%);
          -webkit-backdrop-filter: blur(22px) saturate(170%);
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .ms-atlas-rep-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          flex-wrap: wrap;
        }
        .ms-atlas-rep-title-wrap {
          display: inline-flex;
          align-items: center;
          gap: 9px;
        }
        .ms-atlas-rep-title-wrap strong {
          display: block;
          font-size: 14px;
          font-weight: 800;
          color: #ffffff;
        }
        .ms-atlas-rep-title-wrap span {
          display: block;
          font-size: 11.5px;
          color: rgba(226, 232, 240, 0.76);
        }
        .ms-atlas-rep-all {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 6px 12px;
          border-radius: 999px;
          border: 1px solid rgba(100, 210, 255, 0.45);
          background: rgba(10, 132, 255, 0.22);
          color: #e0f2fe;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          transition: background 0.14s ease, border-color 0.14s ease;
        }
        .ms-atlas-rep-all:hover {
          background: rgba(10, 132, 255, 0.36);
          border-color: rgba(100, 210, 255, 0.75);
          color: #ffffff;
        }
        .ms-atlas-rep-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 12px;
        }
        .ms-atlas-rep-card {
          display: flex;
          flex-direction: column;
          text-align: left;
          padding: 0;
          border-radius: 15px;
          overflow: hidden;
          border: 1px solid rgba(255, 255, 255, 0.18);
          background: rgba(255, 255, 255, 0.08);
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16);
          cursor: pointer;
          transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease, background 0.16s ease;
        }
        .ms-atlas-rep-card:hover {
          transform: translateY(-2px);
          border-color: rgba(100, 210, 255, 0.6);
          background: rgba(255, 255, 255, 0.14);
          box-shadow: 0 12px 26px rgba(0, 0, 0, 0.36);
        }
        .ms-atlas-rep-thumb {
          position: relative;
          aspect-ratio: 16 / 9;
          width: 100%;
          background: #0f172a;
          overflow: hidden;
        }
        .ms-atlas-rep-thumb img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .ms-atlas-rep-badge {
          position: absolute;
          top: 7px;
          left: 7px;
          padding: 2px 8px;
          border-radius: 999px;
          background: rgba(10, 14, 24, 0.78);
          border: 1px solid rgba(100, 210, 255, 0.65);
          color: #ffffff;
          font-size: 10px;
          font-weight: 700;
          backdrop-filter: blur(8px);
        }
        .ms-atlas-rep-meta {
          padding: 9px 11px 11px;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .ms-atlas-rep-meta strong {
          font-size: 13px;
          font-weight: 760;
          color: #ffffff;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ms-atlas-rep-meta span {
          font-size: 11px;
          color: rgba(226, 232, 240, 0.74);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        @media (max-width: 760px) {
          .ms-atlas-rep-grid {
            grid-template-columns: 1fr;
          }
          .ms-shared-net-doors {
            grid-template-columns: 1fr;
          }
        }
        /* --- Barra de Red conectada al abrir señal compartida (3 puertas) --- */
        .ms-shared-net-bar {
          margin: 0 0 12px;
          padding: 12px 14px;
          border-radius: 16px;
          background: rgba(255, 255, 255, 0.92);
          border: 1px solid rgba(0, 113, 227, 0.2);
          box-shadow: 0 6px 20px rgba(15, 23, 42, 0.06);
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .ms-shared-net-label {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          font-size: 12px;
          font-weight: 760;
          color: #1d1d1f;
        }
        .ms-shared-net-doors {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 10px;
        }
        .ms-shared-net-door {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 7px 10px 7px 7px;
          border-radius: 12px;
          border: 1px solid rgba(15, 23, 42, 0.09);
          background: #f8fafc;
          color: #1d1d1f;
          text-align: left;
          cursor: pointer;
          transition: border-color 0.15s ease, background 0.15s ease;
        }
        .ms-shared-net-door:hover {
          border-color: rgba(0, 113, 227, 0.5);
          background: #eff6ff;
        }
        .ms-shared-net-door img {
          width: 64px;
          height: 36px;
          border-radius: 7px;
          object-fit: cover;
          flex-shrink: 0;
        }
        .ms-shared-net-door-txt {
          min-width: 0;
          flex: 1;
          display: flex;
          flex-direction: column;
          gap: 1px;
        }
        .ms-shared-net-door-txt small {
          font-size: 10px;
          font-weight: 700;
          color: #0071e3;
          text-transform: uppercase;
          letter-spacing: 0.02em;
        }
        .ms-shared-net-door-txt strong {
          font-size: 12.5px;
          font-weight: 760;
          color: #1d1d1f;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        /* --- Botón dedicado del Creador Original en YouTube --- */
        .ms-hero-yt-creator-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 6px 12px;
          border-radius: 999px;
          border: 1px solid rgba(220, 38, 38, 0.28);
          background: rgba(220, 38, 38, 0.08);
          color: #b91c1c;
          font-size: 12px;
          font-weight: 720;
          cursor: pointer;
          transition: background 0.15s ease, border-color 0.15s ease, transform 0.12s ease;
        }
        .ms-hero-yt-creator-btn:hover {
          background: rgba(220, 38, 38, 0.15);
          border-color: rgba(220, 38, 38, 0.5);
        }
        .ms-mitv-join-signal-btn {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          height: 30px;
          padding: 0 11px;
          border-radius: 999px;
          border: 1px solid rgba(100, 210, 255, 0.45);
          background: rgba(10, 132, 255, 0.22);
          color: #e0f2fe;
          font-size: 11.5px;
          font-weight: 740;
          cursor: pointer;
          white-space: nowrap;
          transition: background 0.14s ease, border-color 0.14s ease;
        }
        .ms-mitv-join-signal-btn:hover {
          background: rgba(10, 132, 255, 0.36);
          border-color: rgba(100, 210, 255, 0.8);
          color: #ffffff;
        }
        .ms-mitv-join-signal-btn.is-joined {
          background: rgba(16, 185, 129, 0.22);
          border-color: rgba(52, 211, 153, 0.6);
          color: #a7f3d0;
        }
        /* --- Desplegable limpio de Opciones en la cabecera de la grilla --- */
        .ms-rail-head-actions {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          flex-shrink: 0;
          flex-wrap: wrap;
        }
        .ms-opt-dropdown-wrap {
          position: relative;
          display: inline-flex;
        }
        .ms-opt-menu {
          position: absolute;
          top: calc(100% + 6px);
          right: 0;
          z-index: 80;
          min-width: 215px;
          padding: 6px;
          border-radius: 14px;
          background: rgba(18, 22, 34, 0.96);
          border: 1px solid rgba(255, 255, 255, 0.18);
          box-shadow: 0 18px 42px rgba(0, 0, 0, 0.55);
          backdrop-filter: blur(20px);
          -webkit-backdrop-filter: blur(20px);
          display: flex;
          flex-direction: column;
          gap: 3px;
        }
        .ms-opt-item {
          width: 100%;
          display: flex;
          align-items: center;
          gap: 9px;
          padding: 8px 10px;
          border-radius: 9px;
          border: 0;
          background: transparent;
          color: rgba(245, 245, 247, 0.9);
          font-size: 12.5px;
          font-weight: 650;
          text-align: left;
          cursor: pointer;
          transition: background 0.12s ease, color 0.12s ease;
        }
        .ms-opt-item:hover {
          background: rgba(255, 255, 255, 0.12);
          color: #ffffff;
        }
        .ms-opt-item.is-on {
          color: #64d2ff;
          background: rgba(10, 132, 255, 0.16);
        }
        .ms-opt-item:disabled {
          opacity: 0.5;
          cursor: wait;
        }
        .ms-url-drawer {
          display: flex;
          flex-direction: column;
          gap: 8px;
          padding: 10px 10px 12px;
          margin: 0 2px 6px;
          border-radius: 14px;
          background: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(100, 210, 255, 0.25);
        }
        @media (max-width: 760px) {
          .ms-signal-display-banner {
            margin: 4px 8px 6px;
            padding: 9px 12px;
          }
          .ms-rail-head {
            flex-direction: column !important;
            align-items: stretch !important;
            gap: 8px !important;
            padding: 0 10px !important;
          }
          .ms-rail-head h3 {
            margin: 0 !important;
            text-align: left !important;
            font-size: 13.5px !important;
            line-height: 1.25 !important;
          }
          .ms-rail-head-actions {
            width: 100%;
            justify-content: flex-start;
            flex-wrap: wrap;
            gap: 6px;
          }
          .ms-url-drawer {
            margin: 0 8px 6px;
          }
        }
        /* --- Línea con flechita para desplegar funciones de la grilla --- */
        .ms-white-dot-bar {
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 5px 0 4px;
        }
        .ms-grid-drawer-pill {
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
          transition: transform 0.14s ease, box-shadow 0.14s ease, background 0.14s ease;
        }
        .ms-grid-drawer-pill:hover {
          transform: translateY(-1px);
          background: linear-gradient(180deg, rgba(255, 255, 255, 0.36) 0%, rgba(255, 255, 255, 0.2) 100%);
        }
        .ms-grid-drawer-pill.is-open {
          border-color: rgba(100, 210, 255, 0.72);
          background: linear-gradient(180deg, rgba(10, 132, 255, 0.34) 0%, rgba(10, 132, 255, 0.18) 100%);
        }
        .ms-grid-grip {
          width: 24px;
          height: 3.5px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.88);
          box-shadow: 0 1px 2px rgba(0, 0, 0, 0.22);
        }
        /* --- Gesto deslizar al costado en reproductor de Mi Señal --- */
        .ms-swipe-layer {
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          bottom: 52px;
          z-index: 6;
          background: transparent;
          touch-action: pan-y;
          cursor: grab;
        }
        .ms-swipe-layer:active {
          cursor: grabbing;
        }
        .ms-swipe-toast {
          position: absolute;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%);
          z-index: 18;
          padding: 8px 16px;
          border-radius: 999px;
          background: rgba(10, 14, 24, 0.84);
          border: 1px solid rgba(100, 210, 255, 0.55);
          color: #ffffff;
          font-size: 13px;
          font-weight: 760;
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          pointer-events: none;
          box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
        }
        /* --- Animación 3D tipo cambio de página al deslizar --- */
        .ms-page-turn-stage {
          transform-style: preserve-3d;
          will-change: transform, opacity;
          transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .ms-page-turn-stage.is-turn-next {
          transform-origin: left center;
          animation: msPageTurnNext 0.44s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .ms-page-turn-stage.is-turn-prev {
          transform-origin: right center;
          animation: msPageTurnPrev 0.44s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        @keyframes msPageTurnNext {
          0% {
            opacity: 0.38;
            transform: perspective(1100px) translateX(26%) rotateY(-22deg) scale(0.94);
          }
          100% {
            opacity: 1;
            transform: perspective(1100px) translateX(0) rotateY(0deg) scale(1);
          }
        }
        @keyframes msPageTurnPrev {
          0% {
            opacity: 0.38;
            transform: perspective(1100px) translateX(-26%) rotateY(22deg) scale(0.94);
          }
          100% {
            opacity: 1;
            transform: perspective(1100px) translateX(0) rotateY(0deg) scale(1);
          }
        }
        .ms-page-turn-sheen {
          position: absolute;
          inset: 0;
          z-index: 14;
          pointer-events: none;
          background: linear-gradient(
            90deg,
            transparent 0%,
            rgba(255, 255, 255, 0.22) 45%,
            rgba(0, 0, 0, 0.32) 55%,
            transparent 100%
          );
        }
        .ms-page-turn-sheen.is-next {
          animation: msPageSheenNext 0.44s ease-out forwards;
        }
        .ms-page-turn-sheen.is-prev {
          animation: msPageSheenPrev 0.44s ease-out forwards;
        }
        @keyframes msPageSheenNext {
          0% { transform: translateX(100%); opacity: 0.9; }
          100% { transform: translateX(-100%); opacity: 0; }
        }
        @keyframes msPageSheenPrev {
          0% { transform: translateX(-100%); opacity: 0.9; }
          100% { transform: translateX(100%); opacity: 0; }
        }
        /* --- Badge de duración (H:MM:SS) en la esquina inferior derecha de cada miniatura --- */
        .ms-thumb-dur-badge {
          position: absolute;
          right: 6px;
          bottom: 6px;
          z-index: 4;
          padding: 2px 6px;
          border-radius: 5px;
          background: rgba(8, 10, 16, 0.86);
          color: #ffffff;
          font-size: 11px;
          font-weight: 760;
          font-variant-numeric: tabular-nums;
          line-height: 1.2;
          letter-spacing: 0.01em;
          pointer-events: none;
        }
        .ms-stage-box.ms-stage-floating-mini {
          position: fixed !important;
          right: 14px;
          bottom: 16px;
          width: min(330px, 84vw) !important;
          z-index: 9990;
          border-radius: 16px !important;
          box-shadow:
            0 22px 54px rgba(0, 0, 0, 0.72),
            0 0 0 1px rgba(255, 255, 255, 0.24) !important;
          overflow: hidden;
        }
        /* --- 4 módulos cuadrados en cristal transparente glaseado (Liquid Glass) --- */
        .ms-crystal-tiles {
          display: flex;
          flex-wrap: wrap;
          justify-content: center;
          align-items: center;
          gap: 11px;
        }
        .ms-crystal-tile {
          width: 96px;
          height: 82px;
          padding: 10px 8px;
          border-radius: 20px;
          border: 1px solid rgba(255, 255, 255, 0.24);
          background: linear-gradient(
            155deg,
            rgba(255, 255, 255, 0.16) 0%,
            rgba(255, 255, 255, 0.05) 55%,
            rgba(255, 255, 255, 0.1) 100%
          );
          backdrop-filter: blur(22px) saturate(180%);
          -webkit-backdrop-filter: blur(22px) saturate(180%);
          box-shadow:
            inset 0 1px 1px rgba(255, 255, 255, 0.42),
            inset 0 -1px 1px rgba(255, 255, 255, 0.08),
            0 10px 26px rgba(0, 0, 0, 0.26);
          color: rgba(248, 250, 252, 0.94);
          display: inline-flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 9px;
          cursor: pointer;
          transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s ease, background 0.2s ease, box-shadow 0.2s ease;
        }
        .ms-crystal-tile:hover:not(:disabled) {
          transform: translateY(-2px);
          border-color: rgba(255, 255, 255, 0.42);
          background: linear-gradient(
            155deg,
            rgba(255, 255, 255, 0.24) 0%,
            rgba(255, 255, 255, 0.08) 55%,
            rgba(255, 255, 255, 0.15) 100%
          );
          box-shadow:
            inset 0 1px 1.5px rgba(255, 255, 255, 0.55),
            0 14px 32px rgba(0, 0, 0, 0.34);
        }
        .ms-crystal-tile:disabled {
          opacity: 0.65;
          cursor: wait;
        }
        .ms-crystal-tile.is-diamond {
          border-color: rgba(125, 211, 252, 0.38);
          background: linear-gradient(
            155deg,
            rgba(56, 189, 248, 0.16) 0%,
            rgba(255, 255, 255, 0.05) 55%,
            rgba(125, 211, 252, 0.09) 100%
          );
          box-shadow:
            inset 0 1px 1.5px rgba(224, 242, 254, 0.45),
            0 8px 22px rgba(56, 189, 248, 0.14);
        }
        .ms-crystal-dot-ring {
          width: 30px;
          height: 30px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.22);
          background: rgba(255, 255, 255, 0.08);
          box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.32);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          color: rgba(248, 250, 252, 0.92);
        }
        .ms-crystal-dot-ring.is-diamond {
          border-color: rgba(125, 211, 252, 0.36);
          background: rgba(56, 189, 248, 0.14);
        }
        .ms-crystal-dot {
          width: 10px;
          height: 10px;
          border-radius: 999px;
        }
        .ms-crystal-label {
          font-size: 11px;
          font-weight: 620;
          letter-spacing: -0.01em;
          line-height: 1.15;
          text-align: center;
          white-space: nowrap;
        }
        @media (max-width: 560px) {
          .ms-crystal-tiles {
            display: grid;
            grid-template-columns: repeat(4, minmax(0, 1fr));
            gap: 6px;
            width: 100%;
          }
          .ms-crystal-tile,
          .ms-crystal-tile.is-center-gold {
            width: 100%;
            min-width: 0;
            height: 60px;
            padding: 6px 3px;
            border-radius: 14px;
            gap: 5px;
          }
          .ms-crystal-dot-ring,
          .ms-crystal-dot-ring.is-gold {
            width: 22px;
            height: 22px;
          }
          .ms-crystal-dot {
            width: 8px;
            height: 8px;
          }
          .ms-crystal-label {
            font-size: 9.5px;
            max-width: 100%;
            overflow: hidden;
            text-overflow: ellipsis;
          }
        }
      `}</style>

      <MusicTimeMachineModal
        open={msTimeMachineOpen}
        loading={msBuildingQuickDot === 'timemachine'}
        onClose={() => setMsTimeMachineOpen(false)}
        onLaunch={(sel) => void handleMsLaunchTimeMachine(sel)}
      />
    </div>
  );
}

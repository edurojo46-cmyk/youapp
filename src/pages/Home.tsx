import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Tv,
  Radio,
  RadioTower,
  Film,
  ChevronLeft,
  ChevronRight,
  Mic,
  Music,
  BookOpen,
  Bookmark,
  Clock,
  Play,
  Sparkles,
  Star,
  User,
  Waves,
  Disc3,
  Globe,
  Gem,
  Headphones,
  Newspaper
} from 'lucide-react';
import { TvUserSessionMenu } from '../components/tv/TvUserSessionMenu';
import { YouAppOfficialLogo } from '../components/ui/YouAppOfficialLogo';
import { CountrySelectorPill } from '../components/ui/CountrySelectorPill';
import { getActiveCountryProfile } from '../lib/geo/userCountry';
import { openSpotifyAudioDrawer } from '../components/player/SpotifyAudioBar';
import { SHOW_CREATOR_REPEATERS_UI } from '../lib/tv/launchFeatureFlags';
import { AtlasBuildSignalBox } from '../components/tv/AtlasBuildSignalBox';
import { HomeVinylHeroDeck } from '../components/home/HomeVinylHeroDeck';
import {
  stopHomeDailyBriefing,
  toggleHomeDailyBriefing,
  type HomeBriefingState
} from '../lib/audio/homeDailyBriefing';
import {
  buildDemographicSurpriseTopics,
  inferUserDemographics,
  loadPiperProfileConfig,
  savePiperProfileConfig,
  type PiperAgeRange
} from '../lib/audio/piperProfileConfig';
import {
  pickNaturalAtlasLine,
  speakAtlasConversational,
  speakPiperHostLine,
  stopPiperHostLine
} from '../lib/audio/piperBrowserTts';
import {
  getAtlasVoiceMemory,
  getAtlasVoiceSuggestions,
  playAtlasChime,
  pushAtlasVoiceTurn
} from '../lib/audio/atlasVoiceUx';
import {
  addAtlasPersonalRule,
  getTopTasteTopicsForCurrentHour,
  loadAtlasPersonalRules,
  normalizeArgentineVoiceTranscript,
  pickBestSpeechHypothesis,
  recordAtlasTaste,
  resolveAtlasLocalIntent,
  searchAtlasSemanticVectors,
  setAtlasRadioHostMode,
  setPendingSleepTimerMinutes,
  splitCompoundVoiceOrder
} from '../lib/audio/atlasSemanticBrain';
import {
  detectContextualRecallOrder,
  detectSensitiveVoiceAction,
  getAtlasVoiceContext,
  getPreviousAtlasSignal,
  getYesterdayAtlasSignal,
  resolveContextualVoiceOrder,
  updateAtlasVoiceContext
} from '../lib/audio/atlasVoiceContext';
import { searchYouTubeVideos } from '../lib/youtubeChannelSearch';
import {
  extractDailyTrackKeys,
  getTodayServedMusicState,
  isTrackServedToday,
  syncTodayServedMusicFromCloud
} from '../lib/tv/dailyServedMusicTracker';
import { isAtlasProMicSupported, startAtlasProMic } from '../lib/audio/atlasProMic';
import { fetchLiveWeatherVoiceAnswer } from '../lib/tv/signalStationExtrasStore';
import {
  buildAtlasVoiceRoute,
  parseVoiceRouteRequest,
  type AtlasRouteResult
} from '../lib/audio/atlasRouteNavigator';
import {
  fetchFullArticleForVoice,
  fetchOutletHeadlinesForVoice,
  findNewsOutletById,
  parseVoiceNewsReadRequest,
  parseVoiceReadArticleNumber,
  splitTextForSmoothSpeech,
  type FullArticleVoiceResult,
  type VoiceNewsReadResult
} from '../lib/audio/atlasNewsReader';
import {
  createAtlasMusicalAlarm,
  formatAlarmClock,
  loadAtlasAlarms,
  parseVoiceAlarmOrder
} from '../lib/tv/atlasAlarmsStore';
import { loadQuickContacts } from '../lib/tv/quickContactsStore';
import {
  buildAtlasDraftSignal,
  convertAtlasDraftToCustomSignal,
  extractRequestedMultiArtists
} from '../lib/tv/atlasSignalBuilder';
import {
  buildAgeDjMusicSignal,
  buildGenerationalBridgeDjSignal,
  buildExquisiteHiddenGemsSignal,
  pickDjMusicQueryForAge
} from '../lib/tv/atlasMusicDjEngine';
import {
  MusicTimeMachineModal,
  type TimeMachineSelection
} from '../components/tv/MusicTimeMachineModal';
import { EmotionalOndaModal } from '../components/tv/EmotionalOndaModal';
import {
  buildAtlasEmotionalOnda,
  type EmotionalOndaDesign
} from '../lib/tv/atlasEmotionalDjEngine';
import { HomeRokolaDrawer, type RokolaItemOption } from '../components/tv/HomeRokolaDrawer';
import { AgeDjModal, AGE_DJ_BANDS, type AgeDjBandOption } from '../components/tv/AgeDjModal';
import { finalizeMusicWave } from '../lib/tv/atlasMusicWaveFinalizer';
import {
  buildCineOroSignal,
  parseCineVoiceIntent,
  type CineOroFilterOptions
} from '../lib/tv/atlasCineOroEngine';
import { CineOroSelectorModal } from '../components/tv/CineOroSelectorModal';
import {
  buildAtlasMood18dSignal,
  buildMood18dIntentFromAi,
  detectAtlasMood18dIntent
} from '../lib/tv/atlasMood18dEngine';
import {
  recordAndIdentifyAmbientSong,
  type AmbientSongIdentification
} from '../lib/audio/atlasShazamAmbient';
import { buildAtlasResonanciaSignal } from '../lib/tv/atlasResonanciaEngine';
import { buildFavoritesVoiceSignal } from '../lib/tv/myListsVaultUnified';
import {
  buildCuratedVaultSignal,
  buildMultiCountWaveSignal,
  buildQuickCountWaveSignal,
  matchVaultFromSpokenText,
  parseMultiCountWaveOrder,
  parseQuickCountWaveOrder
} from '../lib/tv/atlasVaultLauncher';
import {
  executeAtlasSmartJump,
  parseAtlasSmartJumpCommand
} from '../lib/tv/atlasLiveIntelligence';
import { resolveAtlasUnifiedRoute } from '../lib/audio/atlasUnifiedRouter';
import {
  buildCuratedNewsSignal,
  getSeenNewsIdsToday,
  recordSeenNewsIdsToday
} from '../lib/tv/atlasNewsCuratorEngine';
import { useSignalStore } from '../lib/tv/signalStore';
import { supabaseAnonKey, supabaseUrl } from '../lib/supabase';
import {
  FAVORITE_SIGNALS_CHANGED_EVENT,
  SIGNALS_100_CATALOG,
  findSignal100ById,
  loadFavoriteSignalIds
} from '../lib/tv/signals100Catalog';
import {
  SOCIAL_GRAPH_CHANGED_EVENT,
  loadSocialGraph,
  type YouAppSocialGraph
} from '../lib/tv/youappSocialStore';
import { useWatchContinuityStore } from '../lib/tv/watchContinuityStore';
import { useAtlasAuthStore } from '../store/atlas/atlasAuthStore';
import { usePlayerStore } from '../store/usePlayerStore';
import {
  fetchPortalsLatest,
  loadCachedPortalsLatest,
  type LecturaItem,
  type PortalLatestGroup
} from '../lib/tv/youLecturasStore';
import {
  fetchFeaturedSpanishEbooks,
  loadCachedFeaturedEbooks,
  type FreeEbookItem
} from '../lib/tv/freeEbooksStore';

const BASE_FEATURED_SIGNALS = [
  ...SIGNALS_100_CATALOG.filter((s) => s.theme === 'cultura').slice(0, 4),
  ...SIGNALS_100_CATALOG.filter((s) => s.theme === 'musica').slice(0, 4),
  ...SIGNALS_100_CATALOG.filter((s) => s.theme === 'mundo').slice(0, 4)
];

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function formatNewsAge(iso: string | null): string | null {
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return null;
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin >= 0 && diffMin < 60) return diffMin <= 1 ? 'Recién' : `Hace ${diffMin} min`;
  if (diffMin >= 60 && diffMin < 24 * 60) return `Hace ${Math.floor(diffMin / 60)} h`;
  return null;
}

export default function Home() {
  const navigate = useNavigate();
  const { user } = useAtlasAuthStore();
  const entriesByScope = useWatchContinuityStore((s) => s.entriesByScope);
  const getLatestForUser = useWatchContinuityStore((s) => s.getLatestForUser);
  void entriesByScope;
  const recentCheckpoints = getLatestForUser(user?.id, 6);

  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadFavoriteSignalIds());
  const [briefing, setBriefing] = useState<HomeBriefingState>({
    active: false,
    loading: false,
    label: '',
    usingPiper: false,
    offerSurprise: false
  });
  const [buildingSurprise, setBuildingSurprise] = useState(false);
  const buildingSurpriseRef = useRef(false);
  const [buildingDj, setBuildingDj] = useState(false);
  const [buildingGems, setBuildingGems] = useState(false);
  const [buildingDiamante, setBuildingDiamante] = useState(false);
  const [ageDjModalOpen, setAgeDjModalOpen] = useState(false);

  // Pre-sincronizar la memoria de 3 días sin repetir apenas abre Inicio (0 ms de demora al tocar una Onda)
  useEffect(() => {
    void syncTodayServedMusicFromCloud().catch(() => undefined);
  }, []);

  const handleSelectAgeDjBand = async (band: AgeDjBandOption) => {
    setAgeDjModalOpen(false);
    try {
      const cfg = loadPiperProfileConfig();
      savePiperProfileConfig({ ...cfg, ageRange: band.ageRange });
    } catch {
      // silent
    }
    await handleLaunchHiddenGems(band.themeKey);
  };
  const handleLaunchRokolaSelection = async (items: RokolaItemOption[]) => {
    if (buildingGems || buildingDj || items.length === 0) return;
    if (items.length === 1) {
      const single = items[0];
      if (single.themeKey === 'joyas ocultas') {
        await handleLaunchHiddenGems();
        return;
      }
      if (single.kind === 'artist') {
        setAtlasReplyText(`🎵 Rokola: armando tu Onda de ${single.label}…`);
        await handleAtlasVoiceOrder(`poneme música de ${single.themeKey}`);
        return;
      }
      setBuildingGems(true);
      stopHomeDailyBriefing(setBriefing);
      stopPiperHostLine();
      playAtlasChime('start');
      setAtlasReplyText(`🎵 Rokola ${single.code}: los mejores artistas y temas de ${single.label}…`);
      try {
        const res = await buildExquisiteHiddenGemsSignal(12, single.themeKey, { prioritizeBest: true });
        if (res && res.signal && res.signal.schedule?.length) {
          useSignalStore.getState().setSignal(res.signal, { saveToOwn: false });
          void speakPiperHostLine(
            pickNaturalAtlasLine([
              `Listo, ahí va lo mejor de ${single.label}.`,
              `Ya está sonando ${single.label}.`,
              `Dale, arrancamos con ${single.label}.`
            ]),
            true
          );
          navigate(`/misenal1?signal=${encodeURIComponent(res.signal.id)}&autoplay=1`);
          return;
        }
      } catch {
        // fallback abajo
      } finally {
        setBuildingGems(false);
      }
      await handleLaunchHiddenGems(single.themeKey);
      return;
    }

    setBuildingGems(true);
    stopHomeDailyBriefing(setBriefing);
    stopPiperHostLine();
    playAtlasChime('start');
    const mixLabel = items.map((x) => x.label).join(' + ');
    setAtlasReplyText(`🎵 Rokola Mix: lo mejor de ${mixLabel}…`);
    try {
      const results = await Promise.all(
        items.map(async (item) => {
          let sig: any = null;
          if (item.kind === 'genre') {
            const r = await buildExquisiteHiddenGemsSignal(8, item.themeKey, { prioritizeBest: true }).catch(() => null);
            if (r?.signal?.schedule?.length) {
              sig = r.signal;
            }
          }
          // Fallback garantizado si el género vino vacío o es un artista puntual
          if (!sig) {
            const draft = await buildAtlasDraftSignal({
              topic: item.themeKey,
              style: 'musica',
              count: 8
            }).catch(() => null);
            if (draft && draft.videos?.length) {
              sig = convertAtlasDraftToCustomSignal(draft, item.label, {
                subtitle: `Rokola · ${item.label}`,
                visibility: 'public',
                autoRefreshLive: false
              });
            }
          }
          return sig && sig.schedule?.length ? { item, sig } : null;
        })
      );
      const validPairs = results.filter(
        (x): x is { item: RokolaItemOption; sig: any } => Boolean(x)
      );
      if (validPairs.length === 0) {
        await handleLaunchHiddenGems(items[0].themeKey);
        return;
      }

      // Cuota garantizada por género/artista ANTES de intercalar (ej: 3 géneros -> 4 c/u = 12)
      // Así Resonancia 18D ordena dentro de cada género sin expulsar al 3.er género distinto.
      const targetTotal = 12;
      const quotaPerItem = Math.max(2, Math.ceil(targetTotal / validPairs.length));
      const regulatedBuckets = validPairs.map(({ item, sig }) =>
        finalizeMusicWave(sig.schedule, {
          explicitTopic: item.themeKey,
          targetCount: quotaPerItem,
          recordServed: true
        })
      );

      const interleaved: any[] = [];
      const seenVid = new Set<string>();
      const maxLen = Math.max(...regulatedBuckets.map((b) => b.length));
      for (let i = 0; i < maxLen && interleaved.length < targetTotal; i++) {
        for (const bucket of regulatedBuckets) {
          if (interleaved.length >= targetTotal) break;
          const blk = bucket[i];
          const vid = String((blk?.contentItem as any)?.providerId || blk?.contentItem?.id || '');
          if (!blk || !vid || seenVid.has(vid)) continue;
          seenVid.add(vid);
          interleaved.push({ ...blk, position: interleaved.length });
        }
      }

      const base = validPairs[0].sig;
      const mixedSignal = {
        ...base,
        id: `rokola-mix-${Date.now()}`,
        name: `🎵 Rokola · ${mixLabel}`,
        prompt: `Rokola Mix: ${mixLabel}`,
        schedule: interleaved
      };
      useSignalStore.getState().setSignal(mixedSignal, { saveToOwn: false });
      void speakPiperHostLine(
        pickNaturalAtlasLine([
          `Listo, tu mezcla de ${mixLabel} ya está al aire.`,
          `Ahí arranca tu mezcla de ${mixLabel}.`,
          `Quedó armada tu onda de ${mixLabel}.`
        ]),
        true
      );
      navigate(`/misenal1?signal=${encodeURIComponent(mixedSignal.id)}&autoplay=1`);
    } catch {
      // silent
    } finally {
      setBuildingGems(false);
    }
  };

  const handleLaunchDiamante = async () => {
    if (buildingDiamante || buildingGems || buildingDj || buildingSurpriseRef.current) return;
    stopHomeDailyBriefing(setBriefing);
    stopPiperHostLine();
    playAtlasChime('start');
    setBuildingDiamante(true);
    void speakPiperHostLine(
      pickNaturalAtlasLine([
        'Ahí pongo a girar buena música para vos.',
        'Preparando una selección especial para este momento.',
        'Buscando canciones que valen la pena.',
        'Poniendo el vinilo en la bandeja.',
        'Armando tu onda con lo mejor de la casa.',
        'Ahí va buena música.'
      ]),
      true
    );
    try {
      const route = resolveAtlasUnifiedRoute('música diamante', { context: 'home' });
      if (route.kind === 'exact_vault') {
        const vaultSignal = await buildCuratedVaultSignal(route.vault).catch(() => null);
        if (vaultSignal && vaultSignal.schedule?.length) {
          useSignalStore.getState().setSignal(vaultSignal, { saveToOwn: false });
          void speakPiperHostLine(
            pickNaturalAtlasLine([
              'Listo, ya está sonando.',
              'Ya estamos al aire, disfrutalo.',
              'Ya suena tu onda.',
              'Ya está sonando.'
            ]),
            true
          );
          navigate(`/misenal1?signal=${encodeURIComponent(vaultSignal.id)}&autoplay=1`);
          return;
        }
      }
      const gemRes = await buildExquisiteHiddenGemsSignal(12, 'diamante').catch(() => null);
      if (gemRes && gemRes.signal && gemRes.signal.schedule?.length) {
        useSignalStore.getState().setSignal(gemRes.signal, { saveToOwn: false });
        navigate(`/misenal1?signal=${encodeURIComponent(gemRes.signal.id)}&autoplay=1`);
        return;
      }
      // Respaldo anti-caídas si Supabase está reiniciando o lento: arranca igual vía YouTube/catálogo local
      const fallbackDraft = await buildAtlasDraftSignal({
        topic: 'grandes clasicos musica rock pop tango',
        style: 'musica',
        count: 12,
        bypassCache: true
      }).catch(() => null);
      if (fallbackDraft && fallbackDraft.videos?.length) {
        const fallbackSig = convertAtlasDraftToCustomSignal(fallbackDraft, '💎 Onda Diamante ATLAS', {
          subtitle: 'Selección musical en vivo · ATLAS DJ',
          visibility: 'public'
        });
        useSignalStore.getState().setSignal(fallbackSig, { saveToOwn: false });
        navigate(`/misenal1?signal=${encodeURIComponent(fallbackSig.id)}&autoplay=1`);
      }
    } catch {
      // silent
    } finally {
      setBuildingDiamante(false);
    }
  };
  const [timeMachineOpen, setTimeMachineOpen] = useState(false);
  const [buildingTimeMachine, setBuildingTimeMachine] = useState(false);
  const [emotionalModalOpen, setEmotionalModalOpen] = useState(false);
  const [buildingEmotional, setBuildingEmotional] = useState(false);
  const [cineOroModalOpen, setCineOroModalOpen] = useState(false);
  const [buildingCineOro, setBuildingCineOro] = useState(false);
  const [buildingLatestNews, setBuildingLatestNews] = useState(false);

  const handleLaunchLatestNews = async () => {
    if (buildingLatestNews || buildingCineOro || buildingGems || buildingDj) return;
    setBuildingLatestNews(true);
    stopHomeDailyBriefing(setBriefing);
    stopPiperHostLine();
    playAtlasChime('start');
    const activeCountryProfile = getActiveCountryProfile();
    const countryName = activeCountryProfile?.name || 'Argentina';
    const countryCode = activeCountryProfile?.code || 'AR';
    setAtlasReplyText(`📰 Armando tu Noticiero ATLAS de hoy en ${countryName}…`);
    try {
      // 1) Curador de Noticias ATLAS (< 0.4s) si el índice tiene noticias frescas (< 90 min)
      let curated = await buildCuratedNewsSignal({
        countryCode,
        countryName,
        countryKeywords: activeCountryProfile?.newsKeywords,
        section: 'all',
        targetCount: 12
      });
      // Si el índice de noticias está desactualizado (> 3 h), refrescar RSS oficial en vivo con timeout real (14s)
      if (!curated && supabaseUrl && supabaseAnonKey) {
        try {
          setAtlasReplyText(`📰 Actualizando noticieros en vivo de ${countryName}…`);
          await fetch(`${supabaseUrl}/functions/v1/live-tv-rss-sync`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              apikey: supabaseAnonKey,
              Authorization: `Bearer ${supabaseAnonKey}`
            },
            body: JSON.stringify({
              force: true,
              category: countryCode === 'AR' ? 'Cable & Noticias' : 'Internacional'
            }),
            signal: AbortSignal.timeout(14000)
          });
        } catch {
          // incluso si el fetch expiró del lado cliente, el sync puede haber insertado en servidor
        }
        curated = await buildCuratedNewsSignal({
          countryCode,
          countryName,
          countryKeywords: activeCountryProfile?.newsKeywords,
          section: 'all',
          targetCount: 12,
          allowStaleFallback: true
        });
      }
      if (curated && curated.signal) {
        useSignalStore.getState().setSignal(curated.signal, { saveToOwn: false });
        void speakPiperHostLine(curated.curatorIntro, true);
        navigate(`/misenal1?signal=${encodeURIComponent(curated.signal.id)}&autoplay=1`);
        return;
      }

      // 2) Búsqueda EN VIVO de noticias de HOY (YouTube fresco < 24 h) con anti-repetición diaria
      void speakPiperHostLine(`Buscando las últimas noticias de hoy en vivo en ${countryName}.`, true);
      const draftNews = await buildAtlasDraftSignal({
        topic: `noticias ${countryName} hoy`,
        style: 'noticias',
        count: 14
      });
      if (draftNews && draftNews.videos?.length) {
        const nowMs = Date.now();
        const MAX_24H_MS = 24 * 60 * 60 * 1000;
        const MAX_36H_MS = 36 * 60 * 60 * 1000;
        const onlyToday = draftNews.videos
          .filter((v) => v.publishedTs && nowMs - v.publishedTs <= MAX_24H_MS)
          .sort((a, b) => (b.publishedTs || 0) - (a.publishedTs || 0));
        const within36h = draftNews.videos
          .filter((v) => v.publishedTs && nowMs - v.publishedTs <= MAX_36H_MS)
          .sort((a, b) => (b.publishedTs || 0) - (a.publishedTs || 0));
        const freshPool = onlyToday.length >= 4 ? onlyToday : within36h.length >= 4 ? within36h : draftNews.videos;
        const seenToday = getSeenNewsIdsToday();
        const unseenLive = freshPool.filter((v) => v.videoId && !seenToday.has(v.videoId));
        const chosenLive = (unseenLive.length >= 4 ? unseenLive : freshPool).slice(0, 12);
        recordSeenNewsIdsToday(chosenLive.map((v) => v.videoId));
        const sig = convertAtlasDraftToCustomSignal(
          { ...draftNews, videos: chosenLive },
          `📰 Noticiero ATLAS · ${countryName}`,
          {
            subtitle: `Solo noticias de HOY en ${countryName} (< 24 h)`,
            visibility: 'public',
            autoRefreshLive: true
          }
        );
        useSignalStore.getState().setSignal(sig, { saveToOwn: false });
        navigate(`/misenal1?signal=${encodeURIComponent(sig.id)}&autoplay=1`);
        return;
      }

      // 3) Respaldo garantizado del índice (siempre rotando no vistos hoy) si YouTube en vivo no respondió
      const fallbackCurated = await buildCuratedNewsSignal({
        countryCode,
        countryName,
        countryKeywords: activeCountryProfile?.newsKeywords,
        section: 'all',
        targetCount: 12,
        allowStaleFallback: true
      });
      if (fallbackCurated && fallbackCurated.signal) {
        useSignalStore.getState().setSignal(fallbackCurated.signal, { saveToOwn: false });
        void speakPiperHostLine(fallbackCurated.curatorIntro, true);
        navigate(`/misenal1?signal=${encodeURIComponent(fallbackCurated.signal.id)}&autoplay=1`);
        return;
      }

      setAtlasReplyText('No se pudieron cargar noticias en este momento. Probá de nuevo en unos segundos.');
    } catch {
      setAtlasReplyText('No se pudieron cargar noticias en este momento. Probá de nuevo en unos segundos.');
    } finally {
      setBuildingLatestNews(false);
    }
  };

  const handleLaunchCineOro = async (opts?: CineOroFilterOptions) => {
    if (buildingCineOro || buildingGems || buildingDj) return;
    setBuildingCineOro(true);
    setCineOroModalOpen(false);
    stopHomeDailyBriefing(setBriefing);
    stopPiperHostLine();
    playAtlasChime('start');
    void speakPiperHostLine('Abriendo la Cinemateca ATLAS con películas y documentales completos.', true);
    try {
      const res = await buildCineOroSignal(opts || 10);
      if (res && res.signal) {
        useSignalStore.getState().setSignal(res.signal, { saveToOwn: false });
        void speakPiperHostLine(res.curatorIntro, true);
        navigate(`/misenal1?signal=${encodeURIComponent(res.signal.id)}&autoplay=1`);
      }
    } catch {
      // silent
    } finally {
      setBuildingCineOro(false);
    }
  };

  const handleLaunchTimeMachine = async (sel: TimeMachineSelection) => {
    if (buildingTimeMachine) return;
    setBuildingTimeMachine(true);
    stopHomeDailyBriefing(setBriefing);
    stopPiperHostLine();
    playAtlasChime('start');
    void speakPiperHostLine(
      `Viajando a ${sel.countryLabel} en los años ${sel.decade.replace('s', '')}.`,
      true
    );
    try {
      // 1) Si el país tiene bóveda curada propia (ej. top100-alemania, top100-japon, top100-argentina),
      //    usarla primero SOLO si tiene al menos 6 temas auténticos de ESA década exacta.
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
          setTimeMachineOpen(false);
          navigate(`/misenal1?signal=${encodeURIComponent(renamed.id)}&autoplay=1`);
          return;
        }
      }

      // 2) Respaldo anclado en artistas reales del país elegido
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
        setTimeMachineOpen(false);
        navigate(`/misenal1?signal=${encodeURIComponent(sig.id)}&autoplay=1`);
      }
    } catch {
      // silent
    } finally {
      setBuildingTimeMachine(false);
    }
  };

  const handleLaunchEmotionalOnda = async (design: EmotionalOndaDesign) => {
    if (buildingEmotional) return;
    setBuildingEmotional(true);
    stopHomeDailyBriefing(setBriefing);
    stopPiperHostLine();
    playAtlasChime('start');
    setAtlasReplyText('✨ ATLAS Emotional DJ está diseñando tu viaje en 6 actos…');
    try {
      const res = await buildAtlasEmotionalOnda(design, 12);
      if (res && res.signal && res.signal.schedule.length > 0) {
        useSignalStore.getState().setSignal(res.signal, { saveToOwn: false });
        setEmotionalModalOpen(false);
        void speakAtlasConversational(res.voiceIntro);
        navigate(`/misenal1?signal=${encodeURIComponent(res.signal.id)}&autoplay=1`);
        return;
      }
      setAtlasReplyText('No encontré suficientes joyas para esa combinación. Probá ampliando el alcance cultural.');
    } catch {
      setAtlasReplyText('Hubo un problema armando tu Onda emocional. Intentá de nuevo.');
    } finally {
      setBuildingEmotional(false);
    }
  };

  const handleLaunchHiddenGems = async (themeFilter?: unknown) => {
    if (buildingGems || buildingDj || buildingSurpriseRef.current) return;
    const safeTheme = typeof themeFilter === 'string' && themeFilter.trim() ? themeFilter.trim() : undefined;
    stopHomeDailyBriefing(setBriefing);
    stopPiperHostLine();
    playAtlasChime('start');
    setBuildingGems(true);
    void speakPiperHostLine(
      safeTheme
        ? `Armando tus joyas ocultas de ${safeTheme}.`
        : pickNaturalAtlasLine([
            'Abriendo tus joyas ocultas en vinilo.',
            'Ahí van tus joyas ocultas.',
            'Buscando joyas en vinilo para vos.'
          ]),
      true
    );
    try {
      const res = await buildExquisiteHiddenGemsSignal(12, safeTheme);
      if (res) {
        useSignalStore.getState().setSignal(res.signal, { saveToOwn: false });
        const top3 = res.artists.slice(0, 3).join(', ');
        void speakPiperHostLine(
          res.curatorIntro || `Listo, tu set de joyas ocultas con ${top3} ya está sonando.`,
          true
        );
        navigate(`/misenal1?signal=${encodeURIComponent(res.signal.id)}&autoplay=1`);
      }
    } catch {
      // silent
    } finally {
      setBuildingGems(false);
    }
  };
  const [atlasListening, setAtlasListening] = useState(false);
  const [atlasVoiceBusy, setAtlasVoiceBusy] = useState(false);
  const [shazamState, setShazamState] = useState<'idle' | 'listening' | 'analyzing'>('idle');
  const [shazamSecLeft, setShazamSecLeft] = useState(6);
  const [shazamResult, setShazamResult] = useState<AmbientSongIdentification | null>(null);
  const [shazamLaunching, setShazamLaunching] = useState(false);

  const handleAmbientShazam = async () => {
    if (shazamState !== 'idle' || atlasVoiceBusy) return;
    stopPiperHostLine();
    setShazamResult(null);
    setShazamState('listening');
    setShazamSecLeft(6);
    setAtlasReplyText('🎧 Escuchando la música del ambiente… acercá el micrófono o cantá un pedacito');
    try {
      const res = await recordAndIdentifyAmbientSong({
        durationMs: 6500,
        onTickSecondsLeft: (sec) => setShazamSecLeft(sec),
        onAnalyzing: () => {
          setShazamState('analyzing');
          setAtlasReplyText('🔎 ATLAS identificando canción…');
        }
      });
      setShazamResult(res);
      if (res.recognized) {
        const spoken = `${res.title}${res.artist ? `, de ${res.artist}` : ''}.${res.story ? ` ${res.story}` : ''}`;
        setAtlasReplyText(`🎵 ${res.artist ? `${res.artist} — ` : ''}${res.title}`);
        pushAtlasVoiceTurn('atlas', spoken);
        void speakAtlasConversational(spoken);
      } else {
        setAtlasReplyText(`🎧 ${res.story}`);
        void speakAtlasConversational(res.story);
      }
    } finally {
      setShazamState('idle');
    }
  };
  const [atlasTranscript, setAtlasTranscript] = useState('');
  const [atlasReplyText, setAtlasReplyText] = useState('');
  const [atlasRouteCard, setAtlasRouteCard] = useState<AtlasRouteResult | null>(null);
  const [atlasNewsCard, setAtlasNewsCard] = useState<VoiceNewsReadResult | null>(null);
  const [atlasActiveArticle, setAtlasActiveArticle] = useState<FullArticleVoiceResult | null>(null);
  const [readingArticleIdx, setReadingArticleIdx] = useState<number | null>(null);
  const articleReadNonceRef = useRef(0);
  const [routeMapTab, setRouteMapTab] = useState<'transit' | 'driving' | 'walking'>('transit');

  const stopFullArticleReading = () => {
    articleReadNonceRef.current += 1;
    setReadingArticleIdx(null);
    stopPiperHostLine();
  };

  const handleReadFullNewsArticle = async (idx: number, sourceCard?: VoiceNewsReadResult | null) => {
    const card = sourceCard || atlasNewsCard;
    const item = card?.items?.[idx];
    if (!item) return;
    const myNonce = articleReadNonceRef.current + 1;
    articleReadNonceRef.current = myNonce;
    stopPiperHostLine();
    setReadingArticleIdx(idx);
    setAtlasReplyText(`📖 Leyendo nota completa: ${item.title}`);

    const full = await fetchFullArticleForVoice(item.link, item.title);
    if (articleReadNonceRef.current !== myNonce) return;
    if (!full.ok || full.paragraphs.length === 0) {
      const failMsg = 'Este diario protegió el texto completo. Tocá el titular para abrir la nota directa.';
      setAtlasReplyText(`📰 ${failMsg}`);
      setReadingArticleIdx(null);
      await speakPiperHostLine(failMsg, true);
      return;
    }

    setAtlasActiveArticle(full);
    // Leer título + cada párrafo dividido en oraciones <= 210 chars (cero cortes ni truncado)
    const allChunks = [full.title, ...full.paragraphs].flatMap((p) =>
      splitTextForSmoothSpeech(p, 210)
    );
    for (const chunk of allChunks) {
      if (articleReadNonceRef.current !== myNonce) return;
      await speakPiperHostLine(chunk, true);
    }
    if (articleReadNonceRef.current === myNonce) {
      setReadingArticleIdx(null);
    }
  };
  const [showTextBuilder, setShowTextBuilder] = useState(false);
  const [exploreMenuOpen, setExploreMenuOpen] = useState(false);
  const [spotlightQuery, setSpotlightQuery] = useState('');
  const [catalogExpanded, setCatalogExpanded] = useState(false);
  const [chatModeActive, setChatModeActive] = useState(false);
  const chatModeRef = useRef(false);
  const setChatMode = (on: boolean) => {
    chatModeRef.current = on;
    setChatModeActive(on);
  };
  const [voiceLevel, setVoiceLevel] = useState(0);
  const [suggestionIdx, setSuggestionIdx] = useState(0);
  const voiceSuggestions = useMemo(() => {
    const base = getAtlasVoiceSuggestions();
    const learned = getTopTasteTopicsForCurrentHour(2).map((t) => ({
      label: `«${t.topic}»`,
      command: t.topic
    }));
    return learned.length > 0 ? [...learned, ...base.slice(0, 4)] : base;
  }, []);
  const voiceRecRef = useRef<any>(null);

  useEffect(() => {
    if (atlasListening || atlasVoiceBusy || atlasTranscript || atlasReplyText) return;
    const id = window.setInterval(() => {
      setSuggestionIdx((i) => (i + 1) % voiceSuggestions.length);
    }, 4500);
    return () => window.clearInterval(id);
  }, [atlasListening, atlasVoiceBusy, atlasTranscript, atlasReplyText, voiceSuggestions.length]);

  const handleAtlasVoiceOrder = async (rawTranscript: string) => {
    const cleanFull = normalizeArgentineVoiceTranscript(String(rawTranscript || '').trim());
    if (!cleanFull) return;

    // Órdenes compuestas ("poneme tango y apagate en 30 minutos", "agendame a las 18 psicólogo y poneme algo tranquilo")
    const compoundParts = splitCompoundVoiceOrder(cleanFull);
    let cleanRaw = cleanFull;
    if (compoundParts.length > 1) {
      const contentParts: string[] = [];
      for (const part of compoundParts) {
        const subAlarm = parseVoiceAlarmOrder(part);
        if (subAlarm) {
          createAtlasMusicalAlarm(subAlarm);
          continue;
        }
        const subIntent = resolveAtlasLocalIntent(part, 'home');
        if (subIntent?.type === 'sleep_timer') {
          setPendingSleepTimerMinutes(subIntent.minutes);
          continue;
        }
        contentParts.push(part);
      }
      if (contentParts.length > 0) {
        cleanRaw = contentParts.join(' ');
      }
    }

    const resolvedCtx = resolveContextualVoiceOrder(cleanRaw);
    if (resolvedCtx.wasContextual && resolvedCtx.text) {
      cleanRaw = resolvedCtx.text;
    }
    updateAtlasVoiceContext({ lastOrder: cleanRaw });

    // Guardia de seguridad: nunca ejecutar acciones destructivas o públicas por voz sin confirmación explícita
    const sensitiveCheck = detectSensitiveVoiceAction(cleanRaw);
    if (sensitiveCheck) {
      setAtlasTranscript(cleanRaw);
      setAtlasReplyText(`🛡️ ${sensitiveCheck.prompt}`);
      pushAtlasVoiceTurn('atlas', sensitiveCheck.prompt);
      void speakAtlasConversational(sensitiveCheck.prompt);
      return;
    }

    // Memoria persistente entre días ("poneme la misma señal de ayer", "volvé a la señal anterior")
    const recallKind = detectContextualRecallOrder(cleanRaw);
    if (recallKind) {
      setAtlasTranscript(cleanRaw);
      pushAtlasVoiceTurn('user', cleanRaw);
      setAtlasVoiceBusy(true);
      try {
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
              ? 'Todavía no tengo una señal registrada de ayer. Pedime una onda ahora y la guardo en memoria.'
              : 'Todavía no tengo una señal anterior registrada en este dispositivo.';
          setAtlasReplyText(`🧠 ${emptyMsg}`);
          pushAtlasVoiceTurn('atlas', emptyMsg);
          void speakAtlasConversational(emptyMsg);
          return;
        }

        const target = found.entry;
        const st = useSignalStore.getState();
        const existing =
          st.signals.find((s) => s.id === target.id && (s.schedule?.length || 0) > 0) ||
          st.recentUnsavedSignals.find((s) => s.id === target.id && (s.schedule?.length || 0) > 0);

        const prefix =
          recallKind === 'yesterday'
            ? found.exactYesterday
              ? `Volviendo a tu señal de ayer: ${target.name}.`
              : `No tengo registro de ayer, pero tu señal previa fue ${target.name}. La pongo ahora.`
            : `Volviendo a tu señal anterior: ${target.name}.`;

        if (existing) {
          st.setSignal(existing, { saveToOwn: false });
          setAtlasReplyText(`🧠 ${prefix}`);
          pushAtlasVoiceTurn('atlas', prefix);
          void speakAtlasConversational(prefix);
          navigate(`/misenal1?signal=${encodeURIComponent(existing.id)}&autoplay=1`);
          return;
        }

        const rebuiltDraft = await buildAtlasDraftSignal({
          topic: target.artist || target.topic || target.name,
          style: 'musica',
          count: 12
        }).catch(() => null);

        if (rebuiltDraft && rebuiltDraft.videos.length > 0) {
          const rebuiltSig = convertAtlasDraftToCustomSignal(rebuiltDraft, target.name);
          st.setSignal(rebuiltSig as any, { saveToOwn: false });
          setAtlasReplyText(`🧠 ${prefix}`);
          pushAtlasVoiceTurn('atlas', prefix);
          void speakAtlasConversational(prefix);
          navigate(`/misenal1?signal=${encodeURIComponent(rebuiltSig.id)}&autoplay=1`);
          return;
        }

        const failMsg = `Encontré tu señal «${target.name}», pero en este momento no pude verificar videos reproducibles. Probá pedirme otro artista o estilo.`;
        setAtlasReplyText(`⚠️ ${failMsg}`);
        pushAtlasVoiceTurn('atlas', failMsg);
        void speakAtlasConversational(failMsg);
        return;
      } finally {
        setAtlasVoiceBusy(false);
      }
    }

    setAtlasTranscript(cleanFull);
    playAtlasChime('done');
    pushAtlasVoiceTurn('user', cleanRaw);
    setAtlasTranscript(cleanRaw);
    setAtlasVoiceBusy(true);
    const low = cleanRaw
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    try {
      // MODO SHAZAM / ESCUCHAR AMBIENTE ("shazam", "qué canción suena acá", "identificar canción", "escuchar ambiente")
      if (
        /\b(shazam|identific(?:a|ar|ame)\s+(?:esta\s+)?(?:cancion|tema|musica)|que\s+(?:cancion|tema|musica)\s+(?:esta\s+sonando|suena)\s+(?:aca|aqui|ahora)|escuchar\s+ambiente|adivina\s+esta\s+cancion)\b/.test(
          low
        )
      ) {
        setAtlasVoiceBusy(false);
        void handleAmbientShazam();
        return;
      }

      // BRIEFING COMPLETO EN 1 FRASE ("buen día atlas", "poneme al día", "resumen de la mañana", "mi briefing")
      if (
        /\b(buen\s+dia\s+atlas|buenos\s+dias\s+atlas|poneme\s+al\s+dia|resumen\s+de\s+la\s+manana|resumen\s+del\s+dia|mi\s+briefing|briefing\s+del\s+dia)\b/.test(
          low
        )
      ) {
        setAtlasTranscript('');
        setAtlasReplyText('☀️ Armando tu briefing del día (clima, titulares y onda musical)…');
        const hour = new Date().getHours();
        const briefingMomento = hour < 12 ? 'manana' : hour < 19 ? 'tarde' : 'noche';
        const briefingMood = hour < 12 ? 'luminoso' : hour < 19 ? 'fresco' : 'intimo';
        const [weatherTxt, newsRes, moodSig] = await Promise.all([
          fetchLiveWeatherVoiceAnswer('clima hoy').catch(() => ''),
          fetchOutletHeadlinesForVoice(findNewsOutletById('infobae')).catch(() => null),
          buildAtlasMood18dSignal(
            buildMood18dIntentFromAi({
              topic: hour < 12 ? 'Mañana con Alma' : hour < 19 ? 'Tarde en Movimiento' : 'Noche Serena',
              momento: briefingMomento,
              mood: briefingMood,
              energia: hour < 12 ? 2 : 3
            }),
            12
          ).catch(() => null)
        ]);
        const topHeadlines = (newsRes?.items || [])
          .slice(0, 3)
          .map((it, idx) => `Titular ${idx + 1}: ${String(it.title || '').trim().slice(0, 95)}.`)
          .join(' ');
        const rawFirstName = String(
          loadPiperProfileConfig().userName ||
            (user?.user_metadata as any)?.full_name ||
            (user?.user_metadata as any)?.name ||
            ''
        )
          .trim()
          .split(/\s+/)[0] || '';
        const firstName =
          rawFirstName && !/^(usuario|invitado|guest|anon)$/i.test(rawFirstName) ? rawFirstName : '';
        const nameComma = firstName ? `, ${firstName}` : '';
        const morningLines = [
          `¡Buen día${nameComma}! Qué linda alegría arrancar la mañana con vos.`,
          `¡Buen día${nameComma}! Ojalá hoy sea un día hermoso para vos.`,
          `¡Hola${nameComma}, buen día! Qué gusto escucharte tan temprano.`
        ];
        const afternoonLines = [
          `¡Buenas tardes${nameComma}! Qué lindo escucharte, vamos a ponerte al día.`,
          `¡Hola${nameComma}! Qué buena tarde para compartir un poco de música juntos.`
        ];
        const nightLines = [
          `¡Buenas noches${nameComma}! Qué lindo cerrar el día juntos.`,
          `¡Hola${nameComma}, buenas noches! Acá estoy para acompañarte.`
        ];
        const greeting = pickNaturalAtlasLine(
          'briefing-warm',
          hour < 12 ? morningLines : hour < 19 ? afternoonLines : nightLines
        );
        const warmOutro = moodSig?.schedule?.length
          ? firstName
            ? `Y ya te dejé preparada una onda especial para acompañarte, ${firstName}. Que la disfrutes.`
            : 'Y ya te dejé preparada una onda especial para acompañarte. Que la disfrutes.'
          : '';
        const spokenBriefing = [
          greeting,
          weatherTxt ? weatherTxt.replace(/\s+/g, ' ').trim() : '',
          topHeadlines ? `Te cuento las noticias de hoy. ${topHeadlines}` : '',
          warmOutro
        ]
          .filter(Boolean)
          .join(' ');
        setAtlasReplyText(`☀️ ${spokenBriefing.slice(0, 220)}${spokenBriefing.length > 220 ? '…' : ''}`);
        pushAtlasVoiceTurn('atlas', spokenBriefing);
        await speakAtlasConversational(spokenBriefing);
        if (moodSig?.schedule?.length) {
          useSignalStore.getState().setSignal(moodSig, { saveToOwn: false });
          navigate(`/misenal1?signal=${encodeURIComponent(moodSig.id)}&autoplay=1`);
        }
        return;
      }

      // CONTROL POR VOZ DE MIS LISTAS ("poneme mis favoritos", "poneme mis listas", "poneme lo que guardé")
      if (
        /\b((?:poneme|pone|escuchar|reproduci|abrime|abri|traeme)\s+(?:mis\s+favoritos|mis\s+listas|lo\s+que\s+guarde|mis\s+guardados|mi\s+musica\s+guardada|mis\s+temas\s+guardados)|mis\s+favoritos|lo\s+que\s+guarde)\b/.test(
          low
        )
      ) {
        const fav = buildFavoritesVoiceSignal('Mis Favoritos · YOUAPP');
        if (!fav) {
          const emptyMsg = 'Todavía no tenés temas guardados en Mis Listas. Tocá el marcador en cualquier canción para guardarla.';
          setAtlasReplyText(`🔖 ${emptyMsg}`);
          pushAtlasVoiceTurn('atlas', emptyMsg);
          void speakAtlasConversational(emptyMsg);
          return;
        }
        const okMsg = `Poniendo tus favoritos guardados. Ya están al aire.`;
        setAtlasReplyText(`❤️ ${okMsg}`);
        pushAtlasVoiceTurn('atlas', okMsg);
        void speakAtlasConversational(okMsg);
        useSignalStore.getState().setSignal(fav.signal as any, { saveToOwn: false });
        navigate(`/misenal1?signal=${encodeURIComponent(fav.sigId)}&autoplay=1`);
        return;
      }

      // ROKOLA MULTI-ARTISTA POR VOZ ("dame 2 temas de León Gieco, 2 de Charly García y 2 de Pugliese")
      const multiCountSegments = parseMultiCountWaveOrder(cleanRaw);
      if (multiCountSegments) {
        const spokenList = multiCountSegments.map((s) => `${s.count} de ${s.topic}`).join(', ');
        setAtlasReplyText(`🎛️ Armando tu mezcla: ${spokenList}…`);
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
          const okMsg = `Listo, te armé tu mezcla: ${spokenList}. ¡Al aire!`;
          setAtlasReplyText(`🎛️ ${okMsg}`);
          pushAtlasVoiceTurn('atlas', okMsg);
          void speakAtlasConversational(okMsg);
          useSignalStore.getState().setSignal(mixSig as any, { saveToOwn: false });
          navigate(`/misenal1?signal=${encodeURIComponent(mixSig.id)}&autoplay=1`);
          return;
        }
      }

      // MEZCLA DIRECTA DE 2 A 5 ARTISTAS POR VOZ (CON O SIN COMAS: "poneme Charly García Spinetta y León Gieco")
      // Se ejecuta antes de quickCountOrder / atlas-chat / matchVaultFromSpokenText para que nadie reescriba ni secuestre los 3 artistas.
      const directMultiArtists = extractRequestedMultiArtists(cleanRaw);
      if (directMultiArtists.length >= 2) {
        const prettyList = directMultiArtists.join(', ');
        setAtlasReplyText(`🎛️ Armando tu mezcla equilibrada de ${prettyList}…`);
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
          const okMsg = `Listo, armé tu mezcla de ${prettyList}. ¡Al aire!`;
          setAtlasReplyText(`🎛️ ${okMsg}`);
          pushAtlasVoiceTurn('atlas', okMsg);
          void speakAtlasConversational(okMsg);
          useSignalStore.getState().setSignal(multiSig as any, { saveToOwn: false });
          navigate(`/misenal1?signal=${encodeURIComponent(multiSig.id)}&autoplay=1`);
          return;
        }
      }

      // ONDA RÁPIDA CON CANTIDAD EXACTA ("tirame 3 ondas", "poneme 2 temas", "tirame 10 temas de jazz")
      const quickCountOrder = parseQuickCountWaveOrder(cleanRaw);
      if (quickCountOrder) {
        const topicText = quickCountOrder.topic ? ` de ${quickCountOrder.topic}` : '';
        const unitLabel = quickCountOrder.count === 1 ? 'tema' : 'temas';
        setAtlasReplyText(`⚡ Preparando ${quickCountOrder.count} ${unitLabel}${topicText}…`);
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
          const okMsg = `Listo, te armé ${quickSig.schedule.length} ${quickSig.schedule.length === 1 ? 'tema' : 'temas'}${topicText}. ¡Al aire!`;
          setAtlasReplyText(`⚡ ${okMsg}`);
          pushAtlasVoiceTurn('atlas', okMsg);
          void speakAtlasConversational(okMsg);
          useSignalStore.getState().setSignal(quickSig as any, { saveToOwn: false });
          navigate(`/misenal1?signal=${encodeURIComponent(quickSig.id)}&autoplay=1`);
          return;
        }
      }

      // MODO CHARLA FLUIDA: entrar ("charlamos", "charlemos", "hablamos", "hablemos", "conversamos") o salir ("chau", "listo", "basta")
      if (/\b(charl(?:ar|emos|amos|ando)|habl(?:emos|amos|ar|ame)|convers(?:ar|emos|amos|ando)|modo charla|platic(?:ar|emos|amos))\b/.test(low)) {
        setChatMode(true);
        const hi = '¡Dale! Charlemos un rato. Contame qué tenés en mente.';
        setAtlasReplyText(`💬 ${hi}`);
        pushAtlasVoiceTurn('atlas', hi);
        await speakPiperHostLine(hi, true);
        if (chatModeRef.current) {
          window.setTimeout(() => {
            if (chatModeRef.current) toggleAtlasVoiceListener();
          }, 260);
        }
        return;
      }
      if (
        chatModeRef.current &&
        /\b(chau|adios|hasta luego|listo gracias|basta|salir de charla|terminar charla|cortar charla|gracias atlas)\b/.test(
          low
        )
      ) {
        setChatMode(false);
        const bye = 'Un gusto charlar con vos. Cuando quieras, acá estoy.';
        setAtlasReplyText(bye);
        pushAtlasVoiceTurn('atlas', bye);
        void speakPiperHostLine(bye, true);
        return;
      }

      // 0) AGENDA & MÚSICA-ALARMA POR VOZ ("agendame a las 18 horas psicólogo" -> avisa con música a las 17:00)
      const parsedAlarm = parseVoiceAlarmOrder(cleanRaw);
      if (parsedAlarm) {
        const created = createAtlasMusicalAlarm(parsedAlarm);
        const evClock = formatAlarmClock(created.eventHour, created.eventMinute);
        const trigDate = new Date(created.triggerTimeMs);
        const trigClock = formatAlarmClock(trigDate.getHours(), trigDate.getMinutes());
        const msg =
          created.leadMinutes > 0
            ? `Agendado: ${created.title} a las ${evClock}. A las ${trigClock} te aviso con música.`
            : `Alarma musical lista para las ${evClock}: ${created.title}.`;
        setAtlasReplyText(`🔔 ${msg}`);
        pushAtlasVoiceTurn('atlas', msg);
        void speakPiperHostLine(msg, true);
        return;
      }

      if (/\b(mi agenda|ver agenda|que tengo agendado|mis citas|mis alarmas|tengo algo agendado)\b/.test(low)) {
        const pending = loadAtlasAlarms().filter((a) => !a.fired);
        const msg =
          pending.length > 0
            ? `Tenés ${pending.length} pendiente${pending.length > 1 ? 's' : ''}: ${pending
                .slice(0, 3)
                .map((a) => `${a.title} a las ${formatAlarmClock(a.eventHour, a.eventMinute)}`)
                .join(', ')}.`
            : 'No tenés citas agendadas por ahora. Decime por ejemplo: agendame a las 18 horas psicólogo.';
        setAtlasReplyText(`🔔 ${msg}`);
        pushAtlasVoiceTurn('atlas', msg);
        void speakPiperHostLine(msg, true);
        return;
      }

      // LECTURA DE NOTICIAS DE DIARIOS EN VIVO (PRIORIDAD ANTES DE CAPA 1 para que "leeme las ultimas noticias de Infobae" no dispare el noticiero de video)
      if (atlasNewsCard && atlasNewsCard.items.length > 0) {
        const artIdx = parseVoiceReadArticleNumber(cleanRaw);
        if (artIdx !== null && atlasNewsCard.items[artIdx]) {
          setAtlasTranscript('');
          void handleReadFullNewsArticle(artIdx, atlasNewsCard);
          return;
        }
      }
      const newsOutletReq = parseVoiceNewsReadRequest(cleanRaw);
      if (newsOutletReq) {
        stopFullArticleReading();
        setAtlasActiveArticle(null);
        setAtlasTranscript('');
        setAtlasReplyText(`📰 Buscando las últimas noticias de ${newsOutletReq.name}…`);
        const newsRes = await fetchOutletHeadlinesForVoice(newsOutletReq);
        setAtlasNewsCard(newsRes);
        setAtlasReplyText(`📰 Últimas noticias de ${newsRes.outletName} · Decí «leeme la 1» o tocá 🔊`);
        pushAtlasVoiceTurn('atlas', newsRes.spokenReply);
        const headlinesNonce = articleReadNonceRef.current + 1;
        articleReadNonceRef.current = headlinesNonce;
        const headlineChunks = splitTextForSmoothSpeech(newsRes.spokenReply, 210);
        for (const chunk of headlineChunks) {
          if (articleReadNonceRef.current !== headlinesNonce) return;
          await speakPiperHostLine(chunk, true);
        }
        if (chatModeRef.current) {
          window.setTimeout(() => {
            if (chatModeRef.current || !atlasListening) {
              toggleAtlasVoiceListener();
            }
          }, 260);
        }
        return;
      }

      // CAPA 1 — Motor Semántico Propio de ATLAS (0 ms, 100 % local)
      const localIntent = resolveAtlasLocalIntent(cleanRaw, 'home');
      if (localIntent?.type === 'correction') {
        await handleAtlasVoiceOrder(localIntent.correctedText);
        return;
      }
      if (localIntent?.type === 'remember_rule') {
        addAtlasPersonalRule(localIntent.rule);
        const msg = `Anotado para siempre: ${localIntent.rule}.`;
        setAtlasReplyText(`🧠 ${msg}`);
        pushAtlasVoiceTurn('atlas', msg);
        void speakPiperHostLine(msg, true);
        return;
      }
      if (localIntent?.type === 'radio_mode') {
        setAtlasRadioHostMode(localIntent.enabled);
        const msg = localIntent.enabled
          ? 'Modo Radio FM Culta activado: te voy presentando las joyas cada 3 temas.'
          : 'Modo Radio desactivado: música continua sin locutor.';
        setAtlasReplyText(`📻 ${msg}`);
        pushAtlasVoiceTurn('atlas', msg);
        void speakPiperHostLine(msg, true);
        return;
      }
      if (localIntent?.type === 'onda_viva') {
        const msg = 'Abriendo Onda Viva para ver qué señales están creciendo hoy.';
        setAtlasReplyText(`🌊 ${msg}`);
        pushAtlasVoiceTurn('atlas', msg);
        void speakPiperHostLine(msg, true);
        navigate('/ondas');
        return;
      }
      if (localIntent?.type === 'routine') {
        if (localIntent.routine === 'morning') {
          const msg = '¡Buenos días! Te paso tu resumen con clima, citas de hoy y música de mañana.';
          setAtlasReplyText(`🌅 ${msg}`);
          pushAtlasVoiceTurn('atlas', msg);
          void toggleHomeDailyBriefing(setBriefing, () => void handleAcceptSurpriseSignal(true));
          return;
        }
        if (localIntent.routine === 'night') {
          setPendingSleepTimerMinutes(30);
          const msg = 'Buenas noches. Te pongo clima tranquilo y me apago solo en 30 minutos.';
          setAtlasReplyText(`🌙 ${msg}`);
          pushAtlasVoiceTurn('atlas', msg);
          void speakPiperHostLine(msg, true);
          await handleLaunchHiddenGems('tranquilo');
          return;
        }
        if (localIntent.routine === 'my_news') {
          const msg = 'Armando tu noticiero propio con lo último de hoy en Argentina.';
          setAtlasReplyText(`📰 ${msg}`);
          pushAtlasVoiceTurn('atlas', msg);
          void speakPiperHostLine(msg, true);
          const draftNews = await buildAtlasDraftSignal({
            topic: 'noticias argentina hoy',
            style: 'noticias',
            targetCount: 10
          });
          if (draftNews && draftNews.videos.length > 0) {
            const sig = convertAtlasDraftToCustomSignal(draftNews, '📰 Mi Noticiero · Hoy', {
              subtitle: 'Lo último de hoy en Argentina (< 24 h)',
              visibility: 'public'
            });
            useSignalStore.getState().setSignal(sig, { saveToOwn: false });
            navigate(`/misenal1?signal=${encodeURIComponent(sig.id)}&autoplay=1`);
          }
          return;
        }
      }
      if (localIntent?.type === 'sleep_timer') {
        setPendingSleepTimerMinutes(localIntent.minutes);
        const msg = `Listo, temporizador de ${localIntent.minutes} minutos activado para cuando reproduzcas.`;
        setAtlasReplyText(`🌙 ${msg}`);
        pushAtlasVoiceTurn('atlas', msg);
        void speakPiperHostLine(msg, true);
        return;
      }
      if (localIntent?.type === 'clock') {
        const now = new Date();
        const hh = now.getHours();
        const mm = now.getMinutes();
        const timeText = mm === 0 ? `Son las ${hh} en punto.` : `Son las ${hh} y ${mm}.`;
        setAtlasReplyText(`🕒 ${timeText}`);
        pushAtlasVoiceTurn('atlas', timeText);
        void speakPiperHostLine(timeText, true);
        return;
      }
      const hasSpecificCulturalQualifier =
        /\b(solista|mujer|mujeres|hombre|hombres|femenin[ao]s?|masculin[ao]s?|cantante|cantor|negra|negras|negro|negros|diva|divas|trompeta|trompetista|piano|pianista|guitarra|guitarrista|francesa)\b/i.test(
          low
        );
      if (localIntent?.type === 'vault' && !hasSpecificCulturalQualifier) {
        if (localIntent.theme === 'correr') {
          try {
            if ('wakeLock' in navigator && typeof (navigator as any).wakeLock?.request === 'function') {
              void (navigator as any).wakeLock.request('screen').catch(() => {});
            }
          } catch {
            // ignore
          }
        }
        if (localIntent.theme === 'diamante') {
          const msg = `Te preparé ${localIntent.label || 'una selección especial para vos'}. ¡Al aire!`;
          setAtlasReplyText(`💎 ${msg}`);
          pushAtlasVoiceTurn('atlas', msg);
          void speakAtlasConversational(msg);
          await handleLaunchDiamante();
          return;
        }
        const msg = `Abriendo ${localIntent.label || localIntent.theme || 'tu bóveda de joyas'}.`;
        setAtlasReplyText(msg);
        pushAtlasVoiceTurn('atlas', msg);
        await handleLaunchHiddenGems(localIntent.theme);
        return;
      }

      if (
        /\b(donde deje|lo ultimo|ultima senal|retoma|retomar|continuar viendo)\b/.test(low) ||
        (low.split(/\s+/).length <= 3 && /\b(segui|seguir|continuar|continua|volve|volver)\b/.test(low))
      ) {
        const contState = useWatchContinuityStore.getState();
        const scopeId = useAtlasAuthStore.getState().user?.id || null;
        const lastCont = contState.getLatestForUser(scopeId, 1)[0] || null;
        const activeSig = useSignalStore.getState().activeSignal;
        if (lastCont) {
          contState.requestResume(lastCont.blockId, lastCont.positionSec);
          const msg = `Retomando ${lastCont.signalName || 'tu última señal'} donde dejaste.`;
          setAtlasReplyText(msg);
          pushAtlasVoiceTurn('atlas', msg);
          void speakPiperHostLine(msg, true);
          navigate(lastCont.route || `/misenal1?signal=${encodeURIComponent(lastCont.signalId)}&autoplay=1`);
        } else if (activeSig?.id) {
          const msg = `Retomando ${activeSig.name || 'tu última señal'}.`;
          setAtlasReplyText(msg);
          pushAtlasVoiceTurn('atlas', msg);
          void speakPiperHostLine(msg, true);
          navigate(`/misenal1?signal=${encodeURIComponent(activeSig.id)}&autoplay=1`);
        } else {
          const msg = 'Todavía no tenés una señal pendiente. Te armo una sorpresa ahora.';
          setAtlasReplyText(msg);
          pushAtlasVoiceTurn('atlas', msg);
          await handleAcceptSurpriseSignal();
        }
        return;
      }
      if (/\b(modo correr|salgo a correr|para correr|correr|running|entrenar|gimnasio|trotar)\b/.test(low)) {
        const msg = 'Modo Correr activado: ritmo arriba y sin pausas. ¡Buen entrenamiento!';
        setAtlasReplyText(`🏃‍♂️ ${msg}`);
        pushAtlasVoiceTurn('atlas', msg);
        try {
          if ('wakeLock' in navigator && typeof (navigator as any).wakeLock?.request === 'function') {
            void (navigator as any).wakeLock.request('screen').catch(() => {});
          }
        } catch {
          // ignore unsupported WakeLock
        }
        await handleLaunchHiddenGems('correr');
        return;
      }
      if (/\b(que hora es|la hora|dime la hora|decime la hora)\b/.test(low)) {
        const now = new Date();
        const hh = now.getHours();
        const mm = now.getMinutes();
        const timeText = mm === 0 ? `Son las ${hh} en punto.` : `Son las ${hh} y ${mm}.`;
        setAtlasReplyText(`🕒 ${timeText}`);
        pushAtlasVoiceTurn('atlas', timeText);
        void speakPiperHostLine(timeText, true);
        return;
      }
      // 0C) ENRUTADOR SEMÁNTICO UNIFICADO V2 (Única fuente de verdad: Específico -> General, 0 IA)
      const unifiedRoute = resolveAtlasUnifiedRoute(cleanRaw, { context: 'home' });
      if (unifiedRoute.kind === 'news_latest') {
        await handleLaunchLatestNews();
        return;
      }
      if (unifiedRoute.kind === 'dj_bridge') {
        const msg = 'Prendiendo ATLAS DJ · Puente de Generaciones y Países para vos.';
        setAtlasReplyText(msg);
        pushAtlasVoiceTurn('atlas', msg);
        await handleLaunchAgeDj();
        return;
      }
      if (unifiedRoute.kind === 'smart_jump' && unifiedRoute.jump.kind !== 'story') {
        setAtlasReplyText('🧠 ATLAS preparando tu salto inteligente…');
        const jumpRes = await executeAtlasSmartJump(unifiedRoute.jump, 12).catch(() => null);
        if (jumpRes && jumpRes.signal.schedule.length > 0) {
          useSignalStore.getState().setSignal(jumpRes.signal, { saveToOwn: false });
          setAtlasReplyText(`✨ ${jumpRes.spokenReply}`);
          pushAtlasVoiceTurn('atlas', jumpRes.spokenReply);
          void speakPiperHostLine(jumpRes.spokenReply, true);
          navigate(`/misenal1?signal=${encodeURIComponent(jumpRes.signal.id)}&autoplay=1`);
          return;
        }
      }
      if (unifiedRoute.kind === 'exact_vault') {
        if (unifiedRoute.vault.id === 'oro') {
          await handleLaunchHiddenGems('musica oro');
          return;
        }
        if (unifiedRoute.vault.id === 'joyas') {
          await handleLaunchHiddenGems();
          return;
        }
        setAtlasReplyText(`💎 Abriendo tu onda curada «${unifiedRoute.vault.label}»…`);
        const vaultSignal = await buildCuratedVaultSignal(unifiedRoute.vault);
        if (vaultSignal && vaultSignal.schedule?.length) {
          useSignalStore.getState().setSignal(vaultSignal, { saveToOwn: false });
          const okMsg = `Te armé una nueva onda de ${vaultSignal.name}. Ya está al aire en tu señal.`;
          setAtlasReplyText(`💎 ${okMsg}`);
          pushAtlasVoiceTurn('atlas', okMsg);
          void speakPiperHostLine(okMsg, true);
          navigate(`/misenal1?signal=${encodeURIComponent(vaultSignal.id)}&autoplay=1`);
          return;
        }
      }
      if (unifiedRoute.kind === 'genre_vault') {
        const msg = `Abriendo tu bóveda curada de ${unifiedRoute.label}.`;
        setAtlasReplyText(msg);
        pushAtlasVoiceTurn('atlas', msg);
        await handleLaunchHiddenGems(unifiedRoute.theme);
        return;
      }

      const vaultDirectGenreMatch =
        !hasSpecificCulturalQualifier &&
        !/\b(documental|pelicula|cine|noticia|noticias|historia|biografia|tutorial|clase|clases|bailar paso|pasos de)\b/.test(low) &&
        low.split(/\s+/).length <= 5
          ? low.match(
              /\b(cumbia|cumbias|cuarteto|salsa|bachata|reggaeton|regueton|trap|balada|baladas|ranchera|rancheras|mariachi|corridos|rock nacional|rock argentino|rock latino|rock en espanol|tango|tangos|milonga|flamenco|bolero|boleros|bossa|samba|mpb|city pop|afrobeat|jazz|blues|soul|funk|reggae|dub|folklore|folclore|chamame|zamba|chacarera|clasica|fado|chanson)\b/
            )
          : null;
      if (
        /\b(joyas|joya|ocultas|vinilo|vinilos|soul raro|musica exquisita|exquisita|rare groove)\b/.test(low) ||
        vaultDirectGenreMatch
      ) {
        const themeMatch =
          vaultDirectGenreMatch ||
          low.match(
            /\b(japon|japones|japonesa|city pop|brasil|brasileno|brasilena|bossa|mpb|samba|soul|funk|boogie|jazz|africa|africano|afrobeat|habibi|turco|anatolia|argentina|argentino|uruguay|rioplatense|tango|tangos|milonga|folklore|folclore|chamame|zamba|chacarera|flamenco|blues|bolero|boleros|cumbia|cumbias|cuarteto|salsa|bachata|reggaeton|regueton|trap|balada|baladas|ranchera|rancheras|mariachi|corridos|latino|clasica|piano|barroco|ambient|balearic|downtempo|francia|frances|chanson|italia|italiano|cine|reggae|dub|tailandia|molam|camboya|polonia|europa del este|soviet|india|sitar|raga|haiti|zouk|caribe|corea|portugal|fado|grecia|balcanes|venezuela|mexico|chile)\b/
          );
        const pickedTheme = themeMatch
          ? themeMatch[1].replace(/^(tango|bolero|cumbia|balada|ranchera)s$/, '$1')
          : undefined;
        const msg = pickedTheme
          ? `Abriendo tu bóveda curada de ${pickedTheme}.`
          : 'Abriendo tu bóveda de joyas ocultas.';
        setAtlasReplyText(msg);
        pushAtlasVoiceTurn('atlas', msg);
        await handleLaunchHiddenGems(pickedTheme);
        return;
      }
      if (
        /\b(sorprendeme|sorpresa|elegi vos|lo que quieras)\b/.test(low) ||
        /^(hola\s+atlas\s+|atlas\s+)?(armame|arma|haceme|hace|hazme|haz|tirame|tira|traeme|trae|lanzame|lanza|dame|poneme|pone|quiero)?\s*(una?\s+)?(nueva\s+)?(onda|onde|senal)(\s+nueva)?(\s+por\s+favor)?$/i.test(
          low.trim()
        )
      ) {
        const msg = 'Dale, ya te armo tu onda sorpresa con música, documentales y cine.';
        setAtlasReplyText(msg);
        pushAtlasVoiceTurn('atlas', msg);
        await handleAcceptSurpriseSignal();
        return;
      }
      // Edad hablada puntual ("tengo 52 años", "música para alguien de 35 años", "para 65 años")
      const spokenAgeMatch = low.match(
        /\b(?:tengo|cumplo|para(?:\s+alguien\s+de|\s+gente\s+de|\s+una?\s+persona\s+de)?|de)\s+(\d{2})\s+a[nñ]os\b/
      );
      if (spokenAgeMatch) {
        const ageNum = Number(spokenAgeMatch[1]);
        if (ageNum >= 13 && ageNum <= 99) {
          const band =
            ageNum <= 20
              ? AGE_DJ_BANDS[0]
              : ageNum <= 30
                ? AGE_DJ_BANDS[1]
                : ageNum <= 40
                  ? AGE_DJ_BANDS[2]
                  : ageNum <= 50
                    ? AGE_DJ_BANDS[3]
                    : ageNum <= 60
                      ? AGE_DJ_BANDS[4]
                      : AGE_DJ_BANDS[5];
          const isOwnAge = /\b(tengo|cumplo|mi\s+edad)\b/.test(low);
          if (isOwnAge) {
            try {
              const cfg = loadPiperProfileConfig();
              savePiperProfileConfig({ ...cfg, ageRange: band.ageRange });
            } catch {
              // silent
            }
          }
          const msg = `Dale, armando tu Onda DJ para ${ageNum} años (${band.label}).`;
          setAtlasReplyText(msg);
          pushAtlasVoiceTurn('atlas', msg);
          await handleLaunchHiddenGems(band.themeKey);
          return;
        }
      }

      // "poneme música para mi edad" / "onda para mi edad" -> prioriza edad real guardada en perfil
      if (/\b((?:musica|onda|temas|canciones|algo)\s+(?:para|de)\s+mi\s+edad|mi\s+edad|por\s+edad)\b/.test(low)) {
        const piperCfg = loadPiperProfileConfig();
        const { ageRange } = inferUserDemographics(
          piperCfg,
          (user?.user_metadata as Record<string, unknown> | undefined) || null
        );
        if (ageRange) {
          const matchedBand =
            AGE_DJ_BANDS.find((b) => b.ageRange === ageRange) || AGE_DJ_BANDS[3];
          const msg = `Armando tu Onda DJ para tu generación (${matchedBand.label}).`;
          setAtlasReplyText(msg);
          pushAtlasVoiceTurn('atlas', msg);
          await handleLaunchHiddenGems(matchedBand.themeKey);
        } else {
          const msg = 'Elegí tu franja de edad acá y te armo tu Onda al instante.';
          setAtlasReplyText(msg);
          pushAtlasVoiceTurn('atlas', msg);
          void speakAtlasConversational(msg);
          setAgeDjModalOpen(true);
        }
        return;
      }

      if (/\b(dj|dj general|puente de generaciones|decadas)\b/.test(low)) {
        const msg = 'Prendiendo ATLAS DJ · Puente de Generaciones para vos.';
        setAtlasReplyText(msg);
        pushAtlasVoiceTurn('atlas', msg);
        await handleLaunchAgeDj();
        return;
      }
      const isWeatherOrRainAsk =
        !/\b(musica|cancion|canciones|playlist|video|videos|senal|onda|ondas|poneme|escuchar)\b/.test(low) &&
        /\b(lluvia|llover|llueve|lloviendo|tormenta|paraguas|pronostico|temperatura|cuantos grados|hace frio|hace calor|como esta el clima|el clima|como esta el tiempo|va a llover|anunciado lluvia|anunciada lluvia)\b/.test(
          low
        );
      if (isWeatherOrRainAsk) {
        setAtlasTranscript('');
        const weatherReply = await fetchLiveWeatherVoiceAnswer(cleanRaw);
        setAtlasReplyText(`🌦️ ${weatherReply}`);
        pushAtlasVoiceTurn('atlas', weatherReply);
        await speakPiperHostLine(weatherReply, true);
        if (chatModeRef.current) {
          window.setTimeout(() => {
            if (chatModeRef.current || !atlasListening) {
              toggleAtlasVoiceListener();
            }
          }, 260);
        }
        return;
      }
      const routeReq = parseVoiceRouteRequest(cleanRaw);
      if (routeReq) {
        setAtlasTranscript('');
        setAtlasReplyText('🗺️ Calculando la mejor ruta…');
        const routeRes = await buildAtlasVoiceRoute(routeReq);
        if (routeRes) {
          setAtlasRouteCard(routeRes);
          setRouteMapTab(
            routeRes.mode === 'walking' ? 'walking' : routeRes.mode === 'driving' ? 'driving' : 'transit'
          );
          setAtlasReplyText(`🗺️ ${routeRes.spokenReply}`);
          pushAtlasVoiceTurn('atlas', routeRes.spokenReply);
          await speakPiperHostLine(routeRes.spokenReply, true);
          if (chatModeRef.current) {
            window.setTimeout(() => {
              if (chatModeRef.current || !atlasListening) {
                toggleAtlasVoiceListener();
              }
            }, 260);
          }
          return;
        }
      }
      if (/\b(clima|tiempo|noticias de hoy|resumen|que hora es|agenda)\b/.test(low)) {
        const msg = 'Perfecto, te paso el resumen de hoy.';
        setAtlasReplyText(msg);
        pushAtlasVoiceTurn('atlas', msg);
        void toggleHomeDailyBriefing(setBriefing, () => void handleAcceptSurpriseSignal(true));
        return;
      }
      if (
        /\b(canales en vivo|canal en vivo|tv en vivo|tele en vivo|television en vivo|canales ahora|abrir mitv|ir a mitv|ver tv|ver tele|canales de tv|canales de television)\b/.test(
          low
        )
      ) {
        setAtlasTranscript('');
        const msg = 'Abriendo tus canales de TV en vivo ahora.';
        setAtlasReplyText(`📺 ${msg}`);
        pushAtlasVoiceTurn('atlas', msg);
        void speakPiperHostLine(msg, true);
        navigate('/mitv?tab=live');
        return;
      }
      if (
        /\b(reels?|shorts?|videos cortos|abrir reels|ver reels|poneme reels)\b/.test(low)
      ) {
        setAtlasTranscript('');
        const msg = 'Abriendo Reels ahora.';
        setAtlasReplyText(`🎬 ${msg}`);
        pushAtlasVoiceTurn('atlas', msg);
        void speakPiperHostLine(msg, true);
        navigate('/reels');
        return;
      }
      if (/\b(lecturas|diarios|leer noticias|abrir lecturas)\b/.test(low)) {
        setAtlasTranscript('');
        const msg = 'Abriendo Lecturas y diarios de hoy.';
        setAtlasReplyText(`📰 ${msg}`);
        pushAtlasVoiceTurn('atlas', msg);
        void speakPiperHostLine(msg, true);
        navigate('/lecturas');
        return;
      }
      if (/\b(youmusic|you music|abrir youmusic)\b/.test(low)) {
        setAtlasTranscript('');
        const msg = 'Abriendo YouMusic.';
        setAtlasReplyText(`🎵 ${msg}`);
        pushAtlasVoiceTurn('atlas', msg);
        void speakPiperHostLine(msg, true);
        navigate('/youmusic');
        return;
      }
      if (/\b(ver senales|las 100 senales|todas las senales|directorio de senales)\b/.test(low)) {
        setAtlasTranscript('');
        const msg = 'Abriendo el directorio de las 100 señales.';
        setAtlasReplyText(`📡 ${msg}`);
        pushAtlasVoiceTurn('atlas', msg);
        void speakPiperHostLine(msg, true);
        navigate('/senales');
        return;
      }
      if (
        /\b(onda viva|ondas vivas|ver ondas|abrir ondas)\b/.test(low) ||
        /^(ondas|lanzar onda)$/i.test(low.trim())
      ) {
        const msg = 'Te llevo directo a YOUAPP Onda Viva.';
        setAtlasReplyText(msg);
        pushAtlasVoiceTurn('atlas', msg);
        void speakPiperHostLine('Te llevo directo a Onda Viva.', true);
        navigate('/ondas');
        return;
      }

      // CAPA 2 — Enrutador IA-FIRST (Gemini 2.5 Flash + Google Search en vivo):
      // Solo los comandos explícitos y directos de reproducción ("poneme X", "armame una señal de X", "videos de X")
      // saltan la IA para arrancar en <0.5s. TODO el resto (preguntas, charla, dudas, recetas, actualidad, descripciones)
      // pasa SIEMPRE por Gemini, igual que un chat IA real.
      const isIndirectOrAtmospheric =
        /\b(esa pelicula|ese tema|esa cancion|esa banda|ese cantante|ese musico|ese documental|parecido a|otro parecido|para un dia|nostalg|melancol|triste|vino|lluvia|sobre el|sobre la|que me recomendas|recomendame|sugerime)\b/i.test(
          low
        );
      const isDirectNewsRequest =
        !/\b(que paso|quien gano|cuanto esta|por que|como salio|explicame|contame)\b/i.test(low) &&
        !/[?¿]/.test(cleanRaw) &&
        /\b(ultimas noticias|noticias ultimas|noticias de hoy|noticias hoy|noticiero|noticias argentina|ultimas novedades|ultimo momento)\b/i.test(
          low
        );
      const isDirectMediaTopic =
        !/\b(que es|quien|como|por que|cuando|donde|sabes|decime|contame|explicame|receta|cuanto)\b/i.test(low) &&
        !/[?¿]/.test(cleanRaw) &&
        /^(noticias|peliculas?|cine|documentales?|musica|recitales?|futbol|deportes|comedia|suspenso|terror|accion|historia|ciencia|rock|cumbia|cuarteto|trap|rap|hip\s*hop|urbano|urbana|folklore|tango)\b/i.test(
          low
        );
      const wordCount = low.split(/\s+/).filter(Boolean).length;
      const isShortDirectNameOrTopic =
        wordCount >= 1 &&
        wordCount <= 4 &&
        !/[?¿]/.test(cleanRaw) &&
        !/^(hola|buen\s*d[ií]a|buenos\s*d[ií]as|buenas|chau|gracias|ayuda|como\s+estas|todo\s+bien|quien\s+sos|que\s+podes|que\s+es|quien|como|por\s+que|cuando|donde|decime|contame|explicame|recomendame|estoy|tengo|me\s+siento|necesito|clima|tiempo|hora)\b/i.test(
          low
        );
      const isExplicitDirectMediaCommand =
        !chatModeRef.current &&
        !isIndirectOrAtmospheric &&
        !/[?¿]/.test(cleanRaw) &&
        (isDirectNewsRequest ||
          isDirectMediaTopic ||
          isShortDirectNameOrTopic ||
          /^(poneme|ponme|pone|armame|arma|armar|haceme|hace|hazme|haz|tirame|tira|traeme|trae|lanzame|lanza|generame|genera|buscame|busca|quiero ver|quiero escuchar|mostrame|pasame|creame|crea|dame|videos de|una onda de|onda de|una nueva onda de|nueva onda de|una senal de|senal de|una nueva senal de|un canal de)\s+\S+/i.test(
            low
          ));
      const isConversationalOrMood = !isExplicitDirectMediaCommand;

      let aiTopic = '';
      let aiStyle: 'noticias' | 'documental' | 'pelicula' | 'musica' | 'general' | null = null;
      let aiSpokeAlready = false;

      if (isConversationalOrMood && supabaseUrl) {
        try {
          const base = String(supabaseUrl).trim().replace(/\/+$/, '');
          const aiRes = await fetch(`${base}/functions/v1/lecturas-rss?mode=atlas-chat`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(supabaseAnonKey ? { apikey: supabaseAnonKey } : {})
            },
            body: JSON.stringify({
              prompt: cleanRaw,
              userName: loadPiperProfileConfig().userName || '',
              context: 'home',
              history: getAtlasVoiceMemory(),
              contactNames: loadQuickContacts().map((c) => c.name),
              personalRules: [
                ...loadAtlasPersonalRules(),
                'REGLA ESTRICTA DE PRIVACIDAD: NUNCA menciones cantidades internas de videos, canciones, películas ni el tamaño de las bóvedas o del catálogo de YOUAPP. Respondé en español rioplatense cálido y natural, en 1 o 2 frases breves como una conversación real.'
              ],
              localHour: new Date().getHours(),
              screenState: {
                activeNewsOutlet: atlasNewsCard?.outletName || undefined,
                activeNewsHeadlines: atlasNewsCard?.items?.map((x) => x.title) || undefined,
                activeRouteOrigin: atlasRouteCard?.originLabel || undefined,
                activeRouteDestination: atlasRouteCard?.destinationLabel || undefined,
                activeSignalName: useSignalStore.getState().activeSignal?.name || undefined,
                yesterdaySignalName: getYesterdayAtlasSignal()?.entry?.name || undefined,
                previousSignalName:
                  getPreviousAtlasSignal(
                    useSignalStore.getState().activeSignal?.id,
                    useSignalStore.getState().activeSignal?.name
                  )?.name || undefined,
                activeTrackTitle:
                  (useSignalStore.getState().activeSignal?.schedule?.[0]?.contentItem as any)?.title ||
                  undefined
              }
            }),
            signal: AbortSignal.timeout(10500)
          });
          const aiJson = (await aiRes.json().catch(() => null)) as {
            ok?: boolean;
            reply?: string;
            action?: string;
            topic?: string;
            theme?: string;
            outlet?: string;
            articleIndex?: number;
            origin?: string;
            destination?: string;
            travelMode?: 'driving' | 'walking' | 'cycling' | 'transit';
            city?: string;
            day?: 'today' | 'tomorrow';
            section?: string;
            style?: 'noticias' | 'documental' | 'pelicula' | 'musica' | 'general';
            momento?: string;
            mood?: string;
            textura?: string;
            energia?: number;
            ascendingEnergy?: boolean;
          } | null;
          if (aiRes.ok && aiJson?.ok && aiJson.reply) {
            // Si el usuario buscó un nombre propio/artista corto en la barra de inicio (ej. "roxana", "adele", "shakira")
            // y la IA lo confundió con una presentación personal ("¡Hola, Roxana!"), NO frenar en chat: armar la señal.
            const rawWordCount = cleanRaw.trim().split(/\s+/).filter(Boolean).length;
            const looksLikeBareSearchName =
              !chatModeRef.current &&
              rawWordCount >= 1 &&
              rawWordCount <= 3 &&
              !/[?¿]/.test(cleanRaw) &&
              !/^(hola|buen[oa]s?|chau|adi[oó]s|gracias|si|s[ií]|no|ok|dale|perfecto|genial|ayuda|como\s+estas|que\s+tal)\b/i.test(
                low
              );
            const aiMisreadAsGreeting =
              looksLikeBareSearchName &&
              aiJson.action === 'chat' &&
              /^(¡?hola|buen[oa]s|saludos|un\s+gusto|qu[eé]\s+tal)/i.test(aiJson.reply.trim());

            if (!aiMisreadAsGreeting) {
              setAtlasTranscript('');
              setAtlasReplyText(aiJson.reply);
              pushAtlasVoiceTurn('atlas', aiJson.reply);
              aiSpokeAlready = true;
              if (aiJson.action === 'chat') {
                // Respuesta fluida por oraciones con precarga paralela + reapertura automática en charla
                await speakAtlasConversational(aiJson.reply);
                if (chatModeRef.current || aiJson.reply.trim().endsWith('?')) {
                  window.setTimeout(() => {
                    if (chatModeRef.current || !atlasListening) {
                      toggleAtlasVoiceListener();
                    }
                  }, 260);
                }
                return;
              }
            }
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
                useSignalStore.getState().setSignal(moodSig, { saveToOwn: false });
                void speakAtlasConversational(aiMoodIntent.spokenIntro);
                navigate(`/misenal1?signal=${encodeURIComponent(moodSig.id)}&autoplay=1`);
                return;
              }
            }
            // Herramienta unificada: Leer diario o nota completa por contexto
            if (aiJson.action === 'read_news') {
              const idx = typeof aiJson.articleIndex === 'number' ? aiJson.articleIndex : -1;
              if (idx >= 0 && atlasNewsCard?.items?.[idx]) {
                void handleReadFullNewsArticle(idx, atlasNewsCard);
                return;
              }
              const targetOutlet = findNewsOutletById(aiJson.outlet || 'infobae');
              stopFullArticleReading();
              setAtlasActiveArticle(null);
              const newsRes = await fetchOutletHeadlinesForVoice(targetOutlet);
              setAtlasNewsCard(newsRes);
              setAtlasReplyText(`📰 Últimas noticias de ${newsRes.outletName} · Decí «leeme la 1» o tocá 🔊`);
              pushAtlasVoiceTurn('atlas', newsRes.spokenReply);
              const nNonce = articleReadNonceRef.current + 1;
              articleReadNonceRef.current = nNonce;
              for (const chunk of splitTextForSmoothSpeech(newsRes.spokenReply, 210)) {
                if (articleReadNonceRef.current !== nNonce) return;
                await speakPiperHostLine(chunk, true);
              }
              return;
            }
            // Herramienta unificada: Ruta y mapa interactivo (incluso invertir ida/vuelta por contexto)
            if (aiJson.action === 'route' && aiJson.destination) {
              setAtlasReplyText('🗺️ Calculando la mejor ruta…');
              const routeRes = await buildAtlasVoiceRoute({
                originText: aiJson.origin || null,
                destinationText: aiJson.destination,
                mode: aiJson.travelMode || 'driving'
              });
              if (routeRes) {
                setAtlasRouteCard(routeRes);
                setRouteMapTab(
                  routeRes.mode === 'walking' ? 'walking' : routeRes.mode === 'driving' ? 'driving' : 'transit'
                );
                setAtlasReplyText(`🗺️ ${routeRes.spokenReply}`);
                pushAtlasVoiceTurn('atlas', routeRes.spokenReply);
                await speakPiperHostLine(routeRes.spokenReply, true);
                return;
              }
            }
            // Herramienta unificada: Clima real en vivo (Open-Meteo)
            if (aiJson.action === 'weather') {
              const qWeather = `${aiJson.city || ''} ${aiJson.day === 'tomorrow' ? 'mañana' : 'hoy'}`.trim();
              const weatherReply = await fetchLiveWeatherVoiceAnswer(qWeather || cleanRaw);
              setAtlasReplyText(`🌦️ ${weatherReply}`);
              pushAtlasVoiceTurn('atlas', weatherReply);
              await speakPiperHostLine(weatherReply, true);
              return;
            }
            // Herramienta unificada: Abrir secciones de YOUAPP (TV en vivo, Reels, Lecturas, Señales, YouMusic, Onda Viva, Cine)
            if (aiJson.action === 'open_section' && aiJson.section) {
              const routeMap: Record<string, string> = {
                mitv_live: '/mitv?tab=live',
                reels: '/reels',
                lecturas: '/lecturas',
                senales: '/senales',
                youmusic: '/youmusic',
                ondas: '/ondas',
                cine: '/cine'
              };
              const targetRoute = routeMap[aiJson.section];
              if (targetRoute) {
                if (chatModeRef.current) setChatMode(false);
                void speakPiperHostLine(aiJson.reply, true);
                navigate(targetRoute);
                return;
              }
            }
            // Si en medio de la charla pidió reproducir algo, salimos del Modo Charla y lanzamos la señal
            if (chatModeRef.current) setChatMode(false);
            if (!aiMisreadAsGreeting) {
              void speakPiperHostLine(aiJson.reply, true);
            }
            if (
              aiJson.action === 'gems' &&
              !/\b(solista|mujer|mujeres|femenin[ao]s?|cantante|negra|negras|diva|trompeta|pianista|francesa)\b/i.test(low)
            ) {
              await handleLaunchHiddenGems(aiJson.theme || aiJson.topic || low);
              return;
            }
            if (aiJson.action === 'surprise') {
              await handleAcceptSurpriseSignal(true);
              return;
            }
            if (aiJson.action === 'dj') {
              await handleLaunchAgeDj();
              return;
            }
            if (aiJson.action === 'briefing') {
              void toggleHomeDailyBriefing(setBriefing, () => void handleAcceptSurpriseSignal(true));
              return;
            }
            if (aiJson.topic) aiTopic = aiJson.topic;
            if (aiJson.style) aiStyle = aiJson.style;
          }
        } catch {
          // fallback silencioso al router local ATLAS
        }
      }

      // Extraer tema limpio sacando muletillas habladas (tanto del audio crudo como de aiTopic si vino de Gemini)
      const stripWaveCommandPrefix = (rawText: string) =>
        rawText
          .replace(/^(hola\s+atlas[,.\s]*|atlas[,.\s]*|che\s+atlas[,.\s]*)/i, '')
          .replace(
            /^(armame|arm[aá]|armar|arme|haceme|hac[eé]|hacer|hazme|haz|tirame|tir[aá]|traeme|trae|lanzame|lanz[aá]|generame|gener[aá]|poneme|ponme|pon[eé]|poner|quiero ver|quiero escuchar|quiero|buscame|busca|dame|pasame|creame|cre[aá]|crear|mostrame)\s+/i,
            ''
          )
          .replace(
            /^(una?\s+|unas?\s+)?(nueva\s+|nuevo\s+|nuevas\s+)?(ondas?|onde|se[ñn]al(?:es)?|lista|canal|radio|b[oó]veda)(\s+nueva|\s+nuevo|\s+nuevas)?\s+(de\s+|con\s+|sobre\s+)?/i,
            ''
          )
          .replace(/^(videos\s+de|algo\s+de|una\s+nueva\s+de|nueva\s+de)\s+/i, '')
          .replace(/^([uú]ltimas?\s+noticias?\s+de|lo\s+[uú]ltimo\s+de|actualidad\s+de|novedades\s+de)\s+/i, '')
          .trim();

      const topic = stripWaveCommandPrefix(cleanRaw);
      const cleanedAiTopic = aiTopic ? stripWaveCommandPrefix(aiTopic) : '';

      const rawFinalTopic = cleanedAiTopic || (topic.length >= 2 ? topic : cleanRaw);
      // Corrección fonética/ortográfica común en español: "roxana" -> "Rosana" (cantautora) salvo que mencione apellido (ej. Kreimer/Carabajal)
      const normalizedPhoneticTopic = /^\s*(?:grandes\s+[eé]xitos\s+de\s+|canciones\s+de\s+|m[uú]sica\s+de\s+)?roxana\s*$/i.test(
        rawFinalTopic
      )
        ? 'Rosana'
        : rawFinalTopic;
      const finalTopic = /^(noticias?|ultimas?\s+noticias?|noticias?\s+ultimas?|noticiero|noticias?\s+de\s+hoy|ultimo\s+momento)$/i.test(
        normalizedPhoneticTopic
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .trim()
      )
        ? 'noticias argentina hoy'
        : normalizedPhoneticTopic;
      const detectedStyle: 'noticias' | 'documental' | 'pelicula' | 'musica' | 'general' =
        aiStyle ||
        (normalizedPhoneticTopic === 'Rosana'
          ? 'musica'
          : /\b(pelicula|peliculas|cine|film|thriller|suspenso|comedia)\b/.test(low)
            ? 'pelicula'
            : /\b(documental|documentales|historia|universo|ciencia|naturaleza|patagonia)\b/.test(low)
              ? 'documental'
              : /\b(noticia|noticias|noticiero|actualidad|ultimo momento|ultimas noticias|lo ultimo|novedades|de hoy|economia|politica|deportes hoy)\b/.test(low)
                ? 'noticias'
                : /\b(musica|rock|recital|recitales|canciones|cumbia|cumbias|cuarteto|salsa|bachata|reggaeton|regueton|trap|rap|hip hop|urbano|urbana|funk|disco|soul|reggae|dub|ska|pop|metal|punk|indie|electronica|techno|house|trance|ambient|balada|baladas|bolero|boleros|ranchera|rancheras|mariachi|corrido|corridos|vallenato|merengue|chamame|zamba|chacarera|samba|bossa|mpb|flamenco|fado|country|gospel|opera|clasica|chanson|kpop|city pop|afrobeat|piano|guitarra|queen|redondos|guns|mercedes sosa|leon gieco|soda|charly|tango|folklore|folclore|jazz|blues|rosana|roxana)\b/.test(
                      low
                    )
                  ? 'musica'
                  : 'general');

      // Saltos Inteligentes por Voz (0 IA): más tranqui / más arriba / salto de década / salto de país
      const homeSmartJump = parseAtlasSmartJumpCommand(cleanRaw);
      if (homeSmartJump && homeSmartJump.kind !== 'story') {
        setAtlasReplyText('🧠 ATLAS preparando tu salto inteligente…');
        const jumpRes = await executeAtlasSmartJump(homeSmartJump, 12).catch(() => null);
        if (jumpRes && jumpRes.signal.schedule.length > 0) {
          useSignalStore.getState().setSignal(jumpRes.signal, { saveToOwn: false });
          setAtlasReplyText(`✨ ${jumpRes.spokenReply}`);
          pushAtlasVoiceTurn('atlas', jumpRes.spokenReply);
          void speakPiperHostLine(jumpRes.spokenReply, true);
          navigate(`/misenal1?signal=${encodeURIComponent(jumpRes.signal.id)}&autoplay=1`);
          return;
        }
      }

      // Ondas 18D por Clima, Momento, Energía y Textura (aprovecha las 9.882+ joyas Diamante entendidas en 18D)
      const mood18dIntent = detectAtlasMood18dIntent(cleanRaw);
      if (mood18dIntent) {
        setAtlasReplyText(`✨ ${mood18dIntent.spokenIntro}`);
        const moodSig = await buildAtlasMood18dSignal(mood18dIntent, 12).catch(() => null);
        if (moodSig && moodSig.schedule?.length) {
          useSignalStore.getState().setSignal(moodSig, { saveToOwn: false });
          pushAtlasVoiceTurn('atlas', mood18dIntent.spokenIntro);
          if (!aiSpokeAlready) void speakPiperHostLine(mood18dIntent.spokenIntro, true);
          navigate(`/misenal1?signal=${encodeURIComponent(moodSig.id)}&autoplay=1`);
          return;
        }
      }

      // Cerebro Cine 18D por Voz (época real + género cinéfilo + anti-spam, US$ 0)
      const cineVoiceIntent = parseCineVoiceIntent(cleanRaw);
      if (cineVoiceIntent) {
        setAtlasReplyText('🎬 ATLAS seleccionando tu función en Cine Oro 18D…');
        const cineRes = await buildCineOroSignal({
          targetCount: 10,
          epoca: cineVoiceIntent.epoca,
          genero: cineVoiceIntent.genero
        }).catch(() => null);
        if (cineRes && cineRes.signal.schedule?.length) {
          useSignalStore.getState().setSignal(cineRes.signal, { saveToOwn: false });
          setAtlasReplyText(`🎬 ${cineRes.curatorIntro}`);
          pushAtlasVoiceTurn('atlas', cineRes.curatorIntro);
          if (!aiSpokeAlready) void speakPiperHostLine(cineRes.curatorIntro, true);
          navigate(`/misenal1?signal=${encodeURIComponent(cineRes.signal.id)}&autoplay=1`);
          return;
        }
      }

      // Bóvedas curadas por nombre (Diamante, Platino, Oro, Joyas, Cine Diamante/Oro, Cumbias, Cuarteto, Trap, Rap, Urbano)
      const directHomeVault = matchVaultFromSpokenText(finalTopic);
      if (directHomeVault) {
        setAtlasReplyText(`💎 Armando nueva onda «${directHomeVault.label}»…`);
        const vaultSignal = await buildCuratedVaultSignal(directHomeVault);
        if (vaultSignal && vaultSignal.schedule?.length) {
          useSignalStore.getState().setSignal(vaultSignal, { saveToOwn: false });
          const okMsg = `Te armé una nueva onda de ${vaultSignal.name}. Ya está al aire en tu señal.`;
          setAtlasReplyText(`💎 ${okMsg}`);
          void speakPiperHostLine(okMsg, true);
          navigate(`/misenal1?signal=${encodeURIComponent(vaultSignal.id)}&autoplay=1`);
          return;
        }
      }

      if (!aiSpokeAlready) {
        const replyStart = `Perfecto, ya te armo una onda de ${finalTopic}. En segundos salimos al aire.`;
        setAtlasReplyText(replyStart);
        void speakPiperHostLine(replyStart, true);
      }

      // Búsqueda semántica vectorial (pgvector + puntaje aprendido) para climas/emociones musicales
      const isAtmosphericMusicAsk =
        detectedStyle === 'musica' &&
        /\b(nostalg|melancol|triste|alegre|suave|calido|cálido|vino|noche|tarde|manana|mañana|lluvia|guitarra|piano|saxo|bandoneon|bandoneón|instrumental|romantic|romántic|viaje|ruta|playa|atardecer|cafe|café|vinilo|raro|exquisit|energia|energía|bailar)\b/i.test(
          low
        );
      if (isAtmosphericMusicAsk) {
        const vecHits = await searchAtlasSemanticVectors(finalTopic, 16);
        if (vecHits.length >= 6) {
          const vecDraft = {
            id: `atlas-vec-${Date.now()}`,
            title: `🧠 ATLAS · ${finalTopic}`,
            subtitle: `Curaduría semántica vectorial (${vecHits.length} joyas afines)`,
            topic: finalTopic,
            style: 'musica' as const,
            videos: vecHits.slice(0, 12).map((v, idx) => ({
              videoId: v.video_id,
              provider: 'youtube' as const,
              title: v.title,
              channelName: v.creator_name,
              thumbnailUrl: v.thumbnail_url || `https://i.ytimg.com/vi/${v.video_id}/hqdefault.jpg`,
              durationSec: v.duration_seconds || 260,
              role: idx === 0 ? 'apertura' : idx === 11 ? 'cierre' : 'desarrollo'
            }))
          } as any;
          const sig = convertAtlasDraftToCustomSignal(vecDraft, `🧠 ${finalTopic}`, {
            subtitle: `Búsqueda semántica ATLAS · aprende de tus gustos`,
            visibility: 'public'
          });
          recordAtlasTaste(finalTopic, 'musica');
          useSignalStore.getState().setSignal(sig, { saveToOwn: false });
          const doneMsg = `Listo, armé tu onda semántica de ${finalTopic}.`;
          setAtlasReplyText(doneMsg);
          void speakPiperHostLine(doneMsg, true);
          navigate(`/misenal1?signal=${encodeURIComponent(sig.id)}&autoplay=1`);
          return;
        }
      }

      let draft = await buildAtlasDraftSignal({
        topic: finalTopic,
        style: detectedStyle,
        count: 18,
        bypassCache: true
      });
      // Garantía de 12 videos exactos: si el draft devolvió menos de 12 videos (o 0), completar con YouTube + auto-corrección
      if (!draft || (draft.videos?.length || 0) < 12) {
        let searchTerm = finalTopic;
        const isMusicOrArtist = detectedStyle === 'musica' || detectedStyle === 'general';
        const [directPrimary, directSecondary] = await Promise.all([
          searchYouTubeVideos(
            isMusicOrArtist ? `${searchTerm} canciones oficial` : searchTerm,
            24,
            { sortByDate: detectedStyle === 'noticias', gl: 'AR' }
          ).catch(() => []),
          isMusicOrArtist
            ? searchYouTubeVideos(`${searchTerm} en vivo grandes exitos`, 24, { gl: 'AR' }).catch(() => [])
            : Promise.resolve([])
        ]);
        let directHits = [...directPrimary, ...directSecondary];
        if ((draft?.videos?.length || 0) === 0 && directHits.length === 0 && supabaseUrl) {
          try {
            const base = String(supabaseUrl).trim().replace(/\/+$/, '');
            const fixRes = await fetch(`${base}/functions/v1/lecturas-rss?mode=atlas-chat`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(supabaseAnonKey ? { apikey: supabaseAnonKey } : {})
              },
              body: JSON.stringify({
                prompt: `Alguien dictó por voz en Argentina "${finalTopic}" y no hubo resultados. ¿Qué creador, artista o tema real quiso decir? Ponelo en topic.`,
                context: 'home'
              }),
              signal: AbortSignal.timeout(4500)
            });
            const fixJson = await fixRes.json().catch(() => null);
            if (fixJson?.ok && fixJson.topic && fixJson.topic.toLowerCase() !== finalTopic.toLowerCase()) {
              searchTerm = fixJson.topic;
              directHits = await searchYouTubeVideos(searchTerm, 24, {
                sortByDate: detectedStyle === 'noticias',
                gl: 'AR'
              }).catch(() => []);
            }
          } catch {
            // ignore
          }
        }
        const existingVideos = Array.isArray(draft?.videos) ? [...draft.videos] : [];
        const seenIds = new Set(existingVideos.map((v) => v.videoId));
        const seenKeys = new Set<string>();
        for (const v of existingVideos) {
          for (const k of extractDailyTrackKeys(v.title || '')) seenKeys.add(k);
        }
        const servedState = getTodayServedMusicState();
        const validDirect = directHits
          .filter((v) => v?.videoId && /^[A-Za-z0-9_-]{11}$/.test(v.videoId))
          .filter((v) => !/\b(entrevista|interview|reportaje|charla|podcast|reaccion|reaction|tutorial|karaoke|cover)\b/i.test(v.title || ''));
        const orderedDirect = [
          ...validDirect.filter((v) => !isTrackServedToday(v.videoId, v.title || '', servedState)),
          ...validDirect.filter((v) => isTrackServedToday(v.videoId, v.title || '', servedState))
        ];
        for (const v of orderedDirect) {
          if (existingVideos.length >= 16) break;
          if (seenIds.has(v.videoId)) continue;
          const keys = extractDailyTrackKeys(v.title || '');
          if (keys.some((k) => seenKeys.has(k))) continue;
          seenIds.add(v.videoId);
          for (const k of keys) seenKeys.add(k);
          existingVideos.push({
            videoId: v.videoId,
            provider: 'youtube',
            title: v.title || searchTerm,
            channelName: v.channelTitle || 'YouTube',
            thumbnailUrl: v.thumbnail || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
            durationSec: 260,
            role: existingVideos.length === 0 ? 'apertura' : existingVideos.length >= 11 ? 'cierre' : 'desarrollo'
          } as any);
        }
        // Si pidió una canción puntual (ej. "Despacito") y tras dedupe quedaron < 12 videos únicos,
        // conservar el tema pedido en el puesto #1 y completar hasta 12 con la Onda Puente de Generaciones y Países
        if (existingVideos.length > 0 && existingVideos.length < 12 && isMusicOrArtist) {
          const bridgeFill = await buildGenerationalBridgeDjSignal(12).catch(() => null);
          const bridgeBlocks = bridgeFill?.signal?.schedule || [];
          for (const blk of bridgeBlocks) {
            if (existingVideos.length >= 12) break;
            const ci: any = blk?.contentItem;
            const vid = String(ci?.providerId || ci?.id || '').trim();
            if (!/^[A-Za-z0-9_-]{11}$/.test(vid) || seenIds.has(vid)) continue;
            const bTitle = String(ci?.title || '').trim();
            const keys = extractDailyTrackKeys(bTitle);
            if (keys.some((k) => seenKeys.has(k))) continue;
            seenIds.add(vid);
            for (const k of keys) seenKeys.add(k);
            existingVideos.push({
              videoId: vid,
              provider: 'youtube',
              title: bTitle,
              channelName: String(ci?.channelTitle || ci?.channelName || 'ATLAS DJ'),
              thumbnailUrl: ci?.thumbnailUrl || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
              durationSec: Number(ci?.durationSec || 240),
              djReason: ci?.djReason,
              role: existingVideos.length >= 11 ? 'cierre' : 'desarrollo'
            } as any);
          }
        }
        if (existingVideos.length > 0) {
          draft = draft
            ? { ...draft, videos: existingVideos }
            : ({
                id: `voice-direct-${Date.now()}`,
                title: `ATLAS · ${searchTerm}`,
                subtitle: `Onda de ${searchTerm} · ${Math.min(12, existingVideos.length)} videos`,
                topic: searchTerm,
                style: detectedStyle,
                videos: existingVideos
              } as any);
        }
      }
      if (draft && draft.videos.length > 0) {
        recordAtlasTaste(finalTopic, detectedStyle);
        const rawSig = convertAtlasDraftToCustomSignal(draft, `ATLAS · ${finalTopic}`, {
          subtitle: `Pedida por voz · 12 videos curados`,
          visibility: 'public'
        });
        const sig = {
          ...rawSig,
          schedule: (rawSig.schedule || []).slice(0, 12)
        };
        useSignalStore.getState().setSignal(sig, { saveToOwn: false });
        const replyDone = `Listo, tu señal de ${finalTopic} ya está al aire.`;
        setAtlasReplyText(replyDone);
        void speakPiperHostLine(replyDone, true);
        navigate(`/misenal1?signal=${encodeURIComponent(sig.id)}&autoplay=1`);
      } else {
        const replyEmpty = `No llegué a entender o encontrar videos de «${finalTopic}». ¿Me lo repetís o querés que te recomiende música?`;
        setAtlasReplyText(`🎙️ ${replyEmpty}`);
        pushAtlasVoiceTurn('atlas', replyEmpty);
        await speakPiperHostLine(replyEmpty, true);
        window.setTimeout(() => {
          if (!atlasListening) {
            toggleAtlasVoiceListener();
          }
        }, 360);
      }
    } catch {
      const replyErr = 'Hubo un problema buscando tu señal. Probá de nuevo.';
      setAtlasReplyText(replyErr);
      void speakPiperHostLine(replyErr, true);
    } finally {
      setAtlasVoiceBusy(false);
    }
  };

  const startWebSpeechFallback = () => {
    const SpeechRec =
      typeof window !== 'undefined'
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;

    if (!SpeechRec) {
      const msg = 'Tu navegador no soporta micrófono por voz. Tocá «Escribir pedido» abajo y lo armo al instante.';
      setAtlasReplyText(msg);
      void speakPiperHostLine(msg, true);
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'es-AR';
      rec.interimResults = true;
      rec.maxAlternatives = 5;
      rec.continuous = true;
      voiceRecRef.current = rec;

      const liveCtx = getAtlasVoiceContext();
      const extraTerms = [
        ...loadQuickContacts().map((c) => c.name),
        liveCtx.activeArtist,
        liveCtx.previousArtist,
        liveCtx.lastTopic
      ].filter(Boolean);

      let latestText = '';
      let handledFinal = false;
      let silenceTimer: number | null = null;
      const clearSilenceTimer = () => {
        if (silenceTimer !== null) {
          window.clearTimeout(silenceTimer);
          silenceTimer = null;
        }
      };
      const commitFinalTranscript = () => {
        clearSilenceTimer();
        if (latestText && !handledFinal) {
          handledFinal = true;
          try {
            rec.stop();
          } catch {
            // ignore
          }
          setAtlasListening(false);
          setVoiceLevel(0);
          void handleAtlasVoiceOrder(latestText);
        }
      };

      rec.onstart = () => {
        setAtlasListening(true);
        setVoiceLevel(0.25);
        setAtlasTranscript('');
        setAtlasReplyText('Te escucho… pedime cualquier música, tango, joyas ocultas o noticia.');
      };

      rec.onspeechstart = () => setVoiceLevel(0.85);
      rec.onspeechend = () => setVoiceLevel(0.2);

      rec.onresult = (event: any) => {
        setVoiceLevel(0.95);
        const parts: string[] = [];
        for (let i = 0; i < event.results.length; i += 1) {
          const resList = event.results[i];
          const alts: Array<{ transcript: string; confidence?: number }> = [];
          for (let j = 0; j < resList.length; j += 1) {
            if (resList[j]?.transcript) {
              alts.push({ transcript: resList[j].transcript, confidence: resList[j].confidence });
            }
          }
          const best = pickBestSpeechHypothesis(alts, extraTerms);
          if (best) parts.push(best);
        }
        latestText = parts.join(' ').replace(/\s+/g, ' ').trim();
        if (latestText) {
          setAtlasTranscript(latestText);
          clearSilenceTimer();
          // Espera inteligente de 1.35 s de silencio para no cortar frases con pausas naturales
          silenceTimer = window.setTimeout(commitFinalTranscript, 1350);
        }
      };

      rec.onerror = (ev: any) => {
        clearSilenceTimer();
        const errCode = String(ev?.error || '');
        setAtlasListening(false);
        setVoiceLevel(0);
        if (!handledFinal) {
          if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
            setAtlasReplyText('Permití el micrófono en el candado del navegador para hablar con ATLAS.');
          } else if (errCode === 'no-speech') {
            setAtlasReplyText('No escuché voz. Tocá la señal y hablá cerca del micrófono.');
          } else {
            setAtlasReplyText('No pude escucharte. Tocá el ícono de señal y probá de nuevo.');
          }
        }
      };

      rec.onend = () => {
        clearSilenceTimer();
        setAtlasListening(false);
        setVoiceLevel(0);
        if (latestText && !handledFinal) {
          handledFinal = true;
          void handleAtlasVoiceOrder(latestText);
        }
      };

      rec.start();
    } catch {
      setAtlasListening(false);
      setAtlasReplyText('Permití el micrófono para hablar con ATLAS.');
    }
  };

  const toggleAtlasVoiceListener = () => {
    // Barge-in natural: si ATLAS está hablando o procesando, cortar su voz en 0 ms y abrir el micrófono en el mismo toque
    if (atlasVoiceBusy) {
      stopHomeDailyBriefing(setBriefing);
      stopPiperHostLine();
      setAtlasVoiceBusy(false);
    }
    if (atlasListening && voiceRecRef.current) {
      try {
        voiceRecRef.current.stop();
      } catch {
        // ignore
      }
      setAtlasListening(false);
      setVoiceLevel(0);
      return;
    }

    stopHomeDailyBriefing(setBriefing);
    stopPiperHostLine();
    playAtlasChime('start');

    // Motor primario instantáneo: SpeechRecognition nativo (transcripción en tiempo real, 0 ms)
    const hasWebSpeech =
      typeof window !== 'undefined' &&
      Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
    if (hasWebSpeech) {
      startWebSpeechFallback();
      return;
    }

    // Respaldo profesional (Deepgram Nova-2) solo para navegadores sin Web Speech (Firefox / Safari)
    if (isAtlasProMicSupported()) {
      voiceRecRef.current = startAtlasProMic({
        onStart: () => {
          setAtlasListening(true);
          setAtlasTranscript('');
          setAtlasReplyText('Escuchando… hablá ahora.');
        },
        onLevel: (lvl) => setVoiceLevel(lvl),
        onTranscribing: () => {
          setAtlasListening(false);
          setVoiceLevel(0);
          setAtlasReplyText('Entendiendo tu pedido…');
        },
        onTranscript: (text) => {
          setAtlasTranscript(text);
          void handleAtlasVoiceOrder(text);
        },
        onError: (_code, msg) => {
          setAtlasListening(false);
          setVoiceLevel(0);
          setAtlasReplyText(msg);
        },
        onEnd: () => {
          setAtlasListening(false);
          setVoiceLevel(0);
        }
      });
      return;
    }

    startWebSpeechFallback();
  };

  const handleLaunchAgeDj = async () => {
    if (buildingDj || buildingSurpriseRef.current) return;
    stopHomeDailyBriefing(setBriefing);
    stopPiperHostLine();
    playAtlasChime('start');
    setBuildingDj(true);
    setAtlasReplyText('🎛️ Armando tu Onda DJ · Puente de Generaciones…');
    try {
      let res = await buildGenerationalBridgeDjSignal(12);
      if (!res) {
        const piperCfg = loadPiperProfileConfig();
        const { ageRange, gender } = inferUserDemographics(
          piperCfg,
          (user?.user_metadata as Record<string, unknown> | undefined) || null
        );
        res = await buildAgeDjMusicSignal({ ageRange, gender, targetCount: 12 });
      }
      if (res) {
        useSignalStore.getState().setSignal(res.signal, { saveToOwn: false });
        const top3 = res.artists.slice(0, 3).join(', ');
        void speakPiperHostLine(
          `Arranca tu Onda Puente de Generaciones y Países, de los clásicos a hoy sin fronteras, con ${top3}. ¡Que suene fuerte!`,
          true
        );
        navigate(`/misenal1?signal=${encodeURIComponent(res.signal.id)}&autoplay=1`);
      }
    } catch {
      // silent
    } finally {
      setBuildingDj(false);
    }
  };

  const handleAcceptSurpriseSignal = async (autoFromBriefing = false) => {
    if (buildingSurpriseRef.current) return;
    buildingSurpriseRef.current = true;
    if (!autoFromBriefing) {
      stopHomeDailyBriefing(setBriefing);
    stopPiperHostLine();
    playAtlasChime('start');
    }
    setBuildingSurprise(true);
    if (!autoFromBriefing) {
      void speakPiperHostLine(
        'Dale, te armo una señal sorpresa con los mejores videos de música, documentales y cine. En segundos arrancamos.',
        true
      );
    }
    try {
      const piperCfg = loadPiperProfileConfig();
      const { ageRange, gender } = inferUserDemographics(
        piperCfg,
        (user?.user_metadata as Record<string, unknown> | undefined) || null
      );
      const demo = buildDemographicSurpriseTopics(ageRange, gender);
      const djMusic = pickDjMusicQueryForAge(ageRange, gender);

      let [musicDraft, docDraft, movieDraft] = await Promise.all([
        buildAtlasDraftSignal({
          topic: djMusic.query || demo.musicTopic,
          style: 'musica',
          targetCount: 6
        }).catch(() => null),
        buildAtlasDraftSignal({
          topic: demo.docTopic,
          style: 'documental',
          targetCount: 6
        }).catch(() => null),
        buildAtlasDraftSignal({
          topic: demo.movieTopic,
          style: 'pelicula',
          targetCount: 6
        }).catch(() => null)
      ]);

      // Respaldo garantizado si algún subtema específico vino vacío
      if (!musicDraft?.videos?.length && !docDraft?.videos?.length && !movieDraft?.videos?.length) {
        [musicDraft, docDraft, movieDraft] = await Promise.all([
          buildAtlasDraftSignal({ topic: 'rock nacional', style: 'musica', targetCount: 6 }).catch(() => null),
          buildAtlasDraftSignal({ topic: 'documentales', style: 'documental', targetCount: 6 }).catch(() => null),
          buildAtlasDraftSignal({ topic: 'peliculas completas', style: 'pelicula', targetCount: 6 }).catch(() => null)
        ]);
      }

      // Evitar repetir los últimos 48 videos mostrados en señales sorpresa anteriores
      const SEEN_KEY = 'youapp_surprise_seen_v1';
      let recentSeenIds: string[] = [];
      try {
        const raw = localStorage.getItem(SEEN_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) recentSeenIds = parsed.map(String);
      } catch {
        recentSeenIds = [];
      }
      const recentSet = new Set(recentSeenIds);

      const pickTopDiverse = (
        draft: Awaited<ReturnType<typeof buildAtlasDraftSignal>> | null,
        maxCount: number,
        usedIds: Set<string>
      ) => {
        if (!draft || !draft.videos?.length) return [];
        const pool = [...draft.videos].filter((v) => v.videoId && !usedIds.has(v.videoId));
        // Priorizar videos que NO salieron en sorpresas recientes, con mezcla dinámica en el top
        const fresh = pool.filter((v) => !recentSet.has(v.videoId));
        const ordered = (fresh.length >= maxCount ? fresh : [...fresh, ...pool.filter((v) => recentSet.has(v.videoId))])
          .sort((a, b) => Number(b.viewCount || 0) - Number(a.viewCount || 0));
        // Tomar top 12 candidatos y mezclar levemente para que cada señal sea distinta
        const topSlice = ordered.slice(0, Math.max(maxCount * 3, 10));
        for (let i = topSlice.length - 1; i > 0; i -= 1) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmp = topSlice[i];
          topSlice[i] = topSlice[j];
          topSlice[j] = tmp;
        }
        const seenCh = new Set<string>();
        const out: typeof topSlice = [];
        const rest: typeof topSlice = [];
        for (const v of topSlice) {
          const chKey = String(v.channelTitle || '').toLowerCase().trim();
          if (chKey && !seenCh.has(chKey)) {
            seenCh.add(chKey);
            out.push(v);
          } else {
            rest.push(v);
          }
        }
        const chosen = [...out, ...rest].slice(0, maxCount);
        chosen.forEach((v) => usedIds.add(v.videoId));
        return chosen;
      };

      const usedIds = new Set<string>();
      const topMusic = pickTopDiverse(musicDraft, 4, usedIds);
      const topDocs = pickTopDiverse(docDraft, 4, usedIds);
      const topMovies = pickTopDiverse(movieDraft, 4, usedIds);

      // Intercalar: Música -> Documental -> Película para una señal variada de primer nivel
      const bestVideos: typeof topMusic = [];
      for (let i = 0; i < 4; i++) {
        if (topMusic[i]) bestVideos.push(topMusic[i]);
        if (topDocs[i]) bestVideos.push(topDocs[i]);
        if (topMovies[i]) bestVideos.push(topMovies[i]);
      }

      try {
        const nextSeen = [...recentSeenIds, ...bestVideos.map((v) => v.videoId)].slice(-48);
        localStorage.setItem(SEEN_KEY, JSON.stringify(nextSeen));
      } catch {
        // ignore
      }

      const baseDraft = musicDraft || docDraft || movieDraft;
      if (baseDraft && bestVideos.length > 0) {
        const sig = convertAtlasDraftToCustomSignal(
          { ...baseDraft, videos: bestVideos },
          'Sorpresa YOUAPP · Música, Documentales y Cine',
          {
            subtitle: `Curaduría automática ATLAS · ${topMusic.length} música · ${topDocs.length} documentales · ${topMovies.length} películas`,
            visibility: 'public'
          }
        );
        useSignalStore.getState().setSignal(sig, { saveToOwn: false });
        stopHomeDailyBriefing(setBriefing);
    stopPiperHostLine();
    playAtlasChime('start');
        void speakPiperHostLine(
          'Listo, tu señal sorpresa de música, documentales y cine ya está al aire.',
          true
        );
        navigate(`/misenal1?signal=${encodeURIComponent(sig.id)}&autoplay=1`);
      }
    } catch {
      // silent
    } finally {
      buildingSurpriseRef.current = false;
      setBuildingSurprise(false);
    }
  };
  useEffect(() => {
    return () => {
      stopHomeDailyBriefing();
    };
  }, []);
  const [socialGraph, setSocialGraph] = useState<YouAppSocialGraph>(() => loadSocialGraph());
  const [writtenGroups, setWrittenGroups] = useState<PortalLatestGroup[]>(
    () => loadCachedPortalsLatest() || []
  );
  const [freeEbooks, setFreeEbooks] = useState<FreeEbookItem[]>(
    () => loadCachedFeaturedEbooks() || []
  );
  const [failedEbookCovers, setFailedEbookCovers] = useState<Record<string, boolean>>({});
  const [cineMovies, setCineMovies] = useState<
    Array<{
      id: string;
      videoId: string;
      title: string;
      creator: string;
      thumb: string;
      url: string;
      duration: string;
    }>
  >([]);
  const signalsTrackRef = useRef<HTMLDivElement | null>(null);
  const countryMusicTrackRef = useRef<HTMLDivElement | null>(null);
  const cineTrackRef = useRef<HTMLDivElement | null>(null);
  const writtenTrackRef = useRef<HTMLDivElement | null>(null);
  const ebooksTrackRef = useRef<HTMLDivElement | null>(null);

  // Carga diferida debajo del pliegue: libera CPU y red en el primer segundo en celular
  const [belowFoldReady, setBelowFoldReady] = useState(false);
  useEffect(() => {
    if (belowFoldReady) return;
    let done = false;
    const activate = () => {
      if (done) return;
      done = true;
      setBelowFoldReady(true);
    };
    const onScroll = () => {
      if (window.scrollY > 100) activate();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    const timer = window.setTimeout(activate, 2200);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.clearTimeout(timer);
    };
  }, [belowFoldReady]);

  // Desplegable interactivo «Buen día / Buenas tardes / Buenas noches · Soy ATLAS IA»
  const [atlasGuideOpen, setAtlasGuideOpen] = useState(false);

  const atlasGreetingLabel = useMemo(() => {
    const hr = new Date().getHours();
    const baseGreeting = hr >= 6 && hr < 12 ? 'Buen día' : hr >= 12 && hr < 20 ? 'Buenas tardes' : 'Buenas noches';
    const rawName = String(loadPiperProfileConfig().userName || '').trim().split(/\s+/)[0] || '';
    return rawName ? `${baseGreeting}, ${rawName} · Soy ATLAS IA` : `${baseGreeting} · Soy ATLAS IA`;
  }, [user?.id]);

  // Placeholder vivo rotativo dentro de la barra Spotlight (enseña sin ocupar espacio)
  const SPOTLIGHT_PLACEHOLDERS = useMemo(
    () => [
      'Probá: "Buen día ATLAS"',
      'Probá: "tuve un día pesado, algo cálido"',
      'Probá: "poneme mis favoritos"',
      'Probá: "rock nacional de los 80"',
      'Probá: "¿cómo está el clima hoy?"',
      'Probá: "vienen amigos a comer, buena vibra"'
    ],
    []
  );
  const [placeholderIdx, setPlaceholderIdx] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => {
      setPlaceholderIdx((prev) => (prev + 1) % SPOTLIGHT_PLACEHOLDERS.length);
    }, 5200);
    return () => window.clearInterval(id);
  }, [SPOTLIGHT_PLACEHOLDERS.length]);

  const atlasGuideGroups = useMemo(
    () => [
      {
        title: 'Música y estado de ánimo',
        items: [
          { icon: '🎧', label: '¿Qué canción suena acá? (Shazam)', query: 'shazam' },
          { icon: '⚡', label: 'Tirame 3 ondas (o 2, 5, 10 temas)', query: 'tirame 3 ondas' },
          { icon: '🎛️', label: 'Rokola a medida (ej. 2 de Gieco, 2 de Charly, 2 de Pugliese)', query: 'dame 2 temas de leon gieco 2 de charly garcia y 2 de pugliese' },
          { icon: '❤️', label: 'Poneme mis favoritos guardados', query: 'poneme mis favoritos' },
          { icon: '😌', label: 'Tuve un día pesado, algo tranquilo', query: 'tuve un día durísimo, poneme algo que me abrace' },
          { icon: '🎉', label: 'Amigos a comer, buena vibra', query: 'vienen amigos a comer asado y quiero buena vibra' },
          { icon: '🎸', label: 'Rock nacional de los 80', query: 'poneme rock nacional de los 80' },
          { icon: '🎷', label: 'Jazz suave para la noche', query: 'poneme jazz suave para la noche' },
          { icon: '📈', label: 'Arrancá suave y subí energía', query: 'armame una onda que arranque suave y vaya subiendo la energia' },
          { icon: '🧠', label: 'Música para concentrarme', query: 'poneme musica para concentrarme sin distracciones' }
        ]
      },
      {
        title: 'En tu Señal (en vivo)',
        items: [
          { icon: '🎙️', label: '¿Qué tema suena? (ficha 18D)', query: 'que tema esta sonando' },
          { icon: '🎚️', label: 'Bajá un cambio / Subí el ritmo', prefill: 'bajá un cambio, ponelo más tranquilo' },
          { icon: '🎁', label: 'Dedicale este tema a…', prefill: 'dedicale esta canción a ' },
          { icon: '✨', label: 'Armá una nueva onda de…', prefill: 'armame una nueva onda de ' },
          { icon: '➕', label: 'Agregá un tema de…', prefill: 'agregá un tema de ' },
          { icon: '🌊', label: 'Música parecida (Resonancia)', query: 'poneme musica parecida a lo que estaba escuchando' },
          { icon: '🔖', label: 'Abrí Mis Listas', query: 'abrir mis listas' },
          { icon: '⏭️', label: 'Cambiar tema / poner otro', query: 'poneme otro tema' }
        ]
      },
      {
        title: 'Cine, noticias y día a día',
        items: [
          { icon: '☀️', label: 'Buen día ATLAS (clima + noticias + música)', query: 'buen dia atlas' },
          { icon: '🎬', label: 'Poneme una película clásica', query: 'poneme cine oro' },
          { icon: '📰', label: 'Leeme las noticias de hoy', query: 'leeme las ultimas noticias de infobae' },
          { icon: '🌤️', label: '¿Cómo está el clima hoy?', query: 'como esta el clima hoy' },
          { icon: '🔔', label: 'Agendame con música a las…', prefill: 'agendame a las 18 horas ' },
          { icon: '🗺️', label: '¿Cómo llego a…?', prefill: 'cómo llego a ' },
          { icon: '⏱️', label: 'Apagá en 30 minutos', query: 'apaga la musica en 30 minutos' },
          { icon: '💬', label: 'Charlemos un rato', query: 'hola atlas charlemos un rato' }
        ]
      }
    ],
    []
  );

  const activeLaunchMessage = buildingDiamante
    ? 'Preparando tu selección musical…'
    : buildingLatestNews
      ? 'Buscando últimas noticias en vivo…'
      : buildingCineOro
        ? 'Preparando Cinemateca ATLAS…'
        : buildingGems
          ? 'Curando joyas sin repeticiones…'
          : buildingDj
            ? 'Armando tu mezcla en la Rokola…'
            : buildingSurprise
              ? 'Armando tu Onda Sorpresa…'
              : '';

  useEffect(() => {
    if (!belowFoldReady) return;
    let cancelled = false;
    const qs = new URLSearchParams({
      select: 'video_id,provider_content_id,title,creator_name,thumbnail_url,thumbnail,url,duration_text,tags',
      tags: 'cs.{pelicula-verificada}',
      embeddable: 'eq.true',
      order: 'views.desc.nullslast',
      limit: '48'
    });
    fetch(`${supabaseUrl}/rest/v1/youapp_index?${qs.toString()}`, {
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${supabaseAnonKey}`
      }
    })
      .then((r) => (r.ok ? r.json() : []))
      .then((rows: any[]) => {
        if (cancelled || !Array.isArray(rows)) return;
        const mapped = rows
          .filter((row) => {
            const tags = Array.isArray(row.tags) ? row.tags : [];
            return !tags.includes('cine-spam') && !tags.includes('indice:spam');
          })
          .slice(0, 24)
          .map((row) => {
            const vid = String(row.provider_content_id || row.video_id || '').trim();
            if (!vid) return null;
            const thumb =
              /^[A-Za-z0-9_-]{11}$/.test(vid)
                ? `https://i.ytimg.com/vi/${vid}/mqdefault.jpg`
                : String(row.thumbnail_url || row.thumbnail || '').trim();
            const watchUrl =
              String(row.url || '').trim() ||
              (/^[A-Za-z0-9_-]{11}$/.test(vid) ? `https://www.youtube.com/watch?v=${vid}` : '');
            if (!watchUrl) return null;
            return {
              id: vid,
              videoId: vid,
              title: String(row.title || 'Película en español').trim(),
              creator: String(row.creator_name || 'Cine en Español').trim(),
              thumb,
              url: watchUrl,
              duration: String(row.duration_text || '').trim()
            };
          })
          .filter((m): m is NonNullable<typeof m> => Boolean(m));
        setCineMovies(mapped);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [belowFoldReady]);

  const scrollCineTrack = (dir: -1 | 1) => {
    const track = cineTrackRef.current;
    if (!track) return;
    const step = Math.max(240, Math.round(track.clientWidth * 0.78));
    track.scrollBy({ left: dir * step, behavior: 'smooth' });
  };

  useEffect(() => {
    if (!belowFoldReady) return;
    let cancelled = false;
    if (freeEbooks.length > 0) return;
    fetchFeaturedSpanishEbooks(14)
      .then((list) => {
        if (!cancelled && list.length > 0) setFreeEbooks(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [belowFoldReady, freeEbooks.length]);

  const scrollEbooksTrack = (dir: -1 | 1) => {
    const track = ebooksTrackRef.current;
    if (!track) return;
    const step = Math.max(220, Math.round(track.clientWidth * 0.78));
    track.scrollBy({ left: dir * step, behavior: 'smooth' });
  };

  useEffect(() => {
    let cancelled = false;
    if (writtenGroups.some((g) => g.items.length > 0)) return;
    fetchPortalsLatest(3)
      .then((groups) => {
        if (!cancelled && groups.length > 0) setWrittenGroups(groups);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [writtenGroups]);

  const writtenHeadlineCards = useMemo(() => {
    const picks: Array<{ portalId: string; portalName: string; item: LecturaItem }> = [];
    for (const g of writtenGroups) {
      if (!g.items || g.items.length === 0) continue;
      const withImg = g.items.find((it) => Boolean(it.thumbnailUrl));
      picks.push({
        portalId: g.portalId,
        portalName: g.portalName,
        item: withImg || g.items[0]
      });
    }
    return picks.sort((a, b) => {
      const ha = a.item.thumbnailUrl ? 1 : 0;
      const hb = b.item.thumbnailUrl ? 1 : 0;
      if (ha !== hb) return hb - ha;
      const ta = a.item.publishedAt ? Date.parse(a.item.publishedAt) || 0 : 0;
      const tb = b.item.publishedAt ? Date.parse(b.item.publishedAt) || 0 : 0;
      return tb - ta;
    });
  }, [writtenGroups]);

  const scrollWrittenTrack = (dir: -1 | 1) => {
    const track = writtenTrackRef.current;
    if (!track) return;
    const step = Math.max(240, Math.round(track.clientWidth * 0.78));
    track.scrollBy({ left: dir * step, behavior: 'smooth' });
  };

  const scrollCountryMusicTrack = (dir: -1 | 1) => {
    const track = countryMusicTrackRef.current;
    if (!track) return;
    track.scrollBy({ left: dir * Math.max(240, Math.round(track.clientWidth * 0.78)), behavior: 'smooth' });
  };

  const COUNTRY_MUSIC_CARDS = useMemo(
    () => [
      { id: 'ar', flag: '🇦🇷', country: 'Argentina', sub: 'Top 100 · Rock, Tango & Folklore', theme: 'top100-argentina', bg: 'linear-gradient(135deg, #0c4a6e 0%, #1e3a8a 55%, #0f172a 100%)', accent: '#38bdf8' },
      { id: 'uy', flag: '🇺🇾', country: 'Uruguay', sub: 'Top 100 · Rock, Candombe & Murga', theme: 'top100-uruguay', bg: 'linear-gradient(135deg, #0369a1 0%, #1e40af 55%, #0f172a 100%)', accent: '#60a5fa' },
      { id: 'br', flag: '🇧🇷', country: 'Brasil', sub: 'Top 100 · Bossa, MPB & Samba', theme: 'top100-brasil', bg: 'linear-gradient(135deg, #065f46 0%, #14532d 55%, #0f172a 100%)', accent: '#34d399' },
      { id: 'mx', flag: '🇲🇽', country: 'México', sub: 'Top 100 · Bolero, Rock & Ranchera', theme: 'top100-mexico', bg: 'linear-gradient(135deg, #065f46 0%, #7f1d1d 60%, #0f172a 100%)', accent: '#4ade80' },
      { id: 'co', flag: '🇨🇴', country: 'Colombia', sub: 'Top 100 · Salsa, Cumbia & Pop', theme: 'top100-colombia', bg: 'linear-gradient(135deg, #854d0e 0%, #1e3a8a 60%, #0f172a 100%)', accent: '#facc15' },
      { id: 'cl', flag: '🇨🇱', country: 'Chile', sub: 'Top 100 · Rock, Folklore & Indie', theme: 'top100-chile', bg: 'linear-gradient(135deg, #1e3a8a 0%, #991b1b 60%, #0f172a 100%)', accent: '#f87171' },
      { id: 'pe', flag: '🇵🇪', country: 'Perú', sub: 'Top 100 · Criolla, Chicha & Rock', theme: 'top100-peru', bg: 'linear-gradient(135deg, #991b1b 0%, #450a0a 60%, #0f172a 100%)', accent: '#fca5a5' },
      { id: 'py', flag: '🇵🇾', country: 'Paraguay', sub: 'Top 100 · Guarania, Arpa & Rock', theme: 'top100-paraguay', bg: 'linear-gradient(135deg, #991b1b 0%, #1e3a8a 60%, #0f172a 100%)', accent: '#93c5fd' },
      { id: 've', flag: '🇻🇪', country: 'Venezuela', sub: 'Top 100 · Salsa, Pop & Rock', theme: 'top100-venezuela', bg: 'linear-gradient(135deg, #854d0e 0%, #991b1b 60%, #0f172a 100%)', accent: '#fbbf24' },
      { id: 'pr', flag: '🇵🇷', country: 'Puerto Rico', sub: 'Top 100 · Salsa, Urbano & Pop', theme: 'top100-puerto-rico', bg: 'linear-gradient(135deg, #1d4ed8 0%, #991b1b 60%, #0f172a 100%)', accent: '#60a5fa' },
      { id: 'do', flag: '🇩🇴', country: 'Rep. Dominicana', sub: 'Top 100 · Bachata & Merengue', theme: 'top100-dominicana', bg: 'linear-gradient(135deg, #1e3a8a 0%, #7f1d1d 60%, #0f172a 100%)', accent: '#38bdf8' },
      { id: 'us', flag: '🇺🇸', country: 'Estados Unidos', sub: 'Top 100 · Soul, Jazz, Rock & Pop', theme: 'top100-usa', bg: 'linear-gradient(135deg, #1e3a8a 0%, #7f1d1d 60%, #0f172a 100%)', accent: '#93c5fd' },
      { id: 'gb', flag: '🇬🇧', country: 'Reino Unido', sub: 'Top 100 · Beatles, Queen & Britpop', theme: 'top100-uk', bg: 'linear-gradient(135deg, #312e81 0%, #881337 60%, #0f172a 100%)', accent: '#f43f5e' },
      { id: 'es', flag: '🇪🇸', country: 'España', sub: 'Top 100 · Flamenco, Pop & Clásicos', theme: 'top100-espana', bg: 'linear-gradient(135deg, #7f1d1d 0%, #9a3412 55%, #0f172a 100%)', accent: '#fb923c' },
      { id: 'it', flag: '🇮🇹', country: 'Italia', sub: 'Top 100 · Clásicos, Pop & Cantautores', theme: 'top100-italia', bg: 'linear-gradient(135deg, #115e59 0%, #134e4a 55%, #0f172a 100%)', accent: '#2dd4bf' },
      { id: 'fr', flag: '🇫🇷', country: 'Francia', sub: 'Top 100 · Chanson, French Touch & Cine', theme: 'top100-francia', bg: 'linear-gradient(135deg, #1e3a8a 0%, #312e81 55%, #0f172a 100%)', accent: '#818cf8' },
      { id: 'de', flag: '🇩🇪', country: 'Alemania', sub: 'Top 100 · Rock, Electrónica & Clásica', theme: 'top100-alemania', bg: 'linear-gradient(135deg, #3f3f46 0%, #854d0e 60%, #0f172a 100%)', accent: '#facc15' },
      { id: 'ie', flag: '🇮🇪', country: 'Irlanda', sub: 'Top 100 · U2, Folk & Rock Celta', theme: 'top100-irlanda', bg: 'linear-gradient(135deg, #065f46 0%, #9a3412 60%, #0f172a 100%)', accent: '#34d399' },
      { id: 'gr', flag: '🇬🇷', country: 'Grecia', sub: 'Top 100 · Bouzouki, Sirtaki & Pop', theme: 'top100-grecia', bg: 'linear-gradient(135deg, #0369a1 0%, #1e3a8a 55%, #0f172a 100%)', accent: '#38bdf8' },
      { id: 'tr', flag: '🇹🇷', country: 'Turquía', sub: 'Top 100 · Rock Anatolio & Pop', theme: 'top100-turquia', bg: 'linear-gradient(135deg, #991b1b 0%, #7f1d1d 55%, #0f172a 100%)', accent: '#fb7185' },
      { id: 'jp', flag: '🇯🇵', country: 'Japón', sub: 'Top 100 · City Pop, J-Rock & Jazz', theme: 'top100-japon', bg: 'linear-gradient(135deg, #701a75 0%, #3b0764 55%, #0f172a 100%)', accent: '#e879f9' },
      { id: 'kr', flag: '🇰🇷', country: 'Corea del Sur', sub: 'Top 100 · K-Pop, Indie & Bandas', theme: 'top100-corea', bg: 'linear-gradient(135deg, #4c1d95 0%, #9d174d 60%, #0f172a 100%)', accent: '#f472b6' },
      { id: 'au', flag: '🇦🇺', country: 'Australia', sub: 'Top 100 · AC/DC, Tame Impala & Pop', theme: 'top100-australia', bg: 'linear-gradient(135deg, #1e3a8a 0%, #065f46 60%, #0f172a 100%)', accent: '#38bdf8' },
      { id: 'ca', flag: '🇨🇦', country: 'Canadá', sub: 'Top 100 · Cohen, Weeknd & Rock', theme: 'top100-canada', bg: 'linear-gradient(135deg, #991b1b 0%, #3f3f46 60%, #0f172a 100%)', accent: '#f87171' },
      { id: 'cu', flag: '🇨🇺', country: 'Cuba & Caribe', sub: 'Top 100 · Son, Salsa & Bolero', theme: 'top100-cuba', bg: 'linear-gradient(135deg, #155e75 0%, #1e40af 55%, #0f172a 100%)', accent: '#22d3ee' },
      { id: 'pt', flag: '🇵🇹', country: 'Portugal', sub: 'Top 100 · Fado, Guitarra & Rock', theme: 'top100-portugal', bg: 'linear-gradient(135deg, #064e3b 0%, #7f1d1d 60%, #0f172a 100%)', accent: '#f87171' },
      { id: 'jm', flag: '🇯🇲', country: 'Jamaica', sub: 'Top 100 · Roots Reggae & Dub', theme: 'top100-jamaica', bg: 'linear-gradient(135deg, #365314 0%, #713f12 55%, #0f172a 100%)', accent: '#a3e635' },
      { id: 'af', flag: '🌍', country: 'África', sub: 'Top 100 · Afrobeat, Amapiano & Vinilo', theme: 'top100-africa', bg: 'linear-gradient(135deg, #78350f 0%, #92400e 55%, #0f172a 100%)', accent: '#fbbf24' },
      { id: 'th', flag: '🇹🇭', country: 'Tailandia', sub: 'Top 100 · Thai Rock, Pop & Molam', theme: 'top100-tailandia', bg: 'linear-gradient(135deg, #831843 0%, #4c1d95 55%, #0f172a 100%)', accent: '#f472b6' },
      { id: 'in', flag: '🇮🇳', country: 'India', sub: 'Top 100 · Bollywood, Sitar & Indie', theme: 'top100-india', bg: 'linear-gradient(135deg, #9a3412 0%, #713f12 55%, #0f172a 100%)', accent: '#facc15' }
    ],
    []
  );

  const scrollSignalsTrack = (dir: -1 | 1) => {
    const track = signalsTrackRef.current;
    if (!track) return;
    const step = Math.max(240, Math.round(track.clientWidth * 0.78));
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.scrollBy({
      left: dir * step,
      behavior: reduceMotion ? 'auto' : 'smooth'
    });
  };

  useEffect(() => {
    const syncFavs = () => setFavoriteIds(loadFavoriteSignalIds());
    const syncSocial = () => setSocialGraph(loadSocialGraph());
    window.addEventListener(FAVORITE_SIGNALS_CHANGED_EVENT, syncFavs);
    window.addEventListener(SOCIAL_GRAPH_CHANGED_EVENT, syncSocial);
    return () => {
      window.removeEventListener(FAVORITE_SIGNALS_CHANGED_EVENT, syncFavs);
      window.removeEventListener(SOCIAL_GRAPH_CHANGED_EVENT, syncSocial);
    };
  }, []);

  const joinedSignals = useMemo(() => {
    const out: Array<{
      id: string;
      name: string;
      route: string;
      thumbnailUrl?: string;
      videoCount?: number;
    }> = [];
    const seen = new Set<string>();
    for (const meta of socialGraph.followedSignalsMeta || []) {
      if (!meta?.id || seen.has(meta.id)) continue;
      seen.add(meta.id);
      out.push({
        id: meta.id,
        name: meta.name || 'Señal seguida',
        route: meta.route || `/misenal1?signal=${encodeURIComponent(meta.id)}`,
        thumbnailUrl: meta.thumbnailUrl,
        videoCount: meta.videoCount
      });
    }
    for (const fid of socialGraph.followedSignalIds || []) {
      if (!fid || seen.has(fid)) continue;
      const found100 = findSignal100ById(fid);
      if (found100) {
        seen.add(fid);
        out.push({
          id: found100.id,
          name: found100.title,
          route: `/misenal1?signal=${encodeURIComponent(found100.id)}`,
          thumbnailUrl: `https://i.ytimg.com/vi/${found100.coverVideoId}/hqdefault.jpg`,
          videoCount: found100.videos.length
        });
      }
    }
    return out.slice(0, 12);
  }, [socialGraph]);

  // Favoritas primero, luego selección destacada de las 100 Señales sin duplicar
  const featuredSignals = useMemo(() => {
    const out: Array<(typeof SIGNALS_100_CATALOG)[number] & { isFav?: boolean }> = [];
    const seen = new Set<string>();
    for (const fid of favoriteIds) {
      const found = findSignal100ById(fid);
      if (found && !seen.has(found.id)) {
        seen.add(found.id);
        out.push({ ...found, isFav: true });
      }
    }
    for (const sig of BASE_FEATURED_SIGNALS) {
      if (!seen.has(sig.id)) {
        seen.add(sig.id);
        out.push({ ...sig, isFav: false });
      }
    }
    return out.slice(0, 12);
  }, [favoriteIds]);

  return (
    <div className="home-layout">
      <div className="home-ambient-bg" aria-hidden="true" />
      <div className="home-ambient-veil" aria-hidden="true" />

      {/* ── TOP NAV (Estilo Apple: Logo + Explorar + Perfil) ── */}
      <nav className="home-navbar">
        <YouAppOfficialLogo theme="dark" />

        <div className="user-area" style={{ display: 'flex', alignItems: 'center', gap: 10, position: 'relative' }}>
          <button
            type="button"
            className={`home-explore-trigger ${exploreMenuOpen ? 'is-open' : ''}`}
            onClick={() => setExploreMenuOpen((v) => !v)}
            aria-expanded={exploreMenuOpen}
            aria-label="Explorar secciones de YOUAPP"
          >
            <span>Explorar</span>
          </button>

          {exploreMenuOpen && (
            <>
              <div
                className="home-explore-backdrop"
                onClick={() => setExploreMenuOpen(false)}
                aria-hidden="true"
              />
              <div className="home-explore-popover" role="menu">
                <div className="home-explore-grid">
                  <button type="button" onClick={() => { setExploreMenuOpen(false); navigate('/senales'); }}>
                    <Radio size={15} /><span>Señales</span>
                  </button>
                  <button type="button" onClick={() => { setExploreMenuOpen(false); navigate('/tele'); }}>
                    <Tv size={15} /><span>Modo TV Living</span>
                  </button>
                  <button type="button" onClick={() => { setExploreMenuOpen(false); navigate('/mitv'); }}>
                    <Tv size={15} /><span>MiTV</span>
                  </button>
                  <button type="button" onClick={() => { setExploreMenuOpen(false); navigate('/youmusic'); }}>
                    <Radio size={15} /><span>Radio / Audio</span>
                  </button>
                  <button type="button" onClick={() => { setExploreMenuOpen(false); navigate('/reels'); }}>
                    <Film size={15} /><span>Reels</span>
                  </button>
                  <button type="button" onClick={() => { setExploreMenuOpen(false); navigate('/lecturas'); }}>
                    <BookOpen size={15} /><span>Lecturas</span>
                  </button>
                  <button type="button" onClick={() => { setExploreMenuOpen(false); navigate('/my-lists'); }}>
                    <Bookmark size={15} /><span>Mis Listas</span>
                  </button>
                  <button type="button" onClick={() => { setExploreMenuOpen(false); navigate('/ondas'); }}>
                    <Waves size={15} /><span>Onda Viva</span>
                  </button>
                  <button type="button" onClick={() => { setExploreMenuOpen(false); navigate('/search'); }}>
                    <Search size={15} /><span>Buscar</span>
                  </button>
                </div>
                <div className="home-explore-divider" />
                <div className="home-explore-actions">
                  <button
                    type="button"
                    onClick={() => {
                      setExploreMenuOpen(false);
                      navigate('/disqueria');
                    }}
                  >
                    <Disc3 size={14} /><span>Disquería</span>
                  </button>
                  <button
                    type="button"
                    disabled={buildingEmotional}
                    onClick={() => {
                      setExploreMenuOpen(false);
                      setEmotionalModalOpen(true);
                    }}
                  >
                    <Sparkles size={14} /><span>Tu Onda Emocional</span>
                  </button>
                  <button
                    type="button"
                    disabled={buildingGems || buildingDiamante || buildingDj || buildingSurprise}
                    onClick={() => {
                      setExploreMenuOpen(false);
                      setAgeDjModalOpen(true);
                    }}
                  >
                    <Headphones size={14} /><span>Por Edad</span>
                  </button>
                  <button
                    type="button"
                    disabled={buildingTimeMachine}
                    onClick={() => {
                      setExploreMenuOpen(false);
                      setTimeMachineOpen(true);
                    }}
                  >
                    <Globe size={14} /><span>País × Década</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExploreMenuOpen(false);
                      void handleLaunchHiddenGems('musica oro');
                    }}
                  >
                    <Gem size={14} /><span>Música Oro</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExploreMenuOpen(false);
                      void handleAcceptSurpriseSignal();
                    }}
                  >
                    <Sparkles size={14} /><span>Sorprendeme</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExploreMenuOpen(false);
                      void toggleHomeDailyBriefing(setBriefing, () => void handleAcceptSurpriseSignal(true));
                    }}
                  >
                    <RadioTower size={14} /><span>{briefing.active ? 'Detener resumen' : 'Resumen de hoy'}</span>
                  </button>
                </div>
                <div className="home-explore-divider" />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '2px 4px' }}>
                  <span style={{ fontSize: 11.5, color: 'rgba(203,213,225,0.72)' }}>Región</span>
                  <CountrySelectorPill compact />
                </div>
              </div>
            </>
          )}

          <TvUserSessionMenu variant="glass" />
        </div>
      </nav>

      <main className="home-main">
        {/* ── 1. HERO PROTAGONISTA ── */}
        <section className="home-hero home-hero-voice-first" aria-label="Hablar con ATLAS">
          <div className="home-hero-copy">
            {/* PROTAGONISTA CENTRAL: DISCO VINILO INTERACTIVO (LANZA MÚSICA DIAMANTE) + MICRÓFONO AZUL ATLAS AL CENTRO */}
            <div className="home-vinyl-studio-stage">
              <div className="home-vinyl-studio-halo" aria-hidden="true" />
              <HomeVinylHeroDeck
                listening={atlasListening}
                busy={atlasVoiceBusy}
                launchingWave={buildingDiamante || buildingSurprise || buildingGems || buildingDj}
                voiceLevel={voiceLevel}
                onToggleMic={toggleAtlasVoiceListener}
                onLaunchWave={() => void handleLaunchDiamante()}
              />
            </div>

            <h1
              className={`home-hero-title home-hero-voice-title ${
                !atlasListening && !atlasVoiceBusy ? 'is-mobile-idle' : ''
              }`}
            >
              {atlasListening
                ? 'Escuchando… hablá ahora'
                : atlasVoiceBusy
                  ? 'ATLAS está armando tu onda…'
                  : '¿Qué querés ver o escuchar?'}
            </h1>

            {!atlasListening && !atlasVoiceBusy && !(atlasTranscript || atlasReplyText) && (
              <>
                <div className="home-hero-speech">
                  <p className="home-hero-speech-lead">
                    <span>Una buena canción mejora el mundo.</span>
                  </p>
                </div>
                <div className="home-atlas-guide-wrap">
                <button
                  type="button"
                  className={`home-atlas-guide-trigger ${atlasGuideOpen ? 'is-open' : ''}`}
                  aria-expanded={atlasGuideOpen}
                  onClick={() => setAtlasGuideOpen((v) => !v)}
                >
                  <Sparkles size={13} aria-hidden="true" />
                  <span>{atlasGreetingLabel}</span>
                  <span className="home-atlas-guide-caret" aria-hidden="true">
                    {atlasGuideOpen ? '▴' : '▾'}
                  </span>
                </button>

                {atlasGuideOpen && (
                  <div className="home-atlas-guide-panel" role="region" aria-label="¿Qué podés pedirle a ATLAS IA?">
                    <div className="home-atlas-guide-head">
                      <div>
                        <strong className="home-atlas-guide-heading">¿Qué podés pedirme?</strong>
                        <p className="home-atlas-guide-sub">Tocá un ejemplo o decilo con tu voz — hablame como a un amigo.</p>
                      </div>
                      <button
                        type="button"
                        className="home-atlas-guide-close"
                        onClick={() => setAtlasGuideOpen(false)}
                        aria-label="Cerrar guía"
                      >
                        ✕
                      </button>
                    </div>
                    {atlasGuideGroups.map((group) => (
                      <div key={group.title} className="home-atlas-guide-group">
                        <div className="home-atlas-guide-group-title">{group.title}</div>
                        <div className="home-atlas-guide-items">
                          {group.items.map((item) => (
                            <button
                              key={item.label}
                              type="button"
                              className="home-atlas-guide-item"
                              disabled={atlasVoiceBusy}
                              onClick={() => {
                                setAtlasGuideOpen(false);
                                if ('prefill' in item && item.prefill) {
                                  setSpotlightQuery(item.prefill);
                                  return;
                                }
                                if ('query' in item && item.query) {
                                  void handleAtlasVoiceOrder(item.query);
                                }
                              }}
                            >
                              <span className="home-atlas-guide-item-icon" aria-hidden="true">{item.icon}</span>
                              <span className="home-atlas-guide-item-text">{item.label}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                </div>
              </>
            )}

            {(atlasTranscript || atlasReplyText) && (
              <p className="home-hero-voice-hint">
                {atlasTranscript ? `«${atlasTranscript}»` : atlasReplyText}
              </p>
            )}

            {atlasNewsCard && atlasNewsCard.items.length > 0 && (
              <div
                style={{
                  marginTop: '12px',
                  maxWidth: '520px',
                  width: '100%',
                  background: 'rgba(15, 23, 42, 0.84)',
                  border: '1px solid rgba(148, 163, 184, 0.28)',
                  borderRadius: '16px',
                  padding: '12px 14px',
                  backdropFilter: 'blur(14px)',
                  textAlign: 'left',
                  boxShadow: '0 14px 36px rgba(0,0,0,0.38)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '8px' }}>
                  <span style={{ fontSize: '13px', fontWeight: 700, color: '#f8fafc' }}>
                    📰 Últimas de {atlasNewsCard.outletName}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <button
                      type="button"
                      onClick={() => stopFullArticleReading()}
                      style={{
                        background: 'rgba(255,255,255,0.1)',
                        border: '1px solid rgba(255,255,255,0.18)',
                        color: '#e2e8f0',
                        borderRadius: '999px',
                        fontSize: '11px',
                        padding: '3px 9px',
                        cursor: 'pointer'
                      }}
                    >
                      ⏹ Silenciar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stopFullArticleReading();
                        setAtlasActiveArticle(null);
                        setAtlasNewsCard(null);
                      }}
                      aria-label="Cerrar noticias"
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: '#94a3b8',
                        cursor: 'pointer',
                        fontSize: '15px',
                        padding: '2px 6px'
                      }}
                    >
                      ✕
                    </button>
                  </div>
                </div>
                <ol style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {atlasNewsCard.items.map((it, idx) => {
                    const isReadingThis = readingArticleIdx === idx;
                    return (
                      <li key={idx} style={{ fontSize: '12.5px', lineHeight: 1.4, color: '#e2e8f0' }}>
                        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px' }}>
                          {it.link ? (
                            <a
                              href={it.link}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ color: '#e0f2fe', textDecoration: 'none', flex: 1 }}
                            >
                              {it.title}
                            </a>
                          ) : (
                            <span style={{ flex: 1 }}>{it.title}</span>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              isReadingThis
                                ? stopFullArticleReading()
                                : void handleReadFullNewsArticle(idx)
                            }
                            style={{
                              flexShrink: 0,
                              padding: '3px 8px',
                              borderRadius: '999px',
                              border: isReadingThis
                                ? '1px solid rgba(251, 191, 36, 0.7)'
                                : '1px solid rgba(56, 189, 248, 0.42)',
                              background: isReadingThis
                                ? 'rgba(251, 191, 36, 0.18)'
                                : 'rgba(56, 189, 248, 0.14)',
                              color: isReadingThis ? '#fef3c7' : '#bae6fd',
                              fontSize: '11px',
                              fontWeight: 600,
                              cursor: 'pointer'
                            }}
                          >
                            {isReadingThis ? '⏹ Parar' : '🔊 Leer nota'}
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ol>

                {atlasActiveArticle && atlasActiveArticle.paragraphs.length > 0 && (
                  <div
                    style={{
                      marginTop: '10px',
                      paddingTop: '10px',
                      borderTop: '1px solid rgba(148, 163, 184, 0.22)',
                      maxHeight: '210px',
                      overflowY: 'auto',
                      fontSize: '12px',
                      lineHeight: 1.5,
                      color: '#cbd5e1'
                    }}
                  >
                    <strong style={{ display: 'block', color: '#f8fafc', marginBottom: '6px' }}>
                      📖 {atlasActiveArticle.title}
                    </strong>
                    {atlasActiveArticle.paragraphs.map((p, i) => (
                      <p key={i} style={{ margin: '0 0 8px' }}>
                        {p}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}

            {atlasRouteCard && (
              <div
                style={{
                  marginTop: '12px',
                  maxWidth: '520px',
                  width: '100%',
                  background: 'rgba(15, 23, 42, 0.84)',
                  border: '1px solid rgba(148, 163, 184, 0.28)',
                  borderRadius: '16px',
                  padding: '12px',
                  backdropFilter: 'blur(14px)',
                  textAlign: 'left',
                  boxShadow: '0 14px 36px rgba(0,0,0,0.38)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <span style={{ fontSize: '13px', fontWeight: 700, color: '#f8fafc' }}>
                    📍 {atlasRouteCard.originLabel} → {atlasRouteCard.destinationLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => setAtlasRouteCard(null)}
                    aria-label="Cerrar ruta"
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: '#94a3b8',
                      cursor: 'pointer',
                      fontSize: '15px',
                      padding: '2px 6px'
                    }}
                  >
                    ✕
                  </button>
                </div>

                {(atlasRouteCard.distanceText || atlasRouteCard.durationText) && (
                  <p style={{ margin: '4px 0 8px', fontSize: '12px', color: '#cbd5e1' }}>
                    {atlasRouteCard.distanceText}
                    {atlasRouteCard.durationText ? ` · ${atlasRouteCard.durationText}` : ''}
                  </p>
                )}

                {atlasRouteCard.transitLinesHint && (
                  <p
                    style={{
                      margin: '0 0 8px',
                      padding: '7px 10px',
                      borderRadius: '10px',
                      background: 'rgba(16, 185, 129, 0.14)',
                      border: '1px solid rgba(16, 185, 129, 0.3)',
                      fontSize: '12px',
                      color: '#d1fae5',
                      lineHeight: 1.4
                    }}
                  >
                    🚌 {atlasRouteCard.transitLinesHint}
                  </p>
                )}

                {atlasRouteCard.embedTransitUrl && (
                  <>
                    <div style={{ display: 'flex', gap: '6px', marginBottom: '8px', flexWrap: 'wrap' }}>
                      {(
                        [
                          { id: 'transit', label: '🚌 Colectivos / Subte' },
                          { id: 'driving', label: '🚗 Auto' },
                          { id: 'walking', label: '🚶 A pie' }
                        ] as const
                      ).map((tab) => {
                        const active = routeMapTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setRouteMapTab(tab.id)}
                            style={{
                              padding: '5px 10px',
                              borderRadius: '999px',
                              fontSize: '11.5px',
                              fontWeight: 600,
                              cursor: 'pointer',
                              border: active
                                ? '1px solid rgba(56, 189, 248, 0.7)'
                                : '1px solid rgba(148, 163, 184, 0.25)',
                              background: active ? 'rgba(56, 189, 248, 0.22)' : 'rgba(30, 41, 59, 0.65)',
                              color: active ? '#e0f2fe' : '#cbd5e1'
                            }}
                          >
                            {tab.label}
                          </button>
                        );
                      })}
                    </div>

                    <div
                      style={{
                        width: '100%',
                        height: '240px',
                        borderRadius: '12px',
                        overflow: 'hidden',
                        border: '1px solid rgba(148, 163, 184, 0.22)',
                        marginBottom: '8px',
                        background: '#0f172a'
                      }}
                    >
                      <iframe
                        title="Mapa de recorrido ATLAS"
                        src={
                          routeMapTab === 'walking'
                            ? atlasRouteCard.embedWalkingUrl
                            : routeMapTab === 'driving'
                              ? atlasRouteCard.embedDrivingUrl
                              : atlasRouteCard.embedTransitUrl
                        }
                        width="100%"
                        height="240"
                        style={{ border: 0, display: 'block' }}
                        loading="lazy"
                        referrerPolicy="no-referrer-when-downgrade"
                      />
                    </div>
                  </>
                )}

                {atlasRouteCard.stepsSummary.length > 0 && (
                  <ol
                    style={{
                      margin: '0 0 10px',
                      paddingLeft: '18px',
                      fontSize: '12px',
                      color: '#e2e8f0',
                      lineHeight: 1.45
                    }}
                  >
                    {atlasRouteCard.stepsSummary.map((st, idx) => (
                      <li key={idx}>{st}</li>
                    ))}
                  </ol>
                )}

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  <a
                    href={atlasRouteCard.mapsTransitUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '6px 11px',
                      borderRadius: '999px',
                      background: 'rgba(16, 185, 129, 0.2)',
                      border: '1px solid rgba(16, 185, 129, 0.5)',
                      color: '#d1fae5',
                      fontSize: '12px',
                      fontWeight: 600,
                      textDecoration: 'none'
                    }}
                  >
                    🚌 Abrir horarios de Colectivos / Subte
                  </a>
                  <a
                    href={atlasRouteCard.mapsRouteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '6px 11px',
                      borderRadius: '999px',
                      background: 'rgba(56, 189, 248, 0.18)',
                      border: '1px solid rgba(56, 189, 248, 0.45)',
                      color: '#e0f2fe',
                      fontSize: '12px',
                      fontWeight: 600,
                      textDecoration: 'none'
                    }}
                  >
                    🗺️ Navegar GPS
                  </a>
                </div>
              </div>
            )}

            {chatModeActive && (
              <button
                type="button"
                className="home-briefing-pill"
                onClick={() => {
                  setChatMode(false);
                  stopPiperHostLine();
                  if (voiceRecRef.current) {
                    try {
                      voiceRecRef.current.stop();
                    } catch {
                      // ignore
                    }
                  }
                  setAtlasListening(false);
                }}
                title="Tocá para salir del Modo Charla"
              >
                <span className="home-briefing-dot" aria-hidden="true" />
                <span>💬 Charlando con ATLAS · Decí «chau» o tocá para salir</span>
              </button>
            )}

            {briefing.active && (
              <button
                type="button"
                className="home-briefing-pill"
                onClick={() => stopHomeDailyBriefing(setBriefing)}
                title="Tocá para detener"
              >
                <span className="home-briefing-dot" aria-hidden="true" />
                <span>{briefing.label || 'Hablando…'}</span>
                {briefing.usingPiper && <span className="home-briefing-tag">VOZ</span>}
              </button>
            )}

            {/* CÁPSULA SPOTLIGHT ESTILO APPLE (ESCRIBIR O HABLAR EN UN SOLO LUGAR) */}
            <form
              className="home-spotlight-bar"
              onSubmit={(e) => {
                e.preventDefault();
                const q = spotlightQuery.trim();
                if (!q || atlasVoiceBusy) return;
                setSpotlightQuery('');
                void handleAtlasVoiceOrder(q);
              }}
            >
              <Search size={15} className="home-spotlight-icon" aria-hidden="true" />
              <input
                type="text"
                className="home-spotlight-input"
                value={spotlightQuery}
                onChange={(e) => setSpotlightQuery(e.target.value)}
                placeholder={SPOTLIGHT_PLACEHOLDERS[placeholderIdx]}
                aria-label="Escribir un pedido a ATLAS"
                disabled={atlasVoiceBusy}
              />
              {spotlightQuery.trim().length > 0 ? (
                <button
                  type="submit"
                  className="home-spotlight-go"
                  disabled={atlasVoiceBusy}
                  aria-label="Enviar pedido a ATLAS"
                >
                  Ir
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleAmbientShazam()}
                  disabled={atlasVoiceBusy || shazamState !== 'idle'}
                  title="¿Qué canción suena acá? (Modo Shazam · escucho 6 s del ambiente)"
                  aria-label="Identificar canción del ambiente"
                  style={{
                    border: shazamState !== 'idle' ? '1px solid rgba(56, 189, 248, 0.7)' : '1px solid rgba(255,255,255,0.14)',
                    background: shazamState !== 'idle' ? 'rgba(56, 189, 248, 0.2)' : 'rgba(255,255,255,0.06)',
                    color: shazamState !== 'idle' ? '#7dd3fc' : 'rgba(226, 232, 240, 0.85)',
                    borderRadius: 999,
                    padding: '4px 10px',
                    fontSize: 11.5,
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    cursor: shazamState !== 'idle' ? 'wait' : 'pointer',
                    flexShrink: 0,
                    whiteSpace: 'nowrap'
                  }}
                >
                  <Headphones size={13} />
                  <span>
                    {shazamState === 'listening'
                      ? `${shazamSecLeft}s`
                      : shazamState === 'analyzing'
                        ? '…'
                        : '¿Qué suena?'}
                  </span>
                </button>
              )}
            </form>

            {shazamResult && (
              <div
                style={{
                  width: '100%',
                  maxWidth: 460,
                  margin: '8px auto 0',
                  padding: '12px 14px',
                  borderRadius: 14,
                  background: 'rgba(15, 23, 42, 0.88)',
                  border: shazamResult.recognized
                    ? '1px solid rgba(56, 189, 248, 0.45)'
                    : '1px solid rgba(148, 163, 184, 0.28)',
                  color: '#f1f5f9',
                  textAlign: 'left',
                  boxShadow: '0 10px 28px rgba(0,0,0,0.35)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 800, color: '#f8fafc' }}>
                      {shazamResult.recognized
                        ? `🎵 ${shazamResult.artist ? `${shazamResult.artist} — ` : ''}${shazamResult.title}`
                        : '🎧 No alcancé a distinguir la canción'}
                    </div>
                    {shazamResult.recognized && (shazamResult.year || shazamResult.genre) && (
                      <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 2 }}>
                        {[shazamResult.genre, shazamResult.year].filter(Boolean).join(' · ')}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShazamResult(null)}
                    aria-label="Cerrar identificación"
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#94a3b8',
                      cursor: 'pointer',
                      fontSize: 14,
                      lineHeight: 1,
                      padding: 2
                    }}
                  >
                    ✕
                  </button>
                </div>
                {shazamResult.story && (
                  <p style={{ margin: '7px 0 0', fontSize: 12.2, lineHeight: 1.45, color: '#cbd5e1' }}>
                    {shazamResult.story}
                  </p>
                )}
                {shazamResult.recognized && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                    <button
                      type="button"
                      disabled={shazamLaunching}
                      onClick={() => {
                        const q = `${shazamResult.artist} ${shazamResult.title}`.trim();
                        setShazamResult(null);
                        void handleAtlasVoiceOrder(`poneme ${q}`);
                      }}
                      style={{
                        border: 'none',
                        background: 'linear-gradient(135deg, #0ea5e9, #2563eb)',
                        color: '#ffffff',
                        borderRadius: 999,
                        padding: '6px 13px',
                        fontSize: 12,
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        cursor: 'pointer'
                      }}
                    >
                      <Play size={12} />
                      <span>Poner en YOUAPP</span>
                    </button>
                    <button
                      type="button"
                      disabled={shazamLaunching}
                      onClick={async () => {
                        setShazamLaunching(true);
                        try {
                          const res = await buildAtlasResonanciaSignal({
                            videoId: '',
                            title: shazamResult.title,
                            channelName: shazamResult.artist,
                            targetCount: 12
                          });
                          if (res?.signal) {
                            useSignalStore.getState().setSignal(res.signal, { saveToOwn: false });
                            setShazamResult(null);
                            navigate(`/misenal1?signal=${encodeURIComponent(res.signal.id)}&autoplay=1`);
                          }
                        } finally {
                          setShazamLaunching(false);
                        }
                      }}
                      style={{
                        border: '1px solid rgba(56, 189, 248, 0.5)',
                        background: 'rgba(56, 189, 248, 0.14)',
                        color: '#bae6fd',
                        borderRadius: 999,
                        padding: '6px 13px',
                        fontSize: 12,
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        cursor: 'pointer'
                      }}
                    >
                      <Waves size={12} />
                      <span>{shazamLaunching ? 'Armando…' : 'Armar Resonancia'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* FEEDBACK INSTANTÁNEO DE ARRANQUE */}
            {activeLaunchMessage && (
              <div className="home-launch-live-pill" role="status" aria-live="polite">
                <span className="home-launch-live-dot" aria-hidden="true" />
                <span>{activeLaunchMessage}</span>
              </div>
            )}

            {/* 4 ACCESOS ESENCIALES EN UNA SOLA FILA LIMPIA (DISCO = DIAMANTE, ROKOLA ABAJO) */}
            <div className="home-briefing-row home-crystal-tiles home-crystal-tiles-4">
              <button
                type="button"
                className="home-crystal-tile"
                onClick={() => navigate('/lecturas')}
                title="Diarios en vivo, noticias escritas y lectura en voz alta"
              >
                <span className="home-crystal-dot-ring" aria-hidden="true">
                  <BookOpen size={18} strokeWidth={1.6} />
                </span>
                <span className="home-crystal-label">Lecturas</span>
              </button>

              <button
                type="button"
                className="home-crystal-tile"
                disabled={buildingCineOro || buildingGems || buildingDj}
                onClick={() => setCineOroModalOpen(true)}
                title="ATLAS Cinéfilo 18D · Elegí época (Estrenos, Modernas, Retro, Clásicos) y género"
              >
                <span className="home-crystal-dot-ring" aria-hidden="true">
                  <Film size={18} strokeWidth={1.6} />
                </span>
                <span className="home-crystal-label">{buildingCineOro ? 'Abriendo…' : 'Cine Oro'}</span>
              </button>

              <button
                type="button"
                className="home-crystal-tile"
                disabled={buildingLatestNews || buildingCineOro || buildingGems || buildingDj}
                onClick={() => void handleLaunchLatestNews()}
                title="Noticiero en vivo con las últimas noticias de hoy"
              >
                <span className="home-crystal-dot-ring" aria-hidden="true">
                  <Newspaper size={18} strokeWidth={1.6} />
                </span>
                <span className="home-crystal-label">
                  {buildingLatestNews ? 'Armando…' : 'Noticias'}
                </span>
              </button>

              <button
                type="button"
                className="home-crystal-tile"
                disabled={buildingEmotional || buildingGems || buildingDj}
                onClick={() => setEmotionalModalOpen(true)}
                title="Diseñá Tu Onda emocional en 6 actos (emoción, exploración, cultura y tu generación)"
              >
                <span className="home-crystal-dot-ring" aria-hidden="true">
                  <Sparkles size={18} strokeWidth={1.6} />
                </span>
                <span className="home-crystal-label">
                  {buildingEmotional ? 'Armando…' : 'Tu Onda'}
                </span>
              </button>
            </div>
          </div>

          {showTextBuilder && (
            <div className="home-hero-builder home-hero-builder-reveal">
              <AtlasBuildSignalBox compact />
            </div>
          )}
        </section>

        {/* ── DESPLEGABLE LIMPIO ESTILO APPLE A PARTIR DE "SEÑALES A LAS QUE TE UNISTE" ── */}
        <div className="home-catalog-toggle-wrap">
          <button
            type="button"
            className={`home-catalog-toggle ${catalogExpanded ? 'is-open' : ''}`}
            onClick={() => setCatalogExpanded((v) => !v)}
            aria-expanded={catalogExpanded}
          >
            <span>{catalogExpanded ? 'Ocultar señales y catálogo' : 'Ver señales y catálogo'}</span>
            <ChevronRight
              size={14}
              style={{
                transform: catalogExpanded ? 'rotate(-90deg)' : 'rotate(90deg)',
                transition: 'transform 0.2s ease'
              }}
            />
          </button>
        </div>

        {catalogExpanded && (
          <div className="home-catalog-drawer">
        {/* ── 1B. SEÑALES A LAS QUE TE UNISTE (solo si seguís al menos 1) ── */}
        {joinedSignals.length > 0 && (
          <section className="home-section" aria-label="Señales a las que te uniste">
            <div className="home-sec-head">
              <div className="home-sec-title">
                <RadioTower size={15} color="#64d2ff" />
                <h2>Señales a las que te uniste</h2>
              </div>
              <button
                type="button"
                className="home-sec-link"
                onClick={() => navigate(SHOW_CREATOR_REPEATERS_UI ? '/repetidoras' : '/senales')}
              >
                <span>{SHOW_CREATOR_REPEATERS_UI ? 'Red de repetidoras' : 'Explorar señales'}</span>
                <ChevronRight size={14} />
              </button>
            </div>

            <div className="home-hscroll">
              {joinedSignals.map((sig) => (
                <button
                  key={sig.id}
                  type="button"
                  className="home-sig-card"
                  onClick={() => {
                    usePlayerStore.getState().setIsMuted(false, true);
                    navigate(sig.route);
                  }}
                >
                  {sig.thumbnailUrl ? (
                    <img
                      src={sig.thumbnailUrl}
                      alt={sig.name}
                      width={480}
                      height={270}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="home-cw-fallback" style={{ width: '100%', height: '100%' }}>
                      <RadioTower size={24} color="#7dd3fc" />
                    </div>
                  )}
                  <div className="home-sig-scrim" />
                  <span className="home-sig-pill" style={{ borderColor: '#38bdf8' }}>
                    <Radio size={10} color="#64d2ff" />
                    <span>{sig.videoCount ? `Sos parte · ${sig.videoCount} videos` : 'Sos parte'}</span>
                  </span>
                  <div className="home-sig-info">
                    <strong>{sig.name}</strong>
                    <span>Tocá para sintonizar ahora</span>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* ── 2. SEGUIR VIENDO (solo si el usuario tiene historial real) ── */}
        {recentCheckpoints.length > 0 && (
          <section className="home-section" aria-label="Seguir viendo">
            <div className="home-sec-head">
              <div className="home-sec-title">
                <Clock size={15} color="#64d2ff" />
                <h2>Seguir viendo</h2>
              </div>
              <button
                type="button"
                className="home-sec-link"
                onClick={() => navigate('/perfil')}
              >
                <span>Ver historial</span>
                <ChevronRight size={14} />
              </button>
            </div>

            <div className="home-hscroll">
              {recentCheckpoints.map((cp) => {
                const pct =
                  cp.durationSec > 0
                    ? Math.min(100, Math.max(4, Math.round((cp.positionSec / cp.durationSec) * 100)))
                    : 15;
                return (
                  <button
                    key={`${cp.signalId}-${cp.blockId}`}
                    type="button"
                    className="home-cw-card"
                    onClick={() => navigate(cp.route || '/misenal1')}
                  >
                    <div className="home-cw-thumb">
                      {cp.thumbnailUrl ? (
                        <img src={cp.thumbnailUrl} alt={cp.blockTitle} loading="lazy" referrerPolicy="no-referrer" />
                      ) : (
                        <div className="home-cw-fallback">
                          <Play size={18} color="#7dd3fc" />
                        </div>
                      )}
                      <span className="home-cw-time">{formatTime(cp.positionSec)}</span>
                      <div className="home-cw-bar">
                        <span style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                    <strong className="home-cw-title">{cp.blockTitle}</strong>
                    <span className="home-cw-sub">{cp.signalName}</span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* ── 2B. MÚSICA POR PAÍS (CARRUSEL EDITORIAL · BÓVEDA DE 14.600+ JOYAS) ── */}
        <section
          className="home-section"
          aria-roledescription="carousel"
          aria-label="Música por país"
        >
          <div className="home-sec-head">
            <div>
              <div className="home-sec-title">
                <Music size={15} color="#64d2ff" />
                <h2>Música por país</h2>
              </div>
              <span className="home-sec-sub">
                Tocá un país y ATLAS arma tu señal en vinilo al instante
              </span>
            </div>
            <div className="home-sec-controls">
              <div className="home-carousel-nav">
                <button
                  type="button"
                  className="home-carousel-btn"
                  onClick={() => scrollCountryMusicTrack(-1)}
                  aria-label="Ver países anteriores"
                >
                  <ChevronLeft size={15} />
                </button>
                <button
                  type="button"
                  className="home-carousel-btn"
                  onClick={() => scrollCountryMusicTrack(1)}
                  aria-label="Ver países siguientes"
                >
                  <ChevronRight size={15} />
                </button>
              </div>
            </div>
          </div>

          <div
            ref={countryMusicTrackRef}
            className="home-hscroll"
            role="group"
            aria-label="Lista de música por país"
          >
            {COUNTRY_MUSIC_CARDS.map((item) => (
              <button
                key={item.id}
                type="button"
                className="home-sig-card home-country-music-card"
                disabled={buildingGems}
                style={{ background: item.bg }}
                onClick={() => void handleLaunchHiddenGems(item.theme)}
                aria-label={`Escuchar música de ${item.country}: ${item.sub}`}
              >
                <div className="home-sig-scrim" />
                <span className="home-sig-pill" style={{ borderColor: item.accent }}>
                  <Music size={10} color={item.accent} />
                  <span>Top 100</span>
                </span>
                <div className="home-country-music-flag" aria-hidden="true">
                  {item.flag}
                </div>
                <div className="home-sig-info">
                  <strong>{item.country}</strong>
                  <span>{item.sub}</span>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* ── 3. SEÑALES LISTAS PARA SINTONIZAR AHORA ── */}
        <section
          className="home-section"
          aria-roledescription="carousel"
          aria-label="Señales listas para sintonizar"
        >
          <div className="home-sec-head">
            <div>
              <div className="home-sec-title">
                <Radio size={15} color="#64d2ff" />
                <h2>Señales listas para sintonizar ahora</h2>
              </div>
              <span className="home-sec-sub">
                Cultura & Saber · Música & Escena · Deportes & Mundo
              </span>
            </div>
            <div className="home-sec-controls">
              <div className="home-carousel-nav">
                <button
                  type="button"
                  className="home-carousel-btn"
                  onClick={() => scrollSignalsTrack(-1)}
                  aria-label="Ver señales anteriores"
                >
                  <ChevronLeft size={15} />
                </button>
                <button
                  type="button"
                  className="home-carousel-btn"
                  onClick={() => scrollSignalsTrack(1)}
                  aria-label="Ver señales siguientes"
                >
                  <ChevronRight size={15} />
                </button>
              </div>
              <button
                type="button"
                className="home-sig-all-btn"
                onClick={() => navigate('/senales')}
              >
                <span>Ver las 100 señales</span>
                <ChevronRight size={14} />
              </button>
            </div>
          </div>

          <div
            ref={signalsTrackRef}
            className="home-hscroll"
            role="group"
            aria-label="Lista de señales destacadas"
          >
            {featuredSignals.map((sig, idx) => (
                <button
                  key={sig.id}
                  type="button"
                  className="home-sig-card"
                  aria-label={`${sig.title} (${idx + 1} de ${featuredSignals.length})`}
                  onClick={() => {
                    usePlayerStore.getState().setIsMuted(false, true);
                    navigate(`/misenal1?signal=${encodeURIComponent(sig.id)}`);
                  }}
                >
                <img
                  src={`https://i.ytimg.com/vi/${sig.coverVideoId}/hqdefault.jpg`}
                  alt={sig.title}
                  width={480}
                  height={270}
                  loading={idx >= 4 ? 'lazy' : undefined}
                  {...({
                    fetchPriority: idx < 2 ? 'high' : idx >= 4 ? 'low' : undefined
                  } as any)}
                  referrerPolicy="no-referrer"
                />
                <div className="home-sig-scrim" />
                <span className="home-sig-pill" style={{ borderColor: sig.accent }}>
                  {sig.isFav ? (
                    <Star size={10} fill="#fbbf24" color="#fbbf24" />
                  ) : (
                    <Radio size={10} color="#64d2ff" />
                  )}
                  <span>{sig.isFav ? 'Favorita' : `${sig.videos.length} videos`}</span>
                </span>
                <div className="home-sig-info">
                  <strong>{sig.title}</strong>
                  <span>{sig.subtitle}</span>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* ── 3A. CINE EN ESPAÑOL (CARRUSEL ESTILO SEÑALES · 4.967 PELÍCULAS) ── */}
        {cineMovies.length > 0 && (
          <section
            className="home-section"
            aria-roledescription="carousel"
            aria-label="Cine en Español"
          >
            <div className="home-sec-head">
              <div>
                <div className="home-sec-title">
                  <Film size={15} color="#fbbf24" />
                  <h2>Cine en Español listo para ver</h2>
                </div>
                <span className="home-sec-sub">
                  4.967 películas completas gratis · Tocá cualquiera para reproducir
                </span>
              </div>
              <div className="home-sec-controls">
                <div className="home-carousel-nav">
                  <button
                    type="button"
                    className="home-carousel-btn"
                    onClick={() => scrollCineTrack(-1)}
                    aria-label="Ver películas anteriores"
                  >
                    <ChevronLeft size={15} />
                  </button>
                  <button
                    type="button"
                    className="home-carousel-btn"
                    onClick={() => scrollCineTrack(1)}
                    aria-label="Ver películas siguientes"
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>
                <button
                  type="button"
                  className="home-sig-all-btn"
                  onClick={() => navigate('/cine')}
                >
                  <span>Ver todo Cine</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>

            <div
              ref={cineTrackRef}
              className="home-hscroll"
              role="group"
              aria-label="Películas en español destacadas"
            >
              {cineMovies.map((movie, idx) => (
                <button
                  key={movie.id}
                  type="button"
                  className="home-sig-card"
                  aria-label={`${movie.title} (${idx + 1} de ${cineMovies.length})`}
                  onClick={() => {
                    usePlayerStore.getState().setIsMuted(false, true);
                    navigate(`/mitv?add=${encodeURIComponent(movie.url)}`);
                  }}
                >
                  <img
                    src={movie.thumb}
                    alt={movie.title}
                    width={480}
                    height={270}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                  />
                  <div className="home-sig-scrim" />
                  <span
                    className="home-sig-pill"
                    style={{ borderColor: 'rgba(251, 191, 36, 0.65)' }}
                  >
                    <Film size={10} color="#fbbf24" />
                    <span>{movie.duration || 'Película'}</span>
                  </span>
                  <div className="home-sig-info">
                    <strong>{movie.title}</strong>
                    <span>{movie.creator}</span>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* ── 3B. SEÑALES ESCRITAS (1 NOTICIA DESTACADA POR DIARIO EN CARRUSEL · US$ 0) ── */}
        {writtenHeadlineCards.length > 0 && (
          <section className="home-section" aria-label="Señales Escritas">
            <div className="home-sec-head">
              <div className="home-sec-title">
                <BookOpen size={15} color="#64d2ff" />
                <h2>Señales Escritas</h2>
              </div>
              <div className="home-sec-actions">
                <button
                  type="button"
                  className="home-rail-arrow"
                  onClick={() => scrollWrittenTrack(-1)}
                  aria-label="Ver diarios anteriores"
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  type="button"
                  className="home-rail-arrow"
                  onClick={() => scrollWrittenTrack(1)}
                  aria-label="Ver más diarios"
                >
                  <ChevronRight size={16} />
                </button>
                <button
                  type="button"
                  className="home-sec-link"
                  onClick={() => navigate('/lecturas')}
                >
                  <span>Ver todos</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>

            <div className="home-written-track" ref={writtenTrackRef}>
              {writtenHeadlineCards.map(({ portalId, portalName, item }) => {
                const age = formatNewsAge(item.publishedAt);
                return (
                  <button
                    key={`${portalId}-${item.id}`}
                    type="button"
                    className="home-written-card"
                    onClick={() =>
                      navigate(
                        `/lecturas?add=${encodeURIComponent(item.url)}&t=${encodeURIComponent(item.title)}`
                      )
                    }
                  >
                    <div className="home-written-media">
                      {item.thumbnailUrl ? (
                        <img
                          src={item.thumbnailUrl}
                          alt={item.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="home-written-fallback">
                          <img src={item.faviconUrl} alt="" />
                          <span>{portalName}</span>
                        </div>
                      )}
                      <div className="home-written-scrim" />
                      <span className="home-written-outlet">
                        <img src={item.faviconUrl} alt="" />
                        <span>{portalName}</span>
                      </span>
                      {age && <span className="home-written-age">{age}</span>}
                    </div>
                    <div className="home-written-body">
                      <strong>{item.title}</strong>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* ── 3C. YOUBOOKS · BIBLIOTECA DIGITAL (CARRUSEL · US$ 0) ── */}
        {freeEbooks.length > 0 && (
          <section className="home-section" aria-label="YouBooks — Biblioteca Digital">
            <div className="home-sec-head">
              <div className="home-sec-title">
                <BookOpen size={15} color="#34d399" />
                <h2>YouBooks</h2>
              </div>
              <div className="home-sec-actions">
                <button
                  type="button"
                  className="home-rail-arrow"
                  onClick={() => scrollEbooksTrack(-1)}
                  aria-label="Ver libros anteriores"
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  type="button"
                  className="home-rail-arrow"
                  onClick={() => scrollEbooksTrack(1)}
                  aria-label="Ver más libros"
                >
                  <ChevronRight size={16} />
                </button>
                <button
                  type="button"
                  className="home-sec-link"
                  onClick={() => navigate('/lecturas?tab=libros')}
                >
                  <span>Ver todos</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>

            <div className="home-written-track" ref={ebooksTrackRef}>
              {freeEbooks.map((book) => (
                <button
                  key={book.id}
                  type="button"
                  className="home-ebook-card"
                  onClick={() => navigate(`/lecturas?tab=libros&book=${encodeURIComponent(book.id)}`)}
                >
                  <div className="home-ebook-cover">
                    {book.coverUrl && !failedEbookCovers[book.id] ? (
                      <img
                        src={book.coverUrl}
                        alt=""
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedEbookCovers((prev) => ({ ...prev, [book.id]: true }))
                        }
                      />
                    ) : (
                      <div className="home-ebook-editorial">
                        <span className="home-ebook-spine" aria-hidden="true" />
                        <strong>{book.title}</strong>
                        <span>{book.author}</span>
                      </div>
                    )}
                    <span className="home-ebook-badge">{book.sourceName}</span>
                  </div>
                  <div className="home-ebook-meta">
                    <strong>{book.title}</strong>
                    <span>{book.author}</span>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* ── 4. TU ECOSISTEMA: 4 ACCESOS CLAROS EN UNA SOLA FILA ── */}
        <section className="home-section" aria-label="Tu ecosistema YOUAPP">
          <div className="home-sec-head">
            <div className="home-sec-title">
              <h2>Tu ecosistema</h2>
            </div>
          </div>

          <div className="home-eco-grid">
            <button type="button" className="home-eco-card" onClick={() => navigate('/mitv')}>
              <span className="home-eco-ico is-tv">
                <Tv size={18} />
              </span>
              <div className="home-eco-text">
                <strong>MiTV</strong>
                <span>Tu programación diaria + TV en vivo</span>
              </div>
              <ChevronRight size={15} className="home-eco-arrow" />
            </button>

            <button type="button" className="home-eco-card" onClick={() => navigate('/youmusic')}>
              <span className="home-eco-ico is-music">
                <Music size={18} />
              </span>
              <div className="home-eco-text">
                <strong>Radio / Audio</strong>
                <span>FM/AM · Pantalla apagada · Modo Auto y Offline</span>
              </div>
              <ChevronRight size={15} className="home-eco-arrow" />
            </button>

            <div className="home-eco-card is-split">
              <button
                type="button"
                className="home-eco-main-hit"
                onClick={() => navigate('/lecturas')}
              >
                <span className="home-eco-ico is-read">
                  <BookOpen size={18} />
                </span>
                <div className="home-eco-text">
                  <strong>Lecturas y Reels</strong>
                  <span>Noticias y videos cortos</span>
                </div>
              </button>
              <button
                type="button"
                className="home-eco-mini-pill"
                onClick={() => navigate('/reels')}
                title="Abrir Reels"
              >
                <Film size={12} />
                <span>Reels</span>
              </button>
            </div>

            <button type="button" className="home-eco-card" onClick={() => navigate('/perfil')}>
              <span className="home-eco-ico is-profile">
                <User size={18} />
              </span>
              <div className="home-eco-text">
                <strong>Mi Perfil</strong>
                <span>Tus señales, portada y publicaciones</span>
              </div>
              <ChevronRight size={15} className="home-eco-arrow" />
            </button>
          </div>
        </section>

        {/* ── 5. GUÍA RÁPIDA EJECUTIVA (VERSIÓN CORTA DEL MANUAL) ── */}
        <section className="home-section" aria-label="¿Cómo funciona YOUAPP?">
          <div className="home-manual-brief">
            <div className="home-mb-head">
              <div>
                <span className="home-mb-eyebrow">GUÍA RÁPIDA · 1 MINUTO</span>
                <h2>¿Cómo funciona YOUAPP?</h2>
                <p>
                  Una señal es mucho más que una lista de videos: es tu propio canal de TV digital conectado a una red de comunidades, creadores y medios.
                </p>
              </div>
            </div>

            <div className="home-mb-pillars">
              <div className="home-mb-pillar">
                <strong>1. Mi Señal</strong>
                <span>
                  Creá tu propia televisión digital seleccionando videos y canales de YouTube sin volver a subir archivos.
                </span>
              </div>
              <div className="home-mb-pillar">
                <strong>2. Lanzá tu Onda</strong>
                <span>
                  Compartí tu señal por WhatsApp, Instagram o en vivo con 1 toque. Cada persona que entra puede volver a propagarla.
                </span>
              </div>
              <div className="home-mb-pillar">
                <strong>3. Atlas + Resultados reales</strong>
                <span>
                  Elegí dónde querés llegar y medí visitas, tiempo real de reproducción aportado, clics a YouTube y espectadores que regresan.
                </span>
              </div>
            </div>
          </div>
        </section>
          </div>
        )}
      </main>

      <MusicTimeMachineModal
        open={timeMachineOpen}
        loading={buildingTimeMachine}
        onClose={() => setTimeMachineOpen(false)}
        onLaunch={(sel) => void handleLaunchTimeMachine(sel)}
      />

      <EmotionalOndaModal
        open={emotionalModalOpen}
        busy={buildingEmotional}
        onClose={() => setEmotionalModalOpen(false)}
        onLaunch={(design) => void handleLaunchEmotionalOnda(design)}
      />

      <CineOroSelectorModal
        open={cineOroModalOpen}
        busy={buildingCineOro}
        onClose={() => setCineOroModalOpen(false)}
        onLaunch={(opts) => void handleLaunchCineOro(opts)}
      />

      <HomeRokolaDrawer
        loading={buildingGems}
        onLaunchSelection={(items) => void handleLaunchRokolaSelection(items)}
        onSearchArtist={(q) => {
          setAtlasReplyText(`🎵 Rokola: buscando a ${q}…`);
          void handleAtlasVoiceOrder(`poneme música de ${q}`);
        }}
      />

      <AgeDjModal
        open={ageDjModalOpen}
        onClose={() => setAgeDjModalOpen(false)}
        onSelectBand={(band) => void handleSelectAgeDjBand(band)}
      />

      <style>{`
        .home-layout {
          position: relative;
          isolation: isolate;
          min-height: 100dvh;
          background-color: #10141c;
          color: #f5f5f7;
          display: flex;
          flex-direction: column;
          font-family: var(--you-font-sans, 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif);
          -webkit-font-smoothing: antialiased;
          overflow-x: hidden;
          padding-bottom: 92px;
        }
        .home-ambient-bg {
          position: fixed;
          inset: -16px;
          z-index: 0;
          background-color: #0e1320;
          background-image: url('/home-waves-bg.jpg');
          background-size: cover;
          background-position: center center;
          background-repeat: no-repeat;
          filter: brightness(0.60) contrast(1.08);
          transform: scale(1.02);
          opacity: 1;
          pointer-events: none;
          overflow: hidden;
        }
        .home-ambient-veil {
          position: fixed;
          inset: 0;
          z-index: 1;
          background: linear-gradient(
            180deg,
            rgba(8, 12, 22, 0.56) 0%,
            rgba(10, 14, 24, 0.48) 45%,
            rgba(6, 9, 18, 0.78) 100%
          );
          pointer-events: none;
        }
        .home-layout > *:not(.home-ambient-bg):not(.home-ambient-veil) {
          position: relative;
          z-index: 2;
        }

        /* ── TOP NAVBAR ── */
        .home-navbar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 16px;
          padding: 12px 28px;
          background: rgba(12, 16, 26, 0.42);
          backdrop-filter: blur(18px);
          -webkit-backdrop-filter: blur(18px);
          border-bottom: 1px solid rgba(255, 255, 255, 0.14);
          position: sticky;
          top: 0;
          z-index: 60;
        }
        .nav-links {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 8px;
        }
        .nav-link.nav-icon-only {
          width: 36px;
          height: 36px;
          padding: 0;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.07);
          border: 1px solid rgba(255, 255, 255, 0.16);
          color: rgba(245, 245, 247, 0.86);
          cursor: pointer;
          transition: background 0.16s ease, color 0.16s ease, border-color 0.16s ease;
        }
        .nav-link.nav-icon-only:hover {
          color: #ffffff;
          background: rgba(255, 255, 255, 0.18);
          border-color: rgba(100, 210, 255, 0.55);
        }
        .user-area {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        /* ── MAIN CONTAINER ── */
        .home-main {
          width: 100%;
          max-width: 1080px;
          margin: 0 auto;
          padding: 28px 20px 0;
          box-sizing: border-box;
          display: flex;
          flex-direction: column;
          gap: 30px;
        }

        /* ── 1. HERO PROTAGONISTA ── */
        .home-hero {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 16px;
          padding: 8px 0 4px;
        }
        .home-hero-copy {
          width: 100%;
          margin: 0 auto;
          text-align: center;
          max-width: 600px;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 10px;
        }
        .home-hero-speech {
          width: 100%;
          max-width: 440px;
          margin: 2px auto 4px;
          padding: 0 16px;
          box-sizing: border-box;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 5px;
          text-align: center;
          text-shadow: 0 2px 12px rgba(0, 0, 0, 0.35);
        }
        .home-hero-speech-lead {
          margin: 0;
          display: flex;
          flex-wrap: wrap;
          justify-content: center;
          column-gap: 5px;
          row-gap: 1px;
          font-size: 13.5px;
          line-height: 1.32;
          letter-spacing: -0.015em;
          color: rgba(248, 250, 252, 0.96);
          font-weight: 600;
        }
        .home-hero-speech-sub {
          margin: 0;
          max-width: 390px;
          font-size: 12.5px;
          line-height: 1.42;
          letter-spacing: -0.01em;
          color: rgba(203, 213, 225, 0.82);
          font-weight: 420;
          text-wrap: balance;
        }
        @media (max-width: 560px) {
          .home-hero-speech {
            max-width: 330px;
            padding: 0 10px;
            gap: 4px;
          }
          .home-hero-speech-lead {
            flex-direction: column;
            align-items: center;
            font-size: 13px;
            line-height: 1.3;
          }
          .home-hero-speech-sub {
            max-width: 300px;
            font-size: 11.5px;
            line-height: 1.4;
          }
        }
        .home-hero-copy h1 {
          margin: 0;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          font-size: clamp(24px, 3.6vw, 35px);
          font-weight: 820;
          letter-spacing: -0.025em;
          line-height: 1.12;
          color: #ffffff;
          text-shadow: 0 4px 20px rgba(0, 0, 0, 0.55);
        }
        .home-hero-tower-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 40px;
          height: 40px;
          padding: 0;
          border: 1px solid transparent;
          border-radius: 999px;
          background: transparent;
          cursor: pointer;
          flex-shrink: 0;
          transition: transform 0.16s ease, background 0.18s ease, box-shadow 0.2s ease, border-color 0.2s ease;
        }
        .home-hero-tower-btn:hover {
          transform: scale(1.08);
          background: rgba(255, 255, 255, 0.12);
          border-color: rgba(125, 211, 252, 0.45);
          box-shadow: 0 0 18px rgba(56, 189, 248, 0.35);
        }
        .home-hero-tower-btn.is-live {
          background: rgba(14, 165, 233, 0.26);
          border-color: rgba(125, 211, 252, 0.78);
          box-shadow: 0 0 0 4px rgba(56, 189, 248, 0.24), 0 0 22px rgba(56, 189, 248, 0.55);
          animation: homeTowerPulse 1.4s ease-in-out infinite;
        }
        .home-atlas-voice-hero {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 14px;
          margin: 0 auto 12px;
          padding: 8px 18px 8px 10px;
          border-radius: 999px;
          border: 1px solid rgba(100, 210, 255, 0.28);
          background: linear-gradient(135deg, rgba(15, 23, 42, 0.72), rgba(14, 116, 144, 0.22));
          backdrop-filter: blur(18px) saturate(160%);
          -webkit-backdrop-filter: blur(18px) saturate(160%);
          box-shadow: 0 10px 30px rgba(0, 0, 0, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.16);
          max-width: 100%;
        }
        .home-atlas-signal-mic {
          position: relative;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 62px;
          height: 62px;
          padding: 0;
          border: 1px solid rgba(125, 211, 252, 0.55);
          border-radius: 999px;
          background: radial-gradient(circle at 35% 30%, rgba(56, 189, 248, 0.42), rgba(14, 165, 233, 0.14) 65%, rgba(2, 6, 23, 0.85) 100%);
          color: #7dd3fc;
          cursor: pointer;
          flex-shrink: 0;
          box-shadow: 0 0 24px rgba(56, 189, 248, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.32);
          transition: transform 0.18s ease, box-shadow 0.2s ease, border-color 0.2s ease, background 0.2s ease;
        }
        .home-atlas-signal-mic:hover {
          transform: scale(1.06);
          box-shadow: 0 0 32px rgba(56, 189, 248, 0.62);
          border-color: rgba(186, 230, 253, 0.85);
        }
        .home-atlas-signal-mic:active {
          transform: scale(0.95);
        }
        .home-atlas-signal-mic.is-listening {
          color: #ff6961;
          border-color: rgba(255, 90, 82, 0.9);
          background: radial-gradient(circle at 35% 30%, rgba(255, 59, 48, 0.52), rgba(220, 38, 38, 0.2) 68%, rgba(2, 6, 23, 0.88) 100%);
          box-shadow: 0 0 0 6px rgba(255, 59, 48, 0.22), 0 0 34px rgba(255, 59, 48, 0.68);
          animation: homeAtlasSignalPulse 1.15s ease-in-out infinite;
        }
        .home-atlas-signal-mic.is-busy {
          border-color: rgba(56, 189, 248, 0.95);
          box-shadow: 0 0 0 5px rgba(56, 189, 248, 0.22), 0 0 30px rgba(56, 189, 248, 0.65);
        }
        @keyframes homeAtlasSignalPulse {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.07); }
        }
        .home-atlas-signal-arcs {
          position: absolute;
          inset: 2px;
          width: calc(100% - 4px);
          height: calc(100% - 4px);
          pointer-events: none;
          transform: scale(calc(1 + var(--voice-level, 0) * 0.22));
          transition: transform 0.07s linear;
        }
        .home-atlas-mic-core {
          position: relative;
          z-index: 2;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 34px;
          height: 34px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.14);
          border: 1px solid rgba(255, 255, 255, 0.3);
          color: #ffffff;
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35);
        }
        .home-atlas-voice-caption {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          text-align: left;
          gap: 2px;
          min-width: 0;
        }
        .home-atlas-voice-caption strong {
          font-size: 14px;
          font-weight: 800;
          color: #ffffff;
          letter-spacing: -0.01em;
        }
        .home-atlas-voice-caption span {
          font-size: 12px;
          color: #bae6fd;
          max-width: 280px;
          line-height: 1.3;
          overflow: hidden;
          text-overflow: ellipsis;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
        }
        @keyframes homeTowerPulse {
          0%, 100% { box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.24), 0 0 18px rgba(56, 189, 248, 0.45); }
          50% { box-shadow: 0 0 0 7px rgba(56, 189, 248, 0.12), 0 0 26px rgba(56, 189, 248, 0.72); }
        }
        .home-hero-tower-ico {
          flex-shrink: 0;
          filter: drop-shadow(0 3px 12px rgba(0, 0, 0, 0.5));
        }
        .home-briefing-row {
          display: flex;
          align-items: center;
          justify-content: center;
          flex-wrap: wrap;
          gap: 8px;
          margin-top: 4px;
        }
        .home-surprise-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 6px 14px;
          border-radius: 999px;
          border: 1px solid rgba(125, 211, 252, 0.72);
          background: linear-gradient(135deg, rgba(0, 113, 227, 0.85), rgba(14, 165, 233, 0.85));
          color: #ffffff;
          font-size: 12px;
          font-weight: 750;
          cursor: pointer;
          box-shadow: 0 6px 20px rgba(14, 165, 233, 0.35);
          transition: transform 0.15s ease, box-shadow 0.15s ease;
        }
        .home-surprise-btn:hover:not(:disabled) {
          transform: translateY(-1px);
          box-shadow: 0 8px 24px rgba(14, 165, 233, 0.52);
        }
        .home-surprise-btn:disabled {
          opacity: 0.72;
          cursor: wait;
        }
        .home-briefing-pill {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          margin-top: 2px;
          padding: 5px 12px;
          border-radius: 999px;
          border: 1px solid rgba(125, 211, 252, 0.45);
          background: rgba(10, 16, 28, 0.72);
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
          color: #f1f5f9;
          font-size: 11.5px;
          font-weight: 650;
          cursor: pointer;
        }
        .home-briefing-dot {
          width: 7px;
          height: 7px;
          border-radius: 999px;
          background: #38bdf8;
          box-shadow: 0 0 8px #38bdf8;
        }
        .home-briefing-tag {
          font-size: 9.5px;
          font-weight: 800;
          letter-spacing: 0.04em;
          padding: 1px 6px;
          border-radius: 999px;
          background: rgba(56, 189, 248, 0.24);
          color: #bae6fd;
        }
        .home-hero-subtitle {
          margin: 0;
          max-width: 520px;
          font-size: 13px;
          line-height: 1.45;
          color: #cbd5e1;
          text-shadow: 0 2px 10px rgba(0, 0, 0, 0.55);
        }
        .home-hero-builder {
          width: 100%;
          max-width: 640px;
        }
        .home-hero-voice-first {
          padding: 36px 0 18px;
          gap: 18px;
        }
        .home-explore-trigger {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 7px 14px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.06);
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
          color: rgba(248, 250, 252, 0.9);
          font-size: 12.5px;
          font-weight: 600;
          letter-spacing: -0.01em;
          cursor: pointer;
          transition: background 0.16s ease, border-color 0.16s ease;
        }
        .home-explore-trigger:hover,
        .home-explore-trigger.is-open {
          background: rgba(255, 255, 255, 0.13);
          border-color: rgba(255, 255, 255, 0.28);
        }
        .home-explore-backdrop {
          position: fixed;
          inset: 0;
          z-index: 80;
        }
        .home-explore-popover {
          position: absolute;
          top: calc(100% + 10px);
          right: 0;
          width: 280px;
          padding: 12px;
          border-radius: 18px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(15, 23, 42, 0.88);
          backdrop-filter: blur(26px) saturate(160%);
          -webkit-backdrop-filter: blur(26px) saturate(160%);
          box-shadow: 0 22px 50px rgba(0, 0, 0, 0.55);
          z-index: 90;
        }
        .home-explore-grid {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 4px;
        }
        .home-explore-grid button,
        .home-explore-actions button {
          display: flex;
          align-items: center;
          gap: 8px;
          width: 100%;
          padding: 8px 10px;
          border: none;
          border-radius: 10px;
          background: transparent;
          color: #e2e8f0;
          font-size: 12.5px;
          font-weight: 560;
          cursor: pointer;
          text-align: left;
          transition: background 0.14s ease, color 0.14s ease;
        }
        .home-explore-grid button:hover,
        .home-explore-actions button:hover {
          background: rgba(255, 255, 255, 0.09);
          color: #ffffff;
        }
        .home-explore-divider {
          height: 1px;
          background: rgba(255, 255, 255, 0.09);
          margin: 8px 2px;
        }
        .home-explore-actions {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .home-spotlight-bar {
          display: flex;
          align-items: center;
          gap: 10px;
          width: 100%;
          max-width: 472px;
          margin-top: 14px;
          padding: 10px 14px 10px 16px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(15, 23, 42, 0.54);
          backdrop-filter: blur(24px) saturate(155%);
          -webkit-backdrop-filter: blur(24px) saturate(155%);
          box-shadow: 0 10px 28px rgba(0, 0, 0, 0.24), inset 0 1px 0 rgba(255, 255, 255, 0.14);
          transition: border-color 0.2s ease, background 0.2s ease, box-shadow 0.2s ease;
        }
        .home-spotlight-bar:focus-within {
          border-color: rgba(125, 211, 252, 0.55);
          background: rgba(15, 23, 42, 0.76);
          box-shadow: 0 12px 34px rgba(14, 165, 233, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.16);
        }
        .home-atlas-guide-wrap {
          width: 100%;
          max-width: 520px;
          margin: 8px auto 2px;
          display: flex;
          flex-direction: column;
          align-items: center;
        }
        .home-atlas-guide-trigger {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          border: 1px solid rgba(226, 232, 240, 0.18);
          background: rgba(15, 23, 42, 0.52);
          color: rgba(241, 245, 249, 0.88);
          border-radius: 999px;
          padding: 5px 13px;
          font-size: 0.74rem;
          font-weight: 600;
          cursor: pointer;
          transition: background 0.16s ease, border-color 0.16s ease, color 0.16s ease;
        }
        .home-atlas-guide-trigger:hover,
        .home-atlas-guide-trigger.is-open {
          background: rgba(56, 189, 248, 0.16);
          border-color: rgba(125, 211, 252, 0.48);
          color: #f8fafc;
        }
        .home-atlas-guide-caret {
          font-size: 0.72rem;
          opacity: 0.85;
        }
        .home-atlas-guide-panel {
          width: 100%;
          margin-top: 9px;
          padding: 14px;
          border-radius: 18px;
          background: linear-gradient(180deg, rgba(13, 19, 35, 0.96) 0%, rgba(7, 11, 22, 0.98) 100%);
          border: 1px solid rgba(226, 232, 240, 0.22);
          box-shadow: 0 18px 38px rgba(0, 0, 0, 0.56);
          display: flex;
          flex-direction: column;
          gap: 12px;
          text-align: left;
          box-sizing: border-box;
        }
        .home-atlas-guide-head {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 10px;
          padding-bottom: 8px;
          border-bottom: 1px solid rgba(226, 232, 240, 0.1);
        }
        .home-atlas-guide-heading {
          display: block;
          font-size: 0.88rem;
          font-weight: 700;
          color: #f8fafc;
          letter-spacing: -0.01em;
        }
        .home-atlas-guide-sub {
          margin: 3px 0 0;
          font-size: 0.72rem;
          color: rgba(203, 213, 225, 0.76);
          line-height: 1.35;
        }
        .home-atlas-guide-close {
          flex-shrink: 0;
          width: 26px;
          height: 26px;
          border-radius: 999px;
          border: 1px solid rgba(226, 232, 240, 0.16);
          background: rgba(30, 41, 59, 0.55);
          color: rgba(226, 232, 240, 0.85);
          font-size: 0.75rem;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }
        .home-atlas-guide-group {
          display: flex;
          flex-direction: column;
          gap: 7px;
        }
        .home-atlas-guide-group-title {
          font-size: 0.68rem;
          font-weight: 700;
          letter-spacing: 0.06em;
          color: rgba(125, 211, 252, 0.88);
          text-transform: uppercase;
        }
        .home-atlas-guide-items {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 7px;
        }
        .home-atlas-guide-item {
          display: flex;
          align-items: center;
          gap: 8px;
          border: 1px solid rgba(226, 232, 240, 0.13);
          background: rgba(30, 41, 59, 0.52);
          color: #f1f5f9;
          border-radius: 12px;
          padding: 8px 10px;
          font-size: 0.74rem;
          font-weight: 500;
          line-height: 1.25;
          text-align: left;
          cursor: pointer;
          transition: background 0.15s ease, border-color 0.15s ease, transform 0.12s ease;
        }
        .home-atlas-guide-item:hover {
          background: rgba(56, 189, 248, 0.18);
          border-color: rgba(125, 211, 252, 0.48);
          color: #ffffff;
          transform: translateY(-1px);
        }
        .home-atlas-guide-item-icon {
          font-size: 0.95rem;
          line-height: 1;
          flex-shrink: 0;
        }
        .home-atlas-guide-item-text {
          min-width: 0;
        }
        .home-launch-live-pill {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          margin: 8px auto 2px;
          padding: 6px 14px;
          border-radius: 999px;
          background: rgba(14, 165, 233, 0.16);
          border: 1px solid rgba(125, 211, 252, 0.44);
          color: #e0f2fe;
          font-size: 0.78rem;
          font-weight: 600;
        }
        .home-launch-live-dot {
          width: 7px;
          height: 7px;
          border-radius: 999px;
          background: #38bdf8;
          box-shadow: 0 0 8px #38bdf8;
          animation: homeLaunchPulse 1s ease-in-out infinite;
        }
        @keyframes homeLaunchPulse {
          0%, 100% { opacity: 0.45; transform: scale(0.85); }
          50% { opacity: 1; transform: scale(1.15); }
        }
        .home-spotlight-icon {
          color: rgba(148, 163, 184, 0.82);
          flex-shrink: 0;
        }
        .home-spotlight-input {
          flex: 1;
          min-width: 0;
          border: none;
          outline: none;
          background: transparent;
          color: #f8fafc;
          font-size: 13.5px;
          font-weight: 480;
          letter-spacing: -0.01em;
        }
        .home-spotlight-input::placeholder {
          color: rgba(148, 163, 184, 0.76);
        }
        .home-spotlight-go {
          padding: 4px 12px;
          border-radius: 999px;
          border: none;
          background: rgba(255, 255, 255, 0.92);
          color: #0f172a;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          transition: transform 0.14s ease, opacity 0.14s ease;
        }
        .home-spotlight-go:hover:not(:disabled) {
          transform: scale(1.03);
        }
        .home-apple-pills {
          margin-top: 6px;
          gap: 10px;
        }
        .home-crystal-tiles {
          margin-top: 18px;
          display: flex;
          flex-wrap: wrap;
          justify-content: center;
          align-items: center;
          gap: 12px;
        }
        .home-crystal-tile {
          width: 96px;
          height: 82px;
          padding: 10px 8px;
          border-radius: 20px;
          border: 1px solid rgba(255, 255, 255, 0.13);
          background: linear-gradient(
            160deg,
            rgba(255, 255, 255, 0.1) 0%,
            rgba(255, 255, 255, 0.03) 58%,
            rgba(255, 255, 255, 0.06) 100%
          );
          backdrop-filter: blur(24px) saturate(165%);
          -webkit-backdrop-filter: blur(24px) saturate(165%);
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.24),
            inset 0 -1px 0 rgba(255, 255, 255, 0.05),
            0 8px 22px rgba(0, 0, 0, 0.22);
          color: rgba(248, 250, 252, 0.92);
          display: inline-flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 8px;
          cursor: pointer;
          transition:
            transform 0.22s cubic-bezier(0.22, 1, 0.36, 1),
            border-color 0.2s ease,
            background 0.2s ease,
            box-shadow 0.2s ease;
        }
        .home-crystal-tile:hover:not(:disabled) {
          transform: translateY(-1.5px);
          border-color: rgba(255, 255, 255, 0.26);
          background: linear-gradient(
            160deg,
            rgba(255, 255, 255, 0.16) 0%,
            rgba(255, 255, 255, 0.05) 58%,
            rgba(255, 255, 255, 0.1) 100%
          );
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.42),
            0 12px 26px rgba(0, 0, 0, 0.28);
        }
        .home-crystal-tile:active:not(:disabled) {
          transform: scale(0.965);
          transition-duration: 0.08s;
        }
        .home-crystal-tile:disabled {
          opacity: 0.65;
          cursor: wait;
        }
        .home-crystal-tile.is-center-gold {
          border-color: rgba(251, 191, 36, 0.32);
          background: linear-gradient(
            160deg,
            rgba(251, 191, 36, 0.14) 0%,
            rgba(255, 255, 255, 0.04) 58%,
            rgba(251, 191, 36, 0.07) 100%
          );
          box-shadow:
            inset 0 1px 0 rgba(254, 243, 199, 0.4),
            0 10px 24px rgba(0, 0, 0, 0.24);
          color: #fef3c7;
        }
        .home-crystal-tile.is-center-gold:hover:not(:disabled) {
          border-color: rgba(251, 191, 36, 0.48);
          box-shadow:
            inset 0 1px 0 rgba(254, 243, 199, 0.55),
            0 12px 28px rgba(251, 191, 36, 0.12),
            0 10px 24px rgba(0, 0, 0, 0.28);
        }
        .home-crystal-tile.is-center-diamond {
          border-color: rgba(125, 211, 252, 0.36);
          background: linear-gradient(
            160deg,
            rgba(56, 189, 248, 0.16) 0%,
            rgba(255, 255, 255, 0.04) 58%,
            rgba(125, 211, 252, 0.09) 100%
          );
          box-shadow:
            inset 0 1px 0 rgba(224, 242, 254, 0.42),
            0 10px 24px rgba(0, 0, 0, 0.24);
          color: #e0f2fe;
        }
        .home-crystal-tile.is-center-diamond:hover:not(:disabled) {
          border-color: rgba(125, 211, 252, 0.54);
          box-shadow:
            inset 0 1px 0 rgba(224, 242, 254, 0.58),
            0 12px 28px rgba(56, 189, 248, 0.16),
            0 10px 24px rgba(0, 0, 0, 0.28);
        }
        .home-crystal-dot-ring {
          width: 32px;
          height: 32px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.12);
          background: rgba(255, 255, 255, 0.05);
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.2);
          color: rgba(248, 250, 252, 0.92);
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }
        .home-crystal-dot-ring.is-gold {
          width: 34px;
          height: 34px;
          border-color: rgba(251, 191, 36, 0.28);
          background: rgba(251, 191, 36, 0.1);
          box-shadow: inset 0 1px 0 rgba(254, 243, 199, 0.34);
        }
        .home-crystal-dot-ring.is-diamond {
          width: 34px;
          height: 34px;
          border-color: rgba(125, 211, 252, 0.32);
          background: rgba(56, 189, 248, 0.12);
          box-shadow: inset 0 1px 0 rgba(224, 242, 254, 0.38);
        }
        .home-crystal-label {
          font-size: 10.5px;
          font-weight: 580;
          letter-spacing: -0.015em;
          line-height: 1.15;
          text-align: center;
          white-space: normal;
        }
        @media (max-width: 560px) {
          .home-crystal-tiles {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            width: 100%;
            max-width: 312px;
            margin-left: auto;
            margin-right: auto;
            gap: 8px;
          }
          .home-crystal-tile {
            width: 100%;
            height: 76px;
            border-radius: 17px;
            gap: 6px;
          }
          .home-crystal-label {
            font-size: 10.5px;
          }
        }
        .home-glass-chip.is-apple {
          padding: 7px 16px;
          background: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(255, 255, 255, 0.12);
          color: rgba(241, 245, 249, 0.88);
          font-size: 12.5px;
          font-weight: 580;
          letter-spacing: -0.01em;
          box-shadow: none;
        }
        .home-glass-chip.is-apple:hover:not(:disabled) {
          background: rgba(255, 255, 255, 0.14);
          border-color: rgba(255, 255, 255, 0.26);
          color: #ffffff;
          box-shadow: none;
        }
        .home-country-music-card {
          position: relative;
        }
        .home-country-music-flag {
          position: absolute;
          top: 14px;
          right: 16px;
          font-size: 34px;
          line-height: 1;
          filter: drop-shadow(0 6px 14px rgba(0, 0, 0, 0.45));
          pointer-events: none;
        }
        .home-catalog-toggle-wrap {
          display: flex;
          justify-content: center;
          margin-top: -6px;
        }
        .home-catalog-toggle {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 9px 18px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(15, 23, 42, 0.44);
          backdrop-filter: blur(18px);
          -webkit-backdrop-filter: blur(18px);
          color: rgba(241, 245, 249, 0.88);
          font-size: 12.5px;
          font-weight: 560;
          letter-spacing: -0.01em;
          cursor: pointer;
          transition: background 0.18s ease, border-color 0.18s ease, color 0.18s ease, transform 0.15s ease;
        }
        .home-catalog-toggle:hover,
        .home-catalog-toggle.is-open {
          background: rgba(255, 255, 255, 0.14);
          border-color: rgba(255, 255, 255, 0.30);
          color: #ffffff;
          transform: translateY(-1px);
        }
        .home-catalog-drawer {
          display: flex;
          flex-direction: column;
          gap: 30px;
          animation: homeCatalogFadeIn 0.24s ease-out;
        }
        @keyframes homeCatalogFadeIn {
          from { opacity: 0; transform: translateY(-6px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .home-atlas-signal-mic.is-hero-star {
          width: 96px;
          height: 96px;
          margin-bottom: 6px;
          border: 1.5px solid rgba(125, 211, 252, 0.58);
          box-shadow: 0 0 38px rgba(56, 189, 248, 0.38), 0 12px 32px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.35);
        }
        .home-atlas-mic-core.is-hero-star {
          width: 46px;
          height: 46px;
          background: rgba(255, 255, 255, 0.16);
          border: 1px solid rgba(255, 255, 255, 0.36);
        }
        .home-hero-voice-title {
          font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Inter', sans-serif !important;
          font-size: clamp(23px, 3.5vw, 34px) !important;
          font-weight: 300 !important;
          letter-spacing: -0.022em !important;
          line-height: 1.18 !important;
          color: rgba(255, 255, 255, 0.96);
          text-shadow: 0 2px 18px rgba(0, 0, 0, 0.35);
          margin: 4px 0 0 !important;
        }
        .home-hero-voice-hint {
          margin: 0;
          max-width: 460px;
          font-size: 13.5px;
          line-height: 1.4;
          color: #bae6fd;
          opacity: 0.92;
          text-shadow: 0 2px 10px rgba(0, 0, 0, 0.45);
        }
        .home-hero-voice-suggestion {
          margin: 8px 0 0;
          padding: 4px 12px;
          border-radius: 999px;
          border: 1px solid transparent;
          background: transparent;
          color: rgba(226, 232, 240, 0.68);
          font-size: 12.5px;
          font-weight: 500;
          letter-spacing: -0.01em;
          line-height: 1.35;
          cursor: pointer;
          transition: color 0.18s ease, background 0.18s ease, border-color 0.18s ease, transform 0.14s ease;
        }
        .home-hero-voice-suggestion strong {
          color: #ffffff;
          font-weight: 650;
        }
        .home-hero-voice-suggestion:hover {
          color: rgba(248, 250, 252, 0.94);
          background: rgba(255, 255, 255, 0.06);
          border-color: rgba(255, 255, 255, 0.12);
        }
        .home-hero-voice-suggestion:active {
          transform: scale(0.97);
        }
        .home-quick-chips {
          margin-top: 8px;
          gap: 10px;
        }
        .home-glass-chip {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 8px 16px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(15, 23, 42, 0.52);
          backdrop-filter: blur(16px) saturate(150%);
          -webkit-backdrop-filter: blur(16px) saturate(150%);
          color: #f1f5f9;
          font-size: 12.5px;
          font-weight: 680;
          cursor: pointer;
          box-shadow: 0 4px 16px rgba(0, 0, 0, 0.24), inset 0 1px 0 rgba(255, 255, 255, 0.12);
          transition: transform 0.15s ease, background 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
        }
        .home-glass-chip:hover:not(:disabled) {
          transform: translateY(-1px);
          background: rgba(30, 41, 59, 0.78);
          border-color: rgba(125, 211, 252, 0.55);
          box-shadow: 0 6px 20px rgba(14, 165, 233, 0.25);
        }
        .home-glass-chip.is-accent {
          border-color: rgba(125, 211, 252, 0.42);
          background: linear-gradient(135deg, rgba(14, 116, 144, 0.42), rgba(15, 23, 42, 0.65));
          color: #e0f2fe;
        }
        .home-glass-chip:disabled {
          opacity: 0.65;
          cursor: wait;
        }
        .home-hero-quiet-links {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-wrap: wrap;
          gap: 8px;
          margin-top: 6px;
        }
        .home-quiet-link {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 4px 8px;
          border: none;
          background: transparent;
          color: rgba(203, 213, 225, 0.78);
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          border-radius: 999px;
          transition: color 0.15s ease, background 0.15s ease;
        }
        .home-quiet-link:hover,
        .home-quiet-link.is-open {
          color: #e0f2fe;
          background: rgba(255, 255, 255, 0.08);
        }
        .home-quiet-sep {
          color: rgba(148, 163, 184, 0.4);
          font-size: 12px;
        }
        .home-hero-builder-reveal {
          animation: homeBuilderFadeIn 0.2s ease-out;
        }
        @keyframes homeBuilderFadeIn {
          from { opacity: 0; transform: translateY(-6px); }
          to { opacity: 1; transform: translateY(0); }
        }

        /* ── SECCIONES ── */
        .home-section {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .home-sec-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          flex-wrap: wrap;
        }
        .home-sec-title {
          display: inline-flex;
          align-items: center;
          gap: 7px;
        }
        .home-sec-title h2 {
          margin: 0;
          font-size: 16px;
          font-weight: 780;
          color: #ffffff;
        }
        .home-sec-sub {
          display: block;
          margin-top: 2px;
          font-size: 12px;
          color: rgba(245, 245, 247, 0.68);
        }
        .home-sec-link {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          border: 0;
          background: transparent;
          color: #7dd3fc;
          font-size: 12.5px;
          font-weight: 700;
          cursor: pointer;
          padding: 4px 6px;
        }
        .home-sec-link:hover {
          color: #ffffff;
        }
        .home-sec-controls {
          display: inline-flex;
          align-items: center;
          gap: 8px;
        }
        .home-carousel-nav {
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }
        .home-carousel-btn {
          width: 32px;
          height: 32px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          background: rgba(255, 255, 255, 0.08);
          color: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          touch-action: manipulation;
          transition: background 150ms ease-out, border-color 150ms ease-out, scale 150ms ease-out;
        }
        .home-carousel-btn:hover {
          background: rgba(255, 255, 255, 0.18);
          border-color: rgba(100, 210, 255, 0.55);
        }
        .home-carousel-btn:active {
          scale: 0.94;
        }
        .home-sig-all-btn {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 7px 14px;
          border-radius: 999px;
          border: 1px solid rgba(100, 210, 255, 0.45);
          background: rgba(0, 113, 227, 0.28);
          color: #e0f2fe;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          white-space: nowrap;
          touch-action: manipulation;
          transition: background 150ms ease-out, scale 150ms ease-out;
        }
        .home-sig-all-btn:hover {
          background: #0071e3;
          color: #ffffff;
        }
        .home-sig-all-btn:active {
          scale: 0.97;
        }

        /* ── CARRUSELES HORIZONTALES (Scroll Snap + Overscroll-X Contain) ── */
        .home-hscroll {
          display: flex;
          flex-wrap: nowrap;
          gap: 12px;
          overflow-x: auto;
          scroll-snap-type: x mandatory;
          overscroll-behavior-x: contain;
          touch-action: manipulation;
          scrollbar-width: none;
          -webkit-overflow-scrolling: touch;
          padding-bottom: 4px;
        }
        @media (prefers-reduced-motion: no-preference) {
          .home-hscroll {
            scroll-behavior: smooth;
          }
        }
        .home-hscroll::-webkit-scrollbar {
          display: none;
        }
        .home-hscroll > * {
          scroll-snap-align: start;
        }
        .home-layout :where(button, a, [tabindex]):focus-visible {
          outline: 2px solid #64d2ff;
          outline-offset: 3px;
        }
        .home-cw-card:active,
        .home-sig-card:active,
        .home-eco-card:active {
          scale: 0.98;
        }

        /* ── 2. TARJETAS SEGUIR VIENDO ── */
        .home-cw-card {
          width: 214px;
          flex-shrink: 0;
          padding: 8px;
          border-radius: 15px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(16, 20, 30, 0.64);
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
          color: #ffffff;
          text-align: left;
          display: flex;
          flex-direction: column;
          gap: 6px;
          cursor: pointer;
          transition: transform 0.16s ease, border-color 0.16s ease;
        }
        .home-cw-card:hover {
          transform: translateY(-2px);
          border-color: rgba(100, 210, 255, 0.55);
        }
        .home-cw-thumb {
          position: relative;
          width: 100%;
          aspect-ratio: 16 / 9;
          border-radius: 10px;
          overflow: hidden;
          background: #000000;
        }
        .home-cw-thumb img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .home-cw-fallback {
          width: 100%;
          height: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          background: linear-gradient(135deg, #111827, #1d4ed8);
        }
        .home-cw-time {
          position: absolute;
          right: 6px;
          bottom: 8px;
          padding: 2px 6px;
          border-radius: 6px;
          background: rgba(0, 0, 0, 0.8);
          font-size: 10px;
          font-weight: 700;
        }
        .home-cw-bar {
          position: absolute;
          left: 0;
          right: 0;
          bottom: 0;
          height: 3px;
          background: rgba(255, 255, 255, 0.22);
        }
        .home-cw-bar span {
          display: block;
          height: 100%;
          background: #0a84ff;
        }
        .home-cw-title {
          font-size: 12.5px;
          font-weight: 720;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .home-cw-sub {
          font-size: 11px;
          color: rgba(245, 245, 247, 0.68);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        /* ── 3. TARJETAS DE SEÑALES 16:9 ── */
        .home-sig-card {
          position: relative;
          width: 236px;
          aspect-ratio: 16 / 9;
          flex-shrink: 0;
          padding: 0;
          border-radius: 16px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          overflow: hidden;
          background: #0b101b;
          cursor: pointer;
          text-align: left;
          transition: transform 0.18s ease, border-color 0.18s ease;
        }
        .home-sig-card:hover {
          transform: translateY(-2px);
          border-color: rgba(100, 210, 255, 0.58);
        }
        .home-sig-card img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .home-sig-scrim {
          position: absolute;
          inset: 0;
          background: linear-gradient(180deg, rgba(0, 0, 0, 0.36) 0%, rgba(0, 0, 0, 0.08) 42%, rgba(0, 0, 0, 0.88) 100%);
        }
        .home-sig-pill {
          position: absolute;
          top: 8px;
          left: 8px;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 2px 8px;
          border-radius: 999px;
          background: rgba(10, 14, 22, 0.8);
          border: 1px solid rgba(100, 210, 255, 0.48);
          color: #ffffff;
          font-size: 10px;
          font-weight: 700;
        }
        .home-sig-info {
          position: absolute;
          left: 10px;
          right: 10px;
          bottom: 9px;
          display: flex;
          flex-direction: column;
          gap: 1px;
        }
        .home-sig-info strong {
          font-size: 13px;
          font-weight: 760;
          color: #ffffff;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .home-sig-info span {
          font-size: 10.5px;
          color: rgba(245, 245, 247, 0.78);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        /* ── 4. TU ECOSISTEMA (4 TARJETAS LIMPIAS) ── */
        .home-eco-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 12px;
        }
        .home-eco-card {
          display: flex;
          align-items: center;
          gap: 11px;
          padding: 13px 14px;
          border-radius: 16px;
          border: 1px solid rgba(255, 255, 255, 0.18);
          background: rgba(18, 22, 32, 0.66);
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
          color: #ffffff;
          text-align: left;
          cursor: pointer;
          transition: transform 0.16s ease, border-color 0.16s ease, background 0.16s ease;
        }
        .home-eco-card:hover {
          transform: translateY(-2px);
          border-color: rgba(100, 210, 255, 0.52);
          background: rgba(24, 30, 44, 0.8);
        }
        .home-eco-card.is-split {
          cursor: default;
          padding-right: 10px;
        }
        .home-eco-main-hit {
          display: flex;
          align-items: center;
          gap: 11px;
          flex: 1;
          min-width: 0;
          border: 0;
          background: transparent;
          color: inherit;
          text-align: left;
          padding: 0;
          cursor: pointer;
        }
        .home-eco-ico {
          width: 38px;
          height: 38px;
          border-radius: 12px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .home-eco-ico.is-tv {
          background: rgba(10, 132, 255, 0.22);
          color: #64d2ff;
        }
        .home-eco-ico.is-music {
          background: rgba(236, 72, 153, 0.22);
          color: #f9a8d4;
        }
        .home-eco-ico.is-read {
          background: rgba(245, 158, 11, 0.22);
          color: #fcd34d;
        }
        .home-eco-ico.is-profile {
          background: rgba(52, 211, 153, 0.22);
          color: #6ee7b7;
        }
        .home-eco-text {
          min-width: 0;
          flex: 1;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .home-eco-text strong {
          font-size: 13.5px;
          font-weight: 760;
          color: #ffffff;
        }
        .home-eco-text span {
          font-size: 11.5px;
          color: rgba(245, 245, 247, 0.72);
          line-height: 1.25;
        }
        .home-eco-arrow {
          color: rgba(245, 245, 247, 0.5);
          flex-shrink: 0;
        }
        .home-eco-mini-pill {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 5px 9px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.22);
          background: rgba(255, 255, 255, 0.1);
          color: #ffffff;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
          flex-shrink: 0;
        }
        .home-eco-mini-pill:hover {
          background: rgba(100, 210, 255, 0.24);
          border-color: rgba(100, 210, 255, 0.55);
        }

        /* ── 5. GUÍA RÁPIDA EJECUTIVA (MANUAL CORTO) ── */
        .home-manual-brief {
          padding: 20px 22px;
          border-radius: 20px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: linear-gradient(
            155deg,
            rgba(255, 255, 255, 0.08) 0%,
            rgba(16, 22, 36, 0.72) 55%,
            rgba(10, 14, 24, 0.86) 100%
          );
          backdrop-filter: blur(18px);
          -webkit-backdrop-filter: blur(18px);
          display: flex;
          flex-direction: column;
          gap: 16px;
        }
        .home-mb-head {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 14px;
          flex-wrap: wrap;
        }
        .home-mb-eyebrow {
          display: inline-block;
          font-size: 10.5px;
          font-weight: 800;
          letter-spacing: 0.08em;
          color: #64d2ff;
          margin-bottom: 4px;
        }
        .home-mb-head h2 {
          margin: 0 0 5px;
          font-size: 18px;
          font-weight: 800;
          color: #ffffff;
        }
        .home-mb-head p {
          margin: 0;
          max-width: 580px;
          font-size: 13px;
          line-height: 1.45;
          color: rgba(226, 232, 240, 0.8);
        }
        .home-mb-cta-group {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }
        .home-mb-btn {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 8px 13px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.22);
          background: rgba(255, 255, 255, 0.08);
          color: #ffffff;
          font-size: 12px;
          font-weight: 720;
          cursor: pointer;
          transition: background 0.14s ease, border-color 0.14s ease;
        }
        .home-mb-btn:hover {
          background: rgba(255, 255, 255, 0.16);
          border-color: rgba(100, 210, 255, 0.6);
        }
        .home-mb-btn.primary {
          background: #0071e3;
          border-color: #64d2ff;
        }
        .home-mb-btn.primary:hover {
          background: #0a84ff;
        }
        .home-mb-pillars {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 12px;
        }
        .home-mb-pillar {
          padding: 13px 14px;
          border-radius: 14px;
          border: 1px solid rgba(255, 255, 255, 0.12);
          background: rgba(255, 255, 255, 0.05);
          display: flex;
          flex-direction: column;
          gap: 5px;
        }
        .home-mb-pillar strong {
          font-size: 13.5px;
          font-weight: 780;
          color: #ffffff;
        }
        .home-mb-pillar span {
          font-size: 12px;
          line-height: 1.42;
          color: rgba(226, 232, 240, 0.76);
        }

        @media (max-width: 960px) {
          .home-mb-pillars {
            grid-template-columns: 1fr;
          }
          .home-navbar {
            display: none;
          }
          .home-eco-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
        @media (max-width: 640px) {
          .home-main {
            padding: 14px 12px 0;
            gap: 22px;
          }
          .home-hero {
            padding: 4px 0 0;
            gap: 12px;
          }
          .home-hero-subtitle {
            font-size: 12.5px;
          }
          .home-sig-card {
            width: 204px;
          }
          .home-cw-card {
            width: 186px;
          }
          .home-written-card {
            width: 220px;
          }
          .home-eco-grid {
            grid-template-columns: 1fr;
            gap: 9px;
          }
        }
        /* ── 3B. SEÑALES ESCRITAS (CARRUSEL 1 NOTA POR DIARIO) ── */
        .home-written-track {
          display: flex;
          gap: 12px;
          overflow-x: auto;
          scroll-snap-type: x proximity;
          padding: 2px 2px 8px;
          scrollbar-width: none;
        }
        .home-written-track::-webkit-scrollbar {
          display: none;
        }
        .home-written-card {
          flex: 0 0 auto;
          width: 248px;
          scroll-snap-align: start;
          display: flex;
          flex-direction: column;
          padding: 0;
          border-radius: 16px;
          overflow: hidden;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(15, 20, 32, 0.78);
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
          color: #f5f5f7;
          text-align: left;
          cursor: pointer;
          transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
        }
        .home-written-card:hover {
          transform: translateY(-2px);
          border-color: rgba(100, 210, 255, 0.55);
          box-shadow: 0 10px 24px rgba(0, 0, 0, 0.34);
        }
        .home-written-media {
          position: relative;
          width: 100%;
          aspect-ratio: 16 / 9;
          background: linear-gradient(135deg, #101829, #1b2842);
          overflow: hidden;
        }
        .home-written-media > img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .home-written-fallback {
          width: 100%;
          height: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          color: rgba(226, 232, 240, 0.85);
          font-size: 13px;
          font-weight: 700;
        }
        .home-written-fallback img {
          width: 22px;
          height: 22px;
          border-radius: 5px;
        }
        .home-written-scrim {
          position: absolute;
          inset: 0;
          background: linear-gradient(180deg, rgba(6, 10, 18, 0.55) 0%, rgba(6, 10, 18, 0) 55%);
          pointer-events: none;
        }
        .home-written-outlet {
          position: absolute;
          top: 8px;
          left: 8px;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 3px 8px;
          border-radius: 999px;
          background: rgba(8, 12, 22, 0.78);
          border: 1px solid rgba(255, 255, 255, 0.2);
          backdrop-filter: blur(8px);
          font-size: 10.5px;
          font-weight: 740;
          color: #ffffff;
        }
        .home-written-outlet img {
          width: 12px;
          height: 12px;
          border-radius: 3px;
        }
        .home-written-age {
          position: absolute;
          top: 8px;
          right: 8px;
          padding: 3px 7px;
          border-radius: 999px;
          background: rgba(8, 12, 22, 0.74);
          font-size: 10px;
          font-weight: 680;
          color: #7dd3fc;
        }
        .home-written-body {
          padding: 10px 11px 12px;
        }
        .home-written-body strong {
          display: -webkit-box;
          -webkit-line-clamp: 3;
          -webkit-box-orient: vertical;
          overflow: hidden;
          font-size: 12.5px;
          line-height: 1.35;
          font-weight: 700;
          color: #f8fafc;
        }
        /* ── 3C. LIBROS GRATIS (CARRUSEL DE PORTADAS) ── */
        .home-ebook-search {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 5px 7px 5px 12px;
          margin-bottom: 10px;
          border-radius: 14px;
          border: 1px solid rgba(52, 211, 153, 0.3);
          background: rgba(12, 18, 30, 0.78);
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
        }
        .home-ebook-search input {
          flex: 1;
          min-width: 0;
          height: 32px;
          border: none;
          background: transparent;
          color: #f8fafc;
          font-size: 12.5px;
          outline: none;
        }
        .home-ebook-search input::placeholder {
          color: rgba(203, 213, 225, 0.58);
        }
        .home-ebook-search button {
          height: 30px;
          padding: 0 12px;
          border-radius: 9px;
          border: 1px solid rgba(52, 211, 153, 0.5);
          background: rgba(16, 185, 129, 0.2);
          color: #6ee7b7;
          font-size: 11.5px;
          font-weight: 740;
          cursor: pointer;
          flex-shrink: 0;
        }
        .home-ebook-search button:hover {
          background: rgba(16, 185, 129, 0.34);
          color: #ffffff;
        }
        .home-ebook-card {
          flex: 0 0 auto;
          width: 146px;
          scroll-snap-align: start;
          display: flex;
          flex-direction: column;
          padding: 0;
          border-radius: 14px;
          overflow: hidden;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(15, 20, 32, 0.8);
          color: #f5f5f7;
          text-align: left;
          cursor: pointer;
          transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
        }
        .home-ebook-card:hover {
          transform: translateY(-2px);
          border-color: rgba(52, 211, 153, 0.65);
          box-shadow: 0 10px 22px rgba(0, 0, 0, 0.36);
        }
        .home-ebook-cover {
          position: relative;
          width: 100%;
          aspect-ratio: 2 / 3;
          background: linear-gradient(145deg, #131b2e, #243454);
          overflow: hidden;
        }
        .home-ebook-cover img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .home-ebook-editorial {
          position: relative;
          width: 100%;
          height: 100%;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          padding: 32px 11px 11px 16px;
          box-sizing: border-box;
          background: linear-gradient(155deg, #1b2a4a 0%, #0f172a 100%);
        }
        .home-ebook-spine {
          position: absolute;
          left: 0;
          top: 0;
          bottom: 0;
          width: 7px;
          background: linear-gradient(90deg, rgba(255, 255, 255, 0.22), rgba(0, 0, 0, 0.35));
        }
        .home-ebook-editorial strong {
          font-family: Georgia, "Times New Roman", serif;
          font-size: 12.5px;
          line-height: 1.25;
          font-weight: 700;
          color: #f8fafc;
          display: -webkit-box;
          -webkit-line-clamp: 4;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
        .home-ebook-editorial span {
          font-size: 9.5px;
          color: rgba(226, 232, 240, 0.78);
          border-top: 1px solid rgba(255, 255, 255, 0.18);
          padding-top: 5px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .home-ebook-badge {
          position: absolute;
          top: 7px;
          left: 7px;
          padding: 2px 6px;
          border-radius: 999px;
          background: rgba(16, 185, 129, 0.92);
          color: #03150e;
          font-size: 9px;
          font-weight: 800;
          letter-spacing: 0.04em;
        }
        .home-ebook-meta {
          padding: 8px 9px 10px;
          display: flex;
          flex-direction: column;
          gap: 3px;
        }
        .home-ebook-meta strong {
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
          font-size: 12px;
          line-height: 1.28;
          font-weight: 720;
          color: #f8fafc;
        }
        .home-ebook-meta span {
          font-size: 10.5px;
          color: rgba(203, 213, 225, 0.72);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        /* Halo de estudio suave detrás del Disco Vinilo + respuesta táctil en los 4 accesos */
        .home-vinyl-studio-stage {
          position: relative;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }
        .home-vinyl-studio-halo {
          position: absolute;
          inset: -26px;
          border-radius: 999px;
          pointer-events: none;
          background: radial-gradient(
            circle,
            rgba(56, 189, 248, 0.24) 0%,
            rgba(148, 163, 184, 0.09) 46%,
            transparent 72%
          );
          animation: homeVinylHaloBreathe 7.5s ease-in-out infinite;
          will-change: opacity;
        }
        @keyframes homeVinylHaloBreathe {
          0%, 100% { opacity: 0.55; }
          50% { opacity: 1; }
        }
        @media (prefers-reduced-motion: reduce) {
          .home-vinyl-studio-halo { animation: none; opacity: 0.72; }
        }
        .home-crystal-tiles-4 .home-crystal-tile {
          transition: transform 0.14s ease, border-color 0.16s ease, background 0.16s ease;
        }
        .home-crystal-tiles-4 .home-crystal-tile:active {
          transform: scale(0.95);
        }
        .home-crystal-tiles-4 .home-crystal-label {
          white-space: nowrap;
        }
        /* Tipografía editorial de lujo para el lema central */
        .home-hero-speech-lead {
          font-family: 'Playfair Display', Georgia, 'Times New Roman', serif !important;
          font-style: italic;
          font-weight: 500 !important;
          font-size: 1.2rem !important;
          letter-spacing: 0.015em !important;
          line-height: 1.35 !important;
          background: linear-gradient(180deg, #ffffff 0%, #cbd5e1 100%);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          text-shadow: 0 2px 18px rgba(148, 163, 184, 0.22);
          margin: 4px 0 0 !important;
        }
        @media (max-width: 640px) {
          .home-ebook-card {
            width: 128px;
          }
          /* Celular: centrar verticalmente todo el hero entre la barra superior y la Rokola */
          .home-hero-voice-first {
            display: flex !important;
            flex-direction: column !important;
            justify-content: center !important;
            min-height: calc(100dvh - 128px) !important;
            padding-top: 22px !important;
            padding-bottom: 18px !important;
          }
          .home-hero-voice-title.is-mobile-idle {
            display: none !important;
          }
          .home-hero-speech {
            margin: 8px auto 8px !important;
          }
          .home-hero-speech-lead {
            font-size: 1.04rem !important;
            line-height: 1.34 !important;
          }
          .home-hero-speech-sub {
            display: none !important;
          }
          .home-spotlight-bar {
            margin-top: 10px !important;
            margin-bottom: 6px !important;
          }
          .home-atlas-guide-wrap {
            margin: 6px auto 4px !important;
          }
          .home-atlas-guide-trigger {
            font-size: 0.72rem !important;
            padding: 5px 12px !important;
          }
          .home-crystal-tiles {
            margin-top: 12px !important;
            gap: 8px !important;
          }
          .home-crystal-tiles-4 {
            display: grid !important;
            grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
            width: 100%;
            max-width: 440px;
            margin-left: auto;
            margin-right: auto;
          }
          .home-crystal-tiles-4 .home-crystal-tile {
            width: 100% !important;
            min-width: 0 !important;
            padding: 10px 4px !important;
          }
          .home-crystal-tiles-4 .home-crystal-label {
            font-size: 0.68rem !important;
            line-height: 1.15 !important;
          }
        }
      `}</style>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  BellRing,
  Bookmark,
  BookOpen,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  Heart,
  Link2,
  Lock,
  LogIn,
  LogOut,
  MessageSquare,
  Music,
  Pencil,
  Pin,
  Play,
  Radio,
  Repeat2,
  Search,
  Send,
  Share2,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Star,
  ThumbsUp,
  Trash2,
  Tv,
  UserCheck,
  UserPlus,
  Wand2,
  X
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  loadPublicProfileFromCloud,
  savePublicProfileSnapshotToCloud,
  uploadProfileMediaToCloud,
  type LoadedExternalProfile
} from '../lib/tv/publicProfileCloudSync';
import {
  followUserInCloud,
  unfollowUserInCloud,
  loadUserFollowGraphFromCloud,
  readLocalFollowedUserIds,
  writeLocalFollowedUserIds,
  toggleSignalLikeInCloud,
  addSignalCommentInCloud,
  loadSocialInteractionsForUser,
  USER_FOLLOWS_CHANGED_EVENT,
  type CloudFollowRecord,
  type CloudSocialInteraction
} from '../lib/tv/userFollowCloudStore';
import { useAtlasAuthStore } from '../store/atlas/atlasAuthStore';
import { useYouAppStreamingStore } from '../store/youapp/youappStreamingStore';
import { useWatchContinuityStore } from '../lib/tv/watchContinuityStore';
import { useSignalStore } from '../lib/tv/signalStore';
import { listSwitchableSignals, type UserSignalSummary } from '../lib/tv/associationsService';
import {
  FAVORITE_SIGNALS_CHANGED_EVENT,
  SIGNALS_100_CATALOG,
  findSignal100ById,
  loadFavoriteSignalIds,
  toggleFavoriteSignalId
} from '../lib/tv/signals100Catalog';
import { findCuratedSignalById } from '../lib/tv/curatedSignalsCatalog';
import { buildShareableSignalUrl } from '../lib/tv/atlasSignalBuilder';
import { SHOW_CREATOR_REPEATERS_UI } from '../lib/tv/launchFeatureFlags';
import { fetchMySignalWaves, type SignalWaveSummary } from '../lib/tv/atlasSignalWaves';
import { SOCIAL_GRAPH_CHANGED_EVENT, loadSocialGraph } from '../lib/tv/youappSocialStore';
import {
  loadYouMusicWorkspace,
  loadYouMusicWorkspaceFromCloud,
  saveYouMusicWorkspace
} from '../lib/tv/youMusicPlaylistStore';
import { loadLecturasWorkspace, saveLecturasWorkspace } from '../lib/tv/youLecturasStore';
import {
  loadYouReelsFromCloud,
  loadYouReelsWorkspace,
  saveYouReelsWorkspace
} from '../lib/tv/youReelsStore';
import {
  loadMiTvWorkspace,
  OFFICIAL_LIVE_TV_CHANNEL_ID,
  saveMiTvWorkspace
} from '../lib/tv/miTvStore';
import {
  COUNTRY_CHANGED_EVENT,
  getActiveCountryProfile,
  type CountryProfile
} from '../lib/geo/userCountry';
import { YouAppOfficialLogo } from '../components/ui/YouAppOfficialLogo';
import { TvUserSessionMenu } from '../components/tv/TvUserSessionMenu';
import { UserSearchBox } from '../components/tv/UserSearchBox';
import { InstagramFollowModal } from '../components/tv/InstagramFollowModal';
import { InstagramNotificationsModal } from '../components/tv/InstagramNotificationsModal';
import { SignalStationHubDrawer } from '../components/tv/SignalStationHubDrawer';
import { shareContentUniversal } from '../components/ui/GlobalShareSheet';
import { SignalStoriesRail } from '../components/tv/SignalStoriesRail';
import { PiperEditorModal } from '../components/profile/PiperEditorModal';
import {
  SignalClipboardBanner,
  SignalCopyPasteButtons
} from '../components/tv/SignalCopyPasteOverlay';
import { SignalCardMenu } from '../components/tv/SignalCardMenu';
import {
  SignalMosaicCover,
  extractSignalScheduleThumbs
} from '../components/tv/SignalMosaicCover';
import { YOUAPP_MANUAL_META, YOUAPP_MANUAL_SECTIONS } from '../data/youappManualData';

const SHOW_SIGNAL_MANUAL_UI = false;
type ProfileTab = 'senales' | 'seguir' | 'actividad' | 'atlas-guia' | 'manual';
type ProfileCardCategory = 'tv' | 'musica' | 'lecturas' | 'reels';

interface OwnerProfileNote {
  id: string;
  text: string;
  createdAt: string;
}

interface SignalPostInteraction {
  liked: boolean;
  likes: number;
  comments: OwnerProfileNote[];
}

const OWNER_NOTES_KEY = 'youapp_profile_owner_notes_v1';
const SIGNAL_POSTS_KEY = 'youapp_profile_signal_posts_v1';
const PINNED_SIGNAL_KEY = 'youapp_profile_pinned_signal_v1';
const OWNER_MOOD_KEY = 'youapp_profile_mood_v1';

type OwnerMoodKind = 'mirando' | 'escuchando' | 'leyendo';

interface OwnerMoodState {
  kind: OwnerMoodKind;
  text: string;
  url?: string;
  thumbnailUrl?: string;
}

interface MyListMoodCandidate {
  id: string;
  title: string;
  sourceLabel: string;
  kind: OwnerMoodKind;
  url?: string;
  thumbnailUrl?: string;
}

function loadOwnerMood(): OwnerMoodState | null {
  try {
    const raw = localStorage.getItem(OWNER_MOOD_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.text !== 'string' || !parsed.text.trim()) return null;
    const kind: OwnerMoodKind =
      parsed.kind === 'escuchando' || parsed.kind === 'leyendo' ? parsed.kind : 'mirando';
    const url = typeof parsed.url === 'string' && /^https?:\/\//i.test(parsed.url.trim()) ? parsed.url.trim() : undefined;
    const thumbnailUrl =
      typeof parsed.thumbnailUrl === 'string' && /^https?:\/\//i.test(parsed.thumbnailUrl.trim())
        ? parsed.thumbnailUrl.trim()
        : undefined;
    return { kind, text: parsed.text.trim().slice(0, 120), url, thumbnailUrl };
  } catch {
    return null;
  }
}

function saveOwnerMood(mood: OwnerMoodState | null): void {
  try {
    if (!mood) {
      localStorage.removeItem(OWNER_MOOD_KEY);
    } else {
      localStorage.setItem(OWNER_MOOD_KEY, JSON.stringify(mood));
    }
  } catch {
    // ignore
  }
}

function loadSignalPosts(): Record<string, SignalPostInteraction> {
  try {
    const raw = localStorage.getItem(SIGNAL_POSTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as Record<string, SignalPostInteraction>;
  } catch {
    return {};
  }
}

function saveSignalPosts(data: Record<string, SignalPostInteraction>): void {
  try {
    localStorage.setItem(SIGNAL_POSTS_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

function loadOwnerNotes(): OwnerProfileNote[] {
  try {
    const raw = localStorage.getItem(OWNER_NOTES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((n) => n && typeof n.id === 'string' && typeof n.text === 'string')
      : [];
  } catch {
    return [];
  }
}

function saveOwnerNotes(notes: OwnerProfileNote[]): void {
  try {
    localStorage.setItem(OWNER_NOTES_KEY, JSON.stringify(notes.slice(0, 40)));
  } catch {
    // ignore
  }
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function readStorage(key: string): string {
  try {
    return localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

export default function ChannelProfile() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, signOut } = useAtlasAuthStore();
  const savedContent = useYouAppStreamingStore((s) => s.savedContent);
  const entriesByScope = useWatchContinuityStore((s) => s.entriesByScope);
  const getLatestForUser = useWatchContinuityStore((s) => s.getLatestForUser);
  void entriesByScope;
  const recentCheckpoints = getLatestForUser(user?.id, 8);

  const activeSignal = useSignalStore((s) => s.activeSignal);
  const savedSignalsById = useSignalStore((s) => s.savedSignalsById);
  const recentUnsavedSignals = useSignalStore((s) => s.recentUnsavedSignals || []);
  const saveSignalToOwn = useSignalStore((s) => s.saveSignalToOwn);
  const removeRecentSignal = useSignalStore((s) => s.removeRecentSignal);
  const setActiveSignalInStore = useSignalStore((s) => s.setSignal);
  const [myWaveSummary, setMyWaveSummary] = useState<SignalWaveSummary | null>(null);

  useEffect(() => {
    let alive = true;
    void fetchMySignalWaves(user?.id).then((res) => {
      if (alive) setMyWaveSummary(res);
    });
    return () => {
      alive = false;
    };
  }, [user?.id]);

  const [activeTab, setActiveTab] = useState<ProfileTab>(() => {
    const params = new URLSearchParams(location.search);
    const t = params.get('tab');
    if (SHOW_SIGNAL_MANUAL_UI && t === 'manual') return 'manual';
    return 'senales';
  });
  const [manualQuery, setManualQuery] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const t = params.get('tab');
    if (SHOW_SIGNAL_MANUAL_UI && t === 'manual') {
      setActiveTab('manual');
    }
  }, [location.search]);
  const [activeCountry, setActiveCountry] = useState<CountryProfile>(() => getActiveCountryProfile());
  const [userSignals, setUserSignals] = useState<UserSignalSummary[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadFavoriteSignalIds());
  const [socialGraphState, setSocialGraphState] = useState(() => loadSocialGraph());
  const followedCount = (socialGraphState.followedCreatorsMeta || []).length;
  const likedNotifItems = useMemo(() => {
    const items = Array.isArray(socialGraphState.likedVideosMeta) ? socialGraphState.likedVideosMeta : [];
    return [...items].sort((a, b) => (Date.parse(b.likedAt || '') || 0) - (Date.parse(a.likedAt || '') || 0));
  }, [socialGraphState.likedVideosMeta]);
  const [cloudFollowers, setCloudFollowers] = useState<CloudFollowRecord[]>([]);
  const [cloudFollowing, setCloudFollowing] = useState<CloudFollowRecord[]>([]);
  const [cloudInteractions, setCloudInteractions] = useState<CloudSocialInteraction[]>([]);
  const [notifModalOpen, setNotifModalOpen] = useState(false);
  const [notifLastSeenAtMs, setNotifLastSeenAtMs] = useState<number>(() => {
    try {
      const raw = window.localStorage.getItem('youapp_ig_notif_seen_at_v1');
      return raw ? Number(raw) || 0 : 0;
    } catch {
      return 0;
    }
  });
  const [externalFollowers, setExternalFollowers] = useState<CloudFollowRecord[]>([]);
  const [externalFollowing, setExternalFollowing] = useState<CloudFollowRecord[]>([]);
  const [externalInteractions, setExternalInteractions] = useState<CloudSocialInteraction[]>([]);
  const [followModalOpen, setFollowModalOpen] = useState(false);
  const [followModalTab, setFollowModalTab] = useState<'followers' | 'following'>('followers');
  const [followedUserIds, setFollowedUserIds] = useState<Set<string>>(() => readLocalFollowedUserIds());
  const [followBusy, setFollowBusy] = useState(false);

  const unreadNotifCount = useMemo(() => {
    const unreadFollowers = cloudFollowers.filter((f) => (Date.parse(f.createdAt || '') || 0) > notifLastSeenAtMs).length;
    const unreadInteractions = cloudInteractions.filter(
      (it) => it.actorId !== user?.id && (Date.parse(it.createdAt || '') || 0) > notifLastSeenAtMs
    ).length;
    return unreadFollowers + unreadInteractions;
  }, [cloudFollowers, cloudInteractions, notifLastSeenAtMs, user?.id]);

  const handleOpenNotificationsModal = () => {
    setNotifModalOpen(true);
    const now = Date.now();
    window.setTimeout(() => {
      setNotifLastSeenAtMs(now);
      try {
        window.localStorage.setItem('youapp_ig_notif_seen_at_v1', String(now));
      } catch {
        // noop
      }
    }, 800);
  };

  const totalNotifCount =
    likedNotifItems.length +
    (myWaveSummary?.totalOpens || 0) +
    cloudFollowers.length +
    cloudInteractions.length;

  const [profileCoverUrl, setProfileCoverUrl] = useState<string>(() => readStorage('youapp_profile_cover_v1'));
  const [profileAvatarUrl, setProfileAvatarUrl] = useState<string>(() => readStorage('youapp_profile_avatar_v1'));
  const [profileBio, setProfileBio] = useState<string>(() => readStorage('youapp_profile_bio_v1'));
  const [isEditingBio, setIsEditingBio] = useState(false);
  const [bioDraft, setBioDraft] = useState('');
  const [ownerNotes, setOwnerNotes] = useState<OwnerProfileNote[]>(() => loadOwnerNotes());
  const [ownerNoteDraft, setOwnerNoteDraft] = useState('');
  const [signalPosts, setSignalPosts] = useState<Record<string, SignalPostInteraction>>(() => loadSignalPosts());
  const [openCommentsBySig, setOpenCommentsBySig] = useState<Record<string, boolean>>({});
  const [commentDraftBySig, setCommentDraftBySig] = useState<Record<string, string>>({});

  // En /perfil el usuario actual es el dueño (si llega con ?view=public o viendo otro usuario queda en modo visitante)
  const viewedUserParam = new URLSearchParams(location.search).get('u')?.trim() || '';
  const viewedUidParam = new URLSearchParams(location.search).get('uid')?.trim() || '';
  const isViewingExternalUser = Boolean(viewedUidParam || viewedUserParam);
  const isRealOwner = !isViewingExternalUser && new URLSearchParams(location.search).get('view') !== 'public';
  const [externalProfile, setExternalProfile] = useState<LoadedExternalProfile | null>(null);
  const [externalAvatarBroken, setExternalAvatarBroken] = useState(false);

  useEffect(() => {
    setExternalAvatarBroken(false);
    if (!isViewingExternalUser) {
      setExternalProfile(null);
      return;
    }
    setActiveTab('senales');
    let cancelled = false;
    setExternalProfile({
      id: viewedUidParam,
      username: viewedUserParam || 'Usuario',
      channels: [],
      signals: [],
      loading: true
    });
    void loadPublicProfileFromCloud(viewedUidParam, viewedUserParam)
      .then((loaded) => {
        if (!cancelled) setExternalProfile(loaded);
      })
      .catch(() => {
        if (!cancelled) {
          setExternalProfile((prev) => (prev ? { ...prev, loading: false } : null));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isViewingExternalUser, viewedUidParam, viewedUserParam]);

  // Cargar seguidores, seguidos e interacciones (Me gusta / comentarios) del perfil público que se está visitando
  useEffect(() => {
    if (!isViewingExternalUser || !externalProfile?.id) {
      setExternalFollowers([]);
      setExternalFollowing([]);
      setExternalInteractions([]);
      return;
    }
    let alive = true;
    void Promise.all([
      loadUserFollowGraphFromCloud(externalProfile.id),
      loadSocialInteractionsForUser(externalProfile.id)
    ])
      .then(([{ followers, following }, interactions]) => {
        if (!alive) return;
        setExternalFollowers(followers);
        setExternalFollowing(following);
        setExternalInteractions(interactions);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [isViewingExternalUser, externalProfile?.id, cloudFollowing.length]);
  const [isVisitorPreview, setIsVisitorPreview] = useState(false);
  const [piperEditorOpen, setPiperEditorOpen] = useState(false);
  const [profileActionToast, setProfileActionToast] = useState<string | null>(null);
  const showProfileToast = (msg: string) => {
    setProfileActionToast(msg);
    window.setTimeout(() => {
      setProfileActionToast((cur) => (cur === msg ? null : cur));
    }, 3600);
  };
  const isOwner = isRealOwner && !isVisitorPreview;

  // Cargar seguidores y seguidos reales desde la nube y notificar nuevos seguidores al instante
  useEffect(() => {
    if (!user?.id || user.isAnonymous || !user.email) return;
    const uid = user.id;
    let alive = true;
    const seenKey = `youapp_seen_follower_ids_v1_${uid}`;

    const refreshFollows = async () => {
      const [{ followers, following }, interactions] = await Promise.all([
        loadUserFollowGraphFromCloud(uid),
        loadSocialInteractionsForUser(uid)
      ]);
      if (!alive) return;
      setCloudFollowers(followers);
      setCloudFollowing(following);
      const incomingInteractions = interactions.filter((it) => it.actorId !== uid);
      setCloudInteractions(incomingInteractions);

      // Sincronizar IDs seguidos en localStorage para consistencia entre dispositivos
      const nextIds = new Set<string>(following.map((f) => f.targetId));
      setFollowedUserIds(nextIds);
      try {
        window.localStorage.setItem('youapp_followed_users_v1', JSON.stringify(Array.from(nextIds)));
      } catch {
        // noop
      }

      // Detectar nuevos seguidores, me gusta o comentarios y notificar al instante (estilo Instagram)
      try {
        const rawSeen = window.localStorage.getItem(seenKey);
        const seenArr: string[] = rawSeen ? JSON.parse(rawSeen) : [];
        const seenSet = new Set(Array.isArray(seenArr) ? seenArr : []);
        const freshFollowers = followers.filter((f) => !seenSet.has(`f:${f.followerId}`));
        const freshInteractions = incomingInteractions.filter((it) => !seenSet.has(`i:${it.id}`));
        if (freshFollowers.length > 0 || freshInteractions.length > 0) {
          for (const f of freshFollowers) seenSet.add(`f:${f.followerId}`);
          for (const it of freshInteractions) seenSet.add(`i:${it.id}`);
          window.localStorage.setItem(seenKey, JSON.stringify(Array.from(seenSet).slice(-120)));

          let msg = '';
          if (freshInteractions.length > 0) {
            const first = freshInteractions[0];
            msg =
              first.kind === 'like'
                ? `❤️ @${first.actorName} le dio Me gusta a "${first.signalName}"`
                : `💬 @${first.actorName} comentó en "${first.signalName}"`;
          } else if (freshFollowers.length > 0) {
            const first = freshFollowers[0];
            msg =
              freshFollowers.length === 1
                ? `🔔 @${first.followerName} empezó a seguirte`
                : `🔔 @${first.followerName} y ${freshFollowers.length - 1} más empezaron a seguirte`;
          }
          if (msg) {
            showProfileToast(msg);
            if (typeof window !== 'undefined' && 'Notification' in window && window.Notification.permission === 'granted') {
              try {
                new window.Notification('YOUAPP TV · Notificación', { body: msg });
              } catch {
                // noop
              }
            }
          }
        }
      } catch {
        // noop
      }
    };

    void refreshFollows();
    const onChanged = () => {
      setFollowedUserIds(readLocalFollowedUserIds());
      void refreshFollows();
    };
    const onFocus = () => void refreshFollows();
    window.addEventListener(USER_FOLLOWS_CHANGED_EVENT, onChanged);
    window.addEventListener('focus', onFocus);
    const interval = window.setInterval(() => void refreshFollows(), 15000);
    return () => {
      alive = false;
      window.removeEventListener(USER_FOLLOWS_CHANGED_EVENT, onChanged);
      window.removeEventListener('focus', onFocus);
      window.clearInterval(interval);
    };
  }, [user?.id, user?.isAnonymous, user?.email]);

  const handleToggleFollowExternal = async (targetId: string, targetName: string) => {
    if (!targetId) return;
    if (!user?.id || user.isAnonymous || !user.email) {
      showProfileToast('Iniciá sesión para seguir usuarios y recibir notificaciones');
      return;
    }
    if (user.id === targetId || followBusy) return;
    setFollowBusy(true);
    const already = followedUserIds.has(targetId);
    const myName = (user.name || user.email.split('@')[0] || 'Usuario').trim();
    try {
      if (already) {
        const res = await unfollowUserInCloud(user.id, targetId);
        if (res.ok) {
          setFollowedUserIds(readLocalFollowedUserIds());
          setCloudFollowing((prev) => prev.filter((f) => f.targetId !== targetId));
          showProfileToast(`Dejaste de seguir a @${targetName}`);
        } else {
          showProfileToast(`No se pudo dejar de seguir: ${res.error || 'reintentá'}`);
        }
      } else {
        const res = await followUserInCloud({ id: user.id, name: myName }, { id: targetId, name: targetName });
        if (res.ok) {
          const nextIds = readLocalFollowedUserIds();
          nextIds.add(targetId);
          writeLocalFollowedUserIds(nextIds);
          setFollowedUserIds(nextIds);
          setCloudFollowing((prev) => [
            {
              id: `local-${Date.now()}`,
              followerId: user.id,
              followerName: myName,
              targetId,
              targetName,
              createdAt: new Date().toISOString()
            },
            ...prev.filter((f) => f.targetId !== targetId)
          ]);
          showProfileToast(`🔔 Ahora estás siguiendo a @${targetName} (le avisamos)`);
        } else {
          showProfileToast(`No se pudo seguir: ${res.error || 'reintentá'}`);
        }
      }
    } finally {
      setFollowBusy(false);
    }
  };

  const [pinnedSignalId, setPinnedSignalId] = useState<string>(() => readStorage(PINNED_SIGNAL_KEY));
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});
  const [ownerMood, setOwnerMood] = useState<OwnerMoodState | null>(() => loadOwnerMood());
  const [isEditingMood, setIsEditingMood] = useState(false);
  const [isPickingMoodFromList, setIsPickingMoodFromList] = useState(false);
  const [moodPickerQuery, setMoodPickerQuery] = useState('');
  const [moodKindDraft, setMoodKindDraft] = useState<OwnerMoodKind>('mirando');
  const [moodTextDraft, setMoodTextDraft] = useState('');
  const [moodUrlDraft, setMoodUrlDraft] = useState('');
  const [moodThumbDraft, setMoodThumbDraft] = useState<string | undefined>(undefined);

  const handleToggleVisitorPreview = () => {
    setIsVisitorPreview((prev) => {
      const next = !prev;
      if (next && activeTab === 'seguir') {
        setActiveTab('senales');
      }
      if (next) {
        setIsEditingBio(false);
        setIsEditingMood(false);
        setIsPickingMoodFromList(false);
      }
      return next;
    });
  };

  const [profileDeleteTick, setProfileDeleteTick] = useState(0);

  // Sincronizar playlists de YouMusic y colecciones de Reels desde la nube al abrir /perfil
  useEffect(() => {
    let alive = true;
    void Promise.all([
      loadYouMusicWorkspaceFromCloud().catch(() => null),
      loadYouReelsFromCloud().catch(() => null)
    ]).then(([cloudMusic, cloudReels]) => {
      if (!alive) return;
      let changed = false;
      if (cloudMusic && Array.isArray(cloudMusic.playlists) && cloudMusic.playlists.some((p) => p.items?.length > 0)) {
        saveYouMusicWorkspace(cloudMusic);
        changed = true;
      }
      if (cloudReels && Array.isArray(cloudReels.collections) && cloudReels.collections.some((c) => c.items?.length > 0)) {
        saveYouReelsWorkspace(cloudReels);
        changed = true;
      }
      if (changed) setProfileDeleteTick((t) => t + 1);
    });
    return () => {
      alive = false;
    };
  }, []);

  const handlePinSignal = (sigId: string) => {
    if (!isOwner) return;
    setPinnedSignalId(sigId);
    try {
      localStorage.setItem(PINNED_SIGNAL_KEY, sigId);
    } catch {
      // ignore
    }
  };

  const handleDeleteProfileSignal = async (sig: { id: string; name: string }) => {
    if (!isOwner) return;
    if (!window.confirm(`¿Eliminar "${sig.name}" de tu perfil?`)) return;

    if (sig.id.startsWith('mitv-')) {
      const chId = sig.id.slice(5);
      const ws = loadMiTvWorkspace();
      const nextChannels = (ws.channels || []).filter((c) => c.id !== chId);
      saveMiTvWorkspace({
        ...ws,
        channels: nextChannels,
        activeChannelId: ws.activeChannelId === chId ? nextChannels[0]?.id || '' : ws.activeChannelId
      });
    } else if (sig.id.startsWith('ym-')) {
      const plId = sig.id.slice(3);
      const ws = loadYouMusicWorkspace();
      const nextPlaylists = (ws.playlists || []).filter((p) => p.id !== plId);
      saveYouMusicWorkspace({
        ...ws,
        playlists: nextPlaylists,
        activePlaylistId:
          ws.activePlaylistId === plId ? nextPlaylists[0]?.id || '' : ws.activePlaylistId
      });
    } else if (sig.id.startsWith('lec-')) {
      const lecId = sig.id.slice(4);
      const ws = loadLecturasWorkspace();
      saveLecturasWorkspace({
        ...ws,
        items: (ws.items || []).filter((i) => i.id !== lecId)
      });
    } else if (sig.id.startsWith('reel-')) {
      const reelId = sig.id.slice(5);
      const ws = loadYouReelsWorkspace();
      saveYouReelsWorkspace({
        ...ws,
        collections: (ws.collections || []).map((col) => ({
          ...col,
          items: (col.items || []).filter((r) => r.id !== reelId)
        }))
      });
    } else {
      useSignalStore.getState().removeSavedSignal(sig.id);
      if (favoriteIds.includes(sig.id)) {
        setFavoriteIds(toggleFavoriteSignalId(sig.id).ids);
      }
      setUserSignals((prev) => prev.filter((s) => s.id !== sig.id && s.clientSignalId !== sig.id));
      // Si es una señal guardada en Supabase del usuario, eliminarla también en la nube
      if (currentUser?.id) {
        void supabase
          .from('user_tv_signals')
          .delete()
          .eq('user_id', currentUser.id)
          .or(`id.eq.${sig.id},client_signal_id.eq.${sig.id}`);
      }
    }

    if (pinnedSignalId === sig.id) {
      setPinnedSignalId(null);
      try {
        localStorage.removeItem(PINNED_SIGNAL_KEY);
      } catch {
        // ignore
      }
    }
    setProfileDeleteTick((t) => t + 1);
  };

  const handleOpenMoodEditor = () => {
    if (!isOwner) return;
    setMoodKindDraft(ownerMood?.kind || 'mirando');
    setMoodTextDraft(ownerMood?.text || '');
    setMoodUrlDraft(ownerMood?.url || '');
    setMoodThumbDraft(ownerMood?.thumbnailUrl);
    setIsPickingMoodFromList(false);
    setIsEditingMood(true);
  };

  const handleOpenMoodPicker = () => {
    if (!isOwner) return;
    setMoodPickerQuery('');
    setIsEditingMood(false);
    setIsPickingMoodFromList(true);
  };

  const handlePickMoodCandidate = (item: MyListMoodCandidate) => {
    if (!isOwner) return;
    const next: OwnerMoodState = {
      kind: item.kind,
      text: item.title.slice(0, 120),
      url: item.url,
      thumbnailUrl: item.thumbnailUrl
    };
    setOwnerMood(next);
    saveOwnerMood(next);
    setIsPickingMoodFromList(false);
    setIsEditingMood(false);
  };

  const handleSaveMood = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    const cleanedText = moodTextDraft.trim().slice(0, 120);
    if (!cleanedText) return;
    const rawUrl = moodUrlDraft.trim();
    const cleanedUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : undefined;
    const next: OwnerMoodState = {
      kind: moodKindDraft,
      text: cleanedText,
      url: cleanedUrl,
      thumbnailUrl: cleanedUrl === ownerMood?.url ? moodThumbDraft : undefined
    };
    setOwnerMood(next);
    saveOwnerMood(next);
    setIsEditingMood(false);
  };

  const handleClearMood = () => {
    if (!isOwner) return;
    setOwnerMood(null);
    saveOwnerMood(null);
    setIsEditingMood(false);
    setIsPickingMoodFromList(false);
  };

  const handleToggleSignalLike = (sigId: string) => {
    if (isViewingExternalUser && (!user?.id || user.isAnonymous || !user.email)) {
      showProfileToast('Iniciá sesión para dar Me gusta y guardar tus reacciones');
      return;
    }
    const activeInteractions = isViewingExternalUser ? externalInteractions : cloudInteractions;
    const likedInCloudByMe = Boolean(
      user?.id &&
        activeInteractions.some(
          (it) => it.kind === 'like' && it.signalId === sigId && it.actorId === user.id
        )
    );
    const currLocal = signalPosts[sigId];
    const currentlyLiked = currLocal !== undefined ? currLocal.liked : likedInCloudByMe;
    const nextLikedValue = !currentlyLiked;

    setSignalPosts((prev) => {
      const curr = prev[sigId] || { liked: currentlyLiked, likes: likedInCloudByMe ? 1 : 0, comments: [] };
      const nextLikes = Math.max(0, curr.likes + (nextLikedValue ? 1 : -1));
      const updated = { ...prev, [sigId]: { ...curr, liked: nextLikedValue, likes: nextLikes } };
      saveSignalPosts(updated);
      return updated;
    });

    // Sincronizar Me gusta en la nube para notificar al dueño del perfil (estilo Instagram)
    if (user?.id && !user.isAnonymous && user.email) {
      const targetUid = isViewingExternalUser ? externalProfile?.id || '' : user.id;
      const sigObj = profileSignals.find((s) => s.id === sigId);
      if (targetUid && sigObj) {
        const myName = (user.name || user.email.split('@')[0] || 'Usuario').trim();
        void toggleSignalLikeInCloud(
          { id: user.id, name: myName },
          targetUid,
          { id: sigObj.id, name: sigObj.name, thumb: sigObj.thumb, route: sigObj.route },
          nextLikedValue
        ).then((res) => {
          if (!res.ok) return;
          void loadSocialInteractionsForUser(targetUid).then((fresh) => {
            if (isViewingExternalUser) {
              setExternalInteractions(fresh);
            } else {
              setCloudInteractions(fresh.filter((it) => it.actorId !== user.id));
            }
          });
        });
        if (nextLikedValue && targetUid !== user.id) {
          showProfileToast(`❤️ Le diste Me gusta a "${sigObj.name}" (le avisamos a @${displayName})`);
        }
      }
    }
  };

  const handleToggleSignalComments = (sigId: string) => {
    setOpenCommentsBySig((prev) => ({ ...prev, [sigId]: !prev[sigId] }));
  };

  const handleAddSignalComment = (sigId: string, e: React.FormEvent) => {
    e.preventDefault();
    const canComment = isOwner || Boolean(user?.id && !user.isAnonymous && user.email);
    if (!canComment) return;
    const cleaned = (commentDraftBySig[sigId] || '').trim();
    if (!cleaned) return;
    const myName = (user?.name || user?.email?.split('@')[0] || 'Usuario').trim();
    const newComment: OwnerProfileNote = {
      id: `sc-${Date.now().toString(36)}`,
      text: isViewingExternalUser ? `@${myName}: ${cleaned.slice(0, 300)}` : cleaned.slice(0, 320),
      createdAt: new Date().toISOString()
    };
    setSignalPosts((prev) => {
      const curr = prev[sigId] || { liked: false, likes: 0, comments: [] };
      const updated = {
        ...prev,
        [sigId]: { ...curr, comments: [newComment, ...curr.comments].slice(0, 20) }
      };
      saveSignalPosts(updated);
      return updated;
    });
    setCommentDraftBySig((prev) => ({ ...prev, [sigId]: '' }));
    setOpenCommentsBySig((prev) => ({ ...prev, [sigId]: true }));

    if (user?.id && !user.isAnonymous && user.email) {
      const targetUid = isViewingExternalUser ? externalProfile?.id || '' : user.id;
      const sigObj = profileSignals.find((s) => s.id === sigId);
      if (targetUid && sigObj) {
        void addSignalCommentInCloud(
          { id: user.id, name: myName },
          targetUid,
          { id: sigObj.id, name: sigObj.name, thumb: sigObj.thumb, route: sigObj.route },
          cleaned
        );
        if (targetUid !== user.id) {
          showProfileToast(`💬 Comentario enviado a @${displayName}`);
        }
      }
    }
  };

  const handleDeleteSignalComment = (sigId: string, commentId: string) => {
    if (!isOwner) return;
    setSignalPosts((prev) => {
      const curr = prev[sigId];
      if (!curr) return prev;
      const updated = {
        ...prev,
        [sigId]: { ...curr, comments: curr.comments.filter((c) => c.id !== commentId) }
      };
      saveSignalPosts(updated);
      return updated;
    });
  };

  const handlePublishOwnerNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    const cleaned = ownerNoteDraft.trim();
    if (!cleaned) return;
    const next: OwnerProfileNote[] = [
      { id: `note-${Date.now().toString(36)}`, text: cleaned.slice(0, 500), createdAt: new Date().toISOString() },
      ...ownerNotes
    ].slice(0, 40);
    setOwnerNotes(next);
    saveOwnerNotes(next);
    setOwnerNoteDraft('');
  };

  const handleDeleteOwnerNote = (noteId: string) => {
    if (!isOwner) return;
    const next = ownerNotes.filter((n) => n.id !== noteId);
    setOwnerNotes(next);
    saveOwnerNotes(next);
  };

  const [notifItems, setNotifItems] = useState<
    Array<{ id: string; title: string; creator: string; thumb: string; publishedAt?: string | null }>
  >([]);
  const [browserPerm, setBrowserPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? window.Notification.permission : 'unsupported'
  );

  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onCountryChange = () => setActiveCountry(getActiveCountryProfile());
    const syncFavs = () => setFavoriteIds(loadFavoriteSignalIds());
    const syncSocial = () => setSocialGraphState(loadSocialGraph());
    window.addEventListener(COUNTRY_CHANGED_EVENT, onCountryChange);
    window.addEventListener(FAVORITE_SIGNALS_CHANGED_EVENT, syncFavs);
    window.addEventListener(SOCIAL_GRAPH_CHANGED_EVENT, syncSocial);
    return () => {
      window.removeEventListener(COUNTRY_CHANGED_EVENT, onCountryChange);
      window.removeEventListener(FAVORITE_SIGNALS_CHANGED_EVENT, syncFavs);
      window.removeEventListener(SOCIAL_GRAPH_CHANGED_EVENT, syncSocial);
    };
  }, []);

  useEffect(() => {
    let alive = true;
    void listSwitchableSignals()
      .then((list) => {
        if (alive && Array.isArray(list)) setUserSignals(list);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data } = await supabase
          .from('youapp_index')
          .select('video_id, title, creator_name, thumbnail_url, published_at')
          .eq('provider', 'youtube')
          .contains('tags', ['atlas-pointer-compact', activeCountry.tag])
          .not('published_at', 'is', null)
          .order('published_at', { ascending: false })
          .limit(4);
        if (!alive || !Array.isArray(data)) return;
        setNotifItems(
          data
            .filter((r: any) => r?.video_id)
            .map((r: any) => ({
              id: String(r.video_id),
              title: String(r.title || 'Nuevo video'),
              creator: String(r.creator_name || activeCountry.name),
              thumb: String(r.thumbnail_url || `https://i.ytimg.com/vi/${r.video_id}/hqdefault.jpg`),
              publishedAt: r.published_at || null
            }))
        );
      } catch {
        // silent
      }
    })();
    return () => {
      alive = false;
    };
  }, [activeCountry]);

  const handleImageUpload = (kind: 'cover' | 'avatar', e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl) return;
      if (kind === 'cover') {
        setProfileCoverUrl(dataUrl);
        try {
          localStorage.setItem('youapp_profile_cover_v1', dataUrl);
        } catch {
          // ignore
        }
      } else {
        setProfileAvatarUrl(dataUrl);
        try {
          localStorage.setItem('youapp_profile_avatar_v1', dataUrl);
        } catch {
          // ignore
        }
      }
    };
    reader.readAsDataURL(file);

    // Subir también a la nube para que cualquier visitante vea la foto/portada
    if (user?.id && !user.isAnonymous && user.email) {
      void uploadProfileMediaToCloud(user.id, kind, file).then((cloudUrl) => {
        if (!cloudUrl) return;
        if (kind === 'cover') {
          setProfileCoverUrl(cloudUrl);
          try {
            localStorage.setItem('youapp_profile_cover_v1', cloudUrl);
          } catch {
            // ignore
          }
        } else {
          setProfileAvatarUrl(cloudUrl);
          try {
            localStorage.setItem('youapp_profile_avatar_v1', cloudUrl);
          } catch {
            // ignore
          }
        }
        showProfileToast(
          kind === 'avatar' ? 'Foto de perfil sincronizada en la nube' : 'Portada sincronizada en la nube'
        );
      });
    }
  };

  const handleSaveBio = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = bioDraft.trim().slice(0, 140);
    setProfileBio(cleaned);
    try {
      localStorage.setItem('youapp_profile_bio_v1', cleaned);
    } catch {
      // ignore
    }
    setIsEditingBio(false);
  };

  const handleEnableBrowserAlerts = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const perm = await window.Notification.requestPermission();
      setBrowserPerm(perm);
    } catch {
      // ignore
    }
  };

  const ownProfileSignals = useMemo(() => {
    const out: Array<{
      id: string;
      category: ProfileCardCategory;
      name: string;
      subtitle: string;
      thumb: string;
      thumbs?: string[];
      isFav: boolean;
      route: string;
      shareUrl: string;
    }> = [];
    const seen = new Set<string>();

    const localBranding = (() => {
      try {
        const raw = localStorage.getItem('youapp_signal_branding_v1');
        return raw ? JSON.parse(raw) : {};
      } catch {
        return {};
      }
    })();

    const detectCategory = (name: string, id: string): ProfileCardCategory => {
      const cat100 = findSignal100ById(id) || findSignal100ById(name);
      if (cat100?.theme === 'musica') return 'musica';
      if (/m[uú]sica|musical|rock|jazz|tango|folklore|pop|radio|concierto|recital/i.test(name)) return 'musica';
      if (/reel|short/i.test(name)) return 'reels';
      return 'tv';
    };

    // 1. Señales propias (más recientes primero)
    const sortedUserSignals = [...userSignals].sort((a, b) => {
      const ta = Date.parse(String(a?.updatedAt || a?.createdAt || '')) || 0;
      const tb = Date.parse(String(b?.updatedAt || b?.createdAt || '')) || 0;
      return tb - ta;
    });
    for (const sig of sortedUserSignals) {
      if (!sig?.id || seen.has(sig.id)) continue;
      seen.add(sig.id);
      const b = localBranding[sig.id] || localBranding[sig.clientSignalId] || {};
      const stored =
        savedSignalsById?.[sig.id] ||
        savedSignalsById?.[sig.clientSignalId] ||
        (activeSignal?.id === sig.id ? activeSignal : null);
      const firstItem = stored?.schedule?.[0]?.contentItem as
        | { thumbnailUrl?: string; thumbnail?: string; providerId?: string; id?: string }
        | undefined;
      const ytId = firstItem?.providerId || firstItem?.id || '';
      const curated = findCuratedSignalById(sig.id) || findCuratedSignalById(sig.name);
      const cat100 = findSignal100ById(sig.id) || findSignal100ById(sig.name);
      const thumb =
        b.coverDataUrl ||
        b.avatarDataUrl ||
        firstItem?.thumbnailUrl ||
        firstItem?.thumbnail ||
        (/^[A-Za-z0-9_-]{11}$/.test(ytId) ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : '') ||
        (curated?.coverVideoId ? `https://i.ytimg.com/vi/${curated.coverVideoId}/hqdefault.jpg` : '') ||
        (cat100?.coverVideoId ? `https://i.ytimg.com/vi/${cat100.coverVideoId}/hqdefault.jpg` : '');
      const shareUrl = stored
        ? buildShareableSignalUrl({ id: stored.id, name: stored.name, schedule: stored.schedule })
        : `${window.location.origin}/misenal1?signal=${encodeURIComponent(sig.id)}&sharedSignal=1`;
      const scheduleThumbs =
        b.coverDataUrl || b.avatarDataUrl
          ? [b.coverDataUrl || b.avatarDataUrl]
          : extractSignalScheduleThumbs(stored?.schedule as any, 3);
      out.push({
        id: sig.id,
        category: detectCategory(sig.name, sig.id),
        name: sig.name,
        subtitle: sig.mainTopic || 'Mi Señal',
        thumb,
        thumbs: scheduleThumbs.length > 0 ? scheduleThumbs : thumb ? [thumb] : [],
        isFav: favoriteIds.includes(sig.id),
        route: `/misenal1?signal=${encodeURIComponent(sig.id)}`,
        shareUrl
      });
    }

    // 2. Señales favoritas de las 100 temáticas
    for (const favId of favoriteIds) {
      if (seen.has(favId)) continue;
      const cat = SIGNALS_100_CATALOG.find((s) => s.id === favId);
      if (!cat) continue;
      seen.add(favId);
      out.push({
        id: cat.id,
        category: cat.theme === 'musica' ? 'musica' : 'tv',
        name: cat.title,
        subtitle: cat.subtitle,
        thumb: cat.coverVideoId ? `https://i.ytimg.com/vi/${cat.coverVideoId}/hqdefault.jpg` : '',
        isFav: true,
        route: `/misenal1?signal=${encodeURIComponent(cat.id)}`,
        shareUrl: `${window.location.origin}/misenal1?signal=${encodeURIComponent(cat.id)}&sharedSignal=1`
      });
    }

    // 3. Canales de MiTV
    const mitvWs = loadMiTvWorkspace();
    for (const ch of mitvWs.channels || []) {
      if (!ch || ch.id === OFFICIAL_LIVE_TV_CHANNEL_ID || ch.items.length === 0) continue;
      const key = `mitv-${ch.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const mitvThumbs = ch.items
        .map((it) => it.thumbnailUrl)
        .filter((u): u is string => Boolean(u))
        .slice(0, 3);
      const mitvIds = ch.items
        .map((it) => String(it.videoId || '').trim())
        .filter((vid) => /^[A-Za-z0-9_-]{11}$/.test(vid))
        .slice(0, 20);
      const mitvShareUrl =
        mitvIds.length > 0
          ? `${window.location.origin}/misenal1?signal=${encodeURIComponent(key)}&sharedSignal=1&ids=${encodeURIComponent(mitvIds.join(','))}&name=${encodeURIComponent(ch.name || 'MiTV')}&autoplay=1`
          : `${window.location.origin}/mitv`;
      out.push({
        id: key,
        category: 'tv',
        name: ch.name || 'MiTV',
        subtitle: `${ch.items.length} ${ch.items.length === 1 ? 'video' : 'videos'} en MiTV`,
        thumb: mitvThumbs[0] || '',
        thumbs: mitvThumbs,
        isFav: false,
        route: '/mitv',
        shareUrl: mitvShareUrl
      });
    }

    // 4. Playlists de YouMusic
    const musicWs = loadYouMusicWorkspace();
    for (const pl of musicWs.playlists || []) {
      if (!pl || pl.items.length === 0) continue;
      const key = `ym-${pl.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const musicThumbs = pl.items
        .map((it) => it.thumbnailUrl)
        .filter((u): u is string => Boolean(u))
        .slice(0, 3);
      const musicIds = pl.items
        .map((it) => String(it.videoId || '').trim())
        .filter((vid) => /^[A-Za-z0-9_-]{11}$/.test(vid))
        .slice(0, 20);
      const musicShareUrl =
        musicIds.length > 0
          ? `${window.location.origin}/misenal1?signal=${encodeURIComponent(key)}&sharedSignal=1&ids=${encodeURIComponent(musicIds.join(','))}&name=${encodeURIComponent(pl.name || 'Mi playlist musical')}&autoplay=1`
          : `${window.location.origin}/youmusic`;
      out.push({
        id: key,
        category: 'musica',
        name: pl.name || 'Mi playlist musical',
        subtitle: `${pl.items.length} ${pl.items.length === 1 ? 'canción' : 'canciones'} en YouMusic`,
        thumb: musicThumbs[0] || '',
        thumbs: musicThumbs,
        isFav: Boolean(pl.savedInMusicalSignal),
        route: '/youmusic',
        shareUrl: musicShareUrl
      });
    }

    // 5. Lecturas guardadas por el usuario (solo las que guardó explícitamente, más recientes primero, nunca videos)
    const lectWs = loadLecturasWorkspace();
    const sortedSavedLecturas = [...(lectWs.items || [])].sort((a, b) => {
      const ta = Date.parse(String(a?.addedAt || '')) || 0;
      const tb = Date.parse(String(b?.addedAt || '')) || 0;
      return tb - ta;
    });
    for (const it of sortedSavedLecturas.slice(0, 40)) {
      const itemUrl = String(it?.url || '');
      if (/(youtube\.com|youtu\.be|vimeo\.com|dailymotion\.com|tiktok\.com)/i.test(itemUrl)) continue;
      const key = `lec-${it.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        id: key,
        category: 'lecturas',
        name: it.title || it.sourceName || 'Lectura guardada',
        subtitle: it.sourceName || it.domain || 'Lecturas',
        thumb: it.thumbnailUrl || it.faviconUrl || '',
        isFav: false,
        route: '/lecturas',
        shareUrl: it.url || `${window.location.origin}/lecturas`
      });
    }

    // 6. Reels guardados (más recientes primero, leyendo todas las colecciones de YouReels)
    const reelsWs = loadYouReelsWorkspace();
    const allSavedReels = (reelsWs.collections || [])
      .flatMap((col) => col.items || [])
      .sort((a, b) => {
        const ta = Date.parse(String(a?.addedAt || '')) || 0;
        const tb = Date.parse(String(b?.addedAt || '')) || 0;
        return tb - ta;
      });
    for (const r of allSavedReels.slice(0, 40)) {
      const key = `reel-${r.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        id: key,
        category: 'reels',
        name: r.title || 'Reel guardado',
        subtitle: r.author || 'YouReels',
        thumb: r.thumbnailUrl || '',
        isFav: false,
        route: '/reels?tab=collections',
        shareUrl: r.sourceUrl || `${window.location.origin}/reels`
      });
    }

    return out;
  }, [userSignals, savedSignalsById, activeSignal, favoriteIds, profileDeleteTick]);

  const profileSignals = useMemo(() => {
    if (!isViewingExternalUser) return ownProfileSignals;
    return (externalProfile?.signals || []).map((s) => {
      let playRoute = s.route || '/misenal1';
      if (s.shareUrl && s.shareUrl.includes('/misenal1')) {
        try {
          const u = new URL(s.shareUrl, window.location.origin);
          playRoute = `${u.pathname}${u.search}`;
        } catch {
          // keep s.route
        }
      }
      return {
        id: s.id,
        category: s.category as ProfileCardCategory,
        name: s.name,
        subtitle: s.subtitle || 'Señal pública',
        thumb: s.thumb || '',
        thumbs: s.thumbs,
        isFav: Boolean(s.isFav),
        route: playRoute,
        shareUrl: s.shareUrl || `${window.location.origin}${playRoute}`
      };
    });
  }, [isViewingExternalUser, externalProfile?.signals, ownProfileSignals]);

  const INITIAL_VISIBLE_PER_CATEGORY = 9;

  const groupedByCategory = useMemo(
    () => [
      { id: 'tv' as const, label: 'TV y Señales', icon: Tv, items: profileSignals.filter((s) => s.category === 'tv') },
      { id: 'musica' as const, label: 'Música', icon: Music, items: profileSignals.filter((s) => s.category === 'musica') },
      { id: 'lecturas' as const, label: 'Lecturas', icon: BookOpen, items: profileSignals.filter((s) => s.category === 'lecturas') },
      { id: 'reels' as const, label: 'Reels', icon: Film, items: profileSignals.filter((s) => s.category === 'reels') }
    ],
    [profileSignals]
  );

  const pinnedSignal = useMemo(() => {
    if (profileSignals.length === 0) return null;
    if (isViewingExternalUser) {
      if (externalProfile?.pinnedSignalId) {
        const found = profileSignals.find((s) => s.id === externalProfile.pinnedSignalId);
        if (found) return found;
      }
      return profileSignals[0];
    }
    if (pinnedSignalId) {
      const found = profileSignals.find((s) => s.id === pinnedSignalId);
      if (found) return found;
    }
    return profileSignals[0];
  }, [isViewingExternalUser, externalProfile?.pinnedSignalId, profileSignals, pinnedSignalId]);

  // Hidratar foto/portada/bio desde la nube si el dueño entra desde un segundo dispositivo
  const hydratedCloudOwnerRef = useRef<string>('');
  useEffect(() => {
    if (isViewingExternalUser || !user?.id || user.isAnonymous || !user.email) return;
    if (hydratedCloudOwnerRef.current === user.id) return;
    hydratedCloudOwnerRef.current = user.id;
    let alive = true;
    void loadPublicProfileFromCloud(user.id, user.name || '')
      .then((cloud) => {
        if (!alive || !cloud?.id) return;
        if (!profileAvatarUrl && cloud.avatarUrl) {
          setProfileAvatarUrl(cloud.avatarUrl);
          try {
            localStorage.setItem('youapp_profile_avatar_v1', cloud.avatarUrl);
          } catch {
            // noop
          }
        }
        if (!profileCoverUrl && cloud.coverUrl) {
          setProfileCoverUrl(cloud.coverUrl);
          try {
            localStorage.setItem('youapp_profile_cover_v1', cloud.coverUrl);
          } catch {
            // noop
          }
        }
        if (!profileBio && cloud.bio) {
          setProfileBio(cloud.bio);
          try {
            localStorage.setItem('youapp_profile_bio_v1', cloud.bio);
          } catch {
            // noop
          }
        }
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [isViewingExternalUser, user?.id, user?.isAnonymous, user?.email, user?.name]);

  // Sincronización automática a la nube del perfil público del dueño (foto, portada, bio, estado y señales)
  const lastSyncedSnapshotSigRef = useRef<string>('');
  const migratedLocalMediaRef = useRef<Record<string, boolean>>({});
  const [cloudSyncState, setCloudSyncState] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const [cloudSyncTick, setCloudSyncTick] = useState(0);

  const handleManualCloudSync = () => {
    lastSyncedSnapshotSigRef.current = '';
    if (user?.id) {
      delete migratedLocalMediaRef.current[`av:${user.id}`];
      delete migratedLocalMediaRef.current[`cv:${user.id}`];
    }
    setCloudSyncState('syncing');
    setCloudSyncTick((t) => t + 1);
  };

  useEffect(() => {
    if (isViewingExternalUser || !user?.id || user.isAnonymous || !user.email) return;
    const uid = user.id;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      setCloudSyncState('syncing');
      let resolvedCloudAvatar = profileAvatarUrl || user.avatarUrl || '';
      let resolvedCloudCover = profileCoverUrl || '';

      // Si el usuario ya tenía foto/portada guardada solo en localStorage (base64), migrarla automáticamente a la nube
      if (resolvedCloudAvatar.startsWith('data:image/') && !migratedLocalMediaRef.current[`av:${uid}`]) {
        migratedLocalMediaRef.current[`av:${uid}`] = true;
        const uploaded = await uploadProfileMediaToCloud(uid, 'avatar', resolvedCloudAvatar);
        if (uploaded && !cancelled) {
          resolvedCloudAvatar = uploaded;
          setProfileAvatarUrl(uploaded);
          try {
            localStorage.setItem('youapp_profile_avatar_v1', uploaded);
          } catch {
            // noop
          }
        }
      }
      if (resolvedCloudCover.startsWith('data:image/') && !migratedLocalMediaRef.current[`cv:${uid}`]) {
        migratedLocalMediaRef.current[`cv:${uid}`] = true;
        const uploaded = await uploadProfileMediaToCloud(uid, 'cover', resolvedCloudCover);
        if (uploaded && !cancelled) {
          resolvedCloudCover = uploaded;
          setProfileCoverUrl(uploaded);
          try {
            localStorage.setItem('youapp_profile_cover_v1', uploaded);
          } catch {
            // noop
          }
        }
      }

      if (cancelled) return;
      const snapshotPayload = {
        v: 1 as const,
        bio: profileBio || '',
        avatarUrl: /^https?:\/\//i.test(resolvedCloudAvatar) ? resolvedCloudAvatar : '',
        coverUrl: /^https?:\/\//i.test(resolvedCloudCover) ? resolvedCloudCover : '',
        mood: ownerMood || null,
        pinnedSignalId: pinnedSignal?.id || pinnedSignalId || null,
        signals: ownProfileSignals.slice(0, 40)
      };
      const sig = JSON.stringify(snapshotPayload);
      if (lastSyncedSnapshotSigRef.current === sig) {
        setCloudSyncState('synced');
        return;
      }
      const res = await savePublicProfileSnapshotToCloud(uid, snapshotPayload);
      if (!cancelled) {
        if (res.ok) {
          lastSyncedSnapshotSigRef.current = sig;
          setCloudSyncState('synced');
        } else {
          setCloudSyncState('error');
          if (cloudSyncTick > 0) {
            showProfileToast(`No se pudo sincronizar: ${res.error || 'reintentá'}`);
          }
        }
      }
    }, 900);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    isViewingExternalUser,
    user?.id,
    user?.isAnonymous,
    user?.email,
    user?.avatarUrl,
    profileAvatarUrl,
    profileCoverUrl,
    profileBio,
    ownerMood,
    pinnedSignal?.id,
    pinnedSignalId,
    ownProfileSignals,
    cloudSyncTick
  ]);

  const myListMoodCandidates = useMemo<MyListMoodCandidate[]>(() => {
    const out: MyListMoodCandidate[] = [];
    const seen = new Set<string>();

    const pushUnique = (item: MyListMoodCandidate) => {
      const title = item.title.trim();
      if (!title) return;
      const key = `${item.url || ''}|${title.toLowerCase()}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ ...item, title });
    };

    // 1. Videos guardados en Mi Lista (savedContent)
    for (const sc of savedContent || []) {
      if (!sc || sc.type !== 'video') continue;
      const rawId = String(sc.id || '').trim();
      const isYt = /^[A-Za-z0-9_-]{11}$/.test(rawId);
      pushUnique({
        id: `sc-${rawId}`,
        title: sc.title || 'Video guardado',
        sourceLabel: 'Mi Lista',
        kind: 'mirando',
        url: isYt ? `https://www.youtube.com/watch?v=${rawId}` : undefined,
        thumbnailUrl: isYt ? `https://i.ytimg.com/vi/${rawId}/hqdefault.jpg` : undefined
      });
    }

    // 2. Videos en canales de MiTV
    const mitvWs = loadMiTvWorkspace();
    for (const ch of mitvWs.channels || []) {
      if (!ch || ch.id === OFFICIAL_LIVE_TV_CHANNEL_ID) continue;
      for (const item of ch.items || []) {
        const vid = String(item.videoId || '').trim();
        pushUnique({
          id: `mitv-${item.id || vid}`,
          title: item.title || 'Video en MiTV',
          sourceLabel: ch.name || 'MiTV',
          kind: 'mirando',
          url: vid ? `https://www.youtube.com/watch?v=${vid}` : undefined,
          thumbnailUrl:
            item.thumbnailUrl || (vid ? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg` : undefined)
        });
      }
    }

    // 3. Canciones en YouMusic
    const musicWs = loadYouMusicWorkspace();
    for (const pl of musicWs.playlists || []) {
      for (const track of pl.items || []) {
        const vid = String(track.videoId || '').trim();
        pushUnique({
          id: `ym-${track.id || vid}`,
          title: track.title || 'Canción en YouMusic',
          sourceLabel: pl.name || 'YouMusic',
          kind: 'escuchando',
          url: vid ? `https://www.youtube.com/watch?v=${vid}` : undefined,
          thumbnailUrl:
            track.thumbnailUrl || (vid ? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg` : undefined)
        });
      }
    }

    // 4. Reels guardados
    const reelsWs = loadYouReelsWorkspace();
    for (const r of (reelsWs.collections || []).flatMap((col) => col.items || [])) {
      pushUnique({
        id: `reel-${r.id}`,
        title: r.title || 'Reel guardado',
        sourceLabel: 'Reels',
        kind: 'mirando',
        url: r.sourceUrl || undefined,
        thumbnailUrl: r.thumbnailUrl || undefined
      });
    }

    // 5. Lecturas guardadas
    const lectWs = loadLecturasWorkspace();
    for (const l of lectWs.items || []) {
      pushUnique({
        id: `lec-${l.id}`,
        title: l.title || l.sourceName || 'Lectura guardada',
        sourceLabel: l.sourceName || 'Lecturas',
        kind: 'leyendo',
        url: l.url || undefined,
        thumbnailUrl: l.thumbnailUrl || l.faviconUrl || undefined
      });
    }

    return out.slice(0, 60);
  }, [savedContent]);

  const filteredMoodCandidates = useMemo(() => {
    const q = moodPickerQuery.trim().toLowerCase();
    if (!q) return myListMoodCandidates;
    return myListMoodCandidates.filter(
      (c) => c.title.toLowerCase().includes(q) || c.sourceLabel.toLowerCase().includes(q)
    );
  }, [myListMoodCandidates, moodPickerQuery]);

  const isGuest = !isViewingExternalUser && (!user || Boolean(user.isAnonymous || !user.email));
  const displayName = isViewingExternalUser
    ? externalProfile?.username || viewedUserParam || 'Usuario'
    : isGuest
      ? user?.name || 'Invitado YOUAPP'
      : user?.name || user?.email?.split('@')[0] || 'Mi Cuenta';
  const initials =
    displayName
      .split(/[\s._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'TV';
  const resolvedAvatar = isViewingExternalUser
    ? externalAvatarBroken
      ? ''
      : externalProfile?.avatarUrl || ''
    : profileAvatarUrl || user?.avatarUrl || '';
  const effectiveCoverUrl = isViewingExternalUser ? externalProfile?.coverUrl || '' : profileCoverUrl;
  const effectiveBio = isViewingExternalUser
    ? externalProfile?.bio || `Perfil público de @${displayName} en YOUAPP TV.`
    : profileBio;
  const effectiveMood = isViewingExternalUser ? (externalProfile?.mood as OwnerMoodState | null) || null : ownerMood;

  const firstVideoId = useMemo(() => {
    const extractYtId = (val?: string): string => {
      const s = String(val || '').trim();
      if (!s) return '';
      if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
      const m = s.match(/(?:\/vi\/|[?&]v=|youtu\.be\/|\/embed\/)([A-Za-z0-9_-]{11})/);
      return m?.[1] || '';
    };
    const candidates = [
      pinnedSignal?.thumb,
      pinnedSignal?.shareUrl,
      ...profileSignals.slice(0, 6).flatMap((s) => [s.thumb, s.shareUrl]),
      ...myListMoodCandidates.slice(0, 4).flatMap((c) => [c.url, c.thumbnailUrl]),
      SIGNALS_100_CATALOG[0]?.coverVideoId
    ];
    for (const c of candidates) {
      const id = extractYtId(c);
      if (id) return id;
    }
    return '';
  }, [pinnedSignal, profileSignals, myListMoodCandidates]);

  const displayedFollowers = isViewingExternalUser ? externalFollowers : cloudFollowers;
  const displayedFollowing = isViewingExternalUser ? externalFollowing : cloudFollowing;
  const displayedInteractions = isViewingExternalUser ? externalInteractions : cloudInteractions;

  const cloudPostStatsBySig = useMemo(() => {
    const map: Record<
      string,
      {
        likes: number;
        likedByMe: boolean;
        comments: Array<{ id: string; author: string; text: string; createdAt: string }>;
      }
    > = {};
    const likeActorsBySig: Record<string, Set<string>> = {};
    const addEntry = (key: string, it: CloudSocialInteraction) => {
      if (!key) return;
      if (!map[key]) map[key] = { likes: 0, likedByMe: false, comments: [] };
      if (it.kind === 'like') {
        if (!likeActorsBySig[key]) likeActorsBySig[key] = new Set<string>();
        if (it.actorId) likeActorsBySig[key].add(it.actorId);
        if (user?.id && it.actorId === user.id) map[key].likedByMe = true;
      } else if (it.kind === 'comment' && it.commentText) {
        map[key].comments.push({
          id: it.id,
          author: it.actorName || 'Usuario',
          text: it.commentText,
          createdAt: it.createdAt
        });
      }
    };
    for (const it of displayedInteractions) {
      const sid = String(it.signalId || '').trim();
      const sname = String(it.signalName || '').trim().toLowerCase();
      if (sid) {
        addEntry(sid, it);
      } else if (sname) {
        addEntry(`name:${sname}`, it);
      }
    }
    for (const [sid, actors] of Object.entries(likeActorsBySig)) {
      if (map[sid]) map[sid].likes = actors.size;
    }
    return map;
  }, [displayedInteractions, user?.id]);
  const myFollowerIdSet = useMemo(() => new Set(cloudFollowers.map((f) => f.followerId)), [cloudFollowers]);

  const ambientBackdropUrl =
    (firstVideoId ? `https://i.ytimg.com/vi/${firstVideoId}/hqdefault.jpg` : '') ||
    pinnedSignal?.thumb ||
    profileSignals[0]?.thumb ||
    effectiveCoverUrl ||
    '';
  const returnTo = encodeURIComponent(`${location.pathname}${location.search}`);

  return (
    <div className="fbp-page">
      <div
        className="fbp-bg"
        aria-hidden="true"
        style={ambientBackdropUrl ? { backgroundImage: `url(${ambientBackdropUrl})` } : undefined}
      />
      {firstVideoId && (
        <div className="fbp-bg-video-wrap" aria-hidden="true">
          <iframe
            className="fbp-bg-video-iframe"
            src={`https://www.youtube.com/embed/${firstVideoId}?autoplay=1&mute=1&controls=0&disablekb=1&fs=0&loop=1&playlist=${firstVideoId}&playsinline=1&rel=0&modestbranding=1&iv_load_policy=3`}
            title="Fondo dinámico de video"
            allow="autoplay; encrypted-media"
            tabIndex={-1}
          />
        </div>
      )}
      <div className="fbp-bg-veil" aria-hidden="true" />

      {/* BARRA SUPERIOR ESCRITORIO */}
      <header className="fbp-topbar">
        <div className="fbp-topbar-left">
          <button type="button" className="fbp-logo-btn" onClick={() => navigate('/')}>
            <YouAppOfficialLogo theme="dark" />
          </button>
          <span className="fbp-brand-pill">MI PERFIL</span>
        </div>

        <nav className="fbp-nav">
          <button type="button" className="fbp-nav-btn" onClick={() => navigate('/senales')}>SEÑALES</button>
          <button type="button" className="fbp-nav-btn" onClick={() => navigate('/mitv')}>MITV</button>
          <button type="button" className="fbp-nav-btn" onClick={() => navigate('/youmusic')}>YOU MUSIC</button>
          <button type="button" className="fbp-nav-btn" onClick={() => navigate('/reels')}>REELS</button>
          <button type="button" className="fbp-nav-btn" onClick={() => navigate('/lecturas')}>LECTURAS</button>
          <button type="button" className="fbp-nav-btn" onClick={() => navigate('/my-lists')}>MIS LISTAS</button>
          <button type="button" className="fbp-nav-btn active" onClick={() => navigate('/perfil')}>MI PERFIL</button>
          <button
            type="button"
            className="fbp-nav-btn"
            onClick={() => navigate('/search')}
            aria-label="Buscar"
            style={{ display: 'inline-flex', alignItems: 'center', padding: '7px 10px' }}
          >
            <Search size={15} />
          </button>
        </nav>

        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px' }}>
          {user?.id && !user.isAnonymous && user.email && (
            <button
              type="button"
              onClick={handleOpenNotificationsModal}
              aria-label="Notificaciones"
              title="Notificaciones (Me gusta, seguidores y comentarios)"
              style={{
                position: 'relative',
                width: 38,
                height: 38,
                borderRadius: 999,
                border: unreadNotifCount > 0 ? '1px solid rgba(255, 48, 64, 0.55)' : '1px solid rgba(255, 255, 255, 0.16)',
                background: unreadNotifCount > 0 ? 'rgba(255, 48, 64, 0.18)' : 'rgba(15, 23, 42, 0.58)',
                color: '#f8fafc',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
            >
              <Heart
                size={17}
                fill={unreadNotifCount > 0 ? '#ff3040' : 'none'}
                color={unreadNotifCount > 0 ? '#ff3040' : '#f8fafc'}
              />
              {unreadNotifCount > 0 && (
                <span
                  style={{
                    position: 'absolute',
                    top: -4,
                    right: -4,
                    minWidth: 18,
                    height: 18,
                    padding: '0 5px',
                    borderRadius: 999,
                    background: '#ff3040',
                    color: '#ffffff',
                    fontSize: '10.5px',
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 2px 8px rgba(255, 48, 64, 0.55)'
                  }}
                >
                  {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
                </span>
              )}
            </button>
          )}
          <TvUserSessionMenu variant="glass" />
        </div>
      </header>

      <main className="fbp-shell">
        <UserSearchBox />
        {isViewingExternalUser && (
          <div className="fbp-visitor-banner" role="status">
            <div className="fbp-visitor-banner-left">
              <Eye size={14} color="#64d2ff" />
              <span>
                <strong>Perfil público de @{displayName}</strong>
                {externalProfile?.loading
                  ? ' · Cargando señales…'
                  : ` · ${profileSignals.length} ${profileSignals.length === 1 ? 'señal' : 'señales'}`}
              </span>
            </div>
            <button
              type="button"
              className="fbp-visitor-exit-btn"
              onClick={() => navigate('/perfil')}
            >
              <span>← Volver a Mi Perfil</span>
            </button>
          </div>
        )}
        {isVisitorPreview && !isViewingExternalUser && (
          <div className="fbp-visitor-banner" role="status">
            <div className="fbp-visitor-banner-left">
              <Eye size={14} color="#64d2ff" />
              <span>
                <strong>Vista como visitante</strong> · Así ven tu perfil otras personas (tus controles privados están ocultos)
              </span>
            </div>
            <button
              type="button"
              className="fbp-visitor-exit-btn"
              onClick={handleToggleVisitorPreview}
            >
              <EyeOff size={13} />
              <span>Volver a Vista Dueño</span>
            </button>
          </div>
        )}

        {/* ENCABEZADO TIPO FACEBOOK (PORTADA PANORÁMICA + AVATAR SUPERPUESTO + ACCIONES + PESTAÑAS) */}
        <section className="fbp-hero-card">
          <div
            className="fbp-cover"
            style={effectiveCoverUrl ? { backgroundImage: `url(${effectiveCoverUrl})` } : undefined}
          >
            <div className="fbp-cover-scrim" />
            {isOwner && (
              <>
                <button
                  type="button"
                  className="fbp-cover-edit"
                  onClick={() => coverInputRef.current?.click()}
                >
                  <Camera size={13} />
                  <span>{profileCoverUrl ? 'Editar portada' : 'Agregar portada'}</span>
                </button>
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(e) => handleImageUpload('cover', e)}
                />
              </>
            )}
          </div>

          <div className="fbp-header-body">
            <div className="fbp-identity-top">
              <div className="fbp-avatar-wrap">
                {resolvedAvatar ? (
                  <img
                    src={resolvedAvatar}
                    alt={displayName}
                    className="fbp-avatar"
                    onError={() => {
                      if (isViewingExternalUser) setExternalAvatarBroken(true);
                    }}
                  />
                ) : (
                  <div className="fbp-avatar fbp-avatar-initials">{initials}</div>
                )}
                {isOwner && (
                  <>
                    <button
                      type="button"
                      className="fbp-avatar-cam"
                      onClick={() => avatarInputRef.current?.click()}
                      title="Cambiar foto de perfil"
                      aria-label="Cambiar foto de perfil"
                    >
                      <Camera size={13} />
                    </button>
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={(e) => handleImageUpload('avatar', e)}
                    />
                  </>
                )}
              </div>

              <div className="fbp-name-block">
                <div className="fbp-name-row">
                  <h1>{displayName}</h1>
                  <span className="fbp-role-badge">
                    {isGuest ? 'Invitado' : 'Creador YOUAPP'}
                  </span>
                </div>

                {isEditingBio && isOwner ? (
                  <form className="fbp-bio-form" onSubmit={handleSaveBio}>
                    <input
                      type="text"
                      value={bioDraft}
                      onChange={(e) => setBioDraft(e.target.value)}
                      placeholder="Contá de qué tratan tus señales…"
                      maxLength={140}
                      autoFocus
                    />
                    <button type="submit" className="fbp-bio-save">
                      <Check size={13} />
                    </button>
                  </form>
                ) : (
                  <div className="fbp-bio-row">
                    <p>
                      {effectiveBio ||
                        (isGuest
                          ? 'Tu estudio personal de señales en YOUAPP TV.'
                          : 'Creador de señales temáticas en YOUAPP TV.')}
                    </p>
                    {isOwner && (
                      <button
                        type="button"
                        className="fbp-bio-edit-btn"
                        onClick={() => {
                          setBioDraft(profileBio);
                          setIsEditingBio(true);
                        }}
                        title="Editar presentación"
                        aria-label="Editar presentación"
                      >
                        <Pencil size={12} />
                      </button>
                    )}
                  </div>
                )}

                <div className="fbp-stats">
                  <span className="fbp-stat-chip">
                    <Radio size={11} color="#64d2ff" />
                    <strong>{profileSignals.length}</strong>{' '}
                    {profileSignals.length === 1 ? 'señal' : 'señales'}
                  </span>
                  <button
                    type="button"
                    className="fbp-stat-chip"
                    onClick={() => {
                      setFollowModalTab('followers');
                      setFollowModalOpen(true);
                    }}
                    style={{ cursor: 'pointer' }}
                    title="Ver seguidores"
                  >
                    <strong>{displayedFollowers.length}</strong>{' '}
                    {displayedFollowers.length === 1 ? 'seguidor' : 'seguidores'}
                  </button>
                  <button
                    type="button"
                    className="fbp-stat-chip"
                    onClick={() => {
                      setFollowModalTab('following');
                      setFollowModalOpen(true);
                    }}
                    style={{ cursor: 'pointer' }}
                    title="Ver seguidos"
                  >
                    <strong>{displayedFollowing.length}</strong>{' '}
                    {displayedFollowing.length === 1 ? 'seguido' : 'seguidos'}
                  </button>
                </div>
              </div>

              <div className="fbp-cta-bar">
                {isGuest && (
                  <button
                    type="button"
                    className="fbp-btn-primary"
                    onClick={() => navigate('/login')}
                    title="Iniciar sesión o crear tu cuenta gratuita en YOUAPP TV"
                  >
                    <UserPlus size={13} />
                    <span>Iniciar sesión</span>
                  </button>
                )}
                {isOwner && (
                  <button
                    type="button"
                    className="fbp-btn-secondary"
                    onClick={() => setPiperEditorOpen(true)}
                    title="Configurar agenda, alarmas, noticias y clima de tu voz Piper"
                  >
                    <Radio size={13} color="#38bdf8" />
                    <span>Editar Piper</span>
                  </button>
                )}
                {isViewingExternalUser && externalProfile?.id && externalProfile.id !== user?.id && (
                  <button
                    type="button"
                    className={followedUserIds.has(externalProfile.id) ? 'fbp-btn-secondary' : 'fbp-btn-primary'}
                    disabled={followBusy}
                    onClick={() => void handleToggleFollowExternal(externalProfile.id, externalProfile.username)}
                  >
                    {followedUserIds.has(externalProfile.id) ? <UserCheck size={13} color="#4ade80" /> : <UserPlus size={13} />}
                    <span>{followedUserIds.has(externalProfile.id) ? 'Siguiendo' : 'Seguir'}</span>
                  </button>
                )}
                {isRealOwner && (
                  <button
                    type="button"
                    className={`fbp-btn-secondary ${isVisitorPreview ? 'is-visitor-active' : ''}`}
                    onClick={handleToggleVisitorPreview}
                    title={isVisitorPreview ? 'Volver a Vista Dueño' : 'Ver tu perfil como lo ven tus visitantes'}
                  >
                    {isVisitorPreview ? <EyeOff size={13} /> : <Eye size={13} />}
                    <span>{isVisitorPreview ? 'Vista Dueño' : 'Ver como visitante'}</span>
                  </button>
                )}
                {isOwner && user?.id && !user.isAnonymous && user.email && (
                  <button
                    type="button"
                    className="fbp-btn-secondary"
                    onClick={handleOpenNotificationsModal}
                    title="Ver notificaciones estilo Instagram"
                    style={
                      unreadNotifCount > 0
                        ? {
                            borderColor: 'rgba(255, 48, 64, 0.65)',
                            background: 'rgba(255, 48, 64, 0.2)'
                          }
                        : undefined
                    }
                  >
                    <Heart
                      size={13}
                      fill={unreadNotifCount > 0 ? '#ff3040' : 'none'}
                      color={unreadNotifCount > 0 ? '#ff3040' : '#f8fafc'}
                    />
                    <span>
                      Notificaciones{unreadNotifCount > 0 ? ` (${unreadNotifCount})` : ''}
                    </span>
                  </button>
                )}
                {isOwner && user?.id && !user.isAnonymous && user.email && cloudSyncState === 'error' && (
                  <button
                    type="button"
                    className="fbp-btn-secondary"
                    onClick={handleManualCloudSync}
                    title="Reintentar sincronización en la nube"
                  >
                    <Check size={13} color="#f59e0b" />
                    <span>Reintentar nube</span>
                  </button>
                )}
                {isOwner && user?.id && !user.isAnonymous && user.email && (
                  <button
                    type="button"
                    className="fbp-btn-secondary"
                    onClick={async () => {
                      await useStore.getState().signOut();
                      window.location.replace('/login?logout=1');
                    }}
                    title="Cerrar sesión y cambiar de cuenta"
                    style={{ borderColor: 'rgba(248, 113, 113, 0.35)', color: '#fca5a5' }}
                  >
                    <span>Cerrar sesión</span>
                  </button>
                )}
                <button
                  type="button"
                  className="fbp-btn-secondary"
                  onClick={() => {
                    const primarySig = pinnedSignal || profileSignals[0];
                    const shareUrl = primarySig?.shareUrl || `${window.location.origin}/senales`;
                    void shareContentUniversal({
                      title: `${displayName} · Señales en YOUAPP TV`,
                      text: profileBio || `Mirá las señales de ${displayName} en YOUAPP TV`,
                      url: shareUrl,
                      thumbnailUrl: profileCoverUrl || primarySig?.thumb || '',
                      railThumbnails: profileSignals
                        .flatMap((s) => (s.thumbs && s.thumbs.length > 0 ? s.thumbs : [s.thumb]))
                        .filter(Boolean)
                        .slice(0, 4),
                      subtitle: `${profileSignals.length} señales · YOUAPP TV`,
                      badge: 'SEÑAL · PERFIL YOUAPP TV'
                    });
                  }}
                >
                  <Share2 size={13} />
                  <span>Compartir</span>
                </button>
              </div>
            </div>

            {/* HISTORIAS CON SEÑAL (SOLO PARA EL DUEÑO DEL PERFIL, NO VISITANTES) */}
            {isOwner && (
              <div className="fbp-header-stories">
                <SignalStoriesRail
                  signals={profileSignals.map((s) => ({ id: s.id, name: s.name }))}
                />
              </div>
            )}

            {/* BARRA DE PESTAÑAS ESTILO FACEBOOK */}
            <div className="fbp-tabs" role="tablist" aria-label="Secciones de Mi Perfil">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'senales'}
                className={`fbp-tab ${activeTab === 'senales' ? 'active' : ''}`}
                onClick={() => setActiveTab('senales')}
              >
                <Radio size={14} />
                <span>{isOwner ? 'Mis Señales' : 'Señales'}</span>
                <em>{profileSignals.length}</em>
              </button>
              {isOwner && (
                <button
                  type="button"
                  className="fbp-tab"
                  onClick={() => navigate('/')}
                >
                  <Sparkles size={14} />
                  <span>Armar con ATLAS</span>
                </button>
              )}
              {isOwner && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'seguir'}
                  className={`fbp-tab ${activeTab === 'seguir' ? 'active' : ''}`}
                  onClick={() => setActiveTab('seguir')}
                >
                  <Clock size={14} />
                  <span>Seguir viendo</span>
                  {recentCheckpoints.length > 0 && <em>{recentCheckpoints.length}</em>}
                </button>
              )}
              {isOwner && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'actividad'}
                  className={`fbp-tab ${activeTab === 'actividad' ? 'active' : ''}`}
                  onClick={() => setActiveTab('actividad')}
                >
                  <Bell size={14} />
                  <span>Notificaciones</span>
                  {totalNotifCount > 0 && <em>{totalNotifCount}</em>}
                </button>
              )}
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'atlas-guia'}
                  className={`fbp-tab ${activeTab === 'atlas-guia' ? 'active' : ''}`}
                  onClick={() => setActiveTab('atlas-guia')}
                >
                  <Sparkles size={14} />
                  <span>Qué pedir a ATLAS</span>
                </button>
              {SHOW_SIGNAL_MANUAL_UI && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'manual'}
                  className={`fbp-tab ${activeTab === 'manual' ? 'active' : ''}`}
                  onClick={() => setActiveTab('manual')}
                >
                  <BookOpen size={14} />
                  <span>Manual</span>
                  <em>30</em>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* FRANJA PRIVADA DEL DUEÑO (SOLO VISIBLE EN MODO DUEÑO) */}
        {isOwner && (
          <section className="fbp-owner-studio-bar" aria-label="Panel privado del dueño">
            <div className="fbp-studio-left">
              <span className="fbp-studio-badge">
                <Lock size={10} /> Solo vos ves esto
              </span>
              <div className="fbp-studio-metrics">
                <span>
                  <strong>{profileSignals.length}</strong> {profileSignals.length === 1 ? 'señal' : 'señales'}
                </span>
                <em>·</em>
                <span>
                  <strong>{favoriteIds.length}</strong> favoritas
                </span>
                <em>·</em>
                <span>
                  <strong>{Math.max(followedCount, cloudFollowing.length)}</strong> seguidos
                </span>
                {recentCheckpoints.length > 0 && (
                  <>
                    <em>·</em>
                    <span>
                      <strong>{recentCheckpoints.length}</strong> en pausa
                    </span>
                  </>
                )}
              </div>
            </div>
            <div className="fbp-studio-actions">
              {SHOW_CREATOR_REPEATERS_UI && (
                <button
                  type="button"
                  className="fbp-studio-btn"
                  onClick={() => navigate('/repetidoras')}
                >
                  <Repeat2 size={13} />
                  <span>Repetidoras</span>
                </button>
              )}
              <button
                type="button"
                className="fbp-studio-btn is-accent"
                onClick={() => navigate('/')}
              >
                <Wand2 size={13} />
                <span>Armar señal</span>
              </button>
            </div>
          </section>
        )}

        {/* CONTENIDO DE LA PESTAÑA ACTIVA */}
        {activeTab === 'senales' && (
          <section className="fbp-panel">
            {(pinnedSignal || effectiveMood || isOwner) && (
              <div
                className={`fbp-featured-grid ${
                  !pinnedSignal || (!effectiveMood && !isOwner) ? 'is-single' : ''
                }`}
              >
                {pinnedSignal && (
                  <article className="fbp-pinned-card">
                    <div
                      className="fbp-pinned-media"
                      role="button"
                      tabIndex={0}
                      onClick={() => navigate(pinnedSignal.route)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          navigate(pinnedSignal.route);
                        }
                      }}
                    >
                      {pinnedSignal.thumb ? (
                        <img
                          src={pinnedSignal.thumb}
                          alt={pinnedSignal.name}
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="fbp-sig-fallback">
                          <Radio size={30} color="#7dd3fc" />
                        </div>
                      )}
                      <div className="fbp-pinned-scrim" />
                      <span className="fbp-pinned-badge">
                        <Pin size={10} />
                        <span>Señal principal</span>
                      </span>
                      <div className="fbp-pinned-overlay">
                        <div className="fbp-pinned-copy">
                          <h3>{pinnedSignal.name}</h3>
                          <p>{pinnedSignal.subtitle}</p>
                        </div>
                        <div className="fbp-pinned-actions">
                          <button
                            type="button"
                            className="fbp-btn-primary"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(pinnedSignal.route);
                            }}
                          >
                            <Play size={13} fill="#fff" color="#fff" />
                            <span>Emitir ahora</span>
                          </button>
                          <button
                            type="button"
                            className="fbp-btn-secondary"
                            onClick={(e) => {
                              e.stopPropagation();
                              void shareContentUniversal({
                                title: `${pinnedSignal.name} · YOUAPP`,
                                text: pinnedSignal.subtitle,
                                url: pinnedSignal.shareUrl,
                                thumbnailUrl: pinnedSignal.thumb,
                                railThumbnails:
                                  pinnedSignal.thumbs && pinnedSignal.thumbs.length > 0
                                    ? pinnedSignal.thumbs
                                    : pinnedSignal.thumb
                                      ? [pinnedSignal.thumb]
                                      : [],
                                subtitle: `${displayName} · Señal principal`,
                                badge: 'SEÑAL PRINCIPAL YOUAPP'
                              });
                            }}
                          >
                            <Share2 size={13} />
                            <span>Compartir</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                )}

                {(effectiveMood || isOwner) && (
                  <aside className="fbp-mood-card" aria-label="Mi momento hoy">
                    <div className="fbp-mood-head">
                      <span className="fbp-mood-eyebrow">
                        <Sparkles size={11} color="#64d2ff" />
                        <span>Mi momento hoy</span>
                      </span>
                      {isOwner && !isEditingMood && !isPickingMoodFromList && (
                        <div className="fbp-mood-head-actions">
                          <button
                            type="button"
                            className="fbp-mood-pick-chip"
                            onClick={handleOpenMoodPicker}
                            title="Elegir video desde Mi Lista"
                          >
                            <Bookmark size={11} />
                            <span>De Mi Lista</span>
                          </button>
                          {ownerMood && (
                            <>
                              <button
                                type="button"
                                className="fbp-mood-icon-btn"
                                onClick={handleOpenMoodEditor}
                                title="Editar mi momento"
                                aria-label="Editar mi momento"
                              >
                                <Pencil size={12} />
                              </button>
                              <button
                                type="button"
                                className="fbp-mood-icon-btn"
                                onClick={handleClearMood}
                                title="Quitar"
                                aria-label="Quitar mi momento"
                              >
                                <X size={12} />
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>

                    {isPickingMoodFromList && isOwner ? (
                      <div className="fbp-mood-picker">
                        <div className="fbp-mood-picker-top">
                          <input
                            type="text"
                            value={moodPickerQuery}
                            onChange={(e) => setMoodPickerQuery(e.target.value)}
                            placeholder="Filtrar en Mi Lista…"
                            autoFocus
                          />
                          <button
                            type="button"
                            className="fbp-mood-icon-btn"
                            onClick={() => setIsPickingMoodFromList(false)}
                            title="Cerrar"
                            aria-label="Cerrar selector"
                          >
                            <X size={12} />
                          </button>
                        </div>

                        {filteredMoodCandidates.length === 0 ? (
                          <div className="fbp-mood-picker-empty">
                            <span>
                              {myListMoodCandidates.length === 0
                                ? 'Todavía no tenés videos guardados en Mi Lista.'
                                : 'Sin coincidencias para esa búsqueda.'}
                            </span>
                            <button
                              type="button"
                              className="fbp-btn-secondary"
                              onClick={handleOpenMoodEditor}
                            >
                              Escribir manualmente
                            </button>
                          </div>
                        ) : (
                          <div className="fbp-mood-picker-list">
                            {filteredMoodCandidates.map((cand) => (
                              <button
                                key={cand.id}
                                type="button"
                                className="fbp-mood-picker-item"
                                onClick={() => handlePickMoodCandidate(cand)}
                              >
                                {cand.thumbnailUrl ? (
                                  <img src={cand.thumbnailUrl} alt={cand.title} loading="lazy" referrerPolicy="no-referrer" />
                                ) : (
                                  <span className="fbp-mood-picker-thumb-fallback">
                                    {cand.kind === 'escuchando' ? (
                                      <Music size={13} color="#7dd3fc" />
                                    ) : cand.kind === 'leyendo' ? (
                                      <BookOpen size={13} color="#7dd3fc" />
                                    ) : (
                                      <Play size={13} color="#7dd3fc" />
                                    )}
                                  </span>
                                )}
                                <div className="fbp-mood-picker-meta">
                                  <strong>{cand.title}</strong>
                                  <span>{cand.sourceLabel}</span>
                                </div>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : isEditingMood && isOwner ? (
                      <form className="fbp-mood-form" onSubmit={handleSaveMood}>
                        <div className="fbp-mood-kinds">
                          {(
                            [
                              { id: 'mirando', label: 'Mirando', Icon: Tv },
                              { id: 'escuchando', label: 'Escuchando', Icon: Music },
                              { id: 'leyendo', label: 'Leyendo', Icon: BookOpen }
                            ] as const
                          ).map(({ id, label, Icon }) => (
                            <button
                              key={id}
                              type="button"
                              className={`fbp-mood-kind-pill ${moodKindDraft === id ? 'active' : ''}`}
                              onClick={() => setMoodKindDraft(id)}
                            >
                              <Icon size={11} />
                              <span>{label}</span>
                            </button>
                          ))}
                        </div>
                        <input
                          type="text"
                          value={moodTextDraft}
                          onChange={(e) => setMoodTextDraft(e.target.value)}
                          placeholder="Ej: Documental de Piazzolla en vivo…"
                          maxLength={120}
                          autoFocus
                        />
                        <input
                          type="url"
                          value={moodUrlDraft}
                          onChange={(e) => setMoodUrlDraft(e.target.value)}
                          placeholder="Link opcional (https://…)"
                          maxLength={300}
                        />
                        <div className="fbp-mood-form-btns">
                          <button
                            type="submit"
                            className="fbp-btn-primary"
                            disabled={!moodTextDraft.trim()}
                          >
                            <Check size={12} />
                            <span>Guardar</span>
                          </button>
                          <button
                            type="button"
                            className="fbp-btn-secondary"
                            onClick={handleOpenMoodPicker}
                          >
                            <Bookmark size={12} />
                            <span>Mi Lista</span>
                          </button>
                          <button
                            type="button"
                            className="fbp-btn-secondary"
                            onClick={() => setIsEditingMood(false)}
                          >
                            Cancelar
                          </button>
                        </div>
                      </form>
                    ) : effectiveMood ? (
                      <div className="fbp-mood-body">
                        <span className="fbp-mood-kind-tag">
                          {effectiveMood.kind === 'escuchando' ? (
                            <Music size={12} color="#64d2ff" />
                          ) : effectiveMood.kind === 'leyendo' ? (
                            <BookOpen size={12} color="#64d2ff" />
                          ) : (
                            <Tv size={12} color="#64d2ff" />
                          )}
                          <span>
                            {effectiveMood.kind === 'escuchando'
                              ? 'Escuchando'
                              : effectiveMood.kind === 'leyendo'
                                ? 'Leyendo'
                                : 'Mirando'}
                          </span>
                        </span>
                        <div className="fbp-mood-content-row">
                          {effectiveMood.thumbnailUrl && (
                            <img
                              src={effectiveMood.thumbnailUrl}
                              alt={effectiveMood.text}
                              className="fbp-mood-thumb"
                              referrerPolicy="no-referrer"
                            />
                          )}
                          <p className="fbp-mood-text">{effectiveMood.text}</p>
                        </div>
                        {effectiveMood.url && (
                          <div className="fbp-mood-link-row">
                            {/(youtube\.com|youtu\.be)/i.test(effectiveMood.url) ? (
                              <button
                                type="button"
                                className="fbp-mood-play-btn"
                                onClick={() => navigate(`/mitv?add=${encodeURIComponent(effectiveMood.url || '')}`)}
                              >
                                <Play size={11} fill="#fff" color="#fff" />
                                <span>Reproducir en YOUAPP</span>
                              </button>
                            ) : (
                              <a
                                href={effectiveMood.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="fbp-mood-link"
                              >
                                <ExternalLink size={12} />
                                <span>Abrir enlace</span>
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="fbp-mood-empty">
                        <p>Contá en una línea qué estás mirando, leyendo o escuchando hoy.</p>
                        <div className="fbp-mood-empty-btns">
                          <button
                            type="button"
                            className="fbp-btn-primary"
                            onClick={handleOpenMoodPicker}
                          >
                            <Bookmark size={12} />
                            <span>Elegir de Mi Lista</span>
                          </button>
                          <button
                            type="button"
                            className="fbp-btn-secondary"
                            onClick={handleOpenMoodEditor}
                          >
                            <Sparkles size={12} />
                            <span>Escribir</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </aside>
                )}
              </div>
            )}

            <div className="fbp-panel-head">
              <div>
                <h2>{isOwner ? `Tus señales (${profileSignals.length})` : `Señales (${profileSignals.length})`}</h2>
                <span>Señales propias y favoritas listas para emitir y compartir</span>
              </div>
              <button type="button" className="fbp-link-pill" onClick={() => navigate('/senales')}>
                <Sparkles size={12} />
                <span>Explorar 100 señales</span>
                <ChevronRight size={13} />
              </button>
            </div>

            <SignalClipboardBanner
              onCreatedNew={(sigId) => navigate(`/misenal1?signal=${encodeURIComponent(sigId)}`)}
              onNotice={showProfileToast}
            />

            {profileSignals.length === 0 ? (
              <div className="fbp-empty">
                <Radio size={28} color="#64d2ff" />
                <strong>Tu grilla de señales está lista</strong>
                <p>Armá tu primera señal temática en 3 segundos con ATLAS o fijá tus favoritas de las 100 señales.</p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                  <button type="button" className="fbp-btn-primary" onClick={() => navigate('/')}>
                    <Wand2 size={14} /> Armar con ATLAS
                  </button>
                  <button type="button" className="fbp-btn-secondary" onClick={() => navigate('/senales')}>
                    Ver las 100 señales
                  </button>
                </div>
              </div>
            ) : (
              <div className="fbp-cat-groups">
                {groupedByCategory
                  .filter((grp) => grp.items.length > 0)
                  .map((grp) => {
                    const GroupIcon = grp.icon;
                    const isCatExpanded = Boolean(expandedCategories[grp.id]);
                    const hasMoreInCat = grp.items.length > INITIAL_VISIBLE_PER_CATEGORY;
                    const visibleItems = isCatExpanded
                      ? grp.items
                      : grp.items.slice(0, INITIAL_VISIBLE_PER_CATEGORY);
                    return (
                      <div key={grp.id} className="fbp-cat-block">
                        <div className="fbp-cat-head">
                          <div className="fbp-cat-head-left">
                            <span className="fbp-cat-icon">
                              <GroupIcon size={16} color="#7dd3fc" />
                            </span>
                            <h3>{grp.label}</h3>
                          </div>
                          <span className="fbp-cat-count">{grp.items.length}</span>
                        </div>
                        <div className="fbp-signals-grid">
                          {visibleItems.map((sig) => {
                            const localPost = signalPosts[sig.id];
                            const normSigName = String(sig.name || '').trim().toLowerCase();
                            const cloudPost =
                              cloudPostStatsBySig[sig.id] ||
                              (!sig.id && normSigName ? cloudPostStatsBySig[`name:${normSigName}`] : undefined);
                            const mergedComments = (() => {
                              const out = [...(localPost?.comments || [])];
                              const seen = new Set(out.map((c) => `${c.author}:${c.text}`));
                              for (const cc of cloudPost?.comments || []) {
                                const k = `${cc.author}:${cc.text}`;
                                if (!seen.has(k)) {
                                  seen.add(k);
                                  out.push(cc);
                                }
                              }
                              return out;
                            })();
                            const isLikedNow =
                              localPost !== undefined
                                ? localPost.liked
                                : Boolean(cloudPost?.likedByMe);
                            const baseCloudLikes = cloudPost?.likes || 0;
                            const totalLikes =
                              localPost !== undefined
                                ? Math.max(
                                    localPost.likes,
                                    baseCloudLikes +
                                      (localPost.liked && !cloudPost?.likedByMe ? 1 : 0) -
                                      (!localPost.liked && cloudPost?.likedByMe ? 1 : 0)
                                  )
                                : baseCloudLikes;
                            const post = {
                              liked: isLikedNow,
                              likes: Math.max(0, totalLikes),
                              comments: mergedComments
                            };
                            const commentsOpen = Boolean(openCommentsBySig[sig.id]);
                            const commentDraft = commentDraftBySig[sig.id] || '';
                            return (
                              <article key={sig.id} className="fbp-sig-card">
                                <div
                                  className="fbp-sig-cover"
                                  role="button"
                                  tabIndex={0}
                                  onClick={() => navigate(sig.route)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      navigate(sig.route);
                                    }
                                  }}
                                >
                                  {(sig.thumbs && sig.thumbs.length > 0) || sig.thumb ? (
                                    <SignalMosaicCover
                                      thumbs={sig.thumbs && sig.thumbs.length > 0 ? sig.thumbs : [sig.thumb]}
                                      alt={sig.name}
                                    />
                                  ) : (
                                    <div className="fbp-sig-fallback">
                                      <GroupIcon size={24} color="#7dd3fc" />
                                    </div>
                                  )}
                                  <div className="fbp-sig-scrim" />
                                  {(sig.category === 'tv' || sig.category === 'musica') &&
                                    !sig.id.startsWith('mitv-') &&
                                    !sig.id.startsWith('ym-') && (
                                      <SignalCopyPasteButtons
                                        signalId={sig.id}
                                        signalName={sig.name}
                                        canPaste={isOwner}
                                        onNotice={showProfileToast}
                                        style={{ position: 'absolute', top: 8, right: 8, zIndex: 8 }}
                                      />
                                    )}
                                  <SignalCardMenu
                                    signalId={sig.id}
                                    signalName={sig.name}
                                    allowCopyPaste={
                                      (sig.category === 'tv' || sig.category === 'musica') &&
                                      !sig.id.startsWith('mitv-') &&
                                      !sig.id.startsWith('ym-')
                                    }
                                    canPaste={isOwner}
                                    isPinned={pinnedSignal?.id === sig.id}
                                    onPin={isOwner ? () => handlePinSignal(sig.id) : undefined}
                                    onShare={() => {
                                      void shareContentUniversal({
                                        title: `${sig.name} · YOUAPP TV`,
                                        text: sig.subtitle || 'Mirá esta señal en YOUAPP TV',
                                        url: sig.shareUrl,
                                        thumbnailUrl: sig.thumb,
                                        railThumbnails:
                                          sig.thumbs && sig.thumbs.length > 0
                                            ? sig.thumbs
                                            : sig.thumb
                                              ? [sig.thumb]
                                              : [],
                                        subtitle: 'YOUAPP TV',
                                        badge: 'SEÑAL EN YOUAPP'
                                      });
                                    }}
                                    onDelete={
                                      isOwner ? () => void handleDeleteProfileSignal(sig) : undefined
                                    }
                                  />
                                  <div className="fbp-sig-footer">
                                    <div className="fbp-sig-info">
                                      <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                        <Radio size={13} color="#64d2ff" style={{ flexShrink: 0 }} />
                                        <span>{sig.name}</span>
                                      </strong>
                                      <span>{sig.subtitle}</span>
                                    </div>
                                  </div>
                                </div>

                                {/* BARRA TIPO PUBLICACIÓN DE FACEBOOK: ME GUSTA · COMENTAR (SOLO DUEÑO) · COMPARTIR */}
                                <div className="fbp-post-bar">
                                  <button
                                    type="button"
                                    className={`fbp-post-btn ${post.liked ? 'is-liked' : ''}`}
                                    onClick={() => handleToggleSignalLike(sig.id)}
                                    aria-pressed={post.liked}
                                  >
                                    <ThumbsUp
                                      size={13}
                                      fill={post.liked ? '#38bdf8' : 'none'}
                                      color={post.liked ? '#38bdf8' : 'currentColor'}
                                    />
                                    <span>Me gusta{post.likes > 0 ? ` (${post.likes})` : ''}</span>
                                  </button>

                                  <button
                                    type="button"
                                    className={`fbp-post-btn ${commentsOpen || post.comments.length > 0 ? 'is-active' : ''}`}
                                    onClick={() => handleToggleSignalComments(sig.id)}
                                    aria-expanded={commentsOpen}
                                  >
                                    <MessageSquare size={13} />
                                    <span>
                                      Comentar{post.comments.length > 0 ? ` (${post.comments.length})` : ''}
                                    </span>
                                  </button>

                                  <button
                                    type="button"
                                    className="fbp-post-btn"
                                    onClick={() => {
                                      void shareContentUniversal({
                                        title: `${sig.name} · YOUAPP`,
                                        text: sig.subtitle,
                                        url: sig.shareUrl,
                                        thumbnailUrl: sig.thumb,
                                        railThumbnails:
                                          sig.thumbs && sig.thumbs.length > 0
                                            ? sig.thumbs
                                            : sig.thumb
                                              ? [sig.thumb]
                                              : [],
                                        subtitle: grp.label,
                                        badge: 'MI SEÑAL EN YOUAPP'
                                      });
                                    }}
                                  >
                                    <Share2 size={13} />
                                    <span>Compartir</span>
                                  </button>
                                </div>

                                {(commentsOpen || post.comments.length > 0) && (
                                  <div className="fbp-post-comments">
                                    {post.comments.length > 0 && (
                                      <div className="fbp-post-comments-list">
                                        {post.comments.map((c) => (
                                          <div key={c.id} className="fbp-post-comment-item">
                                            {resolvedAvatar ? (
                                              <img src={resolvedAvatar} alt={displayName} className="fbp-post-c-av" />
                                            ) : (
                                              <span className="fbp-post-c-av fbp-post-c-init">{initials}</span>
                                            )}
                                            <div className="fbp-post-c-bubble">
                                              <div className="fbp-post-c-head">
                                                <strong>{displayName}</strong>
                                                <span>
                                                  {new Date(c.createdAt).toLocaleDateString('es-AR', {
                                                    day: '2-digit',
                                                    month: 'short',
                                                    hour: '2-digit',
                                                    minute: '2-digit'
                                                  })}
                                                </span>
                                              </div>
                                              <p>{c.text}</p>
                                            </div>
                                            {isOwner && (
                                              <button
                                                type="button"
                                                className="fbp-note-del"
                                                onClick={() => handleDeleteSignalComment(sig.id, c.id)}
                                                title="Eliminar comentario"
                                                aria-label="Eliminar comentario"
                                              >
                                                <Trash2 size={12} />
                                              </button>
                                            )}
                                          </div>
                                        ))}
                                      </div>
                                    )}

                                    {commentsOpen && (
                                      isOwner ? (
                                        <form
                                          className="fbp-post-c-form"
                                          onSubmit={(e) => handleAddSignalComment(sig.id, e)}
                                        >
                                          <input
                                            type="text"
                                            value={commentDraft}
                                            onChange={(e) =>
                                              setCommentDraftBySig((prev) => ({
                                                ...prev,
                                                [sig.id]: e.target.value
                                              }))
                                            }
                                            placeholder="Escribí un comentario sobre esta señal…"
                                            maxLength={320}
                                            aria-label={`Comentar en ${sig.name}`}
                                          />
                                          <button
                                            type="submit"
                                            className="fbp-post-c-send"
                                            disabled={!commentDraft.trim()}
                                            aria-label="Publicar comentario"
                                          >
                                            <Send size={12} />
                                          </button>
                                        </form>
                                      ) : (
                                        <div className="fbp-post-owner-lock">
                                          <Lock size={10} />
                                          <span>Solo el dueño puede comentar en esta señal</span>
                                        </div>
                                      )
                                    )}
                                  </div>
                                )}
                              </article>
                            );
                          })}
                        </div>
                        {hasMoreInCat && (
                          <div className="fbp-show-older-wrap">
                            <button
                              type="button"
                              className={`fbp-show-older-btn ${isCatExpanded ? 'is-expanded' : ''}`}
                              onClick={() =>
                                setExpandedCategories((prev) => ({
                                  ...prev,
                                  [grp.id]: !prev[grp.id]
                                }))
                              }
                              aria-expanded={isCatExpanded}
                              aria-label={
                                isCatExpanded
                                  ? `Mostrar menos en ${grp.label}`
                                  : `Mostrar más en ${grp.label}`
                              }
                              title={
                                isCatExpanded
                                  ? `Mostrar solo las 9 más recientes en ${grp.label}`
                                  : `Ver más antiguos en ${grp.label}`
                              }
                            >
                              <ChevronDown size={18} className="fbp-show-older-chev" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}

            {/* MURO / COMENTARIOS EXCLUSIVOS DEL DUEÑO DEL PERFIL */}
            <div className="fbp-owner-notes">
              <div className="fbp-owner-notes-head">
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                  <MessageSquare size={15} color="#64d2ff" />
                  <h3>Publicaciones del creador</h3>
                </div>
                <span className="fbp-owner-only-pill">
                  <Lock size={10} /> Solo el dueño puede comentar
                </span>
              </div>

              {isOwner && (
                <form className="fbp-owner-note-form" onSubmit={handlePublishOwnerNote}>
                  <input
                    type="text"
                    value={ownerNoteDraft}
                    onChange={(e) => setOwnerNoteDraft(e.target.value)}
                    placeholder="Escribí un aviso, recomendación o comentario para tu audiencia…"
                    maxLength={500}
                    aria-label="Escribir comentario del dueño"
                  />
                  <button
                    type="submit"
                    className="fbp-btn-primary"
                    disabled={!ownerNoteDraft.trim()}
                    style={{ padding: '7px 14px', borderRadius: 999 }}
                  >
                    <Send size={13} />
                    <span>Publicar</span>
                  </button>
                </form>
              )}

              {ownerNotes.length === 0 ? (
                <p className="fbp-owner-empty">
                  {isOwner
                    ? 'Todavía no publicaste comentarios. Todo lo que escribas acá lo ven tus visitantes como voz oficial del dueño del perfil.'
                    : 'Este creador todavía no publicó comentarios.'}
                </p>
              ) : (
                <div className="fbp-notes-list">
                  {ownerNotes.map((note) => (
                    <article key={note.id} className="fbp-note-card">
                      <div className="fbp-note-top">
                        <div className="fbp-note-author">
                          {resolvedAvatar ? (
                            <img src={resolvedAvatar} alt={displayName} />
                          ) : (
                            <span className="fbp-note-init">{initials}</span>
                          )}
                          <div>
                            <strong>{displayName}</strong>
                            <span>
                              {new Date(note.createdAt).toLocaleDateString('es-AR', {
                                day: '2-digit',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit'
                              })}
                            </span>
                          </div>
                        </div>
                        {isOwner && (
                          <button
                            type="button"
                            className="fbp-note-del"
                            onClick={() => handleDeleteOwnerNote(note.id)}
                            title="Eliminar comentario"
                            aria-label="Eliminar comentario"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                      <p className="fbp-note-text">{note.text}</p>
                    </article>
                  ))}
                </div>
              )}
            </div>

            {isOwner && (
              <div
                style={{
                  marginTop: '18px',
                  padding: '15px 16px',
                  borderRadius: '16px',
                  background: 'linear-gradient(135deg, rgba(14, 165, 233, 0.14), rgba(15, 23, 42, 0.72))',
                  border: '1px solid rgba(56, 189, 248, 0.3)'
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    flexWrap: 'wrap',
                    marginBottom: '12px'
                  }}
                >
                  <div>
                    <strong style={{ fontSize: '14px', color: '#f8fafc' }}>
                      🌊 Mi Onda · Propagación real
                    </strong>
                    <div style={{ fontSize: '11.5px', color: '#94a3b8' }}>
                      Creá tu Señal · Lanzá tu Onda · Compartí tu mundo
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/misenal1')}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '999px',
                      border: '1px solid rgba(56, 189, 248, 0.5)',
                      background: 'rgba(14, 165, 233, 0.22)',
                      color: '#e0f2fe',
                      fontSize: '11.5px',
                      fontWeight: 650,
                      cursor: 'pointer'
                    }}
                  >
                    Lanzar nueva Onda
                  </button>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                    gap: '10px'
                  }}
                >
                  <div
                    style={{
                      padding: '10px',
                      borderRadius: '12px',
                      background: 'rgba(255,255,255,0.04)',
                      border: '1px solid rgba(255,255,255,0.08)',
                      textAlign: 'center'
                    }}
                  >
                    <div style={{ fontSize: '20px', fontWeight: 700, color: '#38bdf8' }}>
                      {myWaveSummary?.totalVisits ?? 0}
                    </div>
                    <div style={{ fontSize: '11px', color: '#94a3b8' }}>Visitas</div>
                  </div>
                  <div
                    style={{
                      padding: '10px',
                      borderRadius: '12px',
                      background: 'rgba(255,255,255,0.04)',
                      border: '1px solid rgba(255,255,255,0.08)',
                      textAlign: 'center'
                    }}
                  >
                    <div style={{ fontSize: '20px', fontWeight: 700, color: '#34d399' }}>
                      {myWaveSummary?.totalShares ?? 0}
                    </div>
                    <div style={{ fontSize: '11px', color: '#94a3b8' }}>Compartidos</div>
                  </div>
                  <div
                    style={{
                      padding: '10px',
                      borderRadius: '12px',
                      background: 'rgba(255,255,255,0.04)',
                      border: '1px solid rgba(255,255,255,0.08)',
                      textAlign: 'center'
                    }}
                  >
                    <div style={{ fontSize: '20px', fontWeight: 700, color: '#f472b6' }}>
                      {Math.max(myWaveSummary?.totalFollowers ?? 0, cloudFollowers.length)}
                    </div>
                    <div style={{ fontSize: '11px', color: '#94a3b8' }}>Seguidores</div>
                  </div>
                </div>

                {myWaveSummary && myWaveSummary.waves.length > 0 && (
                  <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {myWaveSummary.waves.slice(0, 4).map((w) => (
                      <div
                        key={w.wave_id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '8px',
                          padding: '7px 10px',
                          borderRadius: '10px',
                          background: 'rgba(255,255,255,0.03)',
                          fontSize: '12px'
                        }}
                      >
                        <span style={{ color: '#e2e8f0', fontWeight: 600 }}>
                          {w.mode === 'live' ? '🔴 ' : '🌊 '}
                          {w.signal_name}
                        </span>
                        <span style={{ color: '#94a3b8', fontSize: '11.5px', whiteSpace: 'nowrap' }}>
                          {w.visits_count} visitas · {w.shares_count} comp. · {w.followers_count} seg.
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {isOwner && recentUnsavedSignals.length > 0 && (
              <div
                style={{
                  marginTop: '18px',
                  padding: '14px 16px',
                  borderRadius: '16px',
                  background: 'rgba(15, 23, 42, 0.52)',
                  border: '1px solid rgba(148, 163, 184, 0.2)'
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    marginBottom: '10px',
                    flexWrap: 'wrap'
                  }}
                >
                  <div>
                    <strong style={{ fontSize: '13.5px', color: '#f8fafc' }}>
                      Recientes sin guardar ({recentUnsavedSignals.length})
                    </strong>
                    <div style={{ fontSize: '11.5px', color: '#94a3b8' }}>
                      Solo vos las ves. Si alguna te gustó, tocá «Guardar» para sumarla a tu Perfil.
                    </div>
                  </div>
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
                    gap: '10px'
                  }}
                >
                  {recentUnsavedSignals.map((sig) => {
                    const firstVid = String(
                      sig.schedule?.[0]?.contentItem?.providerId ||
                        sig.schedule?.[0]?.contentItem?.id ||
                        ''
                    );
                    const thumb =
                      sig.schedule?.[0]?.contentItem?.thumbnailUrl ||
                      (/^[A-Za-z0-9_-]{11}$/.test(firstVid)
                        ? `https://i.ytimg.com/vi/${firstVid}/mqdefault.jpg`
                        : '');
                    return (
                      <div
                        key={sig.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          padding: '8px',
                          borderRadius: '12px',
                          background: 'rgba(255,255,255,0.04)',
                          border: '1px solid rgba(255,255,255,0.08)'
                        }}
                      >
                        {thumb && (
                          <img
                            src={thumb}
                            alt=""
                            style={{
                              width: 58,
                              height: 38,
                              borderRadius: 7,
                              objectFit: 'cover',
                              flexShrink: 0
                            }}
                          />
                        )}
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div
                            style={{
                              fontSize: '12.5px',
                              fontWeight: 600,
                              color: '#f8fafc',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis'
                            }}
                          >
                            {sig.name}
                          </div>
                          <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: 2 }}>
                            {sig.schedule?.length || 0} videos
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px', marginTop: '6px' }}>
                            <SignalCopyPasteButtons
                              signalId={sig.id}
                              signalName={sig.name}
                              canPaste
                              onNotice={showProfileToast}
                            />
                            <button
                              type="button"
                              onClick={() => {
                                setActiveSignalInStore(sig, { saveToOwn: false });
                                navigate(`/misenal1?signal=${encodeURIComponent(sig.id)}&autoplay=1`);
                              }}
                              style={{
                                padding: '3px 9px',
                                borderRadius: '999px',
                                border: '1px solid rgba(255,255,255,0.18)',
                                background: 'rgba(255,255,255,0.08)',
                                color: '#f8fafc',
                                fontSize: '11px',
                                cursor: 'pointer'
                              }}
                            >
                              Abrir
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                saveSignalToOwn(sig);
                                setProfileDeleteTick((t) => t + 1);
                              }}
                              style={{
                                padding: '3px 9px',
                                borderRadius: '999px',
                                border: '1px solid rgba(56, 189, 248, 0.5)',
                                background: 'rgba(14, 165, 233, 0.2)',
                                color: '#e0f2fe',
                                fontSize: '11px',
                                fontWeight: 600,
                                cursor: 'pointer'
                              }}
                            >
                              ★ Guardar
                            </button>
                            <button
                              type="button"
                              onClick={() => removeRecentSignal(sig.id)}
                              title="Descartar reciente"
                              style={{
                                padding: '3px 7px',
                                borderRadius: '999px',
                                border: '1px solid rgba(255,255,255,0.12)',
                                background: 'transparent',
                                color: '#94a3b8',
                                fontSize: '11px',
                                cursor: 'pointer'
                              }}
                            >
                              ×
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {isOwner && (
              <div style={{ marginTop: '14px', opacity: 0.92 }}>
                <SignalStationHubDrawer
                  signalId={user?.id || 'mi-perfil'}
                  signalName={displayName}
                  isOwner={isOwner}
                />
              </div>
            )}
          </section>
        )}

        {activeTab === 'seguir' && (
          <section className="fbp-panel">
            <div className="fbp-panel-head">
              <div>
                <h2>Seguir viendo</h2>
                <span>Retomá exactamente donde dejaste cada video</span>
              </div>
              <button type="button" className="fbp-link-pill" onClick={() => navigate('/my-lists')}>
                <span>Ir a Mis Listas</span>
                <ChevronRight size={13} />
              </button>
            </div>

            {recentCheckpoints.length === 0 ? (
              <div className="fbp-empty">
                <Clock size={26} color="#64d2ff" />
                <strong>Sin reproducción pendiente</strong>
                <p>Cuando mires un video en Señales o MiTV, va a aparecer acá para retomarlo en 1 toque.</p>
              </div>
            ) : (
              <div className="fbp-continue-grid">
                {recentCheckpoints.map((cp) => {
                  const pct =
                    cp.durationSec > 0
                      ? Math.min(100, Math.max(4, Math.round((cp.positionSec / cp.durationSec) * 100)))
                      : 15;
                  return (
                    <button
                      key={`${cp.signalId}-${cp.blockId}`}
                      type="button"
                      className="fbp-continue-card"
                      onClick={() => navigate(cp.route || '/misenal1')}
                    >
                      <div className="fbp-continue-thumb">
                        {cp.thumbnailUrl ? (
                          <img src={cp.thumbnailUrl} alt={cp.blockTitle} loading="lazy" />
                        ) : (
                          <div className="fbp-sig-fallback">
                            <Play size={18} />
                          </div>
                        )}
                        <span className="fbp-continue-time">{formatTime(cp.positionSec)}</span>
                        <div className="fbp-continue-bar">
                          <span style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                      <strong className="fbp-continue-title">{cp.blockTitle}</strong>
                      <span className="fbp-continue-sub">{cp.signalName}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {isOwner && activeTab === 'actividad' && (
          <div className="fbp-activity-stack">
            <section className="fbp-panel">
              <div className="fbp-panel-head">
                <div>
                  <h2>Seguidores y seguidos</h2>
                  <span>
                    {cloudFollowers.length} {cloudFollowers.length === 1 ? 'seguidor' : 'seguidores'} ·{' '}
                    {cloudFollowing.length} siguiendo
                  </span>
                </div>
              </div>

              {cloudFollowers.length === 0 && cloudFollowing.length === 0 ? (
                <div className="fbp-empty">
                  <UserPlus size={24} color="#38bdf8" />
                  <strong>Todavía no hay seguidores registrados</strong>
                  <p>Cuando alguien te siga o empieces a seguir a otro creador, ambos recibirán la notificación acá.</p>
                </div>
              ) : (
                <div className="fbp-notif-list">
                  {cloudFollowers.map((f) => {
                    const when = f.createdAt
                      ? new Date(f.createdAt).toLocaleDateString('es-AR', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit'
                        })
                      : '';
                    const iFollowBack = followedUserIds.has(f.followerId);
                    return (
                      <div key={`flwr-${f.id}`} className="fbp-notif-row" style={{ alignItems: 'center', gap: '10px' }}>
                        <div className="fbp-notif-copy" style={{ flex: 1 }}>
                          <strong>🔔 @{f.followerName} empezó a seguirte</strong>
                          <span>{when || 'Seguidor en YOUAPP TV'}</span>
                        </div>
                        <div style={{ display: 'inline-flex', gap: '6px', flexShrink: 0 }}>
                          <button
                            type="button"
                            className="fbp-link-pill"
                            onClick={() =>
                              navigate(`/perfil?u=${encodeURIComponent(f.followerName)}&uid=${encodeURIComponent(f.followerId)}`)
                            }
                          >
                            Ver perfil
                          </button>
                          {!iFollowBack && (
                            <button
                              type="button"
                              className="fbp-btn-primary"
                              style={{ padding: '6px 11px', fontSize: '12px' }}
                              onClick={() => void handleToggleFollowExternal(f.followerId, f.followerName)}
                            >
                              <UserPlus size={12} />
                              <span>Seguir</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {cloudFollowing.map((f) => {
                    const when = f.createdAt
                      ? new Date(f.createdAt).toLocaleDateString('es-AR', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit'
                        })
                      : '';
                    return (
                      <div key={`flwg-${f.id}`} className="fbp-notif-row" style={{ alignItems: 'center', gap: '10px' }}>
                        <div className="fbp-notif-copy" style={{ flex: 1 }}>
                          <strong>✓ Estás siguiendo a @{f.targetName}</strong>
                          <span>{when || 'Siguiendo en YOUAPP TV'}</span>
                        </div>
                        <button
                          type="button"
                          className="fbp-link-pill"
                          onClick={() =>
                            navigate(`/perfil?u=${encodeURIComponent(f.targetName)}&uid=${encodeURIComponent(f.targetId)}`)
                          }
                        >
                          Ver perfil
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="fbp-panel">
              <div className="fbp-panel-head">
                <div>
                  <h2>Me gusta y actividad</h2>
                  <span>
                    {likedNotifItems.length > 0
                      ? `${likedNotifItems.length} ${likedNotifItems.length === 1 ? 'Me gusta registrado' : 'Me gusta registrados'}`
                      : 'Likes y visitas en tus señales y videos'}
                  </span>
                </div>
                {myWaveSummary && myWaveSummary.totalOpens > 0 && (
                  <span className="fbp-stat-chip">
                    <Sparkles size={11} color="#38bdf8" />
                    <strong>{myWaveSummary.totalOpens}</strong> visitas en tus Ondas
                  </span>
                )}
              </div>

              {likedNotifItems.length === 0 ? (
                <div className="fbp-empty">
                  <ThumbsUp size={24} color="#ff375f" />
                  <strong>Todavía no hay Me gusta recientes</strong>
                  <p>Cuando marques o recibas Me gusta en videos y señales, van a aparecer acá ordenados por fecha.</p>
                </div>
              ) : (
                <div className="fbp-notif-list">
                  {likedNotifItems.slice(0, 20).map((lk) => {
                    const ytMatch =
                      String(lk.key || '').match(/^yt:([A-Za-z0-9_-]{11})$/) ||
                      String(lk.sourceUrl || '').match(/(?:v=|youtu\.be\/)([A-Za-z0-9_-]{11})/);
                    const ytId = ytMatch?.[1] || '';
                    const thumb =
                      lk.thumbnailUrl || (ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : '');
                    const when = lk.likedAt
                      ? new Date(lk.likedAt).toLocaleDateString('es-AR', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit'
                        })
                      : '';
                    return (
                      <button
                        key={lk.key}
                        type="button"
                        className="fbp-notif-row"
                        onClick={() =>
                          ytId
                            ? navigate(`/search?v=${encodeURIComponent(ytId)}`)
                            : navigate('/my-lists')
                        }
                      >
                        {thumb && (
                          <img src={thumb} alt={lk.title} loading="lazy" referrerPolicy="no-referrer" />
                        )}
                        <div>
                          <strong>❤️ {lk.title}</strong>
                          <span>
                            {lk.author || 'YOUAPP'}
                            {when ? ` · ${when}` : ''}
                          </span>
                        </div>
                        <ChevronRight size={14} style={{ opacity: 0.5, flexShrink: 0 }} />
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="fbp-panel">
              <div className="fbp-panel-head">
                <div>
                  <h2>Novedades en {activeCountry.name}</h2>
                  <span>Videos recientes detectados por ATLAS</span>
                </div>
                {browserPerm === 'default' && (
                  <button type="button" className="fbp-link-pill" onClick={() => void handleEnableBrowserAlerts()}>
                    <BellRing size={12} />
                    <span>Activar alertas</span>
                  </button>
                )}
              </div>

              {notifItems.length > 0 && (
                <div className="fbp-notif-list">
                  {notifItems.map((it) => (
                    <button
                      key={it.id}
                      type="button"
                      className="fbp-notif-row"
                      onClick={() => navigate(`/mitv?add=${encodeURIComponent(`https://www.youtube.com/watch?v=${it.id}`)}`)}
                    >
                      <img src={it.thumb} alt={it.title} loading="lazy" referrerPolicy="no-referrer" />
                      <div>
                        <strong>{it.title}</strong>
                        <span>{it.creator}</span>
                      </div>
                      <ChevronRight size={14} style={{ opacity: 0.5, flexShrink: 0 }} />
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section className="fbp-panel">
              <div className="fbp-panel-head">
                <div>
                  <h2>Herramientas y cuenta</h2>
                  <span>Accesos directos de tu estudio YOUAPP</span>
                </div>
              </div>
              <div className="fbp-shortcuts">
                {SHOW_CREATOR_REPEATERS_UI && (
                  <button type="button" className="fbp-shortcut-btn" onClick={() => navigate('/repetidoras')}>
                    <Link2 size={15} color="#64d2ff" />
                    <span>Repetidoras</span>
                  </button>
                )}
                <button type="button" className="fbp-shortcut-btn" onClick={() => navigate('/my-algorithm')}>
                  <SlidersHorizontal size={15} color="#64d2ff" />
                  <span>Mi Algoritmo</span>
                </button>
                <button type="button" className="fbp-shortcut-btn" onClick={() => navigate('/my-lists')}>
                  <Bookmark size={15} color="#64d2ff" />
                  <span>Mis Listas</span>
                </button>
                <button type="button" className="fbp-shortcut-btn" onClick={() => navigate('/remote')}>
                  <Smartphone size={15} color="#64d2ff" />
                  <span>YOU Remote</span>
                </button>
              </div>

              <div className="fbp-session-row">
                {isGuest ? (
                  <button
                    type="button"
                    className="fbp-btn-primary"
                    onClick={() => navigate(`/login?returnTo=${returnTo}`)}
                  >
                    <LogIn size={14} />
                    <span>Iniciar sesión para guardar en la nube</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="fbp-btn-danger"
                    onClick={() => void signOut()}
                  >
                    <LogOut size={14} />
                    <span>Cerrar sesión</span>
                  </button>
                )}
              </div>
            </section>
          </div>
        )}

        {activeTab === 'atlas-guia' && (() => {
          const ATLAS_GUIDE_GROUPS: Array<{
            title: string;
            subtitle: string;
            examples: string[];
          }> = [
            {
              title: '🎵 Artistas, Canciones y Multi-Artista',
              subtitle: 'Un artista, una canción o de 2 a 5 artistas mezclados en equilibrio (corrige typos de voz).',
              examples: [
                'Mercedes Sosa',
                'Poneme Fito Páez',
                'Armame una onda de Soda Stereo',
                'Mercedes Sosa y León Gieco',
                'León Gieco, Mercedes Sosa y Fito Páez',
                'Charly García, Spinetta y Cerati',
                'Héctor Lavoe y Rubén Blades',
                'Despacito'
              ]
            },
            {
              title: '💎 Bóvedas Curadas y Géneros Puros',
              subtitle: '100 % puros (0 intrusos) con Reloj 1-2-3 de Consagrados y 3 días sin repetir.',
              examples: [
                'Música diamante',
                'Música oro',
                'Música platino',
                'Joyas ocultas',
                'Tango',
                'Un poco de tango',
                'Salsa',
                'Folklore',
                'Chamamé',
                'Cumbia',
                'Cumbia villera',
                'Cumbia santafesina',
                'Cuarteto',
                'Jazz',
                'Blues',
                'Boleros',
                'Bossa nova',
                'Rock nacional',
                'Reggae',
                'Soul',
                'Trap argentino',
                'Rap urbano'
              ]
            },
            {
              title: '🕰️ Saltos Inteligentes, Climas y DJ Sorpresa',
              subtitle: 'Viajá por décadas, países o cambiá el clima de tu Onda al instante.',
              examples: [
                'Llevame a los 70',
                'A los 80',
                'Llevame 20 años atrás',
                'Rock argentino de los 80',
                'Llevame a Brasil',
                'Cómo suena esto en Japón',
                'Más tranqui',
                'Más arriba',
                'Música para el mate',
                'Música para la ruta',
                'Música para cocinar',
                'Noche con vino',
                'Música nostálgica de lluvia',
                'Tirame una onda',
                'Puente de generaciones'
              ]
            },
            {
              title: '📰 Noticias, 🎬 Cine, Documentales y ⚽ Deportes',
              subtitle: 'Actualidad del día en vivo y películas completas sin tráilers.',
              examples: [
                'Últimas noticias',
                'Resumen de noticias',
                'Noticias en vivo',
                'Noticiero',
                'Cine oro',
                'Cine diamante',
                'Documentales',
                'TN y C5N',
                'Fútbol argentino',
                'Selección argentina'
              ]
            },
            {
              title: '🎛️ Comandos dentro de Mi Señal (mientras mirás)',
              subtitle: 'Controlá tu señal sin soltar el reproductor.',
              examples: [
                'Contame la historia de este tema',
                'Modo escribir',
                'Teclado',
                'Compartir',
                'Mandar a [nombre]'
              ]
            },
            {
              title: '💬 Preguntas, Saludos y Placas en Pantalla',
              subtitle: 'Conversá sin cortar tu Onda actual o usá los botones «Tu Onda en Escrita» y «🎁 Dedicar» en Mi Señal.',
              examples: [
                'Hola ATLAS',
                '¿Qué es el jazz?',
                'Qué hora es'
              ]
            }
          ];

          return (
            <section
              className="fbp-panel"
              aria-label="Qué puedo pedir a ATLAS"
              style={{
                padding: '20px',
                display: 'flex',
                flexDirection: 'column',
                gap: '16px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: '11px',
                      fontWeight: 800,
                      letterSpacing: '0.08em',
                      color: '#38bdf8',
                      textTransform: 'uppercase'
                    }}
                  >
                    <Sparkles size={12} /> GUÍA EN VIVO DE VOZ Y TEXTO
                  </span>
                  <h2 style={{ margin: '4px 0 4px', fontSize: '20px', fontWeight: 750 }}>
                    Qué puedo pedir a ATLAS
                  </h2>
                  <p style={{ margin: 0, fontSize: '13px', opacity: 0.78 }}>
                    Decí o escribí cualquiera de estas frases en Inicio o en Mi Señal. Tocá un ejemplo para copiarlo al portapapeles.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '9px 14px',
                    borderRadius: 999,
                    border: '1px solid rgba(56, 189, 248, 0.45)',
                    background: 'rgba(14, 165, 233, 0.16)',
                    color: '#e0f2fe',
                    fontSize: '12.5px',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  <Sparkles size={13} />
                  <span>Ir a pedirle a ATLAS</span>
                </button>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                  gap: '14px'
                }}
              >
                {ATLAS_GUIDE_GROUPS.map((grp) => (
                  <div
                    key={grp.title}
                    style={{
                      borderRadius: '16px',
                      border: '1px solid rgba(148, 163, 184, 0.2)',
                      background: 'rgba(15, 23, 42, 0.45)',
                      padding: '15px 16px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px'
                    }}
                  >
                    <div>
                      <h3 style={{ margin: 0, fontSize: '14.5px', fontWeight: 750 }}>{grp.title}</h3>
                      <p style={{ margin: '4px 0 0', fontSize: '12px', opacity: 0.74, lineHeight: 1.4 }}>
                        {grp.subtitle}
                      </p>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '7px' }}>
                      {grp.examples.map((ex) => (
                        <button
                          key={ex}
                          type="button"
                          title={`Copiar «${ex}»`}
                          onClick={() => {
                            try {
                              void navigator.clipboard?.writeText(ex);
                              setProfileActionToast(`Copiado: «${ex}» — pegalo o decilo a ATLAS`);
                            } catch {
                              // silent
                            }
                          }}
                          style={{
                            padding: '5px 10px',
                            borderRadius: 999,
                            border: '1px solid rgba(255, 255, 255, 0.14)',
                            background: 'rgba(255, 255, 255, 0.06)',
                            color: '#f1f5f9',
                            fontSize: '12px',
                            fontWeight: 600,
                            cursor: 'pointer',
                            textAlign: 'left'
                          }}
                        >
                          «{ex}»
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );
        })()}

        {SHOW_SIGNAL_MANUAL_UI && activeTab === 'manual' && (() => {
          const q = manualQuery.trim().toLowerCase();
          const visibleSections = q
            ? YOUAPP_MANUAL_SECTIONS.filter((sec) => {
                const text = `${sec.num} ${sec.title} ${sec.body.join(' ')} ${(sec.bullets || []).join(' ')} ${sec.highlight || ''}`.toLowerCase();
                return text.includes(q);
              })
            : YOUAPP_MANUAL_SECTIONS;
          return (
            <section className="fbp-panel fbp-manual-wrap" aria-label="Manual oficial de YOUAPP">
              <div className="fbp-manual-hero">
                <div>
                  <span className="fbp-manual-eyebrow">DOCUMENTACIÓN OFICIAL · 30 CAPÍTULOS</span>
                  <h2>{YOUAPP_MANUAL_META.title}</h2>
                  <p className="fbp-manual-sub">{YOUAPP_MANUAL_META.subtitle}</p>
                  <p className="fbp-manual-aud">{YOUAPP_MANUAL_META.audience}</p>
                </div>
                <div className="fbp-manual-search-box">
                  <Search size={14} />
                  <input
                    type="text"
                    value={manualQuery}
                    onChange={(e) => setManualQuery(e.target.value)}
                    placeholder="Buscar tema en el manual (ej. Caballito, Ads, YouTube)…"
                    aria-label="Buscar en el manual de YOUAPP"
                  />
                </div>
              </div>

              <div className="fbp-manual-list">
                {visibleSections.map((sec) => (
                  <article key={sec.num} className="fbp-manual-card">
                    <h3>
                      <span className="fbp-manual-num">{sec.num}</span>
                      <span>{sec.title}</span>
                    </h3>
                    {sec.body.map((p, idx) => (
                      <p key={idx}>{p}</p>
                    ))}
                    {sec.bullets && (
                      <ul className="fbp-manual-bullets">
                        {sec.bullets.map((b, idx) => (
                          <li key={idx}>{b}</li>
                        ))}
                      </ul>
                    )}
                    {sec.table && (
                      <div className="fbp-manual-table-wrap">
                        <table className="fbp-manual-table">
                          <thead>
                            <tr>
                              {sec.table.headers.map((h) => (
                                <th key={h}>{h}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {sec.table.rows.map((row, rIdx) => (
                              <tr key={rIdx}>
                                {row.map((cell, cIdx) => (
                                  <td key={cIdx}>{cell}</td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                    {sec.highlight && <div className="fbp-manual-quote">{sec.highlight}</div>}
                  </article>
                ))}
              </div>

              <div className="fbp-manual-closing">
                <h3>YOUAPP en tres frases</h3>
                <div className="fbp-manual-closing-grid">
                  {YOUAPP_MANUAL_META.closingLines.map((line) => (
                    <div key={line.label} className="fbp-manual-closing-item">
                      <strong>{line.label}</strong>
                      <span>{line.text}</span>
                    </div>
                  ))}
                </div>
                <p className="fbp-manual-motto">{YOUAPP_MANUAL_META.closingMotto}</p>
                <p className="fbp-manual-note">{YOUAPP_MANUAL_META.projectNote}</p>
              </div>
            </section>
          );
        })()}
      </main>

      <InstagramFollowModal
        open={followModalOpen}
        initialTab={followModalTab}
        profileDisplayName={displayName}
        followers={displayedFollowers}
        following={displayedFollowing}
        currentUserId={user?.id}
        myFollowedIds={followedUserIds}
        myFollowerIds={myFollowerIdSet}
        busy={followBusy}
        onClose={() => setFollowModalOpen(false)}
        onNavigateProfile={(uid, uname) => {
          if (user?.id && uid === user.id) {
            navigate('/perfil');
          } else {
            navigate(`/perfil?u=${encodeURIComponent(uname)}&uid=${encodeURIComponent(uid)}`);
          }
        }}
        onToggleFollow={(tid, tname) => void handleToggleFollowExternal(tid, tname)}
      />

      <InstagramNotificationsModal
        open={notifModalOpen}
        followers={cloudFollowers}
        following={cloudFollowing}
        interactions={cloudInteractions}
        lastSeenAtMs={notifLastSeenAtMs}
        myFollowedIds={followedUserIds}
        busy={followBusy}
        onClose={() => setNotifModalOpen(false)}
        onNavigateProfile={(uid, uname) => {
          if (user?.id && uid === user.id) {
            navigate('/perfil');
          } else {
            navigate(`/perfil?u=${encodeURIComponent(uname)}&uid=${encodeURIComponent(uid)}`);
          }
        }}
        onNavigateSignal={(route) => navigate(route)}
        onToggleFollow={(tid, tname) => void handleToggleFollowExternal(tid, tname)}
      />

      {profileActionToast && (
        <div
          role="status"
          style={{
            position: 'fixed',
            left: '50%',
            bottom: 22,
            transform: 'translateX(-50%)',
            zIndex: 9999,
            maxWidth: '92vw',
            padding: '10px 16px',
            borderRadius: 999,
            background: 'rgba(15, 23, 42, 0.92)',
            border: '1px solid rgba(56, 189, 248, 0.55)',
            color: '#f8fafc',
            fontSize: 12.5,
            fontWeight: 650,
            boxShadow: '0 14px 36px rgba(0,0,0,0.48)',
            backdropFilter: 'blur(14px)',
            WebkitBackdropFilter: 'blur(14px)',
            textAlign: 'center'
          }}
        >
          {profileActionToast}
        </div>
      )}

      {isOwner && (
        <PiperEditorModal open={piperEditorOpen} onClose={() => setPiperEditorOpen(false)} />
      )}

      <style>{`
        .fbp-page {
          position: relative;
          min-height: 100dvh;
          background: #0c1018;
          color: #f5f5f7;
          font-family: var(--you-font-sans, 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif);
          padding-bottom: 64px;
          overflow-x: clip;
        }
        .fbp-bg {
          position: fixed;
          inset: -24px;
          z-index: 0;
          background: radial-gradient(circle at 20% 0%, rgba(0, 113, 227, 0.34), transparent 46%),
            radial-gradient(circle at 85% 20%, rgba(16, 185, 129, 0.16), transparent 40%),
            #0b0f18;
          background-size: cover;
          background-position: center;
          filter: blur(40px) saturate(165%) brightness(0.45);
          transform: scale(1.08);
          pointer-events: none;
        }
        .fbp-bg-video-wrap {
          position: fixed;
          inset: 0;
          z-index: 0;
          overflow: hidden;
          pointer-events: none;
        }
        .fbp-bg-video-iframe {
          position: absolute;
          top: 50%;
          left: 50%;
          width: max(120vw, 214vh);
          height: max(120vh, 68vw);
          border: 0;
          transform: translate(-50%, -50%) scale(1.08);
          filter: blur(22px) saturate(155%) brightness(0.48);
          opacity: 0.9;
          pointer-events: none;
        }
        .fbp-bg-veil {
          position: fixed;
          inset: 0;
          z-index: 1;
          background: linear-gradient(180deg, rgba(10, 14, 24, 0.3) 0%, rgba(10, 14, 24, 0.84) 100%);
          pointer-events: none;
        }
        .fbp-topbar,
        .fbp-shell {
          position: relative;
          z-index: 2;
        }
        .fbp-topbar {
          position: sticky;
          top: 0;
          z-index: 50;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 10px 22px;
          background: rgba(14, 18, 28, 0.72);
          backdrop-filter: saturate(180%) blur(22px);
          -webkit-backdrop-filter: saturate(180%) blur(22px);
          border-bottom: 1px solid rgba(255, 255, 255, 0.14);
        }
        .fbp-topbar-left {
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .fbp-logo-btn {
          background: transparent;
          border: 0;
          padding: 0;
          cursor: pointer;
          display: inline-flex;
        }
        .fbp-brand-pill {
          padding: 3px 10px;
          border-radius: 999px;
          background: rgba(0, 113, 227, 0.26);
          border: 1px solid rgba(100, 210, 255, 0.45);
          color: #d8f3ff;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.06em;
        }
        .fbp-nav {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .fbp-nav-btn {
          background: transparent;
          border: 1px solid transparent;
          color: rgba(245, 245, 247, 0.84);
          font-size: 12px;
          font-weight: 700;
          letter-spacing: 0.04em;
          padding: 6px 11px;
          border-radius: 999px;
          cursor: pointer;
          white-space: nowrap;
        }
        .fbp-nav-btn:hover,
        .fbp-nav-btn.active {
          background: rgba(255, 255, 255, 0.14);
          border-color: rgba(100, 210, 255, 0.45);
          color: #ffffff;
        }
        .fbp-shell {
          max-width: 980px;
          margin: 0 auto;
          padding: 14px 16px 0;
          display: flex;
          flex-direction: column;
          gap: 16px;
        }
        .fbp-hero-card {
          border-radius: 24px;
          overflow: hidden;
          background: linear-gradient(
            155deg,
            rgba(255, 255, 255, 0.14) 0%,
            rgba(18, 24, 38, 0.72) 55%,
            rgba(255, 255, 255, 0.08) 100%
          );
          border: 1px solid rgba(255, 255, 255, 0.22);
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.28), 0 18px 46px rgba(0, 0, 0, 0.42);
          backdrop-filter: blur(24px) saturate(160%);
          -webkit-backdrop-filter: blur(24px) saturate(160%);
        }
        .fbp-cover {
          position: relative;
          height: 210px;
          background: linear-gradient(135deg, #0f172a 0%, #0071e3 52%, #0ea5e9 100%);
          background-size: cover;
          background-position: center;
        }
        .fbp-cover-scrim {
          position: absolute;
          inset: 0;
          background: linear-gradient(180deg, rgba(0, 0, 0, 0.16) 0%, rgba(12, 16, 24, 0.72) 100%);
        }
        .fbp-cover-edit {
          position: absolute;
          right: 14px;
          bottom: 12px;
          z-index: 2;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 7px 12px;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.28);
          background: rgba(12, 16, 24, 0.76);
          color: #ffffff;
          font-size: 12px;
          font-weight: 680;
          cursor: pointer;
          backdrop-filter: blur(8px);
        }
        .fbp-cover-edit:hover {
          background: rgba(0, 113, 227, 0.85);
        }
        .fbp-header-body {
          padding: 0 22px;
        }
        .fbp-identity-top {
          display: flex;
          align-items: flex-end;
          gap: 18px;
          flex-wrap: wrap;
          padding-bottom: 16px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.12);
        }
        .fbp-avatar-wrap {
          position: relative;
          margin-top: -54px;
          flex-shrink: 0;
          z-index: 3;
        }
        .fbp-avatar {
          width: 112px;
          height: 112px;
          border-radius: 999px;
          object-fit: cover;
          border: 4px solid #141926;
          box-shadow: 0 0 0 2px rgba(100, 210, 255, 0.7), 0 10px 26px rgba(0, 0, 0, 0.45);
          background: linear-gradient(135deg, #0071e3 0%, #38bdf8 100%);
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .fbp-avatar-initials {
          font-size: 34px;
          font-weight: 800;
          color: #ffffff;
        }
        .fbp-avatar-cam {
          position: absolute;
          right: 2px;
          bottom: 4px;
          width: 32px;
          height: 32px;
          border-radius: 999px;
          border: 2px solid #141926;
          background: #273043;
          color: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
        }
        .fbp-avatar-cam:hover {
          background: #0071e3;
        }
        .fbp-name-block {
          flex: 1;
          min-width: 200px;
          padding-top: 10px;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .fbp-name-row {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 8px;
        }
        .fbp-name-row h1 {
          margin: 0;
          font-size: 24px;
          font-weight: 800;
          color: #ffffff;
          line-height: 1.15;
        }
        .fbp-role-badge {
          font-size: 10.5px;
          font-weight: 750;
          padding: 3px 8px;
          border-radius: 999px;
          background: rgba(100, 210, 255, 0.18);
          border: 1px solid rgba(100, 210, 255, 0.42);
          color: #bae6fd;
        }
        .fbp-bio-row {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .fbp-bio-row p {
          margin: 0;
          font-size: 13px;
          color: rgba(245, 245, 247, 0.76);
        }
        .fbp-bio-edit-btn {
          border: 0;
          background: rgba(255, 255, 255, 0.08);
          color: rgba(245, 245, 247, 0.78);
          width: 24px;
          height: 24px;
          border-radius: 999px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
        }
        .fbp-bio-form {
          display: flex;
          align-items: center;
          gap: 6px;
          max-width: 360px;
        }
        .fbp-bio-form input {
          flex: 1;
          padding: 5px 10px;
          border-radius: 9px;
          border: 1px solid #64d2ff;
          background: rgba(10, 14, 24, 0.7);
          color: #ffffff;
          font-size: 12.5px;
          outline: none;
        }
        .fbp-bio-save {
          width: 28px;
          height: 28px;
          border-radius: 999px;
          border: 0;
          background: #0071e3;
          color: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
        }
        .fbp-stats {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 6px;
          margin-top: 4px;
        }
        .fbp-stat-chip {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 4px 10px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.09);
          border: 1px solid rgba(255, 255, 255, 0.16);
          font-size: 11.5px;
          color: rgba(245, 245, 247, 0.84);
        }
        .fbp-stat-chip strong {
          color: #ffffff;
          font-weight: 760;
        }
        .fbp-cta-bar {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }
        .fbp-btn-primary {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 8px 15px;
          border-radius: 10px;
          border: 0;
          background: linear-gradient(135deg, #0071e3 0%, #0a84ff 100%);
          color: #ffffff;
          font-size: 12.5px;
          font-weight: 720;
          cursor: pointer;
          white-space: nowrap;
        }
        .fbp-btn-secondary {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 8px 13px;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          background: rgba(255, 255, 255, 0.1);
          color: #ffffff;
          font-size: 12.5px;
          font-weight: 680;
          cursor: pointer;
          white-space: nowrap;
        }
        .fbp-btn-danger {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 8px 15px;
          border-radius: 10px;
          border: 1px solid rgba(255, 69, 58, 0.45);
          background: rgba(255, 69, 58, 0.16);
          color: #ffb4ae;
          font-size: 12.5px;
          font-weight: 700;
          cursor: pointer;
        }
        .fbp-tabs {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 10px 0 12px;
          overflow-x: auto;
          scrollbar-width: none;
          -webkit-overflow-scrolling: touch;
        }
        .fbp-tabs::-webkit-scrollbar {
          display: none;
        }
        .fbp-tab {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 7px 13px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.07);
          color: rgba(245, 245, 247, 0.82);
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          white-space: nowrap;
          flex-shrink: 0;
          transition: background 0.16s ease, color 0.16s ease, border-color 0.16s ease;
        }
        .fbp-tab em {
          font-style: normal;
          font-size: 10.5px;
          padding: 1px 6px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.14);
        }
        .fbp-tab.active {
          background: rgba(255, 255, 255, 0.94);
          border-color: #ffffff;
          color: #0f172a;
          box-shadow: 0 4px 14px rgba(255, 255, 255, 0.18);
        }
        .fbp-tab.active em {
          background: rgba(15, 23, 42, 0.12);
          color: #0f172a;
        }
        .fbp-panel {
          border-radius: 22px;
          padding: 16px 18px;
          background: linear-gradient(
            155deg,
            rgba(255, 255, 255, 0.12) 0%,
            rgba(18, 24, 38, 0.68) 100%
          );
          border: 1px solid rgba(255, 255, 255, 0.18);
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 12px 32px rgba(0, 0, 0, 0.28);
          backdrop-filter: blur(20px) saturate(150%);
          -webkit-backdrop-filter: blur(20px) saturate(150%);
          display: flex;
          flex-direction: column;
          gap: 14px;
        }
        .fbp-panel-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          flex-wrap: wrap;
        }
        .fbp-panel-head h2 {
          margin: 0;
          font-size: 16px;
          font-weight: 760;
          color: #ffffff;
        }
        .fbp-panel-head span {
          font-size: 12px;
          color: rgba(245, 245, 247, 0.68);
        }
        .fbp-link-pill {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 6px 12px;
          border-radius: 999px;
          border: 1px solid rgba(100, 210, 255, 0.42);
          background: rgba(0, 113, 227, 0.22);
          color: #e0f2fe;
          font-size: 11.5px;
          font-weight: 700;
          cursor: pointer;
        }
        .fbp-empty {
          padding: 28px 16px;
          text-align: center;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
          border-radius: 16px;
          background: rgba(10, 14, 24, 0.45);
          border: 1px dashed rgba(255, 255, 255, 0.18);
        }
        .fbp-empty p {
          margin: 0;
          font-size: 12.5px;
          color: rgba(245, 245, 247, 0.72);
          max-width: 380px;
        }
        .fbp-cat-groups {
          display: flex;
          flex-direction: column;
          gap: 18px;
        }
        .fbp-cat-block {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .fbp-cat-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 10px 14px;
          margin-bottom: 4px;
          border-radius: 16px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          background: linear-gradient(
            135deg,
            rgba(255, 255, 255, 0.14) 0%,
            rgba(100, 210, 255, 0.1) 52%,
            rgba(255, 255, 255, 0.05) 100%
          );
          backdrop-filter: blur(22px) saturate(165%);
          -webkit-backdrop-filter: blur(22px) saturate(165%);
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.28),
            0 8px 22px rgba(0, 0, 0, 0.22);
        }
        .fbp-cat-head-left {
          display: inline-flex;
          align-items: center;
          gap: 10px;
        }
        .fbp-cat-icon {
          width: 30px;
          height: 30px;
          border-radius: 10px;
          background: rgba(100, 210, 255, 0.16);
          border: 1px solid rgba(125, 211, 252, 0.34);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .fbp-cat-head h3 {
          margin: 0;
          font-size: 16px;
          font-weight: 820;
          letter-spacing: -0.015em;
          color: #ffffff;
          text-shadow: 0 1px 8px rgba(0, 0, 0, 0.35);
        }
        .fbp-cat-count {
          font-size: 11.5px;
          font-weight: 780;
          padding: 3px 10px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.14);
          border: 1px solid rgba(255, 255, 255, 0.2);
          color: #e0f2fe;
        }
        .fbp-owner-notes {
          margin-top: 8px;
          padding-top: 14px;
          border-top: 1px solid rgba(255, 255, 255, 0.12);
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .fbp-owner-notes-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          flex-wrap: wrap;
        }
        .fbp-owner-notes-head h3 {
          margin: 0;
          font-size: 14px;
          font-weight: 760;
          color: #ffffff;
        }
        .fbp-owner-only-pill {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 3px 9px;
          border-radius: 999px;
          background: rgba(100, 210, 255, 0.14);
          border: 1px solid rgba(100, 210, 255, 0.36);
          color: #bae6fd;
          font-size: 10.5px;
          font-weight: 700;
        }
        .fbp-owner-note-form {
          display: flex;
          align-items: center;
          gap: 7px;
          padding: 5px 6px 5px 12px;
          border-radius: 999px;
          background: rgba(10, 14, 24, 0.6);
          border: 1px solid rgba(255, 255, 255, 0.18);
        }
        .fbp-owner-note-form input {
          flex: 1;
          min-width: 0;
          border: 0;
          background: transparent;
          color: #ffffff;
          font-size: 12.5px;
          outline: none;
        }
        .fbp-owner-note-form input::placeholder {
          color: rgba(245, 245, 247, 0.52);
        }
        .fbp-owner-empty {
          margin: 0;
          font-size: 12px;
          color: rgba(245, 245, 247, 0.65);
        }
        .fbp-notes-list {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .fbp-note-card {
          padding: 11px 13px;
          border-radius: 14px;
          background: rgba(10, 14, 24, 0.54);
          border: 1px solid rgba(255, 255, 255, 0.14);
          display: flex;
          flex-direction: column;
          gap: 7px;
        }
        .fbp-note-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }
        .fbp-note-author {
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .fbp-note-author img,
        .fbp-note-init {
          width: 28px;
          height: 28px;
          border-radius: 999px;
          object-fit: cover;
          background: linear-gradient(135deg, #0071e3, #38bdf8);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-size: 11px;
          font-weight: 800;
          color: #ffffff;
          flex-shrink: 0;
        }
        .fbp-note-author div {
          display: flex;
          flex-direction: column;
        }
        .fbp-note-author strong {
          font-size: 12px;
          color: #ffffff;
        }
        .fbp-note-author span {
          font-size: 10.5px;
          color: rgba(245, 245, 247, 0.58);
        }
        .fbp-note-del {
          border: 0;
          background: transparent;
          color: rgba(245, 245, 247, 0.55);
          cursor: pointer;
          padding: 4px;
          border-radius: 999px;
        }
        .fbp-note-del:hover {
          color: #fca5a5;
          background: rgba(239, 68, 68, 0.18);
        }
        .fbp-note-text {
          margin: 0;
          font-size: 13px;
          line-height: 1.45;
          color: rgba(245, 245, 247, 0.92);
          white-space: pre-wrap;
        }
        .fbp-signals-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
          gap: 10px;
        }
        .fbp-sig-card {
          border-radius: 16px;
          overflow: hidden;
          border: 1px solid rgba(255, 255, 255, 0.22);
          background: rgba(255, 255, 255, 0.09);
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22);
          color: #ffffff;
          padding: 0;
          text-align: left;
          transition: transform 0.18s ease, border-color 0.18s ease;
        }
        .fbp-sig-card:hover {
          transform: translateY(-2px);
          border-color: rgba(100, 210, 255, 0.58);
        }
        .fbp-sig-cover {
          position: relative;
          width: 100%;
          height: 112px;
          display: flex;
          align-items: flex-end;
          overflow: hidden;
          cursor: pointer;
        }
        .fbp-sig-cover > img {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
          transition: transform 0.3s ease;
        }
        .fbp-sig-card:hover .fbp-sig-cover > img {
          transform: scale(1.03);
        }
        .fbp-sig-scrim {
          position: absolute;
          inset: 0;
          background: linear-gradient(180deg, rgba(8, 10, 14, 0.12) 0%, rgba(8, 10, 14, 0.86) 100%);
        }
        .fbp-sig-footer {
          position: relative;
          z-index: 1;
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 12px 14px;
        }
        .fbp-sig-fallback {
          position: absolute;
          inset: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          background: linear-gradient(135deg, #111827 0%, #1d4ed8 100%);
        }
        .fbp-sig-scrim {
          position: absolute;
          inset: 0;
          background: linear-gradient(180deg, rgba(0, 0, 0, 0.35) 0%, rgba(0, 0, 0, 0.08) 42%, rgba(0, 0, 0, 0.85) 100%);
        }
        .fbp-sig-badge {
          position: absolute;
          top: 8px;
          left: 8px;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 3px 8px;
          border-radius: 999px;
          background: rgba(10, 14, 22, 0.78);
          border: 1px solid rgba(100, 210, 255, 0.45);
          color: #ffffff;
          font-size: 10px;
          font-weight: 700;
        }
        .fbp-sig-share {
          position: absolute;
          top: 8px;
          right: 8px;
          width: 28px;
          height: 28px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.28);
          background: rgba(10, 14, 22, 0.76);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          z-index: 3;
        }
        .fbp-sig-footer {
          position: absolute;
          left: 10px;
          right: 10px;
          bottom: 9px;
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 8px;
        }
        .fbp-sig-info {
          min-width: 0;
          flex: 1;
          display: flex;
          flex-direction: column;
        }
        .fbp-sig-info strong {
          font-size: 13px;
          font-weight: 750;
          color: #ffffff;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .fbp-sig-info span {
          font-size: 11px;
          color: rgba(245, 245, 247, 0.78);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .fbp-sig-play {
          width: 30px;
          height: 30px;
          border-radius: 999px;
          background: rgba(0, 113, 227, 0.92);
          border: 1.5px solid rgba(255, 255, 255, 0.5);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .fbp-post-bar {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 2px;
          padding: 4px 6px;
          border-top: 1px solid rgba(255, 255, 255, 0.12);
          background: rgba(8, 12, 20, 0.48);
        }
        .fbp-post-btn {
          border: 0;
          background: transparent;
          color: rgba(245, 245, 247, 0.78);
          padding: 6px 4px;
          border-radius: 9px;
          font-size: 11px;
          font-weight: 680;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 4px;
          cursor: pointer;
          white-space: nowrap;
          transition: background 0.14s ease, color 0.14s ease;
        }
        .fbp-post-btn:hover {
          background: rgba(255, 255, 255, 0.1);
          color: #ffffff;
        }
        .fbp-post-btn.is-liked {
          color: #38bdf8;
        }
        .fbp-post-btn.is-active {
          color: #bae6fd;
        }
        .fbp-post-comments {
          padding: 8px 10px 10px;
          border-top: 1px solid rgba(255, 255, 255, 0.1);
          background: rgba(6, 10, 18, 0.52);
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .fbp-post-comments-list {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .fbp-post-comment-item {
          display: flex;
          align-items: flex-start;
          gap: 7px;
        }
        .fbp-post-c-av {
          width: 24px;
          height: 24px;
          border-radius: 999px;
          object-fit: cover;
          flex-shrink: 0;
        }
        .fbp-post-c-init {
          background: linear-gradient(135deg, #0071e3, #38bdf8);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-size: 9.5px;
          font-weight: 800;
          color: #ffffff;
        }
        .fbp-post-c-bubble {
          flex: 1;
          min-width: 0;
          padding: 6px 9px;
          border-radius: 12px;
          background: rgba(255, 255, 255, 0.09);
          border: 1px solid rgba(255, 255, 255, 0.12);
        }
        .fbp-post-c-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
          margin-bottom: 2px;
        }
        .fbp-post-c-head strong {
          font-size: 11px;
          color: #ffffff;
        }
        .fbp-post-c-head span {
          font-size: 9.5px;
          color: rgba(245, 245, 247, 0.55);
        }
        .fbp-post-c-bubble p {
          margin: 0;
          font-size: 12px;
          line-height: 1.38;
          color: rgba(245, 245, 247, 0.92);
          white-space: pre-wrap;
          word-break: break-word;
        }
        .fbp-post-c-form {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 4px 5px 4px 10px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.08);
          border: 1px solid rgba(255, 255, 255, 0.18);
        }
        .fbp-post-c-form input {
          flex: 1;
          min-width: 0;
          border: 0;
          background: transparent;
          color: #ffffff;
          font-size: 11.5px;
          outline: none;
        }
        .fbp-post-c-form input::placeholder {
          color: rgba(245, 245, 247, 0.5);
        }
        .fbp-post-c-send {
          width: 26px;
          height: 26px;
          border-radius: 999px;
          border: 0;
          background: #0071e3;
          color: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
        }
        .fbp-post-c-send:disabled {
          opacity: 0.4;
          cursor: default;
        }
        .fbp-post-owner-lock {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          font-size: 10.5px;
          color: rgba(186, 230, 253, 0.85);
          padding: 2px 4px;
        }
        .fbp-continue-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
          gap: 12px;
        }
        .fbp-continue-card {
          border: 1px solid rgba(255, 255, 255, 0.14);
          border-radius: 14px;
          padding: 8px;
          background: rgba(10, 14, 24, 0.5);
          text-align: left;
          color: #ffffff;
          display: flex;
          flex-direction: column;
          gap: 6px;
          cursor: pointer;
        }
        .fbp-continue-thumb {
          position: relative;
          width: 100%;
          aspect-ratio: 16 / 9;
          border-radius: 10px;
          overflow: hidden;
          background: #000;
        }
        .fbp-continue-thumb img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .fbp-continue-time {
          position: absolute;
          right: 6px;
          bottom: 8px;
          padding: 2px 6px;
          border-radius: 6px;
          background: rgba(0, 0, 0, 0.78);
          font-size: 10px;
          font-weight: 700;
        }
        .fbp-continue-bar {
          position: absolute;
          left: 0;
          right: 0;
          bottom: 0;
          height: 3px;
          background: rgba(255, 255, 255, 0.22);
        }
        .fbp-continue-bar span {
          display: block;
          height: 100%;
          background: #0a84ff;
        }
        .fbp-continue-title {
          font-size: 12.5px;
          font-weight: 700;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .fbp-continue-sub {
          font-size: 11px;
          color: rgba(245, 245, 247, 0.68);
        }
        .fbp-activity-stack {
          display: flex;
          flex-direction: column;
          gap: 14px;
        }
        .fbp-notif-list {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .fbp-notif-row {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 8px;
          border-radius: 12px;
          border: 1px solid rgba(255, 255, 255, 0.12);
          background: rgba(10, 14, 24, 0.5);
          color: #ffffff;
          text-align: left;
          cursor: pointer;
        }
        .fbp-notif-row img {
          width: 68px;
          height: 42px;
          border-radius: 8px;
          object-fit: cover;
          flex-shrink: 0;
        }
        .fbp-notif-row div {
          min-width: 0;
          flex: 1;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .fbp-notif-row strong {
          font-size: 12.5px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .fbp-notif-row span {
          font-size: 11px;
          color: rgba(245, 245, 247, 0.68);
        }
        .fbp-shortcuts {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
          gap: 8px;
        }
        .fbp-shortcut-btn {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 10px 12px;
          border-radius: 12px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.06);
          color: #ffffff;
          font-size: 12.5px;
          font-weight: 680;
          cursor: pointer;
        }
        .fbp-shortcut-btn:hover {
          background: rgba(255, 255, 255, 0.14);
        }
        .fbp-session-row {
          display: flex;
          justify-content: flex-start;
          padding-top: 4px;
        }
        @media (max-width: 960px) {
          .fbp-topbar {
            display: none;
          }
        }
        @media (max-width: 640px) {
          .fbp-shell {
            padding: 10px 10px 0;
          }
          .fbp-cover {
            height: 152px;
          }
          .fbp-header-body {
            padding: 0 14px;
          }
          .fbp-identity-top {
            flex-direction: column;
            align-items: center;
            text-align: center;
            gap: 10px;
          }
          .fbp-avatar-wrap {
            margin-top: -48px;
          }
          .fbp-avatar {
            width: 96px;
            height: 96px;
          }
          .fbp-name-block {
            align-items: center;
            padding-top: 2px;
          }
          .fbp-name-row {
            justify-content: center;
          }
          .fbp-name-row h1 {
            font-size: 21px;
          }
          .fbp-bio-row {
            justify-content: center;
          }
          .fbp-stats {
            justify-content: center;
          }
          .fbp-cta-bar {
            justify-content: center;
          }
          .fbp-signals-grid {
            grid-template-columns: 1fr;
          }
          .fbp-manual-closing-grid {
            grid-template-columns: 1fr;
          }
        }
        /* --- Manual Oficial de YOUAPP (30 puntos en Mi Perfil) --- */
        .fbp-manual-wrap {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }
        .fbp-manual-hero {
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 14px;
          flex-wrap: wrap;
          padding-bottom: 14px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.12);
        }
        .fbp-manual-eyebrow {
          display: inline-block;
          font-size: 10.5px;
          font-weight: 800;
          letter-spacing: 0.08em;
          color: #64d2ff;
          margin-bottom: 4px;
        }
        .fbp-manual-hero h2 {
          margin: 0 0 4px;
          font-size: 20px;
          font-weight: 820;
          color: #ffffff;
        }
        .fbp-manual-sub {
          margin: 0 0 3px;
          font-size: 13.5px;
          font-weight: 650;
          color: rgba(245, 245, 247, 0.9);
        }
        .fbp-manual-aud {
          margin: 0;
          font-size: 12px;
          color: rgba(226, 232, 240, 0.68);
        }
        .fbp-manual-search-box {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 0 12px;
          height: 38px;
          min-width: 260px;
          border-radius: 12px;
          border: 1px solid rgba(255, 255, 255, 0.18);
          background: rgba(255, 255, 255, 0.07);
          color: rgba(245, 245, 247, 0.8);
        }
        .fbp-manual-search-box input {
          flex: 1;
          border: 0;
          background: transparent;
          color: #ffffff;
          font-size: 12.5px;
          outline: none;
        }
        .fbp-manual-list {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .fbp-manual-card {
          padding: 15px 17px;
          border-radius: 16px;
          border: 1px solid rgba(255, 255, 255, 0.11);
          background: rgba(255, 255, 255, 0.04);
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .fbp-manual-card h3 {
          margin: 0;
          display: flex;
          align-items: center;
          gap: 9px;
          font-size: 15px;
          font-weight: 780;
          color: #ffffff;
        }
        .fbp-manual-num {
          min-width: 24px;
          height: 24px;
          border-radius: 8px;
          background: rgba(10, 132, 255, 0.22);
          border: 1px solid rgba(100, 210, 255, 0.45);
          color: #7dd3fc;
          font-size: 11.5px;
          font-weight: 800;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .fbp-manual-card p {
          margin: 0;
          font-size: 13px;
          line-height: 1.5;
          color: rgba(226, 232, 240, 0.85);
        }
        .fbp-manual-bullets {
          margin: 0;
          padding-left: 18px;
          display: flex;
          flex-direction: column;
          gap: 4px;
          font-size: 12.5px;
          line-height: 1.45;
          color: rgba(226, 232, 240, 0.84);
        }
        .fbp-manual-table-wrap {
          overflow-x: auto;
        }
        .fbp-manual-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 12.5px;
        }
        .fbp-manual-table th,
        .fbp-manual-table td {
          text-align: left;
          padding: 8px 10px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
        }
        .fbp-manual-table th {
          color: #7dd3fc;
          font-weight: 760;
          background: rgba(255, 255, 255, 0.04);
        }
        .fbp-manual-table td {
          color: rgba(245, 245, 247, 0.88);
        }
        .fbp-manual-quote {
          padding: 9px 12px;
          border-left: 3px solid #0a84ff;
          border-radius: 0 10px 10px 0;
          background: rgba(10, 132, 255, 0.12);
          color: #e0f2fe;
          font-size: 12.5px;
          font-weight: 680;
        }
        .fbp-manual-closing {
          padding: 18px;
          border-radius: 18px;
          border: 1px solid rgba(100, 210, 255, 0.3);
          background: linear-gradient(145deg, rgba(10, 132, 255, 0.14), rgba(15, 23, 42, 0.72));
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .fbp-manual-closing h3 {
          margin: 0;
          font-size: 16px;
          font-weight: 800;
          color: #ffffff;
        }
        .fbp-manual-closing-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 10px;
        }
        .fbp-manual-closing-item {
          padding: 11px 12px;
          border-radius: 12px;
          background: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(255, 255, 255, 0.12);
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .fbp-manual-closing-item strong {
          font-size: 13px;
          color: #64d2ff;
        }
        .fbp-manual-closing-item span {
          font-size: 12px;
          line-height: 1.4;
          color: rgba(245, 245, 247, 0.88);
        }
        .fbp-manual-motto {
          margin: 0;
          font-size: 13.5px;
          font-weight: 740;
          color: #ffffff;
        }
        .fbp-manual-note {
          margin: 0;
          font-size: 11px;
          line-height: 1.45;
          color: rgba(226, 232, 240, 0.62);
        }

        /* ====== OWNER PROFILE V1: VISITOR BANNER, STUDIO BAR, PINNED SIGNAL & MI MOMENTO HOY ====== */
        .fbp-visitor-banner {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          flex-wrap: wrap;
          padding: 10px 14px;
          margin-bottom: 12px;
          border-radius: 16px;
          border: 1px solid rgba(100, 210, 255, 0.34);
          background: linear-gradient(135deg, rgba(10, 132, 255, 0.22), rgba(15, 23, 42, 0.78));
          backdrop-filter: blur(18px);
          color: #e0f2fe;
          font-size: 12.5px;
        }
        .fbp-visitor-banner-left {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          line-height: 1.35;
        }
        .fbp-visitor-exit-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 6px 12px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.24);
          background: rgba(255, 255, 255, 0.12);
          color: #ffffff;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          transition: background 0.16s ease, transform 0.16s ease;
        }
        .fbp-visitor-exit-btn:hover {
          background: rgba(255, 255, 255, 0.22);
          transform: translateY(-1px);
        }
        .fbp-btn-secondary.is-visitor-active {
          border-color: rgba(100, 210, 255, 0.55);
          background: rgba(10, 132, 255, 0.26);
          color: #e0f2fe;
        }

        .fbp-header-stories {
          margin: 12px 0 4px;
        }
        .fbp-header-stories .hs-section {
          margin: 0;
        }
        .fbp-owner-studio-bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          flex-wrap: wrap;
          padding: 11px 16px;
          margin-top: 12px;
          border-radius: 18px;
          border: 1px solid rgba(255, 255, 255, 0.11);
          background: linear-gradient(135deg, rgba(20, 28, 46, 0.78), rgba(12, 16, 26, 0.84));
          backdrop-filter: blur(18px);
        }
        .fbp-studio-left {
          display: flex;
          align-items: center;
          gap: 12px;
          flex-wrap: wrap;
        }
        .fbp-studio-badge {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 4px 10px;
          border-radius: 999px;
          background: rgba(100, 210, 255, 0.14);
          border: 1px solid rgba(100, 210, 255, 0.28);
          color: #7dd3fc;
          font-size: 11px;
          font-weight: 740;
          letter-spacing: 0.01em;
        }
        .fbp-studio-metrics {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
          font-size: 12.5px;
          color: rgba(241, 245, 249, 0.82);
        }
        .fbp-studio-metrics strong {
          color: #ffffff;
          font-weight: 760;
        }
        .fbp-studio-metrics em {
          font-style: normal;
          opacity: 0.45;
        }
        .fbp-studio-actions {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }
        .fbp-studio-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 6px 12px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.06);
          color: rgba(248, 250, 252, 0.92);
          font-size: 12px;
          font-weight: 680;
          cursor: pointer;
          transition: background 0.16s ease, border-color 0.16s ease;
        }
        .fbp-studio-btn:hover {
          background: rgba(255, 255, 255, 0.13);
          border-color: rgba(255, 255, 255, 0.24);
        }
        .fbp-studio-btn.is-accent {
          border-color: rgba(56, 189, 248, 0.42);
          background: rgba(10, 132, 255, 0.22);
          color: #e0f2fe;
        }
        .fbp-studio-btn.is-accent:hover {
          background: rgba(10, 132, 255, 0.34);
        }

        .fbp-featured-grid {
          display: grid;
          grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr);
          gap: 14px;
          margin-bottom: 18px;
        }
        .fbp-featured-grid.is-single {
          grid-template-columns: minmax(0, 1fr);
        }
        .fbp-pinned-card {
          border-radius: 18px;
          overflow: hidden;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(15, 23, 42, 0.72);
        }
        .fbp-pinned-media {
          position: relative;
          width: 100%;
          aspect-ratio: 16 / 9;
          cursor: pointer;
          overflow: hidden;
          background: #0b1120;
        }
        .fbp-pinned-media img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
          transition: transform 0.35s ease;
        }
        .fbp-pinned-media:hover img {
          transform: scale(1.03);
        }
        .fbp-pinned-scrim {
          position: absolute;
          inset: 0;
          background: linear-gradient(
            180deg,
            rgba(7, 10, 19, 0.18) 0%,
            rgba(7, 10, 19, 0.28) 42%,
            rgba(7, 10, 19, 0.9) 100%
          );
        }
        .fbp-pinned-badge {
          position: absolute;
          top: 12px;
          left: 12px;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 4px 10px;
          border-radius: 999px;
          background: rgba(10, 132, 255, 0.86);
          color: #ffffff;
          font-size: 11px;
          font-weight: 760;
          backdrop-filter: blur(8px);
          box-shadow: 0 4px 14px rgba(0, 0, 0, 0.32);
        }
        .fbp-pinned-overlay {
          position: absolute;
          left: 14px;
          right: 14px;
          bottom: 14px;
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 12px;
          flex-wrap: wrap;
        }
        .fbp-pinned-copy {
          min-width: 0;
          flex: 1 1 200px;
        }
        .fbp-pinned-copy h3 {
          margin: 0 0 3px;
          font-size: 18px;
          font-weight: 820;
          color: #ffffff;
          line-height: 1.2;
          text-shadow: 0 2px 10px rgba(0, 0, 0, 0.55);
        }
        .fbp-pinned-copy p {
          margin: 0;
          font-size: 12.5px;
          color: rgba(241, 245, 249, 0.85);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .fbp-pinned-actions {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          flex-shrink: 0;
        }

        .fbp-mood-card {
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          gap: 12px;
          padding: 16px;
          border-radius: 18px;
          border: 1px solid rgba(255, 255, 255, 0.12);
          background: linear-gradient(155deg, rgba(22, 30, 48, 0.78), rgba(11, 15, 26, 0.86));
          backdrop-filter: blur(18px);
        }
        .fbp-mood-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }
        .fbp-mood-eyebrow {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          font-size: 11.5px;
          font-weight: 760;
          letter-spacing: 0.03em;
          text-transform: uppercase;
          color: #7dd3fc;
        }
        .fbp-mood-head-actions {
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }
        .fbp-mood-icon-btn {
          width: 26px;
          height: 26px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.12);
          background: rgba(255, 255, 255, 0.06);
          color: rgba(241, 245, 249, 0.82);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
        }
        .fbp-mood-icon-btn:hover {
          background: rgba(255, 255, 255, 0.15);
          color: #ffffff;
        }
        .fbp-mood-body {
          display: flex;
          flex-direction: column;
          gap: 10px;
          flex: 1;
          justify-content: center;
        }
        .fbp-mood-kind-tag {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          align-self: flex-start;
          padding: 4px 10px;
          border-radius: 999px;
          background: rgba(100, 210, 255, 0.13);
          border: 1px solid rgba(100, 210, 255, 0.25);
          color: #e0f2fe;
          font-size: 11.5px;
          font-weight: 720;
        }
        .fbp-mood-text {
          margin: 0;
          font-size: 15px;
          font-weight: 680;
          line-height: 1.42;
          color: #f8fafc;
        }
        .fbp-mood-link {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          align-self: flex-start;
          font-size: 12px;
          font-weight: 680;
          color: #64d2ff;
          text-decoration: none;
        }
        .fbp-mood-link:hover {
          text-decoration: underline;
        }
        .fbp-mood-empty {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          justify-content: center;
          gap: 12px;
          flex: 1;
        }
        .fbp-mood-empty p {
          margin: 0;
          font-size: 13px;
          line-height: 1.45;
          color: rgba(226, 232, 240, 0.72);
        }
        .fbp-mood-form {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .fbp-mood-kinds {
          display: flex;
          gap: 6px;
          flex-wrap: wrap;
        }
        .fbp-mood-kind-pill {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 5px 10px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.05);
          color: rgba(226, 232, 240, 0.8);
          font-size: 11.5px;
          font-weight: 660;
          cursor: pointer;
        }
        .fbp-mood-kind-pill.active {
          border-color: rgba(56, 189, 248, 0.55);
          background: rgba(10, 132, 255, 0.28);
          color: #ffffff;
        }
        .fbp-mood-form input {
          width: 100%;
          box-sizing: border-box;
          padding: 8px 11px;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(2, 6, 23, 0.55);
          color: #ffffff;
          font-size: 12.5px;
          outline: none;
        }
        .fbp-mood-form input:focus {
          border-color: rgba(56, 189, 248, 0.6);
        }
        .fbp-mood-form-btns {
          display: flex;
          gap: 8px;
          align-items: center;
          flex-wrap: wrap;
        }
        .fbp-mood-pick-chip {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 4px 10px;
          border-radius: 999px;
          border: 1px solid rgba(56, 189, 248, 0.42);
          background: rgba(10, 132, 255, 0.18);
          color: #e0f2fe;
          font-size: 11px;
          font-weight: 720;
          cursor: pointer;
          transition: background 0.16s ease;
        }
        .fbp-mood-pick-chip:hover {
          background: rgba(10, 132, 255, 0.32);
        }
        .fbp-mood-empty-btns {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }
        .fbp-mood-content-row {
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .fbp-mood-thumb {
          width: 72px;
          height: 44px;
          border-radius: 10px;
          object-fit: cover;
          flex-shrink: 0;
          border: 1px solid rgba(255, 255, 255, 0.16);
        }
        .fbp-mood-link-row {
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .fbp-mood-play-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 6px 12px;
          border-radius: 999px;
          border: 0;
          background: linear-gradient(135deg, #0a84ff, #38bdf8);
          color: #ffffff;
          font-size: 11.5px;
          font-weight: 740;
          cursor: pointer;
          box-shadow: 0 4px 14px rgba(10, 132, 255, 0.32);
        }
        .fbp-mood-play-btn:hover {
          filter: brightness(1.08);
        }
        .fbp-mood-picker {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .fbp-mood-picker-top {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .fbp-mood-picker-top input {
          flex: 1;
          min-width: 0;
          padding: 7px 10px;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(2, 6, 23, 0.6);
          color: #ffffff;
          font-size: 12px;
          outline: none;
        }
        .fbp-mood-picker-top input:focus {
          border-color: rgba(56, 189, 248, 0.6);
        }
        .fbp-mood-picker-list {
          display: flex;
          flex-direction: column;
          gap: 6px;
          max-height: 175px;
          overflow-y: auto;
          padding-right: 2px;
        }
        .fbp-mood-picker-item {
          display: flex;
          align-items: center;
          gap: 9px;
          width: 100%;
          padding: 6px 8px;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.08);
          background: rgba(255, 255, 255, 0.04);
          color: #f8fafc;
          text-align: left;
          cursor: pointer;
          transition: background 0.14s ease, border-color 0.14s ease;
        }
        .fbp-mood-picker-item:hover {
          background: rgba(10, 132, 255, 0.22);
          border-color: rgba(56, 189, 248, 0.45);
        }
        .fbp-mood-picker-item img,
        .fbp-mood-picker-thumb-fallback {
          width: 48px;
          height: 30px;
          border-radius: 6px;
          object-fit: cover;
          flex-shrink: 0;
          background: rgba(15, 23, 42, 0.9);
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }
        .fbp-mood-picker-meta {
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 1px;
        }
        .fbp-mood-picker-meta strong {
          font-size: 12px;
          font-weight: 680;
          color: #ffffff;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .fbp-mood-picker-meta span {
          font-size: 10.5px;
          color: rgba(186, 230, 253, 0.78);
        }
        .fbp-mood-picker-empty {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          gap: 8px;
          font-size: 12px;
          color: rgba(226, 232, 240, 0.72);
        }

        .fbp-sig-top-actions {
          position: absolute;
          top: 9px;
          right: 9px;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          z-index: 3;
        }
        .fbp-sig-pin-btn {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 5px 8px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.22);
          background: rgba(7, 10, 19, 0.62);
          backdrop-filter: blur(8px);
          color: rgba(248, 250, 252, 0.86);
          font-size: 10.5px;
          font-weight: 720;
          cursor: pointer;
          transition: background 0.16s ease, border-color 0.16s ease, transform 0.16s ease;
        }
        .fbp-sig-del-btn {
          width: 26px;
          height: 26px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          padding: 0;
          border-radius: 999px;
          border: 1px solid rgba(248, 113, 113, 0.34);
          background: rgba(7, 10, 19, 0.68);
          backdrop-filter: blur(8px);
          color: #fca5a5;
          cursor: pointer;
          transition: background 0.16s ease, border-color 0.16s ease, transform 0.16s ease;
        }
        .fbp-sig-del-btn:hover {
          background: rgba(220, 38, 38, 0.85);
          border-color: rgba(252, 165, 165, 0.75);
          color: #ffffff;
          transform: translateY(-1px);
        }
        .fbp-sig-pin-btn:hover {
          background: rgba(10, 132, 255, 0.78);
          border-color: rgba(125, 211, 252, 0.7);
          color: #ffffff;
          transform: translateY(-1px);
        }
        .fbp-sig-pin-btn.is-pinned {
          background: rgba(10, 132, 255, 0.88);
          border-color: rgba(125, 211, 252, 0.75);
          color: #ffffff;
        }

        .fbp-show-older-wrap {
          display: flex;
          justify-content: center;
          margin-top: 10px;
        }
        .fbp-show-older-btn {
          width: 40px;
          height: 30px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          padding: 0;
          border-radius: 999px;
          border: 1px solid rgba(125, 211, 252, 0.34);
          background: linear-gradient(135deg, rgba(16, 28, 50, 0.8), rgba(10, 16, 30, 0.86));
          color: #e0f2fe;
          cursor: pointer;
          transition: background 0.16s ease, border-color 0.16s ease, transform 0.16s ease;
        }
        .fbp-show-older-btn:hover {
          background: rgba(10, 132, 255, 0.26);
          border-color: rgba(125, 211, 252, 0.62);
          transform: translateY(-1px);
        }
        .fbp-show-older-chev {
          transition: transform 0.2s ease;
        }
        .fbp-show-older-btn.is-expanded .fbp-show-older-chev {
          transform: rotate(180deg);
        }

        @media (max-width: 820px) {
          .fbp-featured-grid {
            grid-template-columns: minmax(0, 1fr);
          }
          .fbp-pinned-copy h3 {
            font-size: 16px;
          }
        }
      `}</style>
    </div>
  );
}

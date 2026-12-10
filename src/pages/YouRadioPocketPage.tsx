import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlarmClock,
  Car,
  Headphones,
  Mic,
  Moon,
  Pause,
  Play,
  Plus,
  Radio,
  Search,
  SkipBack,
  SkipForward,
  Star,
  Trash2,
  Tv,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X
} from 'lucide-react';
import { supabaseAnonKey, supabaseUrl } from '../lib/supabase';
import { speakPiperHostLine, stopPiperHostLine } from '../lib/audio/piperBrowserTts';
import { searchRadioBrowserStations } from '../lib/tv/youMusicStore';
import {
  CURATED_RADIO_STATIONS,
  OFFLINE_AMBIENT_PRESETS,
  OfflineAmbientAudioEngine,
  deleteOfflineCachedTrack,
  getOfflineCachedBlobUrl,
  listOfflineSavedTracks,
  loadFavoriteStationIds,
  loadRadioPocketAlarm,
  saveFavoriteStationIds,
  saveLocalFileToOfflineCache,
  saveRadioPocketAlarm,
  type OfflineAmbientPreset,
  type RadioPocketAlarmConfig,
  type RadioStationItem
} from '../lib/audio/radioPocketEngine';

type PocketTab = 'radios' | 'offline' | 'sleep';
type PlaybackSource =
  | { kind: 'station'; station: RadioStationItem }
  | { kind: 'ambient'; preset: OfflineAmbientPreset }
  | { kind: 'offline-file'; id: string; title: string };

export default function YouRadioPocketPage() {
  const navigate = useNavigate();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ambientEngineRef = useRef<OfflineAmbientAudioEngine | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const sleepTimerRef = useRef<number | null>(null);
  const sleepFadeRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeBlobUrlRef = useRef<string | null>(null);

  const [tab, setTab] = useState<PocketTab>('radios');
  const [genreFilter, setGenreFilter] = useState<string>('Todas');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<RadioStationItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadFavoriteStationIds());
  const [source, setSource] = useState<PlaybackSource>({
    kind: 'station',
    station: CURATED_RADIO_STATIONS[0]
  });
  const [isPlaying, setIsPlaying] = useState(false);
  const [statusNote, setStatusNote] = useState<string>('Listo · Pantalla apagada y Bluetooth activos');
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [volume, setVolume] = useState<number>(85);
  const [muted, setMuted] = useState<boolean>(false);

  // Modo Auto / Volante (botones gigantes)
  const [carMode, setCarMode] = useState(false);

  // Flash de Voz ATLAS (hora + titulares)
  const [flashBusy, setFlashBusy] = useState(false);
  const [flashText, setFlashText] = useState<string | null>(null);

  // Temporizador para dormir (minutos restantes)
  const [sleepMinutesLeft, setSleepMinutesLeft] = useState<number | null>(null);

  // Despertador de radio
  const [alarmCfg, setAlarmCfg] = useState<RadioPocketAlarmConfig>(() => loadRadioPocketAlarm());
  const lastAlarmFiredRef = useRef<string>('');

  // Archivos offline en Cache Storage
  const [offlineTracks, setOfflineTracks] = useState<
    Array<{ id: string; title: string; sizeMb: string }>
  >([]);

  const allKnownStations = useMemo(() => {
    const map = new Map<string, RadioStationItem>();
    for (const s of CURATED_RADIO_STATIONS) map.set(s.id, s);
    for (const s of searchResults) map.set(s.id, s);
    return Array.from(map.values());
  }, [searchResults]);

  const genres = useMemo(() => {
    const set = new Set<string>(['Todas', 'Favoritas', 'Argentina', 'Mundo']);
    for (const s of CURATED_RADIO_STATIONS) set.add(s.genre);
    return Array.from(set);
  }, []);

  const visibleStations = useMemo(() => {
    if (searchQuery.trim().length >= 2 && searchResults.length > 0) return searchResults;
    if (genreFilter === 'Todas') return CURATED_RADIO_STATIONS;
    if (genreFilter === 'Favoritas') {
      const favSet = new Set(favoriteIds);
      return allKnownStations.filter((s) => favSet.has(s.id));
    }
    if (genreFilter === 'Argentina' || genreFilter === 'Mundo') {
      return CURATED_RADIO_STATIONS.filter((s) => s.country === genreFilter);
    }
    return CURATED_RADIO_STATIONS.filter((s) => s.genre === genreFilter);
  }, [allKnownStations, favoriteIds, genreFilter, searchQuery, searchResults]);

  // Inicializar motor Web Audio offline y cargar pistas guardadas
  useEffect(() => {
    ambientEngineRef.current = new OfflineAmbientAudioEngine();
    void listOfflineSavedTracks().then(setOfflineTracks);
    return () => {
      ambientEngineRef.current?.stop();
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (sleepTimerRef.current) window.clearInterval(sleepTimerRef.current);
      if (sleepFadeRef.current) window.clearInterval(sleepFadeRef.current);
      if (activeBlobUrlRef.current) URL.revokeObjectURL(activeBlobUrlRef.current);
      stopPiperHostLine();
    };
  }, []);

  // Sincronizar volumen real en <audio> y motor offline
  useEffect(() => {
    const eff = muted ? 0 : Math.max(0, Math.min(1, volume / 100));
    if (audioRef.current) {
      audioRef.current.volume = eff;
    }
    ambientEngineRef.current?.setVolume(eff);
  }, [volume, muted]);

  const stopAllAudio = useCallback(() => {
    if (reconnectTimerRef.current) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
    }
    ambientEngineRef.current?.stop();
    setIsPlaying(false);
  }, []);

  const playStation = useCallback(
    async (station: RadioStationItem, attemptIdx = 0) => {
      ambientEngineRef.current?.stop();
      setSource({ kind: 'station', station });
      const urls = [station.streamUrl, ...(station.fallbackUrls || [])].filter(Boolean);
      const url = urls[attemptIdx] || station.streamUrl;
      const el = audioRef.current;
      if (!el) return;
      try {
        setStatusNote(`Sintonizando ${station.name}…`);
        el.src = url;
        el.load();
        await el.play();
        setIsPlaying(true);
        setStatusNote('EN VIVO · Pantalla apagada y Bluetooth OK');
      } catch {
        if (attemptIdx + 1 < urls.length) {
          void playStation(station, attemptIdx + 1);
          return;
        }
        setIsPlaying(false);
        setStatusNote('Señal temporalmente caída · Probá otra emisora o reintentá');
      }
    },
    []
  );

  const playAmbient = useCallback(
    (preset: OfflineAmbientPreset) => {
      if (audioRef.current) audioRef.current.pause();
      setSource({ kind: 'ambient', preset });
      const eff = muted ? 0 : Math.max(0.05, volume / 100);
      ambientEngineRef.current?.start(preset.id, eff);
      setIsPlaying(true);
      setStatusNote('100 % OFFLINE · 0 KB de datos (Modo Avión OK)');
    },
    [muted, volume]
  );

  const playOfflineTrack = useCallback(async (id: string, title: string) => {
    ambientEngineRef.current?.stop();
    const blobUrl = await getOfflineCachedBlobUrl(id);
    if (!blobUrl || !audioRef.current) {
      setStatusNote('No se pudo abrir el audio offline');
      return;
    }
    if (activeBlobUrlRef.current) URL.revokeObjectURL(activeBlobUrlRef.current);
    activeBlobUrlRef.current = blobUrl;
    setSource({ kind: 'offline-file', id, title });
    audioRef.current.src = blobUrl;
    audioRef.current.load();
    try {
      await audioRef.current.play();
      setIsPlaying(true);
      setStatusNote('100 % OFFLINE · Reproduciendo desde tu dispositivo');
    } catch {
      setIsPlaying(false);
      setStatusNote('Tocá Play para iniciar el audio offline');
    }
  }, []);

  const togglePlayPause = useCallback(() => {
    if (isPlaying) {
      stopAllAudio();
      setStatusNote('En pausa');
      return;
    }
    if (source.kind === 'station') {
      void playStation(source.station);
    } else if (source.kind === 'ambient') {
      playAmbient(source.preset);
    } else {
      void playOfflineTrack(source.id, source.title);
    }
  }, [isPlaying, playAmbient, playOfflineTrack, playStation, source, stopAllAudio]);

  const stepStation = useCallback(
    (dir: -1 | 1) => {
      if (source.kind === 'ambient') {
        const idx = OFFLINE_AMBIENT_PRESETS.findIndex((p) => p.id === source.preset.id);
        const nextIdx =
          (idx + dir + OFFLINE_AMBIENT_PRESETS.length) % OFFLINE_AMBIENT_PRESETS.length;
        playAmbient(OFFLINE_AMBIENT_PRESETS[nextIdx]);
        return;
      }
      const list = visibleStations.length > 0 ? visibleStations : CURATED_RADIO_STATIONS;
      const curId = source.kind === 'station' ? source.station.id : '';
      const idx = Math.max(0, list.findIndex((s) => s.id === curId));
      const next = list[(idx + dir + list.length) % list.length];
      if (next) void playStation(next);
    },
    [playAmbient, playStation, source, visibleStations]
  );

  // Reconexión inteligente en ruta (cuando vuelve el 4G/Wi-Fi o si se corta el stream)
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if (source.kind === 'station' && isPlaying) {
        setStatusNote('Señal recuperada · Reconectando emisora…');
        void playStation(source.station);
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
      if (source.kind === 'station') {
        setStatusNote('Sin señal de red · Esperando reconexión o usá Modo Offline');
      }
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [isPlaying, playStation, source]);

  // MediaSession API: pantalla apagada, auriculares Bluetooth y botones del volante
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const title =
      source.kind === 'station'
        ? source.station.name
        : source.kind === 'ambient'
          ? `${source.preset.emoji} ${source.preset.name}`
          : source.title;
    const artist =
      source.kind === 'station'
        ? `${source.station.genre} · YOUAPP Radio`
        : 'YOUAPP Audio Offline 24/7';
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title,
        artist,
        album: 'YOUAPP Radio de Bolsillo'
      });
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', () => togglePlayPause());
      navigator.mediaSession.setActionHandler('pause', () => togglePlayPause());
      navigator.mediaSession.setActionHandler('previoustrack', () => stepStation(-1));
      navigator.mediaSession.setActionHandler('nexttrack', () => stepStation(1));
    } catch {
      // ignore unsupported handlers
    }
  }, [isPlaying, source, stepStation, togglePlayPause]);

  // Despertador de radio (revisa cada 20s si coincide HH:MM)
  useEffect(() => {
    if (!alarmCfg.enabled) return;
    const id = window.setInterval(() => {
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const stamp = `${now.toDateString()}-${hh}:${mm}`;
      if (`${hh}:${mm}` === alarmCfg.time && lastAlarmFiredRef.current !== stamp) {
        lastAlarmFiredRef.current = stamp;
        const st =
          allKnownStations.find((s) => s.id === alarmCfg.stationId) || CURATED_RADIO_STATIONS[0];
        setMuted(false);
        setVolume(85);
        void playStation(st);
        setStatusNote(`⏰ Despertador activado · ${st.name}`);
      }
    }, 20000);
    return () => window.clearInterval(id);
  }, [alarmCfg, allKnownStations, playStation]);

  // Temporizador para dormir con fade-out suave
  const startSleepTimer = useCallback(
    (minutes: number | null) => {
      if (sleepTimerRef.current) {
        window.clearInterval(sleepTimerRef.current);
        sleepTimerRef.current = null;
      }
      if (sleepFadeRef.current) {
        window.clearInterval(sleepFadeRef.current);
        sleepFadeRef.current = null;
      }
      if (!minutes) {
        setSleepMinutesLeft(null);
        return;
      }
      const endTs = Date.now() + minutes * 60 * 1000;
      setSleepMinutesLeft(minutes);
      sleepTimerRef.current = window.setInterval(() => {
        const remMs = endTs - Date.now();
        if (remMs <= 15000 && remMs > 0) {
          // Fade-out suave en los últimos 15 s
          const ratio = Math.max(0.05, remMs / 15000);
          const targetVol = (volume / 100) * ratio;
          if (audioRef.current) audioRef.current.volume = targetVol;
          ambientEngineRef.current?.setVolume(targetVol);
        }
        if (remMs <= 0) {
          if (sleepTimerRef.current) window.clearInterval(sleepTimerRef.current);
          sleepTimerRef.current = null;
          setSleepMinutesLeft(null);
          stopAllAudio();
          setStatusNote('🌙 Temporizador completado · Buenas noches');
        } else {
          setSleepMinutesLeft(Math.ceil(remMs / 60000));
        }
      }, 2000);
    },
    [stopAllAudio, volume]
  );

  // Flash de Voz ATLAS en 1 toque (hora + 3 titulares reales del día, 0 IA)
  const triggerVoiceFlash = useCallback(async () => {
    if (flashBusy) {
      stopPiperHostLine();
      setFlashBusy(false);
      setFlashText(null);
      return;
    }
    setFlashBusy(true);
    const prevVol = volume;
    // Ducking suave de la radio mientras habla ATLAS
    if (audioRef.current) audioRef.current.volume = Math.min(0.18, (prevVol / 100) * 0.22);
    ambientEngineRef.current?.setVolume(Math.min(0.15, (prevVol / 100) * 0.2));

    const now = new Date();
    const hh = now.getHours();
    const mm = String(now.getMinutes()).padStart(2, '0');
    const greeting = hh < 12 ? 'Buen día' : hh < 20 ? 'Buenas tardes' : 'Buenas noches';
    let headlines: string[] = [];
    try {
      const base = String(supabaseUrl || '').trim().replace(/\/+$/, '');
      if (base && isOnline) {
        const r = await fetch(`${base}/functions/v1/lecturas-rss?category=portada&limit=3`, {
          headers: supabaseAnonKey ? { apikey: supabaseAnonKey } : undefined,
          signal: AbortSignal.timeout(4500)
        });
        if (r.ok) {
          const j = await r.json().catch(() => null);
          const items = Array.isArray(j?.items) ? j.items : Array.isArray(j) ? j : [];
          headlines = items
            .slice(0, 3)
            .map((it: any) => String(it?.title || '').trim())
            .filter((t: string) => t.length > 8);
        }
      }
    } catch {
      // offline fallback: only announce time
    }

    const spoken =
      headlines.length > 0
        ? `${greeting}. Son las ${hh} y ${mm}. Tres titulares de hoy: ${headlines.join('. ')}. Seguimos con tu radio.`
        : `${greeting}. Son las ${hh} y ${mm}. Seguimos acompañándote en modo bolsillo.`;

    setFlashText(spoken);
    try {
      await speakPiperHostLine(spoken, true);
    } finally {
      if (audioRef.current && !muted) audioRef.current.volume = prevVol / 100;
      if (!muted) ambientEngineRef.current?.setVolume(prevVol / 100);
      setFlashBusy(false);
    }
  }, [flashBusy, isOnline, muted, volume]);

  const handleRadioSearch = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      return;
    }
    setIsSearching(true);
    try {
      const hits = await searchRadioBrowserStations(q, 18);
      const mapped: RadioStationItem[] = (Array.isArray(hits) ? hits : [])
        .filter((h: any) => h?.streamUrl || h?.url_resolved || h?.url)
        .map((h: any, i: number) => ({
          id: `rb-${h.id || i}-${String(h.title || h.name || '').slice(0, 12)}`,
          name: String(h.title || h.name || 'Emisora FM').trim(),
          subtitle: `${String(h.artist || h.country || 'Radio en vivo')} · ${String(h.tags || 'FM').split(',')[0]}`,
          country: String(h.country || 'Mundo'),
          genre: 'En vivo',
          streamUrl: String(h.streamUrl || h.url_resolved || h.url)
        }));
      setSearchResults(mapped);
    } finally {
      setIsSearching(false);
    }
  }, [searchQuery]);

  const toggleFavorite = useCallback((stationId: string) => {
    setFavoriteIds((prev) => {
      const next = prev.includes(stationId)
        ? prev.filter((id) => id !== stationId)
        : [stationId, ...prev];
      saveFavoriteStationIds(next);
      return next;
    });
  }, []);

  const handleUploadOfflineFile = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const saved = await saveLocalFileToOfflineCache(file);
    if (saved) {
      const nextList = await listOfflineSavedTracks();
      setOfflineTracks(nextList);
      setStatusNote(`Guardado offline: ${saved.title}`);
    }
    e.target.value = '';
  }, []);

  const currentTitle =
    source.kind === 'station'
      ? source.station.name
      : source.kind === 'ambient'
        ? `${source.preset.emoji} ${source.preset.name}`
        : source.title;
  const currentSubtitle =
    source.kind === 'station'
      ? source.station.subtitle
      : source.kind === 'ambient'
        ? source.preset.subtitle
        : 'Audio guardado en tu teléfono · 100 % Offline';

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'radial-gradient(circle at 20% 0%, #151c2c 0%, #090b10 58%, #050608 100%)',
        color: '#f8fafc',
        padding: '16px 14px 96px',
        fontFamily: 'system-ui, -apple-system, sans-serif'
      }}
    >
      {/* Elemento <audio> nativo invisible: pantalla apagada, Bluetooth y reconexión en ruta */}
      <audio
        ref={audioRef}
        playsInline
        preload="none"
        onStalled={() => {
          if (source.kind === 'station' && isPlaying && navigator.onLine) {
            setStatusNote('Microcorte de señal · Reconectando…');
            reconnectTimerRef.current = window.setTimeout(() => {
              void playStation(source.station);
            }, 2500);
          }
        }}
        onError={() => {
          if (source.kind === 'station' && isPlaying && navigator.onLine) {
            reconnectTimerRef.current = window.setTimeout(() => {
              void playStation(source.station);
            }, 3500);
          }
        }}
        onEnded={() => {
          if (source.kind === 'offline-file' && offlineTracks.length > 1) {
            const idx = offlineTracks.findIndex((t) => t.id === source.id);
            const next = offlineTracks[(idx + 1) % offlineTracks.length];
            if (next) void playOfflineTrack(next.id, next.title);
          }
        }}
      />

      <div style={{ maxWidth: 820, margin: '0 auto' }}>
        {/* Cabecera limpia */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            marginBottom: 14,
            flexWrap: 'wrap'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 12,
                background: 'linear-gradient(135deg, rgba(251,191,36,0.22), rgba(16,185,129,0.2))',
                border: '1px solid rgba(251,191,36,0.45)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <Radio size={20} color="#fbbf24" />
            </div>
            <div>
              <h1 style={{ margin: 0, fontSize: 19, fontWeight: 800, letterSpacing: '-0.01em' }}>
                YOUAPP Radio · Audio de Bolsillo
              </h1>
              <div style={{ fontSize: 12, color: '#94a3b8', display: 'flex', alignItems: 'center', gap: 6 }}>
                {isOnline ? <Wifi size={12} color="#34d399" /> : <WifiOff size={12} color="#f59e0b" />}
                <span>
                  {isOnline
                    ? 'FM/AM en vivo · Pantalla apagada · Auto y Caminata'
                    : 'Sin señal · Modo Offline 100 % disponible'}
                </span>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              onClick={() => setCarMode(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                height: 36,
                padding: '0 14px',
                borderRadius: 999,
                border: '1px solid rgba(251, 191, 36, 0.55)',
                background: 'rgba(251, 191, 36, 0.16)',
                color: '#fde68a',
                fontSize: 12.5,
                fontWeight: 800,
                cursor: 'pointer'
              }}
            >
              <Car size={15} />
              <span>Modo Auto</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/misenal1')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                height: 36,
                padding: '0 12px',
                borderRadius: 999,
                border: '1px solid rgba(255,255,255,0.16)',
                background: 'rgba(255,255,255,0.06)',
                color: '#cbd5e1',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              <Tv size={14} />
              <span>Mi Señal</span>
            </button>
          </div>
        </div>

        {/* REPRODUCTOR PRINCIPAL DE BOLSILLO */}
        <div
          style={{
            borderRadius: 22,
            padding: '18px 18px 16px',
            background:
              'linear-gradient(145deg, rgba(30,41,59,0.78) 0%, rgba(15,23,42,0.92) 100%)',
            border: '1px solid rgba(255,255,255,0.12)',
            boxShadow: '0 18px 36px rgba(0,0,0,0.45)',
            marginBottom: 16
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <span
              style={{
                fontSize: 11,
                fontWeight: 800,
                letterSpacing: '0.08em',
                color: source.kind === 'station' ? '#34d399' : '#fbbf24',
                textTransform: 'uppercase'
              }}
            >
              {statusNote}
            </span>
            {sleepMinutesLeft !== null && (
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  color: '#c4b5fd',
                  background: 'rgba(139,92,246,0.2)',
                  padding: '2px 8px',
                  borderRadius: 999
                }}
              >
                🌙 {sleepMinutesLeft} min
              </span>
            )}
          </div>

          <div style={{ marginTop: 10, marginBottom: 14 }}>
            <div style={{ fontSize: 22, fontWeight: 800, color: '#fff', lineHeight: 1.2 }}>
              {currentTitle}
            </div>
            <div style={{ fontSize: 13, color: '#94a3b8', marginTop: 3 }}>{currentSubtitle}</div>
          </div>

          {/* Controles grandes de bolsillo */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                type="button"
                onClick={() => stepStation(-1)}
                aria-label="Anterior"
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: '50%',
                  border: '1px solid rgba(255,255,255,0.18)',
                  background: 'rgba(255,255,255,0.08)',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer'
                }}
              >
                <SkipBack size={20} />
              </button>

              <button
                type="button"
                onClick={togglePlayPause}
                aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
                style={{
                  width: 58,
                  height: 58,
                  borderRadius: '50%',
                  border: 'none',
                  background: 'linear-gradient(135deg, #fbbf24, #f59e0b)',
                  color: '#0b0e14',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  boxShadow: '0 8px 22px rgba(245,158,11,0.4)'
                }}
              >
                {isPlaying ? <Pause size={26} /> : <Play size={26} style={{ marginLeft: 3 }} />}
              </button>

              <button
                type="button"
                onClick={() => stepStation(1)}
                aria-label="Siguiente"
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: '50%',
                  border: '1px solid rgba(255,255,255,0.18)',
                  background: 'rgba(255,255,255,0.08)',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer'
                }}
              >
                <SkipForward size={20} />
              </button>
            </div>

            {/* Flash de Voz + Volumen */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => void triggerVoiceFlash()}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  height: 38,
                  padding: '0 13px',
                  borderRadius: 999,
                  border: flashBusy
                    ? '1px solid rgba(56,189,248,0.75)'
                    : '1px solid rgba(56,189,248,0.38)',
                  background: flashBusy ? 'rgba(56,189,248,0.28)' : 'rgba(56,189,248,0.12)',
                  color: '#bae6fd',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                <Mic size={14} />
                <span>{flashBusy ? 'Hablando…' : 'Flash Hora + Noticias'}</span>
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  aria-label="Silenciar"
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#cbd5e1',
                    cursor: 'pointer',
                    padding: 4
                  }}
                >
                  {muted || volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={muted ? 0 : volume}
                  onChange={(e) => {
                    setMuted(false);
                    setVolume(Number(e.target.value));
                  }}
                  style={{ width: 88, accentColor: '#fbbf24' }}
                />
              </div>
            </div>
          </div>

          {flashText && (
            <div
              style={{
                marginTop: 12,
                padding: '9px 12px',
                borderRadius: 12,
                background: 'rgba(14, 165, 233, 0.14)',
                border: '1px solid rgba(56, 189, 248, 0.3)',
                fontSize: 12.5,
                color: '#e0f2fe',
                lineHeight: 1.45
              }}
            >
              🎙️ {flashText}
            </div>
          )}
        </div>

        {/* PESTAÑAS DE BOLSILLO */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
          {[
            { id: 'radios' as const, label: 'Radios FM/AM', icon: Radio },
            { id: 'offline' as const, label: 'Modo Offline 24/7', icon: Headphones },
            { id: 'sleep' as const, label: 'Dormir y Despertador', icon: AlarmClock }
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  height: 38,
                  padding: '0 15px',
                  borderRadius: 999,
                  border: active
                    ? '1px solid rgba(251,191,36,0.65)'
                    : '1px solid rgba(255,255,255,0.14)',
                  background: active ? 'rgba(251,191,36,0.18)' : 'rgba(255,255,255,0.05)',
                  color: active ? '#fde68a' : '#cbd5e1',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                <Icon size={15} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: RADIOS FM/AM EN VIVO */}
        {tab === 'radios' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <form onSubmit={handleRadioSearch} style={{ display: 'flex', gap: 8 }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <Search
                  size={15}
                  color="#94a3b8"
                  style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }}
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    if (!e.target.value.trim()) setSearchResults([]);
                  }}
                  placeholder="Buscar cualquier radio del mundo (ej. Córdoba, Tango, Jazz, España…)"
                  style={{
                    width: '100%',
                    height: 40,
                    paddingLeft: 36,
                    paddingRight: 12,
                    borderRadius: 12,
                    border: '1px solid rgba(255,255,255,0.15)',
                    background: 'rgba(15,23,42,0.8)',
                    color: '#fff',
                    fontSize: 13
                  }}
                />
              </div>
              <button
                type="submit"
                disabled={isSearching}
                style={{
                  height: 40,
                  padding: '0 16px',
                  borderRadius: 12,
                  border: 'none',
                  background: '#fbbf24',
                  color: '#090b10',
                  fontWeight: 800,
                  fontSize: 13,
                  cursor: 'pointer'
                }}
              >
                {isSearching ? 'Buscando…' : 'Buscar'}
              </button>
            </form>

            {/* Chips de género / país */}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {genres.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSearchResults([]);
                    setGenreFilter(g);
                  }}
                  style={{
                    height: 30,
                    padding: '0 11px',
                    borderRadius: 999,
                    border:
                      genreFilter === g
                        ? '1px solid rgba(52,211,153,0.65)'
                        : '1px solid rgba(255,255,255,0.12)',
                    background:
                      genreFilter === g ? 'rgba(52,211,153,0.18)' : 'rgba(255,255,255,0.04)',
                    color: genreFilter === g ? '#a7f3d0' : '#94a3b8',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  {g === 'Favoritas' ? '★ Favoritas' : g}
                </button>
              ))}
            </div>

            {/* Grilla de emisoras */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
                gap: 10
              }}
            >
              {visibleStations.map((st) => {
                const isActive = source.kind === 'station' && source.station.id === st.id;
                const isFav = favoriteIds.includes(st.id);
                return (
                  <div
                    key={st.id}
                    onClick={() => void playStation(st)}
                    style={{
                      padding: '12px 13px',
                      borderRadius: 14,
                      cursor: 'pointer',
                      border: isActive
                        ? '1px solid rgba(251,191,36,0.65)'
                        : '1px solid rgba(255,255,255,0.1)',
                      background: isActive
                        ? 'rgba(251,191,36,0.12)'
                        : 'rgba(15,23,42,0.65)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 14,
                          fontWeight: 800,
                          color: isActive ? '#fde68a' : '#f8fafc',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}
                      >
                        {st.name}
                      </div>
                      <div
                        style={{
                          fontSize: 11.5,
                          color: '#94a3b8',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          marginTop: 2
                        }}
                      >
                        {st.subtitle}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFavorite(st.id);
                      }}
                      title={isFav ? 'Quitar de favoritas' : 'Fijar en favoritas'}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        padding: 6,
                        cursor: 'pointer',
                        flexShrink: 0
                      }}
                    >
                      <Star
                        size={17}
                        color={isFav ? '#fbbf24' : '#64748b'}
                        fill={isFav ? '#fbbf24' : 'none'}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: MODO OFFLINE 24/7 (0 KB DE DATOS + BÓVEDA MP3 DEL TELÉFONO) */}
        {tab === 'offline' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <h2 style={{ margin: '0 0 8px', fontSize: 15, fontWeight: 800, color: '#fde68a' }}>
                Sonidos 100 % Offline (Modo Avión / Ruta · 0 KB de datos)
              </h2>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                  gap: 10
                }}
              >
                {OFFLINE_AMBIENT_PRESETS.map((preset) => {
                  const isActive = source.kind === 'ambient' && source.preset.id === preset.id && isPlaying;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => playAmbient(preset)}
                      style={{
                        textAlign: 'left',
                        padding: '13px 14px',
                        borderRadius: 14,
                        border: isActive
                          ? `1px solid ${preset.accent}`
                          : '1px solid rgba(255,255,255,0.1)',
                        background: isActive ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.68)',
                        color: '#fff',
                        cursor: 'pointer'
                      }}
                    >
                      <div style={{ fontSize: 16, fontWeight: 800 }}>
                        {preset.emoji} {preset.name}
                      </div>
                      <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 4 }}>
                        {preset.subtitle}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bóveda de archivos MP3/M4A guardados offline en el teléfono */}
            <div
              style={{
                padding: 15,
                borderRadius: 16,
                background: 'rgba(15,23,42,0.72)',
                border: '1px solid rgba(255,255,255,0.1)'
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  marginBottom: 10,
                  flexWrap: 'wrap'
                }}
              >
                <div>
                  <div style={{ fontSize: 15, fontWeight: 800 }}>
                    Tu Bóveda Offline (MP3 / Podcasts / Audiolibros)
                  </div>
                  <div style={{ fontSize: 12, color: '#94a3b8' }}>
                    Guardá audios de tu celular para escucharlos sin señal en ruta o avión.
                  </div>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*"
                  style={{ display: 'none' }}
                  onChange={handleUploadOfflineFile}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    height: 36,
                    padding: '0 14px',
                    borderRadius: 999,
                    border: '1px solid rgba(52,211,153,0.55)',
                    background: 'rgba(52,211,153,0.16)',
                    color: '#a7f3d0',
                    fontSize: 12,
                    fontWeight: 800,
                    cursor: 'pointer'
                  }}
                >
                  <Plus size={15} />
                  <span>Guardar audio offline</span>
                </button>
              </div>

              {offlineTracks.length === 0 ? (
                <div style={{ fontSize: 12.5, color: '#64748b', padding: '10px 0' }}>
                  Todavía no guardaste audios locales. Tocá «Guardar audio offline» para sumar MP3 o podcasts.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {offlineTracks.map((tr) => (
                    <div
                      key={tr.id}
                      onClick={() => void playOfflineTrack(tr.id, tr.title)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '10px 12px',
                        borderRadius: 11,
                        background: 'rgba(255,255,255,0.05)',
                        cursor: 'pointer'
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 700 }}>{tr.title}</div>
                        <div style={{ fontSize: 11, color: '#94a3b8' }}>{tr.sizeMb}</div>
                      </div>
                      <button
                        type="button"
                        onClick={async (e) => {
                          e.stopPropagation();
                          await deleteOfflineCachedTrack(tr.id);
                          setOfflineTracks(await listOfflineSavedTracks());
                        }}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: '#f87171',
                          cursor: 'pointer',
                          padding: 6
                        }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: DORMIR Y DESPERTADOR DE RADIO */}
        {tab === 'sleep' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 14 }}>
            {/* Temporizador para dormir */}
            <div
              style={{
                padding: 16,
                borderRadius: 16,
                background: 'rgba(15,23,42,0.75)',
                border: '1px solid rgba(139,92,246,0.3)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <Moon size={18} color="#c4b5fd" />
                <span style={{ fontSize: 15, fontWeight: 800 }}>Temporizador para Dormir</span>
              </div>
              <p style={{ margin: '0 0 12px', fontSize: 12.5, color: '#94a3b8' }}>
                Baja el volumen de a poco (fade-out suave) y apaga el audio solo.
              </p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {[15, 30, 45, 60].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => startSleepTimer(m)}
                    style={{
                      height: 36,
                      padding: '0 14px',
                      borderRadius: 10,
                      border: '1px solid rgba(196,181,253,0.4)',
                      background: 'rgba(139,92,246,0.16)',
                      color: '#ede9fe',
                      fontWeight: 700,
                      fontSize: 13,
                      cursor: 'pointer'
                    }}
                  >
                    {m} min
                  </button>
                ))}
                {sleepMinutesLeft !== null && (
                  <button
                    type="button"
                    onClick={() => startSleepTimer(null)}
                    style={{
                      height: 36,
                      padding: '0 14px',
                      borderRadius: 10,
                      border: '1px solid rgba(248,113,113,0.45)',
                      background: 'rgba(239,68,68,0.14)',
                      color: '#fecaca',
                      fontWeight: 700,
                      fontSize: 12.5,
                      cursor: 'pointer'
                    }}
                  >
                    Cancelar ({sleepMinutesLeft}m)
                  </button>
                )}
              </div>
            </div>

            {/* Despertador de radio */}
            <div
              style={{
                padding: 16,
                borderRadius: 16,
                background: 'rgba(15,23,42,0.75)',
                border: '1px solid rgba(251,191,36,0.3)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <AlarmClock size={18} color="#fbbf24" />
                <span style={{ fontSize: 15, fontWeight: 800 }}>Despertador con Radio</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <input
                    type="time"
                    value={alarmCfg.time}
                    onChange={(e) => {
                      const next = { ...alarmCfg, time: e.target.value };
                      setAlarmCfg(next);
                      saveRadioPocketAlarm(next);
                    }}
                    style={{
                      height: 38,
                      padding: '0 10px',
                      borderRadius: 10,
                      border: '1px solid rgba(255,255,255,0.18)',
                      background: '#0b0f19',
                      color: '#fff',
                      fontSize: 15,
                      fontWeight: 700
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...alarmCfg, enabled: !alarmCfg.enabled };
                      setAlarmCfg(next);
                      saveRadioPocketAlarm(next);
                    }}
                    style={{
                      height: 38,
                      padding: '0 14px',
                      borderRadius: 10,
                      border: 'none',
                      background: alarmCfg.enabled ? '#34d399' : 'rgba(255,255,255,0.12)',
                      color: alarmCfg.enabled ? '#052e16' : '#e2e8f0',
                      fontWeight: 800,
                      fontSize: 13,
                      cursor: 'pointer'
                    }}
                  >
                    {alarmCfg.enabled ? 'Activado' : 'Activar'}
                  </button>
                </div>

                <select
                  value={alarmCfg.stationId}
                  onChange={(e) => {
                    const st = CURATED_RADIO_STATIONS.find((s) => s.id === e.target.value);
                    const next = {
                      ...alarmCfg,
                      stationId: e.target.value,
                      stationName: st?.name || alarmCfg.stationName
                    };
                    setAlarmCfg(next);
                    saveRadioPocketAlarm(next);
                  }}
                  style={{
                    height: 38,
                    padding: '0 10px',
                    borderRadius: 10,
                    border: '1px solid rgba(255,255,255,0.18)',
                    background: '#0b0f19',
                    color: '#fff',
                    fontSize: 13
                  }}
                >
                  {CURATED_RADIO_STATIONS.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name} ({st.genre})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* OVERLAY MODO AUTO / VOLANTE (3 BOTONES GIGANTES · ALTO CONTRASTE NOCTURNO) */}
      {carMode && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: '#04060a',
            color: '#fff',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            padding: '22px 18px 28px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#fbbf24', fontWeight: 800 }}>
              <Car size={22} />
              <span style={{ fontSize: 16 }}>MODO AUTO · YOUAPP RADIO</span>
            </div>
            <button
              type="button"
              onClick={() => setCarMode(false)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                height: 44,
                padding: '0 16px',
                borderRadius: 999,
                border: '1px solid rgba(255,255,255,0.28)',
                background: 'rgba(255,255,255,0.08)',
                color: '#fff',
                fontSize: 14,
                fontWeight: 800,
                cursor: 'pointer'
              }}
            >
              <X size={18} />
              <span>Salir</span>
            </button>
          </div>

          <div style={{ textAlign: 'center', padding: '0 10px' }}>
            <div style={{ fontSize: 14, color: '#34d399', fontWeight: 800, letterSpacing: '0.1em' }}>
              {statusNote.toUpperCase()}
            </div>
            <div style={{ fontSize: 32, fontWeight: 900, marginTop: 10, lineHeight: 1.15 }}>
              {currentTitle}
            </div>
            <div style={{ fontSize: 16, color: '#94a3b8', marginTop: 6 }}>{currentSubtitle}</div>
          </div>

          {/* 3 BOTONES GIGANTES PARA TOCAR SIN MIRAR */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1.3fr 1fr',
              gap: 14,
              maxWidth: 640,
              width: '100%',
              margin: '0 auto'
            }}
          >
            <button
              type="button"
              onClick={() => stepStation(-1)}
              style={{
                height: 112,
                borderRadius: 24,
                border: '2px solid rgba(255,255,255,0.2)',
                background: '#111827',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
            >
              <SkipBack size={42} />
            </button>
            <button
              type="button"
              onClick={togglePlayPause}
              style={{
                height: 112,
                borderRadius: 24,
                border: 'none',
                background: 'linear-gradient(135deg, #fbbf24, #f59e0b)',
                color: '#090b10',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
            >
              {isPlaying ? <Pause size={48} /> : <Play size={48} style={{ marginLeft: 5 }} />}
            </button>
            <button
              type="button"
              onClick={() => stepStation(1)}
              style={{
                height: 112,
                borderRadius: 24,
                border: '2px solid rgba(255,255,255,0.2)',
                background: '#111827',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
            >
              <SkipForward size={42} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => void triggerVoiceFlash()}
            style={{
              height: 64,
              maxWidth: 640,
              width: '100%',
              margin: '0 auto',
              borderRadius: 20,
              border: '2px solid rgba(56,189,248,0.55)',
              background: 'rgba(14,165,233,0.18)',
              color: '#e0f2fe',
              fontSize: 18,
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
              cursor: 'pointer'
            }}
          >
            <Mic size={22} />
            <span>{flashBusy ? 'Detener Flash de Voz' : 'Flash de Voz: Hora + Noticias'}</span>
          </button>
        </div>
      )}
    </div>
  );
}

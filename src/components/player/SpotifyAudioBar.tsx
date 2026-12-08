import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  FolderOpen,
  Headphones,
  Loader2,
  Pause,
  Play,
  Radio,
  Search,
  SkipBack,
  SkipForward,
  Sliders,
  Trash2,
  Volume2,
  WifiOff,
  X
} from 'lucide-react';
import {
  downloadAudioTrackOffline,
  getOfflineAudioPlayableUrl,
  isLegalOfflineAudioUrl,
  listOfflineAudioTracks,
  removeOfflineAudioTrack,
  type OfflineAudioTrack
} from '../../lib/offline/offlineStorage';
import {
  getSpotifyAudioState,
  nextSpotifyAudioStation,
  playDirectAudioStation,
  playOfflineLocalFiles,
  playSpotifyAudioMood,
  prevSpotifyAudioStation,
  searchDirectAudioStations,
  setSpotifyAudioVolume,
  SPOTIFY_AUDIO_MOODS,
  stopSpotifyAudio,
  subscribeSpotifyAudio,
  toggleSpotifyAudioPlay,
  type DirectAudioStation,
  type SpotifyAudioState
} from '../../lib/audio/atlasSpotifyAudioEngine';
import {
  EQ_BAND_FREQS,
  EQ_PRESETS,
  getEqualizerState,
  setEqualizerBand,
  setEqualizerPreset,
  subscribeEqualizer,
  type EqualizerState
} from '../../lib/audio/atlasAudioEqualizer';

const OPEN_DRAWER_EVENT = 'youapp:open-spotify-audio-drawer';

export function openSpotifyAudioDrawer(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(OPEN_DRAWER_EVENT));
  }
}

export const SpotifyAudioBar: React.FC = () => {
  const [audioState, setAudioState] = useState<SpotifyAudioState>(() => getSpotifyAudioState());
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<DirectAudioStation[]>([]);
  const [searching, setSearching] = useState(false);
  const [eqOpen, setEqOpen] = useState(false);
  const [eqState, setEqState] = useState<EqualizerState>(() => getEqualizerState());
  const [offlineTracks, setOfflineTracks] = useState<OfflineAudioTrack[]>([]);
  const [showOfflineOnly, setShowOfflineOnly] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [offlineNotice, setOfflineNotice] = useState<string | null>(null);
  const offlineFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const unsub = subscribeSpotifyAudio(setAudioState);
    const unsubEq = subscribeEqualizer(setEqState);
    const onOpen = () => {
      setDrawerOpen(true);
      void listOfflineAudioTracks().then(setOfflineTracks);
    };
    window.addEventListener(OPEN_DRAWER_EVENT, onOpen);
    void listOfflineAudioTracks().then(setOfflineTracks);
    return () => {
      unsub();
      unsubEq();
      window.removeEventListener(OPEN_DRAWER_EVENT, onOpen);
    };
  }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setSearching(true);
    try {
      const res = await searchDirectAudioStations(q);
      setSearchResults(res);
    } finally {
      setSearching(false);
    }
  };

  const offlineAsStations: DirectAudioStation[] = offlineTracks.map((t) => ({
    id: t.id,
    name: t.name,
    streamUrl: t.streamUrl,
    genre: t.artist || 'Guardado Offline',
    country: t.country || 'Offline',
    bitrate: 0,
    favicon: t.favicon
  }));

  const activeList = showOfflineOnly
    ? offlineAsStations
    : searchResults.length > 0
      ? searchResults
      : audioState.queue;

  const handlePlayStationSmart = async (st: DirectAudioStation) => {
    // Si existe en Cache API offline, reproducirlo directo desde caché local (funciona en modo avión)
    const cachedBlobUrl = await getOfflineAudioPlayableUrl(st.streamUrl);
    if (cachedBlobUrl) {
      await playDirectAudioStation({ ...st, streamUrl: cachedBlobUrl }, activeList);
      return;
    }
    await playDirectAudioStation(st, activeList);
  };

  const handleDownloadOffline = async (e: React.MouseEvent, st: DirectAudioStation) => {
    e.stopPropagation();
    if (downloadingId) return;
    setDownloadingId(st.id);
    setOfflineNotice(null);
    const res = await downloadAudioTrackOffline({
      id: st.id,
      name: st.name,
      artist: st.genre,
      streamUrl: st.streamUrl,
      favicon: st.favicon,
      country: st.country
    });
    setDownloadingId(null);
    if (res.ok) {
      const updated = await listOfflineAudioTracks();
      setOfflineTracks(updated);
      setOfflineNotice(`✓ "${st.name}" guardado para escuchar sin internet.`);
    } else {
      setOfflineNotice(res.error || 'No se pudo guardar offline.');
    }
  };

  const handleRemoveOffline = async (e: React.MouseEvent, st: DirectAudioStation) => {
    e.stopPropagation();
    const updated = await removeOfflineAudioTrack(st.id, st.streamUrl);
    setOfflineTracks(updated);
    setOfflineNotice(`Eliminado de descargas offline.`);
  };

  if (!audioState.current && !drawerOpen) {
    return null;
  }

  return (
    <>
      {/* Drawer Selector de Géneros y Radios HD (Pantalla Apagada OK) */}
      {drawerOpen && (
        <div
          className="ya-spot-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Audio en segundo plano YOUAPP"
          onClick={() => setDrawerOpen(false)}
        >
          <div className="ya-spot-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="ya-spot-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                <span className="ya-spot-badge-icon">
                  <Headphones size={16} color="#34d399" />
                </span>
                <div>
                  <h3 style={{ margin: 0, fontSize: 15, fontWeight: 650, color: '#f8fafc' }}>
                    Audio en Segundo Plano · 24/7
                  </h3>
                  <p style={{ margin: '2px 0 0', fontSize: 11.5, color: '#94a3b8' }}>
                    Sigue sonando con la pantalla apagada y controles en bloqueo (100 % legal · US$ 0)
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="ya-spot-close"
                onClick={() => setDrawerOpen(false)}
                aria-label="Cerrar selector de audio"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSearch} className="ya-spot-search">
              <Search size={14} color="#94a3b8" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar género, artista o ciudad (ej. tango, jazz, rock, lofi)..."
              />
              <button type="submit" disabled={searching}>
                {searching ? 'Buscando...' : 'Buscar'}
              </button>
            </form>

            <div className="ya-spot-moods">
              <button
                type="button"
                className={`ya-spot-mood-chip ${audioState.activeMoodId === 'offline-local' ? 'is-active' : ''}`}
                onClick={() => offlineFileInputRef.current?.click()}
                title="Reproducir tus archivos MP3, WAV, M4A o MP4 guardados en tu celular o PC sin internet"
                style={{ borderColor: 'rgba(56, 189, 248, 0.45)', background: 'rgba(14, 165, 233, 0.16)' }}
              >
                <FolderOpen size={13} color="#38bdf8" />
                <span>Mis archivos (Offline)</span>
              </button>
              <button
                type="button"
                className={`ya-spot-mood-chip ${showOfflineOnly ? 'is-active' : ''}`}
                onClick={() => {
                  setShowOfflineOnly((v) => !v);
                  void listOfflineAudioTracks().then(setOfflineTracks);
                }}
                title="Temas guardados en caché para escuchar sin internet (modo avión / subte)"
                style={{ borderColor: 'rgba(52, 211, 153, 0.45)', background: 'rgba(16, 185, 129, 0.16)' }}
              >
                <WifiOff size={13} color="#34d399" />
                <span>Guardados Offline ({offlineTracks.length})</span>
              </button>
              <button
                type="button"
                className={`ya-spot-mood-chip ${eqOpen ? 'is-active' : ''}`}
                onClick={() => setEqOpen((v) => !v)}
                title="Ecualizador de 5 bandas con Bass Boost, Rock, Jazz, Pop y Acústico"
                style={{ borderColor: 'rgba(167, 139, 250, 0.45)', background: 'rgba(139, 92, 246, 0.16)' }}
              >
                <Sliders size={13} color="#c4b5fd" />
                <span>Ecualizador{eqState.presetId !== 'flat' ? ` · ${eqState.presetId}` : ''}</span>
              </button>
              <input
                ref={offlineFileInputRef}
                type="file"
                multiple
                accept="audio/*,video/*,.mp3,.m4a,.wav,.flac,.ogg,.mp4,.webm"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const files = e.target.files;
                  if (files && files.length > 0) {
                    setSearchResults([]);
                    void playOfflineLocalFiles(files);
                  }
                  e.target.value = '';
                }}
              />
              {SPOTIFY_AUDIO_MOODS.map((m) => {
                const isActive = audioState.activeMoodId === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    className={`ya-spot-mood-chip ${isActive ? 'is-active' : ''}`}
                    onClick={() => {
                      setShowOfflineOnly(false);
                      setSearchResults([]);
                      void playSpotifyAudioMood(m.id);
                    }}
                  >
                    <span>{m.emoji}</span>
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>

            {eqOpen && (
              <div
                style={{
                  margin: '8px 0 10px',
                  padding: '10px 12px',
                  borderRadius: 14,
                  background: 'rgba(15, 23, 42, 0.65)',
                  border: '1px solid rgba(167, 139, 250, 0.34)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10
                }}
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {EQ_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setEqualizerPreset(p.id)}
                      style={{
                        padding: '4px 10px',
                        borderRadius: 999,
                        border:
                          eqState.presetId === p.id
                            ? '1px solid rgba(196, 181, 253, 0.8)'
                            : '1px solid rgba(255,255,255,0.16)',
                        background:
                          eqState.presetId === p.id
                            ? 'rgba(139, 92, 246, 0.36)'
                            : 'rgba(255,255,255,0.06)',
                        color: '#f8fafc',
                        fontSize: 11,
                        fontWeight: 650,
                        cursor: 'pointer'
                      }}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
                    gap: 8,
                    alignItems: 'center'
                  }}
                >
                  {EQ_BAND_FREQS.map((band, idx) => (
                    <label
                      key={band.hz}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 4,
                        fontSize: 10.5,
                        color: 'rgba(226, 232, 240, 0.86)'
                      }}
                    >
                      <span style={{ fontVariantNumeric: 'tabular-nums', color: '#c4b5fd', fontWeight: 700 }}>
                        {eqState.gains[idx] > 0 ? `+${eqState.gains[idx]}` : eqState.gains[idx]}dB
                      </span>
                      <input
                        type="range"
                        min={-12}
                        max={12}
                        step={1}
                        value={eqState.gains[idx]}
                        onChange={(e) => setEqualizerBand(idx, Number(e.target.value))}
                        style={{ width: '100%', accentColor: '#a78bfa' }}
                        aria-label={`Banda ${band.label}`}
                      />
                      <span>{band.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {offlineNotice && (
              <div
                style={{
                  margin: '4px 0 8px',
                  padding: '7px 11px',
                  borderRadius: 10,
                  background: 'rgba(16, 185, 129, 0.14)',
                  border: '1px solid rgba(52, 211, 153, 0.35)',
                  color: '#d1fae5',
                  fontSize: 11.5,
                  fontWeight: 600
                }}
              >
                {offlineNotice}
              </div>
            )}

            {audioState.error && (
              <div className="ya-spot-error" role="alert">
                {audioState.error}
              </div>
            )}

            <div className="ya-spot-list">
              {activeList.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '18px 10px', color: '#94a3b8', fontSize: 12.5 }}>
                  Elegí un género arriba o buscá cualquier radio musical del mundo.
                </div>
              ) : (
                activeList.map((st) => {
                  const isCurrent = audioState.current?.id === st.id || audioState.current?.streamUrl === st.streamUrl;
                  const isSavedOffline = offlineTracks.some(
                    (t) => t.id === st.id || t.streamUrl === st.streamUrl
                  );
                  const canDownload = isLegalOfflineAudioUrl(st.streamUrl);
                  return (
                    <div
                      key={st.id}
                      className={`ya-spot-item ${isCurrent ? 'is-current' : ''}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => void handlePlayStationSmart(st)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          void handlePlayStationSmart(st);
                        }
                      }}
                    >
                      <span className="ya-spot-item-icon">
                        {isCurrent && audioState.isPlaying ? (
                          <Radio size={14} color="#34d399" />
                        ) : (
                          <Play size={13} color="#cbd5e1" />
                        )}
                      </span>
                      <div className="ya-spot-item-meta">
                        <span className="ya-spot-item-name">{st.name}</span>
                        <span className="ya-spot-item-sub">
                          {st.genre}
                          {st.country ? ` · ${st.country}` : ''}
                          {st.bitrate ? ` · ${st.bitrate} kbps` : ''}
                        </span>
                      </div>
                      {isCurrent && (
                        <span className="ya-spot-live-tag">
                          {audioState.isLoading ? 'Cargando...' : audioState.isPlaying ? 'SONANDO' : 'PAUSA'}
                        </span>
                      )}
                      {showOfflineOnly ? (
                        <button
                          type="button"
                          onClick={(e) => void handleRemoveOffline(e, st)}
                          title="Quitar de descargas offline"
                          aria-label="Quitar de descargas offline"
                          style={{
                            border: 'none',
                            background: 'rgba(239, 68, 68, 0.14)',
                            color: '#fca5a5',
                            borderRadius: 8,
                            padding: 6,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center'
                          }}
                        >
                          <Trash2 size={13} />
                        </button>
                      ) : canDownload ? (
                        <button
                          type="button"
                          onClick={(e) => void handleDownloadOffline(e, st)}
                          title={isSavedOffline ? 'Guardado para escuchar offline' : 'Guardar para escuchar sin internet'}
                          aria-label={isSavedOffline ? 'Guardado offline' : 'Guardar offline'}
                          style={{
                            border: 'none',
                            background: isSavedOffline ? 'rgba(16, 185, 129, 0.2)' : 'rgba(255, 255, 255, 0.08)',
                            color: isSavedOffline ? '#34d399' : '#cbd5e1',
                            borderRadius: 8,
                            padding: 6,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center'
                          }}
                        >
                          {downloadingId === st.id ? (
                            <Loader2 size={13} className="ya-spot-spin" />
                          ) : isSavedOffline ? (
                            <Check size={13} />
                          ) : (
                            <Download size={13} />
                          )}
                        </button>
                      ) : null}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Barra fija inferior tipo Spotify (solo visible mientras suena o está pausada una estación) */}
      {audioState.current && (
        <aside className="ya-spot-bar" role="region" aria-label="Reproductor de audio en segundo plano">
          <button
            type="button"
            className="ya-spot-bar-info"
            onClick={() => setDrawerOpen(true)}
            title="Cambiar de radio o género"
          >
            <span className={`ya-spot-dot ${audioState.isPlaying ? 'is-live' : ''}`} />
            <div className="ya-spot-bar-text">
              <strong>{audioState.current.name}</strong>
              <span>
                {audioState.isLoading
                  ? 'Conectando stream HD...'
                  : `${audioState.current.genre} · Pantalla apagada OK`}
              </span>
            </div>
          </button>

          <div className="ya-spot-bar-controls">
            <button
              type="button"
              onClick={() => void prevSpotifyAudioStation()}
              title="Estación anterior"
              aria-label="Estación anterior"
            >
              <SkipBack size={15} />
            </button>
            <button
              type="button"
              className="ya-spot-play-btn"
              onClick={toggleSpotifyAudioPlay}
              title={audioState.isPlaying ? 'Pausar' : 'Reproducir'}
              aria-label={audioState.isPlaying ? 'Pausar' : 'Reproducir'}
            >
              {audioState.isLoading ? (
                <Loader2 size={16} className="ya-spot-spin" />
              ) : audioState.isPlaying ? (
                <Pause size={16} />
              ) : (
                <Play size={16} />
              )}
            </button>
            <button
              type="button"
              onClick={() => void nextSpotifyAudioStation()}
              title="Siguiente estación"
              aria-label="Siguiente estación"
            >
              <SkipForward size={15} />
            </button>

            <div className="ya-spot-vol">
              <Volume2 size={14} color="#94a3b8" />
              <input
                type="range"
                min={0}
                max={100}
                value={audioState.volume}
                onChange={(e) => setSpotifyAudioVolume(Number(e.target.value))}
                aria-label="Volumen de audio en segundo plano"
              />
            </div>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              title="Cambiar género o radio"
              aria-label="Cambiar género o radio"
            >
              <Headphones size={15} />
            </button>
            <button
              type="button"
              onClick={stopSpotifyAudio}
              title="Cerrar reproductor de audio"
              aria-label="Cerrar reproductor de audio"
            >
              <X size={15} />
            </button>
          </div>
        </aside>
      )}

      <style>{`
        .ya-spot-backdrop {
          position: fixed;
          inset: 0;
          z-index: 99995;
          background: rgba(2, 6, 14, 0.72);
          backdrop-filter: blur(10px);
          display: flex;
          align-items: flex-end;
          justify-content: center;
          padding: 16px;
        }
        @media (min-width: 720px) {
          .ya-spot-backdrop {
            align-items: center;
          }
        }
        .ya-spot-drawer {
          width: 100%;
          max-width: 560px;
          max-height: 82vh;
          display: flex;
          flex-direction: column;
          gap: 12px;
          padding: 16px;
          border-radius: 20px;
          background: rgba(12, 16, 26, 0.96);
          border: 1px solid rgba(255, 255, 255, 0.14);
          box-shadow: 0 24px 64px rgba(0, 0, 0, 0.7);
          color: #f8fafc;
        }
        .ya-spot-head {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 10px;
        }
        .ya-spot-badge-icon {
          width: 34px;
          height: 34px;
          border-radius: 10px;
          background: rgba(16, 185, 129, 0.16);
          border: 1px solid rgba(52, 211, 153, 0.35);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .ya-spot-close {
          width: 30px;
          height: 30px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.06);
          color: #cbd5e1;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
        }
        .ya-spot-search {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 6px 10px;
          border-radius: 12px;
          background: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(255, 255, 255, 0.12);
        }
        .ya-spot-search input {
          flex: 1;
          border: 0;
          background: transparent;
          color: #f8fafc;
          font-size: 13px;
          outline: none;
        }
        .ya-spot-search button {
          padding: 5px 11px;
          border-radius: 8px;
          border: 0;
          background: rgba(52, 211, 153, 0.22);
          color: #d1fae5;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
        }
        .ya-spot-moods {
          display: flex;
          flex-wrap: wrap;
          gap: 7px;
        }
        .ya-spot-mood-chip {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 6px 11px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.05);
          color: #e2e8f0;
          font-size: 12px;
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .ya-spot-mood-chip:hover,
        .ya-spot-mood-chip.is-active {
          border-color: rgba(52, 211, 153, 0.65);
          background: rgba(16, 185, 129, 0.2);
          color: #ecfdf5;
        }
        .ya-spot-error {
          padding: 8px 10px;
          border-radius: 10px;
          background: rgba(239, 68, 68, 0.16);
          border: 1px solid rgba(248, 113, 113, 0.4);
          color: #fecaca;
          font-size: 12px;
        }
        .ya-spot-list {
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 6px;
          max-height: 290px;
          padding-right: 4px;
        }
        .ya-spot-item {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 9px 11px;
          border-radius: 12px;
          border: 1px solid rgba(255, 255, 255, 0.08);
          background: rgba(255, 255, 255, 0.04);
          color: #f8fafc;
          text-align: left;
          cursor: pointer;
        }
        .ya-spot-item.is-current {
          border-color: rgba(52, 211, 153, 0.5);
          background: rgba(16, 185, 129, 0.14);
        }
        .ya-spot-item-icon {
          width: 28px;
          height: 28px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.08);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .ya-spot-item-meta {
          min-width: 0;
          flex: 1;
          display: flex;
          flex-direction: column;
        }
        .ya-spot-item-name {
          font-size: 13px;
          font-weight: 600;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ya-spot-item-sub {
          font-size: 11px;
          color: #94a3b8;
        }
        .ya-spot-live-tag {
          font-size: 10px;
          font-weight: 700;
          padding: 3px 7px;
          border-radius: 999px;
          background: rgba(16, 185, 129, 0.24);
          color: #6ee7b7;
          letter-spacing: 0.04em;
        }
        .ya-spot-bar {
          position: fixed;
          left: 50%;
          transform: translateX(-50%);
          bottom: max(12px, env(safe-area-inset-bottom));
          width: min(680px, calc(100vw - 24px));
          z-index: 99988;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 9px 14px;
          border-radius: 999px;
          background: rgba(10, 14, 24, 0.92);
          border: 1px solid rgba(52, 211, 153, 0.42);
          box-shadow: 0 14px 40px rgba(0, 0, 0, 0.65);
          backdrop-filter: blur(18px);
          -webkit-backdrop-filter: blur(18px);
          color: #f8fafc;
        }
        .ya-spot-bar-info {
          min-width: 0;
          flex: 1;
          display: flex;
          align-items: center;
          gap: 10px;
          border: 0;
          background: transparent;
          color: inherit;
          text-align: left;
          cursor: pointer;
          padding: 0;
        }
        .ya-spot-dot {
          width: 9px;
          height: 9px;
          border-radius: 999px;
          background: #64748b;
          flex-shrink: 0;
        }
        .ya-spot-dot.is-live {
          background: #34d399;
          box-shadow: 0 0 10px #34d399;
        }
        .ya-spot-bar-text {
          min-width: 0;
          display: flex;
          flex-direction: column;
        }
        .ya-spot-bar-text strong {
          font-size: 12.5px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ya-spot-bar-text span {
          font-size: 10.5px;
          color: #94a3b8;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ya-spot-bar-controls {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-shrink: 0;
        }
        .ya-spot-bar-controls button {
          width: 30px;
          height: 30px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.08);
          color: #f8fafc;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
        }
        .ya-spot-bar-controls .ya-spot-play-btn {
          width: 34px;
          height: 34px;
          border-color: rgba(52, 211, 153, 0.6);
          background: rgba(16, 185, 129, 0.28);
          color: #ecfdf5;
        }
        .ya-spot-vol {
          display: none;
          align-items: center;
          gap: 5px;
          margin: 0 4px;
        }
        .ya-spot-vol input {
          width: 66px;
          accent-color: #34d399;
        }
        @media (min-width: 640px) {
          .ya-spot-vol {
            display: inline-flex;
          }
        }
        @keyframes yaSpotSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .ya-spot-spin {
          animation: yaSpotSpin 0.9s linear infinite;
        }
      `}</style>
    </>
  );
};

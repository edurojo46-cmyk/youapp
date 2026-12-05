import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  FolderOpen,
  Music,
  Pause,
  Play,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  Video,
  WifiOff,
  X
} from 'lucide-react';

export interface LocalOfflinePlayerModalProps {
  open: boolean;
  onClose: () => void;
}

interface LocalTrack {
  id: string;
  name: string;
  url: string;
  isVideo: boolean;
  sizeMb: string;
}

const SPEED_OPTIONS = [1, 1.5, 2] as const;

export const LocalOfflinePlayerModal: React.FC<LocalOfflinePlayerModalProps> = ({
  open,
  onClose
}) => {
  const [tracks, setTracks] = useState<LocalTrack[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [repeatOne, setRepeatOne] = useState<boolean>(false);
  const [shuffle, setShuffle] = useState<boolean>(false);
  const [speedIdx, setSpeedIdx] = useState<number>(0);
  const [dragOver, setDragOver] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRef = useRef<HTMLVideoElement | null>(null);
  const tracksRef = useRef<LocalTrack[]>([]);
  tracksRef.current = tracks;

  const currentTrack = tracks[currentIndex] || null;
  const speed = SPEED_OPTIONS[speedIdx];

  // Liberar URLs de memoria al desmontar
  useEffect(() => {
    return () => {
      tracksRef.current.forEach((t) => {
        try {
          URL.revokeObjectURL(t.url);
        } catch {
          // ignore
        }
      });
    };
  }, []);

  // Aplicar velocidad de reproducción
  useEffect(() => {
    if (mediaRef.current) {
      mediaRef.current.playbackRate = speed;
    }
  }, [speed, currentTrack?.id]);

  // Integración con controles de pantalla bloqueada (Media Session API)
  useEffect(() => {
    if (!currentTrack || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.name,
        artist: 'YOUAPP TV · Modo Offline',
        album: 'Mis archivos locales'
      });
      navigator.mediaSession.setActionHandler('previoustrack', handlePrev);
      navigator.mediaSession.setActionHandler('nexttrack', handleNext);
    } catch {
      // ignore unsupported MediaSession
    }
  }, [currentTrack?.id, tracks.length, shuffle]);

  const addFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const added: LocalTrack[] = [];
    for (let i = 0; i < fileList.length; i += 1) {
      const f = fileList[i];
      const isVid = f.type.startsWith('video/') || /\.(mp4|webm|mov|mkv|m4v)$/i.test(f.name);
      const isAud = f.type.startsWith('audio/') || /\.(mp3|m4a|wav|ogg|flac|aac)$/i.test(f.name);
      if (!isVid && !isAud) continue;
      added.push({
        id: `loc-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        name: f.name.replace(/\.[^.]+$/, ''),
        url: URL.createObjectURL(f),
        isVideo: isVid,
        sizeMb: `${(f.size / (1024 * 1024)).toFixed(1)} MB`
      });
    }
    if (added.length === 0) return;
    setTracks((prev) => {
      const wasEmpty = prev.length === 0;
      const next = [...prev, ...added];
      if (wasEmpty) setCurrentIndex(0);
      return next;
    });
  };

  const handleNext = () => {
    if (tracks.length === 0) return;
    if (shuffle && tracks.length > 1) {
      let nextIdx = currentIndex;
      while (nextIdx === currentIndex) {
        nextIdx = Math.floor(Math.random() * tracks.length);
      }
      setCurrentIndex(nextIdx);
    } else {
      setCurrentIndex((i) => (i + 1) % tracks.length);
    }
  };

  const handlePrev = () => {
    if (tracks.length === 0) return;
    setCurrentIndex((i) => (i - 1 + tracks.length) % tracks.length);
  };

  const togglePlayPause = () => {
    const el = mediaRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play().catch(() => {});
    } else {
      el.pause();
    }
  };

  const removeTrack = (idx: number) => {
    const target = tracks[idx];
    if (target) {
      try {
        URL.revokeObjectURL(target.url);
      } catch {
        // ignore
      }
    }
    setTracks((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      if (currentIndex >= next.length) {
        setCurrentIndex(Math.max(0, next.length - 1));
      }
      return next;
    });
  };

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        background: 'rgba(2, 6, 23, 0.78)',
        backdropFilter: 'blur(14px)',
        WebkitBackdropFilter: 'blur(14px)'
      }}
      onClick={onClose}
    >
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          addFiles(e.dataTransfer.files);
        }}
        style={{
          width: '100%',
          maxWidth: 480,
          maxHeight: '88vh',
          overflowY: 'auto',
          borderRadius: 22,
          border: dragOver
            ? '2px dashed #38bdf8'
            : '1px solid rgba(125, 211, 252, 0.3)',
          background: 'linear-gradient(160deg, rgba(15, 23, 42, 0.97), rgba(9, 14, 28, 0.99))',
          color: '#f8fafc',
          padding: 20,
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.7)'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* HEADER */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <WifiOff size={18} color="#38bdf8" />
            <div>
              <strong style={{ fontSize: 15.5, display: 'block', lineHeight: 1.2 }}>
                Reproductor Offline (Mis archivos)
              </strong>
              <span style={{ fontSize: 11.5, color: '#94a3b8' }}>
                100 % sin internet · reproduce en memoria local
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            style={{
              background: 'rgba(255,255,255,0.08)',
              border: 'none',
              borderRadius: 999,
              width: 30,
              height: 30,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#cbd5e1',
              cursor: 'pointer'
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* BOTÓN CARGAR ARCHIVOS */}
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*,video/*"
          multiple
          style={{ display: 'none' }}
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          style={{
            width: '100%',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            padding: '11px 14px',
            borderRadius: 12,
            border: '1px solid rgba(56, 189, 248, 0.5)',
            background: 'linear-gradient(135deg, rgba(14, 165, 233, 0.28), rgba(37, 99, 235, 0.28))',
            color: '#e0f2fe',
            fontSize: 13,
            fontWeight: 750,
            cursor: 'pointer',
            marginBottom: 14
          }}
        >
          <FolderOpen size={16} />
          <span>Elegir música o videos del dispositivo (MP3, MP4, WAV…)</span>
        </button>

        {/* REPRODUCTOR ACTIVO */}
        {currentTrack ? (
          <div
            style={{
              borderRadius: 16,
              padding: 12,
              background: 'rgba(255, 255, 255, 0.04)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              marginBottom: 14
            }}
          >
            <video
              ref={mediaRef}
              key={currentTrack.id}
              src={currentTrack.url}
              controls
              autoPlay
              playsInline
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onEnded={() => {
                if (repeatOne && mediaRef.current) {
                  mediaRef.current.currentTime = 0;
                  void mediaRef.current.play().catch(() => {});
                } else {
                  handleNext();
                }
              }}
              style={{
                width: '100%',
                maxHeight: currentTrack.isVideo ? 240 : 54,
                borderRadius: 10,
                background: '#020617'
              }}
            />

            <div style={{ marginTop: 10, fontSize: 13.5, fontWeight: 750, color: '#ffffff' }}>
              {currentTrack.name}
            </div>
            <div style={{ fontSize: 11.5, color: '#94a3b8', marginBottom: 10 }}>
              Pista {currentIndex + 1} de {tracks.length} · {currentTrack.sizeMb}
            </div>

            {/* CONTROLES RÁPIDOS */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
              <button
                type="button"
                onClick={() => setShuffle((s) => !s)}
                title="Aleatorio"
                style={{
                  background: shuffle ? 'rgba(56, 189, 248, 0.28)' : 'rgba(255,255,255,0.08)',
                  border: 'none',
                  borderRadius: 999,
                  width: 34,
                  height: 34,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: shuffle ? '#7dd3fc' : '#cbd5e1',
                  cursor: 'pointer'
                }}
              >
                <Shuffle size={15} />
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button
                  type="button"
                  onClick={handlePrev}
                  aria-label="Anterior"
                  style={{
                    background: 'rgba(255,255,255,0.1)',
                    border: 'none',
                    borderRadius: 999,
                    width: 36,
                    height: 36,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#fff',
                    cursor: 'pointer'
                  }}
                >
                  <SkipBack size={16} />
                </button>
                <button
                  type="button"
                  onClick={togglePlayPause}
                  aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
                  style={{
                    background: '#38bdf8',
                    border: 'none',
                    borderRadius: 999,
                    width: 44,
                    height: 44,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#082f49',
                    cursor: 'pointer'
                  }}
                >
                  {isPlaying ? <Pause size={20} /> : <Play size={20} />}
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  aria-label="Siguiente"
                  style={{
                    background: 'rgba(255,255,255,0.1)',
                    border: 'none',
                    borderRadius: 999,
                    width: 36,
                    height: 36,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#fff',
                    cursor: 'pointer'
                  }}
                >
                  <SkipForward size={16} />
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  type="button"
                  onClick={() => setRepeatOne((r) => !r)}
                  title="Repetir este archivo"
                  style={{
                    background: repeatOne ? 'rgba(56, 189, 248, 0.28)' : 'rgba(255,255,255,0.08)',
                    border: 'none',
                    borderRadius: 999,
                    width: 34,
                    height: 34,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: repeatOne ? '#7dd3fc' : '#cbd5e1',
                    cursor: 'pointer'
                  }}
                >
                  <Repeat1 size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setSpeedIdx((i) => (i + 1) % SPEED_OPTIONS.length)}
                  title="Velocidad"
                  style={{
                    background: speed > 1 ? 'rgba(56, 189, 248, 0.28)' : 'rgba(255,255,255,0.08)',
                    border: 'none',
                    borderRadius: 999,
                    padding: '0 10px',
                    height: 34,
                    color: speed > 1 ? '#7dd3fc' : '#e2e8f0',
                    fontSize: 12,
                    fontWeight: 800,
                    cursor: 'pointer'
                  }}
                >
                  {speed}x
                </button>
              </div>
            </div>
          </div>
        ) : (
          <p style={{ margin: '6px 0 12px', fontSize: 12.5, color: '#94a3b8', textAlign: 'center', lineHeight: 1.5 }}>
            Elegí o arrastrá tus propios archivos MP3 o MP4 aquí. No se suben a internet y podés escuchar toda tu lista incluso en modo avión.
          </p>
        )}

        {/* LISTA DE ARCHIVOS */}
        {tracks.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 11, color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase' }}>
              Tu lista offline ({tracks.length})
            </span>
            {tracks.map((t, idx) => {
              const active = idx === currentIndex;
              return (
                <div
                  key={t.id}
                  onClick={() => setCurrentIndex(idx)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    padding: '8px 10px',
                    borderRadius: 10,
                    background: active ? 'rgba(56, 189, 248, 0.18)' : 'rgba(255,255,255,0.04)',
                    border: active
                      ? '1px solid rgba(56, 189, 248, 0.5)'
                      : '1px solid rgba(255,255,255,0.07)',
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    {t.isVideo ? (
                      <Video size={14} color={active ? '#7dd3fc' : '#94a3b8'} />
                    ) : (
                      <Music size={14} color={active ? '#7dd3fc' : '#94a3b8'} />
                    )}
                    <span
                      style={{
                        fontSize: 12.5,
                        fontWeight: active ? 750 : 500,
                        color: active ? '#ffffff' : '#cbd5e1',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {t.name}
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label={`Quitar ${t.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      removeTrack(idx);
                    }}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: '#94a3b8',
                      cursor: 'pointer',
                      padding: 4
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

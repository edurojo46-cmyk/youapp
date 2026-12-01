import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, Play, Radio, RefreshCw, Search, Share2, Trophy, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { isVideoMarkedUnplayable } from '../../lib/player/videoResilience';
import { shareContentUniversal } from '../ui/GlobalShareSheet';
import { useSignalStore } from '../../lib/tv/signalStore';
import { usePlayerStore } from '../../store/usePlayerStore';
import {
  FUTBOL_CATEGORY_FILTERS,
  FUTBOL_OFFICIAL_CHANNELS,
  buildFutbolChannelSignal,
  type FutbolOfficialChannel,
  type FutbolVideoRow
} from '../../lib/tv/futbolChannelsCatalog';

const PAGE_SIZE = 100;

export function FutbolTvCatalogSection() {
  const navigate = useNavigate();
  const [catId, setCatId] = useState<string>('all');
  const [selectedChannel, setSelectedChannel] = useState<FutbolOfficialChannel | null>(null);
  const [query, setQuery] = useState('');
  const [videos, setVideos] = useState<FutbolVideoRow[]>([]);
  const [catCounts, setCatCounts] = useState<Record<string, number>>({});
  const [channelCounts, setChannelCounts] = useState<Record<string, number>>({});
  const [totalForActive, setTotalForActive] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [launchingChannelId, setLaunchingChannelId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [syncBadge, setSyncBadge] = useState<string>('Auto-actualizable (cada 2 h)');
  const [refreshTick, setRefreshTick] = useState<number>(0);

  // Cargar conteos exactos de categorías y canales oficiales en paralelo (head: true -> US$ 0)
  useEffect(() => {
    let alive = true;
    void Promise.all([
      Promise.all(
        FUTBOL_CATEGORY_FILTERS.map(async (c) => {
          const requiredTags = c.tag ? ['futbol-verificado', c.tag] : ['futbol-verificado'];
          const { count } = await supabase
            .from('youapp_index')
            .select('video_id', { count: 'exact', head: true })
            .eq('provider', 'youtube')
            .eq('embeddable', true)
            .contains('tags', requiredTags);
          return [c.id, typeof count === 'number' ? count : 0] as const;
        })
      ),
      Promise.all(
        FUTBOL_OFFICIAL_CHANNELS.map(async (ch) => {
          const { count } = await supabase
            .from('youapp_index')
            .select('video_id', { count: 'exact', head: true })
            .eq('provider', 'youtube')
            .eq('embeddable', true)
            .contains('tags', ['futbol-verificado', ch.tag]);
          return [ch.id, typeof count === 'number' ? count : 0] as const;
        })
      )
    ])
      .then(([catEntries, chEntries]) => {
        if (!alive) return;
        const cMap: Record<string, number> = {};
        for (const [id, n] of catEntries) cMap[id] = n;
        setCatCounts(cMap);

        const chMap: Record<string, number> = {};
        for (const [id, n] of chEntries) chMap[id] = n;
        setChannelCounts(chMap);
      })
      .catch(() => {});

    return () => {
      alive = false;
    };
  }, [refreshTick]);

  // Sincronización automática en segundo plano (caché 2 horas en servidor, US$ 0)
  const triggerRssSync = async (force: boolean) => {
    if (syncing) return;
    setSyncing(true);
    try {
      const { data } = await supabase.functions.invoke('futbol-rss-sync', {
        body: { force }
      });
      if (data && typeof data === 'object') {
        const inserted = typeof data.inserted === 'number' ? data.inserted : 0;
        if (inserted > 0) {
          setSyncBadge(`+${inserted} nuevos de hoy`);
          setRefreshTick((t) => t + 1);
        } else if (data.status === 'synced') {
          setSyncBadge('Al día · RSS oficial');
        } else if (data.status === 'cached') {
          setSyncBadge('Al día · Auto cada 2 h');
        }
      }
    } catch {
      // Silencioso para no interrumpir la navegación
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    void triggerRssSync(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchVideosPage = async (offset: number, append: boolean) => {
    if (append) setLoadingMore(true);
    else setLoading(true);
    try {
      const requiredTags: string[] = ['futbol-verificado'];
      if (selectedChannel) {
        requiredTags.push(selectedChannel.tag);
      } else {
        const activeCat = FUTBOL_CATEGORY_FILTERS.find((c) => c.id === catId);
        if (activeCat?.tag) requiredTags.push(activeCat.tag);
      }

      let req = supabase
        .from('youapp_index')
        .select('video_id, title, creator_name, thumbnail_url, duration_text, duration_seconds, tags', {
          count: 'exact'
        })
        .eq('provider', 'youtube')
        .eq('embeddable', true)
        .contains('tags', requiredTags)
        .order('created_at', { ascending: false })
        .range(offset, offset + PAGE_SIZE - 1);

      const qTrim = query.trim();
      if (qTrim.length >= 2) {
        req = req.ilike('title', `%${qTrim}%`);
      }

      const { data, count } = await req;
      const cleanRows = (Array.isArray(data) ? (data as FutbolVideoRow[]) : []).filter(
        (v) => !isVideoMarkedUnplayable(v.video_id)
      );
      setVideos((prev) => {
        if (!append) return cleanRows;
        const seen = new Set(prev.map((p) => p.video_id));
        return [...prev, ...cleanRows.filter((r) => !seen.has(r.video_id))];
      });
      if (typeof count === 'number') setTotalForActive(count);
    } catch {
      if (!append) setVideos([]);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    void fetchVideosPage(0, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catId, selectedChannel?.id, query, refreshTick]);

  const launchContinuousSignal = async (
    signalId: string,
    signalName: string,
    subtitle: string,
    requiredTags: string[],
    preloadedRows?: FutbolVideoRow[]
  ) => {
    setLaunchingChannelId(signalId);
    try {
      let rows = preloadedRows && preloadedRows.length > 0 ? preloadedRows : [];
      if (rows.length === 0) {
        const { data } = await supabase
          .from('youapp_index')
          .select('video_id, title, creator_name, thumbnail_url, duration_text, duration_seconds, tags')
          .eq('provider', 'youtube')
          .eq('embeddable', true)
          .contains('tags', requiredTags)
          .order('created_at', { ascending: false })
          .limit(30);
        rows = (Array.isArray(data) ? (data as FutbolVideoRow[]) : []).filter(
          (v) => !isVideoMarkedUnplayable(v.video_id)
        );
      }
      if (rows.length === 0) return;

      const built = buildFutbolChannelSignal(signalId, signalName, subtitle, rows);
      usePlayerStore.getState().setIsMuted(false, true);
      useSignalStore.getState().setSignal(built as any);
      navigate(`/misenal1?signal=${encodeURIComponent(signalId)}`);
    } finally {
      setLaunchingChannelId(null);
    }
  };

  const visibleChannels = FUTBOL_OFFICIAL_CHANNELS.filter((ch) => (channelCounts[ch.id] || 0) >= 3);
  const headerTotal = catCounts.all ?? totalForActive;
  const hasMore = videos.length < totalForActive;

  const activeTitleLabel = selectedChannel
    ? selectedChannel.name
    : FUTBOL_CATEGORY_FILTERS.find((c) => c.id === catId)?.label || 'Fútbol TV';

  return (
    <section className="futv-section" aria-label="Fútbol TV Canales Oficiales y Catálogo">
      <div className="futv-head">
        <div className="futv-head-left">
          <span className="futv-icon-box">
            <Trophy size={17} color="#34d399" />
          </span>
          <div>
            <div className="futv-title-row">
              <h2>Fútbol TV · Canales y Catálogo</h2>
              {headerTotal > 0 && (
                <span className="futv-count-pill">{headerTotal.toLocaleString('es-AR')}</span>
              )}
            </div>
            <span>
              Mostrando {videos.length} de {totalForActive.toLocaleString('es-AR')} videos verificados · {syncBadge}
            </span>
          </div>
        </div>

        <div className="futv-head-actions">
          <button
            type="button"
            className="futv-sync-btn"
            disabled={syncing}
            onClick={() => void triggerRssSync(true)}
            title="Buscar últimos goles y programas en los 20 canales oficiales"
            aria-label="Actualizar canales de fútbol"
          >
            <RefreshCw size={12} className={syncing ? 'futv-spin' : ''} />
            <span>{syncing ? 'Actualizando…' : 'Actualizar'}</span>
          </button>
          {videos.length > 0 && (
            <button
              type="button"
              className="futv-play-all-btn"
              disabled={launchingChannelId !== null}
              onClick={() => {
                const sigId = selectedChannel
                  ? `futbol-ch-${selectedChannel.id}`
                  : `futbol-cat-${catId}`;
                const tags = selectedChannel
                  ? ['futbol-verificado', selectedChannel.tag]
                  : catId !== 'all'
                    ? ['futbol-verificado', catId]
                    : ['futbol-verificado'];
                void launchContinuousSignal(
                  sigId,
                  `Fútbol TV · ${activeTitleLabel}`,
                  `Señal continua verificada de ${activeTitleLabel} en YOUAPP TV`,
                  tags,
                  videos
                );
              }}
            >
              <Radio size={13} />
              <span>Ver señal continua</span>
            </button>
          )}
          <div className="futv-search-wrap">
            <Search size={13} color="rgba(226, 232, 240, 0.7)" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar equipo, partido…"
              aria-label="Buscar en Fútbol TV"
            />
          </div>
        </div>
      </div>

      {/* FILA 1: CANALES OFICIALES DE FÚTBOL */}
      {visibleChannels.length > 0 && (
        <div className="futv-channels-wrap">
          <div className="futv-sublabel">
            <span>Canales oficiales ({visibleChannels.length}) · Tocá un canal para filtrar o ▶ para verlo como señal continua</span>
            {selectedChannel && (
              <button
                type="button"
                className="futv-clear-ch"
                onClick={() => setSelectedChannel(null)}
              >
                <X size={11} />
                <span>Ver todos los canales</span>
              </button>
            )}
          </div>
          <div className="futv-channels-rail" role="list" aria-label="Canales oficiales de fútbol">
            {visibleChannels.map((ch) => {
              const cnt = channelCounts[ch.id] || 0;
              const isSelected = selectedChannel?.id === ch.id;
              const isLaunching = launchingChannelId === `futbol-ch-${ch.id}`;
              return (
                <div
                  key={ch.id}
                  role="listitem"
                  className={`futv-ch-card ${isSelected ? 'active' : ''}`}
                  style={{ '--ch-accent': ch.accent } as React.CSSProperties}
                  onClick={() => setSelectedChannel(isSelected ? null : ch)}
                >
                  <div className="futv-ch-top">
                    <span className="futv-ch-dot" />
                    <span className="futv-ch-badge">{ch.badge}</span>
                  </div>
                  <strong className="futv-ch-name">{ch.name}</strong>
                  <div className="futv-ch-foot">
                    <span className="futv-ch-cnt">{cnt.toLocaleString('es-AR')} videos</span>
                    <button
                      type="button"
                      className="futv-ch-play"
                      disabled={isLaunching}
                      title={`Ver señal continua de ${ch.name}`}
                      aria-label={`Ver señal continua de ${ch.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        void launchContinuousSignal(
                          `futbol-ch-${ch.id}`,
                          `${ch.name} · Fútbol TV`,
                          `Señal continua oficial de ${ch.name} en YOUAPP TV`,
                          ['futbol-verificado', ch.tag]
                        );
                      }}
                    >
                      <Play size={11} fill="#ffffff" color="#ffffff" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* FILA 2: CATEGORÍAS CON CONTADOR EXACTO */}
      <div className="futv-cats" role="tablist" aria-label="Categorías de Fútbol TV">
        {FUTBOL_CATEGORY_FILTERS.map((c) => {
          const cnt = catCounts[c.id];
          const isActive = !selectedChannel && catId === c.id;
          return (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`futv-cat-pill ${isActive ? 'active' : ''}`}
              onClick={() => {
                setSelectedChannel(null);
                setCatId(c.id);
              }}
            >
              <span>{c.label}</span>
              {typeof cnt === 'number' && (
                <em className="futv-cat-cnt">{cnt.toLocaleString('es-AR')}</em>
              )}
            </button>
          );
        })}
      </div>

      {/* GRILLA DE VIDEOS VERIFICADOS */}
      {loading ? (
        <div className="futv-loading">Cargando canales y videos verificados de Fútbol TV…</div>
      ) : videos.length === 0 ? (
        <div className="futv-loading">
          No encontramos videos para ese filtro. Probá con otro canal o categoría.
        </div>
      ) : (
        <>
          <div className="futv-grid">
            {videos.map((v) => {
              const thumb = v.thumbnail_url || `https://i.ytimg.com/vi/${v.video_id}/hqdefault.jpg`;
              const watchUrl = `https://www.youtube.com/watch?v=${v.video_id}`;
              return (
                <article
                  key={v.video_id}
                  className="futv-card"
                  role="button"
                  tabIndex={0}
                  onClick={() => navigate(`/mitv?add=${encodeURIComponent(watchUrl)}`)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      navigate(`/mitv?add=${encodeURIComponent(watchUrl)}`);
                    }
                  }}
                >
                  <div className="futv-thumb">
                    <img src={thumb} alt={v.title} loading="lazy" referrerPolicy="no-referrer" />
                    <div className="futv-scrim" />
                    {v.duration_text && <span className="futv-dur">{v.duration_text}</span>}
                    <button
                      type="button"
                      className="futv-share-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        void shareContentUniversal({
                          title: `${v.title} · Fútbol TV en YOUAPP`,
                          text: `Mirá este video de fútbol en YOUAPP TV`,
                          url: `https://youapptv.com/mitv?add=${encodeURIComponent(watchUrl)}`,
                          thumbnailUrl: thumb,
                          subtitle: v.creator_name || 'Fútbol TV',
                          badge: 'FÚTBOL TV · YOUAPP'
                        });
                      }}
                      title="Compartir video"
                      aria-label={`Compartir ${v.title}`}
                    >
                      <Share2 size={12} />
                    </button>
                    <span className="futv-play-dot">
                      <Play size={13} fill="#ffffff" color="#ffffff" />
                    </span>
                  </div>
                  <div className="futv-meta">
                    <strong>{v.title}</strong>
                    <span>{v.creator_name || 'Fútbol TV'}</span>
                  </div>
                </article>
              );
            })}
          </div>

          {hasMore && (
            <div className="futv-more-wrap">
              <button
                type="button"
                className="futv-more-btn"
                disabled={loadingMore}
                onClick={() => void fetchVideosPage(videos.length, true)}
                aria-label="Cargar 100 videos más de fútbol"
                title={`Cargar 100 más (${videos.length} de ${totalForActive})`}
              >
                <ChevronDown size={18} />
              </button>
            </div>
          )}
        </>
      )}

      <style>{`
        .futv-section {
          margin: 20px 0 22px;
          padding: 16px;
          border-radius: 22px;
          border: 1px solid rgba(52, 211, 153, 0.26);
          background: linear-gradient(150deg, rgba(10, 32, 28, 0.82), rgba(9, 14, 24, 0.9));
          backdrop-filter: blur(20px);
          -webkit-backdrop-filter: blur(20px);
          display: flex;
          flex-direction: column;
          gap: 13px;
        }
        .futv-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          flex-wrap: wrap;
        }
        .futv-head-left {
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .futv-icon-box {
          width: 36px;
          height: 36px;
          border-radius: 12px;
          background: rgba(52, 211, 153, 0.14);
          border: 1px solid rgba(52, 211, 153, 0.34);
          display: grid;
          place-items: center;
          flex-shrink: 0;
        }
        .futv-title-row {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }
        .futv-head h2 {
          margin: 0;
          font-size: 16px;
          font-weight: 800;
          color: #f8fafc;
        }
        .futv-count-pill {
          display: inline-flex;
          align-items: center;
          padding: 2px 9px;
          border-radius: 999px;
          font-size: 11px;
          font-weight: 800;
          color: #a7f3d0;
          background: rgba(16, 185, 129, 0.18);
          border: 1px solid rgba(52, 211, 153, 0.42);
        }
        .futv-head-left span {
          font-size: 12px;
          color: rgba(209, 250, 229, 0.72);
        }
        .futv-head-actions {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }
        .futv-play-all-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 7px 12px;
          border-radius: 999px;
          border: 1px solid rgba(52, 211, 153, 0.55);
          background: linear-gradient(135deg, rgba(16, 185, 129, 0.34), rgba(6, 182, 212, 0.28));
          color: #ecfdf5;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          transition: transform 0.14s ease, filter 0.14s ease;
        }
        .futv-play-all-btn:hover {
          transform: translateY(-1px);
          filter: brightness(1.1);
        }
        .futv-sync-btn {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 7px 11px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.06);
          color: #d1fae5;
          font-size: 11.5px;
          font-weight: 700;
          cursor: pointer;
          transition: background 0.14s ease, border-color 0.14s ease;
        }
        .futv-sync-btn:hover:not(:disabled) {
          background: rgba(52, 211, 153, 0.18);
          border-color: rgba(52, 211, 153, 0.45);
        }
        .futv-sync-btn:disabled {
          opacity: 0.65;
          cursor: default;
        }
        .futv-spin {
          animation: futvSpin 0.9s linear infinite;
        }
        @keyframes futvSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .futv-search-wrap {
          display: flex;
          align-items: center;
          gap: 7px;
          padding: 7px 12px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.06);
          min-width: 195px;
        }
        .futv-search-wrap input {
          background: transparent;
          border: none;
          outline: none;
          color: #f8fafc;
          font-size: 12px;
          width: 100%;
        }
        .futv-search-wrap input::placeholder {
          color: rgba(203, 213, 225, 0.55);
        }
        .futv-channels-wrap {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .futv-sublabel {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          font-size: 11.5px;
          color: rgba(209, 250, 229, 0.72);
          flex-wrap: wrap;
        }
        .futv-clear-ch {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 3px 9px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          background: rgba(255, 255, 255, 0.08);
          color: #f8fafc;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
        }
        .futv-channels-rail {
          display: flex;
          gap: 9px;
          overflow-x: auto;
          padding-bottom: 4px;
          scrollbar-width: thin;
        }
        .futv-ch-card {
          flex: 0 0 154px;
          padding: 10px 11px;
          border-radius: 15px;
          border: 1px solid rgba(255, 255, 255, 0.12);
          background: rgba(15, 23, 42, 0.62);
          cursor: pointer;
          display: flex;
          flex-direction: column;
          gap: 5px;
          transition: transform 0.14s ease, border-color 0.14s ease, background 0.14s ease;
        }
        .futv-ch-card:hover {
          transform: translateY(-2px);
          border-color: var(--ch-accent, #34d399);
          background: rgba(15, 23, 42, 0.85);
        }
        .futv-ch-card.active {
          border-color: var(--ch-accent, #34d399);
          background: rgba(16, 185, 129, 0.18);
          box-shadow: 0 0 0 1px rgba(52, 211, 153, 0.3);
        }
        .futv-ch-top {
          display: flex;
          align-items: center;
          gap: 5px;
        }
        .futv-ch-dot {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: var(--ch-accent, #34d399);
          flex-shrink: 0;
        }
        .futv-ch-badge {
          font-size: 9.5px;
          font-weight: 700;
          letter-spacing: 0.04em;
          color: rgba(226, 232, 240, 0.72);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .futv-ch-name {
          font-size: 13px;
          font-weight: 800;
          color: #f8fafc;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .futv-ch-foot {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-top: 2px;
        }
        .futv-ch-cnt {
          font-size: 11px;
          color: rgba(203, 213, 225, 0.74);
        }
        .futv-ch-play {
          width: 24px;
          height: 24px;
          border-radius: 50%;
          border: 1px solid rgba(255, 255, 255, 0.24);
          background: rgba(16, 185, 129, 0.34);
          display: grid;
          place-items: center;
          cursor: pointer;
          transition: transform 0.14s ease, background 0.14s ease;
        }
        .futv-ch-play:hover {
          transform: scale(1.1);
          background: rgba(16, 185, 129, 0.65);
        }
        .futv-cats {
          display: flex;
          gap: 7px;
          flex-wrap: wrap;
        }
        .futv-cat-pill {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 6px 11px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.13);
          background: rgba(255, 255, 255, 0.05);
          color: rgba(226, 232, 240, 0.86);
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.14s ease;
        }
        .futv-cat-pill.active {
          border-color: rgba(52, 211, 153, 0.55);
          background: rgba(16, 185, 129, 0.22);
          color: #ecfdf5;
        }
        .futv-cat-cnt {
          font-style: normal;
          font-size: 10.5px;
          font-weight: 700;
          padding: 1px 6px;
          border-radius: 999px;
          background: rgba(0, 0, 0, 0.32);
          color: rgba(167, 243, 208, 0.92);
        }
        .futv-loading {
          padding: 24px 12px;
          text-align: center;
          font-size: 13px;
          color: rgba(209, 250, 229, 0.72);
        }
        .futv-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
          gap: 12px;
        }
        .futv-card {
          border-radius: 15px;
          overflow: hidden;
          border: 1px solid rgba(255, 255, 255, 0.1);
          background: rgba(15, 23, 42, 0.56);
          cursor: pointer;
          transition: transform 0.15s ease, border-color 0.15s ease;
          display: flex;
          flex-direction: column;
        }
        .futv-card:hover {
          transform: translateY(-2px);
          border-color: rgba(52, 211, 153, 0.45);
        }
        .futv-thumb {
          position: relative;
          aspect-ratio: 16 / 9;
          background: #020617;
          overflow: hidden;
        }
        .futv-thumb img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .futv-scrim {
          position: absolute;
          inset: 0;
          background: linear-gradient(180deg, rgba(2, 6, 23, 0.08) 45%, rgba(2, 6, 23, 0.72) 100%);
        }
        .futv-dur {
          position: absolute;
          left: 8px;
          bottom: 8px;
          padding: 2px 7px;
          border-radius: 999px;
          font-size: 10.5px;
          font-weight: 700;
          color: #f8fafc;
          background: rgba(2, 6, 23, 0.78);
          border: 1px solid rgba(255, 255, 255, 0.14);
        }
        .futv-share-btn {
          position: absolute;
          top: 8px;
          right: 8px;
          width: 26px;
          height: 26px;
          border-radius: 50%;
          border: 1px solid rgba(255, 255, 255, 0.22);
          background: rgba(2, 6, 23, 0.65);
          color: #f8fafc;
          display: grid;
          place-items: center;
          cursor: pointer;
        }
        .futv-play-dot {
          position: absolute;
          right: 8px;
          bottom: 8px;
          width: 28px;
          height: 28px;
          border-radius: 50%;
          background: rgba(16, 185, 129, 0.88);
          display: grid;
          place-items: center;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35);
        }
        .futv-meta {
          padding: 9px 10px 11px;
          display: flex;
          flex-direction: column;
          gap: 3px;
        }
        .futv-meta strong {
          font-size: 12.5px;
          font-weight: 700;
          color: #f8fafc;
          line-height: 1.3;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
        .futv-meta span {
          font-size: 11px;
          color: rgba(167, 243, 208, 0.75);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .futv-more-wrap {
          display: flex;
          justify-content: center;
          padding-top: 4px;
        }
        .futv-more-btn {
          width: 44px;
          height: 36px;
          border-radius: 999px;
          border: 1px solid rgba(52, 211, 153, 0.38);
          background: rgba(16, 185, 129, 0.16);
          color: #a7f3d0;
          display: grid;
          place-items: center;
          cursor: pointer;
          transition: transform 0.14s ease, background 0.14s ease;
        }
        .futv-more-btn:hover {
          transform: translateY(1px);
          background: rgba(16, 185, 129, 0.28);
        }
        @media (max-width: 640px) {
          .futv-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 9px;
          }
          .futv-search-wrap {
            min-width: 150px;
            flex: 1;
          }
        }
      `}</style>
    </section>
  );
}

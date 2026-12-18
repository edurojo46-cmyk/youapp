import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, Film, Play, Search, Share2 } from 'lucide-react';
import { supabaseAnonKey, supabaseUrl } from '../../lib/supabase';
import { isVideoMarkedUnplayable } from '../../lib/player/videoResilience';
import { isSpanishOrSubtitledFilm } from '../../lib/tv/atlasCineOroEngine';
import { shareContentUniversal } from '../ui/GlobalShareSheet';

interface SpanishMovieRow {
  video_id: string;
  title: string;
  creator_name: string | null;
  thumbnail_url: string | null;
  duration_text: string | null;
  tags: string[] | null;
}

const PAGE_SIZE = 100;

const GENRE_FILTERS = [
  { id: 'all', label: 'Todas', tag: null },
  { id: 'actuales', label: 'Más Actuales', tag: 'actuales' },
  { id: 'terror', label: 'Terror', tag: 'terror' },
  { id: 'biograficas', label: 'Biográficas', tag: 'biograficas' },
  { id: 'cine-argentino', label: 'Cine Argentino', tag: 'cine-argentino' },
  { id: 'clasicos', label: 'Clásicos', tag: 'clasicos' },
  { id: 'drama', label: 'Drama', tag: 'drama' },
  { id: 'suspenso-accion', label: 'Suspenso y Acción', tag: 'suspenso-accion' },
  { id: 'comedia', label: 'Comedia', tag: 'comedia' },
  { id: 'cine-mundo', label: 'Cine del Mundo', tag: 'cine-mundo' }
] as const;

export interface SelectedSpanishMovie {
  videoId: string;
  title: string;
  author: string;
  thumbnailUrl: string;
}

interface SpanishMoviesCatalogSectionProps {
  onSelectMovie?: (movie: SelectedSpanishMovie) => void;
}

export function SpanishMoviesCatalogSection({ onSelectMovie }: SpanishMoviesCatalogSectionProps = {}) {
  const navigate = useNavigate();
  const [genreId, setGenreId] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [movies, setMovies] = useState<SpanishMovieRow[]>([]);
  const [genreCounts, setGenreCounts] = useState<Record<string, number>>({});
  const [totalForActive, setTotalForActive] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);

  // Cargar el conteo exacto de cada género en paralelo vía REST público (anon key, sin depender de JWT de sesión)
  useEffect(() => {
    let alive = true;
    void Promise.all(
      GENRE_FILTERS.map(async (g) => {
        const requiredTags = g.tag ? `pelicula-verificada,${g.tag}` : 'pelicula-verificada';
        const qs = new URLSearchParams({
          select: 'video_id',
          provider: 'eq.youtube',
          embeddable: 'eq.true',
          tags: `cs.{${requiredTags}}`
        });
        const res = await fetch(`${supabaseUrl}/rest/v1/youapp_index?${qs.toString()}`, {
          method: 'HEAD',
          headers: {
            apikey: supabaseAnonKey,
            Authorization: `Bearer ${supabaseAnonKey}`,
            Prefer: 'count=exact'
          }
        });
        const cr = res.headers.get('content-range') || '';
        const m = cr.match(/\/(\d+)$/);
        return [g.id, m ? Number(m[1]) : 0] as const;
      })
    )
      .then((entries) => {
        if (!alive) return;
        const map: Record<string, number> = {};
        for (const [id, c] of entries) map[id] = c;
        setGenreCounts(map);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const fetchMoviesPage = async (offset: number, append: boolean, signal?: AbortSignal) => {
    if (append) setLoadingMore(true);
    else setLoading(true);
    try {
      const activeGenre = GENRE_FILTERS.find((g) => g.id === genreId);
      const requiredTags = activeGenre?.tag
        ? `pelicula-verificada,${activeGenre.tag}`
        : 'pelicula-verificada';

      const qs = new URLSearchParams({
        select: 'video_id,title,creator_name,thumbnail_url,duration_text,tags',
        provider: 'eq.youtube',
        embeddable: 'eq.true',
        tags: `cs.{${requiredTags}}`,
        order: 'created_at.desc',
        limit: String(PAGE_SIZE),
        offset: String(offset)
      });

      const qTrim = query.trim().replace(/[(),*]/g, ' ').replace(/\s+/g, ' ').trim();
      if (qTrim.length >= 2) {
        const qNoAccent = qTrim.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        if (qNoAccent.toLowerCase() !== qTrim.toLowerCase()) {
          qs.set('or', `(title.ilike.*${qTrim}*,title.ilike.*${qNoAccent}*)`);
        } else {
          qs.set('title', `ilike.*${qTrim}*`);
        }
      }

      const res = await fetch(`${supabaseUrl}/rest/v1/youapp_index?${qs.toString()}`, {
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
          Accept: 'application/json',
          Prefer: 'count=exact'
        },
        signal
      });
      if (signal?.aborted) return;
      if (!res.ok) {
        if (!append) setMovies([]);
        return;
      }
      const cr = res.headers.get('content-range') || '';
      const m = cr.match(/\/(\d+)$/);
      const count = m ? Number(m[1]) : undefined;
      const data = await res.json();
      if (signal?.aborted) return;

      const cleanRows = (Array.isArray(data) ? (data as SpanishMovieRow[]) : []).filter((row) => {
        const tags = Array.isArray(row.tags) ? row.tags : [];
        if (tags.includes('cine-spam') || tags.includes('indice:spam')) return false;
        return !isVideoMarkedUnplayable(row.video_id) && isSpanishOrSubtitledFilm(row);
      });
      setMovies((prev) => {
        if (!append) return cleanRows;
        const seen = new Set(prev.map((p) => p.video_id));
        return [...prev, ...cleanRows.filter((r) => !seen.has(r.video_id))];
      });
      if (typeof count === 'number') setTotalForActive(count);
    } catch (err: any) {
      if (err?.name === 'AbortError' || signal?.aborted) return;
      if (!append) setMovies([]);
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    const delayMs = query.trim().length > 0 ? 280 : 0;
    const timer = window.setTimeout(() => {
      void fetchMoviesPage(0, false, controller.signal);
    }, delayMs);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [genreId, query]);

  const hasMore = movies.length < totalForActive;
  const headerTotal = genreCounts.all ?? totalForActive;

  return (
    <section className="smov-section" aria-label="Películas Completas en Español">
      <div className="smov-head">
        <div className="smov-head-left">
          <span className="smov-icon-box">
            <Film size={17} color="#7dd3fc" />
          </span>
          <div>
            <div className="smov-title-row">
              <h2>Películas Completas en Español</h2>
              {headerTotal > 0 && (
                <span className="smov-count-pill">{headerTotal.toLocaleString('es-AR')}</span>
              )}
            </div>
            <span>
              Mostrando {movies.length} de {totalForActive.toLocaleString('es-AR')} largometrajes verificados (+65 min)
            </span>
          </div>
        </div>

        <div className="smov-search-wrap">
          <Search size={13} color="rgba(226, 232, 240, 0.7)" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar película…"
            aria-label="Buscar película en español"
          />
        </div>
      </div>

      <div className="smov-genres" role="tablist" aria-label="Géneros de películas">
        {GENRE_FILTERS.map((g) => {
          const cnt = genreCounts[g.id];
          return (
            <button
              key={g.id}
              type="button"
              role="tab"
              aria-selected={genreId === g.id}
              className={`smov-genre-pill ${genreId === g.id ? 'active' : ''}`}
              onClick={() => setGenreId(g.id)}
            >
              <span>{g.label}</span>
              {typeof cnt === 'number' && (
                <em className="smov-genre-cnt">{cnt.toLocaleString('es-AR')}</em>
              )}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="smov-loading">Cargando películas completas en español…</div>
      ) : movies.length === 0 ? (
        <div className="smov-loading">No encontramos películas para ese filtro. Probá con otro género.</div>
      ) : (
        <>
          <div className="smov-grid">
            {movies.map((m) => {
              const thumb = m.thumbnail_url || `https://i.ytimg.com/vi/${m.video_id}/hqdefault.jpg`;
              const watchUrl = `https://www.youtube.com/watch?v=${m.video_id}`;
              const handlePlayMovie = () => {
                if (onSelectMovie) {
                  onSelectMovie({
                    videoId: m.video_id,
                    title: m.title,
                    author: m.creator_name || 'Cine YOUAPP',
                    thumbnailUrl: thumb
                  });
                } else {
                  navigate(`/mitv?add=${encodeURIComponent(watchUrl)}`);
                }
              };
              return (
                <article
                  key={m.video_id}
                  className="smov-card"
                  role="button"
                  tabIndex={0}
                  onClick={handlePlayMovie}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handlePlayMovie();
                    }
                  }}
                >
                  <div className="smov-thumb">
                    <img src={thumb} alt={m.title} loading="lazy" referrerPolicy="no-referrer" />
                    <div className="smov-scrim" />
                    {m.duration_text && <span className="smov-dur">{m.duration_text}</span>}
                    <button
                      type="button"
                      className="smov-share-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        void shareContentUniversal({
                          title: `${m.title} · Cine en YOUAPP`,
                          text: `Mirá esta película completa en español gratis en YOUAPP TV`,
                          url: `https://youapptv.com/mitv?add=${encodeURIComponent(watchUrl)}`,
                          thumbnailUrl: thumb,
                          subtitle: m.creator_name || 'Películas en Español',
                          badge: 'CINE EN YOUAPP'
                        });
                      }}
                      title="Compartir película"
                      aria-label={`Compartir ${m.title}`}
                    >
                      <Share2 size={12} />
                    </button>
                    <span className="smov-play-dot">
                      <Play size={13} fill="#ffffff" color="#ffffff" />
                    </span>
                  </div>
                  <div className="smov-meta">
                    <strong>{m.title}</strong>
                    <span>{m.creator_name || 'Cine en Español'}</span>
                  </div>
                </article>
              );
            })}
          </div>

          {hasMore && (
            <div className="smov-more-wrap">
              <button
                type="button"
                className="smov-more-btn"
                disabled={loadingMore}
                onClick={() => void fetchMoviesPage(movies.length, true)}
                aria-label="Cargar 100 películas más"
                title={`Cargar 100 más (${movies.length} de ${totalForActive})`}
              >
                <ChevronDown size={18} />
              </button>
            </div>
          )}
        </>
      )}

      <style>{`
        .smov-section {
          margin: 20px 0 22px;
          padding: 16px;
          border-radius: 22px;
          border: 1px solid rgba(125, 211, 252, 0.24);
          background: linear-gradient(150deg, rgba(16, 24, 42, 0.8), rgba(9, 13, 24, 0.88));
          backdrop-filter: blur(20px);
          -webkit-backdrop-filter: blur(20px);
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .smov-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          flex-wrap: wrap;
        }
        .smov-head-left {
          display: flex;
          align-items: center;
          gap: 11px;
        }
        .smov-icon-box {
          width: 34px;
          height: 34px;
          border-radius: 11px;
          background: rgba(10, 132, 255, 0.22);
          border: 1px solid rgba(125, 211, 252, 0.42);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .smov-title-row {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }
        .smov-head h2 {
          margin: 0;
          font-size: 17px;
          font-weight: 820;
          color: #ffffff;
          letter-spacing: -0.02em;
        }
        .smov-head-left > div > span {
          font-size: 12px;
          color: rgba(203, 213, 225, 0.78);
        }
        .smov-count-pill {
          padding: 2px 9px;
          border-radius: 999px;
          background: rgba(10, 132, 255, 0.28);
          border: 1px solid rgba(125, 211, 252, 0.48);
          color: #e0f2fe;
          font-size: 11px;
          font-weight: 780;
        }
        .smov-search-wrap {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          padding: 0 11px;
          height: 34px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.06);
          min-width: 190px;
        }
        .smov-search-wrap input {
          border: 0;
          background: transparent;
          color: #ffffff;
          font-size: 12.5px;
          outline: none;
          width: 100%;
        }
        .smov-genres {
          display: flex;
          flex-wrap: nowrap;
          align-items: center;
          gap: 7px;
          overflow-x: auto;
          overflow-y: hidden;
          scrollbar-width: none;
          -ms-overflow-style: none;
          -webkit-overflow-scrolling: touch;
          padding-bottom: 2px;
        }
        .smov-genres::-webkit-scrollbar {
          display: none;
        }
        .smov-genre-pill {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 6px 12px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.05);
          color: rgba(226, 232, 240, 0.85);
          font-size: 12px;
          font-weight: 680;
          cursor: pointer;
          flex-shrink: 0;
          white-space: nowrap;
        }
        .smov-genre-pill.active {
          border-color: rgba(100, 210, 255, 0.68);
          background: rgba(10, 132, 255, 0.32);
          color: #ffffff;
        }
        .smov-genre-cnt {
          font-style: normal;
          font-size: 10.5px;
          font-weight: 760;
          padding: 1px 6px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.12);
          color: #bae6fd;
        }
        .smov-loading {
          padding: 18px 0;
          text-align: center;
          font-size: 12.5px;
          color: rgba(203, 213, 225, 0.76);
        }
        .smov-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 12px;
        }
        .smov-card {
          border-radius: 15px;
          overflow: hidden;
          border: 1px solid rgba(255, 255, 255, 0.12);
          background: rgba(255, 255, 255, 0.04);
          cursor: pointer;
          transition: transform 0.16s ease, border-color 0.16s ease;
        }
        .smov-card:hover {
          transform: translateY(-2px);
          border-color: rgba(100, 210, 255, 0.5);
        }
        .smov-thumb {
          position: relative;
          aspect-ratio: 16 / 9;
          background: #0b1120;
          overflow: hidden;
        }
        .smov-thumb img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .smov-scrim {
          position: absolute;
          inset: 0;
          background: linear-gradient(180deg, rgba(7, 10, 19, 0.12) 0%, rgba(7, 10, 19, 0.78) 100%);
        }
        .smov-dur {
          position: absolute;
          bottom: 7px;
          left: 8px;
          padding: 2px 7px;
          border-radius: 6px;
          background: rgba(7, 10, 19, 0.82);
          color: #ffffff;
          font-size: 10.5px;
          font-weight: 760;
        }
        .smov-share-btn {
          position: absolute;
          top: 8px;
          right: 8px;
          width: 26px;
          height: 26px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.24);
          background: rgba(7, 10, 19, 0.65);
          color: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
        }
        .smov-play-dot {
          position: absolute;
          bottom: 7px;
          right: 8px;
          width: 28px;
          height: 28px;
          border-radius: 999px;
          background: rgba(10, 132, 255, 0.9);
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }
        .smov-meta {
          padding: 9px 11px 11px;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .smov-meta strong {
          font-size: 12.5px;
          font-weight: 740;
          color: #ffffff;
          line-height: 1.3;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
        .smov-meta span {
          font-size: 11px;
          color: rgba(186, 230, 253, 0.74);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .smov-more-wrap {
          display: flex;
          justify-content: center;
        }
        .smov-more-btn {
          width: 44px;
          height: 32px;
          border-radius: 999px;
          border: 1px solid rgba(125, 211, 252, 0.36);
          background: rgba(16, 28, 50, 0.82);
          color: #e0f2fe;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
        }
        .smov-more-btn:disabled {
          opacity: 0.5;
          cursor: wait;
        }
        @media (max-width: 820px) {
          .smov-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
        @media (max-width: 520px) {
          .smov-grid {
            grid-template-columns: minmax(0, 1fr);
          }
        }
      `}</style>
    </section>
  );
}

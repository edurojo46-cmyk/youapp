import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  Play,
  Radio,
  Search,
  Share2,
  Sparkles,
  Star,
  Trash2,
  Tv
} from 'lucide-react';
import { YouAppOfficialLogo } from '../components/ui/YouAppOfficialLogo';
import { TvUserSessionMenu } from '../components/tv/TvUserSessionMenu';
import { AtlasBuildSignalBox } from '../components/tv/AtlasBuildSignalBox';
import { SignalStoriesRail } from '../components/tv/SignalStoriesRail';
import {
  SignalClipboardBanner,
  SignalCopyPasteButtons
} from '../components/tv/SignalCopyPasteOverlay';
import { SpanishMoviesCatalogSection } from '../components/tv/SpanishMoviesCatalogSection';
import {
  SignalMosaicCover,
  extractSignalScheduleThumbs
} from '../components/tv/SignalMosaicCover';
import { shareContentUniversal } from '../components/ui/GlobalShareSheet';
import {
  FAVORITE_SIGNALS_CHANGED_EVENT,
  SIGNALS_100_CATALOG,
  SIGNALS_100_THEMES,
  findSignal100ById,
  loadFavoriteSignalIds,
  toggleFavoriteSignalId,
  type Signal100ThemeId
} from '../lib/tv/signals100Catalog';
import { findCuratedSignalById } from '../lib/tv/curatedSignalsCatalog';
import { listSwitchableSignals, type UserSignalSummary } from '../lib/tv/associationsService';
import { useSignalStore } from '../lib/tv/signalStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { loadCloudBranding } from '../lib/tv/signalPersistence';

type SignalBrandingEntry = {
  avatarDataUrl?: string;
  coverDataUrl?: string;
};

function readLocalSignalBranding(): Record<string, SignalBrandingEntry> {
  try {
    const raw = localStorage.getItem('youapp_signal_branding_v1');
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export default function SignalsDirectoryPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const railRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const activeSignal = useSignalStore((s) => s.activeSignal);
  const savedSignalsById = useSignalStore((s) => s.savedSignalsById);
  const removeSavedSignal = useSignalStore((s) => s.removeSavedSignal);
  const [hoveredThumb, setHoveredThumb] = useState<string>('');
  const [showBuildSignal, setShowBuildSignal] = useState(false);

  const scrollThemeRail = (themeId: string, dir: -1 | 1) => {
    const el = railRefs.current[themeId];
    if (!el) return;
    const step = Math.max(260, Math.round(el.clientWidth * 0.78));
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  };

  const [cloudUserSignals, setCloudUserSignals] = useState<UserSignalSummary[]>([]);
  const userSignals = useMemo<UserSignalSummary[]>(() => {
    const out: UserSignalSummary[] = [];
    const seenIds = new Set<string>();
    const seenNames = new Set<string>();
    const pushIfNew = (sig: UserSignalSummary) => {
      const idKey = String(sig.id || '').trim().toLowerCase();
      const clientKey = String(sig.clientSignalId || '').trim().toLowerCase();
      const nameKey = String(sig.name || '').trim().toLowerCase();
      if ((idKey && seenIds.has(idKey)) || (clientKey && seenIds.has(clientKey))) return;
      if (nameKey && seenNames.has(nameKey)) return;
      if (idKey) seenIds.add(idKey);
      if (clientKey) seenIds.add(clientKey);
      if (nameKey) seenNames.add(nameKey);
      out.push(sig);
    };
    const localSaved = Object.values(savedSignalsById || {})
      .filter((s) => s && s.id && Array.isArray(s.schedule) && s.schedule.length > 0)
      .sort((a, b) => String((b as any).updated_at || '').localeCompare(String((a as any).updated_at || '')));
    for (const s of localSaved) {
      pushIfNew({
        id: s.id,
        clientSignalId: s.id,
        name: s.name || 'Mi Señal',
        prompt: (s as any).prompt || `${s.schedule.length} videos`,
        mainTopic: (s as any).prompt || 'Mi Señal',
        isOwner: true,
        isPublic: true,
        updatedAt: (s as any).updated_at || new Date().toISOString()
      } as UserSignalSummary);
    }
    for (const c of cloudUserSignals) {
      pushIfNew(c);
    }
    return out;
  }, [cloudUserSignals, savedSignalsById]);
  const [signalBranding, setSignalBranding] = useState<Record<string, SignalBrandingEntry>>(() =>
    readLocalSignalBranding()
  );
  const [themeFilter, setThemeFilter] = useState<'all' | 'favorites' | Signal100ThemeId>('all');
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('q') || '');
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadFavoriteSignalIds());

  useEffect(() => {
    const qParam = searchParams.get('q');
    if (qParam !== null) {
      setSearchQuery(qParam);
    }
  }, [searchParams]);

  useEffect(() => {
    const syncFavs = () => setFavoriteIds(loadFavoriteSignalIds());
    window.addEventListener(FAVORITE_SIGNALS_CHANGED_EVENT, syncFavs);
    return () => window.removeEventListener(FAVORITE_SIGNALS_CHANGED_EVENT, syncFavs);
  }, []);

  const favoriteSignals = useMemo(
    () =>
      favoriteIds
        .map((id) => SIGNALS_100_CATALOG.find((s) => s.id === id))
        .filter((s): s is (typeof SIGNALS_100_CATALOG)[number] => Boolean(s)),
    [favoriteIds]
  );

  useEffect(() => {
    let active = true;
    void listSwitchableSignals()
      .then((list) => {
        if (active && Array.isArray(list)) setCloudUserSignals(list);
      })
      .catch(() => {});

    void loadCloudBranding()
      .then((cloudMap) => {
        if (!active || !cloudMap || Object.keys(cloudMap).length === 0) return;
        setSignalBranding((prev) => ({ ...cloudMap, ...prev }));
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const getOwnSignalThumb = (sig: UserSignalSummary): string => {
    const branding = signalBranding[sig.id] || signalBranding[sig.clientSignalId] || {};
    if (branding.coverDataUrl) return branding.coverDataUrl;
    if (branding.avatarDataUrl) return branding.avatarDataUrl;
    const stored =
      savedSignalsById?.[sig.id] ||
      savedSignalsById?.[sig.clientSignalId] ||
      (activeSignal && (activeSignal.id === sig.id || activeSignal.id === sig.clientSignalId)
        ? activeSignal
        : null);
    const firstItem = stored?.schedule?.[0]?.contentItem as
      | { thumbnailUrl?: string; thumbnail?: string; providerId?: string; id?: string }
      | undefined;
    if (firstItem?.thumbnailUrl) return firstItem.thumbnailUrl;
    if (firstItem?.thumbnail) return firstItem.thumbnail;
    const ytId = firstItem?.providerId || firstItem?.id || '';
    if (/^[A-Za-z0-9_-]{11}$/.test(ytId)) {
      return `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
    }
    const curated = findCuratedSignalById(sig.id) || findCuratedSignalById(sig.name);
    if (curated?.coverVideoId) return `https://i.ytimg.com/vi/${curated.coverVideoId}/hqdefault.jpg`;
    const cat100 = findSignal100ById(sig.id) || findSignal100ById(sig.name);
    if (cat100?.coverVideoId) return `https://i.ytimg.com/vi/${cat100.coverVideoId}/hqdefault.jpg`;
    return '';
  };

  const getOwnSignalThumbs = (sig: UserSignalSummary): string[] => {
    const branding = signalBranding[sig.id] || signalBranding[sig.clientSignalId] || {};
    if (branding.coverDataUrl) return [branding.coverDataUrl];
    if (branding.avatarDataUrl) return [branding.avatarDataUrl];
    const stored =
      savedSignalsById?.[sig.id] ||
      savedSignalsById?.[sig.clientSignalId] ||
      (activeSignal && (activeSignal.id === sig.id || activeSignal.id === sig.clientSignalId)
        ? activeSignal
        : null);
    const scheduleThumbs = extractSignalScheduleThumbs(stored?.schedule as any, 3);
    if (scheduleThumbs.length > 0) return scheduleThumbs;
    const single = getOwnSignalThumb(sig);
    return single ? [single] : [];
  };

  const filteredSignals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return SIGNALS_100_CATALOG.filter((s) => {
      if (themeFilter === 'favorites' && !favoriteIds.includes(s.id)) return false;
      if (themeFilter !== 'all' && themeFilter !== 'favorites' && s.theme !== themeFilter) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.subtitle.toLowerCase().includes(q) ||
        s.videos.some(
          (v) => v.title.toLowerCase().includes(q) || v.channel.toLowerCase().includes(q)
        )
      );
    });
  }, [themeFilter, searchQuery, favoriteIds]);

  const activeAmbientThumb = useMemo(() => {
    if (hoveredThumb) return hoveredThumb;
    const activeFirst = activeSignal?.schedule?.[0]?.contentItem as
      | { thumbnailUrl?: string; providerId?: string; id?: string }
      | undefined;
    if (activeFirst?.thumbnailUrl) return activeFirst.thumbnailUrl;
    const ytId = activeFirst?.providerId || activeFirst?.id || '';
    if (/^[A-Za-z0-9_-]{11}$/.test(ytId)) {
      return `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
    }
    const firstCat = SIGNALS_100_CATALOG[0];
    return firstCat?.coverVideoId
      ? `https://i.ytimg.com/vi/${firstCat.coverVideoId}/hqdefault.jpg`
      : '';
  }, [hoveredThumb, activeSignal]);

  return (
    <div className="sd-page">
      <div
        className="sd-bg"
        aria-hidden="true"
        style={activeAmbientThumb ? { backgroundImage: `url(${activeAmbientThumb})` } : undefined}
      />
      <div className="sd-veil" aria-hidden="true" />

      <header className="sd-topbar">
        <div className="sd-topbar-left">
          <button
            type="button"
            className="sd-logo-btn"
            onClick={() => navigate('/')}
            title="Inicio YOUAPP TV"
          >
            <YouAppOfficialLogo theme="dark" />
          </button>
          <span className="sd-brand-pill">SEÑALES</span>
        </div>

        <nav className="sd-nav" aria-label="Navegación principal">
          <button type="button" className="sd-nav-btn active" onClick={() => navigate('/senales')}>
            SEÑALES
          </button>
          <button type="button" className="sd-nav-btn" onClick={() => navigate('/mitv')}>
            MITV
          </button>
          <button type="button" className="sd-nav-btn" onClick={() => navigate('/youmusic')}>
            YOU MUSIC
          </button>
          <button type="button" className="sd-nav-btn" onClick={() => navigate('/lecturas')}>
            LECTURAS
          </button>
          <button type="button" className="sd-nav-btn" onClick={() => navigate('/my-lists')}>
            MIS LISTAS
          </button>
          <button type="button" className="sd-nav-btn" onClick={() => navigate('/perfil')}>
            MI PERFIL
          </button>
          <button
            type="button"
            className="sd-nav-btn"
            onClick={() => navigate('/search')}
            aria-label="Buscar"
            style={{ display: 'inline-flex', alignItems: 'center', padding: '7px 10px' }}
          >
            <Search size={15} />
          </button>
        </nav>

        <TvUserSessionMenu variant="glass" />
      </header>

      <main className="sd-main">
        {/* 1. APARTADO GRANDE Y PROTAGONISTA: MIS SEÑALES */}
        <section className="sd-my-signals-hero" aria-label="Mis Señales">
          <div className="sd-my-hero-head">
            <div className="sd-my-hero-title">
              <div className="sd-my-hero-ico">
                <Radio size={20} color="#7dd3fc" />
              </div>
              <div>
                <div className="sd-my-hero-row">
                  <h1>Mis Señales</h1>
                  <span className="sd-my-count">{Math.max(1, userSignals.length)}</span>
                </div>
                <p>Tus canales propios al aire — tocá cualquiera para entrar directo a emitir y ver tus repetidoras.</p>
              </div>
            </div>

            <div className="sd-my-hero-actions">
              <button
                type="button"
                className="sd-my-primary-btn"
                onClick={() => navigate('/misenal1')}
              >
                <Play size={14} fill="#ffffff" color="#ffffff" />
                <span>Abrir Mi Señal</span>
              </button>
              <button
                type="button"
                className="sd-my-secondary-btn"
                onClick={() => setShowBuildSignal((v) => !v)}
                aria-expanded={showBuildSignal}
                title="Armar señales con ATLAS"
              >
                <Sparkles size={13} color="#7dd3fc" />
                <span>Armar señales</span>
              </button>
              <button
                type="button"
                className="sd-my-secondary-btn"
                onClick={() => navigate('/repetidoras')}
              >
                <Compass size={13} />
                <span>Repetidoras</span>
              </button>
              <button
                type="button"
                className="sd-my-secondary-btn"
                onClick={() => navigate('/create-signal')}
              >
                <span>+ Nueva señal</span>
              </button>
            </div>
          </div>

          {showBuildSignal && (
            <div style={{ marginBottom: 14 }}>
              <AtlasBuildSignalBox
                compact
                onSignalLaunched={() => setShowBuildSignal(false)}
              />
            </div>
          )}

          <div className="sd-my-grid">
            {userSignals.length > 0 ? (
              userSignals.map((sig, sigIdx) => {
                const coverThumbs = getOwnSignalThumbs(sig);
                const coverSrc = coverThumbs[0] || '';
                const dialCode = `CH ${String(sigIdx + 1).padStart(2, '0')}`;
                const isLocalSaved = Boolean(savedSignalsById?.[sig.id]);
                return (
                  <div
                    key={sig.id}
                    role="button"
                    tabIndex={0}
                    className="sd-my-card"
                    onMouseEnter={() => {
                      if (coverSrc) setHoveredThumb(coverSrc);
                    }}
                    onClick={() => {
                      usePlayerStore.getState().setIsMuted(false, true);
                      navigate(`/misenal1?signal=${encodeURIComponent(sig.id)}`);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        navigate(`/misenal1?signal=${encodeURIComponent(sig.id)}`);
                      }
                    }}
                  >
                    <div className="sd-my-card-cover">
                      {coverThumbs.length > 0 ? (
                        <SignalMosaicCover thumbs={coverThumbs} alt={sig.name} />
                      ) : (
                        <div className="sd-my-card-fallback">
                          <Tv size={28} color="#7dd3fc" />
                        </div>
                      )}
                      <div className="sd-card-scrim" />
                      <span className="sd-badge-left">
                        <span className="sd-live-dot" aria-hidden="true" />
                        <span>{dialCode} · AL AIRE</span>
                      </span>
                      <div className="sd-top-actions">
                        <SignalCopyPasteButtons
                          signalId={sig.id}
                          signalName={sig.name}
                          canPaste
                        />
                        <button
                          type="button"
                          className="sd-fav-btn"
                          aria-label={`Compartir ${sig.name}`}
                          title="Compartir esta señal"
                          onClick={(e) => {
                            e.stopPropagation();
                            const url = `${window.location.origin}/misenal1?signal=${encodeURIComponent(sig.id)}&sharedSignal=1`;
                            void shareContentUniversal({
                              title: `${sig.name} · Mi señal en YOUAPP`,
                              text: sig.mainTopic || 'Mirá mi señal en YOUAPP TV',
                              url,
                              thumbnailUrl: coverSrc,
                              subtitle: 'YOUAPP TV',
                              badge: 'MI SEÑAL EN YOUAPP'
                            });
                          }}
                        >
                          <Share2 size={12} color="#ffffff" />
                        </button>
                        {isLocalSaved && (
                          <button
                            type="button"
                            className="sd-fav-btn"
                            aria-label={`Quitar ${sig.name} de guardadas`}
                            title="Quitar de mis señales guardadas"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeSavedSignal(sig.id);
                            }}
                          >
                            <Trash2 size={12} color="#fca5a5" />
                          </button>
                        )}
                      </div>
                      <div className="sd-card-footer">
                        <div className="sd-card-info">
                          <strong style={{ fontSize: 15 }}>{sig.name}</strong>
                          <span>{sig.mainTopic || 'Tu señal personal en vivo'}</span>
                        </div>
                        <span className="sd-play-circle" style={{ width: 34, height: 34 }}>
                          <Play size={15} fill="#fff" color="#fff" />
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            ) : (
              <div
                role="button"
                tabIndex={0}
                className="sd-my-card"
                onClick={() => navigate('/misenal1')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    navigate('/misenal1');
                  }
                }}
              >
                <div className="sd-my-card-cover">
                  {activeSignal?.schedule?.[0]?.contentItem?.thumbnailUrl ? (
                    <img
                      src={activeSignal.schedule[0].contentItem.thumbnailUrl}
                      alt={activeSignal.name || 'Mi Señal'}
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="sd-my-card-fallback">
                      <Radio size={30} color="#7dd3fc" />
                    </div>
                  )}
                  <div className="sd-card-scrim" />
                  <span className="sd-badge-left">
                    <Radio size={11} color="#64d2ff" />
                    <span>MI SEÑAL PRINCIPAL</span>
                  </span>
                  {activeSignal?.id && (
                    <div className="sd-top-actions">
                      <SignalCopyPasteButtons
                        signalId={activeSignal.id}
                        signalName={activeSignal.name || 'Mi Señal en YOUAPP'}
                        canPaste
                      />
                    </div>
                  )}
                  <div className="sd-card-footer">
                    <div className="sd-card-info">
                      <strong style={{ fontSize: 15 }}>{activeSignal?.name || 'Mi Señal en YOUAPP'}</strong>
                      <span>Tocá para entrar a tu señal en vivo y gestionar repetidoras</span>
                    </div>
                    <span className="sd-play-circle" style={{ width: 34, height: 34 }}>
                      <Play size={15} fill="#fff" color="#fff" />
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 1B. HISTORIAS CON SEÑAL ("Una historia para todos. Una señal para vos.") */}
        <SignalStoriesRail
          signals={userSignals.map((s) => ({ id: s.id, name: s.name }))}
        />
        <SignalClipboardBanner
          onCreatedNew={(sigId) => navigate(`/misenal1?signal=${encodeURIComponent(sigId)}`)}
        />
        <SpanishMoviesCatalogSection />

        {/* 1B. SEÑALES FAVORITAS FIJADAS */}
        {favoriteSignals.length > 0 && (
          <section className="sd-section" aria-label="Tus señales favoritas">
            <div className="sd-sec-head">
              <h2>⭐ Tus señales favoritas ({favoriteSignals.length})</h2>
              <span>Fijadas arriba para entrar en 1 toque</span>
            </div>
            <div className="sd-grid">
              {favoriteSignals.map((sig) => {
                const coverSrc = sig.coverVideoId
                  ? `https://i.ytimg.com/vi/${sig.coverVideoId}/hqdefault.jpg`
                  : '';
                return (
                  <div
                    key={`fav-${sig.id}`}
                    className="sd-card has-cover"
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      usePlayerStore.getState().setIsMuted(false, true);
                      navigate(`/misenal1?signal=${encodeURIComponent(sig.id)}`);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        navigate(`/misenal1?signal=${encodeURIComponent(sig.id)}`);
                      }
                    }}
                  >
                    <div className="sd-card-cover">
                      {coverSrc && (
                        <img src={coverSrc} alt={sig.title} loading="lazy" referrerPolicy="no-referrer" />
                      )}
                      <div className="sd-card-scrim" />
                      <span className="sd-badge-left" style={{ borderColor: sig.accent }}>
                        <Radio size={11} color="#64d2ff" />
                        <span>Favorita</span>
                      </span>
                      <div className="sd-top-actions">
                        <SignalCopyPasteButtons
                          signalId={sig.id}
                          signalName={sig.title}
                          canPaste={false}
                        />
                        <button
                          type="button"
                          className="sd-fav-btn is-fav"
                          aria-label={`Quitar ${sig.title} de favoritas`}
                          title="Quitar de favoritas"
                          onClick={(e) => {
                            e.stopPropagation();
                            setFavoriteIds(toggleFavoriteSignalId(sig.id).ids);
                          }}
                        >
                          <Star size={12} fill="#fbbf24" color="#fbbf24" />
                        </button>
                      </div>
                      <div className="sd-card-footer">
                        <div className="sd-card-info">
                          <strong>{sig.title}</strong>
                          <span>{sig.subtitle}</span>
                        </div>
                        <span className="sd-play-circle">
                          <Play size={13} fill="#fff" color="#fff" />
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* 3. CATÁLOGO DE 100 SEÑALES TEMÁTICAS */}
        <section className="sd-section" aria-label="100 Señales Temáticas">
          <div className="sd-sec-head">
            <h2>100 Señales Temáticas ({filteredSignals.length})</h2>
            <span>3 temáticas complementarias · 10 videos reales por señal</span>
          </div>

          <div className="sd-chips" role="tablist" aria-label="Filtrar por temática">
            <button
              type="button"
              role="tab"
              aria-selected={themeFilter === 'all'}
              className={`sd-chip ${themeFilter === 'all' ? 'active' : ''}`}
              onClick={() => setThemeFilter('all')}
            >
              <span>Todas</span>
              <em>{SIGNALS_100_CATALOG.length}</em>
            </button>
            {favoriteIds.length > 0 && (
              <button
                type="button"
                role="tab"
                aria-selected={themeFilter === 'favorites'}
                className={`sd-chip ${themeFilter === 'favorites' ? 'active' : ''}`}
                onClick={() => setThemeFilter('favorites')}
              >
                <Star size={11} fill="#fbbf24" color="#fbbf24" />
                <span>Favoritas</span>
                <em>{favoriteSignals.length}</em>
              </button>
            )}
            {SIGNALS_100_THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={themeFilter === t.id}
                className={`sd-chip ${themeFilter === t.id ? 'active' : ''}`}
                onClick={() => setThemeFilter(t.id)}
              >
                <span>{t.shortLabel}</span>
                <em>{t.count}</em>
              </button>
            ))}
          </div>

          <div className="sd-search">
            <Search size={14} color="rgba(245,245,247,0.58)" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar entre las 100 señales (ej. Roma, Rock Nacional, Fútbol, Cocina…)"
              aria-label="Buscar señales"
            />
          </div>

          {themeFilter === 'all' && !searchQuery.trim() ? (
            <div className="sd-rails-stack">
              {SIGNALS_100_THEMES.map((theme) => {
                const themeSignals = SIGNALS_100_CATALOG.filter((s) => s.theme === theme.id);
                return (
                  <div key={theme.id} className="sd-theme-rail-block">
                    <div className="sd-theme-rail-head">
                      <div>
                        <h3>{theme.label}</h3>
                        <span>{themeSignals.length} señales listas para sintonizar</span>
                      </div>
                      <div className="sd-theme-rail-ctrls">
                        <button
                          type="button"
                          className="sd-rail-arrow"
                          onClick={() => scrollThemeRail(theme.id, -1)}
                          aria-label={`Anterior en ${theme.shortLabel}`}
                        >
                          <ChevronLeft size={15} />
                        </button>
                        <button
                          type="button"
                          className="sd-rail-arrow"
                          onClick={() => scrollThemeRail(theme.id, 1)}
                          aria-label={`Siguiente en ${theme.shortLabel}`}
                        >
                          <ChevronRight size={15} />
                        </button>
                        <button
                          type="button"
                          className="sd-rail-all-btn"
                          onClick={() => setThemeFilter(theme.id)}
                        >
                          Ver todas
                        </button>
                      </div>
                    </div>
                    <div
                      ref={(el) => {
                        railRefs.current[theme.id] = el;
                      }}
                      className="sd-hrail"
                    >
                      {themeSignals.map((sig, idx) => {
                        const coverSrc = sig.coverVideoId
                          ? `https://i.ytimg.com/vi/${sig.coverVideoId}/hqdefault.jpg`
                          : '';
                        const dialNum = String(idx + 1).padStart(2, '0');
                        const isFav = favoriteIds.includes(sig.id);
                        return (
                          <div
                            key={sig.id}
                            role="button"
                            tabIndex={0}
                            className="sd-card has-cover sd-rail-card"
                            onMouseEnter={() => {
                              if (coverSrc) setHoveredThumb(coverSrc);
                            }}
                            onClick={() => {
                              usePlayerStore.getState().setIsMuted(false, true);
                              navigate(`/misenal1?signal=${encodeURIComponent(sig.id)}`);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                usePlayerStore.getState().setIsMuted(false, true);
                                navigate(`/misenal1?signal=${encodeURIComponent(sig.id)}`);
                              }
                            }}
                            title={`${sig.title} · ${sig.subtitle}`}
                          >
                            <div className="sd-card-cover">
                              {coverSrc && (
                                <img src={coverSrc} alt={sig.title} loading="lazy" referrerPolicy="no-referrer" />
                              )}
                              <div className="sd-card-scrim" />
                              <span className="sd-badge-left" style={{ borderColor: sig.accent }}>
                                <span className="sd-dial-num">CH {dialNum}</span>
                                <span>{theme.shortLabel}</span>
                              </span>
                              <div className="sd-top-actions">
                                <button
                                  type="button"
                                  className="sd-fav-btn"
                                  aria-label={`Compartir señal ${sig.title}`}
                                  title="Compartir esta señal"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const url = `${window.location.origin}/misenal1?signal=${encodeURIComponent(sig.id)}&sharedSignal=1`;
                                    void shareContentUniversal({
                                      title: `${sig.title} · Señal en YOUAPP`,
                                      text: sig.subtitle,
                                      url,
                                      thumbnailUrl: coverSrc,
                                      subtitle: `${sig.videos.length} videos · YOUAPP TV`,
                                      badge: 'MI SEÑAL EN YOUAPP'
                                    });
                                  }}
                                >
                                  <Share2 size={12} color="#ffffff" />
                                </button>
                                <button
                                  type="button"
                                  className={`sd-fav-btn ${isFav ? 'is-fav' : ''}`}
                                  aria-label={isFav ? `Quitar ${sig.title} de favoritas` : `Fijar ${sig.title} en favoritas`}
                                  title={isFav ? 'Quitar de favoritas' : 'Fijar en favoritas'}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setFavoriteIds(toggleFavoriteSignalId(sig.id).ids);
                                  }}
                                >
                                  <Star size={12} fill={isFav ? '#fbbf24' : 'none'} color={isFav ? '#fbbf24' : '#ffffff'} />
                                </button>
                                <SignalCopyPasteButtons
                                  signalId={sig.id}
                                  signalName={sig.title}
                                  canPaste={false}
                                />
                              </div>
                              <div className="sd-card-footer">
                                <div className="sd-card-info">
                                  <strong>{sig.title}</strong>
                                  <span>{sig.subtitle}</span>
                                </div>
                                <span className="sd-play-circle">
                                  <Play size={13} fill="#fff" color="#fff" />
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
          <div className="sd-grid">
            {filteredSignals.map((sig, idx) => {
              const coverSrc = sig.coverVideoId
                ? `https://i.ytimg.com/vi/${sig.coverVideoId}/hqdefault.jpg`
                : '';
              const dialNum = String(idx + 1).padStart(2, '0');
              const themeLabel =
                sig.theme === 'cultura'
                  ? 'Cultura & Saber'
                  : sig.theme === 'musica'
                    ? 'Música & Escena'
                    : 'Deportes & Mundo';
              const isFav = favoriteIds.includes(sig.id);
              return (
                <div
                  key={sig.id}
                  role="button"
                  tabIndex={0}
                  className="sd-card has-cover"
                  onMouseEnter={() => {
                    if (coverSrc) setHoveredThumb(coverSrc);
                  }}
                  onClick={() => {
                    usePlayerStore.getState().setIsMuted(false, true);
                    navigate(`/misenal1?signal=${encodeURIComponent(sig.id)}`);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      navigate(`/misenal1?signal=${encodeURIComponent(sig.id)}`);
                    }
                  }}
                  title={`${sig.title} · ${sig.subtitle}`}
                >
                  <div className="sd-card-cover">
                    {coverSrc && (
                      <img src={coverSrc} alt={sig.title} loading="lazy" referrerPolicy="no-referrer" />
                    )}
                    <div className="sd-card-scrim" />
                    <span className="sd-badge-left" style={{ borderColor: sig.accent }}>
                      <span className="sd-dial-num">CH {dialNum}</span>
                      <span>{themeLabel}</span>
                    </span>
                    <div className="sd-top-actions">
                      <button
                        type="button"
                        className="sd-fav-btn"
                        aria-label={`Compartir señal ${sig.title}`}
                        title="Compartir esta señal"
                        onClick={(e) => {
                          e.stopPropagation();
                          const url = `${window.location.origin}/misenal1?signal=${encodeURIComponent(sig.id)}&sharedSignal=1`;
                          void shareContentUniversal({
                            title: `${sig.title} · Señal en YOUAPP`,
                            text: sig.subtitle,
                            url,
                            thumbnailUrl: coverSrc,
                            subtitle: `${sig.videos.length} videos · YOUAPP TV`,
                            badge: 'MI SEÑAL EN YOUAPP'
                          });
                        }}
                      >
                        <Share2 size={12} color="#ffffff" />
                      </button>
                      <button
                        type="button"
                        className={`sd-fav-btn ${isFav ? 'is-fav' : ''}`}
                        aria-label={isFav ? `Quitar ${sig.title} de favoritas` : `Fijar ${sig.title} en favoritas`}
                        title={isFav ? 'Quitar de favoritas' : 'Fijar en favoritas'}
                        onClick={(e) => {
                          e.stopPropagation();
                          setFavoriteIds(toggleFavoriteSignalId(sig.id).ids);
                        }}
                      >
                        <Star size={12} fill={isFav ? '#fbbf24' : 'none'} color={isFav ? '#fbbf24' : '#ffffff'} />
                      </button>
                      <SignalCopyPasteButtons
                        signalId={sig.id}
                        signalName={sig.title}
                        canPaste={false}
                      />
                    </div>
                    <div className="sd-card-footer">
                      <div className="sd-card-info">
                        <strong>{sig.title}</strong>
                        <span>{sig.subtitle}</span>
                      </div>
                      <span className="sd-play-circle">
                        <Play size={13} fill="#fff" color="#fff" />
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          )}
        </section>
      </main>

      <style>{`
        .sd-page {
          position: relative;
          min-height: 100dvh;
          background: #0d111a;
          color: #f5f5f7;
          font-family: var(--you-font-sans, 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif);
          padding-bottom: 64px;
          overflow-x: clip;
        }
        .sd-bg {
          position: fixed;
          inset: 0;
          z-index: 0;
          background-color: #090d16;
          background-size: cover;
          background-position: center;
          filter: blur(44px) saturate(1.55) brightness(0.56);
          transform: scale(1.14) translateZ(0);
          transition: background-image 0.55s ease;
          pointer-events: none;
        }
        .sd-veil {
          position: fixed;
          inset: 0;
          z-index: 1;
          background:
            radial-gradient(circle at 20% 10%, rgba(10, 132, 255, 0.2), transparent 46%),
            linear-gradient(180deg, rgba(10, 14, 24, 0.34) 0%, rgba(8, 12, 22, 0.78) 100%);
          pointer-events: none;
        }
        .sd-live-dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: #ff453a;
          box-shadow: 0 0 8px rgba(255, 69, 58, 0.9);
          display: inline-block;
        }
        .sd-dial-num {
          font-weight: 850;
          color: #7dd3fc;
          letter-spacing: 0.04em;
        }
        .sd-topbar,
        .sd-main {
          position: relative;
          z-index: 2;
        }
        .sd-topbar {
          position: sticky;
          top: 0;
          z-index: 50;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 10px 22px;
          background: rgba(16, 20, 30, 0.65);
          backdrop-filter: saturate(180%) blur(22px);
          -webkit-backdrop-filter: saturate(180%) blur(22px);
          border-bottom: 1px solid rgba(255, 255, 255, 0.14);
        }
        .sd-topbar-left {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-shrink: 0;
        }
        .sd-logo-btn {
          background: transparent;
          border: 0;
          padding: 0;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
        }
        .sd-brand-pill {
          padding: 3px 10px;
          border-radius: 999px;
          background: rgba(0, 113, 227, 0.28);
          border: 1px solid rgba(100, 210, 255, 0.45);
          color: #d8f3ff;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.06em;
        }
        .sd-nav {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .sd-nav-btn {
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
        .sd-nav-btn:hover,
        .sd-nav-btn.active {
          background: rgba(255, 255, 255, 0.14);
          border-color: rgba(100, 210, 255, 0.45);
          color: #ffffff;
        }
        .sd-main {
          max-width: 1060px;
          margin: 0 auto;
          padding: 16px 16px 0;
          display: flex;
          flex-direction: column;
          gap: 20px;
        }
        .sd-my-signals-hero {
          border-radius: 22px;
          padding: 18px 18px 20px;
          background: linear-gradient(
            145deg,
            rgba(0, 113, 227, 0.24) 0%,
            rgba(18, 24, 38, 0.82) 55%,
            rgba(16, 185, 129, 0.14) 100%
          );
          border: 1px solid rgba(100, 210, 255, 0.36);
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.24), 0 14px 36px rgba(0, 0, 0, 0.34);
          backdrop-filter: blur(18px);
          -webkit-backdrop-filter: blur(18px);
          display: flex;
          flex-direction: column;
          gap: 14px;
        }
        .sd-my-hero-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 12px;
        }
        .sd-my-hero-title {
          display: flex;
          align-items: center;
          gap: 12px;
          min-width: 0;
          flex: 1;
        }
        .sd-my-hero-ico {
          width: 44px;
          height: 44px;
          border-radius: 14px;
          background: linear-gradient(135deg, rgba(0, 113, 227, 0.45), rgba(56, 189, 248, 0.2));
          border: 1px solid rgba(100, 210, 255, 0.48);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .sd-my-hero-row {
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .sd-my-hero-row h1 {
          margin: 0;
          font-size: 20px;
          font-weight: 800;
          color: #ffffff;
          line-height: 1.15;
        }
        .sd-my-count {
          padding: 2px 9px;
          border-radius: 999px;
          background: rgba(100, 210, 255, 0.22);
          border: 1px solid rgba(100, 210, 255, 0.45);
          color: #e0f2fe;
          font-size: 11.5px;
          font-weight: 800;
        }
        .sd-my-hero-title p {
          margin: 3px 0 0;
          font-size: 12.5px;
          color: rgba(245, 245, 247, 0.78);
          line-height: 1.35;
        }
        .sd-my-hero-actions {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }
        .sd-my-primary-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 9px 16px;
          border-radius: 999px;
          border: 0;
          background: linear-gradient(135deg, #0071e3 0%, #0a84ff 100%);
          color: #ffffff;
          font-size: 12.5px;
          font-weight: 750;
          cursor: pointer;
          box-shadow: 0 6px 18px rgba(0, 113, 227, 0.36);
        }
        .sd-my-secondary-btn {
          padding: 8px 14px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.24);
          background: rgba(255, 255, 255, 0.1);
          color: #ffffff;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
        }
        .sd-my-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
          gap: 14px;
        }
        .sd-my-card {
          border-radius: 18px;
          overflow: hidden;
          border: 1px solid rgba(100, 210, 255, 0.34);
          background: #0b101b;
          cursor: pointer;
          box-shadow: 0 10px 28px rgba(0, 0, 0, 0.32);
          transition: transform 0.18s ease, border-color 0.18s ease;
        }
        .sd-my-card:hover {
          transform: translateY(-2px);
          border-color: rgba(100, 210, 255, 0.72);
        }
        .sd-my-card-cover {
          position: relative;
          width: 100%;
          aspect-ratio: 16 / 9;
        }
        .sd-my-card-cover img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .sd-my-card-fallback {
          position: absolute;
          inset: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          background: linear-gradient(135deg, #0f172a 0%, #1d4ed8 60%, #0ea5e9 100%);
        }
        .sd-section {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .sd-sec-head h2 {
          margin: 0;
          font-size: 16px;
          font-weight: 760;
          color: #ffffff;
        }
        .sd-sec-head span {
          font-size: 12px;
          color: rgba(245, 245, 247, 0.7);
        }
        .sd-chips {
          display: flex;
          flex-wrap: nowrap;
          align-items: center;
          gap: 6px;
          overflow-x: auto;
          scrollbar-width: none;
          -webkit-overflow-scrolling: touch;
          padding-bottom: 2px;
        }
        .sd-chips::-webkit-scrollbar {
          display: none;
        }
        .sd-chip {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 6px 12px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          background: rgba(255, 255, 255, 0.08);
          color: rgba(245, 245, 247, 0.88);
          font-size: 12px;
          font-weight: 650;
          white-space: nowrap;
          flex-shrink: 0;
          cursor: pointer;
        }
        .sd-chip em {
          font-style: normal;
          font-size: 10.5px;
          opacity: 0.75;
        }
        .sd-chip.active {
          background: #ffffff;
          border-color: #ffffff;
          color: #111827;
        }
        .sd-search {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 8px 13px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.08);
          border: 1px solid rgba(255, 255, 255, 0.16);
        }
        .sd-search input {
          flex: 1;
          min-width: 0;
          border: 0;
          background: transparent;
          color: #ffffff;
          font-size: 13px;
          outline: none;
        }
        .sd-search input::placeholder {
          color: rgba(245, 245, 247, 0.55);
        }
        .sd-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(245px, 1fr));
          gap: 12px;
        }
        .sd-card {
          padding: 0;
          border: 1px solid rgba(255, 255, 255, 0.16);
          border-radius: 16px;
          overflow: hidden;
          background: rgba(20, 26, 38, 0.62);
          cursor: pointer;
          text-align: left;
          color: #ffffff;
          transition: transform 0.18s ease, border-color 0.18s ease;
        }
        .sd-card:hover {
          transform: translateY(-2px);
          border-color: rgba(100, 210, 255, 0.52);
        }
        .sd-card-cover {
          position: relative;
          width: 100%;
          aspect-ratio: 16 / 9;
          background: #0b101b;
        }
        .sd-card-cover img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .sd-card-scrim {
          position: absolute;
          inset: 0;
          background: linear-gradient(180deg, rgba(0,0,0,0.42) 0%, rgba(0,0,0,0.08) 42%, rgba(0,0,0,0.82) 100%);
        }
        .sd-badge-left {
          position: absolute;
          top: 8px;
          left: 8px;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 3px 8px;
          border-radius: 999px;
          background: rgba(10, 14, 22, 0.78);
          border: 1px solid rgba(100, 210, 255, 0.48);
          color: #ffffff;
          font-size: 10px;
          font-weight: 700;
          backdrop-filter: blur(6px);
        }
        .sd-badge-right {
          position: absolute;
          top: 8px;
          right: 8px;
          padding: 2px 7px;
          border-radius: 999px;
          background: rgba(0, 113, 227, 0.86);
          color: #ffffff;
          font-size: 10px;
          font-weight: 750;
        }
        .sd-top-actions {
          position: absolute;
          top: 8px;
          right: 8px;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          z-index: 3;
        }
        .sd-top-actions .sd-fav-btn {
          position: static;
        }
        .sd-fav-btn {
          position: absolute;
          top: 8px;
          right: 8px;
          width: 28px;
          height: 28px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.28);
          background: rgba(10, 14, 22, 0.72);
          backdrop-filter: blur(8px);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          z-index: 3;
          transition: transform 0.14s ease, background 0.14s ease, border-color 0.14s ease;
        }
        .sd-fav-btn:hover {
          transform: scale(1.08);
          background: rgba(10, 14, 22, 0.9);
        }
        .sd-fav-btn.is-fav {
          border-color: rgba(251, 191, 36, 0.7);
          background: rgba(251, 191, 36, 0.22);
        }
        .sd-card-footer {
          position: absolute;
          left: 10px;
          right: 10px;
          bottom: 9px;
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 8px;
        }
        .sd-card-info {
          min-width: 0;
          flex: 1;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .sd-card-info strong {
          font-size: 13.5px;
          font-weight: 750;
          color: #ffffff;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .sd-card-info span {
          font-size: 11px;
          color: rgba(245, 245, 247, 0.78);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .sd-play-circle {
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
        .sd-card-plain {
          padding: 14px;
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .sd-plain-ico {
          width: 38px;
          height: 38px;
          border-radius: 12px;
          background: rgba(0, 113, 227, 0.24);
          color: #64d2ff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        @media (max-width: 960px) {
          .sd-topbar {
            display: none;
          }
          .sd-main {
            padding: 12px 12px 0;
          }
        }
        @media (max-width: 640px) {
          .sd-grid {
            grid-template-columns: 1fr;
          }
          .sd-rail-card {
            width: 224px;
          }
        }
        /* --- 3 Carriles Horizontales por Banda (Apple TV Dial) --- */
        .sd-rails-stack {
          display: flex;
          flex-direction: column;
          gap: 20px;
        }
        .sd-theme-rail-block {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .sd-theme-rail-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          flex-wrap: wrap;
        }
        .sd-theme-rail-head h3 {
          margin: 0;
          font-size: 15px;
          font-weight: 800;
          color: #ffffff;
        }
        .sd-theme-rail-head span {
          font-size: 11.5px;
          color: rgba(226, 232, 240, 0.7);
        }
        .sd-theme-rail-ctrls {
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }
        .sd-rail-arrow {
          width: 30px;
          height: 30px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          background: rgba(255, 255, 255, 0.08);
          color: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
        }
        .sd-rail-arrow:hover {
          background: rgba(255, 255, 255, 0.18);
          border-color: rgba(100, 210, 255, 0.55);
        }
        .sd-rail-all-btn {
          padding: 5px 11px;
          border-radius: 999px;
          border: 1px solid rgba(100, 210, 255, 0.42);
          background: rgba(10, 132, 255, 0.2);
          color: #e0f2fe;
          font-size: 11.5px;
          font-weight: 700;
          cursor: pointer;
        }
        .sd-rail-all-btn:hover {
          background: #0071e3;
          color: #ffffff;
        }
        .sd-hrail {
          display: flex;
          flex-wrap: nowrap;
          gap: 12px;
          overflow-x: auto;
          scroll-snap-type: x mandatory;
          overscroll-behavior-x: contain;
          scrollbar-width: none;
          -webkit-overflow-scrolling: touch;
          padding-bottom: 4px;
        }
        .sd-hrail::-webkit-scrollbar {
          display: none;
        }
        .sd-rail-card {
          width: 268px;
          flex-shrink: 0;
          scroll-snap-align: start;
        }
      `}</style>
    </div>
  );
}

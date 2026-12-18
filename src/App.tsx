import { Routes, Route, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { Suspense, lazy, useEffect } from 'react';
import { trackPageVisit } from './lib/analytics/pageVisitsTracker';
import Home from './pages/Home';
import MiSenal1 from './pages/MiSenal1';
import Login from './pages/Login';
import SharedVideoLanding from './pages/SharedVideoLanding';
import { ToastHost } from './components/ui/ToastHost';
import { ModalHost } from './components/ui/ModalHost';
import { ProviderIntelligence } from './components/telemetry/ProviderIntelligence';
import { useStore } from './store/useStore';
import DesktopLayout from './components/DesktopLayout';
import { MobileTopBar } from './components/ui/MobileTopBar';
import { GlobalMiniPlayer } from './components/player/GlobalMiniPlayer';
import { SpotifyAudioBar } from './components/player/SpotifyAudioBar';
import { BackgroundAudioPlayer } from './components/player/BackgroundAudioPlayer';
import { GlobalShareSheet } from './components/ui/GlobalShareSheet';
import { AtlasAlarmWatcher } from './components/tv/AtlasAlarmWatcher';
import { OfflineStatusBanner } from './components/ui/OfflineStatusBanner';

// Carga diferida (code-splitting) para que Inicio abra 2x-3x más rápido en 4G móvil
const YouAppAssociationsPage = lazy(() => import('../apps/youapp/pages/YouAppAssociationsPage.tsx'));
const Administrador1Page = lazy(() => import('./pages/Administrador1Page'));
const YouAppSocialPresence = lazy(() => import('../apps/youapp/pages/YouAppSocialPresence.tsx'));
const MyStream = lazy(() => import('./pages/MyStream'));
const LiveZapping = lazy(() => import('./pages/LiveZapping'));
const MixChannel = lazy(() => import('./pages/MixChannel'));
const SearchAndProgram = lazy(() => import('./pages/SearchAndProgram'));
const ChannelSearch = lazy(() => import('./pages/ChannelSearch'));
const ChannelProfile = lazy(() => import('./pages/ChannelProfile'));
const SearchLab = lazy(() => import('./pages/SearchLab'));
const PublicChannel = lazy(() => import('./pages/PublicChannel'));
const EmbedChannel = lazy(() => import('./pages/EmbedChannel'));
const MobileRemote = lazy(() => import('./pages/MobileRemote'));
const TeleReceiverPage = lazy(() => import('./pages/TeleReceiverPage'));
const MyAlgorithm = lazy(() => import('./pages/MyAlgorithm'));
const CreateSignal = lazy(() => import('./pages/CreateSignal'));
const OndaViva = lazy(() => import('./pages/OndaViva'));
const SignalsDirectoryPage = lazy(() => import('./pages/SignalsDirectoryPage'));
const ProgramarTV = lazy(() => import('./pages/ProgramarTV'));
const VivoRoomPage = lazy(() => import('./pages/VivoRoomPage'));
const YouAppChannelPage = lazy(() => import('./pages/YouAppChannelPage'));
const SignalAudioNewsPage = lazy(() => import('./pages/SignalAudioNewsPage'));
const ArgentinaNewsPage = lazy(() => import('./pages/ArgentinaNewsPage'));
const YouDialPage = lazy(() => import('./pages/YouDialPage'));
const YouRadioPocketPage = lazy(() => import('./pages/YouRadioPocketPage'));
const DisqueriaPage = lazy(() => import('./pages/DisqueriaPage'));
const YouReelsPage = lazy(() => import('./pages/YouReelsPage'));
const CinePage = lazy(() => import('./pages/CinePage'));
const YouLecturasPage = lazy(() => import('./pages/YouLecturasPage'));
const DigitalAntennaEmbed = lazy(() => import('./pages/DigitalAntennaEmbed'));
const MyLists = lazy(() => import('./pages/MyLists'));
const MyMoments = lazy(() => import('./pages/MyMoments'));
const ShareTarget = lazy(() => import('./pages/ShareTarget'));
const SeedManager = lazy(() => import('./pages/SeedManager'));
const RankingTest = lazy(() => import('./pages/RankingTest'));
const SearchTestLab = lazy(() => import('./pages/SearchTestLab'));
const PipelineDebugger = lazy(() => import('./pages/PipelineDebugger'));
const AiSummary = lazy(() => import('./pages/AiSummary'));
const ControlCenter = lazy(() => import('./pages/ControlCenter'));
const Player = lazy(() => import('./pages/Player'));
const MiPlataforma = lazy(() => import('./pages/streaming/MiPlataforma'));
const ExplorarStreaming = lazy(() => import('./pages/streaming/ExplorarStreaming'));
const StreamingDetail = lazy(() => import('./pages/streaming/StreamingDetail'));
const MercadoLibreCreatorHub = lazy(() => import('./pages/MercadoLibreCreatorHub'));
const AtlasTimelinePilotPage = lazy(() => import('./pages/tools/AtlasTimelinePilotPage'));
const AtlasMotionVoiceStudio = lazy(() => import('./pages/tools/AtlasMotionVoiceStudio'));

function PageVisitTracker() {
  const location = useLocation();
  useEffect(() => {
    trackPageVisit(location.pathname, location.search);
  }, [location.pathname, location.search]);
  return null;
}

// Protected Route Component
const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useStore();
  if (loading) return <div style={{ padding: '2rem' }}>Cargando...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
};

// Strict Registered Account Route (for admin / internal seed tools)
const RegisteredOnlyRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useStore();
  if (loading) return <div style={{ padding: '2rem' }}>Cargando...</div>;
  if (!user || user.isAnonymous || !user.email) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
};

// Dashboard Route (Includes Left & Right Sidebar)
const DashboardRoute = ({ children }: { children: React.ReactNode }) => {
  return (
    <ProtectedRoute>
      <DesktopLayout>
        {children}
      </DesktopLayout>
    </ProtectedRoute>
  );
};

// Inicio de YOUAPP (Guest-First): cualquier visitante entra directo sin muro de login;
// si llega con ?v=<videoId>, abre ese video exacto; si entra a "/", abre Home vivo en 2 segundos.
const HomeOrSharedRoute = () => {
  const [searchParams] = useSearchParams();
  const hasSharedVideo = Boolean(searchParams.get('v'));

  if (hasSharedVideo) {
    return <SharedVideoLanding />;
  }
  return <Home />;
};

// Permite abrir Mi Señal sin login cuando un visitante llega desde un enlace compartido (?signal=...&sharedSignal=1 o &follow=1)
const MiSenalPublicOrProtectedRoute = () => {
  const [searchParams] = useSearchParams();
  const sigParam = searchParams.get('signal') || '';
  const isPublicInvite =
    Boolean(searchParams.get('add')) ||
    Boolean(searchParams.get('sync')) ||
    Boolean(searchParams.get('onda')) ||
    Boolean(searchParams.get('v')) ||
    Boolean(searchParams.get('ids')) ||
    Boolean(searchParams.get('trailer')) ||
    Boolean(searchParams.get('cuts')) ||
    searchParams.get('sharedSignal') === '1' ||
    sigParam.startsWith('sig-100-') ||
    sigParam.startsWith('atlas-custom-') ||
    sigParam.startsWith('curated-') ||
    (Boolean(sigParam) &&
      (searchParams.get('sharedSignal') === '1' || searchParams.get('follow') === '1'));
  if (isPublicInvite) {
    return <MiSenal1 />;
  }
  return (
    <ProtectedRoute>
      <MiSenal1 />
    </ProtectedRoute>
  );
};

// Permite abrir una programación o video compartido de MiTV (?shared=..., ?v=..., ?ids=..., ?add=...) sin pedir login
const MiTvPublicOrProtectedRoute = () => {
  const [searchParams] = useSearchParams();
  const isPublicOrShareAdd = Boolean(
    searchParams.get('shared') ||
      searchParams.get('add') ||
      searchParams.get('v') ||
      searchParams.get('ids') ||
      searchParams.get('tab') === 'live'
  );
  if (isPublicOrShareAdd) {
    return <ProgramarTV />;
  }
  return (
    <ProtectedRoute>
      <ProgramarTV />
    </ProtectedRoute>
  );
};

// Frame ligero con origen HTTPS real (youapptv.com) para Document Picture-in-Picture sin Error 153 de YouTube
const PipEmbedFrame = () => {
  const [searchParams] = useSearchParams();
  const provider = (searchParams.get('provider') || 'youtube').toLowerCase();
  const id = (searchParams.get('id') || '').trim();
  const embed = (searchParams.get('embed') || '').trim();

  const src =
    provider === 'vimeo' && id
      ? `https://player.vimeo.com/video/${encodeURIComponent(id.replace(/^vm_/, ''))}?autoplay=1&dnt=1`
      : (provider === 'peertube' || provider === 'odysee') && embed.startsWith('https://')
        ? embed
        : provider === 'archive' && id
          ? embed.startsWith('https://')
            ? embed
            : `https://archive.org/embed/${encodeURIComponent(id.replace(/^ar_/, ''))}?autoplay=1`
          : id
            ? `https://www.youtube.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0&modestbranding=1&playsinline=1`
            : '';

  if (!src) return null;
  return (
    <div style={{ position: 'fixed', inset: 0, width: '100vw', height: '100vh', background: '#000', overflow: 'hidden' }}>
      <iframe
        src={src}
        title="YOUAPP PiP"
        referrerPolicy="strict-origin-when-cross-origin"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
        allowFullScreen
        style={{ border: 0, width: '100%', height: '100%', display: 'block' }}
      />
    </div>
  );
};

function App() {
  const { initAuth } = useStore();

  useEffect(() => {
    initAuth();
  }, [initAuth]);

  // Interceptar URL compartida desde Web Share Target API SOLO si no estamos ya en /share (evita bucle infinito de recarga)
  useEffect(() => {
    if (window.location.pathname === '/share') return;
    if (window.location.search) {
      const params = new URLSearchParams(window.location.search);
      const sharedUrl = params.get('url') || params.get('text');
      if (sharedUrl && /https?:\/\//i.test(sharedUrl)) {
        window.location.replace(`/share${window.location.search}`);
      }
    }
  }, []);

  return (
    <div className="app-layout">
      <PageVisitTracker />
      <Suspense fallback={<div style={{ minHeight: '100dvh', background: '#05070c' }} />}>
      <Routes>
        {/* PUBLIC MERCADO LIBRE CREATOR HUB (CANONICAL YOUTUBE PROFILE URL) */}
        <Route path="/recomendados" element={<MercadoLibreCreatorHub />} />
        <Route path="/productos-recomendados" element={<MercadoLibreCreatorHub />} />

        <Route path="/redes" element={<YouAppSocialPresence />} />
        <Route path="/repetidoras" element={<YouAppAssociationsPage />} />
        <Route path="/ondas" element={<OndaViva />} />
        <Route path="/asociaciones" element={<YouAppAssociationsPage />} />
        <Route path="/publicador" element={<Navigate to="/" replace />} />
        <Route path="/redes/acceso" element={<Login social />} />
        <Route path="/login" element={<Login />} />
        <Route path="/registro" element={<Login />} />
        <Route path="/register" element={<Login />} />
        <Route path="/reset-password" element={<Login />} />
        <Route path="/forgot-password" element={<Login />} />
        {/* Rutas públicas para espectadores, control remoto y sitios web incrustados */}
        <Route path="/c/:idOrSlug" element={<PublicChannel />} />
        <Route path="/embed/:idOrSlug" element={<EmbedChannel />} />
        <Route path="/pip-frame" element={<PipEmbedFrame />} />
        <Route path="/antena/:signalId" element={<DigitalAntennaEmbed />} />
        <Route path="/remote" element={<MobileRemote />} />
        <Route path="/remote/:sessionId" element={<MobileRemote />} />
        <Route path="/r" element={<MobileRemote />} />
        <Route path="/r/:sessionId" element={<MobileRemote />} />
        <Route path="/tele" element={<TeleReceiverPage />} />

        <Route path="/" element={<HomeOrSharedRoute />} />
        <Route path="/you4" element={<ProtectedRoute><LiveZapping forceQuad={true} /></ProtectedRoute>} />
        <Route path="/quad" element={<ProtectedRoute><LiveZapping forceQuad={true} /></ProtectedRoute>} />
        <Route path="/stream" element={<ProtectedRoute><MyStream /></ProtectedRoute>} />
        <Route path="/live" element={<ProtectedRoute><LiveZapping /></ProtectedRoute>} />
        <Route path="/channels" element={<ChannelProfile />} />
        <Route path="/perfil" element={<ChannelProfile />} />
        <Route path="/favorites" element={<MyLists />} />
        <Route path="/search" element={<ChannelSearch />} />
        <Route path="/my-algorithm" element={<MyAlgorithm />} />
        <Route path="/create-signal" element={<CreateSignal />} />
        {/* Nueva Capa Multiplataforma (Streaming MVP V1) */}
        <Route path="/mi-plataforma" element={<ProtectedRoute><MiPlataforma /></ProtectedRoute>} />
        <Route path="/explorar" element={<ProtectedRoute><ExplorarStreaming /></ProtectedRoute>} />
        <Route path="/streaming/:type/:id" element={<ProtectedRoute><StreamingDetail /></ProtectedRoute>} />
        
        {/* MiTV (antes Programar TV) - Sin DesktopLayout para barra superior limpia */}
        <Route path="/mitv" element={<MiTvPublicOrProtectedRoute />} />
        <Route path="/tv" element={<MiTvPublicOrProtectedRoute />} />
        <Route path="/cine" element={<CinePage />} />
        <Route path="/programartv" element={<Navigate to="/mitv" replace />} />
        <Route path="/misenal1" element={<MiSenalPublicOrProtectedRoute />} />
        <Route path="/vivo/:roomId" element={<VivoRoomPage />} />
        <Route path="/senales" element={<SignalsDirectoryPage />} />
        <Route path="/misenal-medios" element={<ProtectedRoute><SignalAudioNewsPage /></ProtectedRoute>} />
        <Route path="/diarios" element={<ProtectedRoute><ArgentinaNewsPage /></ProtectedRoute>} />
        <Route path="/dial" element={<YouDialPage />} />
        <Route path="/youmusic" element={<YouRadioPocketPage />} />
        <Route path="/music" element={<YouRadioPocketPage />} />
        <Route path="/radio" element={<YouRadioPocketPage />} />
        <Route path="/disqueria" element={<DisqueriaPage />} />
        <Route path="/reels" element={<YouReelsPage />} />
        <Route path="/lecturas" element={<YouLecturasPage />} />
        <Route path="/canal/:channelSlug" element={<ProtectedRoute><YouAppChannelPage /></ProtectedRoute>} />
        <Route path="/my-lists" element={<MyLists />} />
        {/* Nueva Ruta de Momentos */}
        <Route path="/moments" element={<DashboardRoute><MyMoments /></DashboardRoute>} />
        <Route path="/channels-search" element={<ChannelSearch />} />
        <Route path="/program" element={<DashboardRoute><SearchAndProgram /></DashboardRoute>} />
        <Route path="/player" element={<ProtectedRoute><Player /></ProtectedRoute>} />
        <Route path="/trending" element={<DashboardRoute><div style={{padding:'2rem'}}>Tendencias (Próximamente)</div></DashboardRoute>} />
        
        {/* Herramienta de Laboratorio para evaluar el Search Engine */}
        <Route path="/lab/search" element={<DashboardRoute><SearchLab /></DashboardRoute>} />
        <Route path="/lab/ranking" element={<DashboardRoute><RankingTest /></DashboardRoute>} />
        <Route path="/lab/search-test" element={<SearchTestLab />} />
        <Route path="/lab/pipeline" element={<PipelineDebugger />} />
        <Route path="/lab/intelligence" element={<ProviderIntelligence />} />
        
        {/* Herramienta Interna de Ingestión */}
        <Route path="/seed-manager" element={<RegisteredOnlyRoute><DesktopLayout><SeedManager /></DesktopLayout></RegisteredOnlyRoute>} />
        
        {/* Panel de Control de Cuota / Admin */}
        <Route path="/admin/control-center" element={<RegisteredOnlyRoute><DesktopLayout><ControlCenter /></DesktopLayout></RegisteredOnlyRoute>} />
        
        {/* Nueva página Resumen IA */}
        <Route path="/ai-summary/:id" element={<ProtectedRoute><AiSummary /></ProtectedRoute>} />
        
        {/* Ruta para capturar enlaces compartidos (abierta para invitados y registrados, sin flicker) */}
        <Route path="/share" element={<ShareTarget />} />

        {/* Isolated Timeline Pilot */}
        <Route path="/tools/timeline-pilot" element={<AtlasTimelinePilotPage />} />
        <Route path="/timeline-pilot" element={<AtlasTimelinePilotPage />} />
        {/* Cinematic Motion & Piper Voice Studio */}
        <Route path="/tools/motion-voice" element={<AtlasMotionVoiceStudio />} />
        <Route path="/tools/voice-library" element={<AtlasMotionVoiceStudio />} />
        <Route path="/motion-voice" element={<AtlasMotionVoiceStudio />} />
        <Route path="/administrador1" element={<Administrador1Page />} />
        <Route path="/adminstrador1" element={<Administrador1Page />} />
      </Routes>
      </Suspense>

      <style>{`
        .app-layout {
          height: 100vh;
          width: 100%;
          overflow-y: auto;
          overflow-x: hidden;
          background: radial-gradient(circle at 50% 0%, var(--bg-secondary), var(--bg-primary) 70%);
        }
      `}</style>
      
      <MobileTopBar />
      <GlobalMiniPlayer />
      <SpotifyAudioBar />
      <BackgroundAudioPlayer />
      <GlobalShareSheet />
      <AtlasAlarmWatcher />
      <OfflineStatusBanner />
      <ToastHost />
      <ModalHost />
    </div>
  );
}

export default App;

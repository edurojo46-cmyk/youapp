#!/usr/bin/env node
/**
 * YOUAPP REGRESSION GUARD V1 — Guardián automático de contratos certificados (US$ 0)
 *
 * Verifica en < 1 segundo que ningún cambio futuro rompa los arreglos ya validados
 * en producción (Ondas compartidas, Audio 24/7, Sala /vivo, Autocuración Error 150,
 * Perfil limpio y YouTubePlayerAdapter).
 *
 * Uso:
 *   node scripts/qa/youapp-regression-guard.mjs          (contratos rápidos)
 *   node scripts/qa/youapp-regression-guard.mjs --full   (contratos + tsc --noEmit)
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = process.cwd();
const fullMode = process.argv.includes('--full');

function readRel(relPath) {
  const abs = path.join(root, relPath);
  if (!fs.existsSync(abs)) {
    throw new Error(`Archivo faltante: ${relPath}`);
  }
  return fs.readFileSync(abs, 'utf8');
}

const checks = [
  {
    name: 'GlobalShareSheet conserva signal, sharedSignal, ids, sync y onda',
    run: () => {
      const txt = readRel('src/components/ui/GlobalShareSheet.tsx');
      const m = txt.match(/const\s+keepParams\s*=\s*\[([\s\S]*?)\];/);
      if (!m) return 'No se encontró keepParams en GlobalShareSheet.tsx';
      for (const k of ['signal', 'sharedSignal', 'ids', 'sync', 'onda']) {
        if (!m[1].includes(`'${k}'`)) return `Falta '${k}' en keepParams`;
      }
      return null;
    }
  },
  {
    name: 'buildShareableSignalUrl pone activeVideoId primero, extrae IDs y marca __isSharedLink',
    run: () => {
      const txt = readRel('src/lib/tv/atlasSignalBuilder.ts');
      if (!txt.includes('extractCleanYouTubeIdFromBlock')) return 'Falta extractCleanYouTubeIdFromBlock';
      if (!txt.includes('activeVideoId?: string')) return 'buildShareableSignalUrl perdió soporte de activeVideoId';
      if (!txt.includes('__isSharedLink: true')) return 'hydrateSharedSignalFromParams perdió __isSharedLink: true';
      return null;
    }
  },
  {
    name: 'signalStore protege __isSharedLink en mergeCloudSignals, preservePlayback:false y recentUnsavedSignals',
    run: () => {
      const txt = readRel('src/lib/tv/signalStore.ts');
      if (!txt.includes('__isSharedLink')) return 'mergeCloudSignals perdió protección __isSharedLink';
      if (!txt.includes('preserveActive')) return 'mergeCloudSignals perdió opción preserveActive';
      if (!txt.includes('options?.preservePlayback === false')) return 'setSignal perdió respeto estricto a preservePlayback: false';
      if (!txt.includes('recentUnsavedSignals')) return 'signalStore perdió lista recentUnsavedSignals';
      return null;
    }
  },
  {
    name: 'MiSenal1 expande Ondas compartidas, muestra botón Activar sonido y registra métricas de Onda',
    run: () => {
      const txt = readRel('src/pages/MiSenal1.tsx');
      if (!txt.includes('visibleGroups.length === 1 || isSharedSignalView')) {
        return 'MiSenal1 volvió a colapsar a 2 videos las señales compartidas';
      }
      if (!txt.includes('Tocar para activar sonido')) return 'Falta el botón de 1 toque para activar sonido en links compartidos';
      if (!txt.includes("recordWaveMetric(incomingWaveParam, 'visit')")) return 'Falta tracking real de visitas de Onda';
      if (!txt.includes("recordWaveMetric(incomingWaveParam, 'follow')")) return 'Falta tracking real de seguidores de Onda';
      return null;
    }
  },
  {
    name: 'YouTubePlayerAdapter pasa origin y respeta item.muted',
    run: () => {
      const txt = readRel('src/lib/player/adapters/youtubePlayerAdapter.ts');
      if (!txt.includes('mute: item.muted ? 1 : 0')) return 'YouTubePlayerAdapter volvió a hardcodear mute: 0';
      if (!txt.includes('origin: window.location.origin')) return 'YouTubePlayerAdapter perdió origin: window.location.origin';
      return null;
    }
  },
  {
    name: 'Autocuración Error 150 usa RPC público flag_youapp_video_unplayable (sin 403)',
    run: () => {
      const txt = readRel('src/lib/player/videoResilience.ts');
      if (!txt.includes('rpc/flag_youapp_video_unplayable')) {
        return 'videoResilience.ts no está llamando al RPC flag_youapp_video_unplayable';
      }
      return null;
    }
  },
  {
    name: 'Audio 24/7 tiene Media Session API (pantalla apagada) y mood Running / Energía',
    run: () => {
      const txt = readRel('src/lib/audio/atlasSpotifyAudioEngine.ts');
      if (!txt.includes('navigator.mediaSession')) return 'Se perdió Media Session API para pantalla apagada';
      if (!txt.includes("id: 'running-energy'")) return 'Se perdió el mood Running / Energía';
      return null;
    }
  },
  {
    name: 'Sala /vivo/:roomId aislada, REST público anti-JWT vencido y flag de lanzamiento limpio',
    run: () => {
      const appTxt = readRel('src/App.tsx');
      const syncTxt = readRel('src/lib/tv/atlasLiveSyncEngine.ts');
      const flagTxt = readRel('src/lib/tv/launchFeatureFlags.ts');
      if (!appTxt.includes('path="/vivo/:roomId"')) return 'Falta ruta pública /vivo/:roomId en App.tsx';
      if (!appTxt.includes('<SpotifyAudioBar />')) return 'Falta <SpotifyAudioBar /> montado en App.tsx';
      if (!syncTxt.includes('export async function liveStationRest')) return 'Falta liveStationRest anti-JWT vencido';
      if (!flagTxt.includes('SHOW_CREATOR_REPEATERS_UI')) return 'Falta interruptor SHOW_CREATOR_REPEATERS_UI';
      return null;
    }
  },
  {
    name: 'ATLAS Editorial Ranker filtra Error 150, limita por canal y secuencia con Ritmo de Director',
    run: () => {
      const rankerTxt = readRel('src/lib/tv/atlasEditorialRanker.ts');
      const builderTxt = readRel('src/lib/tv/atlasSignalBuilder.ts');
      if (!rankerTxt.includes('fetchKnownUnplayableSet')) return 'Falta filtro de embeddable=false en atlasEditorialRanker.ts';
      if (!rankerTxt.includes('CLICKBAIT_OR_NOISE_RE')) return 'Falta filtro anti-clickbait en atlasEditorialRanker.ts';
      if (!builderTxt.includes('curateAndSequenceEditorialSignal')) return 'buildAtlasDraftSignal no está usando curateAndSequenceEditorialSignal';
      return null;
    }
  },
  {
    name: 'ATLAS Crate-Digger DJ Experto conectado para nichos musicales de culto',
    run: () => {
      const crateTxt = readRel('src/lib/tv/atlasCrateDigger.ts');
      const builderTxt = readRel('src/lib/tv/atlasSignalBuilder.ts');
      if (!crateTxt.includes('runAtlasCrateDigger')) return 'Falta runAtlasCrateDigger en atlasCrateDigger.ts';
      if (!builderTxt.includes('shouldUseCrateDigger')) return 'buildAtlasDraftSignal no invoca shouldUseCrateDigger';
      return null;
    }
  },
  {
    name: 'Anti-repetición estricta en el mismo día para Música Oro y señales musicales',
    run: () => {
      const trackerTxt = readRel('src/lib/tv/dailyServedMusicTracker.ts');
      const djTxt = readRel('src/lib/tv/atlasMusicDjEngine.ts');
      const builderTxt = readRel('src/lib/tv/atlasSignalBuilder.ts');
      if (!trackerTxt.includes('youapp_daily_served_tracks_v1')) return 'Falta clave diaria en dailyServedMusicTracker.ts';
      if (!djTxt.includes('isTrackServedToday') || !djTxt.includes('recordTodayServedTracks')) {
        return 'atlasMusicDjEngine.ts no aplica anti-repetición estricta diaria';
      }
      if (!djTxt.includes('.range(2000, 2999)') && !djTxt.includes('isOroMode ? 1200')) {
        return 'fetchHiddenGemsFromVault debe cubrir toda la bóveda de Música Oro (hasta 3000 joyas en paralelo)';
      }
      if (!builderTxt.includes('isTrackServedToday') || !builderTxt.includes('recordTodayServedTracks')) {
        return 'atlasSignalBuilder.ts debe invalidar caché musical repetido hoy y registrar temas servidos';
      }
      return null;
    }
  },
  {
    name: 'Botón «Resonancia» conectado a ATLAS Resonancia trans-fronteras en MiSenal1',
    run: () => {
      const resTxt = readRel('src/lib/tv/atlasResonanciaEngine.ts');
      const msTxt = readRel('src/pages/MiSenal1.tsx');
      if (!resTxt.includes('export async function buildAtlasResonanciaSignal')) {
        return 'Falta buildAtlasResonanciaSignal en atlasResonanciaEngine.ts';
      }
      if (!msTxt.includes('buildAtlasResonanciaSignal') || !msTxt.includes('Resonancia')) {
        return 'MiSenal1.tsx no tiene conectado el botón «Resonancia»';
      }
      return null;
    }
  },
  {
    name: 'Botón «Otro» en cada bloque de la grilla reemplaza en el acto con ATLAS y aprende el rechazo',
    run: () => {
      const djTxt = readRel('src/lib/tv/atlasMusicDjEngine.ts');
      const msTxt = readRel('src/pages/MiSenal1.tsx');
      if (!djTxt.includes('export async function findAtlasReplacementVideo')) {
        return 'Falta findAtlasReplacementVideo en atlasMusicDjEngine.ts';
      }
      if (!msTxt.includes('handleSwapGridBlockWithAtlas') || !msTxt.includes('ms-program-swap-btn')) {
        return 'MiSenal1.tsx no tiene conectado el botón «Otro» en la grilla';
      }
      return null;
    }
  },
  {
    name: 'Radio con Alma: micro-ficha editorial (liner notes) y Puentes DJ de expertos en MiSenal1',
    run: () => {
      const linerTxt = readRel('src/lib/tv/atlasArtistLinerNotes.ts');
      const bridgeTxt = readRel('src/lib/tv/atlasExpertBridges.ts');
      const msTxt = readRel('src/pages/MiSenal1.tsx');
      if (!linerTxt.includes('resolveArtistLinerNote')) return 'Falta resolveArtistLinerNote en atlasArtistLinerNotes.ts';
      if (!bridgeTxt.includes('findExpertBridgesForTrack')) return 'Falta findExpertBridgesForTrack en atlasExpertBridges.ts';
      if (!msTxt.includes('ms-atlas-liner-note')) {
        return 'MiSenal1.tsx debe mostrar micro-ficha editorial (liner notes)';
      }
      return null;
    }
  },
  {
    name: 'Máquina del Tiempo Musical (País × Década) disponible en Home',
    run: () => {
      const modalTxt = readRel('src/components/tv/MusicTimeMachineModal.tsx');
      const homeTxt = readRel('src/pages/Home.tsx');
      if (!modalTxt.includes('MusicTimeMachineModal')) return 'Falta MusicTimeMachineModal.tsx';
      if (!homeTxt.includes('MusicTimeMachineModal') || !homeTxt.includes('País × Década')) {
        return 'Home.tsx no monta el selector País × Década';
      }
      return null;
    }
  },
  {
    name: 'Botón Guardar junto al micrófono siempre guarda el video en Mis Listas (y Música) sin desaparecer',
    run: () => {
      const qsTxt = readRel('src/lib/tv/atlasQuickSave.ts');
      const pcdTxt = readRel('src/components/player/PlayerControlsDrawer.tsx');
      if (!qsTxt.includes('providerId: vid') || !qsTxt.includes('channelTitle: item.author')) {
        return 'atlasQuickSave.ts debe guardar providerId, channelTitle y thumbnail en savedContent';
      }
      if (pcdTxt.includes('onClick={saved ? undefined : handleQuickSaveClick}')) {
        return 'PlayerControlsDrawer.tsx no debe deshabilitar ni ocultar el botón Guardar tras guardar';
      }
      return null;
    }
  },
  {
    name: 'Pantalla bloqueada: Audio 24/7 auto-avanza en ended/stalled y MiSenal1 registra Media Session next/prev',
    run: () => {
      const audioTxt = readRel('src/lib/audio/atlasSpotifyAudioEngine.ts');
      const msTxt = readRel('src/pages/MiSenal1.tsx');
      if (!audioTxt.includes("addEventListener('ended'") || !audioTxt.includes("addEventListener('stalled'")) {
        return 'atlasSpotifyAudioEngine.ts debe manejar ended y stalled para no cortarse en pantalla bloqueada';
      }
      if (!msTxt.includes("setActionHandler('nexttrack'")) {
        return 'MiSenal1.tsx debe registrar Media Session nexttrack/previoustrack para la barra de bloqueo';
      }
      return null;
    }
  },
  {
    name: 'ATLAS Cinéfilo: Cine Oro completo (>= 40 min, sin tráilers) conectado en Home',
    run: () => {
      const cineTxt = readRel('src/lib/tv/atlasCineOroEngine.ts');
      const homeTxt = readRel('src/pages/Home.tsx');
      if (!cineTxt.includes('buildCineOroSignal') || !cineTxt.includes("contains('tags', ['cine-oro'])")) {
        return 'Falta buildCineOroSignal consultando cine-oro en atlasCineOroEngine.ts';
      }
      if (!homeTxt.includes('handleLaunchCineOro') || !homeTxt.includes('Cine Oro')) {
        return 'Home.tsx no tiene conectado el botón Cine Oro';
      }
      return null;
    }
  },
  {
    name: 'ATLAS Semantic Router V2: 52 frases reales (cumbia villera, rap urbano, onda, saltos, artistas)',
    run() {
      const r = spawnSync(process.execPath, ['scripts/qa/atlas-semantic-router-test.mjs'], {
        cwd: root,
        encoding: 'utf8'
      });
      if (r.status !== 0) {
        return (r.stderr || r.stdout || 'atlas-semantic-router-test falló').trim().slice(0, 260);
      }
      return null;
    }
  },
  {
    name: 'ATLAS Producción Real (NO simulado): 8 géneros puros en atlasMusicDjEngine (tango, cumbia, salsa, folklore, jazz, blues, bolero, rock)',
    run() {
      const r = spawnSync(process.execPath, ['scripts/qa/atlas-real-genre-smoke.mjs'], {
        cwd: root,
        encoding: 'utf8',
        timeout: 30000
      });
      if (r.status !== 0) {
        return (r.stderr || r.stdout || 'atlas-real-genre-smoke falló').trim().slice(0, 320);
      }
      return null;
    }
  },
  {
    name: 'Últimas Noticias Blindado: cero directos programados, refresco RSS en segundo plano y timeout >= 10s',
    run() {
      const engine = readRel('src/lib/tv/atlasNewsCuratorEngine.ts');
      const home = readRel('src/pages/Home.tsx');
      const ingester = readRel('scripts/index/curate-argentina-news-rss.mjs');
      if (!engine.includes('LIVE_STREAM_REJECT_RE')) {
        return 'atlasNewsCuratorEngine.ts perdió LIVE_STREAM_REJECT_RE (riesgo de pantalla gris en directos)';
      }
      if (!engine.includes('if (LIVE_STREAM_REJECT_RE.test(title)) return false;')) {
        return 'atlasNewsCuratorEngine.ts no aplica LIVE_STREAM_REJECT_RE en cleanRows';
      }
      if (!engine.includes('triggerBackgroundRssRefresh')) {
        return 'atlasNewsCuratorEngine.ts perdió triggerBackgroundRssRefresh';
      }
      if (!ingester.includes('LIVE_STREAM_REJECT_RE')) {
        return 'curate-argentina-news-rss.mjs perdió LIVE_STREAM_REJECT_RE en origen';
      }
      const timeoutMatch = home.match(/live-tv-rss-sync[\s\S]{0,420}?AbortSignal\.timeout\((\d+)\)/);
      const timeoutMs = timeoutMatch ? Number(timeoutMatch[1]) : 0;
      if (!timeoutMs || timeoutMs < 10000) {
        return `Home.tsx tiene timeout RSS muy bajo (${timeoutMs} ms < 10000 ms)`;
      }
      if (!home.includes('allowStaleFallback: true')) {
        return 'Home.tsx perdió el respaldo garantizado allowStaleFallback en Últimas noticias';
      }
      return null;
    }
  },
  {
    name: 'Embudo Único finalizeMusicWave conectado en bóvedas, DJ y Rokola + memoria RAM anti-QuotaExceeded',
    run() {
      const finalizer = readRel('src/lib/tv/atlasMusicWaveFinalizer.ts');
      const vault = readRel('src/lib/tv/atlasVaultLauncher.ts');
      const dj = readRel('src/lib/tv/atlasMusicDjEngine.ts');
      const home = readRel('src/pages/Home.tsx');
      const tracker = readRel('src/lib/tv/dailyServedMusicTracker.ts');
      if (!finalizer.includes('export function finalizeMusicWave(')) {
        return 'atlasMusicWaveFinalizer.ts perdió finalizeMusicWave';
      }
      if (!vault.includes('finalizeMusicWave(')) {
        return 'atlasVaultLauncher.ts no pasa por finalizeMusicWave';
      }
      if (!dj.includes('finalizeMusicWave(')) {
        return 'atlasMusicDjEngine.ts no pasa por finalizeMusicWave';
      }
      if (!home.includes('finalizeMusicWave(')) {
        return 'Home.tsx (Rokola) no pasa por finalizeMusicWave';
      }
      if (!tracker.includes('inMemoryRollingState') || !tracker.includes('reclaimSafeLocalStorageSpace')) {
        return 'dailyServedMusicTracker.ts perdió respaldo RAM o recuperación QuotaExceededError';
      }
      return null;
    }
  },
  {
    name: 'Comportamiento Real (NO simulado): 0 repeticiones consecutivas, pureza Soul y 0 DIRECTOS en Noticias',
    run() {
      const r = spawnSync(process.execPath, ['scripts/qa/atlas-wave-contract-smoke.mjs'], {
        cwd: root,
        encoding: 'utf8',
        timeout: 30000
      });
      if (r.status !== 0) {
        return (r.stderr || r.stdout || 'atlas-wave-contract-smoke falló').trim().slice(0, 320);
      }
      return null;
    }
  },
  {
    name: 'Mis Listas Blindado: IndexedDB anti-pérdida, deduplicación Música/Video y reproducción directa en MiSenal1',
    run() {
      const ym = readRel('src/lib/tv/youMusicPlaylistStore.ts');
      const st = readRel('src/store/youapp/youappStreamingStore.ts');
      const ml = readRel('src/pages/MyLists.tsx');
      const uni = readRel('src/lib/tv/myListsVaultUnified.ts');
      const checks24 = [
        [ym.includes('idbSet(STORAGE_KEY') && ym.includes('idbGet<YouMusicWorkspace>(STORAGE_KEY)'), 'youMusicPlaylistStore debe respaldar e hidratar desde IndexedDB'],
        [ym.includes('reclaimSafeLocalStorageSpace') && ym.includes('mergeWorkspacesByUnion'), 'youMusicPlaylistStore debe liberar cuota y fusionar por unión'],
        [st.includes('hydrateSavedContentFromIdb') && st.includes('const localHydrated = await hydrateSavedContentFromIdb()'), 'youappStreamingStore debe hidratar IndexedDB incluso sin sesión'],
        [uni.includes('collectMusicVideoIdSet') && uni.includes('buildSavedMusicSignalPayload'), 'myListsVaultUnified debe exponer deduplicación y señal reproducible'],
        [ml.includes('collectMusicVideoIdSet') && ml.includes('playSavedMusicInMiSenal') && !ml.includes('navigate(`/youmusic?v='), 'MyLists debe deduplicar y reproducir en MiSenal1 (nunca /youmusic?v=)']
      ];
      for (const [ok, msg] of checks24) {
        if (!ok) return msg;
      }
      return null;
    }
  },
  {
    name: 'ATLAS Voice Context & Multi-Day Recall: 30 casos reales (fonética 5-alt, anáforas, señal de ayer y seguridad)',
    run() {
      const r = spawnSync(process.execPath, ['scripts/qa/atlas-voice-context-smoke.mjs'], {
        cwd: root,
        encoding: 'utf8',
        timeout: 60000
      });
      if (r.status !== 0) {
        return (r.stderr || r.stdout || 'atlas-voice-context-smoke falló').trim().slice(0, 320);
      }
      return null;
    }
  }
];

let failed = 0;
console.log('🛡️  YOUAPP Regression Guard V1\n');
for (const c of checks) {
  try {
    const err = c.run();
    if (err) {
      failed += 1;
      console.error(`  ❌ FAIL: ${c.name}\n     → ${err}`);
    } else {
      console.log(`  ✅ PASS: ${c.name}`);
    }
  } catch (e) {
    failed += 1;
    console.error(`  ❌ FAIL: ${c.name}\n     → ${e?.message || e}`);
  }
}

if (fullMode && failed === 0) {
  console.log('\n🔎 Ejecutando tsc --noEmit...');
  const tscCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const r = spawnSync(tscCmd, ['tsc', '--noEmit'], { stdio: 'inherit', cwd: root, shell: process.platform === 'win32' });
  if (r.status !== 0) {
    failed += 1;
    console.error('  ❌ FAIL: tsc --noEmit falló');
  } else {
    console.log('  ✅ PASS: tsc --noEmit');
  }
}

console.log('');
if (failed > 0) {
  console.error(`🚫 GUARDIÁN BLOQUEADO: ${failed} contrato(s) rotos. Corregir antes de subir.`);
  process.exit(1);
}
console.log(`✨ TODOS LOS CONTRATOS PROTEGIDOS (${checks.length}/${checks.length} PASS).`);

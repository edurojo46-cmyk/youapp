// ============================================================================
// MY LISTS VAULT UNIFIED V1 — Fuente Única de Verdad para Bóveda Personal
// - Deduplica canciones guardadas en Música vs Videos (nunca doble tarjeta)
// - Construye señal reproducible directa para Mi Señal (/misenal1) sin pasar por /youmusic
// ============================================================================

import { loadYouMusicWorkspace, type YouMusicWorkspace } from './youMusicPlaylistStore';
import { useYouAppStreamingStore } from '../../store/youapp/youappStreamingStore';

export interface SavedMusicItemInput {
  videoId?: string;
  title?: string;
  author?: string;
  thumbnailUrl?: string;
}

/** Devuelve el Set de videoIds presentes en playlists de Música para evitar duplicados en Videos */
export function collectMusicVideoIdSet(musicWorkspace: YouMusicWorkspace | null | undefined): Set<string> {
  const set = new Set<string>();
  for (const pl of musicWorkspace?.playlists || []) {
    for (const it of pl.items || []) {
      if (it?.videoId) set.add(String(it.videoId).trim());
    }
  }
  return set;
}

/** Construye una señal lista para reproducir en Mi Señal (/misenal1) con el tema elegido primero */
export function buildSavedMusicSignalPayload(
  items: SavedMusicItemInput[],
  startVideoId?: string,
  playlistName = 'Mi Música Guardada'
): { sigId: string; signal: Record<string, unknown> } | null {
  const valid = (items || []).filter((it) => it?.videoId && /^[A-Za-z0-9_-]{11}$/.test(it.videoId));
  if (valid.length === 0) return null;

  const ordered = startVideoId
    ? [
        ...valid.filter((it) => it.videoId === startVideoId),
        ...valid.filter((it) => it.videoId !== startVideoId)
      ]
    : valid;

  const sigId = `saved-music-${Date.now().toString(36)}`;
  const nowIso = new Date().toISOString();
  const schedule = ordered.slice(0, 40).map((it, idx) => ({
    id: `blk-sm-${idx}-${it.videoId}`,
    slotIndex: idx,
    title: it.title || 'Canción guardada',
    contentItem: {
      id: it.videoId!,
      providerId: it.videoId!,
      provider: 'youtube',
      type: 'video',
      title: it.title || 'Canción guardada',
      channelName: it.author || 'Música',
      channelTitle: it.author || 'Música',
      thumbnailUrl: it.thumbnailUrl || `https://i.ytimg.com/vi/${it.videoId}/hqdefault.jpg`,
      videoUrl: `https://www.youtube.com/watch?v=${it.videoId}`
    }
  }));

  return {
    sigId,
    signal: {
      id: sigId,
      name: playlistName,
      description: `Tu música guardada (${ordered.length} temas)`,
      schedule,
      created_at: nowIso,
      updated_at: nowIso
    }
  };
}

/**
 * Devuelve todos los temas y videos guardados del usuario (Música + Mis Listas)
 * deduplicados por videoId para mostrarlos en el selector rápido o lanzarlos por voz.
 */
export function collectSavedVaultItems(): Array<{
  videoId: string;
  title: string;
  author: string;
  thumbnailUrl: string;
}> {
  const seen = new Set<string>();
  const collected: Array<{
    videoId: string;
    title: string;
    author: string;
    thumbnailUrl: string;
  }> = [];

  try {
    const ws = loadYouMusicWorkspace();
    for (const pl of ws?.playlists || []) {
      for (const it of pl.items || []) {
        const vid = String(it?.videoId || '').trim();
        if (!/^[A-Za-z0-9_-]{11}$/.test(vid) || seen.has(vid)) continue;
        seen.add(vid);
        collected.push({
          videoId: vid,
          title: it.title || 'Favorito',
          author: it.author || 'Música',
          thumbnailUrl: it.thumbnailUrl || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`
        });
      }
    }
  } catch {
    // ignore
  }

  try {
    const saved = useYouAppStreamingStore.getState().savedContent || [];
    for (const s of saved) {
      const rawId = String(s?.contentItem?.providerId || s?.contentItem?.id || s?.id || '').trim();
      const m = rawId.match(/([A-Za-z0-9_-]{11})/);
      const vid = m?.[1] || '';
      if (!vid || seen.has(vid)) continue;
      seen.add(vid);
      collected.push({
        videoId: vid,
        title: s?.contentItem?.title || 'Video guardado',
        author: s?.contentItem?.channelTitle || (s?.contentItem as any)?.channelName || 'Mis Listas',
        thumbnailUrl: s?.contentItem?.thumbnailUrl || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`
      });
    }
  } catch {
    // ignore
  }

  return collected;
}

/**
 * Reúne todos los temas y videos guardados del usuario (Música + Mis Listas)
 * deduplicados por videoId para lanzarlos por voz con "poneme mis favoritos".
 */
export function buildFavoritesVoiceSignal(
  playlistName = 'Mis Favoritos · YOUAPP'
): { sigId: string; signal: Record<string, unknown>; count: number } | null {
  const collected = collectSavedVaultItems();
  if (collected.length === 0) return null;
  const built = buildSavedMusicSignalPayload(collected, undefined, playlistName);
  if (!built) return null;
  return { ...built, count: collected.length };
}

// ============================================================================
// MY LISTS VAULT UNIFIED V1 — Fuente Única de Verdad para Bóveda Personal
// - Deduplica canciones guardadas en Música vs Videos (nunca doble tarjeta)
// - Construye señal reproducible directa para Mi Señal (/misenal1) sin pasar por /youmusic
// ============================================================================

import type { YouMusicWorkspace } from './youMusicPlaylistStore';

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

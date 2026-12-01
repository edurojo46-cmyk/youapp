const STORAGE_KEY = 'youapp_video_subtitles_v1';
export const VIDEO_SUBTITLE_CHANGED_EVENT = 'youapp:video-subtitle-changed';

let activeSubtitleVideoKey = '';

function readMap(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function writeMap(map: Record<string, string>): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

function emitSubtitleChange(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(VIDEO_SUBTITLE_CHANGED_EVENT));
}

export function resolveVideoSubtitleKey(
  item?: { id?: string | null; videoId?: string | null; sourceUrl?: string | null } | null
): string {
  if (!item) return '';
  const vid = String(item.videoId || '').trim();
  if (vid) return `v:${vid}`;
  const id = String(item.id || '').trim();
  if (id) return `id:${id}`;
  const url = String(item.sourceUrl || '').trim();
  if (url) return `u:${url}`;
  return '';
}

export function getVideoSubtitle(key: string): string {
  if (!key) return '';
  return String(readMap()[key] || '').trim();
}

export function setVideoSubtitle(key: string, text: string): void {
  if (!key) return;
  const map = readMap();
  const cleaned = text.trim().slice(0, 140);
  if (!cleaned) {
    delete map[key];
  } else {
    map[key] = cleaned;
  }
  writeMap(map);
  emitSubtitleChange();
}

export function setActiveSubtitleVideoKey(key: string): void {
  if (activeSubtitleVideoKey === key) return;
  activeSubtitleVideoKey = key;
  emitSubtitleChange();
}

export function getActiveSubtitleText(): string {
  return getVideoSubtitle(activeSubtitleVideoKey);
}

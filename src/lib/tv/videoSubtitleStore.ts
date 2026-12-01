const STORAGE_KEY = 'youapp_video_subtitles_v1';
export const VIDEO_SUBTITLE_CHANGED_EVENT = 'youapp:video-subtitle-changed';

export interface VideoSubtitleEntry {
  text: string;
  url?: string;
}

let activeSubtitleVideoKey = '';

function normalizeSafeUrl(raw?: string): string | undefined {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return undefined;
  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(trimmed)
      ? `https://${trimmed}`
      : '';
  if (!candidate) return undefined;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

function readMap(): Record<string, string | VideoSubtitleEntry> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, string | VideoSubtitleEntry>)
      : {};
  } catch {
    return {};
  }
}

function writeMap(map: Record<string, string | VideoSubtitleEntry>): void {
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

export function getVideoSubtitleEntry(key: string): VideoSubtitleEntry | null {
  if (!key) return null;
  const raw = readMap()[key];
  if (!raw) return null;
  if (typeof raw === 'string') {
    const t = raw.trim();
    return t ? { text: t } : null;
  }
  const text = String(raw.text || '').trim();
  const url = normalizeSafeUrl(raw.url);
  if (!text && !url) return null;
  return { text: text || url || '', url };
}

export function getVideoSubtitle(key: string): string {
  return getVideoSubtitleEntry(key)?.text || '';
}

export function setVideoSubtitle(key: string, text: string, url?: string): void {
  if (!key) return;
  const map = readMap();
  const cleanedText = text.trim().slice(0, 140);
  const cleanedUrl = normalizeSafeUrl(url);
  if (!cleanedText && !cleanedUrl) {
    delete map[key];
  } else {
    map[key] = {
      text: cleanedText || cleanedUrl || '',
      ...(cleanedUrl ? { url: cleanedUrl } : {})
    };
  }
  writeMap(map);
  emitSubtitleChange();
}

export function setActiveSubtitleVideoKey(key: string): void {
  if (activeSubtitleVideoKey === key) return;
  activeSubtitleVideoKey = key;
  emitSubtitleChange();
}

export function getActiveSubtitleEntry(): VideoSubtitleEntry | null {
  return getVideoSubtitleEntry(activeSubtitleVideoKey);
}

export function getActiveSubtitleText(): string {
  return getActiveSubtitleEntry()?.text || '';
}

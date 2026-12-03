import {
  buildCleanShortShareUrl,
  shareContentUniversal,
  YOUAPP_TV_SHORT_DESC
} from '../../components/ui/GlobalShareSheet';
import { getBackgroundAudioState } from '../../components/player/BackgroundAudioPlayer';

export interface YouAppShareVideoParams {
  videoId: string;
  startSec?: number;
  title?: string;
  channelName?: string;
  thumbnailUrl?: string;
}

export function getYouAppShareOrigin(): string {
  const envUrl = String(
    (import.meta as any).env?.VITE_PUBLIC_APP_URL ||
      (import.meta as any).env?.VITE_ATLAS_PUBLIC_URL ||
      ''
  )
    .trim()
    .replace(/\/+$/, '');
  if (envUrl && /^https:\/\/(www\.)?youapptv\.com$/i.test(envUrl)) return 'https://youapptv.com';
  return 'https://youapptv.com';
}

export function buildYouAppVideoShareUrl(params: YouAppShareVideoParams): string {
  const origin = getYouAppShareOrigin();
  const q = new URLSearchParams();
  if (params.videoId) q.set('v', params.videoId);
  if (params.startSec && Math.floor(params.startSec) > 0) {
    q.set('t', String(Math.floor(params.startSec)));
  }
  const activeBg = getBackgroundAudioState();
  const bgId = activeBg?.track?.videoId || '';
  if (/^[A-Za-z0-9_-]{11}$/.test(bgId) && bgId !== params.videoId) {
    q.set('bgVid', bgId);
    q.set('bgVol', String(Math.max(5, Math.min(100, activeBg.volume || 22))));
  }
  const qs = q.toString();
  return qs ? `${origin}/?${qs}` : `${origin}/`;
}

export function buildYouAppFullSignalShareUrl(signalId: string): string {
  const origin = getYouAppShareOrigin();
  const q = new URLSearchParams();
  q.set('signal', signalId);
  const activeBg = getBackgroundAudioState();
  const bgId = activeBg?.track?.videoId || '';
  if (/^[A-Za-z0-9_-]{11}$/.test(bgId)) {
    q.set('bgVid', bgId);
    q.set('bgVol', String(Math.max(5, Math.min(100, activeBg.volume || 22))));
  }
  return `${origin}/misenal1?${q.toString()}`;
}

export function buildWhatsAppShareHref(message: string, url: string): string {
  const shortUrl = buildCleanShortShareUrl(url);
  const text = `${message.trim()}\n${shortUrl}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function openWhatsAppSignalShare(params: {
  signalId: string;
  signalName?: string;
  itemCount?: number;
  description?: string;
}): string {
  const url = buildYouAppFullSignalShareUrl(params.signalId);
  const name = (params.signalName || 'Mi Señal').trim();
  const countTxt = params.itemCount && params.itemCount > 0 ? ` (${params.itemCount} videos)` : '';
  const message = `📺 ${name}${countTxt}\n${YOUAPP_TV_SHORT_DESC}`;
  const waHref = buildWhatsAppShareHref(message, url);
  if (typeof window !== 'undefined') {
    window.open(waHref, '_blank', 'noopener,noreferrer');
  }
  return waHref;
}

export function openWhatsAppMiTvShare(params: {
  channelName: string;
  shareUrl: string;
  itemCount?: number;
}): string {
  const shortUrl = buildCleanShortShareUrl(params.shareUrl);
  const countTxt = params.itemCount && params.itemCount > 0 ? ` (${params.itemCount} videos)` : '';
  const message = `📺 ${params.channelName}${countTxt}\n${YOUAPP_TV_SHORT_DESC}`;
  const waHref = buildWhatsAppShareHref(message, shortUrl);
  if (typeof window !== 'undefined') {
    window.open(waHref, '_blank', 'noopener,noreferrer');
  }
  return waHref;
}

export async function shareYouAppVideo(
  params: YouAppShareVideoParams & { customMessage?: string }
): Promise<{ status: 'shared' | 'copied' | 'cancelled'; url: string }> {
  const url = buildYouAppVideoShareUrl(params);
  const title = params.title || 'YOUAPP TV';
  const thumb =
    params.thumbnailUrl ||
    (/^[A-Za-z0-9_-]{11}$/.test(params.videoId || '')
      ? `https://i.ytimg.com/vi/${params.videoId}/mqdefault.jpg`
      : undefined);

  await shareContentUniversal({
    title,
    text: params.customMessage || YOUAPP_TV_SHORT_DESC,
    url,
    thumbnailUrl: thumb,
    badge: 'Video · YOUAPP TV'
  });
  return { status: 'shared', url };
}

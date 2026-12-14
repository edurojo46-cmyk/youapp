/**
 * @frozen YOUAPP_UNIVERSAL_SHARE_STANDARD_V1 (Aprobado y congelado 2026-12-02)
 * Estándar único y obligatorio para compartir cualquier señal o video en YOUAPP TV:
 * 1. Imagen HD grande (1280x900 JPEG): mosaico multi-imagen (62% principal + 2-3 apiladas)
 *    para señales/playlists; portada HD full-bleed sin bandas negras para videos individuales.
 * 2. Precarga inmediata en `readyThumbFile` para adjuntar la imagen en el mismo toque móvil.
 * 3. Mensaje estandarizado: Título + `YOUAPP_TV_SHORT_DESC` + URL corta oficial `https://youapptv.com/...`.
 * No degradar a miniaturas chicas (mqdefault 320x180) ni bypassear `shareContentUniversal`.
 * Ver especificación congelada: docs/standards/YOUAPP_UNIVERSAL_SHARE_STANDARD_V1.md
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  MessageCircle,
  Mic,
  QrCode,
  RadioTower,
  Send,
  Share2,
  Smartphone,
  Sparkles,
  Square,
  Trash2,
  X
} from 'lucide-react';
import { YouAppOfficialLogo } from './YouAppOfficialLogo';
import { getBackgroundAudioState } from '../player/BackgroundAudioPlayer';
import { useSignalStore } from '../../lib/tv/signalStore';
import { usePlayerStore } from '../../store/usePlayerStore';
import { supabase, supabaseAnonKey, supabaseUrl } from '../../lib/supabase';
import {
  clearPendingShareVoiceNote,
  getPendingShareVoiceNote
} from '../player/VoiceNoteBanner';
import { encodeAnimatedGif } from '../../lib/share/gifEncoder';
import {
  selectAtlasRedNodesForShare,
  type AtlasRedSelection
} from '../../lib/tv/atlasRedEngine';
import { SHOW_CREATOR_REPEATERS_UI } from '../../lib/tv/launchFeatureFlags';

export interface ShareSheetPayload {
  title: string;
  text: string;
  url: string;
  thumbnailUrl?: string;
  railThumbnails?: string[];
  networkNodes?: AtlasRedSelection;
  subtitle?: string;
  badge?: string;
}

function extractSignalRailThumbnails(payload: ShareSheetPayload): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const push = (u?: string) => {
    const clean = String(u || '').trim();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    out.push(clean);
  };
  if (Array.isArray(payload.railThumbnails)) {
    for (const u of payload.railThumbnails) push(u);
  }
  try {
    const parsed = new URL(payload.url, typeof window !== 'undefined' ? window.location.origin : 'https://youapptv.com');
    const idsParam = parsed.searchParams.get('ids');
    if (idsParam) {
      for (const rawId of idsParam.split(',')) {
        const vid = rawId.trim();
        if (/^[A-Za-z0-9_-]{11}$/.test(vid)) {
          push(`https://i.ytimg.com/vi/${vid}/hqdefault.jpg`);
        }
      }
    }
  } catch {
    // ignore invalid URL
  }
  if (out.length === 0 && payload.thumbnailUrl) {
    push(payload.thumbnailUrl);
  }
  // Fallback real a los videos de la señal activa si el enlace trae ?signal= sin ?ids=
  if (out.length < 4 && isSignalSharePayload(payload)) {
    try {
      const activeSignal = useSignalStore.getState().activeSignal;
      const currentBlock = usePlayerStore.getState().currentBlock;
      const curId = currentBlock?.contentItem?.providerId || currentBlock?.contentItem?.id || '';
      if (/^[A-Za-z0-9_-]{11}$/.test(curId)) {
        push(`https://i.ytimg.com/vi/${curId}/hqdefault.jpg`);
      }
      if (activeSignal?.schedule?.length) {
        for (const blk of activeSignal.schedule) {
          if (out.length >= 4) break;
          const vid = blk?.contentItem?.providerId || blk?.contentItem?.id || '';
          if (/^[A-Za-z0-9_-]{11}$/.test(vid)) {
            push(`https://i.ytimg.com/vi/${vid}/hqdefault.jpg`);
          } else if (blk?.contentItem?.thumbnail) {
            push(blk.contentItem.thumbnail);
          }
        }
      }
    } catch {
      // ignore store read errors
    }
  }
  return out.slice(0, 4);
}

function isSignalSharePayload(payload: ShareSheetPayload): boolean {
  if (Array.isArray(payload.railThumbnails) && payload.railThumbnails.length >= 2) return true;
  if (/sharedSignal=1|[?&](signal|ids)=/i.test(payload.url || '')) return true;
  if (/se[nñ]al/i.test(payload.badge || '')) return true;
  return false;
}

const SHARE_SHEET_EVENT = 'youapp:open-share-sheet';
const CANONICAL_SHARE_ORIGIN = 'https://youapptv.com';
export const YOUAPP_TV_SHORT_DESC =
  'YOUAPP TV · Tu televisor inteligente gratis con tus señales, cine, deportes y música en un solo lugar.';
let pendingPayload: ShareSheetPayload | null = null;

function extractYouTubeIdFromShareUrl(rawUrl?: string): string | null {
  const s = String(rawUrl || '').trim();
  if (!s) return null;
  try {
    const parsed = new URL(
      s,
      typeof window !== 'undefined' ? window.location.origin : CANONICAL_SHARE_ORIGIN
    );
    const directV = parsed.searchParams.get('v');
    if (directV && /^[A-Za-z0-9_-]{11}$/.test(directV)) return directV;
    const ids = parsed.searchParams.get('ids');
    if (ids) {
      const firstId = ids.split(',')[0]?.trim();
      if (firstId && /^[A-Za-z0-9_-]{11}$/.test(firstId)) return firstId;
    }
    const addParam = parsed.searchParams.get('add');
    if (addParam) {
      const m = addParam.match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([A-Za-z0-9_-]{11})/);
      if (m?.[1]) return m[1];
    }
  } catch {
    // fallback regex
  }
  const match = s.match(/(?:[?&]v=|youtu\.be\/|shorts\/|embed\/)([A-Za-z0-9_-]{11})/);
  return match?.[1] || null;
}

function resolveShareThumbnailUrl(payload: ShareSheetPayload): string {
  const raw = String(payload.thumbnailUrl || payload.railThumbnails?.[0] || '').trim();
  if (raw) {
    // Evitar bandas negras 4:3 de hqdefault en miniaturas de YouTube
    return raw.replace(/\/hqdefault\.jpg(\?.*)?$/i, '/mqdefault.jpg');
  }
  const ytId = extractYouTubeIdFromShareUrl(payload.url);
  if (ytId) return `https://i.ytimg.com/vi/${ytId}/mqdefault.jpg`;
  // Fallback a la portada real de la señal activa o video actual (evita foto ajena/vacía)
  try {
    const currentBlock = usePlayerStore.getState().currentBlock;
    const curId = currentBlock?.contentItem?.providerId || currentBlock?.contentItem?.id || '';
    if (/^[A-Za-z0-9_-]{11}$/.test(curId)) {
      return `https://i.ytimg.com/vi/${curId}/mqdefault.jpg`;
    }
    const activeSignal = useSignalStore.getState().activeSignal;
    const firstBlk = activeSignal?.schedule?.[0];
    const firstId = firstBlk?.contentItem?.providerId || firstBlk?.contentItem?.id || '';
    if (/^[A-Za-z0-9_-]{11}$/.test(firstId)) {
      return `https://i.ytimg.com/vi/${firstId}/mqdefault.jpg`;
    }
  } catch {
    // ignore store read errors
  }
  return '';
}

/**
 * Devuelve una URL corta, limpia y oficial de youapptv.com sin dominios personales
 * ni parámetros innecesarios de rastreo.
 */
export function buildCleanShortShareUrl(rawUrl: string): string {
  try {
    const parsed = new URL(
      rawUrl,
      typeof window !== 'undefined' ? window.location.origin : CANONICAL_SHARE_ORIGIN
    );
    const isLocalOrYouApp =
      parsed.hostname === 'youapptv.com' ||
      parsed.hostname === 'www.youapptv.com' ||
      parsed.hostname === 'youapp.tv' ||
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1';

    if (!isLocalOrYouApp) {
      const ytId = extractYouTubeIdFromShareUrl(parsed.toString());
      if (ytId) {
        return `${CANONICAL_SHARE_ORIGIN}/?v=${encodeURIComponent(ytId)}`;
      }
      return parsed.toString();
    }

    const clean = new URL(parsed.pathname || '/', CANONICAL_SHARE_ORIGIN);
    const keepParams = [
      'signal',
      'sharedSignal',
      'ids',
      'notes',
      'sync',
      'onda',
      'follow',
      'channels',
      'quick15',
      'v',
      't',
      'end',
      'cuts',
      'trailer',
      'poll',
      'add',
      'canal',
      'tab',
      'senal',
      'q',
      'ch',
      'bg',
      'bgVid',
      'bgVol',
      'voice',
      'voiceAt',
      'msg',
      'marks',
      'name'
    ];
    for (const key of keepParams) {
      const val = parsed.searchParams.get(key);
      if (val) clean.searchParams.set(key, val);
    }
    // Si el usuario tiene un tema sonando en segundo plano ("punto negro de la barra"),
    // empaquetarlo automáticamente en el enlace compartido (salvo que sea el mismo video).
    if (!clean.searchParams.has('bgVid')) {
      const activeBg = getBackgroundAudioState();
      const bgId = activeBg?.track?.videoId || '';
      const mainVid = clean.searchParams.get('v') || '';
      if (/^[A-Za-z0-9_-]{11}$/.test(bgId) && bgId !== mainVid) {
        clean.searchParams.set('bgVid', bgId);
        clean.searchParams.set('bgVol', String(Math.max(5, Math.min(100, activeBg.volume || 22))));
      }
    }
    // Si ?add= trae un enlace largo de YouTube en /reels o /search, acortarlo si corresponde
    const addVal = clean.searchParams.get('add');
    if (addVal && clean.pathname !== '/reels') {
      const ytId = extractYouTubeIdFromShareUrl(addVal);
      if (ytId && !clean.searchParams.has('v')) {
        clean.searchParams.delete('add');
        clean.searchParams.set('v', ytId);
      }
    }
    // Estándar universal /misenal1: si se comparte un video, tráiler o recorte (?v=, ?cuts=, ?trailer=1)
    // garantizar SIEMPRE sharedSignal=1 + ids=<videoId,...> para que el receptor abra ESE video exacto
    // en cualquier dispositivo sin caer a /login ni a otra señal local.
    if (/^\/misenal1\/?$/i.test(clean.pathname)) {
      const vParam = clean.searchParams.get('v')?.trim() || '';
      const hasValidV = /^[A-Za-z0-9_-]{11}$/.test(vParam);
      const isRichClip = Boolean(clean.searchParams.get('trailer') || clean.searchParams.get('cuts') || clean.searchParams.get('t'));
      if (hasValidV || isRichClip || clean.searchParams.has('ids')) {
        clean.searchParams.set('sharedSignal', '1');
      }
      if (hasValidV) {
        const existingIds = (clean.searchParams.get('ids') || '')
          .split(',')
          .map((s) => s.trim())
          .filter((s) => /^[A-Za-z0-9_-]{11}$/.test(s));
        let mergedIds = [vParam, ...existingIds.filter((id) => id !== vParam)];
        if (mergedIds.length < 2) {
          try {
            const activeSig = useSignalStore.getState().activeSignal;
            if (activeSig?.schedule?.length) {
              for (const blk of activeSig.schedule) {
                if (mergedIds.length >= 12) break;
                const bid = String((blk?.contentItem as any)?.providerId || blk?.contentItem?.id || '').trim();
                if (/^[A-Za-z0-9_-]{11}$/.test(bid) && !mergedIds.includes(bid)) {
                  mergedIds.push(bid);
                }
              }
            }
          } catch {
            // ignore
          }
        }
        clean.searchParams.set('ids', mergedIds.slice(0, 12).join(','));
      }
    }

    // Si no hay ?signal= pero sí ?ids= (señal temporal), conservar ids para que abra bien
    if (!clean.searchParams.has('signal')) {
      const ids = parsed.searchParams.get('ids');
      const name = parsed.searchParams.get('name');
      if (ids && !clean.searchParams.has('ids')) clean.searchParams.set('ids', ids);
      if (name && !clean.searchParams.has('name')) clean.searchParams.set('name', name);
    }
    return clean.toString();
  } catch {
    return rawUrl;
  }
}

function upgradeYouTubeThumbForCanvas(url: string): string {
  const clean = String(url || '').trim();
  if (!clean) return '';
  // Usar hqdefault (480x360, recortado 16:9 sin bandas negras en drawCoverClipped) en vez de mqdefault (320x180)
  return clean.replace(/\/mqdefault\.jpg(\?.*)?$/i, '/hqdefault.jpg');
}

async function generateRichShareImageFile(
  payload: ShareSheetPayload,
  isSignal: boolean,
  railThumbs: string[],
  effectiveThumbUrl: string
): Promise<File | null> {
  try {
    const W = 1280;
    const H = 900;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Fondo oscuro cinematográfico
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#090e1a');
    bgGrad.addColorStop(1, '#04070f');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    const mediaH = 696;
    const cleanTitle = (payload.title || 'YOUAPP TV')
      .replace(/\s*·\s*(Mi señal en YOUAPP|YOUAPP TV|YOUAPPTV|YOUAPP|YOU MUSIC)\s*$/i, '')
      .trim();

    if (isSignal) {
      const uniqueThumbs = Array.from(
        new Set(
          [...railThumbs, effectiveThumbUrl]
            .map((u) => upgradeYouTubeThumbForCanvas(u))
            .filter(Boolean)
        )
      ).slice(0, 4);

      const loaded = (await Promise.all(uniqueThumbs.map((u) => loadThumbImage(u)))).filter(
        (img): img is HTMLImageElement => Boolean(img)
      );

      if (loaded.length > 0) {
        const gap = 4;
        const leftW = Math.round(W * 0.62);
        const rightX = leftW + gap;
        const rightW = W - rightX;

        // Imagen principal grande a la izquierda (62%)
        drawCoverClipped(ctx, loaded[0], 0, 0, leftW, mediaH, 0);

        // Columna derecha (38%) con 2 o 3 imágenes apiladas de la señal
        const sideImgs =
          loaded.length >= 4
            ? [loaded[1], loaded[2], loaded[3]]
            : loaded.length === 3
            ? [loaded[1], loaded[2]]
            : loaded.length === 2
            ? [loaded[1], loaded[0]]
            : [loaded[0], loaded[0]];

        const slotCount = sideImgs.length;
        const slotH = Math.floor((mediaH - gap * (slotCount - 1)) / slotCount);
        for (let i = 0; i < slotCount; i += 1) {
          const sy = i * (slotH + gap);
          const sh = i === slotCount - 1 ? mediaH - sy : slotH;
          drawCoverClipped(ctx, sideImgs[i], rightX, sy, rightW, sh, 0);
        }

        // Líneas sutiles de vidrio entre los mosaicos
        ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.fillRect(leftW, 0, gap, mediaH);
        for (let i = 1; i < slotCount; i += 1) {
          ctx.fillRect(rightX, i * (slotH + gap) - gap, rightW, gap);
        }
      }
    } else {
      const highUrl = upgradeYouTubeThumbForCanvas(effectiveThumbUrl);
      const img = (await loadThumbImage(highUrl)) || (await loadThumbImage(effectiveThumbUrl));
      if (img) {
        drawCoverClipped(ctx, img, 0, 0, W, mediaH, 0);
      }
    }

    // Degradado suave en la unión con el pie
    const scrim = ctx.createLinearGradient(0, mediaH - 150, 0, mediaH + 10);
    scrim.addColorStop(0, 'rgba(6, 10, 20, 0)');
    scrim.addColorStop(1, 'rgba(6, 10, 20, 0.96)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, mediaH - 150, W, 160);

    // Badge superior izquierdo YOUAPP TV
    const badgeLabel = isSignal ? 'YOUAPP TV · SEÑAL' : 'YOUAPP TV';
    ctx.font = '800 26px system-ui, -apple-system, sans-serif';
    const bw = Math.round(ctx.measureText(badgeLabel).width + 48);
    const bh = 54;
    ctx.save();
    drawRoundedRect(ctx, 28, 28, bw, bh, 27);
    ctx.fillStyle = 'rgba(8, 13, 24, 0.84)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeLabel, 52, 28 + bh / 2 + 1);
    ctx.textBaseline = 'alphabetic';
    ctx.restore();

    // Pie editorial con título + descripción breve de YOUAPP TV + dominio corto
    const padX = 36;
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 44px system-ui, -apple-system, sans-serif';
    const titleLines = wrapCanvasText(ctx, cleanTitle || 'YOUAPP TV', W - padX * 2, 1);
    ctx.fillText(titleLines[0] || cleanTitle || 'YOUAPP TV', padX, mediaH + 62);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 25px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      'YOUAPP TV · Tu televisor inteligente gratis con señales, cine, deportes y música',
      padX,
      mediaH + 114
    );

    ctx.fillStyle = '#38bdf8';
    ctx.font = '700 24px system-ui, -apple-system, sans-serif';
    ctx.fillText('youapptv.com', padX, mediaH + 162);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92)
    );
    if (!blob) return null;
    return new File([blob], isSignal ? 'youapptv-senal.jpg' : 'youapptv-video.jpg', {
      type: 'image/jpeg'
    });
  } catch {
    return null;
  }
}

async function fetchThumbnailAsFile(
  thumbUrl: string,
  fileName = 'youapptv-miniatura.jpg'
): Promise<File | null> {
  const clean = String(thumbUrl || '').trim();
  if (!clean) return null;
  if (clean.startsWith('data:image/')) {
    return dataUrlToImageFile(clean, fileName);
  }
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3200);
    const res = await fetch(clean, { mode: 'cors', signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob || blob.size < 100) return null;
    const mime = blob.type && blob.type.startsWith('image/') ? blob.type : 'image/jpeg';
    const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
    return new File([blob], fileName.replace(/\.[a-z]+$/i, `.${ext}`), { type: mime });
  } catch {
    return null;
  }
}

/**
 * Abre siempre la Tarjeta Moderna de Compartir YOUAPP (Liquid Glass)
 * con vista previa visual, WhatsApp, Telegram, X, QR, descarga de Tarjeta PNG
 * y botón "Más apps" conectado al diálogo nativo del teléfono / APK.
 */
function dataUrlToImageFile(dataUrl: string, fileName = 'evento-youapp.jpg'): File | null {
  try {
    const parts = dataUrl.split(',');
    if (parts.length < 2) return null;
    const mimeMatch = parts[0].match(/data:([^;]+);base64/i);
    const mime = mimeMatch?.[1] || 'image/jpeg';
    const bin = atob(parts[1]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
    return new File([bytes], fileName.replace(/\.[a-z]+$/i, `.${ext}`), { type: mime });
  } catch {
    return null;
  }
}

export async function shareContentUniversal(payload: ShareSheetPayload): Promise<void> {
  pendingPayload = payload;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(SHARE_SHEET_EVENT));
  }
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const candidate = line ? `${line} ${w}` : w;
    if (ctx.measureText(candidate).width <= maxWidth) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      line = w;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (line && lines.length < maxLines) {
    lines.push(line);
  }
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    lines[maxLines - 1] = `${lines[maxLines - 1].replace(/[.,;:\s]+$/, '')}…`;
  }
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

async function drawStoryCardFrame(
  ctx: CanvasRenderingContext2D,
  payload: ShareSheetPayload,
  loadedImg: HTMLImageElement | null,
  progress: number
): Promise<void> {
  const W = 1080;
  const H = 1350;

  // 1. Fondo degradado Apple oscuro con brillo dinámico
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#0a0f1d');
  bgGrad.addColorStop(0.5, '#111827');
  bgGrad.addColorStop(1, '#070b14');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  const shiftX = Math.sin(progress * Math.PI * 2) * 70;
  const glow1 = ctx.createRadialGradient(W * 0.25 + shiftX, H * 0.2, 40, W * 0.25 + shiftX, H * 0.2, 520);
  glow1.addColorStop(0, 'rgba(56, 189, 248, 0.3)');
  glow1.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);

  const glow2 = ctx.createRadialGradient(W * 0.8 - shiftX, H * 0.82, 40, W * 0.8 - shiftX, H * 0.82, 520);
  glow2.addColorStop(0, 'rgba(139, 92, 246, 0.26)');
  glow2.addColorStop(1, 'rgba(139, 92, 246, 0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);

  // 2. Tarjeta central glaseada
  const cardX = 76;
  const cardY = 120;
  const cardW = W - 152;
  const cardH = H - 240;

  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 48);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.stroke();
  ctx.restore();

  // 3. Badge superior
  const badgeText = (payload.badge || 'YOUAPP TV').toUpperCase();
  ctx.font = '700 28px system-ui, -apple-system, sans-serif';
  const badgeW = ctx.measureText(badgeText).width + 56;
  drawRoundedRect(ctx, cardX + 52, cardY + 52, badgeW, 54, 27);
  ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#7dd3fc';
  ctx.fillText(badgeText, cardX + 80, cardY + 89);

  // 4. Miniatura 16:9 con movimiento suave (Ken Burns zoom + paneo)
  const thumbX = cardX + 52;
  const thumbY = cardY + 140;
  const thumbW = cardW - 104;
  const thumbH = Math.round((thumbW * 9) / 16);

  ctx.save();
  drawRoundedRect(ctx, thumbX, thumbY, thumbW, thumbH, 30);
  ctx.clip();
  const thumbGrad = ctx.createLinearGradient(thumbX, thumbY, thumbX + thumbW, thumbY + thumbH);
  thumbGrad.addColorStop(0, '#1e293b');
  thumbGrad.addColorStop(1, '#0f172a');
  ctx.fillStyle = thumbGrad;
  ctx.fillRect(thumbX, thumbY, thumbW, thumbH);

  if (loadedImg) {
    const zoom = 1.0 + progress * 0.14;
    const baseScale = Math.max(thumbW / loadedImg.width, thumbH / loadedImg.height) * zoom;
    const dw = loadedImg.width * baseScale;
    const dh = loadedImg.height * baseScale;
    const panX = (progress - 0.5) * 32;
    ctx.drawImage(loadedImg, thumbX + (thumbW - dw) / 2 - panX, thumbY + (thumbH - dh) / 2, dw, dh);
  } else {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.font = '800 72px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('YOUAPP TV', thumbX + thumbW / 2, thumbY + thumbH / 2 + 24);
    ctx.textAlign = 'left';
  }
  ctx.restore();

  // 5. Título y subtítulo
  const cleanTitle = payload.title
    .replace(/\s*·\s*(Mi señal en YOUAPP|YOUAPP TV|YOUAPPTV|YOUAPP|YOU MUSIC)\s*$/i, '')
    .trim();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 50px system-ui, -apple-system, sans-serif';
  const titleLines = wrapCanvasText(ctx, cleanTitle || 'Mi Señal en YOUAPP', thumbW, 3);
  let textY = thumbY + thumbH + 86;
  for (const line of titleLines) {
    ctx.fillText(line, thumbX, textY);
    textY += 64;
  }

  if (payload.subtitle) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 32px system-ui, -apple-system, sans-serif';
    ctx.fillText(payload.subtitle.slice(0, 48), thumbX, textY + 12);
  }

  // 6. Pie de marca
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.fillRect(thumbX, cardY + cardH - 130, thumbW, 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 36px system-ui, -apple-system, sans-serif';
  ctx.fillText('YOUAPP TV', thumbX, cardY + cardH - 64);
  ctx.fillStyle = '#38bdf8';
  ctx.font = '600 30px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('youapptv.com', thumbX + thumbW, cardY + cardH - 64);
  ctx.textAlign = 'left';
}

async function loadThumbImage(url?: string): Promise<HTMLImageElement | null> {
  if (!url) return null;
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });
  } catch {
    return null;
  }
}

function drawCoverClipped(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  // Recorta bandas negras 4:3 de hqdefault (12.5% arriba/abajo)
  const isHq43 = Math.abs(img.width / Math.max(1, img.height) - 4 / 3) < 0.08;
  let sx = 0;
  let sy = isHq43 ? Math.round(img.height * 0.125) : 0;
  let sw = img.width;
  let sh = isHq43 ? Math.round(img.height * 0.75) : img.height;
  const srcRatio = sw / Math.max(1, sh);
  const dstRatio = w / Math.max(1, h);
  if (srcRatio > dstRatio) {
    const newW = Math.round(sh * dstRatio);
    sx += Math.round((sw - newW) / 2);
    sw = newW;
  } else {
    const newH = Math.round(sw / dstRatio);
    sy += Math.round((sh - newH) / 2);
    sh = newH;
  }
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, r);
  ctx.clip();
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  ctx.restore();
}

async function generateSignalRailCardBlob(payload: ShareSheetPayload): Promise<Blob | null> {
  const baseFrame = await loadThumbImage('/share-signal-rail-frame.jpg');
  if (!baseFrame) return null;
  const W = baseFrame.width || 1376;
  const H = baseFrame.height || 768;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(baseFrame, 0, 0, W, H);
  const thumbs = extractSignalRailThumbnails(payload);
  const loadedThumbs = await Promise.all(thumbs.map((u) => loadThumbImage(u)));

  // 1. Pantalla principal izquierda
  const mainX = W * 0.0685;
  const mainY = H * 0.126;
  const mainW = W * 0.646;
  const mainH = H * 0.673;
  const mainR = W * 0.014;
  if (loadedThumbs[0]) {
    drawCoverClipped(ctx, loadedThumbs[0], mainX, mainY, mainW, mainH, mainR);
  }

  // Degradado inferior + título real
  ctx.save();
  drawRoundedRect(ctx, mainX, mainY, mainW, mainH, mainR);
  ctx.clip();
  const scrimY = mainY + mainH * 0.58;
  const scrim = ctx.createLinearGradient(0, scrimY, 0, mainY + mainH);
  scrim.addColorStop(0, 'rgba(5, 8, 16, 0)');
  scrim.addColorStop(1, 'rgba(5, 8, 16, 0.9)');
  ctx.fillStyle = scrim;
  ctx.fillRect(mainX, scrimY, mainW, mainH * 0.42);

  const cleanTitle = payload.title
    .replace(/\s*·\s*(Mi señal en YOUAPP|YOUAPP TV|YOUAPPTV|YOUAPP|YOU MUSIC)\s*$/i, '')
    .trim();
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${Math.round(W * 0.028)}px system-ui, -apple-system, sans-serif`;
  const titleLines = wrapCanvasText(ctx, cleanTitle || 'Mi Señal en YOUAPP', mainW - W * 0.05, 1);
  ctx.fillText(titleLines[0] || cleanTitle, mainX + W * 0.024, mainY + mainH - H * 0.082);
  ctx.fillStyle = '#7dd3fc';
  ctx.font = `700 ${Math.round(W * 0.0155)}px system-ui, -apple-system, sans-serif`;
  const subText = payload.subtitle || 'Señal de TV en cadena · Emisión continua';
  ctx.fillText(subText.slice(0, 62), mainX + W * 0.024, mainY + mainH - H * 0.036);
  ctx.restore();

  // Badge superior izquierdo: [torre] YOUAPPTV
  const bx = W * 0.082;
  const by = H * 0.148;
  const bw = W * 0.228;
  const bh = H * 0.094;
  ctx.save();
  drawRoundedRect(ctx, bx, by, bw, bh, bh / 2);
  const bGrad = ctx.createLinearGradient(bx, by, bx, by + bh);
  bGrad.addColorStop(0, 'rgba(28, 34, 48, 0.92)');
  bGrad.addColorStop(1, 'rgba(12, 16, 26, 0.96)');
  ctx.fillStyle = bGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Copiar el ícono blanco de torre desde el marco base
  ctx.drawImage(
    baseFrame,
    W * 0.096,
    H * 0.161,
    W * 0.036,
    H * 0.072,
    bx + W * 0.013,
    by + bh * 0.13,
    W * 0.033,
    bh * 0.74
  );

  ctx.font = `800 ${Math.round(W * 0.0245)}px system-ui, -apple-system, sans-serif`;
  ctx.textBaseline = 'middle';
  const tx = bx + W * 0.052;
  const ty = by + bh * 0.52;
  ctx.fillStyle = '#ffffff';
  ctx.fillText('YOUAPP', tx, ty);
  const w1 = ctx.measureText('YOUAPP').width;
  ctx.fillStyle = '#3b82f6';
  ctx.fillText('TV', tx + w1 + 1, ty);
  ctx.textBaseline = 'alphabetic';
  ctx.restore();

  // 2. Tres miniaturas en cadena a la derecha
  const ys = [0.151, 0.386, 0.621];
  for (let i = 0; i < 3; i += 1) {
    const tImg = loadedThumbs[i + 1] || loadedThumbs[0];
    if (tImg) {
      drawCoverClipped(ctx, tImg, W * 0.7625, H * ys[i], W * 0.191, H * 0.188, W * 0.009);
    }
  }

  return new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
}

async function generateStoryCardBlob(payload: ShareSheetPayload): Promise<Blob | null> {
  if (isSignalSharePayload(payload)) {
    const railBlob = await generateSignalRailCardBlob(payload);
    if (railBlob) return railBlob;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const img = await loadThumbImage(payload.thumbnailUrl);
  await drawStoryCardFrame(ctx, payload, img, 0.35);
  return new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
}

async function generateAnimatedGifBlob(payload: ShareSheetPayload): Promise<Blob | null> {
  const gw = 480;
  const gh = 270;
  const canvas = document.createElement('canvas');
  canvas.width = gw;
  canvas.height = gh;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  const img = await loadThumbImage(payload.thumbnailUrl);
  const frames: Uint8ClampedArray[] = [];
  // Solo la foto a pantalla completa con zoom cinematográfico suave de lejos (1.00x) a cerca (1.26x)
  const totalFrames = 16;
  for (let i = 0; i < totalFrames; i += 1) {
    const t = i / (totalFrames - 1);
    const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    ctx.fillStyle = '#05070c';
    ctx.fillRect(0, 0, gw, gh);

    if (img) {
      const zoom = 1.0 + eased * 0.26;
      const scale = Math.max(gw / img.width, gh / img.height) * zoom;
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, (gw - dw) / 2, (gh - dh) / 2, dw, dh);
    } else {
      const grad = ctx.createLinearGradient(0, 0, gw, gh);
      grad.addColorStop(0, '#0f172a');
      grad.addColorStop(1, '#1e293b');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, gw, gh);
    }
    frames.push(ctx.getImageData(0, 0, gw, gh).data);
  }
  return encodeAnimatedGif(gw, gh, frames, 11);
}

export const GlobalShareSheet: React.FC = () => {
  const [payload, setPayload] = useState<ShareSheetPayload | null>(null);
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [showMoreExport, setShowMoreExport] = useState(false);
  const [includeNetwork, setIncludeNetwork] = useState(true);
  const [savingCard, setSavingCard] = useState(false);
  const [savingGif, setSavingGif] = useState(false);
  const [readyGifFile, setReadyGifFile] = useState<File | null>(null);
  const [readyThumbFile, setReadyThumbFile] = useState<File | null>(null);
  const [voiceNoteId, setVoiceNoteId] = useState<string>('');
  const [voiceAtSec, setVoiceAtSec] = useState<number>(0);
  const [voicePreviewUrl, setVoicePreviewUrl] = useState<string>('');
  const [voiceRecording, setVoiceRecording] = useState(false);
  const [voiceUploading, setVoiceUploading] = useState(false);
  const [voiceSeconds, setVoiceSeconds] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  // Estudio Remix: Dedicatoria + Recorte Inicio/Fin + Marcadores + Mini-Cápsula (2-3 videos)
  const [remixMsg, setRemixMsg] = useState<string>('');
  const [remixStudioOpen, setRemixStudioOpen] = useState(false);
  const [clipStartInput, setClipStartInput] = useState<string>('');
  const [clipEndInput, setClipEndInput] = useState<string>('');
  const [remixMarks, setRemixMarks] = useState<Array<{ sec: number; label: string }>>([]);
  const [markTimeInput, setMarkTimeInput] = useState<string>('');
  const [markLabelInput, setMarkLabelInput] = useState<string>('');
  const [capsuleExtraIds, setCapsuleExtraIds] = useState<string[]>([]);
  const [capsuleInput, setCapsuleInput] = useState<string>('');
  const voiceRecorderRef = useRef<MediaRecorder | null>(null);

  const parseClockInput = (raw: string): number | null => {
    const s = raw.trim();
    if (!s) return null;
    if (/^\d+$/.test(s)) return Math.max(0, Number(s));
    const parts = s.split(':').map((p) => Number(p.trim()));
    if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return null;
  };

  const formatMmSs = (sec: number): string => {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r < 10 ? '0' : ''}${r}`;
  };

  const extractYtIdQuick = (raw: string): string => {
    const s = raw.trim();
    if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
    const m = s.match(/(?:[?&]v=|youtu\.be\/|shorts\/|embed\/)([A-Za-z0-9_-]{11})/);
    return m?.[1] || '';
  };
  const voiceChunksRef = useRef<Blob[]>([]);
  const voiceTimerRef = useRef<number | null>(null);
  const voiceStreamRef = useRef<MediaStream | null>(null);

  const stopVoiceTimerAndStream = () => {
    if (voiceTimerRef.current) {
      window.clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    if (voiceStreamRef.current) {
      voiceStreamRef.current.getTracks().forEach((t) => t.stop());
      voiceStreamRef.current = null;
    }
  };

  const clearVoiceNote = () => {
    try {
      if (voiceRecorderRef.current && voiceRecorderRef.current.state !== 'inactive') {
        voiceRecorderRef.current.stop();
      }
    } catch {
      // ignore
    }
    stopVoiceTimerAndStream();
    if (voicePreviewUrl && voicePreviewUrl !== getPendingShareVoiceNote()?.previewUrl) {
      URL.revokeObjectURL(voicePreviewUrl);
    }
    setVoiceRecording(false);
    setVoiceUploading(false);
    setVoiceNoteId('');
    setVoiceAtSec(0);
    setVoicePreviewUrl('');
    setVoiceSeconds(0);
    setVoiceError(null);
    clearPendingShareVoiceNote();
  };

  const startVoiceRecording = async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setVoiceError('Tu navegador no permite grabar audio.');
      return;
    }
    clearVoiceNote();
    setVoiceError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      voiceStreamRef.current = stream;
      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : MediaRecorder.isTypeSupported('audio/webm')
            ? 'audio/webm'
            : '';
      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 32000 }) : new MediaRecorder(stream);
      voiceRecorderRef.current = recorder;
      voiceChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) voiceChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stopVoiceTimerAndStream();
        setVoiceRecording(false);
        const blob = new Blob(voiceChunksRef.current, { type: recorder.mimeType || mime || 'audio/webm' });
        if (blob.size < 300) {
          setVoiceError('Audio muy corto, intentá de nuevo.');
          return;
        }
        const preview = URL.createObjectURL(blob);
        setVoicePreviewUrl(preview);
        setVoiceUploading(true);
        try {
          const cleanMime = String(blob.type || 'audio/webm')
            .split(';')[0]
            .trim()
            .toLowerCase();
          const safeMime = cleanMime.startsWith('audio/') ? cleanMime : 'audio/webm';
          const base = String(supabaseUrl || '').trim().replace(/\/+$/, '');
          let fileName = '';

          // 1. Subir vía Edge Function `lecturas-rss?mode=upload-voice` (evita 400 RLS en Storage directo)
          if (base) {
            const upRes = await fetch(`${base}/functions/v1/lecturas-rss?mode=upload-voice`, {
              method: 'POST',
              headers: {
                'Content-Type': safeMime,
                ...(supabaseAnonKey
                  ? { apikey: supabaseAnonKey, Authorization: `Bearer ${supabaseAnonKey}` }
                  : {})
              },
              body: blob
            });
            const upJson = (await upRes.json().catch(() => null)) as { ok?: boolean; fileName?: string } | null;
            if (upRes.ok && upJson?.ok && upJson.fileName) {
              fileName = upJson.fileName;
            }
          }

          // 2. Fallback directo a Storage solo si la Edge Function no respondió
          if (!fileName) {
            const ext =
              cleanMime.includes('mp4') || cleanMime.includes('m4a') || cleanMime.includes('aac')
                ? 'm4a'
                : cleanMime.includes('ogg')
                  ? 'ogg'
                  : cleanMime.includes('mpeg') || cleanMime.includes('mp3')
                    ? 'mp3'
                    : cleanMime.includes('wav')
                      ? 'wav'
                      : 'webm';
            const hexBytes = new Uint8Array(6);
            if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
              crypto.getRandomValues(hexBytes);
            } else {
              for (let i = 0; i < 6; i += 1) hexBytes[i] = Math.floor(Math.random() * 256);
            }
            const hex = Array.from(hexBytes)
              .map((b) => b.toString(16).padStart(2, '0'))
              .join('');
            fileName = `v_${hex}.${ext}`;

            const { error: uploadErr } = await supabase.storage
              .from('youapp-voice-notes')
              .upload(fileName, blob, {
                contentType: safeMime,
                upsert: false
              });
            if (uploadErr) {
              throw new Error(uploadErr.message || 'No se pudo subir el audio');
            }
          }
          setVoiceNoteId(fileName);
        } catch (err: unknown) {
          setVoiceError(err instanceof Error ? err.message : 'No se pudo subir el mensaje de audio.');
          URL.revokeObjectURL(preview);
          setVoicePreviewUrl('');
        } finally {
          setVoiceUploading(false);
        }
      };

      recorder.start(250);
      setVoiceRecording(true);
      setVoiceSeconds(0);
      const startedAt = Date.now();
      voiceTimerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - startedAt) / 1000);
        setVoiceSeconds(elapsed);
        if (elapsed >= 30 && voiceRecorderRef.current?.state === 'recording') {
          voiceRecorderRef.current.stop();
        }
      }, 250);
    } catch {
      stopVoiceTimerAndStream();
      setVoiceError('Necesitás permitir el micrófono para grabar audio.');
    }
  };

  const stopVoiceRecording = () => {
    try {
      if (voiceRecorderRef.current && voiceRecorderRef.current.state === 'recording') {
        voiceRecorderRef.current.stop();
      }
    } catch {
      stopVoiceTimerAndStream();
      setVoiceRecording(false);
    }
  };

  useEffect(() => {
    const preRecorded = getPendingShareVoiceNote();
    if (preRecorded?.fileName) {
      setVoiceNoteId(preRecorded.fileName);
      setVoiceAtSec(preRecorded.atSec || 0);
      setVoicePreviewUrl(preRecorded.previewUrl || '');
      setVoiceSeconds(preRecorded.seconds || 0);
      setVoiceError(null);
      setVoiceUploading(false);
    } else {
      clearVoiceNote();
    }
    setRemixMsg('');
    setRemixStudioOpen(false);
    setClipStartInput('');
    setClipEndInput('');
    setRemixMarks([]);
    setMarkTimeInput('');
    setMarkLabelInput('');
    setCapsuleExtraIds([]);
    setCapsuleInput('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payload?.url]);
  const [cardNotice, setCardNotice] = useState<string | null>(null);

  useEffect(() => {
    const onOpen = () => {
      setPayload(pendingPayload);
      setCopied(false);
      setShowQr(false);
      setShowMoreExport(false);
      setIncludeNetwork(true);
      setReadyGifFile(null);
      setReadyThumbFile(null);
      setCardNotice(null);
    };
    window.addEventListener(SHARE_SHEET_EVENT, onOpen);
    return () => window.removeEventListener(SHARE_SHEET_EVENT, onOpen);
  }, []);

  // Precargar la imagen HD grande (mosaico multi-imagen para señales o 1280x900 para videos)
  // apenas se abre la tarjeta, para que navigator.share({ files }) se dispare en el mismo toque.
  useEffect(() => {
    if (!payload) {
      setReadyThumbFile(null);
      return;
    }
    let cancelled = false;
    const effThumb = resolveShareThumbnailUrl(payload);
    const isSig = isSignalSharePayload(payload);
    const baseThumbs = isSig
      ? extractSignalRailThumbnails({ ...payload, thumbnailUrl: effThumb || payload.thumbnailUrl })
      : [];
    const cTitle = payload.title
      .replace(/\s*·\s*(Mi señal en YOUAPP|YOUAPP TV|YOUAPPTV|YOUAPP|YOU MUSIC)\s*$/i, '')
      .trim();
    const netNodes: AtlasRedSelection = isSig
      ? payload.networkNodes ||
        selectAtlasRedNodesForShare({
          signalId: cTitle || 'signal',
          signalName: cTitle || payload.title
        })
      : { repetidor: null, repetidora: null };
    const useNet = isSig && Boolean(netNodes.repetidor || netNodes.repetidora) && includeNetwork;
    const resolvedRail = useNet
      ? [
          baseThumbs[0] || effThumb || '',
          baseThumbs[1] || baseThumbs[0] || effThumb || '',
          netNodes.repetidor?.thumbnailUrl || baseThumbs[2] || baseThumbs[0] || '',
          netNodes.repetidora?.thumbnailUrl || baseThumbs[3] || baseThumbs[0] || ''
        ]
      : baseThumbs;

    if (!effThumb && resolvedRail.length === 0) {
      setReadyThumbFile(null);
      return;
    }

    void generateRichShareImageFile(payload, isSig, resolvedRail, effThumb).then(async (richFile) => {
      if (cancelled) return;
      if (richFile) {
        setReadyThumbFile(richFile);
        return;
      }
      if (effThumb) {
        const fallback = await fetchThumbnailAsFile(effThumb, 'youapptv-miniatura.jpg');
        if (!cancelled) setReadyThumbFile(fallback);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [payload, includeNetwork]);

  if (!payload) return null;

  const effectiveThumbUrl = resolveShareThumbnailUrl(payload);
  const cleanTitle = payload.title
    .replace(/\s*·\s*(Mi señal en YOUAPP|YOUAPP TV|YOUAPPTV|YOUAPP|YOU MUSIC)\s*$/i, '')
    .trim();
  const signalShare = isSignalSharePayload(payload);
  const baseRailThumbs = signalShare
    ? extractSignalRailThumbnails({ ...payload, thumbnailUrl: effectiveThumbUrl || payload.thumbnailUrl })
    : [];
  const activeNetNodes: AtlasRedSelection = signalShare
    ? payload.networkNodes ||
      selectAtlasRedNodesForShare({
        signalId: cleanTitle || 'signal',
        signalName: cleanTitle || payload.title
      })
    : { repetidor: null, repetidora: null };
  const hasNetworkNodes = Boolean(activeNetNodes.repetidor || activeNetNodes.repetidora);
  const useNetwork = signalShare && hasNetworkNodes && includeNetwork;
  const railThumbs = useNetwork
    ? [
        baseRailThumbs[0] || effectiveThumbUrl || '',
        baseRailThumbs[1] || baseRailThumbs[0] || effectiveThumbUrl || '',
        activeNetNodes.repetidor?.thumbnailUrl || baseRailThumbs[2] || baseRailThumbs[0] || '',
        activeNetNodes.repetidora?.thumbnailUrl || baseRailThumbs[3] || baseRailThumbs[0] || ''
      ]
    : baseRailThumbs;
  const isAndroidWebView =
    typeof window !== 'undefined' &&
    (Boolean((window as unknown as { YouAppAndroidPiP?: unknown }).YouAppAndroidPiP) ||
      /;\s*wv\)/i.test(navigator.userAgent || ''));
  const baseRichShareUrl = buildCleanShortShareUrl(payload.url);
  const parsedClipStart = parseClockInput(clipStartInput);
  const parsedClipEnd = parseClockInput(clipEndInput);
  const richShareUrl = (() => {
    try {
      const u = new URL(baseRichShareUrl);
      // Si el usuario armó una Mini-Cápsula de 2-3 videos, empaquetar en /mitv?ids=...
      if (capsuleExtraIds.length > 0) {
        const primaryVid =
          u.searchParams.get('v') ||
          extractYouTubeIdFromShareUrl(payload.url) ||
          usePlayerStore.getState().currentBlock?.contentItem?.providerId ||
          '';
        const allIds = Array.from(
          new Set([primaryVid, ...capsuleExtraIds].filter((id) => /^[A-Za-z0-9_-]{11}$/.test(id)))
        ).slice(0, 3);
        if (allIds.length >= 2) {
          u.pathname = '/mitv';
          u.searchParams.delete('v');
          u.searchParams.set('ids', allIds.join(','));
          u.searchParams.set('ch', (remixMsg.trim() || cleanTitle || 'Cápsula YOUAPP').slice(0, 40));
        }
      }
      if (parsedClipStart !== null && parsedClipStart > 0) {
        u.searchParams.set('t', String(parsedClipStart));
      }
      if (parsedClipEnd !== null && parsedClipEnd > (parsedClipStart || 0)) {
        u.searchParams.set('end', String(parsedClipEnd));
      }
      if (remixMsg.trim()) {
        u.searchParams.set('msg', remixMsg.trim().slice(0, 90));
      }
      if (remixMarks.length > 0) {
        u.searchParams.set(
          'marks',
          remixMarks
            .slice(0, 3)
            .map((m) => `${m.sec}:${m.label.replace(/[|:]/g, ' ').trim().slice(0, 36)}`)
            .join('|')
        );
      }
      if (voiceNoteId) {
        u.searchParams.set('voice', voiceNoteId);
        if (voiceAtSec > 2) {
          u.searchParams.set('voiceAt', String(voiceAtSec));
        }
      }
      return u.toString();
    } catch {
      return baseRichShareUrl;
    }
  })();
  const xShareUrl = richShareUrl;
  const displayTitle = cleanTitle || payload.title?.trim() || 'YOUAPP TV';
  const shareTitle = `${displayTitle} · YOUAPP TV`;
  const hasBgMusic = /[?&]bgVid=[A-Za-z0-9_-]{11}/.test(richShareUrl);
  const hasVoiceNote = Boolean(voiceNoteId) || /[?&]voice=v_[a-f0-9]{12}\./i.test(richShareUrl);
  const hasClipTrim = parsedClipEnd !== null && parsedClipEnd > (parsedClipStart || 0);
  const urlCutsMatch = richShareUrl.match(/[?&]cuts=([^&]+)/);
  const cutsCount = urlCutsMatch ? decodeURIComponent(urlCutsMatch[1]).split(',').filter(Boolean).length : 0;
  const urlPollMatch = richShareUrl.match(/[?&]poll=([^&]+)/);
  const pollQuestion = urlPollMatch ? decodeURIComponent(urlPollMatch[1]).split('|')[0]?.trim() : '';
  const isYouTrailer = /[?&]trailer=1/.test(richShareUrl);
  const extrasTags = [
    isYouTrailer ? '🎬 YOU Trailer (2 min)' : '',
    hasBgMusic ? '🎵 Con música de fondo' : '',
    hasVoiceNote ? '🎙️ Con mensaje de audio' : '',
    !isYouTrailer && cutsCount >= 2
      ? `🎬 ${cutsCount} escenas recortadas`
      : !isYouTrailer && hasClipTrim
        ? `✂️ Clip ${formatMmSs(parsedClipStart || 0)}→${formatMmSs(parsedClipEnd || 0)}`
        : '',
    pollQuestion ? `📊 ${pollQuestion}` : '',
    capsuleExtraIds.length > 0 ? `🎁 Cápsula (${capsuleExtraIds.length + 1} videos)` : ''
  ].filter(Boolean);
  const msgPrefix = remixMsg.trim() ? `💬 «${remixMsg.trim()}»\n` : '';
  const shareHeadlinePrefix = signalShare ? '📡 Te tiro una onda de mi señal:' : '📺';
  const shareSummaryText =
    extrasTags.length > 0
      ? `${msgPrefix}${shareHeadlinePrefix} ${displayTitle} · ${extrasTags.join(' · ')}\n${YOUAPP_TV_SHORT_DESC}`
      : `${msgPrefix}${shareHeadlinePrefix} ${displayTitle}\n${YOUAPP_TV_SHORT_DESC}`;
  const fullShareMessage = `${shareSummaryText}\n${richShareUrl}`;
  const waHref = `https://wa.me/?text=${encodeURIComponent(fullShareMessage)}`;
  const tgHref = `https://t.me/share/url?url=${encodeURIComponent(richShareUrl)}&text=${encodeURIComponent(shareSummaryText)}`;
  const xHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareSummaryText)}&url=${encodeURIComponent(xShareUrl)}`;
  const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=10&data=${encodeURIComponent(
    richShareUrl
  )}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard?.writeText(fullShareMessage);
    } catch {
      // ignore
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
  };

  const tryShareWithThumbnailFile = async (): Promise<boolean> => {
    const file =
      readyThumbFile ||
      (effectiveThumbUrl.startsWith('data:image/')
        ? dataUrlToImageFile(effectiveThumbUrl, 'youapptv-miniatura.jpg')
        : null);
    if (!file) return false;
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] }) &&
      typeof navigator.share === 'function'
    ) {
      try {
        await navigator.share({
          files: [file],
          title: shareTitle,
          text: fullShareMessage
        });
        setPayload(null);
        return true;
      } catch (err: unknown) {
        if ((err as { name?: string })?.name === 'AbortError') return true;
      }
    }
    return false;
  };

  const handleNativeMore = async () => {
    const sharedPhoto = await tryShareWithThumbnailFile();
    if (sharedPhoto) return;

    const androidBridge = (window as unknown as {
      YouAppAndroidPiP?: { share?: (t: string, body: string, u: string) => void };
    }).YouAppAndroidPiP;
    if (androidBridge && typeof androidBridge.share === 'function') {
      try {
        androidBridge.share(shareTitle, shareSummaryText, richShareUrl);
        setPayload(null);
        return;
      } catch {
        // fallback
      }
    }
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: shareTitle,
          text: shareSummaryText,
          url: richShareUrl
        });
        setPayload(null);
        return;
      }
    } catch {
      // ignore cancel
    }
    await handleCopy();
  };

  const handleDownloadStoryCard = async () => {
    setSavingCard(true);
    setCardNotice(null);
    try {
      const cardPayload: ShareSheetPayload = {
        ...payload,
        thumbnailUrl: effectiveThumbUrl || payload.thumbnailUrl,
        ...(signalShare ? { railThumbnails: railThumbs } : {})
      };
      const blob = await generateStoryCardBlob(cardPayload);
      if (!blob) throw new Error('canvas');
      const file = new File([blob], 'youapp-senal.png', { type: 'image/png' });

      // Si el celular soporta compartir archivo PNG directo a WhatsApp/Instagram Stories
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] }) &&
        typeof navigator.share === 'function'
      ) {
        try {
          await navigator.share({
            files: [file],
            title: shareTitle,
            text: fullShareMessage
          });
          setSavingCard(false);
          return;
        } catch {
          // fallback a descarga PNG
        }
      }

      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = 'youapp-tarjeta.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 3000);
      setCardNotice('✓ Tarjeta PNG descargada lista para tus Historias.');
    } catch {
      setCardNotice('No se pudo generar la imagen en este dispositivo.');
    } finally {
      setSavingCard(false);
    }
  };

  const sharePreparedGifFile = async (file: File) => {
    try {
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] }) &&
        typeof navigator.share === 'function'
      ) {
        await navigator.share({
          files: [file],
          title: shareTitle,
          text: fullShareMessage
        });
        setReadyGifFile(null);
        return true;
      }
    } catch (err: unknown) {
      if ((err as { name?: string })?.name === 'AbortError') return true;
    }
    return false;
  };

  const handleShareAnimatedGif = async () => {
    if (readyGifFile) {
      const sent = await sharePreparedGifFile(readyGifFile);
      if (!sent) {
        const blobUrl = URL.createObjectURL(readyGifFile);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = readyGifFile.name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(blobUrl), 3000);
        setCardNotice('✓ GIF animado guardado en Descargas para adjuntar en WhatsApp.');
        setReadyGifFile(null);
      }
      return;
    }

    setSavingGif(true);
    setCardNotice(null);
    try {
      const blob = await generateAnimatedGifBlob({
        ...payload,
        thumbnailUrl: effectiveThumbUrl || payload.thumbnailUrl
      });
      if (!blob) throw new Error('gif');
      const file = new File([blob], 'youapp-tarjeta.gif', { type: 'image/gif' });
      const sentNow = await sharePreparedGifFile(file);
      if (!sentNow) {
        setReadyGifFile(file);
        setCardNotice('✓ GIF listo: tocá «Enviar GIF ahora» para elegir WhatsApp.');
      }
    } catch {
      setCardNotice('No se pudo generar el GIF en este dispositivo.');
    } finally {
      setSavingGif(false);
    }
  };

  return (
    <div
      className="ya-share-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Compartir desde YOUAPP"
      onClick={() => setPayload(null)}
    >
      <div className="ya-share-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="ya-share-handle" aria-hidden="true" />

        <div className="ya-share-head">
          <div className="ya-share-head-title">
            <Share2 size={15} color="#7dd3fc" />
            <span>Compartir</span>
          </div>
          <button
            type="button"
            className="ya-share-close"
            onClick={() => setPayload(null)}
            aria-label="Cerrar"
          >
            <X size={15} />
          </button>
        </div>

        {/* TARJETA VISUAL: CONTENEDOR TV NETWORK RAIL (SEÑALES) O TARJETA GLASEADA */}
        {signalShare && !showQr ? (
          <div className="ya-share-rail-wrap" aria-label={`Vista previa de señal ${cleanTitle}`}>
            <img
              src="/share-signal-rail-frame.jpg"
              alt=""
              className="ya-share-rail-bg"
              aria-hidden="true"
            />
            <div className="ya-share-rail-main">
              {railThumbs[0] && (
                <img
                  src={railThumbs[0]}
                  alt={cleanTitle}
                  className="ya-share-rail-cover"
                  referrerPolicy="no-referrer"
                />
              )}
              <div className="ya-share-rail-scrim" />
              <span className="ya-share-rail-brand">
                <RadioTower size={13} color="#ffffff" />
                <span>
                  YOUAPP<em>TV</em>
                </span>
              </span>
              <div className="ya-share-rail-caption">
                <strong>{cleanTitle || payload.title}</strong>
                {payload.subtitle && <span>{payload.subtitle}</span>}
              </div>
            </div>
            {[0, 1, 2].map((slotIdx) => {
              const slotThumb = railThumbs[slotIdx + 1] || railThumbs[0];
              const topPct = slotIdx === 0 ? '15.1%' : slotIdx === 1 ? '38.6%' : '62.1%';
              const slotBadge =
                useNetwork && slotIdx === 1 && activeNetNodes.repetidor
                  ? 'Repetidor'
                  : useNetwork && slotIdx === 2 && activeNetNodes.repetidora
                  ? 'Repetidora'
                  : null;
              return (
                <div
                  key={slotIdx}
                  className="ya-share-rail-slot"
                  style={{ top: topPct }}
                >
                  {slotThumb && (
                    <img src={slotThumb} alt="" referrerPolicy="no-referrer" />
                  )}
                  {slotBadge && <span className="ya-share-rail-slot-tag">{slotBadge}</span>}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="ya-share-card">
            {effectiveThumbUrl && (
              <div
                className="ya-share-card-ambient"
                style={{ backgroundImage: `url(${effectiveThumbUrl})` }}
                aria-hidden="true"
              />
            )}
            <div className="ya-share-card-inner">
              <div className="ya-share-card-top">
                <YouAppOfficialLogo size="sm" theme="dark" />
                <span className="ya-share-badge">{payload.badge || 'YOUAPP TV'}</span>
              </div>

              {showQr ? (
                <div className="ya-share-qr-box">
                  <img src={qrSrc} alt="Código QR para abrir en otro dispositivo" />
                  <span>Escaneá con la cámara para abrir al instante</span>
                </div>
              ) : (
                <div className="ya-share-card-media-row">
                  {effectiveThumbUrl && (
                    <div className="ya-share-thumb-frame">
                      <img
                        src={effectiveThumbUrl}
                        alt=""
                        className="ya-share-thumb"
                        loading="lazy"
                      />
                    </div>
                  )}
                  <div className="ya-share-card-meta">
                    <strong>{displayTitle}</strong>
                    <span>{payload.subtitle || YOUAPP_TV_SHORT_DESC}</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* INTERRUPTOR DE RED DE SEÑALES (REPETIDOR + REPETIDORA) */}
        {SHOW_CREATOR_REPEATERS_UI && signalShare && hasNetworkNodes && !showQr && (
          <button
            type="button"
            className={`ya-share-net-toggle ${includeNetwork ? 'is-on' : ''}`}
            onClick={() => setIncludeNetwork((v) => !v)}
            aria-pressed={includeNetwork}
          >
            <span className="ya-share-net-dot" aria-hidden="true">
              {includeNetwork ? <Check size={11} /> : null}
            </span>
            <span className="ya-share-net-copy">
              <strong>Red de Señales ({includeNetwork ? 'activa' : 'solo mi señal'})</strong>
              <em>
                {activeNetNodes.repetidor ? `Yo repito: ${activeNetNodes.repetidor.name}` : ''}
                {activeNetNodes.repetidor && activeNetNodes.repetidora ? ' · ' : ''}
                {activeNetNodes.repetidora ? `Me repite: ${activeNetNodes.repetidora.name}` : ''}
              </em>
            </span>
          </button>
        )}

        {/* MENSAJE DE AUDIO OPCIONAL (viaja pegado en el enlace de WhatsApp) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
            padding: '7px 11px',
            borderRadius: 14,
            background: voiceNoteId
              ? 'rgba(16, 185, 129, 0.14)'
              : voiceRecording
                ? 'rgba(239, 68, 68, 0.16)'
                : 'rgba(255, 255, 255, 0.05)',
            border: voiceNoteId
              ? '1px solid rgba(52, 211, 153, 0.45)'
              : voiceRecording
                ? '1px solid rgba(248, 113, 113, 0.55)'
                : '1px solid rgba(255, 255, 255, 0.12)'
          }}
        >
          {!voiceRecording && !voiceUploading && !voiceNoteId && (
            <button
              type="button"
              onClick={() => void startVoiceRecording()}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                background: 'transparent',
                border: 0,
                color: '#e2e8f0',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
                padding: 0,
                width: '100%'
              }}
            >
              <Mic size={14} color="#34d399" />
              <span>Grabar mensaje de audio (hasta 30 s)</span>
            </button>
          )}

          {voiceRecording && (
            <>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#fecaca', flex: 1 }}>
                ● Grabando audio… 0:{voiceSeconds < 10 ? `0${voiceSeconds}` : voiceSeconds} / 0:30
              </span>
              <button
                type="button"
                onClick={stopVoiceRecording}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '4px 10px',
                  borderRadius: 999,
                  border: 0,
                  background: '#ef4444',
                  color: '#ffffff',
                  fontSize: 11.5,
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                <Square size={11} fill="#ffffff" />
                <span>Detener</span>
              </button>
            </>
          )}

          {voiceUploading && (
            <span style={{ fontSize: 12, fontWeight: 650, color: '#bae6fd' }}>
              Subiendo mensaje de audio…
            </span>
          )}

          {voiceNoteId && !voiceUploading && (
            <>
              <Mic size={14} color="#34d399" style={{ flexShrink: 0 }} />
              <span style={{ fontSize: 11.5, fontWeight: 700, color: '#a7f3d0' }}>
                Audio listo ({voiceSeconds}s)
              </span>
              {voicePreviewUrl && (
                <audio
                  src={voicePreviewUrl}
                  controls
                  style={{ height: 28, flex: '1 1 130px', minWidth: 110 }}
                />
              )}
              <button
                type="button"
                onClick={clearVoiceNote}
                title="Quitar mensaje de audio"
                aria-label="Quitar mensaje de audio"
                style={{
                  background: 'rgba(255,255,255,0.08)',
                  border: 0,
                  borderRadius: 999,
                  width: 26,
                  height: 26,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#fecaca',
                  cursor: 'pointer',
                  flexShrink: 0
                }}
              >
                <Trash2 size={13} />
              </button>
            </>
          )}

          {voiceError && (
            <span style={{ width: '100%', fontSize: 11, color: '#fca5a5' }}>{voiceError}</span>
          )}
        </div>

        {/* DEDICATORIA + ESTUDIO REMIX (Recorte · Marcadores · Mini-Cápsula) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <input
              type="text"
              maxLength={90}
              value={remixMsg}
              onChange={(e) => setRemixMsg(e.target.value)}
              placeholder="💬 Agregá una dedicatoria o frase (opcional)…"
              style={{
                flex: 1,
                padding: '7px 11px',
                borderRadius: 12,
                border: remixMsg.trim()
                  ? '1px solid rgba(56, 189, 248, 0.55)'
                  : '1px solid rgba(255, 255, 255, 0.12)',
                background: 'rgba(255, 255, 255, 0.05)',
                color: '#f8fafc',
                fontSize: 12,
                outline: 'none'
              }}
            />
            <button
              type="button"
              onClick={() => setRemixStudioOpen((v) => !v)}
              style={{
                padding: '7px 10px',
                borderRadius: 12,
                border: remixStudioOpen || hasClipTrim || remixMarks.length > 0 || capsuleExtraIds.length > 0
                  ? '1px solid rgba(56, 189, 248, 0.55)'
                  : '1px solid rgba(255, 255, 255, 0.14)',
                background: remixStudioOpen
                  ? 'rgba(56, 189, 248, 0.18)'
                  : 'rgba(255, 255, 255, 0.06)',
                color: '#e0f2fe',
                fontSize: 11,
                fontWeight: 700,
                cursor: 'pointer',
                whiteSpace: 'nowrap'
              }}
              title="Recortar escena, marcar minutos clave o sumar videos a una mini-cápsula"
            >
              ✂️ Editar clip
            </button>
          </div>

          {remixStudioOpen && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                padding: '9px 11px',
                borderRadius: 14,
                background: 'rgba(15, 23, 42, 0.65)',
                border: '1px solid rgba(56, 189, 248, 0.28)'
              }}
            >
              {/* 1. RECORTE INICIO -> FIN */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: '#fde68a' }}>✂️ Recorte:</span>
                <input
                  type="text"
                  value={clipStartInput}
                  onChange={(e) => setClipStartInput(e.target.value)}
                  placeholder="Desde 0:30"
                  style={{
                    width: 78,
                    padding: '4px 8px',
                    borderRadius: 8,
                    border: '1px solid rgba(255,255,255,0.16)',
                    background: 'rgba(0,0,0,0.35)',
                    color: '#fff',
                    fontSize: 11
                  }}
                />
                <span style={{ fontSize: 11, color: 'rgba(226,232,240,0.6)' }}>→</span>
                <input
                  type="text"
                  value={clipEndInput}
                  onChange={(e) => setClipEndInput(e.target.value)}
                  placeholder="Hasta 1:15"
                  style={{
                    width: 78,
                    padding: '4px 8px',
                    borderRadius: 8,
                    border: '1px solid rgba(255,255,255,0.16)',
                    background: 'rgba(0,0,0,0.35)',
                    color: '#fff',
                    fontSize: 11
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    const nowSec = Math.floor(usePlayerStore.getState().currentTime || 0);
                    setClipStartInput(formatMmSs(nowSec));
                    if (!clipEndInput) setClipEndInput(formatMmSs(nowSec + 45));
                  }}
                  style={{
                    padding: '4px 8px',
                    borderRadius: 8,
                    border: 0,
                    background: 'rgba(251, 191, 36, 0.2)',
                    color: '#fde68a',
                    fontSize: 10.5,
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Usar actual
                </button>
              </div>

              {/* 2. MARCADORES COMENTADOS */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#bae6fd' }}>📌 Momento:</span>
                  <input
                    type="text"
                    value={markTimeInput}
                    onChange={(e) => setMarkTimeInput(e.target.value)}
                    placeholder="2:15"
                    style={{
                      width: 54,
                      padding: '4px 7px',
                      borderRadius: 8,
                      border: '1px solid rgba(255,255,255,0.16)',
                      background: 'rgba(0,0,0,0.35)',
                      color: '#fff',
                      fontSize: 11
                    }}
                  />
                  <input
                    type="text"
                    maxLength={36}
                    value={markLabelInput}
                    onChange={(e) => setMarkLabelInput(e.target.value)}
                    placeholder="Ej: Acá está la clave"
                    style={{
                      flex: 1,
                      minWidth: 105,
                      padding: '4px 8px',
                      borderRadius: 8,
                      border: '1px solid rgba(255,255,255,0.16)',
                      background: 'rgba(0,0,0,0.35)',
                      color: '#fff',
                      fontSize: 11
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (remixMarks.length >= 3) return;
                      const sec =
                        parseClockInput(markTimeInput) ??
                        Math.floor(usePlayerStore.getState().currentTime || 0);
                      const label = markLabelInput.trim() || 'Momento clave';
                      setRemixMarks((prev) => [...prev, { sec, label }].slice(0, 3));
                      setMarkTimeInput('');
                      setMarkLabelInput('');
                    }}
                    style={{
                      padding: '4px 8px',
                      borderRadius: 8,
                      border: 0,
                      background: 'rgba(56, 189, 248, 0.25)',
                      color: '#e0f2fe',
                      fontSize: 10.5,
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    + Marcar
                  </button>
                </div>
                {remixMarks.length > 0 && (
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                    {remixMarks.map((m, idx) => (
                      <span
                        key={`${m.sec}-${idx}`}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          padding: '2px 7px',
                          borderRadius: 999,
                          background: 'rgba(56,189,248,0.18)',
                          color: '#e0f2fe',
                          fontSize: 10.5
                        }}
                      >
                        📌 {formatMmSs(m.sec)} {m.label}
                        <button
                          type="button"
                          onClick={() => setRemixMarks((prev) => prev.filter((_, i) => i !== idx))}
                          style={{ background: 'none', border: 0, color: '#fca5a5', cursor: 'pointer', padding: 0 }}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* 3. MINI-CÁPSULA (2-3 VIDEOS) */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#a7f3d0', whiteSpace: 'nowrap' }}>
                    🎁 Cápsula:
                  </span>
                  <input
                    type="text"
                    value={capsuleInput}
                    onChange={(e) => setCapsuleInput(e.target.value)}
                    placeholder="Pegá otro link de YouTube (hasta +2 videos)…"
                    style={{
                      flex: 1,
                      padding: '4px 8px',
                      borderRadius: 8,
                      border: '1px solid rgba(255,255,255,0.16)',
                      background: 'rgba(0,0,0,0.35)',
                      color: '#fff',
                      fontSize: 11
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (capsuleExtraIds.length >= 2) return;
                      const vid = extractYtIdQuick(capsuleInput);
                      if (!vid) return;
                      setCapsuleExtraIds((prev) => Array.from(new Set([...prev, vid])).slice(0, 2));
                      setCapsuleInput('');
                    }}
                    style={{
                      padding: '4px 8px',
                      borderRadius: 8,
                      border: 0,
                      background: 'rgba(16, 185, 129, 0.25)',
                      color: '#a7f3d0',
                      fontSize: 10.5,
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    + Sumar
                  </button>
                </div>
                {capsuleExtraIds.length > 0 && (
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                    {capsuleExtraIds.map((vid, idx) => (
                      <span
                        key={vid}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          padding: '2px 7px',
                          borderRadius: 999,
                          background: 'rgba(16,185,129,0.18)',
                          color: '#a7f3d0',
                          fontSize: 10.5
                        }}
                      >
                        🎬 Video #{idx + 2} ({vid.slice(0, 6)}…)
                        <button
                          type="button"
                          onClick={() => setCapsuleExtraIds((prev) => prev.filter((x) => x !== vid))}
                          style={{ background: 'none', border: 0, color: '#fca5a5', cursor: 'pointer', padding: 0 }}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* CÁPSULA DE ENLACE + COPIAR */}
        <div className="ya-share-link-pill">
          <span className="ya-share-url-text">{richShareUrl.replace(/^https?:\/\//, '')}</span>
          <button
            type="button"
            className={`ya-share-copy-chip ${copied ? 'is-copied' : ''}`}
            onClick={() => void handleCopy()}
          >
            {copied ? <Check size={13} /> : <Copy size={13} />}
            <span>{copied ? 'Copiado' : 'Copiar'}</span>
          </button>
        </div>

        {/* ACCIONES RÁPIDAS CIRCULARES */}
        <div className="ya-share-actions-row">
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="ya-share-circle-item"
            onClick={(e) => {
              if (
                (readyThumbFile || effectiveThumbUrl.startsWith('data:image/')) &&
                typeof navigator !== 'undefined' &&
                typeof navigator.canShare === 'function' &&
                typeof navigator.share === 'function'
              ) {
                e.preventDefault();
                void tryShareWithThumbnailFile().then((ok) => {
                  if (!ok) {
                    window.open(waHref, '_blank', 'noopener,noreferrer');
                    setPayload(null);
                  }
                });
                return;
              }
              setPayload(null);
            }}
          >
            <span className="ya-share-circle ya-share-circle--wa">
              <MessageCircle size={19} />
            </span>
            <em>WhatsApp</em>
          </a>

          <a
            href={tgHref}
            target="_blank"
            rel="noopener noreferrer"
            className="ya-share-circle-item"
            onClick={() => setPayload(null)}
          >
            <span className="ya-share-circle ya-share-circle--tg">
              <Send size={18} />
            </span>
            <em>Telegram</em>
          </a>

          <a
            href={xHref}
            target="_blank"
            rel="noopener noreferrer"
            className="ya-share-circle-item"
            onClick={() => setPayload(null)}
          >
            <span className="ya-share-circle ya-share-circle--x">
              <ExternalLink size={18} />
            </span>
            <em>X</em>
          </a>

          <button
            type="button"
            className="ya-share-circle-item"
            onClick={() => setShowQr((v) => !v)}
          >
            <span className={`ya-share-circle ${showQr ? 'is-active' : ''}`}>
              <QrCode size={18} />
            </span>
            <em>{showQr ? 'Tarjeta' : 'QR'}</em>
          </button>

          <button
            type="button"
            className="ya-share-circle-item"
            onClick={() => void handleNativeMore()}
          >
            <span className="ya-share-circle">
              <Smartphone size={18} />
            </span>
            <em>Más apps</em>
          </button>
        </div>

        {/* BOTÓN PRINCIPAL: en APK abre el compartir nativo; en Web deja Nota de voz + WhatsApp + Copiar como protagonistas y agrupa GIF/PNG en "Más opciones" */}
        {isAndroidWebView ? (
          <button
            type="button"
            className="ya-share-story-btn is-ready"
            onClick={() => void handleNativeMore()}
          >
            <Share2 size={15} />
            <span>Compartir ahora (WhatsApp / otras apps)</span>
          </button>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button
              type="button"
              onClick={() => setShowMoreExport((v) => !v)}
              style={{
                width: '100%',
                border: '1px solid rgba(226, 232, 240, 0.14)',
                background: 'rgba(15, 23, 42, 0.45)',
                color: 'rgba(203, 213, 225, 0.85)',
                borderRadius: 11,
                padding: '7px 12px',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              {showMoreExport ? 'Ocultar GIF / Imagen PNG ▴' : 'Más opciones (GIF animado, Imagen PNG) ▾'}
            </button>
            {showMoreExport && (
              <div className="ya-share-export-row">
                <button
                  type="button"
                  className={`ya-share-story-btn ${readyGifFile ? 'is-ready' : ''}`}
                  onClick={() => void handleShareAnimatedGif()}
                  disabled={savingGif || savingCard}
                >
                  <Sparkles size={15} />
                  <span>
                    {savingGif
                      ? 'Creando GIF…'
                      : readyGifFile
                      ? 'Enviar GIF ahora'
                      : 'GIF animado'}
                  </span>
                </button>
                <button
                  type="button"
                  className="ya-share-story-btn"
                  onClick={() => void handleDownloadStoryCard()}
                  disabled={savingCard || savingGif}
                >
                  <Download size={15} />
                  <span>{savingCard ? 'Generando…' : 'Imagen PNG'}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {cardNotice && <div className="ya-share-notice">{cardNotice}</div>}
      </div>

      <style>{`
        .ya-share-backdrop {
          position: fixed;
          inset: 0;
          z-index: 99999;
          background: rgba(4, 7, 15, 0.72);
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
          display: flex;
          align-items: flex-end;
          justify-content: center;
          padding: 14px;
        }
        @media (min-width: 640px) {
          .ya-share-backdrop {
            align-items: center;
          }
        }
        .ya-share-sheet {
          width: 100%;
          max-width: 410px;
          border-radius: 26px;
          background: linear-gradient(165deg, rgba(26, 32, 48, 0.88) 0%, rgba(12, 16, 26, 0.94) 100%);
          backdrop-filter: blur(28px) saturate(180%);
          -webkit-backdrop-filter: blur(28px) saturate(180%);
          border: 1px solid rgba(255, 255, 255, 0.18);
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.22),
            0 28px 72px rgba(0, 0, 0, 0.7);
          padding: 10px 18px calc(18px + env(safe-area-inset-bottom));
          color: #f8fafc;
          display: flex;
          flex-direction: column;
          gap: 13px;
          animation: yaShareUp 0.2s cubic-bezier(0.22, 1, 0.36, 1);
        }
        @keyframes yaShareUp {
          from { opacity: 0; transform: translateY(14px) scale(0.98); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        .ya-share-handle {
          width: 36px;
          height: 4px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.26);
          margin: 0 auto 2px;
        }
        .ya-share-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
        }
        .ya-share-head-title {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          font-size: 15px;
          font-weight: 700;
          letter-spacing: -0.01em;
        }
        .ya-share-close {
          width: 30px;
          height: 30px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.08);
          color: #e2e8f0;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
        }

        /* Tarjeta visual glaseada */
        .ya-share-rail-wrap {
          position: relative;
          width: 100%;
          aspect-ratio: 16 / 10;
          border-radius: 16px;
          overflow: hidden;
          border: 1px solid rgba(255, 255, 255, 0.22);
          background: #070b14;
          box-shadow: 0 12px 30px rgba(0, 0, 0, 0.45);
        }
        .ya-share-rail-bg {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
          pointer-events: none;
        }
        .ya-share-rail-main {
          position: absolute;
          left: 6.85%;
          top: 12.6%;
          width: 64.6%;
          height: 67.3%;
          border-radius: 8px;
          overflow: hidden;
          background: #050810;
        }
        .ya-share-rail-cover {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .ya-share-rail-scrim {
          position: absolute;
          inset: 0;
          background: linear-gradient(180deg, rgba(5, 8, 16, 0.14) 0%, rgba(5, 8, 16, 0) 48%, rgba(5, 8, 16, 0.9) 100%);
        }
        .ya-share-rail-brand {
          position: absolute;
          top: 4%;
          left: 2.5%;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 4px 10px;
          border-radius: 999px;
          background: linear-gradient(180deg, rgba(28, 34, 48, 0.92), rgba(12, 16, 26, 0.96));
          border: 1px solid rgba(255, 255, 255, 0.55);
          color: #ffffff;
          font-size: 10.5px;
          font-weight: 800;
          letter-spacing: 0.02em;
        }
        .ya-share-rail-brand em {
          font-style: normal;
          color: #3b82f6;
        }
        .ya-share-rail-caption {
          position: absolute;
          left: 3.5%;
          right: 3.5%;
          bottom: 5%;
          display: flex;
          flex-direction: column;
          gap: 1px;
        }
        .ya-share-rail-caption strong {
          font-size: 12px;
          font-weight: 800;
          color: #ffffff;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          text-shadow: 0 2px 8px rgba(0, 0, 0, 0.7);
        }
        .ya-share-rail-caption span {
          font-size: 9px;
          font-weight: 700;
          color: #7dd3fc;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ya-share-rail-slot {
          position: absolute;
          left: 76.25%;
          width: 19.1%;
          height: 18.8%;
          border-radius: 5px;
          overflow: hidden;
          background: #0a101e;
        }
        .ya-share-rail-slot img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .ya-share-card {
          position: relative;
          border-radius: 18px;
          overflow: hidden;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.05);
        }
        .ya-share-card-ambient {
          position: absolute;
          inset: -24px;
          background-size: cover;
          background-position: center;
          filter: blur(26px) saturate(160%);
          opacity: 0.38;
          pointer-events: none;
          animation: yaShareGlow 9s ease-in-out infinite alternate;
        }
        @keyframes yaShareGlow {
          0% { transform: scale(1) translate3d(-4px, -2px, 0); opacity: 0.34; }
          100% { transform: scale(1.12) translate3d(5px, 4px, 0); opacity: 0.48; }
        }
        .ya-share-card-inner {
          position: relative;
          z-index: 1;
          padding: 13px;
          background: linear-gradient(180deg, rgba(10, 14, 24, 0.55) 0%, rgba(10, 14, 24, 0.84) 100%);
          display: flex;
          flex-direction: column;
          gap: 11px;
        }
        .ya-share-card-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }
        .ya-share-badge {
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.07em;
          text-transform: uppercase;
          color: #e0f2fe;
          background: rgba(255, 255, 255, 0.14);
          border: 1px solid rgba(255, 255, 255, 0.22);
          border-radius: 999px;
          padding: 3px 9px;
        }
        .ya-share-card-media-row {
          display: flex;
          flex-direction: column;
          align-items: stretch;
          gap: 10px;
        }
        .ya-share-thumb-frame {
          width: 100%;
          aspect-ratio: 16 / 10;
          border-radius: 12px;
          overflow: hidden;
          flex-shrink: 0;
          border: 1px solid rgba(255, 255, 255, 0.22);
          box-shadow: 0 8px 22px rgba(0, 0, 0, 0.45);
        }
        .ya-share-thumb {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
          animation: yaShareThumbMotion 7s ease-in-out infinite alternate;
        }
        @keyframes yaShareThumbMotion {
          0% { transform: scale(1.0) translate3d(0, 0, 0); }
          100% { transform: scale(1.16) translate3d(-4px, -2px, 0); }
        }
        .ya-share-export-row {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 8px;
        }
        .ya-share-card-meta {
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 3px;
        }
        .ya-share-card-meta strong {
          font-size: 13.5px;
          font-weight: 700;
          line-height: 1.3;
          color: #ffffff;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
        .ya-share-card-meta span {
          font-size: 11.5px;
          color: #cbd5e1;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ya-share-qr-box {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
          padding: 6px 0 2px;
        }
        .ya-share-qr-box img {
          width: 152px;
          height: 152px;
          border-radius: 14px;
          background: #ffffff;
          padding: 6px;
          box-shadow: 0 10px 26px rgba(0, 0, 0, 0.45);
        }
        .ya-share-qr-box span {
          font-size: 11.5px;
          color: #cbd5e1;
        }

        /* Cápsula enlace + copiar */
        .ya-share-link-pill {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 5px 5px 5px 12px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.07);
          border: 1px solid rgba(255, 255, 255, 0.14);
        }
        .ya-share-url-text {
          font-size: 11.5px;
          color: #cbd5e1;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          min-width: 0;
        }
        .ya-share-copy-chip {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 6px 12px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.25);
          background: rgba(255, 255, 255, 0.9);
          color: #0f172a;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          flex-shrink: 0;
          transition: transform 0.12s ease, background 0.15s ease;
        }
        .ya-share-copy-chip.is-copied {
          background: #22c55e;
          border-color: #4ade80;
          color: #052e16;
        }
        .ya-share-copy-chip:active {
          transform: scale(0.96);
        }

        /* Fila circular de apps */
        .ya-share-actions-row {
          display: grid;
          grid-template-columns: repeat(5, 1fr);
          gap: 6px;
        }
        .ya-share-circle-item {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 5px;
          background: transparent;
          border: none;
          text-decoration: none;
          color: #e2e8f0;
          cursor: pointer;
          padding: 2px 0;
        }
        .ya-share-circle-item em {
          font-style: normal;
          font-size: 11px;
          font-weight: 600;
          color: #cbd5e1;
        }
        .ya-share-circle {
          width: 46px;
          height: 46px;
          border-radius: 999px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: rgba(255, 255, 255, 0.1);
          border: 1px solid rgba(255, 255, 255, 0.18);
          color: #ffffff;
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22);
          transition: transform 0.14s ease, background 0.14s ease;
        }
        .ya-share-circle-item:hover .ya-share-circle {
          transform: translateY(-2px);
          background: rgba(255, 255, 255, 0.18);
        }
        .ya-share-circle.is-active {
          background: rgba(56, 189, 248, 0.28);
          border-color: rgba(125, 211, 252, 0.65);
          color: #e0f2fe;
        }
        .ya-share-circle--wa {
          background: rgba(34, 197, 94, 0.18);
          border-color: rgba(74, 222, 128, 0.42);
          color: #86efac;
        }
        .ya-share-circle--tg {
          background: rgba(56, 189, 248, 0.18);
          border-color: rgba(125, 211, 252, 0.42);
          color: #7dd3fc;
        }
        .ya-share-circle--x {
          background: rgba(255, 255, 255, 0.12);
          border-color: rgba(255, 255, 255, 0.26);
          color: #ffffff;
        }

        /* Botón tarjeta historia */
        .ya-share-story-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          width: 100%;
          padding: 11px 14px;
          border-radius: 14px;
          border: 1px solid rgba(255, 255, 255, 0.22);
          background: linear-gradient(180deg, rgba(255, 255, 255, 0.18) 0%, rgba(255, 255, 255, 0.09) 100%);
          color: #ffffff;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.28);
          transition: background 0.14s ease, transform 0.12s ease;
        }
        .ya-share-story-btn:hover {
          background: linear-gradient(180deg, rgba(255, 255, 255, 0.25) 0%, rgba(255, 255, 255, 0.13) 100%);
        }
        .ya-share-story-btn.is-ready {
          background: linear-gradient(135deg, #22c55e, #16a34a);
          border-color: #4ade80;
          color: #052e16;
        }
        .ya-share-story-btn:disabled {
          opacity: 0.6;
          cursor: wait;
        }
        .ya-share-notice {
          text-align: center;
          font-size: 11.5px;
          color: #86efac;
        }
        .ya-share-rail-slot-tag {
          position: absolute;
          left: 4px;
          bottom: 4px;
          padding: 1px 5px;
          border-radius: 5px;
          background: rgba(10, 14, 24, 0.82);
          border: 1px solid rgba(100, 210, 255, 0.55);
          color: #e0f2fe;
          font-size: 8px;
          font-weight: 800;
          letter-spacing: 0.02em;
          pointer-events: none;
        }
        .ya-share-net-toggle {
          width: 100%;
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 9px 12px;
          border-radius: 13px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.06);
          color: #ffffff;
          text-align: left;
          cursor: pointer;
          transition: background 0.15s ease, border-color 0.15s ease;
        }
        .ya-share-net-toggle.is-on {
          border-color: rgba(100, 210, 255, 0.52);
          background: rgba(10, 132, 255, 0.16);
        }
        .ya-share-net-dot {
          width: 18px;
          height: 18px;
          border-radius: 6px;
          border: 1px solid rgba(255, 255, 255, 0.35);
          background: rgba(255, 255, 255, 0.08);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          color: #ffffff;
        }
        .ya-share-net-toggle.is-on .ya-share-net-dot {
          background: #0a84ff;
          border-color: #64d2ff;
        }
        .ya-share-net-copy {
          min-width: 0;
          flex: 1;
          display: flex;
          flex-direction: column;
          gap: 1px;
        }
        .ya-share-net-copy strong {
          font-size: 12px;
          font-weight: 760;
          color: #ffffff;
        }
        .ya-share-net-copy em {
          font-style: normal;
          font-size: 10.5px;
          color: rgba(226, 232, 240, 0.78);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
      `}</style>
    </div>
  );
};

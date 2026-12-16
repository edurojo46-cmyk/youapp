/**
 * YOUAPP TV — Onda Escrita (Pensamientos con Plantilla Editorial entre videos)
 *
 * Permite intercalar placas visuales con un pensamiento del creador entre un video
 * y el siguiente dentro de cualquier Onda de Mi Señal. 100 % compatible con
 * CustomSignal.schedule (sin alterar migraciones ni tablas de base de datos).
 */
import type { ScheduleBlock } from './signalTypes';
import { supabaseAnonKey, supabaseUrl } from '../supabase';

export type WaveThoughtTemplateId = 'vinilo' | 'atardecer' | 'papel' | 'radio' | 'esmeralda';

export interface WaveThoughtTemplate {
  id: WaveThoughtTemplateId;
  name: string;
  background: string;
  textColor: string;
  accentColor: string;
  borderColor: string;
  fontFamily: string;
}

export const WAVE_THOUGHT_TEMPLATES: readonly WaveThoughtTemplate[] = [
  {
    id: 'vinilo',
    name: 'Vinilo Nocturno',
    background: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 54%, #312e81 100%)',
    textColor: '#f8fafc',
    accentColor: '#93c5fd',
    borderColor: 'rgba(147, 197, 253, 0.35)',
    fontFamily: '"Georgia", "Times New Roman", serif'
  },
  {
    id: 'atardecer',
    name: 'Atardecer',
    background: 'linear-gradient(135deg, #7c2d12 0%, #c2410c 52%, #f59e0b 100%)',
    textColor: '#fffbeb',
    accentColor: '#fde68a',
    borderColor: 'rgba(253, 230, 138, 0.42)',
    fontFamily: 'system-ui, -apple-system, sans-serif'
  },
  {
    id: 'papel',
    name: 'Papel Carta',
    background: 'linear-gradient(135deg, #fef9c3 0%, #fde68a 52%, #f3e5c8 100%)',
    textColor: '#1c1917',
    accentColor: '#78350f',
    borderColor: 'rgba(120, 53, 15, 0.28)',
    fontFamily: '"Georgia", "Times New Roman", serif'
  },
  {
    id: 'radio',
    name: 'Azul Radio',
    background: 'linear-gradient(135deg, #082f49 0%, #0369a1 52%, #0284c7 100%)',
    textColor: '#f0f9ff',
    accentColor: '#7dd3fc',
    borderColor: 'rgba(125, 211, 252, 0.42)',
    fontFamily: 'system-ui, -apple-system, sans-serif'
  },
  {
    id: 'esmeralda',
    name: 'Esmeralda',
    background: 'linear-gradient(135deg, #064e3b 0%, #047857 52%, #10b981 100%)',
    textColor: '#ecfdf5',
    accentColor: '#a7f3d0',
    borderColor: 'rgba(167, 243, 208, 0.4)',
    fontFamily: 'system-ui, -apple-system, sans-serif'
  }
];

export function getWaveThoughtTemplate(id?: string | null): WaveThoughtTemplate {
  return WAVE_THOUGHT_TEMPLATES.find((t) => t.id === id) || WAVE_THOUGHT_TEMPLATES[0];
}

export function isWaveThoughtBlock(block?: ScheduleBlock | null): boolean {
  if (!block) return false;
  const ci = block.contentItem as any;
  return ci?.provider === 'wave_thought' || String(block.id || '').startsWith('thought-');
}

export function getWaveThoughtData(block?: ScheduleBlock | null): {
  text: string;
  authorName: string;
  dedicatedTo?: string;
  photoUrl?: string;
  template: WaveThoughtTemplate;
  speakWithAntonia: boolean;
  durationSec: number;
} | null {
  if (!isWaveThoughtBlock(block) || !block) return null;
  const ci = (block.contentItem || {}) as any;
  const dedicatedTo = String(ci.dedicatedTo || '').trim() || undefined;
  const photoUrl = String(ci.thoughtPhotoUrl || ci.thumbnailUrl || '').trim() || undefined;
  return {
    text:
      typeof ci.title === 'string'
        ? ci.title.trim()
        : String(block.topic || '').trim(),
    authorName: String(ci.channelTitle || ci.channelName || 'Creador YOUAPP').trim(),
    dedicatedTo,
    photoUrl,
    template: getWaveThoughtTemplate(ci.thoughtTemplateId),
    speakWithAntonia: Boolean(ci.speakWithAntonia),
    durationSec: Math.max(5, Math.min(16, Number(block.durationSec || 8)))
  };
}

export function buildWaveThoughtBlock(params: {
  text: string;
  templateId: WaveThoughtTemplateId;
  authorName: string;
  dedicatedTo?: string;
  photoUrl?: string;
  speakWithAntonia?: boolean;
  position: number;
}): ScheduleBlock {
  const cleanText = String(params.text || '').trim().slice(0, 180);
  const cleanAuthor = String(params.authorName || 'Creador YOUAPP').trim().slice(0, 48);
  const cleanDedicatedTo = String(params.dedicatedTo || '').trim().slice(0, 40) || undefined;
  const cleanPhotoUrl = String(params.photoUrl || '').trim() || undefined;
  const id = `thought-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const hasSpokenContent = Boolean(cleanText || cleanDedicatedTo);
  const effectiveSpeak = Boolean(params.speakWithAntonia && hasSpokenContent);
  const durationSec = effectiveSpeak ? 11 : 8;
  const fallbackTopic = cleanDedicatedTo
    ? cleanText
      ? `Para ${cleanDedicatedTo}: ${cleanText}`
      : `Para ${cleanDedicatedTo} · Foto`
    : cleanText || 'Foto en tu Onda';

  return {
    id,
    position: params.position,
    startOffsetSec: 0,
    durationSec,
    topic: fallbackTopic,
    role: params.position === 0 ? 'apertura' : 'context',
    contentItem: {
      id,
      providerId: id,
      type: 'video',
      provider: 'wave_thought',
      title: cleanText,
      thumbnailUrl: cleanPhotoUrl || '',
      thumbnail: cleanPhotoUrl || '',
      videoUrl: '',
      channelName: cleanAuthor,
      channelTitle: cleanAuthor,
      channelId: 'wave-thought',
      durationSec,
      isLive: false,
      isVerified: true,
      thoughtTemplateId: params.templateId,
      thoughtPhotoUrl: cleanPhotoUrl,
      dedicatedTo: cleanDedicatedTo,
      speakWithAntonia: effectiveSpeak
    } as any
  };
}

/** Comprime la foto elegida en el navegador (máx 960px JPEG ~50-90 KB) y la sube a Storage público vía lecturas-rss */
export async function compressAndUploadWavePhoto(file: File): Promise<string> {
  const blob: Blob = await new Promise((resolve, reject) => {
    const img = new Image();
    const objUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const maxDim = 1440;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('canvas_unavailable');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(
          (out) => {
            URL.revokeObjectURL(objUrl);
            if (out) resolve(out);
            else reject(new Error('compress_failed'));
          },
          'image/jpeg',
          0.88
        );
      } catch (err) {
        URL.revokeObjectURL(objUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      reject(new Error('invalid_image'));
    };
    img.src = objUrl;
  });

  const base = String(supabaseUrl || '').trim().replace(/\/+$/, '');
  if (!base) throw new Error('missing_supabase_url');

  const res = await fetch(`${base}/functions/v1/lecturas-rss?mode=upload-wave-photo`, {
    method: 'POST',
    headers: {
      'Content-Type': 'image/jpeg',
      ...(supabaseAnonKey ? { apikey: supabaseAnonKey } : {})
    },
    body: blob,
    signal: AbortSignal.timeout(15000)
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.ok || !json?.publicUrl) {
    throw new Error(json?.error || 'upload_failed');
  }
  return String(json.publicUrl);
}

/** Acorta una URL de foto de Storage para enlaces compartidos breves */
export function compactWavePhotoRef(photoUrl?: string | null): string | undefined {
  const raw = String(photoUrl || '').trim();
  if (!raw) return undefined;
  const m = raw.match(/\/signal-story-media\/wave-photos\/(p_[a-z0-9]+\.(?:jpg|jpeg|webp|png))$/i);
  if (m?.[1]) return m[1];
  if (/^https?:\/\//i.test(raw) && raw.length <= 220) return raw;
  return undefined;
}

/** Expande una referencia corta `p_xxxx.jpg` de vuelta a su URL pública completa */
export function expandWavePhotoRef(ref?: string | null): string | undefined {
  const raw = String(ref || '').trim();
  if (!raw) return undefined;
  if (/^p_[a-z0-9]+\.(?:jpg|jpeg|webp|png)$/i.test(raw)) {
    const base = String(supabaseUrl || '').trim().replace(/\/+$/, '');
    return base ? `${base}/storage/v1/object/public/signal-story-media/wave-photos/${raw}` : undefined;
  }
  if (/^https?:\/\//i.test(raw)) return raw;
  return undefined;
}

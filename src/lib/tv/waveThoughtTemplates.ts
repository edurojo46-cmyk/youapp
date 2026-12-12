/**
 * YOUAPP TV — Onda Escrita (Pensamientos con Plantilla Editorial entre videos)
 *
 * Permite intercalar placas visuales con un pensamiento del creador entre un video
 * y el siguiente dentro de cualquier Onda de Mi Señal. 100 % compatible con
 * CustomSignal.schedule (sin alterar migraciones ni tablas de base de datos).
 */
import type { ScheduleBlock } from './signalTypes';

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
  template: WaveThoughtTemplate;
  speakWithAntonia: boolean;
  durationSec: number;
} | null {
  if (!isWaveThoughtBlock(block) || !block) return null;
  const ci = (block.contentItem || {}) as any;
  const dedicatedTo = String(ci.dedicatedTo || '').trim() || undefined;
  return {
    text: String(ci.title || block.topic || '').trim(),
    authorName: String(ci.channelTitle || ci.channelName || 'Creador YOUAPP').trim(),
    dedicatedTo,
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
  speakWithAntonia?: boolean;
  position: number;
}): ScheduleBlock {
  const cleanText = String(params.text || '').trim().slice(0, 180);
  const cleanAuthor = String(params.authorName || 'Creador YOUAPP').trim().slice(0, 48);
  const cleanDedicatedTo = String(params.dedicatedTo || '').trim().slice(0, 40) || undefined;
  const id = `thought-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const durationSec = params.speakWithAntonia ? 11 : 8;

  return {
    id,
    position: params.position,
    startOffsetSec: 0,
    durationSec,
    topic: cleanDedicatedTo ? `Para ${cleanDedicatedTo}: ${cleanText}` : cleanText,
    role: params.position === 0 ? 'apertura' : 'context',
    contentItem: {
      id,
      providerId: id,
      type: 'video',
      provider: 'wave_thought',
      title: cleanText,
      thumbnailUrl: '',
      thumbnail: '',
      videoUrl: '',
      channelName: cleanAuthor,
      channelTitle: cleanAuthor,
      channelId: 'wave-thought',
      durationSec,
      isLive: false,
      isVerified: true,
      thoughtTemplateId: params.templateId,
      dedicatedTo: cleanDedicatedTo,
      speakWithAntonia: Boolean(params.speakWithAntonia)
    } as any
  };
}

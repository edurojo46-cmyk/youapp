/**
 * YOUAPP TV — Voice UX Helper para Hablar con ATLAS (US$ 0)
 * - Chime limpio de 2 notas (Web Audio API, 0 archivos, 0 ms) al iniciar / cerrar escucha.
 * - Memoria corta compartida (últimos 4 turnos en sessionStorage) entre Inicio y el reproductor.
 */

export interface AtlasVoiceTurn {
  role: 'user' | 'atlas';
  text: string;
}

const MEMORY_KEY = 'youapp_atlas_voice_mem_v1';

export function playAtlasChime(kind: 'start' | 'done'): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = kind === 'start' ? [587.33, 880] : [783.99, 659.25];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.065);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.065);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.065 + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.065 + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.065);
      osc.stop(now + idx * 0.065 + 0.15);
    });
    window.setTimeout(() => {
      try {
        void ctx.close();
      } catch {
        // ignore
      }
    }, 400);
  } catch {
    // ignore audio context restrictions
  }
}

export function getAtlasVoiceMemory(): AtlasVoiceTurn[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = sessionStorage.getItem(MEMORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as AtlasVoiceTurn[]).slice(-6) : [];
  } catch {
    return [];
  }
}

export function pushAtlasVoiceTurn(role: 'user' | 'atlas', text: string): void {
  if (typeof window === 'undefined') return;
  const clean = String(text || '').trim().slice(0, 180);
  if (!clean) return;
  const next = [...getAtlasVoiceMemory(), { role, text: clean }].slice(-6);
  try {
    sessionStorage.setItem(MEMORY_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

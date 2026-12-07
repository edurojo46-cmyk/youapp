/**
 * ATLAS AUDIO EQUALIZER V1 — Ecualizador real de 5 bandas (Web Audio API · 100 % gratis · US$ 0)
 *
 * Bandas: 60 Hz (sub/graves), 230 Hz (cuerpo), 910 Hz (medios), 3.6 kHz (presencia), 14 kHz (brillo).
 * Presets: Flat, Bass Boost, Rock, Jazz, Pop, Acústico, Vocal.
 */

export interface EqPreset {
  id: string;
  label: string;
  gains: [number, number, number, number, number]; // dB (-12..+12)
}

export const EQ_BAND_FREQS: ReadonlyArray<{ hz: number; label: string; type: BiquadFilterType }> = [
  { hz: 60, label: '60Hz', type: 'lowshelf' },
  { hz: 230, label: '230Hz', type: 'peaking' },
  { hz: 910, label: '910Hz', type: 'peaking' },
  { hz: 3600, label: '3.6k', type: 'peaking' },
  { hz: 14000, label: '14k', type: 'highshelf' }
];

export const EQ_PRESETS: EqPreset[] = [
  { id: 'flat', label: 'Flat', gains: [0, 0, 0, 0, 0] },
  { id: 'bass', label: 'Bass Boost', gains: [7, 4, 0, 1, 2] },
  { id: 'rock', label: 'Rock', gains: [5, 2, -1, 4, 5] },
  { id: 'jazz', label: 'Jazz', gains: [3, 2, -1, 3, 4] },
  { id: 'pop', label: 'Pop', gains: [2, 4, 2, 3, 2] },
  { id: 'acoustic', label: 'Acústico', gains: [3, 2, 1, 3, 4] },
  { id: 'vocal', label: 'Vocal', gains: [-2, 1, 5, 4, 1] }
];

const EQ_STORAGE_KEY = 'youapp_audio_eq_v1';
const EQ_EVENT = 'youapp:audio-eq-change';

export interface EqualizerState {
  presetId: string;
  gains: [number, number, number, number, number];
}

function loadSavedEq(): EqualizerState {
  if (typeof window === 'undefined') return { presetId: 'flat', gains: [0, 0, 0, 0, 0] };
  try {
    const raw = window.localStorage.getItem(EQ_STORAGE_KEY);
    if (!raw) return { presetId: 'flat', gains: [0, 0, 0, 0, 0] };
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed?.gains) && parsed.gains.length === 5) {
      return {
        presetId: typeof parsed.presetId === 'string' ? parsed.presetId : 'custom',
        gains: parsed.gains.map((n: unknown) => Math.max(-12, Math.min(12, Number(n) || 0))) as [
          number,
          number,
          number,
          number,
          number
        ]
      };
    }
  } catch {
    // ignore
  }
  return { presetId: 'flat', gains: [0, 0, 0, 0, 0] };
}

let eqState: EqualizerState = loadSavedEq();
let audioCtx: AudioContext | null = null;
let filters: BiquadFilterNode[] = [];
const connectedElements = new WeakSet<HTMLMediaElement>();

function persistEq(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(EQ_STORAGE_KEY, JSON.stringify(eqState));
  } catch {
    // ignore
  }
  window.dispatchEvent(new Event(EQ_EVENT));
}

function applyGainsToNodes(): void {
  if (!filters.length || !audioCtx) return;
  const now = audioCtx.currentTime;
  for (let i = 0; i < filters.length; i += 1) {
    try {
      filters[i].gain.setTargetAtTime(eqState.gains[i] ?? 0, now, 0.03);
    } catch {
      filters[i].gain.value = eqState.gains[i] ?? 0;
    }
  }
}

export function attachEqualizerToMediaElement(el: HTMLMediaElement): boolean {
  if (typeof window === 'undefined' || !el) return false;
  if (connectedElements.has(el)) {
    if (audioCtx && audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {});
    }
    applyGainsToNodes();
    return true;
  }
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return false;
    if (!audioCtx) {
      audioCtx = new Ctx();
      filters = EQ_BAND_FREQS.map((b, idx) => {
        const node = audioCtx!.createBiquadFilter();
        node.type = b.type;
        node.frequency.value = b.hz;
        node.Q.value = 1.1;
        node.gain.value = eqState.gains[idx] ?? 0;
        return node;
      });
      for (let i = 0; i < filters.length - 1; i += 1) {
        filters[i].connect(filters[i + 1]);
      }
      filters[filters.length - 1].connect(audioCtx.destination);
    }
    const source = audioCtx.createMediaElementSource(el);
    source.connect(filters[0]);
    connectedElements.add(el);
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {});
    }
    applyGainsToNodes();
    return true;
  } catch {
    return false;
  }
}

export function getEqualizerState(): EqualizerState {
  return { presetId: eqState.presetId, gains: [...eqState.gains] as EqualizerState['gains'] };
}

export function setEqualizerPreset(presetId: string): void {
  const found = EQ_PRESETS.find((p) => p.id === presetId);
  if (!found) return;
  eqState = {
    presetId: found.id,
    gains: [...found.gains] as EqualizerState['gains']
  };
  applyGainsToNodes();
  persistEq();
}

export function setEqualizerBand(bandIndex: number, gainDb: number): void {
  if (bandIndex < 0 || bandIndex > 4) return;
  const clamped = Math.max(-12, Math.min(12, Math.round(gainDb)));
  const next = [...eqState.gains] as EqualizerState['gains'];
  next[bandIndex] = clamped;
  eqState = { presetId: 'custom', gains: next };
  applyGainsToNodes();
  persistEq();
}

export function subscribeEqualizer(cb: (st: EqualizerState) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => cb(getEqualizerState());
  window.addEventListener(EQ_EVENT, handler);
  return () => window.removeEventListener(EQ_EVENT, handler);
}

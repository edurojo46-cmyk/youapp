/**
 * YOUAPP TV — Motor de Clima y Música de Fondo Compartible (`ambientSoundEngine.ts`)
 *
 * Sintetizador musical suave en Web Audio API (0 MP3 externos que puedan dar 404,
 * 0 copyright, US$ 0, compatible con iOS/Android/Desktop en paralelo con YouTube).
 * Viaja dentro del enlace compartido con `?bg=piano&bgVol=22`.
 */

export type AmbientMoodId = 'none' | 'piano' | 'lofi' | 'jazz' | 'rain' | 'acoustic';

export interface AmbientMoodOption {
  id: AmbientMoodId;
  emoji: string;
  label: string;
  shortLabel: string;
}

export const AMBIENT_MOOD_OPTIONS: AmbientMoodOption[] = [
  { id: 'none', emoji: '🔇', label: 'Sin fondo', shortLabel: 'Off' },
  { id: 'piano', emoji: '🎹', label: 'Piano Estudio', shortLabel: 'Piano' },
  { id: 'lofi', emoji: '🎧', label: 'Lo-Fi Suave', shortLabel: 'Lo-Fi' },
  { id: 'jazz', emoji: '☕', label: 'Jazz Café', shortLabel: 'Jazz' },
  { id: 'rain', emoji: '🌧️', label: 'Lluvia Nocturna', shortLabel: 'Lluvia' },
  { id: 'acoustic', emoji: '🎸', label: 'Acústica', shortLabel: 'Acústica' }
];

export function isValidAmbientMood(raw: unknown): raw is AmbientMoodId {
  return (
    raw === 'none' ||
    raw === 'piano' ||
    raw === 'lofi' ||
    raw === 'jazz' ||
    raw === 'rain' ||
    raw === 'acoustic'
  );
}

// Acordes musicales cálidos (frecuencias en Hz)
const CHORD_PROGRESSIONS: Record<Exclude<AmbientMoodId, 'none' | 'rain'>, number[][]> = {
  // Cmaj9 -> Am9 -> Fmaj7 -> G6 (calma de estudio)
  piano: [
    [261.63, 329.63, 392.0, 493.88, 587.33],
    [220.0, 261.63, 329.63, 392.0, 493.88],
    [174.61, 220.0, 261.63, 329.63, 392.0],
    [196.0, 246.94, 293.66, 329.63, 392.0]
  ],
  // Dm9 -> G13 -> Cmaj9 -> A7b9 (lo-fi suave)
  lofi: [
    [146.83, 220.0, 261.63, 329.63, 349.23],
    [196.0, 246.94, 329.63, 349.23, 440.0],
    [130.81, 196.0, 246.94, 293.66, 329.63],
    [110.0, 196.0, 233.08, 277.18, 329.63]
  ],
  // Fmaj9 -> Em7 -> Dm9 -> Cmaj7 (jazz café)
  jazz: [
    [174.61, 220.0, 261.63, 329.63, 392.0],
    [164.81, 196.0, 246.94, 293.66, 392.0],
    [146.83, 220.0, 261.63, 329.63, 349.23],
    [130.81, 196.0, 246.94, 329.63, 392.0]
  ],
  // Gmaj7 -> Em9 -> Cadd9 -> D6 (guitarra acústica cálida)
  acoustic: [
    [196.0, 246.94, 293.66, 369.99],
    [164.81, 246.94, 293.66, 369.99],
    [130.81, 196.0, 293.66, 329.63],
    [146.83, 220.0, 246.94, 369.99]
  ]
};

class AmbientSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private rainNode: AudioBufferSourceNode | null = null;
  private chordTimer: number | null = null;
  private currentMood: AmbientMoodId = 'none';
  private volume = 0.22; // 0..1
  private stepIdx = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0001;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private startPinkRain(ctx: AudioContext, level: number) {
    this.stopRain();
    const bufferSize = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Ruido rosa suave (sonido de lluvia cálida)
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
      b6 = white * 0.115926;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 920;

    const rainGain = ctx.createGain();
    rainGain.gain.value = level;

    src.connect(filter);
    filter.connect(rainGain);
    if (this.masterGain) rainGain.connect(this.masterGain);
    src.start();
    this.rainNode = src;
  }

  private stopRain() {
    if (this.rainNode) {
      try {
        this.rainNode.stop();
        this.rainNode.disconnect();
      } catch {
        // ignore
      }
      this.rainNode = null;
    }
  }

  private playWarmChord(ctx: AudioContext, mood: Exclude<AmbientMoodId, 'none' | 'rain'>) {
    if (!this.masterGain) return;
    const prog = CHORD_PROGRESSIONS[mood];
    const chord = prog[this.stepIdx % prog.length];
    this.stepIdx += 1;

    const now = ctx.currentTime;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = mood === 'lofi' ? 760 : mood === 'jazz' ? 1150 : mood === 'acoustic' ? 1450 : 1280;
    filter.connect(this.masterGain);

    const oscType: OscillatorType = mood === 'acoustic' ? 'triangle' : mood === 'lofi' ? 'sine' : 'triangle';

    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const noteGain = ctx.createGain();
      osc.type = oscType;
      osc.frequency.setValueAtTime(freq, now);

      const startOffset = mood === 'acoustic' ? idx * 0.14 : idx * 0.06;
      const t0 = now + startOffset;
      const peak = (mood === 'lofi' ? 0.11 : 0.09) / Math.sqrt(chord.length);
      const decay = mood === 'acoustic' ? 3.2 : 4.6;

      noteGain.gain.setValueAtTime(0.0001, t0);
      noteGain.gain.exponentialRampToValueAtTime(peak, t0 + 0.18);
      noteGain.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);

      osc.connect(noteGain);
      noteGain.connect(filter);
      osc.start(t0);
      osc.stop(t0 + decay + 0.15);
    });
  }

  public start(mood: AmbientMoodId, volumePercent?: number): void {
    if (typeof volumePercent === 'number' && Number.isFinite(volumePercent)) {
      this.volume = Math.max(0.02, Math.min(0.85, volumePercent / 100));
    }
    if (mood === 'none') {
      this.stop();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    this.stopLoopsOnly();
    this.currentMood = mood;
    this.stepIdx = 0;

    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
    this.masterGain.gain.linearRampToValueAtTime(this.volume, now + 0.6);

    if (mood === 'rain') {
      this.startPinkRain(ctx, 1.0);
      return;
    }

    if (mood === 'lofi') {
      // Fondo sutil de vinilo/lluvia muy bajito + acordes lo-fi
      this.startPinkRain(ctx, 0.22);
    }

    const intervalMs = mood === 'acoustic' ? 3800 : mood === 'lofi' ? 4400 : 4800;
    this.playWarmChord(ctx, mood);
    this.chordTimer = window.setInterval(() => {
      if (this.ctx && this.currentMood === mood) {
        this.playWarmChord(this.ctx, mood);
      }
    }, intervalMs);
  }

  public setVolume(volumePercent: number): void {
    this.volume = Math.max(0.01, Math.min(0.85, volumePercent / 100));
    if (this.ctx && this.masterGain && this.currentMood !== 'none') {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.linearRampToValueAtTime(this.volume, now + 0.15);
    }
  }

  private stopLoopsOnly(): void {
    if (this.chordTimer !== null) {
      window.clearInterval(this.chordTimer);
      this.chordTimer = null;
    }
    this.stopRain();
  }

  public stop(): void {
    this.stopLoopsOnly();
    this.currentMood = 'none';
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.25);
    }
  }

  public getCurrentMood(): AmbientMoodId {
    return this.currentMood;
  }
}

export const ambientSoundEngine = new AmbientSoundEngine();

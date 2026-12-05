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
    return Array.isArray(parsed) ? (parsed as AtlasVoiceTurn[]).slice(-12) : [];
  } catch {
    return [];
  }
}

export function pushAtlasVoiceTurn(role: 'user' | 'atlas', text: string): void {
  if (typeof window === 'undefined') return;
  const clean = String(text || '').trim().slice(0, 180);
  if (!clean) return;
  const next = [...getAtlasVoiceMemory(), { role, text: clean }].slice(-12);
  try {
    sessionStorage.setItem(MEMORY_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export interface AtlasVoiceSuggestion {
  label: string;
  command: string;
}

export function getAtlasVoiceSuggestions(): AtlasVoiceSuggestion[] {
  const h = new Date().getHours();
  if (h >= 6 && h < 13) {
    return [
      { label: '«Joyas de Brasil»', command: 'joyas de brasil' },
      { label: '«Resumen de hoy»', command: 'resumen del dia' },
      { label: '«Tango de Piazzolla y Goyeneche»', command: 'joyas de tango' },
      { label: '«Joyas de Japón»', command: 'joyas de japon' },
      { label: '«Seguí donde dejé»', command: 'segui donde deje' }
    ];
  }
  if (h >= 20 || h < 6) {
    return [
      { label: '«Joyas de jazz nocturno»', command: 'joyas de jazz' },
      { label: '«Tango de culto»', command: 'joyas de tango' },
      { label: '«Joyas de Japón»', command: 'joyas de japon' },
      { label: '«Clásica íntima de piano»', command: 'joyas de clasica' },
      { label: '«Seguí donde dejé»', command: 'segui donde deje' }
    ];
  }
  return [
    { label: '«Joyas de Japón»', command: 'joyas de japon' },
    { label: '«Joyas de tango»', command: 'joyas de tango' },
    { label: '«Joyas de soul raro»', command: 'joyas de soul' },
    { label: '«Documental de historia argentina»', command: 'documental de historia argentina' },
    { label: '«Seguí donde dejé»', command: 'segui donde deje' }
  ];
}

/**
 * Mide el volumen real del micrófono (0..1) usando Web Audio AnalyserNode
 * para animar en vivo los arcos de la señal mientras el usuario habla.
 * Retorna una función `stop()` segura. Si el dispositivo no permite getUserMedia, no lanza error.
 */
export function startVoiceLevelMonitor(onLevel: (level: number) => void): () => void {
  let stopped = false;
  let rafId = 0;
  let stream: MediaStream | null = null;
  let ctx: AudioContext | null = null;

  const stop = () => {
    stopped = true;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (stream) {
      try {
        stream.getTracks().forEach((t) => t.stop());
      } catch {
        // ignore
      }
      stream = null;
    }
    if (ctx) {
      try {
        void ctx.close();
      } catch {
        // ignore
      }
      ctx = null;
    }
    onLevel(0);
  };

  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return stop;
  }

  void navigator.mediaDevices
    .getUserMedia({ audio: true })
    .then((mediaStream) => {
      if (stopped) {
        mediaStream.getTracks().forEach((t) => t.stop());
        return;
      }
      stream = mediaStream;
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(mediaStream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (stopped) return;
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i += 1) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / data.length);
        const norm = Math.min(1, Math.max(0, rms * 4.2));
        onLevel(norm);
        rafId = window.requestAnimationFrame(tick);
      };
      rafId = window.requestAnimationFrame(tick);
    })
    .catch(() => {
      // ignore if user denied or busy
    });

  return stop;
}

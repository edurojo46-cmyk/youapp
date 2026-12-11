/**
 * ATLAS VOICE STUDIO DSP V1 (Web Audio API · 0 ms · US$ 0)
 *
 * Cadena de Mastering de Estudio de Radio FM en vivo para la voz de Antonia / ATLAS:
 *   - High-Pass 85 Hz: limpia retumbes graves.
 *   - Warmth +2.5 dB @ 220 Hz: cuerpo cálido estilo micrófono broadcast Shure SM7B.
 *   - De-Esser -2.2 dB @ 6.5 kHz: suaviza sibilancias metálicas de TTS.
 *   - Presence/Air +1.8 dB @ 10.5 kHz: claridad nítida en parlantes de celular.
 *   - DynamicsCompressor: voz pareja, íntima y con presencia de locutora profesional.
 *
 * Además coordina el Ducking Musical suave (baja el volumen del YouTube iframe a 18 %
 * mientras habla Antonia y lo devuelve suavemente a 100 % al terminar).
 */

let sharedVoiceCtx: AudioContext | null = null;
let sharedInputNode: GainNode | null = null;
let duckRefCount = 0;

function getOrCreateStudioVoiceChain(): { ctx: AudioContext; input: GainNode } | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as any).webkitAudioContext;
  if (!Ctx) return null;

  try {
    if (!sharedVoiceCtx) {
      const ctx: AudioContext = new Ctx();

      const input = ctx.createGain();
      input.gain.value = 1.05;

      // 1) Filtro pasa-altos 85 Hz (limpieza sub-grave)
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 85;
      hp.Q.value = 0.7;

      // 2) Calidez de pecho de estudio FM (+4.2 dB @ 200 Hz, bien perceptible en celular y PC)
      const warmth = ctx.createBiquadFilter();
      warmth.type = 'peaking';
      warmth.frequency.value = 200;
      warmth.Q.value = 1.0;
      warmth.gain.value = 4.2;

      // 3) De-Esser suave (-2.6 dB @ 6.5 kHz) para quitar "s" metálicas
      const deEsser = ctx.createBiquadFilter();
      deEsser.type = 'peaking';
      deEsser.frequency.value = 6500;
      deEsser.Q.value = 1.8;
      deEsser.gain.value = -2.6;

      // 4) Aire / presencia limpia (+2.0 dB @ 10.5 kHz)
      const air = ctx.createBiquadFilter();
      air.type = 'highshelf';
      air.frequency.value = 10500;
      air.gain.value = 2.0;

      // 5) Compresor de locutora FM (voz pareja, cálida y con cuerpo)
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.knee.value = 12;
      comp.ratio.value = 3.4;
      comp.attack.value = 0.008;
      comp.release.value = 0.18;

      // 6) Ganancia de salida controlada
      const out = ctx.createGain();
      out.gain.value = 1.12;

      input.connect(hp);
      hp.connect(warmth);
      warmth.connect(deEsser);
      deEsser.connect(air);
      air.connect(comp);
      comp.connect(out);
      out.connect(ctx.destination);

      sharedVoiceCtx = ctx;
      sharedInputNode = input;
    }

    if (sharedVoiceCtx.state === 'suspended') {
      void sharedVoiceCtx.resume().catch(() => undefined);
    }

    if (sharedVoiceCtx && sharedInputNode) {
      return { ctx: sharedVoiceCtx, input: sharedInputNode };
    }
  } catch {
    // Fallback silencioso a salida directa del elemento <audio>
  }
  return null;
}

/**
 * Conecta un HTMLAudioElement (con URL `blob:` local libre de CORS) a la cadena de Mastering FM.
 * Si no es `blob:` o si el navegador restringe Web Audio, no falla ni silencia el audio.
 */
export function attachAtlasStudioMastering(audio: HTMLAudioElement, srcUrl: string): () => void {
  if (!srcUrl || !srcUrl.startsWith('blob:')) return () => {};
  const chain = getOrCreateStudioVoiceChain();
  if (!chain) return () => {};

  try {
    const source = chain.ctx.createMediaElementSource(audio);
    source.connect(chain.input);
    return () => {
      try {
        source.disconnect();
      } catch {
        // ignore
      }
    };
  } catch {
    return () => {};
  }
}

function sendYouTubeVolume(vol: number): void {
  if (typeof document === 'undefined') return;
  try {
    const iframes = document.querySelectorAll<HTMLIFrameElement>('iframe[src*="youtube.com/embed"]');
    const payload = JSON.stringify({ event: 'command', func: 'setVolume', args: [vol] });
    iframes.forEach((f) => {
      try {
        f.contentWindow?.postMessage(payload, '*');
      } catch {
        // ignore
      }
    });
  } catch {
    // ignore
  }
}

/**
 * Ducking Musical de Radio FM: baja suavemente la música de fondo (100 % -> 20 %)
 * mientras habla Antonia y la vuelve a subir suavemente (20 % -> 100 %) al terminar.
 */
export function beginAtlasSpeechDucking(): () => void {
  if (typeof window === 'undefined') return () => {};
  duckRefCount += 1;
  if (duckRefCount === 1) {
    window.dispatchEvent(new CustomEvent('youapp:atlas-voice-duck', { detail: { active: true } }));
    // Bajada suave en 2 pasos (100 -> 50 -> 20)
    sendYouTubeVolume(50);
    window.setTimeout(() => {
      if (duckRefCount > 0) sendYouTubeVolume(20);
    }, 120);
  }

  let released = false;
  return () => {
    if (released) return;
    released = true;
    duckRefCount = Math.max(0, duckRefCount - 1);
    if (duckRefCount === 0) {
      window.dispatchEvent(new CustomEvent('youapp:atlas-voice-duck', { detail: { active: false } }));
      // Subida suave estilo operador de radio (20 -> 58 -> 100)
      window.setTimeout(() => {
        if (duckRefCount === 0) sendYouTubeVolume(58);
      }, 140);
      window.setTimeout(() => {
        if (duckRefCount === 0) sendYouTubeVolume(100);
      }, 340);
    }
  };
}

/**
 * Ritmo natural de locución adaptado a la hora del día:
 * Noche/madrugada: más íntimo y pausado (0.96x)
 * Mañana/tarde: ágil y cálido (1.01x)
 */
export function getStudioSpeechPlaybackRate(): number {
  const h = new Date().getHours();
  if (h >= 21 || h < 7) return 0.94;
  return 0.97;
}

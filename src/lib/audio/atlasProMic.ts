/**
 * YOUAPP TV — Micrófono Profesional ATLAS (DSP Cancelación de Ruido + VAD Auto-Stop + Deepgram Nova-2)
 *
 * - Captura audio con noiseSuppression + echoCancellation + autoGainControl de hardware.
 * - Mide el volumen real en vivo (onLevel 0..1) en el MISMO stream (0 conflictos).
 * - Detecta silencio automáticamente (corta ~1.15 s después de que terminás de hablar, máx 7.5 s).
 * - Envía el clip comprimido (~15 KB Opus) a lecturas-rss?mode=atlas-stt (Deepgram Nova-2 es-419).
 * - Si el navegador o la red fallan, invoca onFallbackToWebSpeech() sin perder la orden.
 */

import { supabaseAnonKey, supabaseUrl } from '../supabase';
import { loadQuickContacts } from '../tv/quickContactsStore';

export interface AtlasProMicCallbacks {
  onStart?: () => void;
  onLevel?: (level: number) => void;
  onTranscribing?: () => void;
  onTranscript: (text: string) => void;
  onError?: (code: 'not-allowed' | 'no-speech' | 'failed', message: string) => void;
  onEnd?: () => void;
  onFallbackToWebSpeech?: () => void;
}

export interface AtlasProMicHandle {
  stop: () => void;
}

const PRO_MIC_PAUSED_KEY = 'youapp_pro_mic_paused_until_v1';

function pauseProMicFor24h(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(PRO_MIC_PAUSED_KEY, String(Date.now() + 24 * 60 * 60 * 1000));
  } catch {
    // ignore
  }
}

export function isAtlasProMicSupported(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  try {
    const pausedUntil = Number(localStorage.getItem(PRO_MIC_PAUSED_KEY) || 0);
    if (pausedUntil > Date.now()) return false;
  } catch {
    // ignore
  }
  return Boolean(
    navigator.mediaDevices?.getUserMedia &&
      typeof MediaRecorder !== 'undefined' &&
      Boolean(supabaseUrl)
  );
}

function pickBestMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus'
  ];
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c)) return c;
    } catch {
      // ignore
    }
  }
  return '';
}

export function startAtlasProMic(callbacks: AtlasProMicCallbacks): AtlasProMicHandle {
  let stopped = false;
  let finishing = false;
  let stream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  let audioCtx: AudioContext | null = null;
  let rafId = 0;
  let maxTimer = 0;
  const chunks: BlobPart[] = [];

  const cleanupMedia = () => {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (maxTimer) {
      window.clearTimeout(maxTimer);
      maxTimer = 0;
    }
    if (stream) {
      try {
        stream.getTracks().forEach((t) => t.stop());
      } catch {
        // ignore
      }
      stream = null;
    }
    if (audioCtx) {
      try {
        void audioCtx.close();
      } catch {
        // ignore
      }
      audioCtx = null;
    }
    callbacks.onLevel?.(0);
  };

  const finishRecording = () => {
    if (finishing) return;
    finishing = true;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        cleanupMedia();
        callbacks.onEnd?.();
      }
    } else {
      cleanupMedia();
      callbacks.onEnd?.();
    }
  };

  const stop = () => {
    stopped = true;
    finishRecording();
  };

  void (async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          noiseSuppression: true,
          echoCancellation: true,
          autoGainControl: true,
          channelCount: 1
        }
      });

      if (stopped) {
        cleanupMedia();
        callbacks.onEnd?.();
        return;
      }

      const mimeType = pickBestMimeType();
      recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onstop = async () => {
        const usedMime = recorder?.mimeType || mimeType || 'audio/webm';
        cleanupMedia();

        const blob = new Blob(chunks, { type: usedMime });
        if (blob.size < 350) {
          callbacks.onError?.('no-speech', 'No escuché voz. Tocá la señal y hablá cerca del micrófono.');
          callbacks.onEnd?.();
          return;
        }

        callbacks.onTranscribing?.();
        try {
          const base = String(supabaseUrl).trim().replace(/\/+$/, '');
          const contactNames = loadQuickContacts()
            .map((c) => c.name)
            .slice(0, 10)
            .join(',');
          const qs = contactNames ? `&keywords=${encodeURIComponent(contactNames)}` : '';
          const res = await fetch(`${base}/functions/v1/lecturas-rss?mode=atlas-stt${qs}`, {
            method: 'POST',
            headers: {
              'Content-Type': usedMime.split(';')[0] || 'audio/webm',
              ...(supabaseAnonKey ? { apikey: supabaseAnonKey } : {})
            },
            body: blob,
            signal: AbortSignal.timeout(9500)
          });

          const data = (await res.json().catch(() => null)) as {
            ok?: boolean;
            transcript?: string;
            error?: string;
          } | null;

          if (!res.ok || !data?.ok) {
            const errTxt = String(data?.error || '');
            // Si se agotó el crédito gratuito de Deepgram (402/401/403/503), volver automático al mic normal por 24h
            if (res.status === 502 || res.status === 503 || /\b(401|402|403|429|missing)\b/.test(errTxt)) {
              pauseProMicFor24h();
            }
            callbacks.onFallbackToWebSpeech?.();
            callbacks.onEnd?.();
            return;
          }

          const transcript = String(data.transcript || '').trim();
          if (!transcript) {
            callbacks.onError?.('no-speech', 'No escuché voz clara. Probá hablar un poco más cerca.');
            callbacks.onEnd?.();
            return;
          }

          callbacks.onTranscript(transcript);
          callbacks.onEnd?.();
        } catch {
          callbacks.onFallbackToWebSpeech?.();
          callbacks.onEnd?.();
        }
      };

      // Analizador de nivel en vivo + VAD (Auto-Stop al terminar de hablar)
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        audioCtx = new AudioCtx();
        const src = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.72;
        src.connect(analyser);

        const buf = new Uint8Array(analyser.frequencyBinCount);
        const startedAt = performance.now();
        let heardSpeech = false;
        let lastVoiceAt = startedAt;

        const tick = () => {
          if (finishing || stopped) return;
          analyser.getByteTimeDomainData(buf);
          let sum = 0;
          for (let i = 0; i < buf.length; i += 1) {
            const v = (buf[i] - 128) / 128;
            sum += v * v;
          }
          const rms = Math.sqrt(sum / buf.length);
          const norm = Math.min(1, Math.max(0, rms * 4.5));
          callbacks.onLevel?.(norm);

          const now = performance.now();
          if (rms > 0.022) {
            heardSpeech = true;
            lastVoiceAt = now;
          }
          // Si ya habló y hubo 1.15 s de silencio -> cerrar y transcribir automático
          if (heardSpeech && now - lastVoiceAt > 1150 && now - startedAt > 900) {
            finishRecording();
            return;
          }
          // Si pasaron 4.5 s sin ninguna voz -> cortar limpio
          if (!heardSpeech && now - startedAt > 4500) {
            finishRecording();
            return;
          }
          rafId = window.requestAnimationFrame(tick);
        };
        rafId = window.requestAnimationFrame(tick);
      }

      // Límite máximo de grabación por orden: 7.5 s
      maxTimer = window.setTimeout(() => {
        finishRecording();
      }, 7500);

      recorder.start(150);
      callbacks.onStart?.();
    } catch (err: any) {
      cleanupMedia();
      const name = String(err?.name || '');
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        callbacks.onError?.(
          'not-allowed',
          'Permití el micrófono en el candado del navegador para hablar con ATLAS.'
        );
      } else {
        callbacks.onFallbackToWebSpeech?.();
      }
      callbacks.onEnd?.();
    }
  })();

  return { stop };
}

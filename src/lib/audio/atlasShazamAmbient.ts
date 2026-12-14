import { supabaseAnonKey, supabaseUrl } from '../supabase';

export interface AmbientSongIdentification {
  ok: boolean;
  recognized: boolean;
  artist: string;
  title: string;
  year?: string;
  genre?: string;
  confidence?: string;
  story: string;
  error?: string;
}

export function isAmbientShazamSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined'
  );
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = String(reader.result || '');
      const comma = res.indexOf(',');
      resolve(comma >= 0 ? res.slice(comma + 1) : res);
    };
    reader.onerror = () => reject(new Error('file_reader_error'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Graba ~6.5 segundos de audio ambiente (sin filtros agresivos de voz para preservar la música)
 * y consulta `lecturas-rss?mode=shazam-audio` (Gemini multimodal nativo · US$ 0).
 */
export async function recordAndIdentifyAmbientSong(opts?: {
  durationMs?: number;
  onTickSecondsLeft?: (secLeft: number) => void;
  onAnalyzing?: () => void;
}): Promise<AmbientSongIdentification> {
  const durationMs = opts?.durationMs ?? 6500;
  if (!isAmbientShazamSupported()) {
    return {
      ok: false,
      recognized: false,
      artist: '',
      title: '',
      story: 'Tu navegador no permite grabar audio desde el micrófono.',
      error: 'unsupported'
    };
  }

  let stream: MediaStream | null = null;
  try {
    // Desactivar cancelación de eco / supresión de ruido para que la música del ambiente entre limpia
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false
      }
    });
  } catch {
    return {
      ok: false,
      recognized: false,
      artist: '',
      title: '',
      story: 'Necesito permiso de micrófono para escuchar la música que está sonando.',
      error: 'permission_denied'
    };
  }

  try {
    const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';

    const recorder = mime
      ? new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 48000 })
      : new MediaRecorder(stream);

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const recordedBlob = await new Promise<Blob>((resolve, reject) => {
      const startedAt = Date.now();
      opts?.onTickSecondsLeft?.(Math.ceil(durationMs / 1000));
      const tickId = window.setInterval(() => {
        const left = Math.max(0, Math.ceil((durationMs - (Date.now() - startedAt)) / 1000));
        opts?.onTickSecondsLeft?.(left);
      }, 400);

      const stopTimer = window.setTimeout(() => {
        window.clearInterval(tickId);
        if (recorder.state !== 'inactive') {
          try {
            recorder.stop();
          } catch {
            // ignore
          }
        }
      }, durationMs);

      recorder.onerror = () => {
        window.clearInterval(tickId);
        window.clearTimeout(stopTimer);
        reject(new Error('recorder_error'));
      };

      recorder.onstop = () => {
        window.clearInterval(tickId);
        window.clearTimeout(stopTimer);
        resolve(new Blob(chunks, { type: mime || 'audio/webm' }));
      };

      recorder.start(400);
    });

    stream.getTracks().forEach((t) => t.stop());
    stream = null;

    opts?.onAnalyzing?.();
    const audioBase64 = await blobToBase64(recordedBlob);
    const base = String(supabaseUrl || '').trim().replace(/\/+$/, '');
    if (!base) {
      return {
        ok: false,
        recognized: false,
        artist: '',
        title: '',
        story: 'No pude conectar con el servicio de reconocimiento en este momento.',
        error: 'no_supabase_url'
      };
    }

    const res = await fetch(`${base}/functions/v1/lecturas-rss?mode=shazam-audio`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(supabaseAnonKey ? { apikey: supabaseAnonKey } : {})
      },
      body: JSON.stringify({
        audioBase64,
        mimeType: recordedBlob.type || mime || 'audio/webm'
      }),
      signal: AbortSignal.timeout(16000)
    });

    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        recognized: false,
        artist: '',
        title: '',
        story: 'No pude analizar el audio ahora. Probá acercando el micrófono al parlante.',
        error: 'http_error'
      };
    }

    return {
      ok: true,
      recognized: Boolean(data.recognized && data.title),
      artist: String(data.artist || '').trim(),
      title: String(data.title || '').trim(),
      year: String(data.year || '').trim() || undefined,
      genre: String(data.genre || '').trim() || undefined,
      confidence: String(data.confidence || 'low').trim(),
      story: String(data.story || '').trim()
    };
  } catch {
    return {
      ok: false,
      recognized: false,
      artist: '',
      title: '',
      story: 'No alcancé a identificar el tema. Probá acercando el micrófono o cantando un fragmento.',
      error: 'exception'
    };
  } finally {
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
    }
  }
}

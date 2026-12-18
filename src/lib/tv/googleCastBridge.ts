/**
 * Google Cast Official Sender + Custom Web Receiver Bridge for youapptv
 * Application ID: 05278D52 -> Receiver URL: https://youapptv.com/tele
 * Custom Namespace: urn:x-cast:com.youapptv.wave
 */

export const YOUAPP_CAST_APP_ID = '05278D52';
export const YOUAPP_CAST_NAMESPACE = 'urn:x-cast:com.youapptv.wave';

export interface CastWaveTrack {
  videoId: string;
  title: string;
  channelName: string;
}

export interface CastWavePayload {
  signalName: string;
  tracks: CastWaveTrack[];
  startIndex: number;
}

let senderLoadPromise: Promise<boolean> | null = null;
let senderInitialized = false;

export function hasNativeAndroidGoogleCast(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return Boolean((window as any).YouAppAndroidPiP?.hasNativeGoogleCast?.());
  } catch {
    return false;
  }
}

export function isMobileWebBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  if (hasNativeAndroidGoogleCast()) return false;
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
}

export function loadGoogleCastSenderSdk(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  const win = window as any;
  if (senderInitialized && win.cast?.framework?.CastContext) {
    return Promise.resolve(true);
  }
  if (senderLoadPromise) return senderLoadPromise;

  senderLoadPromise = new Promise<boolean>((resolve) => {
    const finishInit = () => {
      try {
        const cast = (window as any).cast;
        const chrome = (window as any).chrome;
        if (!cast?.framework?.CastContext) {
          resolve(false);
          return;
        }
        if (!senderInitialized) {
          cast.framework.CastContext.getInstance().setOptions({
            receiverApplicationId: YOUAPP_CAST_APP_ID,
            autoJoinPolicy: chrome?.cast?.AutoJoinPolicy?.ORIGIN_SCOPED || 'origin_scoped'
          });
          senderInitialized = true;
        }
        resolve(true);
      } catch {
        resolve(false);
      }
    };

    if (win.cast?.framework?.CastContext) {
      finishInit();
      return;
    }

    const prevHandler = win.__onGCastApiAvailable;
    win.__onGCastApiAvailable = (isAvailable: boolean) => {
      try {
        if (typeof prevHandler === 'function') prevHandler(isAvailable);
      } catch {}
      if (isAvailable) finishInit();
      else resolve(false);
    };

    if (!document.getElementById('youapp-google-cast-sender-sdk')) {
      const script = document.createElement('script');
      script.id = 'youapp-google-cast-sender-sdk';
      script.src = 'https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1';
      script.async = true;
      script.onerror = () => resolve(false);
      document.head.appendChild(script);
    }

    // Timeout de cortesía si el navegador no soporta Google Cast (ej. Safari/Firefox)
    window.setTimeout(() => {
      if (!senderInitialized) resolve(Boolean((window as any).cast?.framework?.CastContext));
    }, 4000);
  });

  return senderLoadPromise;
}

export function getActiveGoogleCastSession(): any | null {
  try {
    const cast = (window as any).cast;
    return cast?.framework?.CastContext?.getInstance?.()?.getCurrentSession?.() || null;
  } catch {
    return null;
  }
}

export function getActiveGoogleCastDeviceName(): string | null {
  if (hasNativeAndroidGoogleCast()) {
    try {
      const name = String((window as any).YouAppAndroidPiP?.getGoogleCastDeviceName?.() || '').trim();
      return name || null;
    } catch {
      return null;
    }
  }
  const session = getActiveGoogleCastSession();
  if (!session) return null;
  try {
    return String(session?.getCastDevice?.()?.friendlyName || 'Tu TV Chromecast');
  } catch {
    return 'Tu TV Chromecast';
  }
}

export async function requestGoogleCastSession(
  initialActionPayload?: { action: string; payload: Record<string, unknown> }
): Promise<{ ok: boolean; deviceName?: string; pendingPicker?: boolean; error?: string }> {
  // 1) App Android nativa (Google Cast SDK oficial integrado en MainActivity · App ID 05278D52)
  if (hasNativeAndroidGoogleCast()) {
    try {
      const bridge = (window as any).YouAppAndroidPiP;
      const jsonStr = initialActionPayload
        ? JSON.stringify({
            action: initialActionPayload.action,
            payload: initialActionPayload.payload,
            ts: Date.now()
          })
        : '';
      const opened = Boolean(bridge.openGoogleCastPicker(jsonStr));
      if (opened) {
        const existingDev = String(bridge.getGoogleCastDeviceName?.() || '').trim();
        return {
          ok: true,
          pendingPicker: !existingDev,
          deviceName: existingDev || undefined
        };
      }
    } catch {
      // continuar a fallback
    }
  }

  // 2) En Chrome del celular (web móvil), Google desactivó el Web Sender SDK (cast_sender.js)
  if (isMobileWebBrowser()) {
    return {
      ok: false,
      error:
        'En Chrome del celular Google bloquea Chromecast web. Usá el código de 4 dígitos de youapptv.com/tele o abrí la app Android youapptv para Cast en 1 toque.'
    };
  }

  // 3) Chrome / Edge de escritorio (Web Sender SDK oficial · App ID 05278D52)
  const loaded = await loadGoogleCastSenderSdk();
  if (!loaded) {
    return {
      ok: false,
      error: 'Google Cast web requiere Google Chrome o Edge en el mismo Wi-Fi que tu Chromecast / Android TV.'
    };
  }
  try {
    const ctx = (window as any).cast.framework.CastContext.getInstance();
    await ctx.requestSession();
    const session = ctx.getCurrentSession();
    const deviceName = session?.getCastDevice?.()?.friendlyName || 'Tu TV Chromecast';
    return { ok: true, deviceName };
  } catch (err: any) {
    const code = String(err || err?.code || '').toLowerCase();
    if (code.includes('cancel')) {
      return { ok: false, error: 'cancelled' };
    }
    if (code.includes('no_devices') || code.includes('receiver_unavailable')) {
      return { ok: false, error: 'No encontramos Chromecast o Google TV activos en tu Wi-Fi.' };
    }
    return { ok: false, error: 'No se pudo iniciar la sesión de Google Cast.' };
  }
}

export async function sendGoogleCastMessage(action: string, payload: Record<string, unknown> = {}): Promise<boolean> {
  if (hasNativeAndroidGoogleCast()) {
    try {
      const bridge = (window as any).YouAppAndroidPiP;
      return Boolean(
        bridge.sendGoogleCastMessage(
          JSON.stringify({
            action,
            payload,
            ts: Date.now()
          })
        )
      );
    } catch {
      return false;
    }
  }
  const session = getActiveGoogleCastSession();
  if (!session) return false;
  try {
    await session.sendMessage(YOUAPP_CAST_NAMESPACE, {
      action,
      payload,
      ts: Date.now()
    });
    return true;
  } catch {
    return false;
  }
}

export function endGoogleCastSession(): void {
  if (hasNativeAndroidGoogleCast()) {
    try {
      (window as any).YouAppAndroidPiP.endGoogleCastSession();
    } catch {
      // ignore
    }
    return;
  }
  try {
    const session = getActiveGoogleCastSession();
    if (session) session.endSession(true);
  } catch {
    // ignore
  }
}

let castReceiverStarted = false;
let latestCastReceiverHandler: ((action: string, payload: any) => void) | null = null;

/**
 * Inicializa el Custom Web Receiver de Google Cast dentro de https://youapptv.com/tele
 * cuando la página es lanzada por un Chromecast / Google TV / Android TV.
 * Usa un handler singleton para que context.start() se ejecute una sola vez y nunca pierda mensajes.
 */
export function initGoogleCastReceiver(
  onMessage: (action: string, payload: any) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  latestCastReceiverHandler = onMessage;

  const ua = navigator.userAgent || '';
  const isCastEnv =
    /CrKey|Cast|GoogleTV|Android TV|BRAVIA|AFT/i.test(ua) ||
    Boolean((window as any).cast?.framework?.CastReceiverContext) ||
    new URLSearchParams(window.location.search).get('cast') === '1';

  if (!isCastEnv) return () => {};

  const startContext = () => {
    if (castReceiverStarted) return;
    try {
      const cast = (window as any).cast;
      if (!cast?.framework?.CastReceiverContext) return;
      const context = cast.framework.CastReceiverContext.getInstance();
      context.addCustomMessageListener(YOUAPP_CAST_NAMESPACE, (event: any) => {
        try {
          const data = typeof event?.data === 'string' ? JSON.parse(event.data) : event?.data;
          if (data?.action && latestCastReceiverHandler) {
            latestCastReceiverHandler(String(data.action), data.payload || data);
          }
        } catch {
          // ignore malformed cast payload
        }
      });
      const options = new cast.framework.CastReceiverOptions();
      options.disableIdleTimeout = true;
      options.customNamespaces = {
        [YOUAPP_CAST_NAMESPACE]: cast.framework.system.MessageType.JSON
      };
      context.start(options);
      castReceiverStarted = true;
    } catch {
      // ignore if not inside a Cast runtime
    }
  };

  if ((window as any).cast?.framework?.CastReceiverContext) {
    startContext();
  } else if (!document.getElementById('youapp-google-cast-receiver-sdk')) {
    const script = document.createElement('script');
    script.id = 'youapp-google-cast-receiver-sdk';
    script.src = 'https://www.gstatic.com/cast/sdk/libs/caf_receiver/v3/cast_receiver_framework.js';
    script.async = true;
    script.onload = startContext;
    document.head.appendChild(script);
  }

  return () => {
    if (latestCastReceiverHandler === onMessage) {
      latestCastReceiverHandler = null;
    }
  };
}

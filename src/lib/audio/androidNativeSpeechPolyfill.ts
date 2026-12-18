/**
 * Polyfill de SpeechRecognition para la App Android instalada (Capacitor WebView).
 * En Android System WebView la Web Speech API no está disponible o falla sin audio;
 * este puente conecta window.SpeechRecognition / webkitSpeechRecognition al
 * RecognizerIntent.ACTION_RECOGNIZE_SPEECH nativo de Google en MainActivity.java.
 */

export function installAndroidNativeSpeechPolyfill(): void {
  if (typeof window === 'undefined') return;
  const win = window as any;

  const hasNative = () => {
    try {
      return Boolean(win.YouAppAndroidPiP?.hasNativeSpeechRecognition?.());
    } catch {
      return false;
    }
  };

  if (!hasNative()) return;

  class AndroidNativeSpeechRecognition {
    lang = 'es-AR';
    continuous = false;
    interimResults = false;
    maxAlternatives = 1;

    onstart: ((ev?: any) => void) | null = null;
    onresult: ((ev: any) => void) | null = null;
    onerror: ((ev: any) => void) | null = null;
    onend: ((ev?: any) => void) | null = null;

    private active = false;
    private onNativeResultBound: ((ev: Event) => void) | null = null;
    private onNativeErrorBound: ((ev: Event) => void) | null = null;

    private cleanup() {
      this.active = false;
      if (this.onNativeResultBound) {
        window.removeEventListener('youapp-native-speech-result', this.onNativeResultBound);
        this.onNativeResultBound = null;
      }
      if (this.onNativeErrorBound) {
        window.removeEventListener('youapp-native-speech-error', this.onNativeErrorBound);
        this.onNativeErrorBound = null;
      }
    }

    start() {
      if (this.active) return;
      this.active = true;

      this.onNativeResultBound = (ev: Event) => {
        const text = String((ev as CustomEvent<{ text?: string }>).detail?.text || '').trim();
        this.cleanup();
        if (text && typeof this.onresult === 'function') {
          const alt = { transcript: text, confidence: 0.96 };
          const resultItem: any = [alt];
          resultItem.isFinal = true;
          const results: any = [resultItem];
          this.onresult({
            resultIndex: 0,
            results
          });
        }
        if (typeof this.onend === 'function') {
          this.onend();
        }
      };

      this.onNativeErrorBound = (ev: Event) => {
        const error = String((ev as CustomEvent<{ error?: string }>).detail?.error || 'no-speech');
        this.cleanup();
        if (typeof this.onerror === 'function') {
          this.onerror({ error });
        }
        if (typeof this.onend === 'function') {
          this.onend();
        }
      };

      window.addEventListener('youapp-native-speech-result', this.onNativeResultBound);
      window.addEventListener('youapp-native-speech-error', this.onNativeErrorBound);

      if (typeof this.onstart === 'function') {
        this.onstart();
      }

      try {
        win.YouAppAndroidPiP.startSpeechRecognition(this.lang || 'es-AR');
      } catch {
        this.cleanup();
        if (typeof this.onerror === 'function') {
          this.onerror({ error: 'not-allowed' });
        }
        if (typeof this.onend === 'function') {
          this.onend();
        }
      }
    }

    stop() {
      if (!this.active) return;
      this.cleanup();
      try {
        win.YouAppAndroidPiP?.stopSpeechRecognition?.();
      } catch {
        // ignore
      }
      if (typeof this.onend === 'function') {
        this.onend();
      }
    }

    abort() {
      this.stop();
    }
  }

  win.SpeechRecognition = AndroidNativeSpeechRecognition;
  win.webkitSpeechRecognition = AndroidNativeSpeechRecognition;
}

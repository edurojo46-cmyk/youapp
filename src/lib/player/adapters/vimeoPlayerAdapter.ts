import Player from '@vimeo/player';
import type { PlayerAdapter, PlaybackItem, PlaybackCapabilities, PlayerEventListener, PlayerEvent } from '../playerTypes';

export class VimeoPlayerAdapter implements PlayerAdapter {
  private player: Player | null = null;
  private container: HTMLElement;
  private listeners: Set<PlayerEventListener> = new Set();
  
  constructor(container: HTMLElement) {
    this.container = container;
  }

  async load(item: PlaybackItem): Promise<void> {
    if (this.player) {
      await this.destroy();
    }
    
    // We expect item.providerContentId to be the Vimeo video ID
    if (!item.providerContentId) {
      this.emit({ type: 'unavailable', payload: 'No vimeo ID provided' });
      return;
    }

    try {
      const hasUrlWithHash =
        typeof item.playbackUrl === 'string' && /vimeo\.com\//i.test(item.playbackUrl);
      const vimeoOpts: any = hasUrlWithHash
        ? { url: item.playbackUrl, autoplay: false, controls: true, responsive: true, dnt: true }
        : {
            id: parseInt(item.providerContentId, 10),
            autoplay: false,
            controls: true,
            responsive: true,
            dnt: true
          };
      this.player = new Player(this.container, vimeoOpts);
      
      // Wire events
      this.player.on('loaded', () => this.emit({ type: 'ready' }));
      this.player.on('play', () => this.emit({ type: 'play' }));
      this.player.on('pause', () => this.emit({ type: 'pause' }));
      this.player.on('ended', () => this.emit({ type: 'ended' }));
      this.player.on('error', (err) => this.emit({ type: 'error', payload: err }));
      this.player.on('timeupdate', (data) => {
        this.emit({ type: 'progress', payload: { currentTime: data.seconds, duration: data.duration } });
      });

      await this.player.ready();
    } catch (err) {
      this.emit({ type: 'error', payload: err });
    }
  }

  async play(): Promise<void> {
    if (!this.player) return;
    try {
      await this.player.play();
    } catch (e: any) {
      // Si el navegador bloquea autoplay con sonido, reintentar muteado en vez de emitir error y saltear la película
      const name = String(e?.name || '');
      if (/NotAllowedError|PlayInterrupted/i.test(name)) {
        try {
          await this.player.setVolume(0);
          await this.player.play();
          return;
        } catch {
          // esperar clic manual del usuario sin saltear el bloque
          return;
        }
      }
      this.emit({ type: 'error', payload: e });
    }
  }

  async pause(): Promise<void> {
    if (!this.player) return;
    await this.player.pause();
  }

  async seek(seconds: number): Promise<void> {
    if (!this.player) return;
    await this.player.setCurrentTime(seconds);
  }

  getCurrentTime(): number {
    // Note: Vimeo API is async, so this sync method might return 0 unless we cache it from timeupdate
    return 0; // We rely on progress events for time
  }

  getDuration(): number {
    return 0; // Rely on progress events
  }

  getCapabilities(): PlaybackCapabilities {
    return {
      autoplay: true,
      seek: true,
      fullscreen: true,
      captions: true,
      volumeControl: true,
      embedded: true
    };
  }

  subscribe(listener: PlayerEventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(event: PlayerEvent) {
    this.listeners.forEach(l => l(event));
  }

  async destroy(): Promise<void> {
    this.listeners.clear();
    if (this.player) {
      await this.player.destroy();
      this.player = null;
    }
  }
}

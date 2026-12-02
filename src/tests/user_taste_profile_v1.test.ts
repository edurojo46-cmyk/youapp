import { beforeEach, describe, expect, it } from 'vitest';
import {
  getUserTasteSummary,
  isChannelMutedByUser,
  recordUserTasteEvent,
  resetUserTasteProfile,
  scoreCandidateForUserTaste,
  setUserPreferredDuration
} from '../lib/tv/userTasteProfile';

function mockLocalStorage() {
  const store: Record<string, string> = {};
  (globalThis as any).window = {
    localStorage: {
      getItem: (k: string) => (k in store ? store[k] : null),
      setItem: (k: string, v: string) => {
        store[k] = String(v);
      },
      removeItem: (k: string) => {
        delete store[k];
      }
    },
    dispatchEvent: () => true
  };
  if (typeof (globalThis as any).CustomEvent === 'undefined') {
    (globalThis as any).CustomEvent = class {
      type: string;
      constructor(type: string) {
        this.type = type;
      }
    };
  }
}

describe('ATLAS Perfil de Gustos Vivo (userTasteProfile)', () => {
  beforeEach(() => {
    mockLocalStorage();
    resetUserTasteProfile();
  });

  it('aprende afinidad positiva de canales favoritos y penaliza canales cambiados/rechazados', () => {
    recordUserTasteEvent({ type: 'watch_complete', channelName: 'Canal Encuentro', durationSec: 2600 });
    recordUserTasteEvent({ type: 'launch_signal', channelName: 'Canal Encuentro', durationSec: 2400 });
    recordUserTasteEvent({ type: 'swap_reject', channelName: 'Canal Clickbait', durationSec: 180 });
    recordUserTasteEvent({ type: 'swap_reject', channelName: 'Canal Clickbait', durationSec: 180 });

    const favScore = scoreCandidateForUserTaste({ channelName: 'Canal Encuentro', durationSec: 2500 });
    const badScore = scoreCandidateForUserTaste({ channelName: 'Canal Clickbait', durationSec: 180 });
    expect(favScore).toBeGreaterThan(30);
    expect(badScore).toBeLessThan(-20);

    const summary = getUserTasteSummary();
    expect(summary.favoriteChannels.map((c) => c.name)).toContain('Canal Encuentro');
  });

  it('silencia canales explícitamente y permite restaurarlos', () => {
    recordUserTasteEvent({ type: 'mute_channel', channelName: 'Noticias Spam IA' });
    expect(isChannelMutedByUser('Noticias Spam IA')).toBe(true);
    expect(scoreCandidateForUserTaste({ channelName: 'Noticias Spam IA' })).toBe(-999);

    recordUserTasteEvent({ type: 'unmute_channel', channelName: 'Noticias Spam IA' });
    expect(isChannelMutedByUser('Noticias Spam IA')).toBe(false);
  });

  it('respeta el ritmo de duración preferido y penaliza videos ya vistos', () => {
    setUserPreferredDuration('long');
    (globalThis as any).window.localStorage.setItem(
      'youapp_watch_continuity_v1',
      JSON.stringify([{ videoId: 'dQw4w9WgXcQ', progress: 0.85, completed: true }])
    );

    const freshLong = scoreCandidateForUserTaste({ videoId: 'UMfLuRabHss', channelName: 'Azopardo', durationSec: 3600 });
    const watchedLong = scoreCandidateForUserTaste({ videoId: 'dQw4w9WgXcQ', channelName: 'Azopardo', durationSec: 3600 });
    expect(freshLong).toBeGreaterThan(20);
    expect(watchedLong).toBeLessThan(freshLong - 90);
  });
});

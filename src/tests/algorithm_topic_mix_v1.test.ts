import { describe, expect, it } from 'vitest';
import {
  ALL_ALGORITHM_TOPICS,
  defaultTopicMix,
  rebalanceTopicMix
} from '../store/youapp/youappStreamingStore';

const sumMix = (mix: Record<string, number>) =>
  ALL_ALGORITHM_TOPICS.reduce((acc, k) => acc + (mix[k] || 0), 0);

describe('rebalanceTopicMix (100% exacto con bloqueo de temas ajustados)', () => {
  it('arranca equilibrado sumando 100%', () => {
    expect(sumMix(defaultTopicMix)).toBe(100);
  });

  it('si pongo 70% religioso los otros se reparten el 30%, y si luego pongo 10% noticias el resto se reparte el 20%', () => {
    const step1 = rebalanceTopicMix(defaultTopicMix, 'religioso', 70, ['religioso']);
    expect(step1.religioso).toBe(70);
    expect(sumMix(step1)).toBe(100);
    const othersAfterStep1 = ALL_ALGORITHM_TOPICS.filter((k) => k !== 'religioso').reduce(
      (a, k) => a + step1[k],
      0
    );
    expect(othersAfterStep1).toBe(30);

    const step2 = rebalanceTopicMix(step1, 'noticias', 10, ['religioso', 'noticias']);
    expect(step2.religioso).toBe(70);
    expect(step2.noticias).toBe(10);
    expect(sumMix(step2)).toBe(100);
    const othersAfterStep2 = ALL_ALGORITHM_TOPICS.filter(
      (k) => k !== 'religioso' && k !== 'noticias'
    ).reduce((a, k) => a + step2[k], 0);
    expect(othersAfterStep2).toBe(20);
  });
});

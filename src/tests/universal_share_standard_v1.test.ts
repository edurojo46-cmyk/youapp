import { describe, expect, it } from 'vitest';
import {
  buildCleanShortShareUrl,
  YOUAPP_TV_SHORT_DESC
} from '../components/ui/GlobalShareSheet';

describe('YOUAPP_UNIVERSAL_SHARE_STANDARD_V1 (congelado)', () => {
  it('mantiene la descripcion breve oficial de YOUAPP TV', () => {
    expect(YOUAPP_TV_SHORT_DESC).toContain('YOUAPP TV');
    expect(YOUAPP_TV_SHORT_DESC.length).toBeGreaterThan(30);
    expect(YOUAPP_TV_SHORT_DESC.length).toBeLessThan(140);
  });

  it('acorta y limpia enlaces de senales a youapptv.com sin parametros de ruido', () => {
    const clean = buildCleanShortShareUrl(
      'http://localhost:5173/misenal1?signal=mi-senal-123&sharedSignal=1&utm_source=wa'
    );
    expect(clean).toBe('https://youapptv.com/misenal1?signal=mi-senal-123');
  });

  it('acorta enlaces largos de YouTube a https://youapptv.com/?v=VIDEO_ID', () => {
    const clean = buildCleanShortShareUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s');
    expect(clean).toBe('https://youapptv.com/?v=dQw4w9WgXcQ');
  });

  it('acorta ?add= con URL de YouTube en /search o /mitv a ?v=VIDEO_ID', () => {
    const clean = buildCleanShortShareUrl(
      'https://youapptv.com/mitv?add=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3DdQw4w9WgXcQ'
    );
    expect(clean).toBe('https://youapptv.com/mitv?v=dQw4w9WgXcQ');
  });
});

import { describe, expect, it } from 'vitest';
import { isDarkColorSchemeValue, sampleLuminanceFromColors } from '../src/engine/detector';

describe('detector', () => {
  it('matches dark-only color-scheme values', () => {
    expect(isDarkColorSchemeValue('dark')).toBe(true);
    expect(isDarkColorSchemeValue('only dark')).toBe(true);
    expect(isDarkColorSchemeValue('light dark')).toBe(false);
    expect(isDarkColorSchemeValue('light')).toBe(false);
    expect(isDarkColorSchemeValue('')).toBe(false);
  });

  it('averages opaque Oklab lightness and skips transparent values', () => {
    const darkAvg = sampleLuminanceFromColors(['rgba(0, 0, 0, 0)', '#0d1117', '#161b22']);
    expect(darkAvg).not.toBeNull();
    expect(darkAvg!).toBeLessThan(0.35);

    const lightAvg = sampleLuminanceFromColors(['transparent', '#ffffff', '#f8fafc']);
    expect(lightAvg).not.toBeNull();
    expect(lightAvg!).toBeGreaterThan(0.9);
  });
});

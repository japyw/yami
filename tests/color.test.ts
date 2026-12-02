import { describe, expect, it } from 'vitest';
import {
  DARK_BG_BASE,
  contrastRatio,
  ensureContrast,
  formatColor,
  oklabToRgba,
  oklchToRgba,
  parseColor,
  relativeLuminance,
  rgbaToOklab,
  rgbaToOklch,
  transformColor,
} from '../src/engine/color';

describe('parseColor', () => {
  it('parses hex formats', () => {
    expect(parseColor('#fff')).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    expect(parseColor('#121214')).toEqual({ r: 18, g: 18, b: 20, a: 1 });
    const withAlpha = parseColor('#ff000080');
    expect(withAlpha?.r).toBe(255);
    expect(withAlpha?.g).toBe(0);
    expect(withAlpha?.b).toBe(0);
    expect(withAlpha?.a).toBeCloseTo(128 / 255, 2);
  });

  it('parses rgb and rgba', () => {
    expect(parseColor('rgb(20, 30, 40)')).toEqual({ r: 20, g: 30, b: 40, a: 1 });
    expect(parseColor('rgba(255, 0, 128, 0.5)')).toEqual({ r: 255, g: 0, b: 128, a: 0.5 });
    expect(parseColor('rgb(100% 50% 0% / 50%)')).toEqual({ r: 255, g: 128, b: 0, a: 0.5 });
  });

  it('parses hsl and hsla', () => {
    expect(parseColor('hsl(0, 100%, 50%)')).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    expect(parseColor('hsla(120deg 100% 50% / 0.25)')).toEqual({ r: 0, g: 255, b: 0, a: 0.25 });
    expect(parseColor('hsl(0.5turn 100% 50%)')).toEqual({ r: 0, g: 255, b: 255, a: 1 });
  });

  it('parses oklch, oklab, and lab', () => {
    const white = parseColor('oklch(1 0 0)');
    expect(white).toEqual({ r: 255, g: 255, b: 255, a: 1 });

    const blue = parseColor('oklch(0.62 0.19 255)');
    expect(blue).not.toBeNull();
    expect(blue!.b).toBeGreaterThan(blue!.r);

    const labWhite = parseColor('lab(100% 0 0)');
    expect(labWhite).not.toBeNull();
    expect(labWhite!.r).toBeGreaterThanOrEqual(253);
    expect(labWhite!.g).toBeGreaterThanOrEqual(253);
    expect(labWhite!.b).toBeGreaterThanOrEqual(253);

    const oklabMid = parseColor('oklab(0.5 0 0 / 0.8)');
    expect(oklabMid?.a).toBeCloseTo(0.8, 2);
  });

  it('parses named colors and transparent', () => {
    expect(parseColor('rebeccapurple')).toEqual({ r: 102, g: 51, b: 153, a: 1 });
    expect(parseColor('whitesmoke')).toEqual({ r: 245, g: 245, b: 245, a: 1 });
    expect(parseColor('transparent')).toEqual({ r: 0, g: 0, b: 0, a: 0 });
  });

  it('parses color-mix() in srgb and oklch', () => {
    const midSrgb = parseColor('color-mix(in srgb, #ffffff 50%, #000000 50%)');
    expect(midSrgb).toEqual({ r: 128, g: 128, b: 128, a: 1 });

    const mixOklch = parseColor('color-mix(in oklch, #3b82f6 70%, white)');
    expect(mixOklch).not.toBeNull();
    expect(mixOklch!.b).toBeGreaterThan(mixOklch!.r);
  });
});

describe('Oklab/Oklch and transformColor', () => {
  it('round-trips sRGB <-> Oklab within 1 channel step', () => {
    const samples = [
      { r: 255, g: 255, b: 255, a: 1 },
      { r: 0, g: 0, b: 0, a: 1 },
      { r: 59, g: 130, b: 246, a: 1 },
      { r: 239, g: 68, b: 68, a: 1 },
      { r: 16, g: 185, b: 129, a: 1 },
    ];
    for (const c of samples) {
      const rt = oklabToRgba(rgbaToOklab(c));
      expect(Math.abs(rt.r - c.r)).toBeLessThanOrEqual(1);
      expect(Math.abs(rt.g - c.g)).toBeLessThanOrEqual(1);
      expect(Math.abs(rt.b - c.b)).toBeLessThanOrEqual(1);
    }
  });

  it('maps white background to dark slate instead of #000', () => {
    const bg = transformColor({ r: 255, g: 255, b: 255, a: 1 }, 'background');
    expect(bg.r).toBeGreaterThanOrEqual(4);
    expect(bg.r).toBeLessThanOrEqual(12);
    expect(bg.b).toBeGreaterThan(bg.r);
  });

  it('keeps surface elevation steps distinct', () => {
    const canvas = transformColor({ r: 255, g: 255, b: 255, a: 1 }, 'background');
    const column = transformColor({ r: 241, g: 243, b: 245, a: 1 }, 'background');
    const card = transformColor({ r: 229, g: 231, b: 235, a: 1 }, 'background');
    expect(column.b - canvas.b).toBeGreaterThanOrEqual(6);
    expect(card.b - column.b).toBeGreaterThanOrEqual(4);
  });

  it('retains tint on pastel backgrounds (#f5fffa)', () => {
    const mintBox = transformColor({ r: 245, g: 255, b: 250, a: 1 }, 'background');
    expect(mintBox.g).toBeGreaterThan(mintBox.r);
    expect(mintBox.g).toBeLessThan(60);
  });

  it('maps black text to off-white', () => {
    const text = transformColor({ r: 0, g: 0, b: 0, a: 1 }, 'text', DARK_BG_BASE);
    expect(text.r).toBeGreaterThanOrEqual(220);
    expect(text.r).toBeLessThanOrEqual(242);
    expect(text.b).toBeGreaterThanOrEqual(text.r);
    expect(contrastRatio(text, DARK_BG_BASE)).toBeGreaterThanOrEqual(13);
  });

  it('keeps hue close while lowering high chroma on text', () => {
    const vividBlue = { r: 37, g: 99, b: 235, a: 1 };
    const orig = rgbaToOklch(vividBlue);
    const darkText = transformColor(vividBlue, 'text', DARK_BG_BASE);
    const next = rgbaToOklch(darkText);

    const hueDiff = Math.min(Math.abs(orig.H - next.H), 360 - Math.abs(orig.H - next.H));
    expect(hueDiff).toBeLessThan(15);
    expect(next.C).toBeLessThan(orig.C);
    expect(contrastRatio(darkText, DARK_BG_BASE)).toBeGreaterThanOrEqual(4.5);
  });

  it('hits target contrast for text, outlines, and borders', () => {
    const lowContrastBlue = { r: 30, g: 58, b: 138, a: 1 };
    const textOut = ensureContrast(lowContrastBlue, DARK_BG_BASE, 4.5);
    expect(contrastRatio(textOut, DARK_BG_BASE)).toBeGreaterThanOrEqual(4.5);

    const lightOutline = { r: 229, g: 231, b: 235, a: 1 };
    const outlineOut = transformColor(lightOutline, 'outline', DARK_BG_BASE);
    expect(contrastRatio(outlineOut, DARK_BG_BASE)).toBeGreaterThanOrEqual(3.0);

    const borderOut = transformColor(lightOutline, 'border', DARK_BG_BASE);
    expect(borderOut.r).toBeLessThan(80);
  });

  it('computes relative luminance and formats hex/rgba', () => {
    expect(relativeLuminance({ r: 255, g: 255, b: 255, a: 1 })).toBeCloseTo(1, 3);
    expect(relativeLuminance({ r: 0, g: 0, b: 0, a: 1 })).toBeCloseTo(0, 3);
    expect(formatColor({ r: 20, g: 20, b: 23, a: 1 })).toBe('#141417');
    expect(formatColor({ r: 20, g: 20, b: 23, a: 0.5 })).toBe('rgba(20, 20, 23, 0.5)');
    expect(oklchToRgba({ L: 0.5, C: 0.4, H: 140 }).g).toBeGreaterThan(100);
  });
});

import { parseColor, rgbaToOklab } from './color';

export interface DarkDetectionResult {
  isNativeDark: boolean;
  averageLightness: number;
  reason: string;
}

export function isDarkColorSchemeValue(value: string | null | undefined): boolean {
  if (!value) return false;
  const tokens = value
    .toLowerCase()
    .trim()
    .split(/[\s,]+/)
    .filter(Boolean);
  if (tokens.length === 0) return false;
  // Strictly dark (not "light dark" where light may still be active unless OS is dark & site renders dark)
  return tokens.includes('dark') && !tokens.includes('light');
}

export function sampleLuminanceFromColors(colors: string[]): number | null {
  let sum = 0;
  let count = 0;
  for (const raw of colors) {
    const parsed = parseColor(raw);
    if (!parsed || parsed.a < 0.5) continue;
    const { L } = rgbaToOklab(parsed);
    sum += L;
    count++;
  }
  return count > 0 ? sum / count : null;
}

export function detectNativeDark(doc: Document, win: Window = window): DarkDetectionResult {
  const meta = doc.querySelector('meta[name="color-scheme"]');
  if (isDarkColorSchemeValue(meta?.getAttribute('content'))) {
    return { isNativeDark: true, averageLightness: 0.15, reason: 'meta-color-scheme' };
  }

  const htmlEl = doc.documentElement;
  const bodyEl = doc.body;
  const htmlStyle = htmlEl ? win.getComputedStyle(htmlEl) : null;
  const bodyStyle = bodyEl ? win.getComputedStyle(bodyEl) : null;

  if (
    isDarkColorSchemeValue(htmlStyle?.colorScheme) ||
    isDarkColorSchemeValue(bodyStyle?.colorScheme)
  ) {
    // Confirm the declared dark scheme isn't overridden with a light background
    const bgSample = sampleLuminanceFromColors([
      bodyStyle?.backgroundColor ?? '',
      htmlStyle?.backgroundColor ?? '',
    ]);
    if (bgSample === null || bgSample < 0.45) {
      return {
        isNativeDark: true,
        averageLightness: bgSample ?? 0.2,
        reason: 'css-color-scheme',
      };
    }
  }

  const samples: string[] = [];
  if (htmlStyle?.backgroundColor) samples.push(htmlStyle.backgroundColor);
  if (bodyStyle?.backgroundColor) samples.push(bodyStyle.backgroundColor);

  const primarySelectors = ['main', '[role="main"]', '#app', '#root', '#__next', '.app'];
  for (const sel of primarySelectors) {
    const el = doc.querySelector(sel);
    if (el) {
      const bg = win.getComputedStyle(el).backgroundColor;
      if (bg) samples.push(bg);
      break;
    }
  }

  if (typeof doc.elementFromPoint === 'function' && win.innerWidth > 0 && win.innerHeight > 0) {
    const centerEl = doc.elementFromPoint(win.innerWidth / 2, win.innerHeight / 2);
    if (centerEl) {
      const bg = win.getComputedStyle(centerEl).backgroundColor;
      if (bg) samples.push(bg);
    }
  }

  const avgL = sampleLuminanceFromColors(samples);
  if (avgL !== null && avgL < 0.35) {
    return { isNativeDark: true, averageLightness: avgL, reason: 'computed-luminance' };
  }

  return {
    isNativeDark: false,
    averageLightness: avgL ?? 1,
    reason: 'light-page',
  };
}

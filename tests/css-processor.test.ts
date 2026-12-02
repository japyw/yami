import { describe, expect, it } from 'vitest';
import { contrastRatio, parseColor } from '../src/engine/color';
import {
  resolveRelativeUrls,
  transformCssText,
  transformCssValue,
  transformInlineStyle,
} from '../src/engine/css-processor';

describe('css-processor', () => {
  it('rewrites rule colors while keeping url() intact', () => {
    const input = `
      .card {
        background: #ffffff url("https://example.com/photo.jpg") no-repeat center;
        color: #111111;
        border: 1px solid #e5e7eb;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
      }
    `;
    const out = transformCssText(input);
    expect(out).toContain('url("https://example.com/photo.jpg")');
    expect(out).not.toContain('#ffffff');
    expect(out).not.toContain('#111111');
    expect(out).toMatch(/background:#[0-9a-f]{6}\s+url\(/i);
  });

  it('rewrites gradient color stops', () => {
    const val = 'linear-gradient(135deg, #ffffff 0%, #f3f4f6 50%, rgb(200, 210, 255) 100%)';
    const out = transformCssValue(val, 'background');
    expect(out).toContain('linear-gradient(135deg,');
    expect(out).not.toContain('#ffffff');
    expect(out).not.toContain('#f3f4f6');
    expect(out).not.toContain('rgb(200, 210, 255)');
  });

  it('rewrites custom properties and RGB triplets', () => {
    const css = `:root { --bg-surface: #ffffff; --text-primary: #18181b; --border-subtle: #d4d4d8; --bs-body-bg-rgb: 255, 255, 255; --tw-bg: 248 250 252; }`;
    const out = transformCssText(css);
    const bgMatch = /--bg-surface:(#[0-9a-f]{6})/i.exec(out);
    const textMatch = /--text-primary:(#[0-9a-f]{6})/i.exec(out);
    expect(bgMatch).not.toBeNull();
    expect(textMatch).not.toBeNull();
    const bg = parseColor(bgMatch![1]!)!;
    const text = parseColor(textMatch![1]!)!;
    expect(bg.r).toBeLessThan(25);
    expect(text.r).toBeGreaterThan(200);
    expect(contrastRatio(text, bg)).toBeGreaterThanOrEqual(4.5);
    expect(out).not.toContain('255, 255, 255');
    expect(out).not.toContain('248 250 252');
  });

  it('pairs fg and bg within the same rule for contrast', () => {
    const css = `.badge { background-color: #dbeafe; color: #1e40af; }`;
    const out = transformCssText(css);
    const bgHex = /background-color:(#[0-9a-f]{6})/i.exec(out)?.[1];
    const fgHex = /(?:^|[;\s{])color:(#[0-9a-f]{6})/i.exec(out)?.[1];
    expect(bgHex).toBeTruthy();
    expect(fgHex).toBeTruthy();
    expect(contrastRatio(parseColor(fgHex!)!, parseColor(bgHex!)!)).toBeGreaterThanOrEqual(4.5);
  });

  it('handles @media and color-mix()', () => {
    const css = `
      @media (min-width: 768px) {
        .hero {
          background-color: color-mix(in oklch, white 80%, #3b82f6);
          outline-color: navy;
        }
      }
    `;
    const out = transformCssText(css);
    expect(out).toContain('@media (min-width: 768px)');
    expect(out).not.toContain('color-mix');
    expect(out).not.toContain('navy');
  });

  it('drops unchanged layout declarations', () => {
    const css = `
      .header { display: none; position: fixed; top: -100px; }
      .box { white-space: nowrap; display: flex; background-color: white; }
    `;
    const out = transformCssText(css);
    expect(out).not.toContain('.header');
    expect(out).not.toContain('display:');
    expect(out).not.toContain('white-space:');
    expect(out).toMatch(/\.box\s*\{background-color:#[0-9a-f]{6}\}/i);
  });

  it('resolves relative url() paths', () => {
    const out = resolveRelativeUrls('url("../fonts/inter.woff2")', 'https://cdn.example.com/css/app.css');
    expect(out).toBe('url("https://cdn.example.com/fonts/inter.woff2")');
  });

  it('rewrites inline style attributes', () => {
    const out = transformInlineStyle('background-color: white; color: #222; padding: 8px');
    expect(out).not.toBeNull();
    expect(out).toContain('padding:8px');
    expect(out).not.toContain('white');
    expect(out).not.toContain('#222');
  });
});

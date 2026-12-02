import { DARK_BG_BASE, formatColor, parseColor, rgbaToOklch, transformColor } from '../engine/color';

const SVG_SHAPE_SELECTOR = 'path, circle, rect, polygon, polyline, ellipse, line';
const LOGO_HINT_RE = /\b(logo|brand|wordmark|logotype|site-icon|navbar-brand|tagline)\b/i;
const WORDMARK_RE = /(wordmark|logotype|tagline)/i;

let processedSvgs = new WeakSet<SVGSVGElement>();
let processedImgs = new WeakSet<HTMLImageElement>();

function isMultiColorSvg(svg: SVGSVGElement): boolean {
  const chromaticHues: number[] = [];
  const nodes: Element[] = [svg, ...Array.from(svg.querySelectorAll(SVG_SHAPE_SELECTOR))];
  const limit = Math.min(nodes.length, 40);

  for (let i = 0; i < limit; i++) {
    const el = nodes[i]!;
    for (const attr of ['fill', 'stroke']) {
      const val = el.getAttribute(attr);
      if (!val || val === 'none' || val === 'currentColor' || val.startsWith('url(')) continue;
      const parsed = parseColor(val);
      if (!parsed || parsed.a < 0.2) continue;
      const lch = rgbaToOklch(parsed);
      if (lch.C >= 0.05) {
        const isDistinct = chromaticHues.every((h) => {
          const diff = Math.abs(h - lch.H);
          return Math.min(diff, 360 - diff) > 25;
        });
        if (isDistinct) {
          chromaticHues.push(lch.H);
          if (chromaticHues.length >= 3) return true;
        }
      }
    }
  }
  return false;
}

export function processSvg(svg: SVGSVGElement): void {
  if (processedSvgs.has(svg)) return;
  processedSvgs.add(svg);

  if (isMultiColorSvg(svg)) return;

  const nodes: Element[] = [svg, ...Array.from(svg.querySelectorAll(SVG_SHAPE_SELECTOR))];
  for (const el of nodes) {
    for (const attr of ['fill', 'stroke'] as const) {
      const val = el.getAttribute(attr);
      if (!val || val === 'none' || val === 'currentColor' || val.startsWith('url(')) continue;
      const parsed = parseColor(val);
      if (!parsed || parsed.a < 0.15) continue;
      const { L } = rgbaToOklch(parsed);
      if (L < 0.55) {
        const origKey = `data-yami-orig-${attr}`;
        if (!el.hasAttribute(origKey)) {
          el.setAttribute(origKey, val);
        }
        const transformed = formatColor(transformColor(parsed, 'svg', DARK_BG_BASE));
        el.setAttribute(attr, transformed);
      }
    }
  }
}

function looksLikeLogo(img: HTMLImageElement): boolean {
  const src = img.currentSrc || img.src || '';
  const isSvgOrPng = /\.(svg|png)(\?|$|#)/i.test(src) || src.startsWith('data:image/svg');
  if (!isSvgOrPng) return false;

  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (w > 420 || h > 200 || (w === 0 && h === 0)) return false;

  const meta = `${img.className} ${img.alt} ${img.id} ${src}`;
  return LOGO_HINT_RE.test(meta) || src.endsWith('.svg');
}

type LogoSample = 'monochrome-dark' | 'dark-color' | 'normal' | null;

function sampleTransparentLogo(img: HTMLImageElement): LogoSample {
  try {
    const canvas = document.createElement('canvas');
    const size = 24;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, size, size);
    const data = ctx.getImageData(0, 0, size, size).data;

    let opaque = 0;
    let transparent = 0;
    let darkOpaque = 0;
    let colorfulOpaque = 0;

    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3]!;
      if (a < 30) {
        transparent++;
      } else if (a > 128) {
        opaque++;
        const r = data[i]!;
        const g = data[i + 1]!;
        const b = data[i + 2]!;
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        if (lum < 75) darkOpaque++;
        if (Math.max(r, g, b) - Math.min(r, g, b) > 35) colorfulOpaque++;
      }
    }

    if (transparent < 10 || opaque < 6) return 'normal';
    if (darkOpaque / opaque > 0.7) {
      return colorfulOpaque / opaque < 0.2 ? 'monochrome-dark' : 'dark-color';
    }
    return 'normal';
  } catch {
    return null; // Cross-origin tainted canvas
  }
}

export function processImage(img: HTMLImageElement): void {
  if (processedImgs.has(img)) return;
  if (!looksLikeLogo(img)) return;

  if (!img.complete) {
    img.addEventListener('load', () => processImage(img), { once: true });
    return;
  }

  processedImgs.add(img);
  const sampled = sampleTransparentLogo(img);
  const meta = `${img.className} ${img.alt} ${img.id} ${img.currentSrc || img.src || ''}`;

  const isCrossOriginWordmark = sampled === null && WORDMARK_RE.test(meta);
  const isCrossOriginSvgLogo =
    sampled === null && /\.svg(\?|$|#)/i.test(img.currentSrc || img.src || '');

  let filterToAppend: string | null = null;
  if (sampled === 'monochrome-dark' || isCrossOriginWordmark) {
    filterToAppend = 'invert(1) hue-rotate(180deg) brightness(0.92)';
  } else if (sampled === 'dark-color') {
    filterToAppend = 'drop-shadow(0 0 1px rgba(255,255,255,0.45)) brightness(1.3)';
  } else if (isCrossOriginSvgLogo) {
    filterToAppend = 'drop-shadow(0 0 1px rgba(255,255,255,0.3))';
  }

  if (filterToAppend) {
    if (!img.hasAttribute('data-yami-orig-filter')) {
      img.setAttribute('data-yami-orig-filter', img.style.filter || '');
    }
    const base = img.style.filter && img.style.filter !== 'none' ? `${img.style.filter} ` : '';
    img.style.filter = `${base}${filterToAppend}`;
  }
}

export function restoreMedia(root: Document | ShadowRoot): void {
  processedSvgs = new WeakSet<SVGSVGElement>();
  processedImgs = new WeakSet<HTMLImageElement>();

  for (const attr of ['fill', 'stroke'] as const) {
    const origKey = `data-yami-orig-${attr}`;
    root.querySelectorAll(`[${origKey}]`).forEach((el) => {
      const orig = el.getAttribute(origKey);
      if (orig !== null) el.setAttribute(attr, orig);
      el.removeAttribute(origKey);
    });
  }

  root.querySelectorAll<HTMLImageElement>('img[data-yami-orig-filter]').forEach((img) => {
    img.style.filter = img.getAttribute('data-yami-orig-filter') ?? '';
    img.removeAttribute('data-yami-orig-filter');
  });
}

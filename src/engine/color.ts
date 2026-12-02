export interface RGBA {
  r: number; // 0..255
  g: number; // 0..255
  b: number; // 0..255
  a: number; // 0..1
}

export interface Oklab {
  L: number; // 0..1
  a: number;
  b: number;
}

export interface Oklch {
  L: number; // 0..1
  C: number; // >= 0
  H: number; // 0..360
}

export type ColorRole = 'background' | 'text' | 'border' | 'outline' | 'shadow' | 'svg' | 'gradient';

export const DARK_BG_BASE: RGBA = { r: 7, g: 8, b: 11, a: 1 }; // #07080b
export const DARK_SURFACE_REF: RGBA = { r: 16, g: 19, b: 26, a: 1 }; // #10131a
const COOL_SLATE_HUE = 258;

const NAMED_COLORS: Record<string, string> = {
  aliceblue: 'f0f8ff', antiquewhite: 'faebd7', aqua: '00ffff', aquamarine: '7fffd4',
  azure: 'f0ffff', beige: 'f5f5dc', bisque: 'ffe4c4', black: '000000',
  blanchedalmond: 'ffebcd', blue: '0000ff', blueviolet: '8a2be2', brown: 'a52a2a',
  burlywood: 'deb887', cadetblue: '5f9ea0', chartreuse: '7fff00', chocolate: 'd2691e',
  coral: 'ff7f50', cornflowerblue: '6495ed', cornsilk: 'fff8dc', crimson: 'dc143c',
  cyan: '00ffff', darkblue: '00008b', darkcyan: '008b8b', darkgoldenrod: 'b8860b',
  darkgray: 'a9a9a9', darkgreen: '006400', darkgrey: 'a9a9a9', darkkhaki: 'bdb76b',
  darkmagenta: '8b008b', darkolivegreen: '556b2f', darkorange: 'ff8c00', darkorchid: '9932cc',
  darkred: '8b0000', darksalmon: 'e9967a', darkseagreen: '8fbc8f', darkslateblue: '483d8b',
  darkslategray: '2f4f4f', darkslategrey: '2f4f4f', darkturquoise: '00ced1', darkviolet: '9400d3',
  deeppink: 'ff1493', deepskyblue: '00bfff', dimgray: '696969', dimgrey: '696969',
  dodgerblue: '1e90ff', firebrick: 'b22222', floralwhite: 'fffaf0', forestgreen: '228b22',
  fuchsia: 'ff00ff', gainsboro: 'dcdcdc', ghostwhite: 'f8f8ff', gold: 'ffd700',
  goldenrod: 'daa520', gray: '808080', green: '008000', greenyellow: 'adff2f',
  grey: '808080', honeydew: 'f0fff0', hotpink: 'ff69b4', indianred: 'cd5c5c',
  indigo: '4b0082', ivory: 'fffff0', khaki: 'f0e68c', lavender: 'e6e6fa',
  lavenderblush: 'fff0f5', lawngreen: '7cfc00', lemonchiffon: 'fffacd', lightblue: 'add8e6',
  lightcoral: 'f08080', lightcyan: 'e0ffff', lightgoldenrodyellow: 'fafad2', lightgray: 'd3d3d3',
  lightgreen: '90ee90', lightgrey: 'd3d3d3', lightpink: 'ffb6c1', lightsalmon: 'ffa07a',
  lightseagreen: '20b2aa', lightskyblue: '87cefa', lightslategray: '778899', lightslategrey: '778899',
  lightsteelblue: 'b0c4de', lightyellow: 'ffffe0', lime: '00ff00', limegreen: '32cd32',
  linen: 'faf0e6', magenta: 'ff00ff', maroon: '800000', mediumaquamarine: '66cdaa',
  mediumblue: '0000cd', mediumorchid: 'ba55d3', mediumpurple: '9370db', mediumseagreen: '3cb371',
  mediumslateblue: '7b68ee', mediumspringgreen: '00fa9a', mediumturquoise: '48d1cc', mediumvioletred: 'c71585',
  midnightblue: '191970', mintcream: 'f5fffa', mistyrose: 'ffe4e1', moccasin: 'ffe4b5',
  navajowhite: 'ffdead', navy: '000080', oldlace: 'fdf5e6', olive: '808000',
  olivedrab: '6b8e23', orange: 'ffa500', orangered: 'ff4500', orchid: 'da70d6',
  palegoldenrod: 'eee8aa', palegreen: '98fb98', paleturquoise: 'afeeee', palevioletred: 'db7093',
  papayawhip: 'ffefd5', peachpuff: 'ffdab9', peru: 'cd853f', pink: 'ffc0cb',
  plum: 'dda0dd', powderblue: 'b0e0e6', purple: '800080', rebeccapurple: '663399',
  red: 'ff0000', rosybrown: 'bc8f8f', royalblue: '4169e1', saddlebrown: '8b4513',
  salmon: 'fa8072', sandybrown: 'f4a460', seagreen: '2e8b57', seashell: 'fff5ee',
  sienna: 'a0522d', silver: 'c0c0c0', skyblue: '87ceeb', slateblue: '6a5acd',
  slategray: '708090', slategrey: '708090', snow: 'fffafa', springgreen: '00ff7f',
  steelblue: '4682b4', tan: 'd2b48c', teal: '008080', thistle: 'd8bfd8',
  tomato: 'ff6347', turquoise: '40e0d0', violet: 'ee82ee', wheat: 'f5deb3',
  white: 'ffffff', whitesmoke: 'f5f5f5', yellow: 'ffff00', yellowgreen: '9acd32',
};

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

export function srgbToLinear(c255: number): number {
  const c = c255 / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function linearToSrgb(lin: number): number {
  const c = clamp(lin, 0, 1);
  const s = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  return Math.round(clamp(s * 255, 0, 255));
}

// Björn Ottosson Oklab forward transform (sRGB -> Oklab)
export function rgbaToOklab(c: RGBA): Oklab {
  const r = srgbToLinear(c.r);
  const g = srgbToLinear(c.g);
  const b = srgbToLinear(c.b);

  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

function oklabToLinearRgb(lab: Oklab): [number, number, number] {
  const l_ = lab.L + 0.3963377774 * lab.a + 0.2158037573 * lab.b;
  const m_ = lab.L - 0.1055613458 * lab.a - 0.0638541728 * lab.b;
  const s_ = lab.L - 0.0894841775 * lab.a - 1.291485548 * lab.b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  return [
    +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

export function oklabToRgba(lab: Oklab, alpha = 1): RGBA {
  const [r, g, b] = oklabToLinearRgb(lab);
  return {
    r: linearToSrgb(r),
    g: linearToSrgb(g),
    b: linearToSrgb(b),
    a: clamp(alpha, 0, 1),
  };
}

export function oklabToOklch(lab: Oklab): Oklch {
  const C = Math.hypot(lab.a, lab.b);
  let H = C < 1e-6 ? 0 : (Math.atan2(lab.b, lab.a) * 180) / Math.PI;
  if (H < 0) H += 360;
  return { L: lab.L, C, H };
}

export function oklchToOklab(lch: Oklch): Oklab {
  const rad = (lch.H * Math.PI) / 180;
  return {
    L: lch.L,
    a: lch.C * Math.cos(rad),
    b: lch.C * Math.sin(rad),
  };
}

export function rgbaToOklch(c: RGBA): Oklch {
  return oklabToOklch(rgbaToOklab(c));
}

function inSrgbGamut(rgb: [number, number, number]): boolean {
  const eps = 1e-4;
  return (
    rgb[0] >= -eps && rgb[0] <= 1 + eps &&
    rgb[1] >= -eps && rgb[1] <= 1 + eps &&
    rgb[2] >= -eps && rgb[2] <= 1 + eps
  );
}

// Gamut-mapped Oklch -> sRGB via binary search on chroma (preserves L and H)
export function oklchToRgba(lch: Oklch, alpha = 1): RGBA {
  const L = clamp(lch.L, 0, 1);
  if (L <= 0) return { r: 0, g: 0, b: 0, a: clamp(alpha, 0, 1) };
  if (L >= 1) return { r: 255, g: 255, b: 255, a: clamp(alpha, 0, 1) };

  const raw = oklabToLinearRgb(oklchToOklab({ L, C: Math.max(0, lch.C), H: lch.H }));
  if (inSrgbGamut(raw)) {
    return {
      r: linearToSrgb(raw[0]),
      g: linearToSrgb(raw[1]),
      b: linearToSrgb(raw[2]),
      a: clamp(alpha, 0, 1),
    };
  }

  let lo = 0;
  let hi = Math.max(0, lch.C);
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) * 0.5;
    const candidate = oklabToLinearRgb(oklchToOklab({ L, C: mid, H: lch.H }));
    if (inSrgbGamut(candidate)) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  const mapped = oklabToLinearRgb(oklchToOklab({ L, C: lo, H: lch.H }));
  return {
    r: linearToSrgb(mapped[0]),
    g: linearToSrgb(mapped[1]),
    b: linearToSrgb(mapped[2]),
    a: clamp(alpha, 0, 1),
  };
}

// CIE Lab (D50) -> XYZ (D50) -> Bradford D65 -> linear sRGB
function cieLabToRgba(L: number, a: number, b: number, alpha = 1): RGBA {
  const fy = (L + 16) / 116;
  const fx = a / 500 + fy;
  const fz = fy - b / 200;

  const e = 216 / 24389;
  const k = 24389 / 27;

  const xr = fx * fx * fx > e ? fx * fx * fx : (116 * fx - 16) / k;
  const yr = L > k * e ? Math.pow((L + 16) / 116, 3) : L / k;
  const zr = fz * fz * fz > e ? fz * fz * fz : (116 * fz - 16) / k;

  const X50 = xr * 0.96422;
  const Y50 = yr * 1.0;
  const Z50 = zr * 0.82521;

  const X65 = 0.9555766 * X50 - 0.0230393 * Y50 + 0.0631636 * Z50;
  const Y65 = -0.0282895 * X50 + 1.0099416 * Y50 + 0.0210077 * Z50;
  const Z65 = 0.0122982 * X50 - 0.020483 * Y50 + 1.3299098 * Z50;

  const r = 3.2404542 * X65 - 1.5371385 * Y65 - 0.4985314 * Z65;
  const g = -0.969266 * X65 + 1.8760108 * Y65 + 0.041556 * Z65;
  const bl = 0.0556434 * X65 - 0.2040259 * Y65 + 1.0572252 * Z65;

  return {
    r: linearToSrgb(r),
    g: linearToSrgb(g),
    b: linearToSrgb(bl),
    a: clamp(alpha, 0, 1),
  };
}

function hslToRgba(h: number, s: number, l: number, a: number): RGBA {
  const hue = ((h % 360) + 360) % 360;
  const sat = clamp(s, 0, 1);
  const lig = clamp(l, 0, 1);
  const c = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lig - c / 2;

  let r = 0, g = 0, b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  return {
    r: Math.round((r + m) * 255),
    g: Math.round((g + m) * 255),
    b: Math.round((b + m) * 255),
    a: clamp(a, 0, 1),
  };
}

function parseAngle(token: string): number | null {
  if (token === 'none') return 0;
  const m = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(deg|rad|grad|turn)?$/i.exec(token);
  if (!m) return null;
  const val = parseFloat(m[1]!);
  const unit = (m[2] ?? 'deg').toLowerCase();
  if (unit === 'rad') return (val * 180) / Math.PI;
  if (unit === 'grad') return val * 0.9;
  if (unit === 'turn') return val * 360;
  return val;
}

function parseAlpha(token: string | undefined): number {
  if (!token || token === 'none') return 1;
  if (token.endsWith('%')) return clamp(parseFloat(token) / 100, 0, 1);
  const v = parseFloat(token);
  return Number.isNaN(v) ? 1 : clamp(v, 0, 1);
}

function parseNumOrPct(token: string, pctScale: number): number | null {
  if (token === 'none') return 0;
  if (token.endsWith('%')) {
    const v = parseFloat(token);
    return Number.isNaN(v) ? null : (v / 100) * pctScale;
  }
  const v = parseFloat(token);
  return Number.isNaN(v) ? null : v;
}

function splitTopLevelCommas(str: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === ',' && depth === 0) {
      parts.push(str.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(str.slice(start).trim());
  return parts;
}

function parseHex(hex: string): RGBA | null {
  const h = hex.slice(1);
  if (h.length === 3 || h.length === 4) {
    const r = parseInt(h[0]! + h[0]!, 16);
    const g = parseInt(h[1]! + h[1]!, 16);
    const b = parseInt(h[2]! + h[2]!, 16);
    const a = h.length === 4 ? parseInt(h[3]! + h[3]!, 16) / 255 : 1;
    return Number.isNaN(r + g + b + a) ? null : { r, g, b, a };
  }
  if (h.length === 6 || h.length === 8) {
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
    return Number.isNaN(r + g + b + a) ? null : { r, g, b, a };
  }
  return null;
}

function splitFuncArgs(body: string): { comps: string[]; alpha?: string } {
  const slashIdx = body.indexOf('/');
  if (slashIdx !== -1) {
    const left = body.slice(0, slashIdx).trim();
    const right = body.slice(slashIdx + 1).trim();
    return { comps: left.split(/[\s,]+/).filter(Boolean), alpha: right };
  }
  const tokens = body.split(/[\s,]+/).filter(Boolean);
  if (tokens.length === 4) {
    return { comps: tokens.slice(0, 3), alpha: tokens[3] };
  }
  return { comps: tokens };
}

function parseColorMix(body: string): RGBA | null {
  const parts = splitTopLevelCommas(body);
  if (parts.length !== 3) return null;

  const spaceMatch = /^in\s+([a-z0-9-]+)/i.exec(parts[0]!);
  if (!spaceMatch) return null;
  const space = spaceMatch[1]!.toLowerCase();

  const parseMixSide = (side: string): { color: RGBA; pct: number | null } | null => {
    const m = /^(.+?)\s+([+-]?(?:\d+\.?\d*|\.\d+)%)$/.exec(side);
    if (m) {
      const c = parseColor(m[1]!.trim());
      return c ? { color: c, pct: parseFloat(m[2]!) } : null;
    }
    const mFront = /^([+-]?(?:\d+\.?\d*|\.\d+)%)\s+(.+)$/.exec(side);
    if (mFront) {
      const c = parseColor(mFront[2]!.trim());
      return c ? { color: c, pct: parseFloat(mFront[1]!) } : null;
    }
    const c = parseColor(side);
    return c ? { color: c, pct: null } : null;
  };

  const s1 = parseMixSide(parts[1]!);
  const s2 = parseMixSide(parts[2]!);
  if (!s1 || !s2) return null;

  let p1 = s1.pct;
  let p2 = s2.pct;
  if (p1 === null && p2 === null) {
    p1 = 50;
    p2 = 50;
  } else if (p1 === null && p2 !== null) {
    p1 = 100 - p2;
  } else if (p1 !== null && p2 === null) {
    p2 = 100 - p1;
  }
  const sum = (p1 ?? 50) + (p2 ?? 50);
  if (sum <= 0) return { r: 0, g: 0, b: 0, a: 0 };

  const alphaMultiplier = sum < 100 ? sum / 100 : 1;
  const w1 = (p1 ?? 50) / sum;
  const w2 = (p2 ?? 50) / sum;

  const a1 = s1.color.a;
  const a2 = s2.color.a;
  const outA = clamp((w1 * a1 + w2 * a2) * alphaMultiplier, 0, 1);

  if (space === 'oklab' || space === 'oklch') {
    const l1 = rgbaToOklab(s1.color);
    const l2 = rgbaToOklab(s2.color);
    if (space === 'oklch') {
      const c1 = oklabToOklch(l1);
      const c2 = oklabToOklch(l2);
      let dH = c2.H - c1.H;
      if (dH > 180) dH -= 360;
      if (dH < -180) dH += 360;
      const H = (c1.H + dH * w2 + 360) % 360;
      return oklchToRgba(
        { L: c1.L * w1 + c2.L * w2, C: c1.C * w1 + c2.C * w2, H },
        outA
      );
    }
    return oklabToRgba(
      { L: l1.L * w1 + l2.L * w2, a: l1.a * w1 + l2.a * w2, b: l1.b * w1 + l2.b * w2 },
      outA
    );
  }

  const pmA = w1 * a1 + w2 * a2;
  if (pmA <= 0) return { r: 0, g: 0, b: 0, a: 0 };
  return {
    r: Math.round(clamp((s1.color.r * a1 * w1 + s2.color.r * a2 * w2) / pmA, 0, 255)),
    g: Math.round(clamp((s1.color.g * a1 * w1 + s2.color.g * a2 * w2) / pmA, 0, 255)),
    b: Math.round(clamp((s1.color.b * a1 * w1 + s2.color.b * a2 * w2) / pmA, 0, 255)),
    a: outA,
  };
}

export function parseColor(input: string): RGBA | null {
  const s = input.trim().toLowerCase();
  if (!s) return null;
  if (s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };

  if (s[0] === '#') return parseHex(s);

  const named = NAMED_COLORS[s];
  if (named) return parseHex('#' + named);

  const openIdx = s.indexOf('(');
  if (openIdx === -1 || !s.endsWith(')')) return null;

  const fn = s.slice(0, openIdx).trim();
  const body = s.slice(openIdx + 1, -1).trim();

  if (fn === 'color-mix') {
    return parseColorMix(body);
  }

  const { comps, alpha } = splitFuncArgs(body);
  if (comps.length !== 3) return null;
  const a = parseAlpha(alpha);

  if (fn === 'rgb' || fn === 'rgba') {
    const r = parseNumOrPct(comps[0]!, 255);
    const g = parseNumOrPct(comps[1]!, 255);
    const b = parseNumOrPct(comps[2]!, 255);
    if (r === null || g === null || b === null) return null;
    return { r: Math.round(clamp(r, 0, 255)), g: Math.round(clamp(g, 0, 255)), b: Math.round(clamp(b, 0, 255)), a };
  }

  if (fn === 'hsl' || fn === 'hsla') {
    const h = parseAngle(comps[0]!);
    const sat = parseNumOrPct(comps[1]!, 1);
    const lig = parseNumOrPct(comps[2]!, 1);
    if (h === null || sat === null || lig === null) return null;
    return hslToRgba(h, comps[1]!.endsWith('%') ? sat : sat / 100, comps[2]!.endsWith('%') ? lig : lig / 100, a);
  }

  if (fn === 'oklch') {
    const L = parseNumOrPct(comps[0]!, 1);
    const C = parseNumOrPct(comps[1]!, 0.4);
    const H = parseAngle(comps[2]!);
    if (L === null || C === null || H === null) return null;
    return oklchToRgba({ L, C: Math.max(0, C), H: ((H % 360) + 360) % 360 }, a);
  }

  if (fn === 'oklab') {
    const L = parseNumOrPct(comps[0]!, 1);
    const ca = parseNumOrPct(comps[1]!, 0.4);
    const cb = parseNumOrPct(comps[2]!, 0.4);
    if (L === null || ca === null || cb === null) return null;
    return oklabToRgba({ L, a: ca, b: cb }, a);
  }

  if (fn === 'lab') {
    const L = parseNumOrPct(comps[0]!, 100);
    const ca = parseNumOrPct(comps[1]!, 125);
    const cb = parseNumOrPct(comps[2]!, 125);
    if (L === null || ca === null || cb === null) return null;
    return cieLabToRgba(L, ca, cb, a);
  }

  return null;
}

export function formatColor(c: RGBA): string {
  const r = Math.round(clamp(c.r, 0, 255));
  const g = Math.round(clamp(c.g, 0, 255));
  const b = Math.round(clamp(c.b, 0, 255));
  if (c.a >= 0.995) {
    return (
      '#' +
      r.toString(16).padStart(2, '0') +
      g.toString(16).padStart(2, '0') +
      b.toString(16).padStart(2, '0')
    );
  }
  if (c.a <= 0.004) return 'transparent';
  const a = Math.round(c.a * 1000) / 1000;
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

export function relativeLuminance(c: RGBA): number {
  return 0.2126 * srgbToLinear(c.r) + 0.7152 * srgbToLinear(c.g) + 0.0722 * srgbToLinear(c.b);
}

export function contrastRatio(c1: RGBA, c2: RGBA): number {
  const l1 = relativeLuminance(c1);
  const l2 = relativeLuminance(c2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

// Adjust Oklch lightness to meet WCAG contrast while preserving hue
export function ensureContrast(fg: RGBA, bg: RGBA, minRatio = 4.5): RGBA {
  if (contrastRatio(fg, bg) >= minRatio) return fg;

  const lch = rgbaToOklch(fg);
  const bgLum = relativeLuminance(bg);
  const goLighter = bgLum < 0.35;

  let lo = goLighter ? lch.L : 0.08;
  let hi = goLighter ? 0.97 : lch.L;
  let best = oklchToRgba({ L: goLighter ? 0.95 : 0.1, C: Math.min(lch.C, 0.05), H: lch.H }, fg.a);

  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) * 0.5;
    const candidate = oklchToRgba({ L: mid, C: lch.C, H: lch.H }, fg.a);
    if (contrastRatio(candidate, bg) >= minRatio) {
      best = candidate;
      if (goLighter) hi = mid;
      else lo = mid;
    } else {
      if (goLighter) lo = mid;
      else hi = mid;
    }
  }

  if (contrastRatio(best, bg) < minRatio) {
    best = oklchToRgba({ L: goLighter ? 0.95 : 0.12, C: 0.008, H: COOL_SLATE_HUE }, fg.a);
  }
  return best;
}

// Steer neutrals and warm-gray tints toward cool slate; enrich subtle pastel hues
function coolShiftHueAndChroma(
  H: number,
  C: number,
  coolChroma: number,
  maxChroma: number,
  boostPastel = false
): { H: number; C: number } {
  if (C < 0.008) {
    return { H: COOL_SLATE_HUE, C: coolChroma };
  }
  if (H >= 40 && H <= 95 && C < 0.025) {
    return { H: COOL_SLATE_HUE, C: coolChroma * 1.1 };
  }
  if (boostPastel && C < 0.045) {
    return { H, C: Math.min(0.068, C * 2.1) };
  }
  const nextC = C > maxChroma ? maxChroma + (C - maxChroma) * 0.58 : C * 0.92;
  return { H, C: nextC };
}

export function transformColor(
  c: RGBA,
  role: ColorRole,
  referenceBg?: RGBA,
  minContrast?: number
): RGBA {
  if (c.a <= 0.004) return c;

  const lch = rgbaToOklch(c);
  const isNeutral = lch.C < 0.008 || (lch.H >= 40 && lch.H <= 95 && lch.C < 0.025);

  if (role === 'shadow') {
    const newL = Math.min(lch.L * 0.16, 0.07);
    return oklchToRgba(
      { L: newL, C: 0.005, H: COOL_SLATE_HUE },
      clamp(Math.max(c.a, 0.5), 0, 0.88)
    );
  }

  if (role === 'background' || role === 'gradient') {
    const isGrad = role === 'gradient';
    const isBrandColor = !isNeutral && lch.C >= 0.06 && lch.L >= 0.35 && lch.L <= 0.80;
    let newL: number;
    if (lch.L >= 0.985) {
      // Pure white -> #07080b (L ~ 0.132)
      newL = 0.132 + (1 - lch.L) * 1.6;
    } else if (lch.L >= 0.85) {
      // Light surfaces -> stepped dark elevations
      const t = (1 - lch.L) / 0.15;
      newL = 0.132 + Math.pow(t, 0.72) * (isGrad ? 0.145 : 0.105);
    } else if (isBrandColor) {
      // Keep saturated brand surfaces distinguishable from neutral chrome
      const t = (lch.L - 0.35) / 0.45;
      newL = 0.32 + t * (isGrad ? 0.18 : 0.14);
    } else if (lch.L >= 0.55) {
      const t = (0.85 - lch.L) / 0.3;
      newL = (isGrad ? 0.277 : 0.237) + t * (isGrad ? 0.08 : 0.048);
    } else if (lch.L >= 0.3) {
      newL = 0.20 + (0.55 - lch.L) * (isGrad ? 0.30 : 0.18);
    } else {
      // Avoid crushing near-black surfaces into pure #000
      newL = lch.L < 0.13 ? 0.125 + lch.L * 0.1 : lch.L * 0.92;
    }

    const { H, C } = coolShiftHueAndChroma(
      lch.H,
      lch.C,
      isNeutral ? 0.008 : 0.012,
      isBrandColor ? 0.15 : isGrad ? 0.125 : 0.105,
      !isNeutral && lch.L > 0.82
    );
    return oklchToRgba({ L: newL, C, H }, c.a);
  }

  const refBg = referenceBg ?? DARK_SURFACE_REF;

  if (role === 'border' || role === 'outline') {
    let newL: number;
    if (lch.L > 0.7) {
      newL = 0.24 + (1 - lch.L) * 0.22;
    } else if (lch.L < 0.35) {
      newL = 0.34 + (0.35 - lch.L) * 0.18;
    } else {
      newL = 0.32;
    }
    const { H, C } = coolShiftHueAndChroma(lch.H, lch.C, 0.014, 0.11, !isNeutral);
    const base = oklchToRgba({ L: newL, C, H }, c.a);
    const ratio = minContrast ?? (role === 'outline' ? 3.0 : 1.65);
    return ensureContrast(base, refBg, ratio);
  }

  // 'text' and 'svg'
  let newL: number;
  let newH = lch.H;
  let newC = lch.C;

  if (isNeutral) {
    newH = COOL_SLATE_HUE;
    newC = 0.008;
    if (lch.L <= 0.45) {
      newL = 0.935 - lch.L * 0.36;
    } else if (lch.L >= 0.88) {
      newL = 0.935;
    } else {
      newL = 0.76 + (0.88 - lch.L) * 0.22;
    }
  } else {
    newH = lch.H;
    newC = lch.C > 0.175 ? 0.175 + (lch.C - 0.175) * 0.55 : Math.min(0.175, lch.C * 1.08);
    newL = lch.L < 0.74 ? 0.76 + (0.74 - lch.L) * 0.16 : Math.min(0.91, lch.L);
  }

  const transformed = oklchToRgba({ L: newL, C: newC, H: newH }, c.a);
  const targetContrast = minContrast ?? (isNeutral ? 5.0 : 4.5);
  return ensureContrast(transformed, refBg, targetContrast);
}

export function isNamedColor(token: string): boolean {
  const lower = token.toLowerCase();
  return lower === 'transparent' || Object.hasOwn(NAMED_COLORS, lower);
}

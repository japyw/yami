import {
  DARK_BG_BASE,
  DARK_SURFACE_REF,
  formatColor,
  isNamedColor,
  parseColor,
  rgbaToOklab,
  transformColor,
  type ColorRole,
  type RGBA,
} from './color';

const BG_PROPS = new Set(['background', 'background-color', 'background-image']);
const TEXT_PROPS = new Set([
  'color',
  'caret-color',
  'text-decoration-color',
  'column-rule-color',
]);
const BORDER_PROPS = new Set([
  'border',
  'border-top',
  'border-right',
  'border-bottom',
  'border-left',
  'border-color',
  'border-top-color',
  'border-right-color',
  'border-bottom-color',
  'border-left-color',
  'border-inline',
  'border-inline-color',
  'border-block',
  'border-block-color',
]);
const OUTLINE_PROPS = new Set(['outline', 'outline-color', 'accent-color']);
const SHADOW_PROPS = new Set(['box-shadow', 'text-shadow']);
const SVG_PROPS = new Set(['fill', 'stroke', 'stop-color', 'flood-color']);

const COLOR_FUNCS = new Set([
  'rgb',
  'rgba',
  'hsl',
  'hsla',
  'oklch',
  'oklab',
  'lab',
  'color-mix',
]);

const GRADIENT_FUNCS = new Set([
  'linear-gradient',
  'radial-gradient',
  'conic-gradient',
  'repeating-linear-gradient',
  'repeating-radial-gradient',
  'repeating-conic-gradient',
]);

const MAX_CACHE_SIZE = 4096;
const colorCache = new Map<string, string>();

function cachedTransform(raw: string, role: ColorRole, refBg: RGBA): string {
  const key = `${role}|${refBg.r},${refBg.g},${refBg.b}|${raw}`;
  const hit = colorCache.get(key);
  if (hit !== undefined) return hit;

  const parsed = parseColor(raw);
  if (!parsed) return raw;
  const out = formatColor(transformColor(parsed, role, refBg));
  if (colorCache.size >= MAX_CACHE_SIZE) colorCache.clear();
  colorCache.set(key, out);
  return out;
}

function findMatchingParen(str: string, openIdx: number): number {
  let depth = 0;
  let quote: string | null = null;
  for (let i = openIdx; i < str.length; i++) {
    const ch = str[i]!;
    if (quote) {
      if (ch === '\\') {
        i++;
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '(') {
      depth++;
    } else if (ch === ')') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function isIdentChar(ch: string | undefined): boolean {
  if (!ch) return false;
  const c = ch.charCodeAt(0);
  return (
    (c >= 48 && c <= 57) || // 0-9
    (c >= 65 && c <= 90) || // A-Z
    (c >= 97 && c <= 122) || // a-z
    c === 45 || // -
    c === 95 // _
  );
}

const RGB_TRIPLET_RE = /^\s*(\d{1,3})\s*(,)?\s*(\d{1,3})\s*(?:,)?\s*(\d{1,3})\s*$/;

function transformRgbTriplet(value: string, role: ColorRole, refBg: RGBA): string | null {
  const m = RGB_TRIPLET_RE.exec(value);
  if (!m) return null;
  const r = Number(m[1]);
  const g = Number(m[3]);
  const b = Number(m[4]);
  if (r > 255 || g > 255 || b > 255) return null;
  const sep = m[2] ? ', ' : ' ';
  const out = transformColor({ r, g, b, a: 1 }, role, refBg);
  return `${out.r}${sep}${out.g}${sep}${out.b}`;
}

export function inferCustomPropRole(propName: string, value: string): ColorRole {
  const name = propName.toLowerCase();
  if (
    /(?:bg|background|surface|canvas|card|panel|paper|header|nav|footer|modal|backdrop|fill-bg|sidebar|column|table|row|tile|input|field|popover|dropdown|tooltip|white)/.test(
      name
    )
  ) {
    return 'background';
  }
  if (
    /(?:text|fg|foreground|ink|font|heading|title|link|label|muted|caption|placeholder|body-color|black)/.test(
      name
    )
  ) {
    return 'text';
  }
  if (/(?:border|divider|outline|ring|stroke|separator|line)/.test(name)) {
    return 'border';
  }
  if (/shadow/.test(name)) {
    return 'shadow';
  }
  const triplet = RGB_TRIPLET_RE.exec(value);
  const parsed = triplet
    ? { r: Number(triplet[1]), g: Number(triplet[3]), b: Number(triplet[4]), a: 1 }
    : parseColor(value.trim());
  if (parsed && parsed.r <= 255 && parsed.g <= 255 && parsed.b <= 255) {
    const { L } = rgbaToOklab(parsed);
    if (L >= 0.72) return 'background';
    if (L <= 0.52) return 'text';
  }
  return 'text';
}

export function getPropertyRole(prop: string, value: string): ColorRole | null {
  const p = prop.trim().toLowerCase();
  if (p.startsWith('--')) return inferCustomPropRole(p, value);
  if (BG_PROPS.has(p)) return 'background';
  if (TEXT_PROPS.has(p)) return 'text';
  if (BORDER_PROPS.has(p)) return 'border';
  if (OUTLINE_PROPS.has(p)) return 'outline';
  if (SHADOW_PROPS.has(p)) return 'shadow';
  if (SVG_PROPS.has(p)) return 'svg';
  return null;
}

export function resolveRelativeUrls(value: string, baseUrl?: string): string {
  if (!baseUrl || !value.includes('url(')) return value;
  return value.replace(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi, (full, quote: string, rawUrl: string) => {
    const trimmed = rawUrl.trim();
    if (
      !trimmed ||
      trimmed.startsWith('data:') ||
      trimmed.startsWith('blob:') ||
      trimmed.startsWith('http://') ||
      trimmed.startsWith('https://') ||
      trimmed.startsWith('//') ||
      trimmed.startsWith('#')
    ) {
      return full;
    }
    try {
      const abs = new URL(trimmed, baseUrl).href;
      return `url(${quote}${abs}${quote})`;
    } catch {
      return full;
    }
  });
}

export function transformCssValue(
  value: string,
  role: ColorRole,
  refBg: RGBA = DARK_BG_BASE
): string {
  let out = '';
  let i = 0;
  const len = value.length;

  while (i < len) {
    const ch = value[i]!;

    if (ch === '"' || ch === "'") {
      const quote = ch;
      let j = i + 1;
      while (j < len) {
        if (value[j] === '\\') j += 2;
        else if (value[j] === quote) {
          j++;
          break;
        } else j++;
      }
      out += value.slice(i, j);
      i = j;
      continue;
    }

    if (ch === '#') {
      let j = i + 1;
      while (j < len && /[0-9a-fA-F]/.test(value[j]!)) j++;
      const hex = value.slice(i, j);
      const hLen = hex.length - 1;
      if ((hLen === 3 || hLen === 4 || hLen === 6 || hLen === 8) && !isIdentChar(value[j])) {
        out += cachedTransform(hex, role, refBg);
      } else {
        out += hex;
      }
      i = j;
      continue;
    }

    if (/[a-zA-Z_-]/.test(ch)) {
      let j = i + 1;
      while (j < len && isIdentChar(value[j])) j++;
      const ident = value.slice(i, j);
      const lower = ident.toLowerCase();

      if (value[j] === '(') {
        const closeIdx = findMatchingParen(value, j);
        if (closeIdx !== -1) {
          const fullCall = value.slice(i, closeIdx + 1);
          const inner = value.slice(j + 1, closeIdx);

          if (lower === 'url') {
            out += fullCall;
          } else if (COLOR_FUNCS.has(lower)) {
            out += cachedTransform(fullCall, role, refBg);
          } else if (GRADIENT_FUNCS.has(lower)) {
            const gradRole: ColorRole = role === 'background' ? 'gradient' : role;
            out += `${ident}(${transformCssValue(inner, gradRole, refBg)})`;
          } else if (lower === 'var') {
            const commaIdx = inner.indexOf(',');
            if (commaIdx !== -1) {
              const varName = inner.slice(0, commaIdx);
              const fallback = inner.slice(commaIdx + 1);
              out += `${ident}(${varName},${transformCssValue(fallback, role, refBg)})`;
            } else {
              out += fullCall;
            }
          } else {
            out += fullCall;
          }
          i = closeIdx + 1;
          continue;
        }
      }

      if (!ident.startsWith('--') && isNamedColor(lower)) {
        out += cachedTransform(lower, role, refBg);
      } else {
        out += ident;
      }
      i = j;
      continue;
    }

    out += ch;
    i++;
  }

  return out;
}

interface ParsedDecl {
  prop: string;
  value: string;
  important: boolean;
}

function splitDeclarations(block: string): ParsedDecl[] {
  const decls: ParsedDecl[] = [];
  let start = 0;
  let depth = 0;
  let quote: string | null = null;

  const pushDecl = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    const colon = trimmed.indexOf(':');
    if (colon === -1) return;
    const prop = trimmed.slice(0, colon).trim();
    let val = trimmed.slice(colon + 1).trim();
    if (!prop || !val) return;
    let important = false;
    if (/!important\s*$/i.test(val)) {
      important = true;
      val = val.replace(/!important\s*$/i, '').trim();
    }
    decls.push({ prop, value: val, important });
  };

  for (let i = 0; i < block.length; i++) {
    const ch = block[i]!;
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === ';' && depth === 0) {
      pushDecl(block.slice(start, i));
      start = i + 1;
    }
  }
  pushDecl(block.slice(start));
  return decls;
}

function extractFirstSolidColor(value: string): RGBA | null {
  const trimmed = value.trim();
  const direct = parseColor(trimmed);
  if (direct) return direct;

  // Scan for first standalone hex / color function / named color in shorthand like `background: #fff url(...)`
  let i = 0;
  while (i < trimmed.length) {
    const ch = trimmed[i]!;
    if (ch === '#') {
      let j = i + 1;
      while (j < trimmed.length && /[0-9a-fA-F]/.test(trimmed[j]!)) j++;
      const c = parseColor(trimmed.slice(i, j));
      if (c) return c;
      i = j;
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let j = i + 1;
      while (j < trimmed.length && isIdentChar(trimmed[j])) j++;
      const word = trimmed.slice(i, j).toLowerCase();
      if (trimmed[j] === '(') {
        const closeIdx = findMatchingParen(trimmed, j);
        if (closeIdx !== -1) {
          if (COLOR_FUNCS.has(word)) {
            const c = parseColor(trimmed.slice(i, closeIdx + 1));
            if (c) return c;
          }
          i = closeIdx + 1;
          continue;
        }
      } else if (isNamedColor(word) && word !== 'transparent') {
        const c = parseColor(word);
        if (c) return c;
      }
      i = j;
      continue;
    }
    i++;
  }
  return null;
}

function transformDeclList(
  rawDecls: string,
  baseUrl?: string,
  onlyChanged = false
): { css: string; changed: boolean } {
  const decls = splitDeclarations(rawDecls);
  if (decls.length === 0) return { css: onlyChanged ? '' : rawDecls, changed: false };

  // Pass 1: find paired background color in this rule for WCAG contrast pairing
  let ruleRefBg: RGBA = DARK_SURFACE_REF;
  for (const d of decls) {
    const p = d.prop.toLowerCase();
    if (p === 'background-color' || p === 'background') {
      const rawBg = extractFirstSolidColor(d.value);
      if (rawBg && rawBg.a >= 0.85) {
        ruleRefBg = transformColor(rawBg, 'background', DARK_BG_BASE);
        break;
      }
    }
  }

  let changed = false;
  const parts: string[] = [];

  for (const d of decls) {
    let val = baseUrl ? resolveRelativeUrls(d.value, baseUrl) : d.value;
    const role = getPropertyRole(d.prop, val);
    let declChanged = false;

    if (role) {
      const next = d.prop.startsWith('--')
        ? (transformRgbTriplet(val, role, ruleRefBg) ?? transformCssValue(val, role, ruleRefBg))
        : transformCssValue(val, role, ruleRefBg);
      if (next !== d.value) {
        changed = true;
        declChanged = true;
        val = next;
      }
    } else if (val !== d.value) {
      changed = true;
      declChanged = true;
    }

    if (!onlyChanged || declChanged) {
      parts.push(`${d.prop}:${val}${d.important ? '!important' : ''}`);
    }
  }

  return { css: parts.join(';'), changed };
}

export function transformCssText(cssText: string, baseUrl?: string): string {
  return processBlock(cssText.replace(/\/\*[\s\S]*?\*\//g, ''), baseUrl);
}

function processBlock(css: string, baseUrl?: string): string {
  let out = '';
  let i = 0;
  const len = css.length;
  let chunkStart = 0;

  while (i < len) {
    const ch = css[i]!;

    if (ch === '"' || ch === "'") {
      const q = ch;
      i++;
      while (i < len) {
        if (css[i] === '\\') i += 2;
        else if (css[i] === q) {
          i++;
          break;
        } else i++;
      }
      continue;
    }

    if (ch === '{') {
      const prelude = css.slice(chunkStart, i).replace(/@(?:charset|import)\b[^;]*;/gi, '');
      let depth = 1;
      let j = i + 1;
      let q: string | null = null;
      let hasNestedBlock = false;
      while (j < len && depth > 0) {
        const c = css[j]!;
        if (q) {
          if (c === '\\') j++;
          else if (c === q) q = null;
        } else if (c === '"' || c === "'") {
          q = c;
        } else if (c === '{') {
          depth++;
          hasNestedBlock = true;
        } else if (c === '}') {
          depth--;
        }
        j++;
      }
      const body = css.slice(i + 1, j - 1);
      const trimmedPrelude = prelude.trimStart().toLowerCase();

      if (
        hasNestedBlock ||
        trimmedPrelude.startsWith('@media') ||
        trimmedPrelude.startsWith('@supports') ||
        trimmedPrelude.startsWith('@layer') ||
        trimmedPrelude.startsWith('@container') ||
        trimmedPrelude.startsWith('@keyframes') ||
        trimmedPrelude.startsWith('@-webkit-keyframes')
      ) {
        const inner = processBlock(body, baseUrl);
        if (inner.trim()) {
          out += `${prelude}{${inner}}`;
        }
      } else {
        const { css: transformedDecls, changed } = transformDeclList(body, baseUrl, true);
        if (changed && transformedDecls) {
          out += `${prelude}{${transformedDecls}}`;
        }
      }

      i = j;
      chunkStart = i;
      continue;
    }

    i++;
  }

  if (chunkStart < len) {
    const tail = css.slice(chunkStart);
    if (tail.includes(':')) {
      const { css: transformed, changed } = transformDeclList(tail, baseUrl, true);
      if (changed && transformed) out += transformed;
    }
  }

  return out;
}

export function transformInlineStyle(styleAttr: string): string | null {
  if (!styleAttr || !styleAttr.includes(':')) return null;
  const { css, changed } = transformDeclList(styleAttr, undefined, false);
  return changed ? css : null;
}

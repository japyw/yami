import {
  DARK_BG_BASE,
  contrastRatio,
  ensureContrast,
  formatColor,
  parseColor,
  rgbaToOklab,
  transformColor,
  type RGBA,
} from '../engine/color';
import { transformCssText, transformInlineStyle } from '../engine/css-processor';
import { detectNativeDark } from '../engine/detector';
import {
  extractHost,
  type FetchCssResponse,
  type GetStateResponse,
  type RuntimeMessage,
} from '../shared/types';
import { processImage, processSvg, restoreMedia } from './media';

const CACHE_KEY = '__yami_e';
const FOUC_ID = '__yami_fouc';
const BASE_ID = '__yami_base';
const COMPILED_ATTR = 'data-yami-compiled';
const ORIG_STYLE_ATTR = 'data-yami-orig-style';

const SKIP_AUDIT_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'LINK',
  'META',
  'TITLE',
  'HEAD',
  'NOSCRIPT',
  'TEMPLATE',
  'IMG',
  'VIDEO',
  'PICTURE',
  'CANVAS',
  'IFRAME',
  'SVG',
  'PATH',
  'BR',
  'WBR',
]);

const TEXT_CONTROL_TAGS = new Set([
  'A',
  'BUTTON',
  'INPUT',
  'TEXTAREA',
  'SELECT',
  'OPTION',
  'LABEL',
  'TH',
  'TD',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
]);

const FOUC_CSS =
  'html{background-color:#07080b!important;color-scheme:dark!important;}';

const BASE_DARK_CSS = `
:root,html{color-scheme:dark!important;background-color:#07080b;color:#e6ebf5;}
body{background-color:#07080b;color:#e6ebf5;}
img,video,picture,canvas,iframe{filter:none;}
::selection{background-color:#2563eb;color:#f1f5f9;}
::-webkit-scrollbar{background-color:#0b0d12;}
::-webkit-scrollbar-thumb{background-color:#232a38;border-radius:6px;}
::-webkit-scrollbar-thumb:hover{background-color:#333d52;}
`;

let active = false;
let nativeDarkBypassed = false;
let rafScheduled = false;

let sheetRuleCounts = new WeakMap<CSSStyleSheet, number>();
let sheetCompiledNodes = new WeakMap<CSSStyleSheet, HTMLStyleElement>();
let fetchedUrls = new Set<string>();
let observedRoots = new WeakSet<Document | ShadowRoot>();
let auditedElements = new WeakSet<Element>();
const activeObservers = new Set<MutationObserver>();
const adoptedDarkSheets = new Map<Document | ShadowRoot, CSSStyleSheet[]>();

const pendingElements = new Set<Element>();
const pendingRoots = new Set<Document | ShadowRoot>();

function readSyncCache(): boolean {
  try {
    const s = sessionStorage.getItem(CACHE_KEY);
    if (s !== null) return s === '1';
    const l = localStorage.getItem(CACHE_KEY);
    if (l !== null) return l === '1';
  } catch {
    // Sandboxed iframe or storage blocked
  }
  return true;
}

function writeSyncCache(enabled: boolean): void {
  const val = enabled ? '1' : '0';
  try {
    sessionStorage.setItem(CACHE_KEY, val);
    localStorage.setItem(CACHE_KEY, val);
  } catch {
    // Sandboxed iframe or storage blocked
  }
}

function injectFoucShield(): void {
  if (document.getElementById(FOUC_ID)) return;
  const style = document.createElement('style');
  style.id = FOUC_ID;
  style.textContent = FOUC_CSS;
  (document.head || document.documentElement)?.appendChild(style);
}

function removeFoucShield(): void {
  document.getElementById(FOUC_ID)?.remove();
}

function injectBaseStyle(root: Document | ShadowRoot): void {
  if (root instanceof Document) {
    if (root.getElementById(BASE_ID)) return;
    const style = root.createElement('style');
    style.id = BASE_ID;
    style.setAttribute(COMPILED_ATTR, 'base');
    style.textContent = BASE_DARK_CSS;
    (root.head || root.documentElement)?.appendChild(style);
  } else {
    if (root.querySelector(`style[${COMPILED_ATTR}="base"]`)) return;
    const style = document.createElement('style');
    style.setAttribute(COMPILED_ATTR, 'base');
    style.textContent = ':host{color-scheme:dark;color:#e6ebf5;}';
    root.appendChild(style);
  }
}

function upsertCompiledStyle(
  root: Document | ShadowRoot,
  cssText: string,
  existing?: HTMLStyleElement | null
): HTMLStyleElement | null {
  if (!cssText.trim()) return existing ?? null;
  if (existing && existing.isConnected) {
    existing.textContent = cssText;
    return existing;
  }
  const style = document.createElement('style');
  style.setAttribute(COMPILED_ATTR, '1');
  style.textContent = cssText;

  if (root instanceof Document) {
    (root.head || root.documentElement)?.appendChild(style);
  } else {
    root.appendChild(style);
  }
  return style;
}

interface ExtractedSheet {
  css: string;
  ruleCount: number;
  corsImports: string[];
}

function extractCssFromSheet(sheet: CSSStyleSheet, depth = 0): ExtractedSheet | null {
  if (depth > 4) return { css: '', ruleCount: 0, corsImports: [] };
  try {
    const rules = sheet.cssRules;
    if (!rules || rules.length === 0) return { css: '', ruleCount: 0, corsImports: [] };
    let out = '';
    const corsImports: string[] = [];

    for (let i = 0; i < rules.length; i++) {
      const rule = rules[i]!;
      if (typeof CSSImportRule !== 'undefined' && rule instanceof CSSImportRule) {
        if (rule.styleSheet) {
          const nested = extractCssFromSheet(rule.styleSheet, depth + 1);
          if (nested) {
            out += nested.css + '\n';
            corsImports.push(...nested.corsImports);
          } else if (rule.styleSheet.href) {
            corsImports.push(rule.styleSheet.href);
          }
        } else if (rule.href) {
          try {
            corsImports.push(new URL(rule.href, sheet.href ?? location.href).href);
          } catch {
            // Ignore malformed @import URL
          }
        }
      } else {
        out += rule.cssText + '\n';
      }
    }
    return { css: out, ruleCount: rules.length, corsImports };
  } catch {
    return null; // Cross-origin SecurityError
  }
}

async function fetchCrossOriginCss(url: string): Promise<string | null> {
  try {
    const res = (await chrome.runtime.sendMessage({
      type: 'FETCH_CSS',
      url,
    } satisfies RuntimeMessage)) as FetchCssResponse | undefined;
    return res?.ok && res.css ? res.css : null;
  } catch {
    return null;
  }
}

function fetchAndCompileUrl(root: Document | ShadowRoot, url: string): void {
  if (fetchedUrls.has(url)) return;
  fetchedUrls.add(url);

  // Reserve an ordered <style> slot immediately so async CORS CSS preserves cascade order
  const slot = document.createElement('style');
  slot.setAttribute(COMPILED_ATTR, '1');
  if (root instanceof Document) {
    (root.head || root.documentElement)?.appendChild(slot);
  } else {
    root.appendChild(slot);
  }

  fetchCrossOriginCss(url).then((fetched) => {
    if (!active || nativeDarkBypassed || !fetched) {
      slot.remove();
      return;
    }
    const compiled = transformCssText(fetched, url);
    if (compiled.trim()) {
      slot.textContent = compiled;
    } else {
      slot.remove();
    }
  });
}

function processAdoptedStyleSheets(root: Document | ShadowRoot): void {
  const sheets = root.adoptedStyleSheets;
  if (!sheets || sheets.length === 0) return;

  const existingDark = adoptedDarkSheets.get(root) ?? [];
  const added: CSSStyleSheet[] = [];

  for (const sheet of sheets) {
    const extracted = extractCssFromSheet(sheet);
    if (!extracted || extracted.ruleCount === 0) continue;
    if (sheetRuleCounts.get(sheet) === extracted.ruleCount) continue;
    sheetRuleCounts.set(sheet, extracted.ruleCount);

    const compiled = transformCssText(extracted.css);
    if (!compiled || compiled === extracted.css) continue;

    try {
      const darkSheet = new CSSStyleSheet();
      darkSheet.replaceSync(compiled);
      sheetRuleCounts.set(darkSheet, darkSheet.cssRules.length);
      added.push(darkSheet);
    } catch {
      upsertCompiledStyle(root, compiled);
    }
  }

  if (added.length > 0) {
    try {
      root.adoptedStyleSheets = [...root.adoptedStyleSheets, ...added];
      adoptedDarkSheets.set(root, [...existingDark, ...added]);
    } catch {
      // Fallback if adoptedStyleSheets is frozen
    }
  }
}

function processStyleSheets(root: Document | ShadowRoot): void {
  processAdoptedStyleSheets(root);

  // Attach load listeners to any pending <link rel="stylesheet"> not yet in document.styleSheets
  root.querySelectorAll<HTMLLinkElement>('link[rel~="stylesheet"]').forEach((link) => {
    if (!link.sheet && !link.hasAttribute('data-yami-watching')) {
      link.setAttribute('data-yami-watching', '1');
      link.addEventListener(
        'load',
        () => {
          if (active && !nativeDarkBypassed) {
            pendingRoots.add(root);
            scheduleFlush();
          }
        },
        { once: true }
      );
    }
  });

  const sheets = root.styleSheets;
  for (let i = 0; i < sheets.length; i++) {
    const sheet = sheets[i]!;
    const owner = sheet.ownerNode as HTMLStyleElement | HTMLLinkElement | null;
    if (owner && (owner.hasAttribute(COMPILED_ATTR) || owner.id === FOUC_ID)) continue;

    const extracted = extractCssFromSheet(sheet);
    if (extracted !== null) {
      for (const impUrl of extracted.corsImports) {
        fetchAndCompileUrl(root, impUrl);
      }
      if (extracted.ruleCount === 0) continue;
      if (sheetRuleCounts.get(sheet) === extracted.ruleCount) continue;

      sheetRuleCounts.set(sheet, extracted.ruleCount);
      const compiled = transformCssText(extracted.css, sheet.href ?? undefined);
      if (compiled !== extracted.css) {
        const node = upsertCompiledStyle(root, compiled, sheetCompiledNodes.get(sheet));
        if (node) sheetCompiledNodes.set(sheet, node);
      }
    } else if (sheet.href) {
      fetchAndCompileUrl(root, sheet.href);
    }
  }
}

function hasDirectText(el: Element): boolean {
  for (let n = el.firstChild; n; n = n.nextSibling) {
    if (n.nodeType === Node.TEXT_NODE && n.nodeValue && n.nodeValue.trim().length > 0) {
      return true;
    }
  }
  return false;
}

function findEffectiveBackground(el: Element): RGBA {
  let cur: Element | null = el;
  let steps = 0;
  while (cur && steps < 12) {
    const bgStr = getComputedStyle(cur).backgroundColor;
    const parsed = parseColor(bgStr);
    if (parsed && parsed.a >= 0.6) return parsed;
    cur = cur.parentElement;
    steps++;
  }
  return DARK_BG_BASE;
}

function saveOrigInlineStyle(el: HTMLElement | SVGElement): void {
  if (!el.hasAttribute(ORIG_STYLE_ATTR)) {
    el.setAttribute(ORIG_STYLE_ATTR, el.getAttribute('style') ?? '');
  }
}

// Computed-style fallback pass for light surfaces and low-contrast text missed by sheet rewrites
function auditElementVisuals(el: Element): void {
  if (!(el instanceof HTMLElement)) return;
  if (SKIP_AUDIT_TAGS.has(el.tagName)) return;
  if (el.hasAttribute(COMPILED_ATTR) || el.id === FOUC_ID) return;
  if (auditedElements.has(el)) return;
  auditedElements.add(el);

  const cs = getComputedStyle(el);
  if (cs.display === 'none' || cs.visibility === 'hidden') return;

  let effectiveBg: RGBA | null = null;
  const hasUrlBg = Boolean(cs.backgroundImage && cs.backgroundImage.includes('url('));
  if (
    hasUrlBg &&
    (el === document.body || el === document.documentElement) &&
    cs.backgroundRepeat !== 'no-repeat' &&
    !cs.backgroundImage.includes('linear-gradient(rgba(14, 16, 21')
  ) {
    saveOrigInlineStyle(el);
    el.style.setProperty(
      'background-image',
      `linear-gradient(rgba(14, 16, 21, 0.86), rgba(14, 16, 21, 0.86)), ${cs.backgroundImage}`,
      'important'
    );
  }

  const bgParsed = parseColor(cs.backgroundColor);
  if (bgParsed && bgParsed.a >= 0.5) {
    if (!hasUrlBg || el === document.body || el === document.documentElement) {
      const { L } = rgbaToOklab(bgParsed);
      if (L > 0.62) {
        const darkBg = transformColor(bgParsed, 'background', DARK_BG_BASE);
        saveOrigInlineStyle(el);
        el.style.setProperty('background-color', formatColor(darkBg), 'important');
        effectiveBg = darkBg;
      }
    }
    if (!effectiveBg) effectiveBg = bgParsed;
  }

  if (hasDirectText(el) || TEXT_CONTROL_TAGS.has(el.tagName)) {
    const fgParsed = parseColor(cs.color);
    if (fgParsed && fgParsed.a >= 0.4) {
      const bg = effectiveBg ?? findEffectiveBackground(el.parentElement ?? el);
      if (contrastRatio(fgParsed, bg) < 4.5) {
        const fixedFg = ensureContrast(fgParsed, bg, 4.5);
        saveOrigInlineStyle(el);
        el.style.setProperty('color', formatColor(fixedFg), 'important');
      }
    }
  }
}

function processInlineElement(el: Element): void {
  if (!(el instanceof HTMLElement || el instanceof SVGElement)) return;
  if (el.hasAttribute(COMPILED_ATTR) || el.id === FOUC_ID) return;

  const styleAttr = el.getAttribute('style');
  if (styleAttr) {
    const orig = el.getAttribute(ORIG_STYLE_ATTR) ?? styleAttr;
    const transformed = transformInlineStyle(orig);
    if (transformed && transformed !== styleAttr) {
      if (!el.hasAttribute(ORIG_STYLE_ATTR)) {
        el.setAttribute(ORIG_STYLE_ATTR, orig);
      }
      el.setAttribute('style', transformed);
    }
  }

  if (el instanceof SVGSVGElement) {
    processSvg(el);
  } else if (el instanceof HTMLImageElement) {
    processImage(el);
  } else {
    auditElementVisuals(el);
  }

  if (el.shadowRoot && !observedRoots.has(el.shadowRoot)) {
    attachToRoot(el.shadowRoot);
  }
}

function scanSubtree(root: Document | ShadowRoot | Element): void {
  if (root instanceof Element) {
    processInlineElement(root);
  }

  const all = root.querySelectorAll('*');
  for (let i = 0; i < all.length; i++) {
    const el = all[i]!;
    processInlineElement(el);
  }
}

function scheduleFlush(): void {
  if (rafScheduled) return;
  rafScheduled = true;
  requestAnimationFrame(() => {
    rafScheduled = false;
    if (!active || nativeDarkBypassed) {
      pendingElements.clear();
      pendingRoots.clear();
      return;
    }

    for (const root of pendingRoots) {
      processStyleSheets(root);
    }
    pendingRoots.clear();

    for (const el of pendingElements) {
      if (!el.isConnected) continue;
      if (el instanceof HTMLStyleElement || el instanceof HTMLLinkElement) {
        if (!el.hasAttribute(COMPILED_ATTR) && el.id !== FOUC_ID) {
          const root = el.getRootNode();
          if (root instanceof Document || root instanceof ShadowRoot) {
            processStyleSheets(root);
          }
        }
        continue;
      }
      scanSubtree(el);
    }
    pendingElements.clear();
  });
}

function attachToRoot(root: Document | ShadowRoot): void {
  if (observedRoots.has(root)) return;
  observedRoots.add(root);

  injectBaseStyle(root);
  processStyleSheets(root);
  scanSubtree(root);

  const observer = new MutationObserver((mutations) => {
    if (!active || nativeDarkBypassed) return;
    let touchedStyle = false;

    for (let i = 0; i < mutations.length; i++) {
      const m = mutations[i]!;
      if (m.type === 'attributes') {
        if ((m.attributeName === 'style' || m.attributeName === 'class') && m.target instanceof Element) {
          auditedElements.delete(m.target);
          pendingElements.add(m.target);
        }
      } else if (m.type === 'childList') {
        if (m.target instanceof HTMLStyleElement && !m.target.hasAttribute(COMPILED_ATTR)) {
          touchedStyle = true;
        }
        for (let j = 0; j < m.addedNodes.length; j++) {
          const node = m.addedNodes[j]!;
          if (node instanceof Element) {
            if (node.hasAttribute(COMPILED_ATTR) || node.id === FOUC_ID) continue;
            if (node instanceof HTMLStyleElement || node instanceof HTMLLinkElement) {
              touchedStyle = true;
            }
            pendingElements.add(node);
          }
        }
      }
    }

    if (touchedStyle) pendingRoots.add(root);
    if (touchedStyle || pendingElements.size > 0) scheduleFlush();
  });

  const target = root instanceof Document ? root.documentElement : root;
  if (target) {
    observer.observe(target, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['style', 'class'],
    });
    activeObservers.add(observer);
  }
}

function enableDarkMode(): void {
  if (active) return;
  active = true;
  nativeDarkBypassed = false;

  removeFoucShield();
  const detection = detectNativeDark(document, window);
  if (detection.isNativeDark) {
    nativeDarkBypassed = true;
    return;
  }

  attachToRoot(document);

  // Re-check stylesheets and contrast once late-loading CSS/chunks finish
  if (document.readyState !== 'complete') {
    window.addEventListener(
      'load',
      () => {
        if (!active || nativeDarkBypassed) return;
        processStyleSheets(document);
        auditedElements = new WeakSet<Element>();
        scanSubtree(document);
      },
      { once: true }
    );
  }
}

function disableDarkMode(): void {
  active = false;
  nativeDarkBypassed = false;
  removeFoucShield();

  for (const obs of activeObservers) {
    obs.disconnect();
  }
  activeObservers.clear();
  pendingElements.clear();
  pendingRoots.clear();

  const cleanupRoot = (root: Document | ShadowRoot) => {
    root.querySelectorAll(`style[${COMPILED_ATTR}]`).forEach((el) => el.remove());

    root.querySelectorAll(`[${ORIG_STYLE_ATTR}]`).forEach((el) => {
      const orig = el.getAttribute(ORIG_STYLE_ATTR);
      if (orig) el.setAttribute('style', orig);
      else el.removeAttribute('style');
      el.removeAttribute(ORIG_STYLE_ATTR);
    });

    restoreMedia(root);

    const added = adoptedDarkSheets.get(root);
    if (added && root.adoptedStyleSheets) {
      const addedSet = new Set(added);
      try {
        root.adoptedStyleSheets = root.adoptedStyleSheets.filter((s) => !addedSet.has(s));
      } catch {
        // adoptedStyleSheets may be frozen
      }
      adoptedDarkSheets.delete(root);
    }

    root.querySelectorAll('*').forEach((el) => {
      if (el.shadowRoot) cleanupRoot(el.shadowRoot);
    });
  };

  cleanupRoot(document);
  sheetRuleCounts = new WeakMap<CSSStyleSheet, number>();
  sheetCompiledNodes = new WeakMap<CSSStyleSheet, HTMLStyleElement>();
  fetchedUrls = new Set<string>();
  observedRoots = new WeakSet<Document | ShadowRoot>();
  auditedElements = new WeakSet<Element>();
}

function applyDesiredState(enabled: boolean): void {
  writeSyncCache(enabled);
  if (!enabled) {
    disableDarkMode();
    return;
  }
  if (document.readyState === 'loading') {
    injectFoucShield();
  } else {
    enableDarkMode();
  }
}

// Read sync cache at document_start to avoid a white flash before storage responds
const initialCached = readSyncCache();
if (initialCached) {
  injectFoucShield();
}

const currentHost = extractHost(location.href) ?? '';
let authoritativeState: boolean | null = null;

chrome.runtime
  .sendMessage({ type: 'GET_STATE', host: currentHost } satisfies RuntimeMessage)
  .then((res: GetStateResponse | undefined) => {
    const enabled = res?.enabled ?? initialCached;
    authoritativeState = enabled;
    writeSyncCache(enabled);
    if (!enabled) {
      disableDarkMode();
    } else if (document.readyState !== 'loading') {
      enableDarkMode();
    }
  })
  .catch(() => {
    authoritativeState = initialCached;
  });

const onDomReady = () => {
  const shouldEnable = authoritativeState ?? initialCached;
  if (shouldEnable) {
    enableDarkMode();
  } else {
    removeFoucShield();
  }
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', onDomReady, { once: true });
} else {
  onDomReady();
}

chrome.runtime.onMessage.addListener((message: RuntimeMessage) => {
  if (message.type === 'SET_STATE') {
    authoritativeState = message.enabled;
    applyDesiredState(message.enabled);
  }
});

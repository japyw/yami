import { loadState, saveState } from '../shared/storage';
import {
  extractHost,
  isEnabledForHost,
  type ExtensionState,
  type FetchCssResponse,
  type GetStateResponse,
  type RuntimeMessage,
} from '../shared/types';

const CONTEXT_MENU_ID = 'yami-toggle-site';

const MOON_ICONS = {
  16: 'icons/moon-16.png',
  32: 'icons/moon-32.png',
  48: 'icons/moon-48.png',
  128: 'icons/moon-128.png',
};

const SUN_ICONS = {
  16: 'icons/sun-16.png',
  32: 'icons/sun-32.png',
  48: 'icons/sun-48.png',
  128: 'icons/sun-128.png',
};

// In-memory + session-storage cache for cross-origin stylesheets
const MAX_MEM_CSS = 150;
const MAX_SESSION_CSS_BYTES = 250_000;
const MAX_FETCH_CSS_BYTES = 2_000_000;
const memCssCache = new Map<string, string>();

async function fetchCssWithCache(url: string): Promise<FetchCssResponse> {
  if (!/^https?:\/\//i.test(url)) return { ok: false };

  const memHit = memCssCache.get(url);
  if (memHit !== undefined) return { ok: true, css: memHit };

  const sessionKey = `css:${url}`;
  try {
    const stored = await chrome.storage.session.get(sessionKey);
    const sessionHit = stored[sessionKey];
    if (typeof sessionHit === 'string') {
      if (memCssCache.size >= MAX_MEM_CSS) memCssCache.clear();
      memCssCache.set(url, sessionHit);
      return { ok: true, css: sessionHit };
    }
  } catch {
    // Session storage can fail in restricted contexts; fall through to network fetch.
  }

  try {
    const res = await fetch(url, { credentials: 'omit' });
    if (!res.ok) return { ok: false };
    const css = await res.text();
    if (css.length > MAX_FETCH_CSS_BYTES) return { ok: false };

    if (memCssCache.size >= MAX_MEM_CSS) memCssCache.clear();
    memCssCache.set(url, css);

    if (css.length <= MAX_SESSION_CSS_BYTES) {
      chrome.storage.session.set({ [sessionKey]: css }).catch(() => {});
    }
    return { ok: true, css };
  } catch {
    return { ok: false };
  }
}

async function updateTabIcon(tabId: number, enabled: boolean): Promise<void> {
  try {
    await Promise.all([
      chrome.action.setIcon({ tabId, path: enabled ? MOON_ICONS : SUN_ICONS }),
      chrome.action.setTitle({
        tabId,
        title: enabled ? 'yami — Dark Mode ON' : 'yami — Dark Mode OFF',
      }),
    ]);
  } catch {
    // Tab may have closed
  }
}

async function updateDefaultIcon(enabled: boolean): Promise<void> {
  try {
    await chrome.action.setIcon({ path: enabled ? MOON_ICONS : SUN_ICONS });
  } catch {}
}

async function notifyTab(tabId: number, enabled: boolean): Promise<void> {
  await updateTabIcon(tabId, enabled);
  try {
    await chrome.tabs.sendMessage(tabId, {
      type: 'SET_STATE',
      enabled,
    } satisfies RuntimeMessage);
  } catch {
    // Restricted page (chrome://, Web Store, etc.) or no content script yet
  }
}

async function broadcastState(state: ExtensionState, onlyHost?: string): Promise<void> {
  await updateDefaultIcon(state.globalEnabled);
  const tabs = await chrome.tabs.query({});
  await Promise.all(
    tabs.map(async (tab) => {
      if (tab.id === undefined) return;
      const host = extractHost(tab.url);
      if (onlyHost && host !== onlyHost) return;
      const enabled = isEnabledForHost(state, host);
      await notifyTab(tab.id, enabled);
    })
  );
}

function setupContextMenu(): void {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: CONTEXT_MENU_ID,
      title: 'Toggle Dark Mode for this site',
      contexts: ['page', 'frame'],
    });
  });
}

chrome.runtime.onInstalled.addListener(async () => {
  setupContextMenu();
  const state = await loadState();
  await saveState(state);
  await updateDefaultIcon(state.globalEnabled);
});

chrome.runtime.onStartup.addListener(async () => {
  const state = await loadState();
  await updateDefaultIcon(state.globalEnabled);
});

chrome.action.onClicked.addListener(async (tab) => {
  const state = await loadState();
  state.globalEnabled = !state.globalEnabled;

  // Clear an opposing per-site override so clicking the toolbar button always toggles the active tab
  const host = extractHost(tab.url);
  if (host && Object.hasOwn(state.siteOverrides, host)) {
    if (state.siteOverrides[host] !== state.globalEnabled) {
      delete state.siteOverrides[host];
    }
  }

  await saveState(state);
  await broadcastState(state);
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== CONTEXT_MENU_ID) return;
  const host = extractHost(tab?.url ?? info.pageUrl);
  if (!host) return;

  const state = await loadState();
  const next = !isEnabledForHost(state, host);

  if (next === state.globalEnabled) {
    delete state.siteOverrides[host];
  } else {
    state.siteOverrides[host] = next;
  }

  await saveState(state);
  await broadcastState(state, host);
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  try {
    const tab = await chrome.tabs.get(tabId);
    const state = await loadState();
    const enabled = isEnabledForHost(state, extractHost(tab.url));
    await updateTabIcon(tabId, enabled);
  } catch {
    // Tab may have closed
  }
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status !== 'loading' && !changeInfo.url) return;
  const state = await loadState();
  const enabled = isEnabledForHost(state, extractHost(tab.url));
  await updateTabIcon(tabId, enabled);
});

chrome.runtime.onMessage.addListener(
  (message: RuntimeMessage, _sender, sendResponse: (res: unknown) => void) => {
    if (message.type === 'FETCH_CSS') {
      fetchCssWithCache(message.url).then(sendResponse);
      return true;
    }

    if (message.type === 'GET_STATE') {
      loadState().then((state) => {
        const host = message.host || null;
        const enabled = isEnabledForHost(state, host);
        const res: GetStateResponse = {
          enabled,
          globalEnabled: state.globalEnabled,
          siteOverride:
            host && Object.hasOwn(state.siteOverrides, host)
              ? state.siteOverrides[host]
              : undefined,
        };
        sendResponse(res);
      });
      return true;
    }

    return false;
  }
);

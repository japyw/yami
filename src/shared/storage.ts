import { DEFAULT_STATE, type ExtensionState } from './types';

const STORAGE_KEY = 'yami_state';

export async function loadState(): Promise<ExtensionState> {
  try {
    const result = await chrome.storage.local.get(STORAGE_KEY);
    const raw = result[STORAGE_KEY] as Partial<ExtensionState> | undefined;
    if (!raw || typeof raw !== 'object') {
      return { ...DEFAULT_STATE, siteOverrides: {} };
    }
    return {
      globalEnabled: typeof raw.globalEnabled === 'boolean' ? raw.globalEnabled : true,
      siteOverrides:
        raw.siteOverrides && typeof raw.siteOverrides === 'object'
          ? { ...raw.siteOverrides }
          : {},
    };
  } catch {
    return { ...DEFAULT_STATE, siteOverrides: {} };
  }
}

export async function saveState(state: ExtensionState): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEY]: state });
}

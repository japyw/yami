export interface ExtensionState {
  globalEnabled: boolean;
  siteOverrides: Record<string, boolean>;
}

export const DEFAULT_STATE: ExtensionState = {
  globalEnabled: true,
  siteOverrides: {},
};

export type RuntimeMessage =
  | { type: 'FETCH_CSS'; url: string }
  | { type: 'GET_STATE'; host: string }
  | { type: 'SET_STATE'; enabled: boolean };

export interface FetchCssResponse {
  ok: boolean;
  css?: string;
}

export interface GetStateResponse {
  enabled: boolean;
  globalEnabled: boolean;
  siteOverride?: boolean;
}

export function extractHost(url?: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.hostname.toLowerCase();
    }
    if (parsed.protocol === 'file:') {
      return 'file://local';
    }
    return null;
  } catch {
    return null;
  }
}

export function isEnabledForHost(state: ExtensionState, host: string | null): boolean {
  if (host && Object.hasOwn(state.siteOverrides, host)) {
    return Boolean(state.siteOverrides[host]);
  }
  return state.globalEnabled;
}

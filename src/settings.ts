// The GrabTube server address the extension talks to (local Docker or a friend's tunnel).
export const DEFAULT_BACKEND = 'http://localhost:8080';
const KEY = 'backendUrl';

/** A full http(s) address without trailing slashes, or null when it isn't one. */
export function normalizeBackendUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  return `${url.origin}${url.pathname}`.replace(/\/+$/, '');
}

/** Host-permission pattern covering the server's origin. */
export function originPattern(url: string): string {
  return `${new URL(url).origin}/*`;
}

export async function getBackendUrl(): Promise<string> {
  const stored = (await chrome.storage.sync.get(KEY))[KEY];
  return typeof stored === 'string' && stored ? stored : DEFAULT_BACKEND;
}

export async function saveBackendUrl(url: string): Promise<void> {
  await chrome.storage.sync.set({ [KEY]: url });
}

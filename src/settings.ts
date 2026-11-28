// The GrabTube server address the extension talks to (local Docker or a friend's tunnel).
export const DEFAULT_BACKEND = 'http://localhost:8080';
const KEY = 'backendUrl';

/** The origin of a full http(s) address (the service never lives under a path), or null. */
export function normalizeBackendUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  return url.origin;
}

/** Host-permission pattern covering the server's origin. */
export function originPattern(url: string): string {
  return `${new URL(url).origin}/*`;
}

export const ACCESS_REFUSED = 'GrabTube needs access to that server to use it';

/**
 * Ask Chrome for access to the server, then call its health check. Without access the
 * request would be blocked by CORS and look like a dead server. `requestAccess` is the
 * first call, so it still runs inside the click's user gesture.
 */
export async function testConnection(
  url: string,
  requestAccess: (origins: string[]) => Promise<boolean>,
  fetcher: (url: string, init: RequestInit) => Promise<Response> = fetch
): Promise<{ ok: boolean; message: string }> {
  if (!(await requestAccess([originPattern(url)]))) return { ok: false, message: ACCESS_REFUSED };
  try {
    const res = await fetcher(`${url}/health`, { signal: AbortSignal.timeout(5000) });
    return res.ok
      ? { ok: true, message: 'Connected \u2713' }
      : { ok: false, message: `Server answered ${res.status}` };
  } catch (err) {
    const timedOut = err instanceof Error && err.name === 'TimeoutError';
    return { ok: false, message: timedOut ? 'No answer within 5 seconds' : 'Could not reach that server' };
  }
}

export async function getBackendUrl(): Promise<string> {
  const stored = (await chrome.storage.sync.get(KEY))[KEY];
  return typeof stored === 'string' && stored ? stored : DEFAULT_BACKEND;
}

export async function saveBackendUrl(url: string): Promise<void> {
  await chrome.storage.sync.set({ [KEY]: url });
}

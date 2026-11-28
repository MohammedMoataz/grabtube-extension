import { describe, expect, it, vi } from 'vitest';
import { normalizeBackendUrl, originPattern, testConnection } from '../src/settings';

describe('normalizeBackendUrl', () => {
  it('trims spaces and the trailing slash', () => {
    expect(normalizeBackendUrl(' http://localhost:8080/ ')).toBe('http://localhost:8080');
  });
  it('keeps a trycloudflare address unchanged', () => {
    expect(normalizeBackendUrl('https://quiet-river-12.trycloudflare.com')).toBe('https://quiet-river-12.trycloudflare.com');
  });
  it('keeps only the origin when a path, query or hash is pasted', () => {
    expect(normalizeBackendUrl('https://x.trycloudflare.com/health')).toBe('https://x.trycloudflare.com');
    expect(normalizeBackendUrl('http://localhost:8080/api//?a=1#b')).toBe('http://localhost:8080');
  });
  it('rejects an address without a scheme', () => {
    expect(normalizeBackendUrl('localhost:8080')).toBeNull();
  });
  it('rejects non-http schemes', () => {
    expect(normalizeBackendUrl('ftp://x')).toBeNull();
  });
  it('rejects empty input', () => {
    expect(normalizeBackendUrl('')).toBeNull();
  });
});

describe('originPattern', () => {
  it('is the origin with /* for a permission request', () => {
    expect(originPattern('https://a.trycloudflare.com/api')).toBe('https://a.trycloudflare.com/*');
  });
});

describe('testConnection', () => {
  const SERVER = 'http://192.168.1.5:8080';
  const answer = (status: number) => vi.fn(async (_url: string) => new Response(null, { status }));

  it('asks for access to the server before calling it', async () => {
    const order: string[] = [];
    const access = vi.fn(async (_origins: string[]) => (order.push('access'), true));
    const fetcher = vi.fn(async (_url: string) => (order.push('fetch'), new Response(null, { status: 200 })));
    expect(await testConnection(SERVER, access, fetcher)).toEqual({ ok: true, message: 'Connected ✓' });
    expect(access).toHaveBeenCalledWith(['http://192.168.1.5:8080/*']);
    expect(fetcher.mock.calls[0][0]).toBe(`${SERVER}/health`);
    expect(order).toEqual(['access', 'fetch']);
  });

  it('does not call the server when access is refused', async () => {
    const fetcher = answer(200);
    expect(await testConnection(SERVER, async () => false, fetcher)).toEqual({
      ok: false, message: 'GrabTube needs access to that server to use it',
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('reports the status of an unhappy server', async () => {
    expect(await testConnection(SERVER, async () => true, answer(502))).toEqual({ ok: false, message: 'Server answered 502' });
  });

  it('reports a timeout and an unreachable server', async () => {
    const timeout = async () => { throw new DOMException('t', 'TimeoutError'); };
    const refused = async () => { throw new TypeError('Failed to fetch'); };
    expect((await testConnection(SERVER, async () => true, timeout)).message).toBe('No answer within 5 seconds');
    expect((await testConnection(SERVER, async () => true, refused)).message).toBe('Could not reach that server');
  });
});

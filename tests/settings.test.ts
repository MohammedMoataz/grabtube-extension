import { describe, expect, it } from 'vitest';
import { normalizeBackendUrl, originPattern } from '../src/settings';

describe('normalizeBackendUrl', () => {
  it('trims spaces and the trailing slash', () => {
    expect(normalizeBackendUrl(' http://localhost:8080/ ')).toBe('http://localhost:8080');
  });
  it('keeps a trycloudflare address unchanged', () => {
    expect(normalizeBackendUrl('https://quiet-river-12.trycloudflare.com')).toBe('https://quiet-river-12.trycloudflare.com');
  });
  it('keeps a path but strips repeated trailing slashes', () => {
    expect(normalizeBackendUrl('https://x.trycloudflare.com/api//')).toBe('https://x.trycloudflare.com/api');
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

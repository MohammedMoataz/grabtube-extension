import { describe, expect, it } from 'vitest';
import { isExpired, jobStore, type SessionArea } from '../src/job-store';

function fakeArea() {
  const map = new Map<string, unknown>();
  const area: SessionArea = {
    async get(key) {
      return map.has(key) ? { [key]: map.get(key) } : {};
    },
    async set(items) {
      for (const [k, v] of Object.entries(items)) map.set(k, v);
    },
    async remove(key) {
      map.delete(key);
    },
  };
  return { area, map };
}

describe('jobStore', () => {
  it('returns the job saved for the same window', async () => {
    const { area } = fakeArea();
    await jobStore(area, 1).save({ jobId: 'j1', url: 'https://youtu.be/abc12345' });
    expect(await jobStore(area, 1).load()).toEqual({ jobId: 'j1', url: 'https://youtu.be/abc12345' });
  });

  it('does not show one window the job of another', async () => {
    const { area } = fakeArea();
    await jobStore(area, 1).save({ jobId: 'j1', url: 'u' });
    expect(await jobStore(area, 2).load()).toBeNull();
  });

  it('forgets the job after clear', async () => {
    const { area } = fakeArea();
    const store = jobStore(area, 1);
    await store.save({ jobId: 'j1', url: 'u' });
    await store.clear();
    expect(await store.load()).toBeNull();
  });

  it('stores under the key job:<windowId>', async () => {
    const { area, map } = fakeArea();
    await jobStore(area, 1).save({ jobId: 'j1', url: 'u' });
    expect([...map.keys()]).toEqual(['job:1']);
  });
});

describe('isExpired', () => {
  it('treats a swept job or result as expired', () => {
    expect(isExpired('result_expired')).toBe(true);
    expect(isExpired('not_found')).toBe(true);
  });
  it('does not treat other errors as expired', () => {
    expect(isExpired('network')).toBe(false);
  });
});

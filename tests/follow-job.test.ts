import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@web/islands/api-client';
import type { DownloadJob } from '@web/lib/types';
import { followJob, resumeJob, type FollowDeps } from '../src/follow-job';
import { jobStore, type SessionArea } from '../src/job-store';

const job = (over: Partial<DownloadJob>): DownloadJob => ({
  jobId: 'j1', status: 'running', overallProgress: 40, items: [], resultKind: null, resultUrl: null, error: null, ...over,
});
const done = job({ status: 'completed', resultUrl: '/jobs/j1/file' });

async function storeWithJob() {
  const map = new Map<string, unknown>();
  const area: SessionArea = {
    get: async (k) => (map.has(k) ? { [k]: map.get(k) } : {}),
    set: async (items) => void Object.entries(items).forEach(([k, v]) => map.set(k, v)),
    remove: async (k) => void map.delete(k),
  };
  const store = jobStore(area, 1);
  await store.save({ jobId: 'j1', url: 'https://youtu.be/abc12345' });
  return store;
}

/** Each status check takes the next answer; an Error is thrown. */
function deps(...answers: (DownloadJob | Error)[]) {
  return {
    getJob: vi.fn(async (_jobId: string) => {
      const a = answers.shift();
      if (!a) throw new Error('no more answers');
      if (a instanceof Error) throw a;
      return a;
    }),
    saveFile: vi.fn(async (_jobId: string) => {}),
    sleep: vi.fn(async (_ms: number) => {}),
    onProgress: vi.fn(),
    onReconnecting: vi.fn(),
  } satisfies FollowDeps;
}
const net = () => new ApiError('network', 'down');

describe('resumeJob', () => {
  it('picks up the stored job, saves the file and forgets the job', async () => {
    const store = await storeWithJob();
    const d = deps(job({}), done);
    const found = vi.fn();
    expect(await resumeJob(store, d, found)).toEqual({ kind: 'saved' });
    expect(found).toHaveBeenCalledWith({ jobId: 'j1', url: 'https://youtu.be/abc12345' });
    expect(d.saveFile).toHaveBeenCalledWith('j1');
    expect(await store.load()).toBeNull();
  });

  it('does nothing without a stored job', async () => {
    const store = await storeWithJob();
    await store.clear();
    const d = deps();
    expect(await resumeJob(store, d, vi.fn())).toBeNull();
    expect(d.getJob).not.toHaveBeenCalled();
  });
});

describe('followJob', () => {
  it.each([
    ['swept file', job({ status: 'completed' }), { kind: 'expired' }],
    ['missing job', new ApiError('not_found', 'No such job.'), { kind: 'expired' }],
    ['failed job', job({ status: 'failed' }), { kind: 'failed', message: 'The download failed. Please try again.' }],
    ['canceled job', job({ status: 'canceled' }), { kind: 'canceled', progress: 40 }],
  ])('ends and forgets the job: %s', async (_name, answer, outcome) => {
    const store = await storeWithJob();
    const d = deps(answer);
    expect(await followJob('j1', store, d)).toEqual(outcome);
    expect(d.saveFile).not.toHaveBeenCalled();
    expect(await store.load()).toBeNull();
  });

  it('keeps going after a blip, backing off', async () => {
    const store = await storeWithJob();
    const d = deps(net(), net(), done);
    expect(await followJob('j1', store, d)).toEqual({ kind: 'saved' });
    expect(d.onReconnecting).toHaveBeenCalledTimes(2);
    expect(d.sleep.mock.calls).toEqual([[2000], [4000]]);
  });

  it('keeps the job when contact is lost, so it can be resumed', async () => {
    const store = await storeWithJob();
    expect(await followJob('j1', store, deps(net(), net(), net()))).toEqual({ kind: 'lost' });
    expect(await store.load()).not.toBeNull();
  });

  it('reports a file Chrome could not save and forgets the job', async () => {
    const store = await storeWithJob();
    const d = deps(done);
    d.saveFile.mockRejectedValueOnce(new Error('disk full'));
    expect(await followJob('j1', store, d)).toEqual({ kind: 'save_failed' });
    expect(await store.load()).toBeNull();
  });
});

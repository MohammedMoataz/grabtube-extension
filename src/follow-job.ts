// Follow one download job to its end, and forget it once there is nothing left to resume.
// Chrome and the DOM are passed in, so the whole flow runs in tests.
import { ApiError } from '@web/islands/api-client';
import type { DownloadJob } from '@web/lib/types';
import { isExpired, type StoredJob } from './job-store';
import { pollStep, shouldRetryPoll } from './poll-step';

export const POLL_INTERVAL_MS = 1000;

export interface FollowDeps {
  getJob(jobId: string): Promise<DownloadJob>;
  saveFile(jobId: string): Promise<unknown>;
  sleep(ms: number): Promise<unknown>;
  onProgress(job: DownloadJob): void;
  onReconnecting(): void;
}

export type Outcome =
  | { kind: 'saved' }
  | { kind: 'save_failed' }
  | { kind: 'expired' }
  | { kind: 'failed'; message: string }
  | { kind: 'canceled'; progress: number }
  | { kind: 'lost' }; // not terminal: the job stays stored for Retry / reopening

interface ResumableStore {
  load(): Promise<StoredJob | null>;
  clear(): Promise<void>;
}

async function untilEnd(jobId: string, deps: FollowDeps): Promise<Outcome> {
  let failures = 0; // consecutive failed status checks
  for (;;) {
    let job: DownloadJob;
    try {
      job = await deps.getJob(jobId);
      failures = 0;
    } catch (err) {
      const code = err instanceof ApiError ? err.code : 'network';
      if (isExpired(code)) return { kind: 'expired' };
      if (!shouldRetryPoll(code, ++failures)) return { kind: 'lost' };
      deps.onReconnecting();
      await deps.sleep(POLL_INTERVAL_MS * 2 ** failures);
      continue;
    }
    deps.onProgress(job);
    const step = pollStep(job);
    if (step.kind === 'wait') {
      await deps.sleep(POLL_INTERVAL_MS);
      continue;
    }
    if (step.kind === 'canceled') return { kind: 'canceled', progress: job.overallProgress };
    if (step.kind !== 'save') return step;
    try {
      await deps.saveFile(jobId);
    } catch {
      return { kind: 'save_failed' };
    }
    return { kind: 'saved' };
  }
}

export async function followJob(jobId: string, store: ResumableStore, deps: FollowDeps): Promise<Outcome> {
  const outcome = await untilEnd(jobId, deps);
  if (outcome.kind !== 'lost') await store.clear();
  return outcome;
}

/** Pick up this window's stored job, if any. `onFound` runs before the first status check. */
export async function resumeJob(
  store: ResumableStore,
  deps: FollowDeps,
  onFound: (job: StoredJob) => void
): Promise<Outcome | null> {
  const stored = await store.load();
  if (!stored) return null;
  onFound(stored);
  return followJob(stored.jobId, store, deps);
}

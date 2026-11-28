// What the panel does with one job-status answer, and when a failed status check is retried.
import type { DownloadJob } from '@web/lib/types';
import { isExpired } from './job-store';

export type PollStep =
  | { kind: 'save' }
  | { kind: 'expired' }
  | { kind: 'failed'; message: string }
  | { kind: 'canceled' }
  | { kind: 'wait' };

/** Consecutive failed status checks tolerated before the panel gives up. */
export const MAX_POLL_FAILURES = 3;

export function pollStep(job: DownloadJob): PollStep {
  if (job.status === 'completed') {
    // The 30-minute sweep deletes the file but keeps the job record: no resultUrl.
    return job.resultUrl ? { kind: 'save' } : { kind: 'expired' };
  }
  if (job.status === 'failed') {
    // The server sends { code, message }; the shared type says string.
    const e = job.error as unknown as { message?: string } | string | null;
    const message = (typeof e === 'string' ? e : e?.message) || 'The download failed. Please try again.';
    return { kind: 'failed', message };
  }
  if (job.status === 'canceled') return { kind: 'canceled' };
  return { kind: 'wait' };
}

/** Retry a failed status check unless the job is gone or it failed too many times in a row. */
export function shouldRetryPoll(code: string, consecutiveFailures: number): boolean {
  return !isExpired(code) && consecutiveFailures < MAX_POLL_FAILURES;
}

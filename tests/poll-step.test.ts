import { describe, expect, it } from 'vitest';
import type { DownloadJob } from '@web/lib/types';
import { pollStep, shouldRetryPoll } from '../src/poll-step';

const job = (over: Partial<DownloadJob>): DownloadJob => ({
  jobId: 'j1', status: 'running', overallProgress: 40, items: [], resultKind: null, resultUrl: null, error: null, ...over,
});

describe('pollStep', () => {
  it('saves a completed job that still has its file', () => {
    expect(pollStep(job({ status: 'completed', resultUrl: '/jobs/j1/file' }))).toEqual({ kind: 'save' });
  });
  it('reports a completed job whose file was swept as expired', () => {
    expect(pollStep(job({ status: 'completed', resultUrl: null }))).toEqual({ kind: 'expired' });
  });
  it('passes the server message of a failed job', () => {
    const failed = job({ status: 'failed', error: { code: 'unavailable', message: 'Video unavailable.' } as unknown as string });
    expect(pollStep(failed)).toEqual({ kind: 'failed', message: 'Video unavailable.' });
  });
  it('falls back to a generic message when a failed job has none', () => {
    expect(pollStep(job({ status: 'failed' }))).toEqual({ kind: 'failed', message: 'The download failed. Please try again.' });
  });
  it('stops on cancel and keeps waiting otherwise', () => {
    expect(pollStep(job({ status: 'canceled' }))).toEqual({ kind: 'canceled' });
    expect(pollStep(job({ status: 'queued' }))).toEqual({ kind: 'wait' });
  });
});

describe('shouldRetryPoll', () => {
  it('retries transient errors up to three times in a row', () => {
    expect(shouldRetryPoll('network', 1)).toBe(true);
    expect(shouldRetryPoll('timeout', 2)).toBe(true);
    expect(shouldRetryPoll('network', 3)).toBe(false);
  });
  it('never retries an expired job', () => {
    expect(shouldRetryPoll('not_found', 1)).toBe(false);
    expect(shouldRetryPoll('result_expired', 1)).toBe(false);
  });
});

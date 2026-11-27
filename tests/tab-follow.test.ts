import { describe, expect, it } from 'vitest';
import { createLatest } from '../src/latest';
import { decideTabAction, type FollowState } from '../src/tab-follow';

const WATCH = 'https://www.youtube.com/watch?v=abc12345';
const fresh: FollowState = { lastKey: null, busy: false, userTyped: false };

describe('decideTabAction', () => {
  it('resolves a YouTube tab when nothing is shown yet', () => {
    expect(decideTabAction(WATCH, fresh)).toEqual({ action: 'resolve', url: WATCH });
  });

  it('ignores the same video at a different time offset', () => {
    expect(decideTabAction(`${WATCH}&t=42s`, { ...fresh, lastKey: 'v:abc12345|l:' })).toEqual({ action: 'none' });
  });

  it('never interrupts a running download', () => {
    expect(decideTabAction(WATCH, { ...fresh, busy: true })).toEqual({ action: 'none' });
  });

  it('never replaces a URL the user typed', () => {
    expect(decideTabAction(WATCH, { ...fresh, userTyped: true })).toEqual({ action: 'none' });
  });

  it('clears the panel when leaving YouTube after showing something', () => {
    expect(decideTabAction('https://example.com/', { ...fresh, lastKey: 'v:abc12345|l:' })).toEqual({ action: 'clear' });
  });

  it('does nothing on a non-YouTube tab when the panel is already empty', () => {
    expect(decideTabAction('https://example.com/', fresh)).toEqual({ action: 'none' });
  });

  it('treats a tab without a readable URL like a non-YouTube tab', () => {
    expect(decideTabAction(undefined, { ...fresh, lastKey: 'v:abc12345|l:' })).toEqual({ action: 'clear' });
  });
});

describe('createLatest', () => {
  it('aborts the previous request when a newer one starts', () => {
    const latest = createLatest();
    const a = latest.next();
    const b = latest.next();
    expect(a.aborted).toBe(true);
    expect(b.aborted).toBe(false);
  });
});

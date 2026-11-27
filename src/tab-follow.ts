// When the active tab should drive the panel (spec §5.1, active-tab enhancement).
import { chooseTarget } from './links';

export type TabAction = { action: 'resolve'; url: string } | { action: 'clear' } | { action: 'none' };

export interface FollowState {
  /** Target key of what the panel shows now (null = empty). */
  lastKey: string | null;
  /** A download is running in this window. */
  busy: boolean;
  /** The user typed in the input since they last switched tabs. */
  userTyped: boolean;
}

export function decideTabAction(tabUrl: string | undefined, s: FollowState): TabAction {
  if (s.busy || s.userTyped) return { action: 'none' };
  const target = chooseTarget(tabUrl ?? '');
  if (target.kind === 'invalid') return s.lastKey !== null ? { action: 'clear' } : { action: 'none' };
  if (target.key === s.lastKey) return { action: 'none' };
  return { action: 'resolve', url: tabUrl as string };
}

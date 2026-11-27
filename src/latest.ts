/** Each next() aborts the signal handed out before it, so only the newest request can win. */
export function createLatest() {
  let current: AbortController | null = null;
  return {
    next(): AbortSignal {
      current?.abort();
      current = new AbortController();
      return current.signal;
    },
  };
}

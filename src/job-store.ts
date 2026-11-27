// Remembers the running download per browser window, so a reopened side panel resumes it
// and only that window's panel saves the file.

export interface StoredJob {
  jobId: string;
  url: string;
}

/** The slice of chrome.storage.session this module uses (fakeable in tests). */
export interface SessionArea {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(key: string): Promise<void>;
}

export function jobStore(area: SessionArea, windowId: number) {
  const key = `job:${windowId}`;
  return {
    async load(): Promise<StoredJob | null> {
      const job = (await area.get(key))[key] as StoredJob | undefined;
      return job?.jobId ? job : null;
    },
    save: (job: StoredJob) => area.set({ [key]: job }),
    clear: () => area.remove(key),
  };
}

/** The server swept the job or its file (30-minute retention). */
export function isExpired(code: string): boolean {
  return code === 'not_found' || code === 'result_expired';
}

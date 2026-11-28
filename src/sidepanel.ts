// Side panel: paste (or follow the active tab's) YouTube link -> preview -> MP4/MP3 -> download.
// Server data only ever reaches the DOM through textContent / setAttribute.
import { ApiError, createApi } from '@web/islands/api-client';
import type { DownloadFormat, DownloadJob, MediaItem, ResolveResult } from '@web/lib/types';
import { isExpired, jobStore } from './job-store';
import { createLatest } from './latest';
import { chooseTarget, type Target } from './links';
import { getBackendUrl } from './settings';
import { pollStep, shouldRetryPoll } from './poll-step';
import { decideTabAction } from './tab-follow';

const POLL_INTERVAL_MS = 1000;
const PLAYLIST_WARN_THRESHOLD = 25;

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const show = (id: string, on = true) => {
  el(id).hidden = !on;
};

let base = '';
const api = createApi(() => base);
const latest = createLatest();
let store: ReturnType<typeof jobStore>;
let windowId = -1;

let current: ResolveResult | null = null;
type ValidTarget = Exclude<Target, { kind: 'invalid' }>;
let target: ValidTarget | null = null;
let lastKey: string | null = null;
let busy = false;
let userTyped = false;

// ---------- messages ----------

function setStatus(text: string) {
  el('status').textContent = text;
}

function showError(message: string, offerSettings = false) {
  setStatus('');
  el('error-msg').textContent = message;
  show('open-settings', offerSettings);
  show('error');
}

function showApiError(err: unknown, fallback: string) {
  if (err instanceof ApiError && (err.code === 'no_config' || err.code === 'network')) {
    showError('Set your GrabTube server in Settings', true);
  } else {
    showError(err instanceof ApiError ? err.message : fallback);
  }
}

function hideResult() {
  latest.next(); // drop any lookup still in flight, so it can't repaint the cleared panel
  for (const id of ['error', 'choice', 'preview', 'playlist', 'formats']) show(id, false);
  current = null;
}

// ---------- resolve + render ----------

function fmtDuration(total: number): string {
  const s = Math.max(0, Math.floor(total));
  const pad = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

function firstItem(r: ResolveResult): MediaItem {
  return r.kind === 'video' ? r.item : r.playlist.items[0];
}

function chosenUrl(t: ValidTarget): string {
  if (t.kind === 'video') return t.videoUrl;
  if (t.kind === 'playlist') return t.playlistUrl;
  const pick = document.querySelector<HTMLInputElement>('input[name="choice"]:checked')?.value;
  return pick === 'playlist' ? t.playlistUrl : t.videoUrl;
}

async function resolveInput(raw: string) {
  hideResult();
  const t = chooseTarget(raw);
  if (t.kind === 'invalid') {
    target = null;
    lastKey = null;
    showError(
      t.reason === 'mix_only'
        ? "Mix playlists can't be downloaded as a whole — open a video from it instead."
        : 'Only YouTube video and playlist links are supported for now.'
    );
    return;
  }
  if (t.key !== target?.key) {
    // New link: default the playlist choice back to "This video".
    el<HTMLInputElement>('choice').querySelector<HTMLInputElement>('input[value="video"]')!.checked = true;
  }
  target = t;
  lastKey = t.key;
  await resolveTarget();
}

async function resolveTarget() {
  if (!target) return;
  hideResult();
  show('choice', target.kind === 'both');
  setStatus('Fetching details…');
  const signal = latest.next();
  try {
    const result = await api.resolve(chosenUrl(target), signal);
    if (signal.aborted) return;
    current = result;
    setStatus('');
    render(result);
  } catch (err) {
    if (signal.aborted) return; // a newer link replaced this one
    showApiError(err, 'Something went wrong while fetching details.');
  }
}

function render(r: ResolveResult) {
  if (r.kind === 'video') {
    const { item } = r;
    el('preview-thumb').setAttribute('src', item.thumbnailUrl);
    el('preview-title').textContent = item.title;
    el('preview-meta').textContent = `${item.author} · ${fmtDuration(item.durationSeconds)}`;
    show('preview');
  } else {
    const { playlist } = r;
    el('playlist-title').textContent = playlist.title;
    el('playlist-count').textContent = String(playlist.count);
    const list = el('playlist-items');
    list.replaceChildren(
      ...playlist.items.map((it) => {
        const li = document.createElement('li');
        li.textContent = `${it.title} · ${it.author}`;
        return li;
      })
    );
    const warn = playlist.count > PLAYLIST_WARN_THRESHOLD;
    el('playlist-warning').textContent = warn
      ? `This playlist has ${playlist.count} videos — the download may take a while and produce a large ZIP. You can cancel any time once it starts.`
      : '';
    show('playlist-warning', warn);
    show('playlist');
  }

  const item = firstItem(r);
  const select = el<HTMLSelectElement>('quality');
  select.replaceChildren(
    ...(item?.qualities ?? []).map((q) => {
      const opt = document.createElement('option');
      opt.value = q.id;
      opt.textContent = q.label;
      return opt;
    })
  );
  if (r.kind === 'video' && item.qualities.length === 0 && item.audioAvailable) {
    el<HTMLInputElement>('formats').querySelector<HTMLInputElement>('input[value="mp3"]')!.checked = true;
  }
  syncFormat();
  show('formats');
}

function selectedFormat(): DownloadFormat {
  return document.querySelector<HTMLInputElement>('input[name="format"]:checked')?.value === 'mp3' ? 'mp3' : 'mp4';
}

function syncFormat() {
  const mp3 = selectedFormat() === 'mp3';
  // Playlist items come back from a flat listing without qualities; the server then picks
  // the best <=1080p per video, so the quality picker only shows for single videos.
  show('quality-row', !mp3 && current?.kind === 'video');
  show('mp3-meta', mp3);
  if (mp3 && current) {
    const item = firstItem(current);
    el('meta-title').textContent = item?.title ?? '';
    el('meta-author').textContent = item?.author ?? '';
    el('meta-cover').textContent = item?.thumbnailUrl ? 'embedded ✓' : 'unavailable';
  }
}

// ---------- download job ----------

function updateProgress(pct: number, label: string) {
  el('bar').style.width = `${pct}%`;
  el('bar-wrap').setAttribute('aria-valuenow', String(pct));
  el('progress-pct').textContent = `${pct}%`;
  el('progress-label').textContent = label;
}

function renderItems(items: DownloadJob['items']) {
  const rows = (items ?? []).length > 1 ? items : [];
  el('job-items').replaceChildren(
    ...rows.map((it) => {
      const li = document.createElement('li');
      li.dataset.state = it.status;
      const title = document.createElement('span');
      title.textContent = it.title;
      const state = document.createElement('span');
      state.textContent = it.status === 'failed' || it.status === 'done' ? it.status : `${it.progress}%`;
      li.append(title, state);
      return li;
    })
  );
}

function setBusy(on: boolean) {
  busy = on;
  el<HTMLButtonElement>('download-btn').disabled = on;
}

async function startDownload() {
  if (!current || busy) return;
  el('error').hidden = true;
  const format = selectedFormat();
  const source = current.kind === 'playlist' ? 'playlist' : 'video';
  const id = current.kind === 'playlist' ? current.playlist.id : current.item.id;
  const qualityId = format === 'mp4' && source === 'video' ? el<HTMLSelectElement>('quality').value || null : null;

  setBusy(true);
  show('progress');
  show('cancel-btn', source === 'playlist');
  updateProgress(0, 'Preparing…');
  try {
    const { jobId } = await api.createJob({
      source,
      id,
      format,
      // Playlists: the server ignores qualityId and takes the best <=1080p per item
      // (job_manager.py:156); the shared client still requires a value for mp4.
      qualityId: source === 'playlist' && format === 'mp4' ? 'best' : qualityId,
    });
    await store.save({ jobId, url: el<HTMLInputElement>('link-input').value });
    await poll(jobId);
  } catch (err) {
    setBusy(false);
    showApiError(err, 'Could not start the download.');
  }
}

const EXPIRED = 'This download expired. Start it again.';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function poll(jobId: string) {
  setBusy(true);
  show('progress');
  el('cancel-btn').dataset.jobId = jobId;
  let finished = false; // terminal state reached: forget the stored job
  let failures = 0; // consecutive failed status checks
  try {
    for (;;) {
      let job: DownloadJob;
      try {
        job = await api.getJob(jobId);
        failures = 0;
      } catch (err) {
        const code = err instanceof ApiError ? err.code : 'network';
        if (!shouldRetryPoll(code, ++failures)) throw err;
        updateProgress(Number(el('bar-wrap').getAttribute('aria-valuenow')), 'Reconnecting…');
        await sleep(POLL_INTERVAL_MS * 2 ** failures);
        continue;
      }
      renderItems(job.items);
      const step = pollStep(job);
      if (step.kind === 'wait') {
        updateProgress(job.overallProgress, job.status === 'queued' ? 'Waiting in queue…' : 'Downloading…');
        await sleep(POLL_INTERVAL_MS);
        continue;
      }
      finished = true;
      if (step.kind === 'save') {
        updateProgress(100, 'Ready — saving…');
        await chrome.downloads.download({ url: api.fileUrl(jobId) });
        updateProgress(100, 'Saved to your Downloads');
      } else if (step.kind === 'expired') {
        showError(EXPIRED);
      } else if (step.kind === 'failed') {
        showError(step.message);
      } else {
        updateProgress(job.overallProgress, 'Canceled');
      }
      break;
    }
  } catch (err) {
    if (err instanceof ApiError && isExpired(err.code)) {
      finished = true;
      showError(EXPIRED);
    } else if (!finished) {
      // Not terminal: keep the stored job; Retry (or reopening the panel) resumes it.
      showError('Lost contact with the download service. Press Retry to keep waiting.');
    } else {
      showError('Chrome could not save the file. Start the download again.');
    }
  } finally {
    show('cancel-btn', false);
    if (finished) await store.clear();
    setBusy(false);
  }
}

async function cancelDownload() {
  const jobId = el('cancel-btn').dataset.jobId;
  if (!jobId) return;
  el<HTMLButtonElement>('cancel-btn').disabled = true;
  try {
    await api.cancelJob(jobId); // the poll loop sees "canceled" and finishes
  } catch {
    /* best effort */
  } finally {
    el<HTMLButtonElement>('cancel-btn').disabled = false;
  }
}

// ---------- active tab ----------

async function followTab(tabUrl: string | undefined) {
  const action = decideTabAction(tabUrl, { lastKey, busy, userTyped });
  const input = el<HTMLInputElement>('link-input');
  if (action.action === 'resolve') {
    input.value = action.url;
    await resolveInput(action.url);
  } else if (action.action === 'clear') {
    input.value = '';
    target = null;
    lastKey = null;
    hideResult();
    setStatus('');
    input.focus();
  }
}

// ---------- wiring ----------

async function init() {
  windowId = (await chrome.windows.getCurrent()).id ?? -1;
  store = jobStore(chrome.storage.session, windowId);
  base = await getBackendUrl();
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync' && changes.backendUrl) base = String(changes.backendUrl.newValue ?? '');
  });

  const input = el<HTMLInputElement>('link-input');
  el('link-form').addEventListener('submit', (e) => {
    e.preventDefault();
    void resolveInput(input.value);
  });
  input.addEventListener('input', () => {
    userTyped = true;
  });
  document.querySelectorAll('input[name="choice"]').forEach((r) => r.addEventListener('change', () => void resolveTarget()));
  document.querySelectorAll('input[name="format"]').forEach((r) => r.addEventListener('change', syncFormat));
  el('download-btn').addEventListener('click', () => void startDownload());
  el('cancel-btn').addEventListener('click', () => void cancelDownload());
  el('retry-btn').addEventListener('click', async () => {
    // A download that lost contact resumes its job; anything else looks the link up again.
    const stored = busy ? null : await store.load();
    if (stored) {
      el('error').hidden = true;
      await poll(stored.jobId);
    } else {
      void resolveInput(input.value);
    }
  });
  const openSettings = () => void chrome.runtime.openOptionsPage();
  el('settings-btn').addEventListener('click', openSettings);
  el('open-settings').addEventListener('click', openSettings);

  chrome.tabs.onActivated.addListener(async ({ tabId, windowId: w }) => {
    if (w !== windowId) return;
    userTyped = false;
    const tab = await chrome.tabs.get(tabId);
    await followTab(tab.url);
  });
  chrome.tabs.onUpdated.addListener((_id, info, tab) => {
    if (info.url && tab.active && tab.windowId === windowId) void followTab(info.url);
  });

  const resumed = await store.load();
  if (resumed) {
    input.value = resumed.url;
    const t = chooseTarget(resumed.url);
    lastKey = t.kind === 'invalid' ? null : t.key;
    setStatus('Resuming your download…');
    await poll(resumed.jobId);
    setStatus('');
    return;
  }

  input.focus();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  await followTab(tab?.url);
}

void init();

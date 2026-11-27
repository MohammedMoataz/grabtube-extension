import { getBackendUrl, normalizeBackendUrl, originPattern, saveBackendUrl } from './settings';

const form = document.getElementById('settings-form') as HTMLFormElement;
const input = document.getElementById('backend-url') as HTMLInputElement;
const testBtn = document.getElementById('test-btn') as HTMLButtonElement;
const status = document.getElementById('status') as HTMLParagraphElement;

function say(text: string, tone: 'ok' | 'error' | '' = '') {
  status.textContent = text;
  status.dataset.tone = tone;
}

/** Normalized address from the field, or null after telling the user why not. */
function readAddress(): string | null {
  const url = normalizeBackendUrl(input.value);
  if (!url) say('Enter a full http:// or https:// address', 'error');
  return url;
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const url = readAddress();
  if (!url) return;
  const origins = [originPattern(url)];
  // Must run inside the click's user gesture, so it is the first await. It resolves true at
  // once when the origin is already covered (localhost, *.trycloudflare.com).
  const granted = await chrome.permissions.request({ origins });
  if (!granted) {
    say('GrabTube needs access to that server to use it', 'error');
    return;
  }
  await saveBackendUrl(url);
  input.value = url;
  say('Saved ✓', 'ok');
});

testBtn.addEventListener('click', async () => {
  const url = readAddress();
  if (!url) return;
  say('Testing…');
  try {
    const res = await fetch(`${url}/health`, { signal: AbortSignal.timeout(5000) });
    say(res.ok ? 'Connected ✓' : `Server answered ${res.status}`, res.ok ? 'ok' : 'error');
  } catch (err) {
    say(err instanceof Error && err.name === 'TimeoutError' ? 'No answer within 5 seconds' : 'Could not reach that server', 'error');
  }
});

void getBackendUrl().then((url) => {
  input.value = url;
});

import {
  ACCESS_REFUSED,
  getBackendUrl,
  normalizeBackendUrl,
  originPattern,
  saveBackendUrl,
  testConnection,
} from './settings';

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
    say(ACCESS_REFUSED, 'error');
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
  const { ok, message } = await testConnection(url, (origins) => chrome.permissions.request({ origins }));
  say(message, ok ? 'ok' : 'error');
});

void getBackendUrl().then((url) => {
  input.value = url;
});

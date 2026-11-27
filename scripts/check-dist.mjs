// Gate: every file the built manifest references exists in dist/ (what "Load unpacked" needs).
import { existsSync, readFileSync } from 'node:fs';

const dist = new URL('../dist/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('manifest.json', dist), 'utf8'));
if (manifest.manifest_version !== 3) throw new Error('check-dist: manifest_version must be 3');
const refs = [manifest.side_panel?.default_path, manifest.options_page, manifest.background?.service_worker];
const missing = refs.filter((f) => !f || !existsSync(new URL(f, dist)));
if (missing.length) {
  console.error(`check-dist: missing in dist/: ${missing.join(', ')}`);
  process.exit(1);
}
console.log('check-dist: ok');

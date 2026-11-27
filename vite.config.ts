/// <reference types="vitest/config" />
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// The extension reuses the website's pure modules from the sibling submodule
// (grabtube umbrella checkout): link-utils, types, api-client.
const webSrc = fileURLToPath(new URL('../youtube-downloader/src', import.meta.url));

export default defineConfig({
  resolve: { alias: { '@web': webSrc } },
  build: {
    rollupOptions: {
      input: { sidepanel: 'sidepanel.html', options: 'options.html', background: 'src/background.ts' },
      output: { entryFileNames: '[name].js' },
    },
  },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});

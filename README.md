# GrabTube — Chrome extension

A Chrome side panel for downloading YouTube videos as **MP4** (up to 1080p) or **MP3** (with
title, author and cover art), and whole playlists as one ZIP, through a
[GrabTube extraction service](https://github.com/MohammedMoataz/grabtube-extraction-service).

Paste a link, or just open the panel on a YouTube tab: the link fills in by itself.

## Build and load

This repo is part of the [`grabtube`](https://github.com/MohammedMoataz/grabtube) umbrella and
**builds only inside it**: it imports the website's client code from the sibling
`youtube-downloader` checkout (`@web` alias in `vite.config.ts`).

```powershell
git clone --recurse-submodules https://github.com/MohammedMoataz/grabtube.git
cd grabtube\grabtube-extension
npm ci
npm run check        # build + verify dist/ has everything the manifest needs
```

Then in Chrome: `chrome://extensions` → **Developer mode** on → **Load unpacked** →
choose `grabtube-extension\dist`. Click the GrabTube toolbar icon to open the side panel.

## Server

Settings (⚙ in the panel) holds the server address, default `http://localhost:8080`:

- **Your own:** `docker compose up -d --build` in `grabtube-extraction-service`.
- **A friend's:** paste the `https://….trycloudflare.com` link they sent you. See the
  extraction service README, "Share with friends".

## Develop

```powershell
npm test            # Vitest unit tests
npm run typecheck   # tsc --noEmit (also checks the imported website modules)
```

After a rebuild, press the reload icon on the extension's card in `chrome://extensions`.

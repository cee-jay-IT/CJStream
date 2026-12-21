# CJ Stream

Minimal streaming desktop app for **anime, movies and series** - black & white interface with a light mode, controller/keyboard navigation, and downloads (HLS streams + torrents).

## Stack

- **Electron** (main process: downloads, torrents, media server, metadata proxy)
- **React + Vite** (renderer UI)
- **WebTorrent** for torrent downloading/streaming
- **vid-dl + ffmpeg** for HLS downloads (same method as Streambert)
- **TMDB** for movie/series metadata, **AniList** for anime metadata
- **AllManga** resolver for anime streams (adapted from [Streambert](https://github.com/truelockmc/streambert), GPL-3.0)

## Run

```bash
npm install
npm run start        # build renderer + launch electron
# or during development:
npm run dev          # vite dev server
CJ_DEV_SERVER=http://localhost:5173 npx electron .
```

## Build installer

```bash
npm run dist
```

## Controls

- **Gamepad**: D-pad/left stick move, A select, B/Start back
- **Keyboard**: arrows, Enter, Esc

## Layout

```
electron/
  main.js              window + player window + IPC wiring
  preload.js           renderer API (window.cj)
  player-preload.js    player window titlebar (drag region, download capture)
  ipc/
    storage.js         settings + library JSON
    metadata.js        TMDB / AniList proxy
    downloads.js       download queue (HLS via vid-dl, direct mp4)
    torrents.js        WebTorrent engine + streaming
    mediaServer.js     local range-capable media server
    allmanga.js        anime stream resolver (from Streambert)
    nuvio.js           Nuvio/ClipBox plugin host (settings + sources)
    nuvioRuntime.js    plugin sandbox, loader and stream normalization
src/
  App.jsx              shell, routing, theme
  pages/               Home, Search, Detail, Downloads, Library, Settings
  components/          Titlebar, Sidebar, Row, MediaCard, VideoPlayer, Logo
  lib/                 api helpers, spatial navigation hook
```

## Settings

Stored in `%APPDATA%/cjstream/settings.json`:

- theme (dark / light)
- downloadDir
- downloaderFolder (folder containing `vid-dl.exe` + `_internal`)
- subtitleLang

## Sources & inspiration

The projects, libraries and data sources CJ Stream draws from - and how each one is used - are documented at:

- Website: https://cee-jay-it.github.io/cjstream-inspiration/
- Repo: https://github.com/cee-jay-IT/cjstream-inspiration


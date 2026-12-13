# CJ Stream on Android

The renderer is plain web tech, so it runs in Android WebView through
[Capacitor](https://capacitorjs.com) (`capacitor.config.json`, `npx cap add android`).
The desktop app is Electron; `src/lib/platform.js` fills in `window.cj` when it
is not running in Electron, mapping every desktop feature to its Android alternative.

## Feature mapping

| Feature | Desktop (Electron) | Android alternative |
|---|---|---|
| Metadata | main-process TMDB/AniList proxy | direct fetch (TMDB + AniList are CORS-friendly) |
| Movie/series playback | embedded `<webview>` | `<iframe>` in the WebView, or InAppBrowser plugin when a site refuses framing |
| Anime playback | AllManga resolver + local proxy | desktop-only resolver; needs a native/HTTP plugin (CapacitorHttp) or a mobile anime source |
| HLS downloads | vid-dl + ffmpeg | WorkManager/native download plugin, or fetch segments + save via `@capacitor/filesystem` |
| Torrents | WebTorrent in Node | WebTorrent in the WebView (WebRTC peers) or a native libtorrent plugin |
| Media server / proxy | local HTTP server | `CapacitorHttp` (adds headers like referer natively) |
| Watch party | WebSocket server (host) + client | guest client works directly from the WebView; hosting needs the desktop app (or a relay server later) |
| Subtitles | Wyzie API from main | Wyzie API direct from WebView (or CapacitorHttp if CORS blocks it) |
| Extensions | JS plugin host in Node | not available on mobile yet |
| Settings / library | JSON files | `localStorage` (swap for `@capacitor/preferences` if you want native storage) |

## Building the APK

Requires the Android SDK (Android Studio or command-line tools + JDK):

```bash
npm run build
npx cap sync android
npx cap open android     # builds in Android Studio
# or: cd android && gradlew assembleDebug
```

The Android SDK is not installed on this PC right now - ask first if you want it
downloaded and set up here.

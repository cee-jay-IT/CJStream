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

## Google TV / Android TV

The app registers as a TV app (`LEANBACK_LAUNCHER`, 320x180 banner, touchscreen
not required) while staying installable on phones:

- **Remote / D-pad**: `src/lib/useSpatialNav.js` moves focus between `[data-nav]`
  elements on arrow keys (including older remotes that only send keyCodes),
  activates with the center button and goes back with the Back key.
- **Back button**: `MainActivity` asks the page first (`window.__cjBack()`).
  The page closes the player or pops its navigation stack; at the root the
  activity finishes and the app exits.
- **Focus**: every focusable control gets a thick outline plus a glow, sized
  for a 10-foot viewing distance.
- **Gamepads** also work (D-pad/stick, A select, B/Start back).

Downloads fall back from public Documents to the app's external files folder
on Android 11+, where public storage is not writable.

## Downloads

Every download is tracked with live progress and listed on the Downloads page
(with Cancel / Retry / Delete). There are two paths:

- **Direct files (mp4...)**: handed to Android's `DownloadManager` through the
  `SystemDownload` plugin (`SystemDownloadPlugin.java`). It keeps downloading
  after the app is closed, shows a notification, and asks for the notification
  permission on Android 13+. Files land in
  `Android/data/com.cj.cjstream/files/CJStream/`.
- **HLS playlists (m3u8)**: fetched segment by segment in the page and merged
  into one playable `.ts` file, with segment-based progress. This requires the
  app to stay open - Android cannot run page JavaScript in the background.

## Ad blocking

CJ Stream blocks ads, trackers and redirect domains at the network layer on
both platforms, using host lists compiled from the same public filter lists
uBlock Origin uses:

- regenerate the list with `node scripts/build-adblock-list.js`
- it writes `adblock/hosts.txt` (Electron, applied via `webRequest` in
  `electron/ipc/adblock.js`) and `android/app/src/main/assets/adblock_hosts.txt`
  (Android WebView, applied in `MainActivity.shouldInterceptRequest`)

Popups are disabled too (`window.open` is denied in Electron, multiple windows
and JavaScript-opened windows are off in the WebView), and `intent://` /
`market://` redirects are blocked, which removes most "random redirect" pages.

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

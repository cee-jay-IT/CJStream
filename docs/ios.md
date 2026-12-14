# CJ Stream on iPadOS

The renderer is plain web tech, so iPad has two routes - no Apple account is
needed for the first one.

## Route A: home-screen web app (works today)

1. Host the `dist/` folder on any HTTPS static host (or a LAN server).
2. Open the URL in Safari on the iPad.
3. Share -> **Add to Home Screen**.

It then launches fullscreen from the home screen like an app, with the CJ
icon. `public/manifest.webmanifest`, the apple meta tags in `index.html` and
the PWA icons set this up; the platform shim in `src/lib/platform.js` provides
`window.cj` inside Safari.

Works: browsing/search, detail pages, library + settings (localStorage),
subtitles, watch-party guest, embed playback, downloads (saved through Safari
to the Files app).

Desktop-only on iPad (same as Android): torrents, the Nuvio plugin host, the
AllManga resolver and watch-party hosting.

## Route B: native Capacitor app (needs a Mac)

`@capacitor/ios` is already in `package.json`. On a Mac with Xcode:

```bash
npm install
npm run build
npx cap add ios        # first time only
npx cap sync ios
npx cap open ios
```

In Xcode pick your iPad, set a signing team (a free Apple ID signs for 7 days;
a paid developer account enables TestFlight and long-lived installs) and run.

The native build adds the Capacitor Filesystem/Browser plugins, so downloads
can be saved to the app's Documents folder instead of going through Safari.

## Notes

- iPadOS Safari plays HLS natively, so video streams work without hls.js.
- Autoplay is restricted until the first tap, same as any Safari page.
- Many embed sites refuse to be framed on iPad; the app falls back to the
  source's own page where it can.

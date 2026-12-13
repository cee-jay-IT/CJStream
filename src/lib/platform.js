// Platform shim: makes the renderer run outside Electron (Android WebView / Capacitor / browser).
// Each desktop-only feature is mapped to the closest web/Android alternative.
import { Filesystem, Directory } from "@capacitor/filesystem";
import { Browser } from "@capacitor/browser";

const TMDB_TOKEN =
  "eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiJlOTVjNTFhZDlkZDE1NGI5NTdlZjI4MjA0M2Y4YjFkMSIsIm5iZiI6MTc5MTc0NzAzMS40NjgsInN1YiI6IjZhY2JlM2Q3OGIzOGI5ZDhmMThjZjMzNyIsInNjb3BlcyI6WyJhcGlfcmVhZCJdLCJ2ZXJzaW9uIjoxfQ.jJyYstfRIBEQi-Ag3bUiWFnbh_XnRMRHM69u1X307_I";

if (!window.cj) {
  const listeners = { party: [], media: [], download: [], torrent: [] };
  const fire = (list, payload) => listeners[list].forEach((cb) => cb(payload));
  const off = (list, cb) => () => {
    listeners[list] = listeners[list].filter((x) => x !== cb);
  };
  const on = (list, cb) => {
    listeners[list].push(cb);
    return off(list, cb);
  };

  const read = (k, d) => {
    try {
      return JSON.parse(localStorage.getItem(k)) ?? d;
    } catch {
      return d;
    }
  };
  const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const defaults = { theme: "dark", downloadDir: "downloads", downloaderFolder: "", tmdbLanguage: "en-US", subtitleLang: "en", reduceMotion: false, playerSource: "vidsrc" };
  const getSettings = () => ({ ...defaults, ...read("cj_settings", {}) });

  let partySocket = null;

  window.cj = {
    // shell
    minimize() {}, toggleMaximize() {}, close() {}, isMaximized: async () => false,
    openExternal: async (u) => {
      try {
        await Browser.open({ url: u });
      } catch {
        window.open(u, "_blank");
      }
    },

    // settings + library (localStorage on mobile)
    getSettings: async () => getSettings(),
    setSettings: async (patch) => {
      const next = { ...getSettings(), ...patch };
      write("cj_settings", next);
      return next;
    },
    pickFolder: async () => null,
    getLibrary: async () => read("cj_library", { saved: [], history: [], progress: {} }),
    setLibrary: async (d) => {
      write("cj_library", d);
      return d;
    },

    // metadata (direct, CORS-friendly APIs)
    tmdb: async (path) => (await fetch("https://api.themoviedb.org/3" + path, { headers: { Authorization: `Bearer ${TMDB_TOKEN}` } })).json(),
    anilist: async (query, variables) =>
      (await fetch("https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query, variables }) })).json(),

    // player
    openPlayer: async () => {},
    closePlayer: async () => {},
    setAlwaysOnTop: async () => {},
    onMediaCaptured: (cb) => on("media", cb),
    onPlayerClosed: (cb) => on("media", cb),

    // anime resolver is desktop-only (needs Node networking)
    resolveAllmanga: async () => ({ ok: false, error: "AllManga is only available in the desktop app" }),
    setPlayerVideo: async () => null,

    // downloads: on Android, save via Capacitor Filesystem (HLS is saved as a playable
    // .ts transport stream; direct files keep their extension). Public Documents is
    // not writable on Android 11+, so fall back to the app's external files directory.
    startDownload: async ({ url, title }) => {
      const safe = (title || "video").replace(/[^\w\- ]/g, "_");
      const save = async (name, data) => {
        let lastError;
        for (const directory of [Directory.Documents, Directory.External, Directory.Data]) {
          try {
            return await Filesystem.writeFile({ path: `CJStream/${name}`, data, directory, recursive: true });
          } catch (e) {
            lastError = e;
          }
        }
        throw lastError;
      };
      try {
        if (/\.m3u8/i.test(url)) {
          const base = new URL(url);
          const manifest = await (await fetch(url)).text();
          const lines = manifest.split("\n").map((l) => l.trim());
          let segs = [];
          const variant = lines.findIndex((l) => l.startsWith("#EXT-X-STREAM-INF"));
          if (variant !== -1 && lines[variant + 1] && !lines[variant + 1].startsWith("#")) {
            const media = await (await fetch(new URL(lines[variant + 1], base))).text();
            segs = media.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
          }
          if (!segs.length) segs = lines.filter((l) => l && !l.startsWith("#"));
          const chunks = [];
          for (const s of segs) chunks.push(new Uint8Array(await (await fetch(new URL(s, base))).arrayBuffer()));
          const merged = new Uint8Array(chunks.reduce((a, c) => a + c.length, 0));
          let off = 0;
          for (const c of chunks) { merged.set(c, off); off += c.length; }
          let bin = "";
          for (let i = 0; i < merged.length; i += 0x8000) bin += String.fromCharCode.apply(null, merged.subarray(i, i + 0x8000));
          const res = await save(`${safe}.ts`, btoa(bin));
          return { ok: true, id: res.uri };
        }
        const blob = await (await fetch(url)).blob();
        const b64 = await new Promise((resolve) => {
          const r = new FileReader();
          r.onloadend = () => resolve(String(r.result).split(",")[1]);
          r.readAsDataURL(blob);
        });
        const ext = new URL(url).pathname.match(/\.\w+$/)?.[0] || ".mp4";
        const res = await save(`${safe}${ext}`, b64);
        return { ok: true, id: res.uri };
      } catch (e) {
        return { ok: false, error: e.message };
      }
    },
    listDownloads: async () => [],
    cancelDownload: async () => {},
    deleteDownload: async () => [],
    onDownloadProgress: (cb) => on("download", cb),

    // torrents: WebTorrent can run in the page (WebRTC peers only); native libtorrent is the Android upgrade
    addTorrent: async () => ({ ok: false, error: "Torrent support on mobile needs the native plugin" }),
    listTorrents: async () => [],
    removeTorrent: async () => {},
    torrentFiles: async () => [],
    torrentStreamUrl: async () => null,
    onTorrentProgress: (cb) => on("torrent", cb),

    // media
    mediaUrl: async () => null,
    proxyStream: async ({ url }) => url, // Android WebView has no local proxy; CapacitorHttp can add headers

    // extensions (JS plugins run desktop-only for now)
    extensionsList: async () => ({ dir: "", extensions: [], errors: [] }),
    extensionsReload: async () => ({ dir: "", extensions: [], errors: [] }),
    extensionsOpenFolder: async () => {},
    extensionsRemove: async (id) => ({ extensions: [] }),
    extensionsInstall: async () => ({ ok: false }),
    extensionSources: async () => [],

    // nuvio plugins (ClipBox format): the plugin host runs desktop-only for now
    nuvioList: async () => ({ dir: "", plugins: [], errors: [] }),
    nuvioReload: async () => ({ dir: "", plugins: [], errors: [] }),
    nuvioOpenFolder: async () => {},
    nuvioRemove: async () => ({ plugins: [] }),
    nuvioInstall: async () => ({ ok: false }),
    nuvioSources: async () => ({ sources: [], errors: [] }),

    // subtitles (Wyzie)
    searchSubtitles: async ({ id, season, episode, languages }) => {
      const p = new URLSearchParams({ id: String(id), key: "wyzie-rkszns9wgocxz7ob8b0cv16ks8f81bpl", format: "srt,vtt" });
      if (season) p.set("season", season);
      if (episode) p.set("episode", episode);
      if (languages) p.set("language", languages);
      const res = await fetch("https://sub.wyzie.io/search?" + p);
      if (!res.ok) return [];
      const list = await res.json();
      return (Array.isArray(list) ? list : []).map((s) => ({ url: s.url, language: s.language, display: s.display, hi: s.isHearingImpaired }));
    },
    fetchSubtitle: async ({ url }) => (await fetch(url)).text(),

    // watch party: guests can join directly over WebSocket from the WebView
    partyStart: async () => ({ ok: false, error: "Hosting needs the desktop app - join a room instead" }),
    partyJoin: async ({ host, port, name }) =>
      new Promise((resolve) => {
        try {
          partySocket = new WebSocket(`ws://${host}:${port}`);
          partySocket.onopen = () => {
            partySocket.send(JSON.stringify({ type: "hello", name: name || "Mobile" }));
            resolve({ ok: true });
          };
          partySocket.onmessage = (ev) => {
            try {
              fire("party", { type: "remote", msg: JSON.parse(ev.data) });
            } catch {}
          };
          partySocket.onclose = () => fire("party", { type: "disconnected" });
          partySocket.onerror = (e) => resolve({ ok: false, error: "connection failed" });
        } catch (e) {
          resolve({ ok: false, error: e.message });
        }
      }),
    partySend: (msg) => {
      partySocket?.send(JSON.stringify(msg));
      return { ok: true };
    },
    partyLeave: () => {
      partySocket?.close();
      partySocket = null;
      return { ok: true };
    },
    onPartyEvent: (cb) => on("party", cb),
  };
}

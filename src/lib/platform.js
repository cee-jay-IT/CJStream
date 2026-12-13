// Platform shim: makes the renderer run outside Electron (Android WebView / Capacitor / browser).
// Each desktop-only feature is mapped to the closest web/Android alternative.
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
    openExternal: (u) => window.open(u, "_blank"),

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

    // downloads: on Android the equivalent is the browser download manager / Capacitor Filesystem
    startDownload: async ({ url }) => {
      const a = document.createElement("a");
      a.href = url;
      a.download = "";
      a.click();
      return { ok: true, id: "web" };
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

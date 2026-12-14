// Platform shim: makes the renderer run outside Electron (Android WebView / Capacitor / browser).
// Each desktop-only feature is mapped to the closest web/Android alternative.
import { Filesystem, Directory } from "@capacitor/filesystem";
import { Capacitor } from "@capacitor/core";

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
  const defaults = { theme: "dark", downloadDir: "downloads", downloaderFolder: "", tmdbLanguage: "en-US", subtitleLang: "en", reduceMotion: false, playerSource: "vidsrc", playerHud: "auto" };
  const getSettings = () => ({ ...defaults, ...read("cj_settings", {}) });

  let partySocket = null;
  const dlCancelled = new Set();
  const dlTimers = new Map();
  // The native DownloadManager plugin (registered in MainActivity) keeps
  // downloads running after the app is closed. Only direct files can use it.
  let nativeDl = null;
  const nativeDownloader = () => {
    if (!Capacitor.isNativePlatform()) return null;
    if (nativeDl === null) {
      try {
        nativeDl = Capacitor.registerPlugin("SystemDownload");
      } catch {
        nativeDl = false;
      }
    }
    return nativeDl || null;
  };

  window.cj = {
    // shell
    minimize() {}, toggleMaximize() {}, close() {}, isMaximized: async () => false,
    // never hand a URL to a browser - ad pages use this to escape the app
    openExternal: async () => ({ ok: false, blocked: true }),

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

    // downloads: tracked with live progress and shown on the Downloads page.
    // Direct files use the system DownloadManager, which keeps downloading after
    // the app is closed (with a notification). HLS playlists are merged in the
    // page instead, so they only progress while the app is open. Saved files go
    // to Documents/CJStream when writable, else the app's external folder.
    startDownload: async ({ url, title }) => {
      const safe = (title || "video").replace(/[^\w\- ]/g, "_");
      const id = `dl_${Date.now()}`;
      const readList = () => read("cj_downloads", []);
      const writeList = (list) => write("cj_downloads", list);
      const update = (patch) => {
        const next = readList().map((x) => (x.id === id ? { ...x, ...patch } : x));
        writeList(next);
        fire("download", next.find((x) => x.id === id));
        return next.find((x) => x.id === id);
      };
      writeList([{ id, title: title || safe, url, status: "downloading", progress: 0, ts: Date.now() }, ...readList()]);
      fire("download", { id, title: title || safe, url, status: "downloading", progress: 0, ts: Date.now() });

      const save = async (name, data) => {
        // Plain web / iPad Safari: the Filesystem web implementation writes to
        // IndexedDB, where the user can never find the file. Trigger a normal
        // download instead so Safari/Files keeps it.
        if (!Capacitor.isNativePlatform()) {
          const bin = atob(data);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          const blobUrl = URL.createObjectURL(new Blob([bytes]));
          const a = document.createElement("a");
          a.href = blobUrl;
          a.download = name;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
          return { uri: name };
        }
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

      const isHls = /\.m3u8/i.test(url);
      const system = isHls ? null : nativeDownloader();
      if (system) {
        // background-capable download: ask first, then hand it to Android
        const ok = window.confirm("This download will continue in the background after you close the app.\n\nStart it?");
        if (!ok) {
          update({ status: "cancelled" });
          return { ok: false, error: "cancelled" };
        }
        try {
          const ext = new URL(url).pathname.match(/\.\w+$/)?.[0] || ".mp4";
          const res = await system.enqueue({ url, filename: `${safe}${ext}`, title: title || safe });
          update({ system: true, nativeId: res.id });
          const timer = setInterval(async () => {
            try {
              const st = await system.query({ id: res.id });
              const total = Number(st.total) || 0;
              const done = Number(st.downloaded) || 0;
              update({
                progress: total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0,
                status: st.status || "downloading",
              });
              if (st.status === "completed" || st.status === "error") clearInterval(timer);
            } catch {
              clearInterval(timer);
            }
          }, 2000);
          dlTimers.set(id, timer);
          return { ok: true, id };
        } catch {
          // plugin refused - fall through to the in-app download
        }
      }

      try {
        if (isHls) {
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
          for (let i = 0; i < segs.length; i++) {
            if (dlCancelled.has(id)) throw new Error("cancelled");
            chunks.push(new Uint8Array(await (await fetch(new URL(segs[i], base))).arrayBuffer()));
            update({ progress: Math.round(((i + 1) / segs.length) * 95) });
          }
          const merged = new Uint8Array(chunks.reduce((a, c) => a + c.length, 0));
          let off = 0;
          for (const c of chunks) { merged.set(c, off); off += c.length; }
          let bin = "";
          for (let i = 0; i < merged.length; i += 0x8000) bin += String.fromCharCode.apply(null, merged.subarray(i, i + 0x8000));
          const res = await save(`${safe}.ts`, btoa(bin));
          update({ status: "completed", progress: 100, filePath: res.uri });
          return { ok: true, id: res.uri };
        }
        // in-app progress for direct files (only when the system downloader is unavailable)
        const res = await fetch(url);
        const total = Number(res.headers.get("content-length")) || 0;
        const reader = res.body.getReader();
        const chunks = [];
        let received = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (dlCancelled.has(id)) throw new Error("cancelled");
          chunks.push(value);
          received += value.length;
          update({ progress: total ? Math.min(95, Math.round((received / total) * 95)) : 0 });
        }
        const blob = new Blob(chunks);
        const b64 = await new Promise((resolve) => {
          const r = new FileReader();
          r.onloadend = () => resolve(String(r.result).split(",")[1]);
          r.readAsDataURL(blob);
        });
        const ext = new URL(url).pathname.match(/\.\w+$/)?.[0] || ".mp4";
        const saved = await save(`${safe}${ext}`, b64);
        update({ status: "completed", progress: 100, filePath: saved.uri });
        return { ok: true, id: saved.uri };
      } catch (e) {
        update({ status: "error", error: e.message });
        return { ok: false, error: e.message };
      }
    },
    listDownloads: async () => read("cj_downloads", []),
    cancelDownload: async (id) => {
      dlCancelled.add(id);
      clearInterval(dlTimers.get(id));
      dlTimers.delete(id);
      const entry = read("cj_downloads", []).find((x) => x.id === id);
      if (entry?.nativeId) {
        try {
          await nativeDownloader()?.remove({ id: entry.nativeId });
        } catch {}
      }
      const next = read("cj_downloads", []).map((x) => (x.id === id ? { ...x, status: "cancelled" } : x));
      write("cj_downloads", next);
      fire("download", next.find((x) => x.id === id));
    },
    deleteDownload: async (id) => {
      dlCancelled.add(id);
      clearInterval(dlTimers.get(id));
      dlTimers.delete(id);
      const next = read("cj_downloads", []).filter((x) => x.id !== id);
      write("cj_downloads", next);
      return next;
    },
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

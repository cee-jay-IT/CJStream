// CJ Stream - torrent engine (WebTorrent) with streaming server per torrent
const { app, ipcMain } = require("electron");
const fs = require("fs");
const path = require("path");
const storage = require("./storage");

let WebTorrent = null;
let client = null;
let clientPromise = null;
let getMainWindow = () => null;
const streams = new Map(); // infoHash -> { server, port }

const torrentsFile = () => path.join(app.getPath("userData"), "torrents.json");

function loadSaved() {
  try {
    return JSON.parse(fs.readFileSync(torrentsFile(), "utf8"));
  } catch {
    return [];
  }
}

function saveTorrents() {
  try {
    if (!client) return;
    const saved = client.torrents.map((t) => ({
      magnet: t.magnetURI,
      addedAt: t.__cjAddedAt || Date.now(),
    }));
    fs.writeFileSync(torrentsFile(), JSON.stringify(saved, null, 2));
  } catch {}
}

function sendProgress(payload) {
  const mw = getMainWindow();
  if (mw && !mw.isDestroyed()) mw.webContents.send("torrent-progress", payload);
}

function torrentSummary(t) {
  return {
    id: t.infoHash,
    name: t.name,
    magnet: t.magnetURI,
    progress: t.progress,
    downloadSpeed: t.downloadSpeed,
    uploadSpeed: t.uploadSpeed,
    numPeers: t.numPeers,
    downloaded: t.downloaded,
    length: t.length,
    done: t.done,
    files: t.files.map((f, i) => ({ index: i, name: f.name, length: f.length, progress: f.progress })),
  };
}

function ensureStream(t) {
  if (streams.has(t.infoHash)) return streams.get(t.infoHash);
  const server = t.createServer();
  server.listen(0, "127.0.0.1");
  const entry = { server, port: null };
  server.on("listening", () => (entry.port = server.address().port));
  streams.set(t.infoHash, entry);
  return entry;
}

function addTorrent(input) {
  const settings = storage.getSettings();
  const dir = path.join(settings.downloadDir, "Torrents");
  fs.mkdirSync(dir, { recursive: true });
  const t = client.add(input, { path: dir });
  t.__cjAddedAt = Date.now();
  let lastEmit = 0;
  const tick = () => {
    const now = Date.now();
    if (now - lastEmit > 800 || t.done) {
      lastEmit = now;
      sendProgress(torrentSummary(t));
    }
  };
  t.on("download", tick);
  t.on("done", () => {
    saveTorrents();
    sendProgress(torrentSummary(t));
  });
  t.on("metadata", () => {
    saveTorrents();
    sendProgress(torrentSummary(t));
  });
  t.on("error", (e) => sendProgress({ id: t.infoHash, error: e.message }));
  return { ok: true, id: t.infoHash };
}

async function getClient() {
  if (!clientPromise) {
    clientPromise = (async () => {
      const mod = await import("webtorrent");
      WebTorrent = mod.default;
      client = new WebTorrent();
      for (const item of loadSaved()) {
        try {
          addTorrent(item.magnet);
        } catch {}
      }
      return client;
    })();
  }
  return clientPromise;
}

function register(options = {}) {
  getMainWindow = options.getMainWindow || (() => null);
  // warm the client in the background; individual handlers await it
  getClient().catch((e) => console.error("[cj] webtorrent init failed:", e));

  ipcMain.handle("torrent:add", async (_, { magnet, torrentPath }) => {
    await getClient();
    if (torrentPath) {
      if (!fs.existsSync(torrentPath)) return { ok: false, error: "torrent file not found" };
      return addTorrent(torrentPath);
    }
    if (!magnet) return { ok: false, error: "no magnet" };
    return addTorrent(magnet);
  });

  ipcMain.handle("torrent:list", async () => {
    await getClient();
    return client ? client.torrents.map((t) => torrentSummary(t)) : [];
  });

  ipcMain.handle("torrent:remove", async (_, id) => {
    await getClient();
    const t = client?.get(id);
    if (!t) return { ok: false };
    const stream = streams.get(id);
    if (stream) {
      try {
        stream.server.close();
      } catch {}
      streams.delete(id);
    }
    return new Promise((resolve) =>
      client.remove(id, { destroyStore: false }, (err) => {
        saveTorrents();
        resolve({ ok: !err, error: err ? String(err) : null });
      })
    );
  });

  ipcMain.handle("torrent:files", async (_, id) => {
    await getClient();
    const t = client?.get(id);
    if (!t) return [];
    return t.files.map((f, i) => ({ index: i, name: f.name, length: f.length, progress: f.progress }));
  });

  ipcMain.handle("torrent:stream-url", async (_, { id, fileIndex }) => {
    await getClient();
    const t = client?.get(id);
    if (!t) return null;
    const entry = ensureStream(t);
    if (entry.port) return `http://127.0.0.1:${entry.port}/${fileIndex}`;
    return new Promise((resolve) => {
      entry.server.once("listening", () => resolve(`http://127.0.0.1:${entry.port}/${fileIndex}`));
      setTimeout(() => resolve(null), 4000);
    });
  });

  app.on("before-quit", () => {
    try {
      client?.destroy();
    } catch {}
  });
}

module.exports = { register };

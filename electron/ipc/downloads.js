// CJ Stream - download manager (HLS via vid-dl/ffmpeg, direct mp4 via http)
const { app, ipcMain } = require("electron");
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const https = require("https");
const http = require("http");
const crypto = require("crypto");
const storage = require("./storage");

let downloads = [];
let getMainWindow = () => null;
const activeProcs = new Map();

const downloadsFile = () => path.join(app.getPath("userData"), "downloads.json");

function loadDownloads() {
  try {
    downloads = JSON.parse(fs.readFileSync(downloadsFile(), "utf8"));
  } catch {
    downloads = [];
  }
}

function saveDownloads() {
  try {
    fs.writeFileSync(downloadsFile(), JSON.stringify(downloads, null, 2));
  } catch {}
}

function sendProgress(update) {
  const mw = getMainWindow();
  if (mw && !mw.isDestroyed()) mw.webContents.send("download-progress", update);
}

function safeName(name) {
  return String(name || "download").replace(/[<>:"/\\|?*\u0000-\u001F]/g, "_").trim().slice(0, 120) || "download";
}

function findDownloaderBinary(folder) {
  try {
    const entries = fs.readdirSync(folder);
    const exe = entries.find((e) => e.toLowerCase().endsWith(".exe"));
    return exe ? path.join(folder, exe) : null;
  } catch {
    return null;
  }
}

function updateEntry(id, patch) {
  const idx = downloads.findIndex((d) => d.id === id);
  if (idx === -1) return null;
  downloads[idx] = { ...downloads[idx], ...patch };
  saveDownloads();
  sendProgress(downloads[idx]);
  return downloads[idx];
}

function startHlsDownload(entry, binaryPath, settings) {
  const args = [
    "--cli",
    entry.url,
    "-f",
    "mp4 (with Audio)",
    "-r",
    "best",
    "-b",
    "320",
    "-n",
    safeName(entry.title),
    "-d",
    settings.downloadDir,
  ];
  fs.mkdirSync(settings.downloadDir, { recursive: true });
  const proc = spawn(binaryPath, args, { stdio: ["ignore", "pipe", "pipe"] });
  activeProcs.set(entry.id, proc);

  let lastPct = -1;
  const handleLine = (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    const m = trimmed.match(/(\d{1,3}(?:\.\d+)?)\s*%/);
    if (m) {
      const pct = Math.min(100, parseFloat(m[1]));
      if (Math.abs(pct - lastPct) >= 1) {
        lastPct = pct;
        updateEntry(entry.id, { progress: pct, status: pct >= 100 ? "processing" : "downloading" });
      }
    }
    const merger = trimmed.match(/\[Merger\]\s+(?:output path|Output:)\s*(.+)$/i);
    if (merger) updateEntry(entry.id, { filePath: merger[1].trim() });
  };

  let buf = "";
  const onData = (chunk) => {
    buf += chunk.toString();
    const lines = buf.split(/\r?\n|\r/);
    buf = lines.pop();
    lines.forEach(handleLine);
  };
  proc.stdout.on("data", onData);
  proc.stderr.on("data", onData);
  proc.on("close", (code) => {
    activeProcs.delete(entry.id);
    if (code === 0) {
      const cur = downloads.find((d) => d.id === entry.id);
      let filePath = cur?.filePath;
      if (!filePath) {
        try {
          const files = fs
            .readdirSync(settings.downloadDir)
            .filter((f) => f.endsWith(".mp4"))
            .map((f) => ({ f, t: fs.statSync(path.join(settings.downloadDir, f)).mtimeMs }))
            .sort((a, b) => b.t - a.t);
          if (files[0]) filePath = path.join(settings.downloadDir, files[0].f);
        } catch {}
      }
      updateEntry(entry.id, { status: "completed", progress: 100, filePath });
    } else {
      updateEntry(entry.id, { status: "error", error: `downloader exited with code ${code}` });
    }
  });
}

function startDirectDownload(entry, settings) {
  fs.mkdirSync(settings.downloadDir, { recursive: true });
  const ext = path.extname(new URL(entry.url).pathname) || ".mp4";
  const target = path.join(settings.downloadDir, safeName(entry.title) + ext);
  const tmp = target + ".part";

  const step = (url, hops = 0) => {
    if (hops > 10) return updateEntry(entry.id, { status: "error", error: "too many redirects" });
    const lib = url.startsWith("https") ? https : http;
    const req = lib.get(url, { headers: { "User-Agent": "Mozilla/5.0" } }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        return step(new URL(res.headers.location, url).toString(), hops + 1);
      }
      if (res.statusCode !== 200) {
        res.resume();
        return updateEntry(entry.id, { status: "error", error: `HTTP ${res.statusCode}` });
      }
      const total = parseInt(res.headers["content-length"] || "0", 10);
      let received = 0;
      const out = fs.createWriteStream(tmp);
      res.on("data", (chunk) => {
        received += chunk.length;
        if (total) {
          const pct = Math.min(99, Math.round((received / total) * 100));
          if (pct !== entry._lastPct) {
            entry._lastPct = pct;
            updateEntry(entry.id, { progress: pct, status: "downloading" });
          }
        }
      });
      res.pipe(out);
      out.on("finish", () => {
        try {
          fs.renameSync(tmp, target);
          updateEntry(entry.id, { status: "completed", progress: 100, filePath: target });
        } catch (e) {
          updateEntry(entry.id, { status: "error", error: e.message });
        }
      });
    });
    req.on("error", (e) => updateEntry(entry.id, { status: "error", error: e.message }));
    activeProcs.set(entry.id, req);
  };
  step(entry.url);
}

function register(options = {}) {
  getMainWindow = options.getMainWindow || (() => null);
  loadDownloads();

  ipcMain.handle("download:start", async (_, { url, title, mediaId }) => {
    if (!url) return { ok: false, error: "no url" };
    const settings = storage.getSettings();
    const entry = {
      id: crypto.randomUUID(),
      url,
      title: safeName(title || "download"),
      mediaId: mediaId || null,
      status: "queued",
      progress: 0,
      startedAt: Date.now(),
      completedAt: null,
      filePath: null,
      error: null,
    };
    downloads.unshift(entry);
    saveDownloads();
    sendProgress(entry);

    const isHls = /\.m3u8/i.test(url) || /\.mpd/i.test(url);
    if (isHls) {
      const binary = findDownloaderBinary(settings.downloaderFolder);
      if (!binary) {
        updateEntry(entry.id, { status: "error", error: "downloader not configured (Settings → Downloader folder)" });
        return { ok: false, error: "downloader not configured" };
      }
      startHlsDownload(entry, binary, settings);
    } else {
      startDirectDownload(entry, settings);
    }
    return { ok: true, id: entry.id };
  });

  ipcMain.handle("download:list", () => downloads);
  ipcMain.handle("download:cancel", (_, id) => {
    const proc = activeProcs.get(id);
    if (proc) {
      try {
        proc.kill();
      } catch {}
      activeProcs.delete(id);
    }
    return updateEntry(id, { status: "cancelled" });
  });
  ipcMain.handle("download:delete", (_, id) => {
    const d = downloads.find((x) => x.id === id);
    if (d?.filePath && fs.existsSync(d.filePath)) {
      try {
        fs.unlinkSync(d.filePath);
      } catch {}
    }
    downloads = downloads.filter((x) => x.id !== id);
    saveDownloads();
    return downloads;
  });
}

module.exports = { register };

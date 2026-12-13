// CJ Stream - extension (plugin) host.
// JS extensions live in %APPDATA%/cjstream/extensions/<name>/ with manifest.json + index.js.
// This is a desktop-friendly JS API: Seanime-style JS extensions can be ported to it.
// (Aniyomi extensions are Kotlin/JVM and cannot execute in Electron directly.)
const { app, ipcMain, shell, dialog } = require("electron");
const fs = require("fs");
const path = require("path");

const extDir = () => path.join(app.getPath("userData"), "extensions");
const loaded = new Map(); // id -> { meta, plugin }

function ensureDir() {
  fs.mkdirSync(extDir(), { recursive: true });
}

function sdk() {
  const timeout = 20000;
  const get = (url, opts = {}) => fetch(url, { ...opts, signal: AbortSignal.timeout(timeout) });
  return {
    fetchText: async (url, opts) => (await get(url, opts)).text(),
    fetchJson: async (url, opts) => (await get(url, opts)).json(),
    log: (...a) => console.log("[ext]", ...a),
    warn: (...a) => console.warn("[ext]", ...a),
  };
}

function loadAll() {
  ensureDir();
  loaded.clear();
  const errors = [];
  for (const name of fs.readdirSync(extDir())) {
    const dir = path.join(extDir(), name);
    try {
      if (!fs.statSync(dir).isDirectory()) continue;
      const manifestPath = path.join(dir, "manifest.json");
      const entryPath = path.join(dir, "index.js");
      if (!fs.existsSync(manifestPath) || !fs.existsSync(entryPath)) continue;
      const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
      delete require.cache[require.resolve(entryPath)];
      let mod = require(entryPath);
      if (typeof mod === "function") mod = mod(sdk());
      const meta = {
        id: manifest.id || name,
        name: manifest.name || name,
        label: manifest.label || manifest.name || name,
        version: manifest.version || "0.0.0",
        description: manifest.description || "",
        types: manifest.types || ["movie", "tv", "anime"],
        folder: dir,
      };
      loaded.set(meta.id, { meta, plugin: { ...mod, ...meta } });
    } catch (e) {
      errors.push(`${name}: ${e.message}`);
    }
  }
  return { extensions: [...loaded.values()].map((v) => v.meta), errors };
}

async function getSources(args) {
  const out = [];
  for (const { meta, plugin } of loaded.values()) {
    if (!meta.types.includes(args.kind)) continue;
    if (typeof plugin.getSources !== "function") continue;
    try {
      const sources = await plugin.getSources({ ...args, sdk: sdk() });
      for (const s of sources || []) {
        out.push({ ...s, plugin: meta.label, pluginId: meta.id });
      }
    } catch (e) {
      out.push({ label: `${meta.label} (error)`, error: e.message, plugin: meta.label, pluginId: meta.id });
    }
  }
  return out;
}

function register() {
  loadAll();

  ipcMain.handle("extensions:list", () => {
    const { extensions, errors } = loadAll();
    return { dir: extDir(), extensions, errors };
  });
  ipcMain.handle("extensions:reload", () => {
    const { extensions, errors } = loadAll();
    return { dir: extDir(), extensions, errors };
  });
  ipcMain.handle("extensions:open-folder", () => {
    ensureDir();
    shell.openPath(extDir());
    return extDir();
  });
  ipcMain.handle("extensions:remove", (_, id) => {
    const entry = loaded.get(id);
    if (entry) {
      fs.rmSync(entry.meta.folder, { recursive: true, force: true });
      loaded.delete(id);
    }
    return { extensions: [...loaded.values()].map((v) => v.meta) };
  });
  ipcMain.handle("extensions:install", async () => {
    const res = await dialog.showOpenDialog({ properties: ["openFile"], filters: [{ name: "Extension zip", extensions: ["zip"] }] });
    if (res.canceled) return { ok: false };
    return installZip(res.filePaths[0]);
  });
  ipcMain.handle("extensions:sources", (_, args) => getSources(args));
}

async function installZip(zipPath) {
  // Node 22+ has zlib; use a minimal zip extractor via PowerShell Expand-Archive fallback
  const { execFile } = require("child_process");
  const target = path.join(extDir(), path.basename(zipPath, ".zip"));
  fs.mkdirSync(target, { recursive: true });
  return new Promise((resolve) => {
    execFile("powershell", ["-NoProfile", "-Command", `Expand-Archive -LiteralPath '${zipPath}' -DestinationPath '${target}' -Force`], (err) => {
      if (err) return resolve({ ok: false, error: err.message });
      const { extensions, errors } = loadAll();
      resolve({ ok: true, extensions, errors });
    });
  });
}

module.exports = { register };

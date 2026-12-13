// CJ Stream - Nuvio plugin host (Electron wiring).
// Nuvio-format plugins live in %APPDATA%/cjstream/nuvio/<plugin>/ with a
// manifest.json and the JS file it points at. ClipBox runs the same format,
// so its providers can be dropped in here unchanged.
const { app, ipcMain, shell, dialog } = require("electron");
const fs = require("fs");
const path = require("path");
const runtime = require("./nuvioRuntime");

const pluginDir = () => path.join(app.getPath("userData"), "nuvio");

function ensureDir() {
  fs.mkdirSync(pluginDir(), { recursive: true });
}

// Collect provider entries from every installed plugin folder.
function loadEntries() {
  ensureDir();
  const entries = [];
  const errors = [];
  for (const name of fs.readdirSync(pluginDir())) {
    const dir = path.join(pluginDir(), name);
    try {
      if (!fs.statSync(dir).isDirectory()) continue;
      const manifestPath = path.join(dir, "manifest.json");
      if (!fs.existsSync(manifestPath)) continue;
      entries.push(...runtime.readManifest(manifestPath).map((e) => ({ ...e, folder: dir })));
    } catch (e) {
      errors.push(`${name}: ${e.message}`);
    }
  }
  return { entries, errors };
}

function listPlugins() {
  const { entries, errors } = loadEntries();
  const plugins = entries.map((e) => ({
    id: e.id,
    name: e.name,
    types: e.supportedTypes,
    folder: e.folder,
  }));
  return { dir: pluginDir(), plugins, errors };
}

function register() {
  ipcMain.handle("nuvio:list", () => listPlugins());
  ipcMain.handle("nuvio:reload", () => listPlugins());
  ipcMain.handle("nuvio:open-folder", () => {
    ensureDir();
    shell.openPath(pluginDir());
    return pluginDir();
  });
  ipcMain.handle("nuvio:remove", (_, id) => {
    const { entries } = loadEntries();
    const entry = entries.find((e) => e.id === id);
    if (entry) fs.rmSync(entry.folder, { recursive: true, force: true });
    return listPlugins();
  });
  ipcMain.handle("nuvio:install", async () => {
    const res = await dialog.showOpenDialog({ properties: ["openFile"], filters: [{ name: "Nuvio plugin zip", extensions: ["zip"] }] });
    if (res.canceled) return { ok: false };
    return installZip(res.filePaths[0]);
  });
  ipcMain.handle("nuvio:sources", async (_, args = {}) => {
    const { entries } = loadEntries();
    const kind = args.kind === "anime" ? args.mediaType || "tv" : args.kind;
    const mediaType = kind === "tv" ? "tv" : "movie";
    const eligible = entries.filter((e) => e.supportedTypes.includes(mediaType) || e.supportedTypes.includes("anime"));
    if (!eligible.length || !args.id) return { sources: [], errors: [] };
    const { sources, errors } = await runtime.runAll(eligible, {
      id: args.id,
      mediaType,
      season: args.season ?? null,
      episode: args.episode ?? null,
    });
    return { sources, errors };
  });
}

async function installZip(zipPath) {
  const { execFile } = require("child_process");
  const target = path.join(pluginDir(), path.basename(zipPath, ".zip"));
  fs.mkdirSync(target, { recursive: true });
  return new Promise((resolve) => {
    execFile("powershell", ["-NoProfile", "-Command", `Expand-Archive -LiteralPath '${zipPath}' -DestinationPath '${target}' -Force`], (err) => {
      if (err) return resolve({ ok: false, error: err.message });
      resolve({ ok: true, ...listPlugins() });
    });
  });
}

module.exports = { register };

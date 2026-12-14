// CJ Stream - settings + library storage (local JSON files)
const { app, ipcMain, dialog } = require("electron");
const fs = require("fs");
const path = require("path");

const settingsFile = () => path.join(app.getPath("userData"), "settings.json");
const libraryFile = () => path.join(app.getPath("userData"), "library.json");

const DOWNLOADER_CANDIDATES = [
  "C:\\Users\\IMPEX TILES\\3D Objects\\Apps & Installers\\Apps\\vid-dl",
];

function findDownloader() {
  for (const c of DOWNLOADER_CANDIDATES) {
    try {
      if (fs.existsSync(path.join(c, "_internal"))) return c;
    } catch {}
  }
  return "";
}

const DEFAULTS = () => ({
  theme: "dark",
  downloadDir: path.join(app.getPath("videos"), "CJStream"),
  downloaderFolder: findDownloader(),
  tmdbLanguage: "en-US",
  subtitleLang: "en",
  reduceMotion: false,
  playerSource: "vidsrc",
  playerHud: "auto",
});

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

function getSettings() {
  return { ...DEFAULTS(), ...readJson(settingsFile(), {}) };
}

function setSettings(patch) {
  const next = { ...getSettings(), ...patch };
  writeJson(settingsFile(), next);
  return next;
}

function getLibrary() {
  return readJson(libraryFile(), { saved: [], history: [], progress: {} });
}

function setLibrary(data) {
  writeJson(libraryFile(), data);
  return data;
}

function register() {
  ipcMain.handle("settings:get", () => getSettings());
  ipcMain.handle("settings:set", (_, patch) => setSettings(patch));
  ipcMain.handle("dialog:pick-folder", async () => {
    const res = await dialog.showOpenDialog({ properties: ["openDirectory", "createDirectory"] });
    return res.canceled ? null : res.filePaths[0];
  });
  ipcMain.handle("library:get", () => getLibrary());
  ipcMain.handle("library:set", (_, data) => setLibrary(data));
}

module.exports = { register, getSettings, setSettings, getLibrary, setLibrary };

// CJ Stream - Electron main process
const { app, BrowserWindow, ipcMain, session } = require("electron");
const path = require("path");

const storage = require("./ipc/storage");
const metadata = require("./ipc/metadata");
const downloads = require("./ipc/downloads");
const torrents = require("./ipc/torrents");
const mediaServer = require("./ipc/mediaServer");
const extensions = require("./ipc/extensions");
const party = require("./ipc/party");
const subtitles = require("./ipc/subtitles");
const allmanga = require("./ipc/allmanga");
const hianime = require("./ipc/hianime");
const nuvio = require("./ipc/nuvio");
const adblock = require("./ipc/adblock");

let mainWindow = null;
let playerWindow = null;
let playerPreload = path.join(__dirname, "player-preload.js");

const getMainWindow = () => mainWindow;
const getPlayerWindow = () => playerWindow;

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 980,
    minHeight: 620,
    show: false,
    backgroundColor: "#000000",
    frame: false,
    titleBarStyle: "hidden",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
      spellcheck: false,
    },
  });

  mainWindow.once("ready-to-show", () => mainWindow.show());
  mainWindow.on("closed", () => (mainWindow = null));

  if (process.env.CJ_DEV_SERVER) {
    mainWindow.loadURL(process.env.CJ_DEV_SERVER);
  } else {
    mainWindow.loadFile(path.join(__dirname, "..", "dist", "index.html"));
  }
}

// -- Player window -----------------------------------------------------------
// Loads embed pages (movie/series sources) or direct player pages (anime).
// The session sniffs media URLs (m3u8/mp4) so the user can download what plays.
function openPlayerWindow({ url, title }) {
  if (playerWindow && !playerWindow.isDestroyed()) {
    playerWindow.loadURL(url);
    playerWindow.setTitle(title || "CJ Stream Player");
    playerWindow.focus();
    return { ok: true };
  }

  playerWindow = new BrowserWindow({
    width: 960,
    height: 600,
    minWidth: 480,
    minHeight: 300,
    backgroundColor: "#000000",
    frame: false,
    titleBarStyle: "hidden",
    title: title || "CJ Stream Player",
    webPreferences: {
      partition: "persist:player",
      preload: playerPreload,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  playerWindow.on("closed", () => {
    playerWindow = null;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send("player-closed");
    }
  });

  playerWindow.loadURL(url);
  return { ok: true };
}

function setupPlayerSession() {
  const playerSession = session.fromPartition("persist:player");
  blockAdsInSession(playerSession);
  app.on("web-contents-created", (_, contents) => {
    const type = contents.getType();
    if (type === "webview" || type === "window") hardenWebContents(contents);
  });
  const mediaUrls = ["*://*/*.m3u8*", "*://*/*.mp4*", "*://*/*.mpd*"];
  const captured = [];
  playerSession.webRequest.onBeforeRequest({ urls: mediaUrls }, (details, cb) => {
    const u = details.url;
    const isMedia = /\.(m3u8|mp4|mpd)(\?|$|#)/i.test(u) || u.includes("m3u8");
    if (isMedia && !captured.find((c) => c.url === u)) {
      captured.push({ url: u, ts: Date.now() });
      if (captured.length > 30) captured.shift();
      if (playerWindow && !playerWindow.isDestroyed()) {
        playerWindow.webContents.send("media-captured", { url: u });
      }
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("media-captured", { url: u });
      }
    }
    cb({});
  });
}

// -- Ad blocking + popup blocking for embedded players ------------------------
const AD_HOSTS = [
  "*://*.doubleclick.net/*", "*://*.googlesyndication.com/*", "*://*.googleadservices.com/*",
  "*://*.adnxs.com/*", "*://*.popads.net/*", "*://*.popcash.net/*", "*://*.propellerads.com/*",
  "*://*.onclickads.net/*", "*://*.revcontent.com/*", "*://*.taboola.com/*", "*://*.outbrain.com/*",
  "*://*.zedo.com/*", "*://*.trafficjunky.net/*", "*://*.juicyads.com/*", "*://*.exoclick.com/*",
  "*://*.histats.com/*", "*://*.cloudflareinsights.com/*", "*://*.usrpubtrk.com/*",
  "*://*/*/ads/*", "*://*/ad-frame*", "*://*/popunder*",
];

function hardenWebContents(contents) {
  contents.setWindowOpenHandler(() => ({ action: "deny" }));
  contents.on("will-navigate", (e, url) => {
    // keep the embed on its own origin; never hand a redirect to a browser
    const allowed = contents.__cjAllowedOrigin;
    if (allowed && !url.startsWith(allowed)) {
      e.preventDefault();
    }
  });
  contents.on("will-attach-webview", (e, webPreferences) => {
    delete webPreferences.preload;
    webPreferences.nodeIntegration = false;
    webPreferences.contextIsolation = true;
  });
}

function blockAdsInSession(sess) {
  sess.webRequest.onBeforeRequest({ urls: AD_HOSTS }, (details, cb) => cb({ cancel: true }));
}

// -- IPC: windows -------------------------------------------------------------
ipcMain.handle("window:minimize", () => mainWindow?.minimize());
ipcMain.handle("window:toggle-maximize", () => {
  if (!mainWindow) return;
  mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize();
});
ipcMain.handle("window:close", () => mainWindow?.close());
ipcMain.handle("window:is-maximized", () => (mainWindow ? mainWindow.isMaximized() : false));
ipcMain.handle("player:open", (_, args) => openPlayerWindow(args));
ipcMain.handle("player:close", () => playerWindow?.close());
ipcMain.handle("player:minimize", () => playerWindow?.minimize());
ipcMain.handle("player:toggle-maximize", () => {
  if (!playerWindow) return;
  playerWindow.isMaximized() ? playerWindow.unmaximize() : playerWindow.maximize();
});
ipcMain.handle("player:set-always-on-top", (_, flag) => playerWindow?.setAlwaysOnTop(!!flag));
// deliberately does NOT launch a browser: ad pages try to redirect users out
ipcMain.handle("shell:open-external", () => ({ ok: false, blocked: true }));

// -- App lifecycle ------------------------------------------------------------
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    setupPlayerSession();
    const safe = (name, fn) => {
      try {
        fn();
      } catch (e) {
        console.error(`[cj] failed to register ${name}:`, e);
      }
    };
    safe("storage", () => storage.register({ getMainWindow }));
    safe("metadata", () => metadata.register());
    safe("downloads", () => downloads.register({ getMainWindow }));
    safe("torrents", () => torrents.register({ getMainWindow }));
    safe("mediaServer", () => mediaServer.register());
    safe("extensions", () => extensions.register());
    safe("party", () => party.register({ getMainWindow }));
    safe("subtitles", () => subtitles.register());
    safe("allmanga", () => allmanga.register());
    safe("hianime", () => hianime.register());
    safe("nuvio", () => nuvio.register());
    safe("adblock", () => adblock.register());
    createMainWindow();
  });

  app.on("window-all-closed", () => app.quit());
}

// CJ Stream - preload for the main window
const { contextBridge, ipcRenderer } = require("electron");

const on = (channel, cb) => {
  const handler = (_, payload) => cb(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
};

contextBridge.exposeInMainWorld("cj", {
  // window controls
  minimize: () => ipcRenderer.invoke("window:minimize"),
  toggleMaximize: () => ipcRenderer.invoke("window:toggle-maximize"),
  close: () => ipcRenderer.invoke("window:close"),
  isMaximized: () => ipcRenderer.invoke("window:is-maximized"),

  // settings
  getSettings: () => ipcRenderer.invoke("settings:get"),
  setSettings: (patch) => ipcRenderer.invoke("settings:set", patch),
  pickFolder: () => ipcRenderer.invoke("dialog:pick-folder"),

  // metadata
  tmdb: (path) => ipcRenderer.invoke("metadata:tmdb", path),
  anilist: (query, variables) => ipcRenderer.invoke("metadata:anilist", { query, variables }),

  // player
  openPlayer: (args) => ipcRenderer.invoke("player:open", args),
  closePlayer: () => ipcRenderer.invoke("player:close"),
  setAlwaysOnTop: (flag) => ipcRenderer.invoke("player:set-always-on-top", flag),
  openExternal: (url) => ipcRenderer.invoke("shell:open-external", url),
  onMediaCaptured: (cb) => on("media-captured", cb),
  onPlayerClosed: (cb) => on("player-closed", cb),

  // anime (AllManga resolver from Streambert, GPL-3.0)
  resolveAllmanga: (args) => ipcRenderer.invoke("resolve-allmanga", args),
  setPlayerVideo: (args) => ipcRenderer.invoke("set-player-video", args),
  resolveHianime: (args) => ipcRenderer.invoke("resolve-hianime", args),
  setPlayerVideoHianime: (args) => ipcRenderer.invoke("set-player-video-hianime", args),

  // library
  getLibrary: () => ipcRenderer.invoke("library:get"),
  setLibrary: (data) => ipcRenderer.invoke("library:set", data),

  // downloads
  startDownload: (args) => ipcRenderer.invoke("download:start", args),
  listDownloads: () => ipcRenderer.invoke("download:list"),
  cancelDownload: (id) => ipcRenderer.invoke("download:cancel", id),
  deleteDownload: (id) => ipcRenderer.invoke("download:delete", id),
  onDownloadProgress: (cb) => on("download-progress", cb),

  // torrents
  addTorrent: (args) => ipcRenderer.invoke("torrent:add", args),
  listTorrents: () => ipcRenderer.invoke("torrent:list"),
  removeTorrent: (id) => ipcRenderer.invoke("torrent:remove", id),
  torrentFiles: (id) => ipcRenderer.invoke("torrent:files", id),
  torrentStreamUrl: (args) => ipcRenderer.invoke("torrent:stream-url", args),
  onTorrentProgress: (cb) => on("torrent-progress", cb),

  // local media playback of finished downloads / torrent files
  mediaUrl: (filePath) => ipcRenderer.invoke("media:url", filePath),
  proxyStream: (args) => ipcRenderer.invoke("media:proxy-stream", args),

  // extensions (JS plugins)
  extensionsList: () => ipcRenderer.invoke("extensions:list"),
  extensionsReload: () => ipcRenderer.invoke("extensions:reload"),
  extensionsOpenFolder: () => ipcRenderer.invoke("extensions:open-folder"),
  extensionsRemove: (id) => ipcRenderer.invoke("extensions:remove", id),
  extensionsInstall: () => ipcRenderer.invoke("extensions:install"),
  extensionSources: (args) => ipcRenderer.invoke("extensions:sources", args),

  // nuvio plugins (the plugin format ClipBox runs)
  nuvioList: () => ipcRenderer.invoke("nuvio:list"),
  nuvioReload: () => ipcRenderer.invoke("nuvio:reload"),
  nuvioOpenFolder: () => ipcRenderer.invoke("nuvio:open-folder"),
  nuvioRemove: (id) => ipcRenderer.invoke("nuvio:remove", id),
  nuvioInstall: () => ipcRenderer.invoke("nuvio:install"),
  nuvioSources: (args) => ipcRenderer.invoke("nuvio:sources", args),

  // subtitles
  searchSubtitles: (args) => ipcRenderer.invoke("subtitles:search", args),
  fetchSubtitle: (args) => ipcRenderer.invoke("subtitles:fetch", args),

  // watch party
  partyStart: () => ipcRenderer.invoke("party:start"),
  partyJoin: (args) => ipcRenderer.invoke("party:join", args),
  partySend: (msg) => ipcRenderer.invoke("party:send", msg),
  partyLeave: () => ipcRenderer.invoke("party:leave"),
  onPartyEvent: (cb) => on("party-event", cb),
});

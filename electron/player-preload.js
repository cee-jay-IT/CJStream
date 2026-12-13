// CJ Stream - preload for the player window: title bar with drag region + controls
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("cjPlayer", {
  minimize: () => ipcRenderer.invoke("player:minimize"),
  toggleMaximize: () => ipcRenderer.invoke("player:toggle-maximize"),
  close: () => ipcRenderer.invoke("player:close"),
  setAlwaysOnTop: (flag) => ipcRenderer.invoke("player:set-always-on-top", flag),
  startDownload: (args) => ipcRenderer.invoke("download:start", args),
  onMediaCaptured: (cb) => {
    ipcRenderer.on("media-captured", (_, payload) => cb(payload));
  },
});

window.addEventListener("DOMContentLoaded", () => {
  if (document.getElementById("__cj_player_bar__")) return;
  const bar = document.createElement("div");
  bar.id = "__cj_player_bar__";
  bar.style.cssText = [
    "position:fixed", "top:0", "left:0", "right:0", "height:34px",
    "z-index:2147483647", "display:flex", "align-items:center",
    "background:#0a0a0a", "color:#cfcfcf",
    "font:600 11px 'Segoe UI',sans-serif", "letter-spacing:1.5px",
    "-webkit-app-region:drag", "user-select:none",
    "border-bottom:1px solid #1e1e1e",
  ].join(";");
  const label = document.createElement("div");
  label.textContent = "CJ STREAM";
  label.style.cssText = "flex:1;padding-left:12px;pointer-events:none;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;";
  bar.appendChild(label);

  const mk = (text, cb, tip) => {
    const b = document.createElement("button");
    b.textContent = text;
    b.title = tip || "";
    b.style.cssText = "width:44px;height:34px;border:none;background:transparent;color:#cfcfcf;font-size:13px;cursor:pointer;-webkit-app-region:no-drag;";
    b.onmouseenter = () => (b.style.background = "#222");
    b.onmouseleave = () => (b.style.background = "transparent");
    b.onclick = cb;
    bar.appendChild(b);
    return b;
  };
  const dl = mk("\u2B07", async () => {
    const last = window.__cjLastMediaUrl;
    if (!last) return;
    const name = prompt("Save as (file name):", document.title.replace(/[^\w\- ]+/g, "").trim() || "video");
    if (!name) return;
    await window.cjPlayer.startDownload({ url: last, title: name });
    dl.textContent = "\u2713";
    setTimeout(() => (dl.textContent = "\u2B07"), 1500);
  }, "Download captured media");
  const pin = mk("\u25CB", () => {
    pin.dataset.on = pin.dataset.on === "1" ? "0" : "1";
    window.cjPlayer.setAlwaysOnTop(pin.dataset.on === "1");
    pin.textContent = pin.dataset.on === "1" ? "\u25CF" : "\u25CB";
  }, "Always on top");
  mk("\u2013", () => window.cjPlayer.minimize());
  mk("\u25A1", () => window.cjPlayer.toggleMaximize());
  mk("\u2715", () => window.cjPlayer.close());

  window.cjPlayer.onMediaCaptured(({ url }) => {
    window.__cjLastMediaUrl = url;
    dl.style.color = "#fff";
  });

  document.documentElement.appendChild(bar);
  // keep page content below the bar
  const style = document.createElement("style");
  style.textContent = "html{margin-top:0}body{margin-top:34px !important}";
  document.documentElement.appendChild(style);
});

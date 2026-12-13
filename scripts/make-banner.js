// Renders the Android TV banner (320x180) to android/app/src/main/res/drawable/tv_banner.png
// using Electron's offscreen capture, the same way make-icon.js renders the launcher icon.
const { app, BrowserWindow } = require("electron");
const fs = require("fs");
const path = require("path");

const W = 320;
const H = 180;

const html = `<!doctype html><html><body style="margin:0;background:#000;width:${W}px;height:${H}px;display:flex;align-items:center;justify-content:center;gap:18px">
<svg width="86" height="56" viewBox="0 0 62 40" fill="none">
  <path d="M22 4 H8 V36 H22 V26 H16 V14 H22 Z" fill="#ffffff"/>
  <path d="M30 4 H54 V36 H36 V28 H42 V12 H30 Z" fill="#ffffff"/>
</svg>
<div style="color:#fff;font-family:'Segoe UI',Arial,sans-serif">
  <div style="font-size:34px;font-weight:700;letter-spacing:2px;line-height:1">CJ STREAM</div>
  <div style="font-size:13px;color:#9a9a9a;letter-spacing:1px;margin-top:6px">minimal. yours.</div>
</div></body></html>`;

app.commandLine.appendSwitch("disable-gpu");
app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: W,
    height: H,
    show: false,
    frame: false,
    transparent: false,
    webPreferences: { offscreen: true },
  });
  await win.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html));
  await new Promise((r) => setTimeout(r, 400));
  const image = await win.webContents.capturePage({ x: 0, y: 0, width: W, height: H });
  const out = path.join(__dirname, "..", "android", "app", "src", "main", "res", "drawable", "tv_banner.png");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, image.toPNG());
  console.log("banner written:", out, image.getSize());
  app.quit();
});

// Renders the CJ Stream icon to build/icon.png using Electron's offscreen capture.
const { app, BrowserWindow } = require("electron");
const fs = require("fs");
const path = require("path");

const SIZE = 512;

const html = `<!doctype html><html><body style="margin:0;background:#000;width:${SIZE}px;height:${SIZE}px;display:flex;align-items:center;justify-content:center">
<svg width="${SIZE * 0.62}" height="${SIZE * 0.62 * (40 / 62)}" viewBox="0 0 62 40" fill="none">
  <path d="M22 4 H8 V36 H22 V26 H16 V14 H22 Z" fill="#ffffff"/>
  <path d="M30 4 H54 V36 H36 V28 H42 V12 H30 Z" fill="#ffffff"/>
</svg></body></html>`;

app.commandLine.appendSwitch("disable-gpu");
app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: SIZE,
    height: SIZE,
    show: false,
    frame: false,
    transparent: false,
    webPreferences: { offscreen: true },
  });
  await win.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html));
  await new Promise((r) => setTimeout(r, 400));
  const image = await win.webContents.capturePage({ x: 0, y: 0, width: SIZE, height: SIZE });
  const out = path.join(__dirname, "..", "build", "icon.png");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, image.toPNG());
  console.log("icon written:", out, image.getSize());
  app.quit();
});

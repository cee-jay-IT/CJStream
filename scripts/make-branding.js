// Renders the CJ Stream branding into the Android resources:
// - launcher icons (the CJ logo) for every mipmap density
// - the startup splash: app name large and centered, tagline underneath,
//   faint "A CJ production" credit in the bottom right corner
// Each target keeps its existing pixel size (read from the PNG header).
const { app, BrowserWindow } = require("electron");
const fs = require("fs");
const path = require("path");

const res = path.join(__dirname, "..", "android", "app", "src", "main", "res");

function pngSize(file) {
  const b = fs.readFileSync(file);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

const MARK = `<path d="M22 4 H8 V36 H22 V26 H16 V14 H22 Z" fill="#ffffff"/><path d="M30 4 H54 V36 H36 V28 H42 V12 H30 Z" fill="#ffffff"/>`;

// The logo on a plain background (legacy launcher icon), scaled to the target.
const logoHtml = (w, h, { round = false, transparent = false } = {}) => {
  const s = Math.min(w, h) * (round ? 0.52 : 0.6);
  const bh = s * (40 / 62);
  const bg = transparent ? "transparent" : "#000000";
  const shape = round ? "border-radius:50%;background:#000;" : "";
  return `<!doctype html><html><body style="margin:0;background:transparent;width:${w}px;height:${h}px;display:flex;align-items:center;justify-content:center">
<div style="width:${w}px;height:${h}px;display:flex;align-items:center;justify-content:center;background:${bg};${shape}">
<svg width="${s}" height="${bh}" viewBox="0 0 62 40" fill="none">${MARK}</svg>
</div></body></html>`;
};

// The startup splash: big centered name, tagline under it, faint credit bottom right.
const splashHtml = (w, h) => {
  const m = Math.min(w, h);
  const title = Math.round(m * (w > h ? 0.1 : 0.13));
  const tag = Math.max(9, Math.round(title * 0.26));
  const credit = Math.max(9, Math.round(m * 0.022));
  return `<!doctype html><html><body style="margin:0;background:#000;color:#fff;width:${w}px;height:${h}px;display:flex;align-items:center;justify-content:center;font-family:'Segoe UI',Arial,sans-serif;position:relative;overflow:hidden">
<div style="text-align:center">
  <div style="font-size:${title}px;font-weight:700;letter-spacing:${Math.round(title * 0.04)}px;line-height:1">CJ STREAM</div>
  <div style="margin-top:${Math.round(title * 0.32)}px;font-size:${tag}px;letter-spacing:${Math.max(2, Math.round(tag * 0.28))}px;color:#9a9a9a;text-transform:uppercase">Quality Movizo Streaming</div>
</div>
<div style="position:absolute;right:${Math.round(w * 0.045)}px;bottom:${Math.round(h * 0.045)}px;font-size:${credit}px;letter-spacing:1px;color:#4a4a4a">A CJ production</div>
</body></html>`;
};

async function main() {
  const win = new BrowserWindow({
    width: 512,
    height: 512,
    show: false,
    frame: false,
    transparent: true,
    webPreferences: { offscreen: true },
  });

  const render = async (html, w, h) => {
    win.setContentSize(w, h);
    await win.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html));
    await new Promise((r) => setTimeout(r, 150));
    const image = await win.webContents.capturePage({ x: 0, y: 0, width: w, height: h });
    return image.toPNG();
  };

  let count = 0;
  // splash images in every density/orientation variant
  for (const file of fs.readdirSync(res, { recursive: true }).map((f) => path.join(res, f))) {
    if (!/splash\.png$/.test(file)) continue;
    const { w, h } = pngSize(file);
    fs.writeFileSync(file, await render(splashHtml(w, h), w, h));
    count++;
    console.log("splash", path.relative(res, file), `${w}x${h}`);
  }
  // launcher icons
  for (const file of fs.readdirSync(res, { recursive: true }).map((f) => path.join(res, f))) {
    if (!/ic_launcher(_round|_foreground)?\.png$/.test(file)) continue;
    const { w, h } = pngSize(file);
    const round = /_round/.test(file);
    const fg = /_foreground/.test(file);
    fs.writeFileSync(file, await render(logoHtml(w, h, { round, transparent: fg }), w, h));
    count++;
    console.log("icon  ", path.relative(res, file), `${w}x${h}`);
  }
  // web / PWA icons (iPad home screen + manifest)
  const pub = path.join(__dirname, "..", "public");
  fs.mkdirSync(pub, { recursive: true });
  for (const [name, size] of [["icon-192.png", 192], ["icon-512.png", 512], ["apple-touch-icon.png", 180]]) {
    fs.writeFileSync(path.join(pub, name), await render(logoHtml(size, size), size, size));
    count++;
    console.log("web   ", name, `${size}x${size}`);
  }
  console.log(`done: ${count} images`);
  app.quit();
}

app.commandLine.appendSwitch("disable-gpu");
app.whenReady().then(main);

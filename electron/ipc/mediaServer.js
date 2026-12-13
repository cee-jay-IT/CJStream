// CJ Stream - local media server: serves downloaded files + proxies remote streams
const { ipcMain } = require("electron");
const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");
const storage = require("./storage");

let server = null;
let port = null;

const MIME = {
  ".mp4": "video/mp4",
  ".mkv": "video/x-matroska",
  ".webm": "video/webm",
  ".avi": "video/x-msvideo",
  ".mov": "video/quicktime",
  ".m4v": "video/mp4",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".ogg": "audio/ogg",
  ".opus": "audio/opus",
  ".srt": "text/plain; charset=utf-8",
  ".vtt": "text/vtt",
  ".ass": "text/plain; charset=utf-8",
};

function withinRoots(filePath) {
  const settings = storage.getSettings();
  const roots = [path.resolve(settings.downloadDir)];
  const resolved = path.resolve(filePath);
  return roots.some(
    (r) => resolved.toLowerCase().startsWith(r.toLowerCase() + path.sep) || resolved.toLowerCase() === r.toLowerCase()
  );
}

function serveFile(req, res, filePath) {
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    res.writeHead(404);
    return res.end("not found");
  }
  const mime = MIME[path.extname(filePath).toLowerCase()] || "application/octet-stream";
  const range = req.headers.range;
  if (range) {
    const m = range.match(/bytes=(\d*)-(\d*)/);
    let start = m[1] ? parseInt(m[1], 10) : 0;
    let end = m[2] ? parseInt(m[2], 10) : stat.size - 1;
    if (isNaN(start)) start = 0;
    if (isNaN(end) || end >= stat.size) end = stat.size - 1;
    if (start > end) {
      res.writeHead(416, { "Content-Range": `bytes */${stat.size}` });
      return res.end();
    }
    res.writeHead(206, {
      "Content-Range": `bytes ${start}-${end}/${stat.size}`,
      "Accept-Ranges": "bytes",
      "Content-Length": end - start + 1,
      "Content-Type": mime,
    });
    fs.createReadStream(filePath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { "Content-Length": stat.size, "Accept-Ranges": "bytes", "Content-Type": mime });
    fs.createReadStream(filePath).pipe(res);
  }
}

function fetchUpstream(targetUrl, referer, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const lib = targetUrl.startsWith("https") ? https : http;
    const req = lib.get(
      targetUrl,
      {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36",
          ...(referer ? { Referer: referer, Origin: new URL(referer).origin } : {}),
          ...extraHeaders,
        },
      },
      (res) => {
        if ([301, 302, 307, 308].includes(res.statusCode) && res.headers.location) {
          res.resume();
          const next = new URL(res.headers.location, targetUrl).toString();
          return resolve(fetchUpstream(next, referer, extraHeaders));
        }
        resolve(res);
      }
    );
    req.on("error", reject);
  });
}

async function proxyStream(req, res, u) {
  const target = Buffer.from(u.searchParams.get("u") || "", "base64url").toString("utf8");
  const referer = Buffer.from(u.searchParams.get("r") || "", "base64url").toString("utf8");
  if (!/^https?:/i.test(target)) {
    res.writeHead(400);
    return res.end("bad url");
  }
  const isManifest = /\.m3u8|\.mpd/i.test(target);
  const range = req.headers.range;

  try {
    const upstream = await fetchUpstream(target, referer, range ? { Range: range } : {});
    const ctype = upstream.headers["content-type"] || "";
    const isHls = isManifest || /mpegurl/i.test(ctype);

    if (isHls) {
      let body = "";
      upstream.setEncoding("utf8");
      for await (const chunk of upstream) body += chunk;
      // rewrite relative URIs so segments load directly from the origin
      const base = new URL(target);
      const rewritten = body
        .split("\n")
        .map((line) => {
          const t = line.trim();
          if (!t || t.startsWith("#")) return line;
          try {
            return new URL(t, base).toString();
          } catch {
            return line;
          }
        })
        .join("\n");
      res.writeHead(200, { "Content-Type": "application/vnd.apple.mpegurl", "Access-Control-Allow-Origin": "*" });
      return res.end(rewritten);
    }

    res.writeHead(upstream.statusCode || 200, {
      "Content-Type": ctype || "application/octet-stream",
      ...(upstream.headers["content-length"] ? { "Content-Length": upstream.headers["content-length"] } : {}),
      ...(upstream.headers["content-range"] ? { "Content-Range": upstream.headers["content-range"] } : {}),
      "Accept-Ranges": "bytes",
      "Access-Control-Allow-Origin": "*",
    });
    upstream.pipe(res);
  } catch (e) {
    res.writeHead(502);
    res.end(String(e.message || e));
  }
}

function register() {
  server = http.createServer((req, res) => {
    try {
      const u = new URL(req.url, "http://127.0.0.1");
      if (u.pathname.startsWith("/media/")) {
        const encoded = u.pathname.slice("/media/".length);
        const filePath = Buffer.from(decodeURIComponent(encoded), "base64url").toString("utf8");
        if (!withinRoots(filePath)) {
          res.writeHead(403);
          return res.end("forbidden");
        }
        return serveFile(req, res, filePath);
      }
      if (u.pathname === "/stream") return proxyStream(req, res, u);
      res.writeHead(404);
      res.end();
    } catch (e) {
      res.writeHead(500);
      res.end(String(e));
    }
  });
  server.listen(0, "127.0.0.1", () => {
    port = server.address().port;
  });

  ipcMain.handle("media:url", (_, filePath) => {
    if (!filePath || !fs.existsSync(filePath) || !withinRoots(filePath)) return null;
    const encoded = encodeURIComponent(Buffer.from(path.resolve(filePath), "utf8").toString("base64url"));
    return `http://127.0.0.1:${port}/media/${encoded}`;
  });

  ipcMain.handle("media:proxy-stream", (_, { url, referer }) => {
    if (!url) return null;
    const u = Buffer.from(url, "utf8").toString("base64url");
    const r = referer ? Buffer.from(referer, "utf8").toString("base64url") : "";
    return `http://127.0.0.1:${port}/stream?u=${encodeURIComponent(u)}&r=${encodeURIComponent(r)}`;
  });
}

module.exports = { register };

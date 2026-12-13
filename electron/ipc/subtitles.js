// CJ Stream - subtitle sources (Wyzie Subs API)
const { ipcMain } = require("electron");

const WYZIE_KEY = "wyzie-rkszns9wgocxz7ob8b0cv16ks8f81bpl";

async function search({ id, season, episode, languages }) {
  const params = new URLSearchParams({ id: String(id), key: WYZIE_KEY, format: "srt,vtt" });
  if (season) params.set("season", String(season));
  if (episode) params.set("episode", String(episode));
  if (languages) params.set("language", languages);
  const res = await fetch(`https://sub.wyzie.io/search?${params}`);
  if (!res.ok) return [];
  const list = await res.json();
  return (Array.isArray(list) ? list : []).map((s) => ({
    url: s.url,
    language: s.language,
    display: s.display,
    hi: s.isHearingImpaired,
  }));
}

async function fetchText(url) {
  // ask Wyzie for vtt when it is a wyzie link
  let target = url;
  try {
    const u = new URL(url);
    if (u.hostname.endsWith("wyzie.io")) u.searchParams.set("to", "vtt");
    target = u.toString();
  } catch {}
  const res = await fetch(target, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) throw new Error(`subtitle HTTP ${res.status}`);
  return res.text();
}

function register() {
  ipcMain.handle("subtitles:search", (_, args) => search(args));
  ipcMain.handle("subtitles:fetch", (_, { url }) => fetchText(url));
}

module.exports = { register };

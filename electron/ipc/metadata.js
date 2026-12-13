// CJ Stream - metadata proxy (TMDB for movies/series, AniList for anime)
const { ipcMain } = require("electron");

const TMDB_BASE = "https://api.themoviedb.org/3";
// TMDB v4 read token recovered from the user's own Streambert install
const TMDB_TOKEN =
  "eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiJlOTVjNTFhZDlkZDE1NGI5NTdlZjI4MjA0M2Y4YjFkMSIsIm5iZiI6MTc5MTc0NzAzMS40NjgsInN1YiI6IjZhY2JlM2Q3OGIzOGI5ZDhmMThjZjMzNyIsInNjb3BlcyI6WyJhcGlfcmVhZCJdLCJ2ZXJzaW9uIjoxfQ.jJyYstfRIBEQi-Ag3bUiWFnbh_XnRMRHM69u1X307_I";

const ANILIST_URL = "https://graphql.anilist.co";

const cache = new Map();
const CACHE_TTL = 5 * 60 * 1000;

async function tmdbGet(pathAndQuery) {
  const key = `tmdb|${pathAndQuery}`;
  const hit = cache.get(key);
  if (hit && Date.now() < hit.expiresAt) return hit.data;
  const res = await fetch(`${TMDB_BASE}${pathAndQuery}`, {
    headers: { Authorization: `Bearer ${TMDB_TOKEN}`, accept: "application/json" },
  });
  if (!res.ok) throw new Error(`TMDB ${res.status}`);
  const data = await res.json();
  cache.set(key, { data, expiresAt: Date.now() + CACHE_TTL });
  return data;
}

async function anilistQuery(query, variables) {
  const res = await fetch(ANILIST_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", accept: "application/json" },
    body: JSON.stringify({ query, variables: variables || {} }),
  });
  if (!res.ok) throw new Error(`AniList ${res.status}`);
  return res.json();
}

function register() {
  ipcMain.handle("metadata:tmdb", (_, pathAndQuery) => tmdbGet(pathAndQuery));
  ipcMain.handle("metadata:anilist", (_, { query, variables }) => anilistQuery(query, variables));
}

module.exports = { register };

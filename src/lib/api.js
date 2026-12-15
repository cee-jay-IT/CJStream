// CJ Stream - metadata and streaming-source helpers

export const IMG = "https://image.tmdb.org/t/p";
export const imgUrl = (path, size = "w342") => (path ? `${IMG}/${size}${path}` : null);

export const tmdb = (path) => window.cj.tmdb(path);
export const anilist = (query, variables) => window.cj.anilist(query, variables);

// ---- TMDB catalog -----------------------------------------------------------
export const trendingMovies = (page = 1) => tmdb(`/trending/movie/week?page=${page}`);
export const trendingTV = (page = 1) => tmdb(`/trending/tv/week?page=${page}`);
export const popularMovies = () => tmdb(`/movie/popular`);
export const popularTV = () => tmdb(`/tv/popular`);
export const topMovies = () => tmdb(`/movie/top_rated`);
export const topTV = () => tmdb(`/tv/top_rated`);
export const nowPlaying = () => tmdb(`/movie/now_playing`);
export const airingToday = () => tmdb(`/tv/airing_today`);
export const movieDetail = (id) => tmdb(`/movie/${id}?append_to_response=credits,videos,similar,external_ids`);
export const tvDetail = (id) => tmdb(`/tv/${id}?append_to_response=credits,videos,similar,external_ids`);
export const seasonDetail = (id, season) => tmdb(`/tv/${id}/season/${season}`);
export const searchMulti = (q) => tmdb(`/search/multi?query=${encodeURIComponent(q)}`);
export const searchPerson = (q) => tmdb(`/search/person?query=${encodeURIComponent(q)}`);
export const personDetail = (id) => tmdb(`/person/${id}?append_to_response=combined_credits,external_ids`);

// ---- AniList (anime) --------------------------------------------------------
const ANIME_FIELDS = `
  id title { romaji english native } coverImage { large extraLarge }
  bannerImage description(asHtml: false)
  averageScore episodes duration status season seasonYear genres format
  nextAiringEpisode { episode } isAdult`;

export const animeSearch = async (q, perPage = 25) => {
  const res = await anilist(
    `query ($q: String, $perPage: Int) { Page(page: 1, perPage: $perPage) {
       media(search: $q, type: ANIME, isAdult: false, sort: [SEARCH_MATCH]) { ${ANIME_FIELDS} } } }`,
    { q, perPage }
  );
  return res.data?.Page?.media || [];
};

export const animeTrending = async (perPage = 25) => {
  const res = await anilist(
    `query ($perPage: Int) { Page(page: 1, perPage: $perPage) {
       media(type: ANIME, isAdult: false, sort: [TRENDING_DESC, POPULARITY_DESC]) { ${ANIME_FIELDS} } } }`,
    { perPage }
  );
  return res.data?.Page?.media || [];
};

export const animePopular = async (perPage = 25) => {
  const res = await anilist(
    `query ($perPage: Int) { Page(page: 1, perPage: $perPage) {
       media(type: ANIME, isAdult: false, sort: [POPULARITY_DESC]) { ${ANIME_FIELDS} } } }`,
    { perPage }
  );
  return res.data?.Page?.media || [];
};

export const animeDetail = async (id) => {
  const res = await anilist(
    `query ($id: Int) { Media(id: $id, type: ANIME) { ${ANIME_FIELDS}
       characters(perPage: 10, sort: [ROLE, RELEVANCE_DESC]) { nodes { name { full } image { large } } voiceActors(language: JAPANESE) { name { full } image { large } } }
       streamingEpisodes { title thumbnail url site } } }`,
    { id }
  );
  return res.data?.Media || null;
};

// ---- streaming sources ------------------------------------------------------
// Embed sources (extended from Streambert's set for more fallback options)
export const EMBED_SOURCES = [
  { id: "vidsrc", label: "VidSrc", movie: (id) => `https://vsembed.su/embed/movie/${id}`, tv: (id, s, e) => `https://vsembed.su/embed/tv/${id}/${s}/${e}` },
  { id: "videasy", label: "Videasy", movie: (id) => `https://player.videasy.to/movie/${id}`, tv: (id, s, e) => `https://player.videasy.to/tv/${id}/${s}/${e}` },
  { id: "vidking", label: "Vidking", movie: (id) => `https://www.vidking.net/embed/movie/${id}?autoPlay=true`, tv: (id, s, e) => `https://www.vidking.net/embed/tv/${id}/${s}/${e}?autoPlay=true` },
  { id: "vidsrcto", label: "Vidsrc.to", movie: (id) => `https://vidsrc.to/embed/movie/${id}`, tv: (id, s, e) => `https://vidsrc.to/embed/tv/${id}/${s}/${e}` },
  { id: "embedsu", label: "Embed.su", movie: (id) => `https://embed.su/embed/movie/${id}`, tv: (id, s, e) => `https://embed.su/embed/tv/${id}/${s}/${e}` },
  { id: "vidlink", label: "VidLink", movie: (id) => `https://vidlink.pro/movie/${id}`, tv: (id, s, e) => `https://vidlink.pro/tv/${id}/${s}/${e}` },
  { id: "2embed", label: "2Embed", movie: (id) => `https://www.2embed.cc/embed/${id}`, tv: (id, s, e) => `https://www.2embed.cc/embedtv/${id}&s=${s}&e=${e}` },
  { id: "multiembed", label: "MultiEmbed", movie: (id) => `https://multiembed.mov/?video_id=${id}&tmdb=1`, tv: (id, s, e) => `https://multiembed.mov/?video_id=${id}&tmdb=1&s=${s}&e=${e}` },
];

export function embedUrl(sourceId, mediaType, id, season = 1, episode = 1) {
  const src = EMBED_SOURCES.find((s) => s.id === sourceId) || EMBED_SOURCES[0];
  return mediaType === "movie" ? src.movie(id) : src.tv(id, season, episode);
}

// returns an inline player descriptor for movies/series embeds
export function playEmbed(sourceId, mediaType, id, title, season = 1, episode = 1) {
  return { mode: "embed", url: embedUrl(sourceId, mediaType, id, season, episode), title };
}

// anime: resolve the stream via AllManga, proxy it locally (adds the required
// referer header), then play inline in our own player
export async function playAnime({ title, seasonNumber = 1, episodeNumber = 1, isMovie = false, translationType = "sub" }) {
  const res = await window.cj.resolveAllmanga({ title, seasonNumber, episodeNumber, isMovie, translationType });
  if (!res?.ok || !res.url) return res || { ok: false, error: "no stream" };
  const proxy = await window.cj.proxyStream({ url: res.url, referer: res.referer });
  if (!proxy) return { ok: false, error: "could not proxy stream" };
  return {
    ok: true,
    player: {
      mode: "video",
      url: proxy,
      title: `${title} - E${episodeNumber}${res.resolution && res.resolution !== "?" ? ` (${res.resolution}p)` : ""}`,
      downloadUrl: proxy,
      progressKey: `anime-${title}-s${seasonNumber}e${episodeNumber}`,
    },
  };
}

// ---- misc -------------------------------------------------------------------
export function fmtTime(sec) {
  if (!sec || isNaN(sec)) return "0:00";
  const s = Math.floor(sec % 60);
  const m = Math.floor((sec / 60) % 60);
  const h = Math.floor(sec / 3600);
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

export function fmtBytes(n) {
  if (!n) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  return `${(n / Math.pow(1024, i)).toFixed(i > 1 ? 1 : 0)} ${units[i]}`;
}

export function stripHtml(s) {
  return (s || "").replace(/<[^>]*>/g, "").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
}

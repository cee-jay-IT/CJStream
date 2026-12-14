import { useEffect, useState } from "react";
import { searchMulti, animeSearch, imgUrl } from "../lib/api";
import MediaCard from "../components/MediaCard.jsx";
import { isDesktop } from "../lib/device.js";

const ALL_TABS = [
  { id: "all", label: "All" },
  { id: "movies", label: "Movies" },
  { id: "series", label: "Series" },
  { id: "anime", label: "Anime" },
];

export default function SearchPage({ navigate, params }) {
  const [q, setQ] = useState(params?.q || "");
  const [tab, setTab] = useState("all");
  const [tmdbResults, setTmdbResults] = useState([]);
  const [animeResults, setAnimeResults] = useState([]);
  const [busy, setBusy] = useState(false);
  const [searched, setSearched] = useState(false);
  const [history, setHistory] = useState([]);
  // Anime search/playback is desktop-only for now.
  const showAnime = isDesktop();
  const TABS = showAnime ? ALL_TABS : ALL_TABS.filter((t) => t.id !== "anime");

  useEffect(() => {
    window.cj
      .getLibrary()
      .then((lib) => setHistory(lib.searchHistory || []))
      .catch(() => setHistory([]));
  }, []);

  useEffect(() => {
    if (params?.q) run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params?.q]);

  // search history lives in the library file, so it works the same on PC and Android
  const remember = async (query) => {
    const lib = await window.cj.getLibrary();
    const next = [query, ...(lib.searchHistory || []).filter((h) => h.toLowerCase() !== query.toLowerCase())].slice(0, 20);
    await window.cj.setLibrary({ ...lib, searchHistory: next });
    setHistory(next);
  };
  const forget = async (query) => {
    const lib = await window.cj.getLibrary();
    const next = (lib.searchHistory || []).filter((h) => h !== query);
    await window.cj.setLibrary({ ...lib, searchHistory: next });
    setHistory(next);
  };

  const run = async (e, forced) => {
    e?.preventDefault?.();
    const query = (forced ?? q).trim();
    if (!query) return;
    setBusy(true);
    setSearched(true);
    try {
      const [t, a] = await Promise.allSettled([searchMulti(query), showAnime ? animeSearch(query) : Promise.resolve([])]);
      setTmdbResults(t.status === "fulfilled" ? (t.value.results || []).filter((r) => r.media_type !== "person") : []);
      setAnimeResults(a.status === "fulfilled" ? a.value : []);
      remember(query);
    } finally {
      setBusy(false);
    }
  };

  const movies = tmdbResults.filter((r) => r.media_type === "movie");
  const series = tmdbResults.filter((r) => r.media_type === "tv");

  const items = [
    ...(tab === "all" || tab === "movies"
      ? movies.map((m) => ({ key: `m${m.id}`, poster: imgUrl(m.poster_path), title: m.title, sub: m.release_date?.slice(0, 4), badge: null, onClick: () => navigate("detail", { kind: "movie", id: m.id, title: m.title }) }))
      : []),
    ...(tab === "all" || tab === "series"
      ? series.map((m) => ({ key: `t${m.id}`, poster: imgUrl(m.poster_path), title: m.name, sub: m.first_air_date?.slice(0, 4), badge: null, onClick: () => navigate("detail", { kind: "tv", id: m.id, title: m.name }) }))
      : []),
    ...(tab === "all" || tab === "anime"
      ? animeResults.map((m) => ({ key: `a${m.id}`, poster: m.coverImage?.large, title: m.title?.english || m.title?.romaji, sub: m.seasonYear, badge: "ANIME", onClick: () => navigate("detail", { kind: "anime", id: m.id, title: m.title?.english || m.title?.romaji }) }))
      : []),
  ];

  return (
    <div>
      <h1 className="h1" style={{ marginBottom: 22 }}>
        Search
      </h1>
      <form className="searchbar" onSubmit={run}>
        <input
          data-nav
          autoFocus
          placeholder="Movies, series, anime..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <button data-nav className="btn" type="submit" disabled={busy}>
          {busy ? "..." : "Search"}
        </button>
      </form>
      {history.length ? (
        <div className="search-history">
          <span className="tiny">Recent</span>
          {history.map((h) => (
            <span key={h} className="history-chip">
              <button
                data-nav
                className="history-q"
                title={`Search "${h}"`}
                onClick={() => {
                  setQ(h);
                  run(null, h);
                }}
              >
                {h}
              </button>
              <button data-nav className="history-x" title={`Remove "${h}"`} onClick={() => forget(h)}>
                {"\u00D7"}
              </button>
            </span>
          ))}
        </div>
      ) : null}
      <div className="tabs">
        {TABS.map((t) => (
          <button key={t.id} data-nav className={`tab${tab === t.id ? " active" : ""}`} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      {busy ? <div className="spinner" /> : null}
      {!busy && searched && items.length === 0 ? <div className="empty">No results</div> : null}
      {!searched ? <div className="empty">Type something and hit search</div> : null}
      <div className="grid">
        {items.map((i) => (
          <MediaCard key={i.key} poster={i.poster} title={i.title} sub={i.sub} badge={i.badge} onClick={i.onClick} />
        ))}
      </div>
    </div>
  );
}

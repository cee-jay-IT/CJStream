import { useEffect, useMemo, useState } from "react";
import {
  movieDetail, tvDetail, seasonDetail, animeDetail, imgUrl, stripHtml,
  playEmbed, playAnime, EMBED_SOURCES, searchMulti,
} from "../lib/api.js";

function recordHistory(item) {
  window.cj.getLibrary().then((lib) => {
    const history = [item, ...(lib.history || []).filter((h) => h.key !== item.key)].slice(0, 60);
    window.cj.setLibrary({ ...lib, history });
  });
}

const isFuture = (dateStr) => dateStr && new Date(dateStr) > new Date();

export default function DetailPage({ params, navigate, toast, openVideo }) {
  const { kind, id } = params;
  const [data, setData] = useState(null);
  const [season, setSeason] = useState(1);
  const [episodes, setEpisodes] = useState([]);
  const [busy, setBusy] = useState(null);
  const [saved, setSaved] = useState(false);
  const [characters, setCharacters] = useState([]);
  const [extSources, setExtSources] = useState([]);
  const [animeSource, setAnimeSource] = useState("allmanga");
  // chosen watch source: { type: "embed", id } | { type: "ext", index, source }
  const [picked, setPicked] = useState(null);

  const isAnime = kind === "anime";

  useEffect(() => {
    setData(null);
    setEpisodes([]);
    setCharacters([]);
    const load = async () => {
      if (kind === "movie") setData(await movieDetail(id));
      else if (kind === "tv") setData(await tvDetail(id));
      else {
        const d = await animeDetail(id);
        setData(d);
        setCharacters(d?.characters?.nodes?.map((n, i) => ({
          name: n.name?.full,
          role: "Character",
          img: n.image?.large,
          va: d.characters.voiceActors?.[i]?.name?.full,
          vaImg: d.characters.voiceActors?.[i]?.image?.large,
        })) || []);
      }
    };
    load().catch(() => setData(null));
    window.cj.getLibrary().then((lib) => setSaved((lib.saved || []).some((s) => s.key === `${kind}-${id}`)));
  }, [kind, id]);

  useEffect(() => {
    if (kind !== "tv" || !data) return;
    seasonDetail(id, season)
      .then((s) => setEpisodes(s.episodes || []))
      .catch(() => setEpisodes([]));
  }, [kind, id, data, season]);

  const animeTitle = isAnime ? data?.title?.english || data?.title?.romaji : null;
  const title = isAnime ? animeTitle || params.title : data?.title || data?.name || params.title;

  useEffect(() => {
    if (!data) return;
    setExtSources([]);
    setPicked(null);
    const args = { kind, id: String(id), title, season, episode: 1 };
    const ext = window.cj.extensionSources(args).catch(() => []);
    // Nuvio plugins resolve by TMDB id; anime pages are keyed by AniList id, so match first.
    const nuvio = (async () => {
      if (kind !== "anime") return window.cj.nuvioSources(args).catch(() => ({ sources: [] }));
      const found = await searchMulti(title).catch(() => null);
      const hit = (found?.results || []).find((r) => r.media_type === "movie" || r.media_type === "tv");
      if (!hit) return { sources: [] };
      return window.cj
        .nuvioSources({ ...args, mediaType: hit.media_type, id: String(hit.id) })
        .catch(() => ({ sources: [] }));
    })();
    Promise.all([ext, nuvio]).then(([extList, nuvioRes]) =>
      setExtSources([...(extList || []), ...((nuvioRes && nuvioRes.sources) || [])])
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, kind, id, season]);

  const poster = data ? (isAnime ? data.coverImage?.large : imgUrl(data.poster_path, "w342")) : null;
  const backdrop = data ? (isAnime ? data.bannerImage : imgUrl(data.backdrop_path, "w780")) : null;

  const toggleSave = async () => {
    const lib = await window.cj.getLibrary();
    const key = `${kind}-${id}`;
    const savedList = lib.saved || [];
    const exists = savedList.some((s) => s.key === key);
    const next = exists
      ? savedList.filter((s) => s.key !== key)
      : [{ key, kind, id, title, poster, ts: Date.now() }, ...savedList];
    await window.cj.setLibrary({ ...lib, saved: next });
    setSaved(!exists);
    toast?.(exists ? "Removed from library" : "Saved to library");
  };

  const startEmbed = (sourceId, s = season, e = 1, epTitle = null) => {
    const label = kind === "tv" ? `${title} S${s}E${e}${epTitle ? ` - ${epTitle}` : ""}` : title;
    openVideo(playEmbed(sourceId, kind, id, label, s, e));
    recordHistory({ key: `tv-${id}-${s}-${e}`, kind, id, title: label, poster, ts: Date.now() });
  };

  const startAnime = async (ep) => {
    setBusy(ep);
    try {
      let player = null;
      if (animeSource === "vidsrc") {
        // find the anime on TMDB, then stream it through the VidSrc embed
        const found = await searchMulti(animeTitle || params.title);
        const hit = (found.results || []).find((r) => r.media_type === "movie" || r.media_type === "tv");
        if (hit) {
          const s = hit.media_type === "tv" ? season : 1;
          player = playEmbed("vidsrc", hit.media_type, hit.id, `${title} E${ep} (VidSrc)`, s, ep);
        } else {
          toast?.("No TMDB match found for VidSrc");
        }
      } else if (animeSource === "hianime") {
        const res = await window.cj.resolveHianime({
          title: animeTitle || params.title,
          seasonNumber: season,
          episodeNumber: ep,
          isMovie: data?.format === "MOVIE",
        });
        if (res?.ok && res.url) {
          const p = await window.cj.setPlayerVideoHianime({ url: res.url, referer: res.referer, subtitle: res.subtitle, startTime: 0 });
          if (p?.playerUrl) player = { mode: "embed", url: p.playerUrl, title: `${title} E${ep} (Hianime)` };
        }
        if (!player) toast?.(`Hianime failed: ${res?.error || "no stream"}`);
      } else {
        const res = await playAnime({
          title: animeTitle || params.title,
          seasonNumber: season,
          episodeNumber: ep,
          isMovie: data?.format === "MOVIE",
        });
        if (res?.ok) {
          player = res.player;
        } else {
          toast?.(`Anime stream failed: ${res?.error || "unknown"}`);
        }
      }
      if (player) {
        openVideo(player);
        recordHistory({ key: `anime-${id}-${ep}`, kind: "anime", id, title: `${title} E${ep}`, poster, ts: Date.now() });
      }
    } finally {
      setBusy(null);
    }
  };

  const openExtSource = async (s) => {
    if (!s.url) return;
    const isVideo = /\.(m3u8|mp4|mpd)/i.test(s.url);
    let player;
    if (isVideo) {
      const proxy = await window.cj.proxyStream({ url: s.url, referer: s.referer });
      player = { mode: "video", url: proxy, title: `${title} - ${s.label}`, downloadUrl: proxy, progressKey: `${kind}-${id}-${s.pluginId}` };
    } else {
      player = { mode: "embed", url: s.url, title: `${title} - ${s.label}` };
    }
    openVideo(player);
    recordHistory({ key: `${kind}-${id}-ext`, kind, id, title: `${title} (${s.label})`, poster, ts: Date.now() });
  };

  const playPicked = () => {
    if (!picked) return;
    if (picked.type === "embed") startEmbed(picked.id);
    else openExtSource(picked.source);
  };

  // TMDB cast members have an id: open their filmography page. Anime
  // characters don't, so fall back to a name search there.
  const openPerson = (c) => {
    if (c.id) navigate("person", { id: c.id, name: c.name });
    else navigate("search", { q: c.va || c.name });
  };

  if (!data) return <div className="spinner" />;

  const meta = isAnime
    ? [data.seasonYear, data.format, data.averageScore ? `${data.averageScore}%` : null, data.episodes ? `${data.episodes} ep` : null].filter(Boolean)
    : kind === "movie"
      ? [data.release_date?.slice(0, 4), data.runtime ? `${data.runtime} min` : null, data.vote_average ? `\u2605 ${data.vote_average.toFixed(1)}` : null]
      : [data.first_air_date?.slice(0, 4), `${data.number_of_seasons || 1} seasons`, data.vote_average ? `\u2605 ${data.vote_average.toFixed(1)}` : null];

  const overview = isAnime ? stripHtml(data.description) : data.overview;
  const upcoming = isAnime ? data.status === "NOT_YET_RELEASED" : isFuture(data.release_date || data.first_air_date) || ["Upcoming", "Planned"].includes(data.status);
  const cast = isAnime ? characters : (data.credits?.cast || []).slice(0, 12).map((c) => ({ id: c.id, name: c.name, role: c.character, img: imgUrl(c.profile_path, "w185") }));
  const directors = isAnime ? [] : (data.credits?.crew || []).filter((c) => c.job === "Director").map((c) => c.name);
  const episodeCount = isAnime ? data.episodes || (data.nextAiringEpisode ? data.nextAiringEpisode.episode - 1 : 12) : 0;
  const animeEps = isAnime ? data.streamingEpisodes || [] : [];

  return (
    <div>
      <div className="detail-hero">
        {backdrop ? <img className="backdrop" src={backdrop} alt="" draggable={false} /> : <div className="backdrop" />}
        <div className="content">
          {poster ? <img className="poster" src={poster} alt="" draggable={false} /> : null}
          <div style={{ minWidth: 0 }}>
            <h1>
              {title}
              {upcoming ? <span className="badge-inline">UPCOMING</span> : null}
            </h1>
            {isAnime && data.nextAiringEpisode ? (
              <div className="detail-meta" style={{ color: "var(--text)" }}>
                Next episode {data.nextAiringEpisode.episode} - airs {new Date(data.nextAiringEpisode.airingAt * 1000).toLocaleString()}
              </div>
            ) : null}
            <div className="detail-meta">{meta.map((m, i) => <span key={i}>{m}</span>)}</div>
            {directors.length ? <div className="tiny" style={{ marginBottom: 8 }}>Directed by {directors.join(", ")}</div> : null}
            <div className="overview">{overview}</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button data-nav className="btn ghost small" onClick={toggleSave}>
                {saved ? "\u2713 Saved" : "+ Library"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {upcoming ? (
        <div className="notice">This title has not been released yet - streaming sources may not exist until release.</div>
      ) : null}

      <section style={{ marginBottom: 28 }}>
        <h2 className="h2">{isAnime ? "Anime sources" : "Play sources"}</h2>
        {isAnime ? (
          <div className="source-chips">
            <button data-nav className={`btn ${animeSource === "vidsrc" ? "" : "ghost"}`} onClick={() => setAnimeSource("vidsrc")}>
              VidSrc
            </button>
            <button data-nav className={`btn ${animeSource === "allmanga" ? "" : "ghost"}`} onClick={() => setAnimeSource("allmanga")}>
              AllManga
            </button>
            <button data-nav className={`btn ${animeSource === "hianime" ? "" : "ghost"}`} onClick={() => setAnimeSource("hianime")}>
              Hianime
            </button>
            <button data-nav className="btn ghost" disabled={busy !== null} onClick={() => startAnime(1)}>
              {busy === 1 ? "Resolving..." : "Play Episode 1"}
            </button>
            {extSources.filter((s) => !s.error).map((s, i) => (
              <button key={i} data-nav className="btn ghost" onClick={() => openExtSource(s)}>
                {s.label} <span className="tiny">{s.plugin}</span>
              </button>
            ))}
            <span className="tiny" style={{ alignSelf: "center" }}>
              two anime sources - downloads are captured in the player
            </span>
          </div>
        ) : (
          <div className="source-chips">
            {EMBED_SOURCES.map((s) => {
              const on = picked?.type === "embed" && picked.id === s.id;
              return (
                <button key={s.id} data-nav className={`btn${on ? "" : " ghost"}`} onClick={() => setPicked({ type: "embed", id: s.id })}>
                  {s.label}
                </button>
              );
            })}
            {extSources.filter((s) => !s.error).map((s, i) => {
              const on = picked?.type === "ext" && picked.index === i;
              return (
                <button key={i} data-nav className={`btn${on ? "" : " ghost"}`} onClick={() => setPicked({ type: "ext", index: i, source: s })}>
                  {s.label} <span className="tiny">{s.plugin}</span>
                </button>
              );
            })}
            <button data-nav className="btn" disabled={!picked} onClick={playPicked}>
              {"\u25B6"} Play
            </button>
          </div>
        )}
      </section>

      {kind === "tv" && (
        <section style={{ marginBottom: 28 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8 }}>
            <h2 className="h2" style={{ margin: 0 }}>Episodes</h2>
            <select data-nav value={season} onChange={(e) => setSeason(Number(e.target.value))}>
              {(data.seasons || []).filter((s) => s.season_number > 0).map((s) => (
                <option key={s.season_number} value={s.season_number}>Season {s.season_number}</option>
              ))}
            </select>
          </div>
          <div className="ep-list">
            {episodes.map((ep) => {
              const future = isFuture(ep.air_date);
              return (
                <button key={ep.episode_number} data-nav className={`ep-row${future ? " future" : ""}`} onClick={() => startEmbed("vidsrc", season, ep.episode_number, ep.name)}>
                  {ep.still_path ? <img src={imgUrl(ep.still_path, "w185")} alt="" /> : <div className="ep-thumb" />}
                  <div className="ep-info">
                    <div className="ep-name">
                      E{ep.episode_number} - {ep.name || "Episode"}
                      {future ? <span className="badge-inline">NOT RELEASED</span> : null}
                    </div>
                    <div className="ep-desc">{ep.overview || ""}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {isAnime && (
        <section style={{ marginBottom: 28 }}>
          <h2 className="h2">Episodes</h2>
          <div className="ep-list">
            {Array.from({ length: Math.min(episodeCount, 500) }, (_, i) => i + 1).map((ep) => {
              const info = animeEps.find((s) => s.title?.match(new RegExp(`(episode|ep)[^0-9]*${ep}\\b`, "i")) || s.title?.toLowerCase().includes(`episode ${ep}`));
              return (
                <button key={ep} data-nav className="ep-row" disabled={busy !== null} onClick={() => startAnime(ep)}>
                  {info?.thumbnail ? <img src={info.thumbnail} alt="" /> : <div className="ep-thumb" />}
                  <div className="ep-info">
                    <div className="ep-name">E{ep}{info?.title ? ` - ${info.title.replace(/^[^:]*:\s*/, "")}` : ""}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {cast.length > 0 && (
        <section>
          <h2 className="h2">{isAnime ? "Characters & voice actors" : "Cast"}</h2>
          <div className="cast-row">
            {cast.map((c, i) => (
              <button key={i} data-nav className="cast-card" onClick={() => openPerson(c)}>
                {c.img ? <img src={c.img} alt="" /> : <div className="cast-thumb" />}
                <div className="cast-name">{c.name}</div>
                <div className="cast-role">{isAnime && c.va ? `VA: ${c.va}` : c.role}</div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

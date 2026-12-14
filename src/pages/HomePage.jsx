import { useEffect, useState } from "react";
import { trendingMovies, trendingTV, animeTrending, animePopular, imgUrl } from "../lib/api";
import Row from "../components/Row.jsx";
import MediaCard from "../components/MediaCard.jsx";
import { isDesktop } from "../lib/device.js";

export default function HomePage({ navigate }) {
  const [movies, setMovies] = useState([]);
  const [tv, setTv] = useState([]);
  const [anime, setAnime] = useState([]);
  const [animePop, setAnimePop] = useState([]);
  const [error, setError] = useState(null);
  // Anime playback does not work on Android yet - the section is desktop-only.
  const showAnime = isDesktop();

  useEffect(() => {
    trendingMovies().then((d) => setMovies(d.results || [])).catch((e) => setError(e.message));
    trendingTV().then((d) => setTv(d.results || [])).catch((e) => setError(e.message));
    if (showAnime) {
      animeTrending().then(setAnime).catch((e) => setError(e.message));
      animePopular().then(setAnimePop).catch(() => {});
    }
  }, [showAnime]);

  const openMovie = (m) => navigate("detail", { kind: "movie", id: m.id, title: m.title });
  const openTV = (m) => navigate("detail", { kind: "tv", id: m.id, title: m.name });
  const openAnime = (m) =>
    navigate("detail", { kind: "anime", id: m.id, title: m.title?.english || m.title?.romaji });

  return (
    <div>
      <h1 className="h1" style={{ marginBottom: 26 }}>
        Home
      </h1>
      {error ? <div className="empty">Some sources failed: {error}</div> : null}

      {showAnime ? (
        <Row title="Anime - Trending">
          {anime.map((m) => (
            <MediaCard
              key={m.id}
              poster={m.coverImage?.large}
              title={m.title?.english || m.title?.romaji}
              sub={m.seasonYear}
              badge="ANIME"
              onClick={() => openAnime(m)}
            />
          ))}
        </Row>
      ) : null}

      <Row title="Movies - Trending">
        {movies.map((m) => (
          <MediaCard
            key={m.id}
            poster={imgUrl(m.poster_path)}
            title={m.title}
            sub={m.release_date?.slice(0, 4)}
            onClick={() => openMovie(m)}
          />
        ))}
      </Row>

      <Row title="Series - Trending">
        {tv.map((m) => (
          <MediaCard
            key={m.id}
            poster={imgUrl(m.poster_path)}
            title={m.name}
            sub={m.first_air_date?.slice(0, 4)}
            onClick={() => openTV(m)}
          />
        ))}
      </Row>

      {showAnime ? (
        <Row title="Anime - Popular">
          {animePop.map((m) => (
            <MediaCard
              key={m.id}
              poster={m.coverImage?.large}
              title={m.title?.english || m.title?.romaji}
              sub={m.averageScore ? `${m.averageScore}%` : ""}
              badge="ANIME"
              onClick={() => openAnime(m)}
            />
          ))}
        </Row>
      ) : null}
    </div>
  );
}

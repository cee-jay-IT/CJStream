import { useEffect, useState } from "react";
import { personDetail, imgUrl } from "../lib/api.js";
import MediaCard from "../components/MediaCard.jsx";

// Everything an actor has worked on, from TMDB combined credits.
export default function PersonPage({ params, navigate }) {
  const { id, name } = params;
  const [person, setPerson] = useState(null);

  useEffect(() => {
    setPerson(null);
    personDetail(id).then(setPerson).catch(() => setPerson(null));
  }, [id]);

  if (!person) {
    return (
      <div>
        <h1 className="h1" style={{ marginBottom: 22 }}>{name || "Person"}</h1>
        <div className="spinner" />
      </div>
    );
  }

  // movies + series, deduped, best known first
  const seen = new Set();
  const credits = (person.combined_credits?.cast || [])
    .filter((c) => (c.media_type === "movie" || c.media_type === "tv") && c.poster_path)
    .sort((a, b) => (b.popularity || 0) - (a.popularity || 0))
    .filter((c) => {
      const key = `${c.media_type}-${c.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

  return (
    <div>
      <div className="person-hero">
        {person.profile_path ? <img src={imgUrl(person.profile_path, "w185")} alt="" /> : <div className="cast-thumb" />}
        <div style={{ minWidth: 0 }}>
          <h1 className="h1">{person.name}</h1>
          <div className="detail-meta">
            {person.known_for_department || "Acting"}
            {person.birthday ? <span>{new Date(person.birthday).getFullYear()}</span> : null}
            {credits.length ? <span>{credits.length} titles</span> : null}
          </div>
        </div>
      </div>

      <h2 className="h2" style={{ marginTop: 24 }}>Movies &amp; series</h2>
      {credits.length ? (
        <div className="grid">
          {credits.map((c) => (
            <MediaCard
              key={`${c.media_type}-${c.id}`}
              poster={imgUrl(c.poster_path)}
              title={c.title || c.name}
              sub={(c.release_date || c.first_air_date)?.slice(0, 4)}
              badge={c.media_type === "tv" ? "SERIES" : null}
              onClick={() => navigate("detail", { kind: c.media_type, id: c.id, title: c.title || c.name })}
            />
          ))}
        </div>
      ) : (
        <div className="empty">No titles found for {person.name}</div>
      )}
    </div>
  );
}

import { useEffect, useState } from "react";
import MediaCard from "../components/MediaCard.jsx";

export default function LibraryPage({ navigate }) {
  const [lib, setLib] = useState({ saved: [], history: [] });

  useEffect(() => {
    window.cj.getLibrary().then(setLib);
  }, []);

  return (
    <div>
      <h1 className="h1" style={{ marginBottom: 26 }}>
        Library
      </h1>

      <h2 className="h2">Saved</h2>
      {lib.saved?.length ? (
        <div className="grid" style={{ marginBottom: 30 }}>
          {lib.saved.map((s) => (
            <MediaCard
              key={s.key}
              poster={s.poster}
              title={s.title}
              sub={s.kind}
              onClick={() => navigate("detail", { kind: s.kind, id: s.id, title: s.title })}
            />
          ))}
        </div>
      ) : (
        <div className="empty">Nothing saved yet</div>
      )}

      <h2 className="h2">History</h2>
      {lib.history?.length ? (
        <div className="dl-list">
          {lib.history.map((h) => (
            <button
              key={h.key + h.ts}
              data-nav
              className="dl-item"
              style={{ textAlign: "left", cursor: "pointer" }}
              onClick={() => navigate("detail", { kind: h.kind, id: h.id, title: h.title })}
            >
              <div className="info">
                <div className="name">{h.title}</div>
                <div className="sub">
                  {h.kind} - {new Date(h.ts).toLocaleString()}
                </div>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className="empty">Nothing watched yet</div>
      )}
    </div>
  );
}

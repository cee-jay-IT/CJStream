import { useEffect, useState } from "react";
import { fmtBytes } from "../lib/api.js";
import { isDesktop } from "../lib/device.js";

export default function DownloadsPage({ openVideo, toast }) {
  const [tab, setTab] = useState("streams");
  const [downloads, setDownloads] = useState([]);
  const [torrents, setTorrents] = useState([]);
  const [magnet, setMagnet] = useState("");

  useEffect(() => {
    window.cj.listDownloads().then(setDownloads);
    const off = window.cj.onDownloadProgress((d) => {
      setDownloads((list) => {
        const i = list.findIndex((x) => x.id === d.id);
        if (i === -1) return [d, ...list];
        const next = [...list];
        next[i] = d;
        return next;
      });
    });
    return off;
  }, []);

  useEffect(() => {
    const refresh = () => window.cj.listTorrents().then(setTorrents);
    refresh();
    const off = window.cj.onTorrentProgress((t) => {
      setTorrents((list) => {
        const i = list.findIndex((x) => x.id === t.id);
        if (i === -1) return [t, ...list];
        const next = [...list];
        next[i] = t;
        return next;
      });
    });
    const int = setInterval(refresh, 4000);
    return () => {
      off();
      clearInterval(int);
    };
  }, []);

  const playDownload = async (d) => {
    if (!d.filePath) return toast?.("File not finished yet");
    const url = await window.cj.mediaUrl(d.filePath);
    if (url) openVideo({ url, title: d.title, downloadUrl: d.url });
    else toast?.("Cannot play this file");
  };

  const addTorrent = async () => {
    const m = magnet.trim();
    if (!m) return;
    const res = await window.cj.addTorrent({ magnet: m });
    if (!res.ok) toast?.(`Torrent failed: ${res.error}`);
    else {
      setMagnet("");
      toast?.("Torrent added");
    }
  };

  const playTorrentFile = async (t, f) => {
    const url = await window.cj.torrentStreamUrl({ id: t.id, fileIndex: f.index });
    if (url) openVideo({ url: `http://127.0.0.1:${new URL(url).port}${new URL(url).pathname}`, title: `${t.name} - ${f.name}` });
    else toast?.("Torrent not ready");
  };

  return (
    <div>
      <h1 className="h1" style={{ marginBottom: 22 }}>
        Downloads
      </h1>
      <div className="tabs">
        <button data-nav className={`tab${tab === "streams" ? " active" : ""}`} onClick={() => setTab("streams")}>
          Streams
        </button>
        {isDesktop() ? (
          <button data-nav className={`tab${tab === "torrents" ? " active" : ""}`} onClick={() => setTab("torrents")}>
            Torrents
          </button>
        ) : null}
      </div>

      {tab === "streams" && (
        <div className="dl-list">
          {downloads.length === 0 ? <div className="empty">No stream downloads yet</div> : null}
          {downloads.map((d) => (
            <div key={d.id} className="dl-item">
              <div className="info">
                <div className="name">{d.title}</div>
                <div className="sub">
                  {d.status}
                  {d.status === "downloading" || d.status === "processing" ? ` - ${Math.round(d.progress || 0)}%` : ""}
                  {d.error ? ` - ${d.error}` : ""}
                </div>
                <div className="progress">
                  <div style={{ width: `${d.progress || 0}%` }} />
                </div>
              </div>
              <span className={`status-pill${d.status === "completed" ? " done" : ""}`}>{d.status}</span>
              {d.status === "completed" ? (
                <button data-nav className="btn small" onClick={() => playDownload(d)}>
                  Play
                </button>
              ) : d.status === "error" || d.status === "cancelled" ? (
                <button
                  data-nav
                  className="btn small"
                  onClick={() => {
                    window.cj.deleteDownload(d.id);
                    window.cj.startDownload({ url: d.url, title: d.title });
                  }}
                >
                  Retry
                </button>
              ) : (
                <button data-nav className="btn small ghost" onClick={() => window.cj.cancelDownload(d.id)}>
                  Cancel
                </button>
              )}
              <button data-nav className="btn small ghost" onClick={() => window.cj.deleteDownload(d.id).then(setDownloads)}>
                Delete
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === "torrents" && isDesktop() && (
        <div>
          <div className="searchbar">
            <input
              data-nav
              placeholder="Paste a magnet link..."
              value={magnet}
              onChange={(e) => setMagnet(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addTorrent()}
            />
            <button data-nav className="btn" onClick={addTorrent}>
              Add torrent
            </button>
          </div>
          <div className="dl-list">
            {torrents.length === 0 ? <div className="empty">No torrents</div> : null}
            {torrents.map((t) => (
              <div key={t.id} className="dl-item" style={{ flexDirection: "column", alignItems: "stretch" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                  <div className="info">
                    <div className="name">{t.name || t.magnet}</div>
                    <div className="sub">
                      {Math.round((t.progress || 0) * 100)}% - {fmtBytes(t.downloaded)} / {fmtBytes(t.length)} - {fmtBytes(t.downloadSpeed || 0)}/s - {t.numPeers || 0} peers
                    </div>
                    <div className="progress">
                      <div style={{ width: `${(t.progress || 0) * 100}%` }} />
                    </div>
                  </div>
                  <span className={`status-pill${t.done ? " done" : ""}`}>{t.done ? "done" : "downloading"}</span>
                  <button data-nav className="btn small ghost" onClick={() => window.cj.removeTorrent(t.id)}>
                    Remove
                  </button>
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
                  {(t.files || [])
                    .filter((f) => /\.(mp4|mkv|webm|avi|mov|m4v)$/i.test(f.name))
                    .slice(0, 12)
                    .map((f) => (
                      <button key={f.index} data-nav className="ep-btn" style={{ padding: "5px 8px", fontSize: 11 }} onClick={() => playTorrentFile(t, f)}>
                        {f.name.split("/").pop()}
                      </button>
                    ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

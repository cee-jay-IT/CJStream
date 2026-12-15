import { useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import { nativePlayerAvailable, openNativePlayer } from "../lib/nativePlayer.js";

// Inline player overlay.
// mode "embed": web page in a <webview> (ad popups are denied in the main process)
// mode "video": direct stream in a <video> with keyboard controls, subtitles,
// audio-track selection, watch-party sync and progress save.
// All secondary actions live in the 3-dot menu so the video keeps the whole screen.
export default function PlayerOverlay({ player, hud, onClose }) {
  const { mode = "embed", url, title, downloadUrl, progressKey, tmdbId, mediaType, season, episode } = player || {};
  // Touch screens keep the native video controls; anything without touch
  // (TV remotes, gamepads, desktop keyboard) gets the remote-first HUD.
  // maxTouchPoints is reliable - many TV WebViews still define ontouchstart.
  // Settings -> Player controls can override the detection ("tv" / "touch").
  const touch = hud === "tv" ? false : hud === "touch" ? true : (navigator.maxTouchPoints || 0) > 0;
  const videoRef = useRef(null);
  const hlsRef = useRef(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [captured, setCaptured] = useState(null);
  const [hint, setHint] = useState(false);
  const [audioTracks, setAudioTracks] = useState([]);
  const [audioIndex, setAudioIndex] = useState(0);
  const [subs, setSubs] = useState([]); // [{label, url}]
  const [subOptions, setSubOptions] = useState(null); // search results
  const [subUrl, setSubUrl] = useState(null);
  const [party, setParty] = useState({ active: false, role: null, port: null, chat: [], people: 1 });
  const [chatMsg, setChatMsg] = useState("");
  const partyRef = useRef(party);
  partyRef.current = party;
  // On a TV-like device the native ExoPlayer takes over: its controls are real
  // Android views, so the remote always works. Watch-party sync needs the web
  // player, so parties stay there.
  const useNative = mode === "video" && !touch && !party.active && nativePlayerAvailable();
  useEffect(() => {
    if (useNative && url) openNativePlayer({ url, title });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useNative, url]);
  const menuRef = useRef(menuOpen);
  menuRef.current = menuOpen;

  // capture media URL for the download button
  useEffect(() => {
    if (mode !== "embed") return;
    const off = window.cj.onMediaCaptured(({ url: mediaUrl }) => setCaptured(mediaUrl));
    return off;
  }, [mode]);

  // while the menu or the subtitle panel is open, the back key closes it first
  useEffect(() => {
    if (!menuOpen && !subOptions) return;
    window.__cjOverlayBack = () => {
      setMenuOpen(false);
      setSubOptions(null);
      return true;
    };
    return () => {
      delete window.__cjOverlayBack;
    };
  }, [menuOpen, subOptions]);

  const flash = (text) => {
    setHint(text);
    setTimeout(() => setHint(false), 900);
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  };
  const seekBy = (delta) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Math.max(0, Math.min(v.duration || Infinity, v.currentTime + delta));
    flash(`${delta > 0 ? "+" : ""}${delta}s`);
  };
  const fmtClock = (sec) => {
    if (!sec || isNaN(sec)) return "0:00";
    const s = Math.floor(sec % 60);
    const m = Math.floor((sec / 60) % 60);
    const h = Math.floor(sec / 3600);
    return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
  };

  // video setup, progress restore, hls tracks
  useEffect(() => {
    if (mode !== "video" || useNative) return;
    const video = videoRef.current;
    if (!video || !url) return;

    const restore = async () => {
      if (!progressKey) return;
      const lib = await window.cj.getLibrary();
      const saved = lib.progress?.[progressKey];
      if (saved?.time > 10 && saved.time < (saved.duration || Infinity) - 20) {
        video.currentTime = saved.time;
      }
    };

    if (/\.m3u8/i.test(url) && Hls.isSupported()) {
      const hls = new Hls({ maxBufferLength: 30 });
      hls.loadSource(url);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        setAudioTracks(hls.audioTracks || []);
        setAudioIndex(hls.audioTrack ?? 0);
      });
      hlsRef.current = hls;
    } else {
      video.src = url;
    }
    video.addEventListener("loadedmetadata", restore, { once: true });
    video.play().catch(() => {});

    let last = 0;
    const save = async () => {
      if (!progressKey || !video.duration) return;
      const now = Date.now();
      if (now - last < 5000) return;
      last = now;
      const lib = await window.cj.getLibrary();
      lib.progress = { ...(lib.progress || {}), [progressKey]: { time: video.currentTime, duration: video.duration, ts: now } };
      window.cj.setLibrary(lib);
    };
    video.addEventListener("timeupdate", save);
    return () => {
      save();
      video.removeEventListener("timeupdate", save);
      hlsRef.current?.destroy();
      hlsRef.current = null;
    };
  }, [mode, url, progressKey, useNative]);

  // gamepad A with nothing focused: play/pause (dispatched by useSpatialNav)
  useEffect(() => {
    const handler = () => {
      const v = videoRef.current;
      if (!v || menuRef.current) return;
      if (v.paused) v.play().catch(() => {});
      else v.pause();
    };
    window.addEventListener("cj:activate", handler);
    return () => window.removeEventListener("cj:activate", handler);
  }, []);

  // keyboard / TV-remote / gamepad controls for the video
  useEffect(() => {
    const togglePlay = (video) => {
      if (video.paused) video.play().catch(() => {});
      else video.pause();
      flash(video.paused ? "Paused" : "Playing");
    };
    const handler = (e) => {
      const video = videoRef.current;
      if (!video) return;
      // while the options menu (or any focusable control) has focus, its
      // navigation keys win over seeking
      const active = document.activeElement;
      const onControl = !!active && active !== document.body && active.hasAttribute?.("data-nav");
      const navKeys = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter", " "];
      if (menuRef.current || (onControl && navKeys.includes(e.key))) return;
      // center/OK on a remote, Enter, Space and the media keys all play/pause
      const isCenter = e.key === "Enter" || e.key === " " || e.key === "Select" || e.keyCode === 23 || e.keyCode === 66;
      if (isCenter || e.key === "MediaPlayPause" || e.key === "MediaPlay" || e.key === "MediaPause") {
        e.preventDefault();
        togglePlay(video);
        return;
      }
      const step = e.shiftKey ? 30 : 10;
      if (e.key === "ArrowRight") { e.preventDefault(); video.currentTime = Math.min(video.duration || Infinity, video.currentTime + step); flash(`+${step}s`); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); video.currentTime = Math.max(0, video.currentTime - step); flash(`-${step}s`); }
      else if (e.key === "ArrowUp") { e.preventDefault(); video.volume = Math.min(1, Math.round((video.volume + 0.1) * 10) / 10); flash(`Volume ${Math.round(video.volume * 100)}%`); }
      else if (e.key === "ArrowDown") { e.preventDefault(); video.volume = Math.max(0, Math.round((video.volume - 0.1) * 10) / 10); flash(`Volume ${Math.round(video.volume * 100)}%`); }
      else if (e.key.toLowerCase() === "m") video.muted = !video.muted;
      else if (e.key.toLowerCase() === "f") document.fullscreenElement ? document.exitFullscreen() : video.parentElement?.requestFullscreen?.();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  // watch party wiring
  useEffect(() => {
    const off = window.cj.onPartyEvent((ev) => {
      if (ev.type === "remote") {
        const msg = ev.msg;
        if (msg.type === "state" && videoRef.current) {
          const v = videoRef.current;
          const drift = Math.abs(v.currentTime - msg.time);
          if (msg.playing && v.paused) v.play().catch(() => {});
          if (!msg.playing && !v.paused) v.pause();
          if (drift > 2) v.currentTime = msg.time;
        } else if (msg.type === "chat") {
          setParty((p) => ({ ...p, chat: [...p.chat.slice(-40), `${msg.name}: ${msg.text}`] }));
        } else if (msg.type === "hello") {
          setParty((p) => ({ ...p, chat: [...p.chat.slice(-40), `${msg.name} joined`] }));
        }
      } else if (ev.type === "participants") {
        setParty((p) => ({ ...p, people: ev.count }));
      } else if (ev.type === "disconnected") {
        setParty((p) => ({ ...p, active: false }));
      }
    });
    return off;
  }, []);

  const partyBroadcast = (msg) => {
    if (partyRef.current.active) window.cj.partySend(msg);
  };
  const onVideoState = (playing) => {
    const v = videoRef.current;
    if (v && partyRef.current.active) partyBroadcast({ type: "state", playing, time: v.currentTime });
  };

  const startParty = async () => {
    const res = await window.cj.partyStart();
    if (res.ok) setParty((p) => ({ ...p, active: true, role: "host", port: res.port }));
    flash(res.ok ? `Room on port ${res.port}` : `Party failed: ${res.error}`);
  };
  const joinParty = async () => {
    const hp = prompt("Host address (ip:port):", "");
    if (!hp) return;
    const [host, port] = hp.split(":");
    const res = await window.cj.partyJoin({ host, port: Number(port), name: "Guest" });
    if (res.ok) setParty((p) => ({ ...p, active: true, role: "guest" }));
    else flash(`Join failed: ${res.error}`);
  };
  const leaveParty = () => {
    window.cj.partyLeave();
    setParty({ active: false, role: null, port: null, chat: [], people: 1 });
  };
  const sendChat = () => {
    if (!chatMsg.trim()) return;
    partyBroadcast({ type: "chat", name: party.role === "host" ? "Host" : "Guest", text: chatMsg.trim() });
    setParty((p) => ({ ...p, chat: [...p.chat.slice(-40), `You: ${chatMsg.trim()}`] }));
    setChatMsg("");
  };

  // subtitle loading
  const convertToVtt = (text) => {
    if (/^\s*WEBVTT/.test(text)) return text;
    // SRT -> VTT
    return (
      "WEBVTT\n\n" +
      text
        .replace(/\r/g, "")
        .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2")
        .replace(/^\d+\s*$/gm, "")
        .trim()
    );
  };
  const searchSubs = async () => {
    if (!tmdbId) return flash("No metadata id for subtitles");
    const settings = await window.cj.getSettings();
    const results = await window.cj.searchSubtitles({ id: tmdbId, season, episode, languages: settings.subtitleLang || "en" });
    if (!results.length) return flash("No subtitles found");
    setSubOptions(results);
    setMenuOpen(false);
  };
  const loadSub = async (option) => {
    try {
      const text = await window.cj.fetchSubtitle({ url: option.url });
      const vtt = convertToVtt(text);
      const blob = new Blob([vtt], { type: "text/vtt" });
      const burl = URL.createObjectURL(blob);
      setSubs((s) => [...s, { label: `${option.language}${option.hi ? " (HI)" : ""}`, url: burl }]);
      setSubUrl(burl);
      setSubOptions(null);
      setMenuOpen(false);
    } catch (e) {
      flash(`Subtitle failed: ${e.message || e}`);
    }
  };

  const doDownload = () => {
    const target = downloadUrl || captured;
    if (!target) return;
    window.cj.startDownload({ url: target, title: title || "download" });
    flash("Download queued");
  };
  const canDownload = mode === "video" ? !!downloadUrl : !!captured;

  return (
    <div className="player-wrap">
      <div className="player-stage">
        {mode === "embed" ? (
          navigator.userAgent.includes("Electron") ? (
            <webview src={url} partition="persist:player" style={{ flex: 1, minHeight: 0 }} />
          ) : (
            <iframe
              src={url}
              title={title || "player"}
              style={{ flex: 1, minHeight: 0, border: 0, background: "#000" }}
              allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
              allowFullScreen
            />
          )
        ) : useNative ? (
          <div className="native-player-note">
            <div className="h2">Playing in the native TV player</div>
            <div className="tiny">The ExoPlayer window has the remote-friendly controls. Press Back to return.</div>
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              playsInline
              controls={touch}
              onPlay={() => { setPlaying(true); onVideoState(true); }}
              onPause={() => { setPlaying(false); onVideoState(false); }}
              onSeeked={() => onVideoState(!videoRef.current?.paused)}
              onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
              onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
            >
              {subs.map((t, i) => (
                <track key={t.url} kind="subtitles" src={t.url} label={t.label} default={t.url === subUrl || (i === 0 && !subUrl)} />
              ))}
            </video>
            {hint ? <div className="player-hint">{hint}</div> : null}

            {/* remote HUD: centered transport buttons + seek row, all focusable */}
            {!touch ? (
              <div className="player-controls">
                <div className="ctrl-buttons">
                  <button data-nav className="ctrl-btn" title="Back 10 seconds" onClick={() => seekBy(-10)}>
                    {"\u23EA"} 10
                  </button>
                  <button data-nav className="ctrl-btn ctrl-play" title={playing ? "Pause" : "Play"} onClick={togglePlay}>
                    {playing ? "\u275A\u275A" : "\u25B6"}
                  </button>
                  <button data-nav className="ctrl-btn" title="Forward 10 seconds" onClick={() => seekBy(10)}>
                    10 {"\u23E9"}
                  </button>
                </div>
                <div className="ctrl-seek">
                  <span className="ctrl-time">{fmtClock(time)}</span>
                  <input
                    data-nav
                    className="seek"
                    type="range"
                    min="0"
                    max={duration || 0}
                    step="10"
                    value={Math.min(time, duration || 0)}
                    title="Seek"
                    onChange={(e) => {
                      if (videoRef.current) videoRef.current.currentTime = Number(e.target.value);
                    }}
                  />
                  <span className="ctrl-time">{fmtClock(duration)}</span>
                  <button
                    data-nav
                    className="ctrl-btn ctrl-fs"
                    title="Fullscreen"
                    onClick={() => (document.fullscreenElement ? document.exitFullscreen() : videoRef.current?.parentElement?.requestFullscreen?.())}
                  >
                    {"\u26F6"}
                  </button>
                </div>
              </div>
            ) : null}
          </>
        )}

        <button
          data-nav
          className="player-menu-btn"
          title="Options"
          onClick={() => {
            // the same button also dismisses the subtitle panel on touch
            setSubOptions(null);
            setMenuOpen((o) => !o);
          }}
        >
          {"\u22EE"}
        </button>

        {menuOpen ? (
          <div className="player-menu">
            <div className="player-menu-title">{title || "Now playing"}</div>

            {mode === "video" && audioTracks.length > 1 ? (
              <select
                data-nav
                value={audioIndex}
                onChange={(e) => {
                  const i = Number(e.target.value);
                  setAudioIndex(i);
                  if (hlsRef.current) hlsRef.current.audioTrack = i;
                }}
                title="Audio track"
              >
                {audioTracks.map((t, i) => (
                  <option key={i} value={i}>{t.name || t.lang || `Audio ${i + 1}`}</option>
                ))}
              </select>
            ) : null}

            {mode === "video" ? (
              <button data-nav className="btn small ghost" onClick={searchSubs}>
                Subtitles
              </button>
            ) : null}

            {party.active ? (
              <>
                <div className="tiny">
                  {party.role === "host" ? `Party - port ${party.port}` : "In party"} - {party.people} watching
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <input
                    data-nav
                    placeholder="Chat..."
                    value={chatMsg}
                    onChange={(e) => setChatMsg(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && sendChat()}
                    style={{ flex: 1, padding: "5px 8px" }}
                  />
                  <button data-nav className="btn small ghost" onClick={sendChat}>
                    Send
                  </button>
                </div>
                <button data-nav className="btn small ghost" onClick={leaveParty}>
                  Leave party
                </button>
              </>
            ) : (
              <div style={{ display: "flex", gap: 6 }}>
                {/* hosting needs the desktop shell; joining works everywhere */}
                {navigator.userAgent.includes("Electron") ? (
                  <button data-nav className="btn small ghost" style={{ flex: 1 }} onClick={startParty} title="Host a watch party">
                    Party
                  </button>
                ) : null}
                <button data-nav className="btn small ghost" style={{ flex: 1 }} onClick={joinParty} title="Join a watch party">
                  Join
                </button>
              </div>
            )}

            <button data-nav className="btn small ghost" disabled={!canDownload} onClick={doDownload}>
              Download
            </button>

            <button data-nav className="btn small" onClick={onClose}>
              Close player
            </button>
          </div>
        ) : null}

        {subOptions ? (
          <div className="player-subpanel">
            <div className="subpanel-head">
              <div className="tiny">Subtitles - pick one</div>
            </div>
            {subOptions.map((s, i) => (
              <button key={i} data-nav className="ep-btn" style={{ textAlign: "left", marginBottom: 4 }} onClick={() => loadSub(s)}>
                {s.language} {s.hi ? "(HI)" : ""} - {s.display || ""}
              </button>
            ))}
          </div>
        ) : null}

        {party.active && party.chat.length > 0 ? (
          <div className="player-chat">
            {party.chat.slice(-6).map((line, i) => (
              <div key={i}>{line}</div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

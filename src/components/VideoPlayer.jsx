import { useEffect, useRef } from "react";
import Hls from "hls.js";

export default function VideoPlayer({ src, title, onClose, onDownload, downloadUrl }) {
  const videoRef = useRef(null);
  const hlsRef = useRef(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;
    if (/\.m3u8/i.test(src) && Hls.isSupported()) {
      const hls = new Hls({ maxBufferLength: 30 });
      hls.loadSource(src);
      hls.attachMedia(video);
      hlsRef.current = hls;
    } else {
      video.src = src;
    }
    video.play().catch(() => {});
    return () => {
      hlsRef.current?.destroy();
      hlsRef.current = null;
    };
  }, [src]);

  return (
    <div className="player-wrap">
      <video ref={videoRef} controls autoPlay playsInline />
      <div className="player-bar">
        <div style={{ flex: 1, fontSize: 13, fontWeight: 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {title || "Now playing"}
        </div>
        {onDownload ? (
          <button data-nav className="btn small ghost" onClick={onDownload}>
            Download
          </button>
        ) : null}
        <button data-nav className="btn small" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}

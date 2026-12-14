// Startup splash shown while settings load. Same look as the inline splash in
// index.html, so the handoff from the static page to React is seamless.
export default function Splash() {
  return (
    <div className="boot-splash">
      <div className="boot-title">CJ STREAM</div>
      <div className="boot-tagline">Quality Movizo Streaming</div>
      <div className="boot-credit">A CJ production</div>
    </div>
  );
}

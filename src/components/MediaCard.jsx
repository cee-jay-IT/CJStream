export default function MediaCard({ poster, title, sub, badge, onClick }) {
  return (
    <button data-nav className="card" onClick={onClick} title={title}>
      <div className="poster">
        {poster ? <img src={poster} alt="" loading="lazy" draggable={false} /> : null}
        {badge ? <span className="badge">{badge}</span> : null}
      </div>
      <div className="title">{title}</div>
      {sub ? <div className="sub muted">{sub}</div> : null}
    </button>
  );
}

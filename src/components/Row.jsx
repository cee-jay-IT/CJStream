export default function Row({ title, children, onMore }) {
  return (
    <section className="row">
      <div className="row-head">
        <h2 className="h2" style={{ margin: 0 }}>
          {title}
        </h2>
        {onMore ? (
          <button data-nav className="tiny" style={{ color: "var(--text-2)" }} onClick={onMore}>
            see all
          </button>
        ) : null}
      </div>
      <div className="row-scroller">{children}</div>
    </section>
  );
}

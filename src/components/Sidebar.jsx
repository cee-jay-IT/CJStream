const ITEMS = [
  { id: "home", label: "Home", icon: "\u2302" },
  { id: "search", label: "Search", icon: "\u2315" },
  { id: "downloads", label: "Downloads", icon: "\u2193" },
  { id: "library", label: "Library", icon: "\u2630" },
  { id: "settings", label: "Settings", icon: "\u2699" },
];

export default function Sidebar({ active, onNavigate }) {
  return (
    <aside className="sidebar">
      <nav>
        {ITEMS.map((item) => (
          <button
            key={item.id}
            data-nav
            className={`nav-item${active === item.id ? " active" : ""}`}
            onClick={() => onNavigate(item.id)}
          >
            <span className="ico">{item.icon}</span> {item.label}
          </button>
        ))}
      </nav>
      <div className="foot">
        CJ STREAM v0.1
        <br />
        minimal. yours.
      </div>
    </aside>
  );
}

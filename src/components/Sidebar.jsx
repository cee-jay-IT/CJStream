import Logo from "./Logo.jsx";

const ITEMS = [
  { id: "home", label: "Home", icon: "\u2302" },
  { id: "search", label: "Search", icon: "\u2315" },
  { id: "downloads", label: "Downloads", icon: "\u2193" },
  { id: "library", label: "Library", icon: "\u2630" },
  { id: "settings", label: "Settings", icon: "\u2699" },
];

export default function Sidebar({ active, onNavigate, collapsed, onToggle }) {
  return (
    <aside className={`sidebar${collapsed ? " collapsed" : ""}`}>
      <div className="sidebar-head">
        {collapsed ? null : <Logo size={15} withStream />}
        <button
          data-nav
          className="rail-toggle"
          onClick={onToggle}
          title={collapsed ? "Expand menu" : "Collapse menu"}
        >
          <span className="ico">{collapsed ? "\u00BB" : "\u00AB"}</span>
        </button>
      </div>
      <nav>
        {ITEMS.map((item) => (
          <button
            key={item.id}
            data-nav
            className={`nav-item${active === item.id ? " active" : ""}`}
            onClick={() => onNavigate(item.id)}
            title={item.label}
          >
            <span className="ico">{item.icon}</span> <span className="lbl">{item.label}</span>
          </button>
        ))}
      </nav>
      <div className="foot">
        CJ STREAM v0.1
        <br />
        minimal. yours.
      </div>
      <div className="rail-logo" title="CJ Stream">
        <Logo size={15} withStream={false} />
      </div>
    </aside>
  );
}

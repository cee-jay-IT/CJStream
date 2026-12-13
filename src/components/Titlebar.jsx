import Logo from "./Logo.jsx";

export default function Titlebar() {
  return (
    <div className="titlebar">
      <Logo size={18} />
      <div className="spacer" />
      <button data-nav="chrome" title="Minimize" onClick={() => window.cj.minimize()}>
        &#x2013;
      </button>
      <button data-nav="chrome" title="Maximize" onClick={() => window.cj.toggleMaximize()}>
        &#x25A1;
      </button>
      <button data-nav="chrome" className="close" title="Close" onClick={() => window.cj.close()}>
        &#x2715;
      </button>
    </div>
  );
}

import Logo from "./Logo.jsx";

const isDesktop = () => navigator.userAgent.includes("Electron");

export default function Titlebar() {
  return (
    <div className="titlebar">
      <Logo size={18} />
      <div className="spacer" />
      {/* window controls only make sense in the Electron shell - on TV/phone
          they would just be three dead stops for the remote */}
      {isDesktop() ? (
        <>
          <button data-nav title="Minimize" onClick={() => window.cj.minimize()}>
            &#x2013;
          </button>
          <button data-nav title="Maximize" onClick={() => window.cj.toggleMaximize()}>
            &#x25A1;
          </button>
          <button data-nav className="close" title="Close" onClick={() => window.cj.close()}>
            &#x2715;
          </button>
        </>
      ) : null}
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from "react";
import Titlebar from "./components/Titlebar.jsx";
import Sidebar from "./components/Sidebar.jsx";
import Splash from "./components/Splash.jsx";
import useSpatialNav from "./lib/useSpatialNav.js";
import { isDesktop } from "./lib/device.js";
import HomePage from "./pages/HomePage.jsx";
import SearchPage from "./pages/SearchPage.jsx";
import DetailPage from "./pages/DetailPage.jsx";
import DownloadsPage from "./pages/DownloadsPage.jsx";
import LibraryPage from "./pages/LibraryPage.jsx";
import SettingsPage from "./pages/SettingsPage.jsx";
import PersonPage from "./pages/PersonPage.jsx";
import PlayerOverlay from "./components/PlayerOverlay.jsx";

const HOME = { name: "home", params: {} };

export default function App() {
  useSpatialNav();
  const [settings, setSettings] = useState(null);
  const [route, setRoute] = useState(HOME);
  const [video, setVideo] = useState(null); // { url, title, downloadUrl }
  const [toast, setToast] = useState(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const stack = useRef([]);

  useEffect(() => {
    window.cj.getSettings().then((s) => {
      setSettings(s);
      document.documentElement.dataset.theme = s.theme || "dark";
      // the sidebar starts collapsed; the toggle remembers the user's choice
      setSidebarCollapsed(s.sidebarCollapsed ?? true);
    });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  // captured media URLs from the player window
  useEffect(() => {
    const off = window.cj.onMediaCaptured(({ url }) => {
      setToast(`Media URL captured - downloadable from the player toolbar`);
    });
    return off;
  }, []);

  const navigate = useCallback((name, params = {}) => {
    setRoute((cur) => {
      stack.current.push(cur);
      return { name, params };
    });
  }, []);

  const back = useCallback(() => {
    // overlays (player menu, subtitle panel...) get the first chance to consume it
    if (window.__cjOverlayBack && window.__cjOverlayBack()) return;
    if (video) {
      setVideo(null);
      return;
    }
    setRoute((cur) => stack.current.pop() || HOME);
  }, [video]);

  useEffect(() => {
    const handler = () => back();
    window.addEventListener("cj:back", handler);
    return () => window.removeEventListener("cj:back", handler);
  }, [back]);

  // Android/TV hardware back: MainActivity asks the page first; anything left
  // to close (player, detail page...) is consumed here, otherwise the app exits.
  useEffect(() => {
    const handler = (e) => {
      if (video) {
        setVideo(null);
        e.preventDefault();
      } else if (stack.current.length) {
        back();
        e.preventDefault();
      }
    };
    window.__cjBack = () => {
      const ev = new Event("cj:native-back", { cancelable: true });
      window.dispatchEvent(ev);
      return ev.defaultPrevented ? "1" : "0";
    };
    window.addEventListener("cj:native-back", handler);
    return () => {
      window.removeEventListener("cj:native-back", handler);
      delete window.__cjBack;
    };
  }, [back, video]);

  const updateSettings = useCallback(async (patch) => {
    const next = await window.cj.setSettings(patch);
    setSettings(next);
    if (patch.theme) document.documentElement.dataset.theme = patch.theme;
  }, []);

  const toggleSidebar = useCallback(() => {
    const next = !sidebarCollapsed;
    setSidebarCollapsed(next);
    window.cj.setSettings({ sidebarCollapsed: next });
  }, [sidebarCollapsed]);

  const openVideo = useCallback((v) => setVideo(v), []);

  if (!settings) {
    return <Splash />;
  }

  const props = { navigate, back, settings, updateSettings, openVideo, toast: setToast };

  return (
    <div className="app">
      {/* while watching, the player takes the whole screen - no logo bar above it */}
      {isDesktop() && !video ? <Titlebar /> : null}
      <div className="shell">
        <Sidebar
          active={route.name}
          onNavigate={(id) => navigate(id)}
          collapsed={sidebarCollapsed}
          onToggle={toggleSidebar}
        />
        <main className="main">
          {route.name === "home" && <HomePage {...props} />}
          {route.name === "search" && <SearchPage {...props} params={route.params} />}
          {route.name === "detail" && <DetailPage {...props} params={route.params} />}
          {route.name === "downloads" && <DownloadsPage {...props} />}
          {route.name === "library" && <LibraryPage {...props} />}
          {route.name === "settings" && <SettingsPage {...props} />}
          {route.name === "person" && <PersonPage {...props} params={route.params} />}
        </main>
      </div>
      {video && <PlayerOverlay player={video} hud={settings.playerHud} onClose={() => setVideo(null)} />}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}


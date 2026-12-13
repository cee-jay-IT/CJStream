import { useCallback, useEffect, useRef, useState } from "react";
import Titlebar from "./components/Titlebar.jsx";
import Sidebar from "./components/Sidebar.jsx";
import useSpatialNav from "./lib/useSpatialNav.js";
import HomePage from "./pages/HomePage.jsx";
import SearchPage from "./pages/SearchPage.jsx";
import DetailPage from "./pages/DetailPage.jsx";
import DownloadsPage from "./pages/DownloadsPage.jsx";
import LibraryPage from "./pages/LibraryPage.jsx";
import SettingsPage from "./pages/SettingsPage.jsx";
import PlayerOverlay from "./components/PlayerOverlay.jsx";

const HOME = { name: "home", params: {} };

export default function App() {
  useSpatialNav();
  const [settings, setSettings] = useState(null);
  const [route, setRoute] = useState(HOME);
  const [video, setVideo] = useState(null); // { url, title, downloadUrl }
  const [toast, setToast] = useState(null);
  const stack = useRef([]);

  useEffect(() => {
    window.cj.getSettings().then((s) => {
      setSettings(s);
      document.documentElement.dataset.theme = s.theme || "dark";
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

  const updateSettings = useCallback(async (patch) => {
    const next = await window.cj.setSettings(patch);
    setSettings(next);
    if (patch.theme) document.documentElement.dataset.theme = patch.theme;
  }, []);

  const openVideo = useCallback((v) => setVideo(v), []);

  if (!settings) {
    return (
      <div className="app">
        <Titlebar />
        <div className="spinner" />
      </div>
    );
  }

  const props = { navigate, back, settings, updateSettings, openVideo, toast: setToast };

  return (
    <div className="app">
      <Titlebar />
      <div className="shell">
        <Sidebar active={route.name} onNavigate={(id) => navigate(id)} />
        <main className="main">
          {route.name === "home" && <HomePage {...props} />}
          {route.name === "search" && <SearchPage {...props} params={route.params} />}
          {route.name === "detail" && <DetailPage {...props} params={route.params} />}
          {route.name === "downloads" && <DownloadsPage {...props} />}
          {route.name === "library" && <LibraryPage {...props} />}
          {route.name === "settings" && <SettingsPage {...props} />}
        </main>
      </div>
      {video && <PlayerOverlay player={video} onClose={() => setVideo(null)} />}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}


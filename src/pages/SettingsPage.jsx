import { useEffect, useState } from "react";
import { isDesktop } from "../lib/device.js";

export default function SettingsPage({ settings, updateSettings }) {
  const [ext, setExt] = useState(null);
  const [nuvio, setNuvio] = useState(null);

  useEffect(() => {
    window.cj.extensionsList().then(setExt);
    window.cj.nuvioList().then(setNuvio);
  }, []);

  const pick = async (key) => {
    const folder = await window.cj.pickFolder();
    if (folder) updateSettings({ [key]: folder });
  };

  return (
    <div>
      <h1 className="h1" style={{ marginBottom: 26 }}>
        Settings
      </h1>

      <div className="setting-group">
        <div className="setting-row">
          <div>
            <div className="label">Theme</div>
            <div className="desc">Black &amp; white, both ways</div>
          </div>
          <div className="theme-toggle">
            <button data-nav className={settings.theme === "dark" ? "active" : ""} onClick={() => updateSettings({ theme: "dark" })}>
              Dark
            </button>
            <button data-nav className={settings.theme === "light" ? "active" : ""} onClick={() => updateSettings({ theme: "light" })}>
              Light
            </button>
          </div>
        </div>
        {/* folder pickers only exist in the Electron shell */}
        {isDesktop() ? (
          <>
            <div className="setting-row">
              <div>
                <div className="label">Download folder</div>
                <div className="path">{settings.downloadDir}</div>
              </div>
              <button data-nav className="btn small ghost" onClick={() => pick("downloadDir")}>
                Change
              </button>
            </div>
            <div className="setting-row">
              <div>
                <div className="label">Downloader folder (vid-dl)</div>
                <div className="desc">
                  {settings.downloaderFolder ? "Configured" : "Not configured - HLS downloads will fail"}
                </div>
                <div className="path">{settings.downloaderFolder || "(none)"}</div>
              </div>
              <button data-nav className="btn small ghost" onClick={() => pick("downloaderFolder")}>
                Change
              </button>
            </div>
          </>
        ) : null}
        <div className="setting-row">
          <div>
            <div className="label">Subtitle language</div>
            <div className="desc">Used when downloading subtitles</div>
          </div>
          <select data-nav value={settings.subtitleLang} onChange={(e) => updateSettings({ subtitleLang: e.target.value })}>
            <option value="en">English</option>
            <option value="fr">French</option>
            <option value="es">Spanish</option>
            <option value="pt">Portuguese</option>
          </select>
        </div>
        <div className="setting-row">
          <div>
            <div className="label">Player controls</div>
            <div className="desc">TV shows the remote HUD (play, seek, 10s skip); Touch keeps the native video controls</div>
          </div>
          <select data-nav value={settings.playerHud || "auto"} onChange={(e) => updateSettings({ playerHud: e.target.value })}>
            <option value="auto">Auto</option>
            <option value="tv">TV / remote</option>
            <option value="touch">Touch</option>
          </select>
        </div>
      </div>

      {/* plugin hosts only run in the Electron shell */}
      <div className="setting-group" hidden={!isDesktop()}>
        <div className="setting-row">
          <div>
            <div className="label">Extensions</div>
            <div className="desc">
              JS plugins that add streaming sources. Folder: <span className="path">{ext?.dir || "..."}</span>
            </div>
            {ext?.errors?.length ? <div className="desc" style={{ color: "var(--text)" }}>{ext.errors.join(" | ")}</div> : null}
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button data-nav className="btn small ghost" onClick={() => window.cj.extensionsInstall().then((r) => r?.extensions && window.cj.extensionsList().then(setExt))}>
              Install zip
            </button>
            <button data-nav className="btn small ghost" onClick={() => window.cj.extensionsReload().then(setExt)}>
              Reload
            </button>
            <button data-nav className="btn small ghost" onClick={() => window.cj.extensionsOpenFolder()}>
              Open folder
            </button>
          </div>
        </div>
        {ext?.extensions?.length ? (
          ext.extensions.map((x) => (
            <div key={x.id} className="setting-row">
              <div>
                <div className="label">
                  {x.label} <span className="tiny">v{x.version}</span>
                </div>
                <div className="desc">{x.description || x.types.join(", ")}</div>
              </div>
              <button data-nav className="btn small ghost" onClick={() => window.cj.extensionsRemove(x.id).then((r) => setExt((e) => ({ ...e, extensions: r.extensions })))}>
                Remove
              </button>
            </div>
          ))
        ) : (
          <div className="setting-row">
            <div className="desc">No extensions installed.</div>
          </div>
        )}
      </div>

      <div className="setting-group" hidden={!isDesktop()}>
        <div className="setting-row">
          <div>
            <div className="label">Nuvio plugins</div>
            <div className="desc">
              Nuvio-format sources (the same plugins ClipBox runs on Android). Folder: <span className="path">{nuvio?.dir || "..."}</span>
            </div>
            {nuvio?.errors?.length ? <div className="desc" style={{ color: "var(--text)" }}>{nuvio.errors.join(" | ")}</div> : null}
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button data-nav className="btn small ghost" onClick={() => window.cj.nuvioInstall().then((r) => r?.plugins && window.cj.nuvioList().then(setNuvio))}>
              Install zip
            </button>
            <button data-nav className="btn small ghost" onClick={() => window.cj.nuvioReload().then(setNuvio)}>
              Reload
            </button>
            <button data-nav className="btn small ghost" onClick={() => window.cj.nuvioOpenFolder()}>
              Open folder
            </button>
          </div>
        </div>
        {nuvio?.plugins?.length ? (
          nuvio.plugins.map((x) => (
            <div key={x.id} className="setting-row">
              <div>
                <div className="label">{x.name}</div>
                <div className="desc">{x.types.join(", ")}</div>
              </div>
              <button data-nav className="btn small ghost" onClick={() => window.cj.nuvioRemove(x.id).then((r) => setNuvio((n) => ({ ...n, ...r })))}>
                Remove
              </button>
            </div>
          ))
        ) : (
          <div className="setting-row">
            <div className="desc">No Nuvio plugins installed.</div>
          </div>
        )}
      </div>

      <div className="setting-group">
        <div className="setting-row">
          <div>
            <div className="label">CJ Stream</div>
            <div className="desc">
              v0.1 - Electron + React. Streaming sources inspired by Streambert, Cinextma, Flick and Seanime.
              Anime streams via AllManga (from Streambert, GPL-3.0).
            </div>
          </div>
        </div>
      </div>

      <div className="setting-group">
        <div className="setting-row">
          <div>
            <div className="label">Controller</div>
            <div className="desc">
              Any standard gamepad works: D-pad/stick to move, A to select, B to go back. Keyboard: arrows + Enter + Esc.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

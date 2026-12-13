// CJ Stream - Nuvio-format plugin runtime.
//
// Nuvio plugins (the same format ClipBox runs on Android) export
//   getStreams(tmdbId, mediaType, season, episode) -> [{ name, title, url, quality, headers }]
// and may use fetch, cheerio and crypto-js. This module loads a plugin file in an
// isolated module scope, gives it those helpers and normalizes the streams it
// returns into CJ Stream source objects.
//
// No Electron dependency here so the runtime can be exercised with plain Node.

const fs = require("fs");
const path = require("path");

const FETCH_TIMEOUT_MS = 30000;
const RUN_TIMEOUT_MS = 60000;

// Modules a plugin can require. Relative paths are resolved inside the plugin
// folder; everything else must be on this list.
function availableModule(name) {
  switch (name) {
    case "cheerio":
    case "cheerio-without-node-native":
    case "react-native-cheerio":
      return require("cheerio");
    case "crypto-js":
      return require("crypto-js");
    default:
      return undefined;
  }
}

function resolveFile(rootDir, request) {
  const base = path.resolve(rootDir, request);
  const candidates = [base, `${base}.js`, path.join(base, "index.js")];
  for (const file of candidates) {
    if (fs.existsSync(file) && fs.statSync(file).isFile()) return file;
  }
  return null;
}

// Load a plugin file as a CommonJS module, with requires confined to the plugin
// folder plus the allowed library list.
function loadModule(file, cache, settings) {
  const full = path.resolve(file);
  if (cache.has(full)) return cache.get(full).exports;
  const mod = { exports: {} };
  cache.set(full, mod);
  const code = fs.readFileSync(full, "utf8");
  const dir = path.dirname(full);
  const req = (name) => {
    const lib = availableModule(name);
    if (lib !== undefined) return lib;
    if (name.startsWith(".") || path.isAbsolute(name)) {
      const target = resolveFile(dir, name);
      if (!target) throw new Error(`Cannot find module '${name}'`);
      return loadModule(target, cache, settings);
    }
    throw new Error(`Module '${name}' is not available to Nuvio plugins`);
  };
  runInScope(code, mod, req, settings, full);
  return mod.exports;
}

// Execute plugin code with browser-ish globals, the way the Nuvio/ClipBox host does.
function runInScope(code, mod, req, settings, filename) {
  const scopeFetch = (input, init = {}) => {
    const opts = { ...init };
    if (!opts.signal) opts.signal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
    return fetch(input, opts);
  };
  const scope = {
    SCRAPER_SETTINGS: settings || {},
    fetch: scopeFetch,
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    atob,
    btoa,
    URL,
    URLSearchParams,
    TextDecoder,
    TextEncoder,
    Buffer,
    process: undefined,
  };
  const fn = new Function(
    "module", "exports", "require", "global", "globalThis", "window", "self",
    "fetch", "console", "setTimeout", "clearTimeout", "setInterval", "clearInterval",
    "atob", "btoa", "URL", "URLSearchParams", "TextDecoder", "TextEncoder",
    "SCRAPER_SETTINGS", "__filename", "__dirname",
    `${code}
;if (typeof getStreams === 'function' && !module.exports.getStreams) module.exports.getStreams = getStreams;
return module;`
  );
  fn(
    mod, mod.exports, req,
    scope, scope, scope, scope,
    scope.fetch, scope.console, scope.setTimeout, scope.clearTimeout,
    scope.setInterval, scope.clearInterval,
    scope.atob, scope.btoa, scope.URL, scope.URLSearchParams,
    scope.TextDecoder, scope.TextEncoder, scope.SCRAPER_SETTINGS,
    filename, path.dirname(filename)
  );
}

function withTimeout(promise, ms, message) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// Normalize one Nuvio stream object into a CJ Stream source.
function toSource(stream, plugin) {
  if (!stream || !stream.url) return null;
  const headers = stream.headers || {};
  const referer = headers.Referer || headers.referer || stream.referer || undefined;
  const label = [stream.name, stream.quality].filter(Boolean).join(" - ") || stream.title || plugin.label;
  return {
    label,
    title: stream.title || "",
    url: stream.url,
    referer,
    quality: stream.quality || "",
    plugin: plugin.label,
    pluginId: plugin.id,
  };
}

// Run one provider entry (manifest record) for one title.
async function runProvider(entry, args, cache) {
  const plugin = { id: entry.id, label: entry.name || entry.id };
  let settings = {};
  if (entry.settingsFile && fs.existsSync(entry.settingsFile)) {
    try {
      settings = JSON.parse(fs.readFileSync(entry.settingsFile, "utf8"));
    } catch {
      settings = {};
    }
  }
  const mod = loadModule(entry.file, cache, settings);
  const getStreams = mod && (mod.getStreams || mod.default);
  if (typeof getStreams !== "function") throw new Error("plugin has no getStreams");
  const list = await withTimeout(
    Promise.resolve(getStreams(String(args.id), args.mediaType, args.season, args.episode)),
    RUN_TIMEOUT_MS,
    "provider timed out"
  );
  return (Array.isArray(list) ? list : []).map((s) => toSource(s, plugin)).filter(Boolean);
}

// Run every enabled entry, isolating failures. Returns sources plus per-plugin errors.
async function runAll(entries, args) {
  const cache = new Map();
  const results = await Promise.allSettled(
    entries.map(async (entry) => ({ entry, sources: await runProvider(entry, args, cache) }))
  );
  const sources = [];
  const errors = [];
  for (const r of results) {
    if (r.status === "fulfilled") {
      sources.push(...r.value.sources);
    } else {
      errors.push({ id: r.reason?.pluginId, error: String(r.reason?.message || r.reason) });
    }
  }
  return { sources, errors };
}

// Read a manifest (single object or array) and return provider entries.
function readManifest(manifestPath) {
  const raw = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const list = Array.isArray(raw) ? raw : [raw];
  const dir = path.dirname(manifestPath);
  return list
    .filter((m) => m && m.enabled !== false)
    .map((m) => ({
      id: m.id || path.basename(dir),
      name: m.name || m.id || path.basename(dir),
      file: path.resolve(dir, m.filename || "index.js"),
      supportedTypes: m.supportedTypes || ["movie", "tv"],
      settingsFile: path.join(dir, "settings.json"),
    }))
    .filter((e) => fs.existsSync(e.file));
}

module.exports = { loadModule, runProvider, runAll, readManifest, toSource, FETCH_TIMEOUT_MS, RUN_TIMEOUT_MS };

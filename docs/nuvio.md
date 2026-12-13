# Nuvio plugins

CJ Stream can run **Nuvio-format** plugins. This is the same plugin format the
ClipBox Android app executes, so providers written for either app work here
unchanged.

They live in `%APPDATA%/cjstream/nuvio/<plugin>/` and are managed from
Settings -> Nuvio plugins (install zip, reload, open folder, remove).

## Structure

```
my-plugin/
  manifest.json
  provider.js
```

### manifest.json

A single object or an array of objects:

```json
{
  "id": "my-plugin",
  "name": "My Provider",
  "filename": "provider.js",
  "supportedTypes": ["movie", "tv"],
  "enabled": true
}
```

`filename` may point anywhere inside the plugin folder. `enabled: false`
disables the entry without removing it. An optional `settings.json` next to
the manifest is exposed to the plugin as `SCRAPER_SETTINGS`.

### provider.js

The plugin exports `getStreams`:

```js
function getStreams(tmdbId, mediaType, season, episode) {
  return fetch(`https://example.com/api/${tmdbId}`)
    .then((r) => r.json())
    .then((data) => data.streams.map((s) => ({
      name: "My Provider",
      title: s.title,
      url: s.url,
      quality: s.quality,
      headers: { Referer: "https://example.com" },
    })));
}

module.exports = { getStreams };
```

`tmdbId` is always a string, `mediaType` is `"movie"` or `"tv"`, and
`season`/`episode` are numbers for TV (null for movies).

Each stream object may contain:

| field     | description |
|-----------|-------------|
| `name`    | provider label (shown in the source chip) |
| `title`   | stream description |
| `url`     | direct stream URL (m3u8 / mp4 / mpd) |
| `quality` | quality label, e.g. `1080p` |
| `headers` | request headers; `Referer` is forwarded to the player |

Streams without a `url` are dropped. Streams are proxied through the local
media server, so the referer header is preserved during playback.

## Available modules

| require | provides |
|---------|----------|
| `cheerio`, `cheerio-without-node-native`, `react-native-cheerio` | HTML parsing |
| `crypto-js` | hashing / decryption |
| relative paths (`./helper.js`) | other files in the plugin folder |

`fetch`, `console`, `setTimeout`, `atob`/`btoa`, `URL` and `URLSearchParams`
are available as globals. Each provider is isolated: one failing plugin never
blocks the others, and every provider has a 60 second timeout (30 seconds per
request).

## Anime

Nuvio plugins resolve by TMDB id, while anime pages use AniList ids. CJ Stream
matches the title on TMDB first and then queries the plugins with
`mediaType` `"movie"` or `"tv"` as appropriate.

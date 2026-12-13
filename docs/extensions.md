# CJ Stream extensions

Extensions are small JS plugins that add streaming sources to CJ Stream.
They live in `%APPDATA%/cjstream/extensions/<your-extension>/` and are loaded
by the main process.

> Seanime-style JS extensions can be ported to this API easily.
> Aniyomi extensions are Kotlin/Android binaries and can't run in Electron,
> but a JS port of a source can be packaged as a CJ Stream extension.

## Structure

```
my-extension/
  manifest.json
  index.js
```

### manifest.json

```json
{
  "id": "my-extension",
  "name": "My Extension",
  "label": "My Source",
  "version": "1.0.0",
  "description": "Adds my favourite source",
  "types": ["movie", "tv", "anime"]
}
```

### index.js

```js
// Either export an object...
module.exports = {
  async getSources({ kind, id, title, season, episode, sdk }) {
    return [
      // a direct stream (m3u8 / mp4) - played in the built-in player
      { label: "Server 1", url: "https://example.com/master.m3u8", referer: "https://example.com" },
      // or a web page - played in the embedded web player
      { label: "Server 2", url: `https://example.com/embed/${kind}/${id}` },
    ];
  },
};

// ...or a factory that receives the SDK:
// module.exports = (sdk) => ({ async getSources(args) { ... } });
```

## `getSources(args)`

| field     | description |
|-----------|-------------|
| `kind`    | `"movie"`, `"tv"` or `"anime"` |
| `id`      | TMDB id (movie/tv) or AniList id (anime), as a string |
| `title`   | display title |
| `season`  | current season (tv) |
| `episode` | episode number |
| `sdk`     | helpers: `fetchText(url, opts)`, `fetchJson(url, opts)`, `log(...)` |

Return an array of sources:

| field     | description |
|-----------|-------------|
| `label`   | button label |
| `url`     | stream URL (`.m3u8`, `.mp4`, `.mpd`) or a web page URL |
| `referer` | optional referer header for the stream |

Errors thrown by an extension are shown next to its name; other extensions keep working.

## Install

Settings -> Extensions -> **Install zip** (a zip containing the folder files),
or copy the folder into the extensions directory and press **Reload**.

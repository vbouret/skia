# Skia website

Astro and React, built into static files. Run all commands from this folder. Build the data first with `uv run skia site` in [../pipeline/](../pipeline/README.md).

```sh
npm install
npm run dev       # local development
npm run build     # production build in dist/
npm run preview   # serve the build
npm test          # logic tests
npm run check     # type check
```

`dev` and `build` first copy the JSON files the site uses from `../data/derived/site/` to `public/data/` (see `scripts/copy-data.mjs`; add files there as pages need them).

| Route | Contents |
|---|---|
| `/` | World figures, map and country table |
| `/rankings` | Sortable table, filtered by country and size |
| `/explore` | Scatter plot; `?r=<key>` selects a resort |
| `/steepness` | Run pitch by grade and country |
| `/lost` | Map and list of abandoned ski areas |
| `/compare?ids=` | Two to four resorts side by side |
| `/country/<code>` | Country profile |
| `/resort/<key>-<name>` | Resort profile with a map of runs and lifts |

- Filters are kept in the URL; the unit choice and compared resorts in `localStorage`.
- Areas without a name or a source id have no resort page.
- A resort's address includes its name, so a rename in the source changes it.
- The build makes about 9,700 files; Cloudflare's free limit is 20,000.
- Maps load their base map from [OpenFreeMap](https://openfreemap.org).

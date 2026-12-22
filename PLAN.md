# Skia: plan

Skia is a web app for people curious about the world's ski areas and the data behind them. It is built on the OpenSkiData snapshot in [data/](data/data_definition.md) and hosted on Cloudflare's free tier.

Status: scope agreed, and phases 1 (data), 2 (core) and 3 (depth, in [web/](web/README.md)) built on 2026-12-21. Next is phase 4.

## Main decisions

| Topic | Decision |
|---|---|
| Storage | No database. Precompute JSON files and serve them as static assets. |
| Hosting | Cloudflare Workers static assets, which Cloudflare recommends over Pages for new projects |
| First scope | Operating downhill ski areas; nordic later |
| Users | No accounts. Preferences are kept in the browser's `localStorage`. |
| Address | A free `workers.dev` address at first |
| App | Astro, TypeScript, and React for the interactive parts |
| Charts and maps | Observable Plot and MapLibre GL |
| Data pipeline | Python with uv, pandas and Shapely, run locally ([pipeline/](pipeline/README.md)) |
| Look | White, neutral greys, Inter |

## Storage: D1 or something else?

**Use static files, not D1.** The data is read-only, everyone sees the same thing, and it changes at most daily. Every statistic can be computed before deployment.

A compact index of all 12,390 ski areas, with 15 fields each, is 1.6 MB, or about 550 KB gzipped. The browser can load it once, then filter, sort and chart without a server.

| Option | Free limits | Fit for Skia |
|---|---|---|
| **Static assets** | Unlimited requests, 20,000 files, 25 MiB per file | **Use for everything in v1** |
| **R2** | 10 GB stored, 10 million reads a month, free egress | Add later for a worldwide run map, whose tile file would probably exceed 25 MiB |
| **D1** | 500 MB per database, 5 million rows read and 100,000 written a day | Not needed. Loading runs alone (233,611 rows) would take three days of writes, and unindexed queries would use up the read limit quickly. |

Preferences (units, last filters, resorts being compared) stay in `localStorage`. D1 becomes the right choice only if Skia later needs accounts or shared user data.

## What the data can support

Measured on the 2026-12-21 snapshot. Of 12,390 ski areas, 11,063 are operating, and 5,639 of those offer downhill skiing.

| Field | Coverage | Use |
|---|---|---|
| Vertical drop, elevation | 94% of operating downhill areas | Good |
| Lift count | 91% | Good |
| Downhill run length | 86% | Good |
| Name | 85% (4,778 areas) | Good; leave unnamed areas out of rankings |
| Run difficulty | 95% of downhill runs | Good |
| Run maximum pitch | 87% of downhill runs | Good; check outliers |
| Lift capacity | 27% of operating lifts in ski areas: France 64%, US 12%, Japan 3% | Only for well-covered areas, never for country rankings |
| Night skiing (`lit`) | 19% of downhill runs | "At least this much" only |
| Snowmaking | About 1% of downhill runs | Do not use |
| Snow cover history | In the schema, absent from the ski area file | Needs another source |

There are no prices, snowfall, opening dates or visitor numbers. See [Weather and snow](#weather-and-snow-added-later).

## Analytics ideas

The audience is curious about the data, so Skia leads with patterns and surprises. Resort pages support that.

### Version 1

1. **World overview.** Ski areas, run length and lifts, with a map and a breakdown by country.
2. **Explorer.** A scatter plot of every resort with a choice of axes, such as altitude against run length. Good for finding outliers.
3. **Rankings.** By vertical drop, highest point, run length and lift count, filtered by country and size.
4. **Country page.** Size distribution, typical altitude, difficulty mix and top resorts.
5. **Steepness.** Pitch by difficulty and country: is a red run in Austria as steep as one in France?
6. **Lost ski areas.** Map of the 1,051 areas marked abandoned, led by the US (467), Japan (219) and Canada (136). Mapping effort varies, so counts are not closure rates.
7. **Resort page.** Key figures, difficulty mix, lift types, and percentile: "larger vertical than 92% of ski areas in France".
8. **Compare.** Two to four resorts side by side.

### Version 2

9. **Altitude exposure.** Share of run length above 1,500, 2,000 and 2,500 m.
10. **Lift modernity.** Gondolas and chairlifts against drag lifts, by resort and country.
11. **Slope aspect.** Share of north-facing runs, computed from run geometry.
12. **Similar resorts.** Nearest matches on size, vertical, altitude and difficulty mix.
13. **Densest skiing.** Where the most skiing lies within 50 or 100 km.
14. **Run explorer.** Longest and steepest runs, with elevation profiles.

### Later

- **Weather and snow.** Average season, long-term change, and snow against altitude and latitude. See [Weather and snow](#weather-and-snow-added-later).
- **Nordic skiing.** 5,852 areas have it, but it needs its own metrics.
- **Trends.** Keep a small summary of each data refresh. Changes will mix real openings with mapping edits.
- **Prices.** Only if a usable source appears.

## Weather and snow (added later)

Checked on 2026-12-21.

### Snow history

The pipeline is in [pipeline/](pipeline/README.md). It takes snowfall and snow season length from ERA5-Land monthly means. Season length is counted as snow-covered days, estimated from monthly snow cover. It is written and tested on sample data, but has not run on real data. It is not needed for launch.

#### How to run it

1. Create a free account at [Copernicus CDS](https://cds.climate.copernicus.eu).
2. Save your token in `~/.cdsapirc`:

   ```yaml
   url: https://cds.climate.copernicus.eu/api
   key: <your token>
   ```

3. Accept the CC-BY licence at the bottom of the [ERA5-Land monthly means download form](https://cds.climate.copernicus.eu/datasets/reanalysis-era5-land-monthly-means?tab=download).
4. From `pipeline/`, try one year:

   ```sh
   uv run skia snow fetch --last-year 1991
   ```

5. Fetch everything and build the tables:

   ```sh
   uv run skia snow all
   ```

6. Check the figures in `data/derived/` against a few resorts you know before showing them.

The [pipeline README](pipeline/README.md#snow-data) explains the output columns. Rebuild after each data download, because ski area ids change. Credit on the site: "Contains modified Copernicus Climate Change Service information".

#### Sources considered

| Source | What it offers | Terms | Verdict |
|---|---|---|---|
| [ERA5-Land monthly](https://cds.climate.copernicus.eu/datasets/reanalysis-era5-land-monthly-means) | Snowfall, snow depth and snow cover, worldwide, 1950 to now, on a 9 km grid | CC-BY | **Use this** |
| [Open-Meteo](https://open-meteo.com/en/docs/historical-weather-api) | Similar historical data through a simple API | Data is CC-BY; free API is non-commercial, under 10,000 calls a day | Good for a prototype |
| [Eurac snow cover phenology](https://zenodo.org/records/11181638) | Snow cover duration, first and last snow day at 500 m, 2000 to 2023, mountain ranges only | Open download, no licence stated | Best detail; ask the authors about reuse first |
| [OnTheSnow API](https://partner.docs.onthesnow.com/llms-full.txt) | Snowfall reported by resorts | Access and terms by request | Skip |

A 9 km cell averages peaks and valleys together, so ERA5-Land does not give snowfall at a resort's summit. Use it for comparing regions and for change over time, label it "modelled snow for the surrounding area", and show the gap between cell and resort altitude. The pipeline samples the grid once per resort, so the site stays static.

#### Current weather and forecasts

Not built. [Open-Meteo](https://open-meteo.com/en/terms) is free for non-commercial sites without ads or subscriptions, under 10,000 calls a day, with credit (CC-BY). Fetch it in the browser when a resort page opens, so no server or database is needed.

### Prices: skipped

No source found is worldwide, current and clearly free to reuse.

| Source | What it offers | Problem |
|---|---|---|
| [Maven Analytics ski resorts](https://mavenanalytics.io/data-playground/ski-resorts) | 499 resorts worldwide, with prices; listed as public domain | Appears to date from about 2022; compiled from another website; price field, currency and year not confirmed |
| [University of Chicago](https://knowledge.uchicago.edu/records/ztkff-03m17) | Day ticket prices for 83 US Rocky Mountain areas | Regional; reuse terms unclear |
| [OnTheSnow](https://www.onthesnow.com/north-america/lift-tickets) | 2026–27 prices, North America | Terms limit use to personal use |
| [skiresort.com](https://www.skiresort.com/en/ski-resorts/superskicard/sorted/day-ticket-price/) | Day ticket prices in euros | Copying allowed only for private, non-commercial use |

Prices are out of scope for now. If they matter later, the Maven file could support a one-off, dated piece on price against resort size, after checking its contents and origin. The alternative is collecting prices by hand from the official sites of 50 to 100 major resorts.

## Data rules

These prevent wrong numbers and apply across the pipeline.

- **Missing is not zero.** Show "No data", and show coverage beside every aggregate.
- **Operating only** by default.
- **Rankings** need a name, at least 1 km of downhill runs and one lift. This leaves 3,164 areas.
- **Umbrella areas.** Dolomiti Superski (1,044 km) and Ski amadé (626 km) group several resorts. Label them, and let people hide them in rankings.
- **No double counting.** Compute country totals from distinct runs and lifts, not by adding up ski areas.
- **Borders.** 131 operating areas span countries. List them under each one, and split totals by run location.
- **Funiculars.** 2,180 belong to no ski area and many are urban. Count only lifts linked to a ski area.
- **Stable links.** Dataset ids change when a feature changes. Build URLs from the Skimap.org or OpenStreetMap source id plus a readable name.
- **Run length is mapped length.** It can differ from the figure a resort advertises. Say so on the page.

## Architecture

```text
CSV + GeoPackage -> Python pipeline -> checks -> JSON files -> Astro build -> Cloudflare
```

| Output | Contents | Loaded |
|---|---|---|
| `index.json` | One compact row per ski area | Rankings, explorer, compare, search |
| `countries.json` | Totals and distributions by country | Overview, country pages |
| `areas/<key>.json` | Difficulty, lifts and simplified run shapes | On that resort's page |
| `steepness.json`, `lost.json` | Pitch by country; abandoned areas | On those pages |

- One page and one JSON file for each of the 4,778 named downhill areas is about 9,600 files, under the 20,000 limit. Adding every nordic area the same way could exceed it.
- The raw data (1.6 GB) stays out of git and is never deployed.
- The pipeline stops if record counts move sharply or a required field disappears, because the source format can change.

**Refresh:** run by hand. The site shows the date of its data.

## Pages

| Route | Purpose |
|---|---|
| `/` | World figures, map and search |
| `/rankings` | Sortable, filterable table |
| `/explore` | Scatter plot |
| `/steepness` | Pitch by difficulty and country |
| `/lost` | Map of abandoned ski areas |
| `/compare?ids=` | Shareable comparison |
| `/country/<code>` | Country profile |
| `/resort/<key>` | Resort profile |
| `/about` | Method, coverage, licence and credits |

## Design

- **Colour:** white background, near-black text, grey borders. One accent for links and selection.
- **Data colour:** only where it carries meaning. Run difficulty uses the resort's local convention, always with a text label.
- **Type:** Inter, self-hosted, with tabular figures so columns of numbers line up.
- **Layout:** generous spacing, thin rules, few boxes, no shadows or gradients.
- **Map:** pale grey base map, so the ski data stands out.
- **Units:** metric, with an imperial switch saved in `localStorage`. The interface is in English.
- **Basics:** works on phones, usable by keyboard, WCAG AA contrast, filters kept in the URL.

## Build order

| Phase | Work | Done when |
|---|---|---|
| 1. Data | Pipeline, data rules, checks | Figures for 10 known resorts look right against the source |
| 2. Core | Layout, overview, explorer, rankings, search | Someone can spot an outlier and see which resort it is |
| 3. Depth | Countries, steepness, lost areas, resort pages, compare | All version 1 analytics work on phone and desktop |
| 4. Launch | About page, credits, deployment | Site is live on `workers.dev` |
| 5. Next | Version 2 ideas, then weather and snow | Chosen after launch |

## Licence

The data is under the ODbL: commercial use is allowed, credit is required, and a modified database that is distributed must be shared under the same licence. Skia's JSON files probably count as one, so plan to offer them for download. The full credit line is in [data_definition.md](data/data_definition.md#terms-of-use).

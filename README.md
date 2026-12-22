# Skia

A web app for people curious about the world's ski areas and the data behind them. It is built on [OpenSkiData](https://openskidata.org/#datasets) and served as static files, with no database or accounts.

## What's in it

- World overview with a map and country totals
- Country profiles
- Resort pages with a map of runs and lifts
- Rankings, and a scatter plot for finding outliers
- Comparison of two to four resorts
- Run steepness by grade and country
- A map of abandoned ski areas

## Quick start

You need [uv](https://docs.astral.sh/uv/), Node.js 22.23.4 or later, and npm.

```sh
# 1. Download the data and build the website's JSON files
cd pipeline
uv run skia download --format csv --format gpkg
uv run skia site

# 2. Run the website
cd ../web
npm install
npm run dev
```

The data is not in the repository. OpenSkiData allows one automated download a day, and the pipeline enforces this.

## How it fits together

```text
OpenSkiData files -> Python pipeline -> JSON files -> Astro build -> static site
```

| Folder | Contents |
|---|---|
| [data/](data/data_definition.md) | Data definition, type definitions, and the downloaded and derived files |
| [pipeline/](pipeline/README.md) | Python: data download, website files and snow figures |
| [web/](web/README.md) | Website: Astro, React, Observable Plot and MapLibre GL |

## Tests

```sh
cd pipeline && uv run pytest
cd web && npm test && npm run check
```

## Status

The data pipeline and the website's version 1 pages are built. Next is launch: an About page, credits and deployment to Cloudflare. Snow figures from ERA5-Land are written but have not yet run on real data. See [PLAN.md](PLAN.md) for decisions and the roadmap.

## Data and credits

Data from OpenSkiData / OpenSkiMap.org, © OpenStreetMap contributors (ODbL), Skimap.org, Who's On First, © Mapterhorn.

The data is licensed under the [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/). The type definitions in `data/schema/` have their own [MIT license](data/schema/LICENSE).

Figures describe what is mapped, which can differ from what a resort advertises.

# Skia data pipeline

Refreshes the OpenSkiData files in `../data/` and computes snow figures for operating downhill ski areas. Run all commands from this folder.

## Refresh ski data

```sh
uv run skia download                  # CSV, GeoJSON and GeoPackage (about 1.6 GB)
uv run skia download --format csv     # only what the snow step needs
```

- Nothing is downloaded when the local files match the published snapshot.
- OpenSkiData allows one automated download a day; the command enforces this.
- Files are replaced only once all of them have arrived complete.
- It stops if records drop by more than 10%. Check why before using `--force`.
- The `data/schema/` type definitions are not refreshed.

## Website files

```sh
uv run skia site
```

Builds `../data/derived/site/` from the CSV files and the GeoPackage. It covers operating downhill ski areas.

| File | Contents |
|---|---|
| `index.json` | `columns` and one row per ski area |
| `countries.json` | World and country totals, distributions, top 10 keys and coverage |
| `steepness.json` | Pitch quartiles by country, colour convention and difficulty (30 runs or more) |
| `lost.json` | Abandoned ski areas, downhill and nordic |
| `areas/<key>.json` | One per named resort: figures, percentiles, run and lift shapes |
| `manifest.json` | Data date, record counts and credit line |

- `key` is `s` plus a Skimap.org id, or `n`, `w` or `r` plus an OpenStreetMap id. Areas without their own source id have `null`.
- `null` means no data, never zero.
- `ranked`: has a name and key, at least 1 km of downhill runs and a lift.
- `umbrella`: at least two smaller named areas each have 80% or more of their lifts inside it. Some are single resorts with named sectors.
- Percentiles are the share of ranked, non-umbrella resorts that have a lower value. They need at least 10 resorts.
- Country run totals use line geometry only. Runs mapped as areas have no length, so totals run slightly low. Resort figures come from the source statistics and include them.
- A run or lift on a border is split equally between its countries.
- The build stops if a count drops by more than 10% from the last one; `--force` accepts it.

## Snow data

One-time setup:

1. Create a free account at <https://cds.climate.copernicus.eu>.
2. Put your token in `~/.cdsapirc`, as shown on <https://cds.climate.copernicus.eu/how-to-api>:

   ```yaml
   url: https://cds.climate.copernicus.eu/api
   key: <your token>
   ```

3. Accept the CC-BY licence at the bottom of the download form of [ERA5-Land monthly means](https://cds.climate.copernicus.eu/datasets/reanalysis-era5-land-monthly-means?tab=download).

Then:

```sh
uv run skia snow fetch --last-year 1991   # try one year first
uv run skia snow all                      # 1991 to now, then build the tables
```

There is one CDS request per year, and requests can queue. An interrupted run continues where it stopped. The global files are deleted after sampling unless you pass `--keep-raw`.

### Output, in `../data/derived/`

| File | One row per | Columns |
|---|---|---|
| `snow_seasons.csv` | ski area and season | snowfall, snow-covered days, peak monthly snow depth |
| `snow_summary.csv` | ski area | 30-season average, last 10 seasons, the seasons before, change per decade |

| Term | Meaning |
|---|---|
| `snowfall_mm` | Snowfall in mm of water. As a rough guide, 1 mm of water is about 1 cm of fresh snow. |
| `snow_cover_days` | Season length: monthly snow cover fraction times days in the month, summed over the season. It is not a resort's opening period. |
| `peak_depth_m` | Highest monthly mean snow depth of the season. |
| `season` | July to June in the north (`2024-25`), calendar year in the south (`2024`). Incomplete seasons are left out. |
| `permanent_snow` | The cell stays covered all year, usually a glacier. Do not rank these on season length. |
| `resort_above_cell_m` | Resort mid-altitude minus grid cell altitude. A large value means the figures understate the resort's snow. |

The grid is about 9 km wide, so these are modelled figures for the surrounding area, not measurements on the slopes.

Join to `ski_areas.csv` on `id` within one snapshot. Ids change between snapshots, so rebuild after a download; `sources` holds the stable ids. A new area outside the sampled cells makes `snow fetch` request the years again.

Credit on the site: "Contains modified Copernicus Climate Change Service information".

## Tests

```sh
uv run pytest
```

# Data definition

A snapshot of [OpenSkiData](https://openskidata.org/#datasets): the world's ski areas, runs, lifts and related points, built from OpenStreetMap and Skimap.org.

- Format version 16.1.0, OpenStreetMap data of 2026-12-21
- Coordinates: WGS 84 (EPSG:4326)
- Type definitions for the GeoJSON features: [schema/](schema/)

## The four datasets

| Dataset | What one record is | Records |
|---|---|---|
| Ski areas | A resort or nordic centre | 12,390 |
| Runs | A piste or trail segment: downhill, nordic, touring, sled, winter hiking and more | 233,611 |
| Lifts | A cable car, gondola, chairlift, drag lift, funicular, etc. | 33,490 |
| Spots | A point of interest, mostly lift stations | 37,508 |

One signed trail is often split into several run records.

## Which format to use

The same four datasets come in three formats.

| Format | Best for | Limits |
|---|---|---|
| CSV | Spreadsheets, pandas, counting, ranking, filtering | No shapes, only one representative point per record |
| GeoJSON | Web maps and code that needs shapes and nested detail | Large files, `runs.geojson` especially |
| GeoPackage | QGIS, spatial queries, SQL | Nested data is stored as JSON text or comma-separated lists |

Start with CSV for statistics, GeoPackage for maps and SQL, and GeoJSON when you need everything.

## Files

| File | Size | Geometry |
|---|---|---|
| `csv/ski_areas.csv` | 3.4 MB | One point (`lat`, `lng`) |
| `csv/runs.csv` | 91 MB | One point (`lat`, `lng`) |
| `csv/lifts.csv` | 12 MB | One point (`lat`, `lng`) |
| `csv/spots.csv` | 6.9 MB | One point (`latitude`, `longitude`) |
| `geojson/ski_areas.geojson` | 21 MB | Point, Polygon or MultiPolygon |
| `geojson/runs.geojson` | 871 MB | LineString or Polygon, with elevation |
| `geojson/lifts.geojson` | 128 MB | LineString, with elevation |
| `geojson/spots.geojson` | 118 MB | Point, with elevation |
| `openskidata.gpkg` | 418 MB | All of the above, as spatial layers |
| `metadata.json` | 1 KB | None: build dates, record counts, file sizes and worldwide totals |

## Ski areas

**Main fields:** name, country, region, town, status, downhill and nordic flags, run length, vertical drop, minimum and maximum elevation, lift count, websites, Wikidata id.

**What you can do:**

- Rank resorts by vertical drop, altitude, run length or number of lifts
- Compare countries or regions
- Find ski areas near a place
- Build a resort finder or a resort map

GeoJSON and GeoPackage also carry `statistics`: run count and length by difficulty, and lift count and length by type.

## Runs

**Main fields:** name, number, difficulty, map colour, uses (downhill, nordic, etc.), grooming, lit, one-way, gladed, snowmaking, length, descent, ascent, average and maximum pitch, elevations, ski area.

**What you can do:**

- Draw trail maps coloured by difficulty
- Find the longest or steepest runs
- Show the difficulty mix of a resort
- Filter for night skiing, glades or a grooming style
- Plot elevation profiles (GeoJSON and GeoPackage)

## Lifts

**Main fields:** name, type, status, people per carrier, people per hour, ride time, detachable, bubble, heating, length, vertical rise, speed, elevations, ski area.

**What you can do:**

- Draw lifts on a trail map
- Compare the lift systems of resorts: capacity, speed, comfort
- Find the longest, fastest or highest lifts
- Estimate uphill travel time

## Spots

**Types:** `lift_station`, `halfpipe`, `crossing`, `avalanche_transceiver_checkpoint`, `avalanche_transceiver_training`.

**Main fields:** type, location, ski area. Lift stations add name, position (bottom, mid, top) and whether you can board or get off.

**What you can do:**

- Mark stations on a map
- Work out where each lift can be boarded and left
- Find halfpipes, road crossings and avalanche transceiver sites

## How the datasets connect

| From | Field | To |
|---|---|---|
| `csv/runs.csv`, `csv/lifts.csv` | `ski_area_ids` (`;`-separated) | `id` in `csv/ski_areas.csv` |
| GeoPackage layers for runs, lifts and spots | `ski_area_ids` (`,`-separated) | `feature_id` in the ski area layers |
| GeoJSON runs, lifts and spots | `skiAreas[].properties.id` | `id` in `ski_areas.geojson` |
| GeoJSON lift stations | `liftId` | `id` in `lifts.geojson` |

A run or lift can belong to several ski areas, or to none.

## Things to watch out for

- **Ids change.** A feature's id changes when the feature does, so do not use it as a long-term key.
- **Missing values are common.** 57% of ski areas have a name, 40% have a downhill distance, and 22% of lifts have a capacity. Check coverage before drawing conclusions.
- **Pitch is a fraction.** `average_pitch_%`, `max_pitch_%` and `overall_pitch_%` store 0.31 for 31%.
- **Not everything is open.** Ski areas and lifts include disused, abandoned and planned ones. Filter on `status = operating`.
- **Join on ids, not names.** Names can contain commas, and name lists may not match the order of id lists.
- **GeoPackage has two ski area layers.** `ski_areas_point` already holds every ski area. `ski_areas_multipolygon` repeats those with a mapped outline, so do not add them together.
- **GeoPackage runs are in two layers.** `runs_linestring` and `runs_multipolygon` hold different runs, so use both.
- **Difficulty depends on region.** Colours follow a European, Japanese or North American convention.

## Example

The three operating downhill ski areas with the largest vertical drop:

```sh
sqlite3 openskidata.gpkg "
  select name, countries, round(max_elevation - min_elevation) as vertical_m
  from ski_areas_point
  where status = 'operating' and activities like '%downhill%'
  order by vertical_m desc limit 3"
```

Result: 4 Vallées (2,457 m), Dolomiti Superski (2,389 m), Zermatt - Breuil-Cervinia (2,314 m). Some entries, like Dolomiti Superski, group several resorts.

## Terms of use

- Licensed under the [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/). Commercial use is allowed. A modified database that you distribute must be shared under the same license.
- Credit: "Data from OpenSkiData / OpenSkiMap.org, © OpenStreetMap contributors (ODbL), Skimap.org, Who's On First, © Mapterhorn"
- The data is rebuilt daily. Download automatically at most once per day.
- The format may change: fields can be added, renamed or removed.

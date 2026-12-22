"""Build the JSON files the website is made from."""

import json
import re
import shutil
import sqlite3
import unicodedata
from collections import Counter
from pathlib import Path

import numpy as np
import pandas as pd
import shapely

CREDIT = ("Data from OpenSkiData / OpenSkiMap.org, © OpenStreetMap contributors (ODbL), "
          "Skimap.org, Who's On First, © Mapterhorn")
MIN_RANKED_KM = 1.0
MIN_PEERS = 10          # fewer resorts than this give no percentile
MIN_PITCH_RUNS = 30
MIN_PITCH_LENGTH_M = 100
MAX_PLAUSIBLE_PITCH = 1.2   # 50 degrees; higher values are mapping or elevation errors
MEMBER_SHARE = 0.8      # share of an area's lifts inside a larger one to count as part of it
MAX_DROP = 0.10
SIMPLIFY_DEG = 0.0001   # about 10 m
INDEX_COLUMNS = ["key", "slug", "name", "countries", "lat", "lng", "km", "vertical_m",
                 "min_m", "max_m", "lifts", "difficulty_km", "nordic", "ranked",
                 "umbrella", "part_of"]


class BuildError(RuntimeError):
    pass


# ---------- reading ----------

def read_csv(data, name, required):
    frame = pd.read_csv(data / "csv" / f"{name}.csv", encoding="utf-8-sig", low_memory=False)
    if missing := set(required) - set(frame.columns):
        raise BuildError(f"{name}.csv is missing columns: {sorted(missing)}")
    return frame.drop(columns="geometry", errors="ignore")  # shapes come from the GeoPackage


def geometry(blob):
    """Strip the GeoPackage header to leave plain WKB."""
    envelope = (0, 32, 48, 48, 64)[(blob[3] >> 1) & 7]
    return bytes(blob[8 + envelope:])


def read_layer(db, table, columns):
    frame = pd.read_sql_query(f"select feature_id as id, {columns} from {table}", db)
    if "geometry" in frame:
        frame["geometry"] = shapely.from_wkb([geometry(b) for b in frame.geometry])
    return frame


def split(value, sep=";"):
    return [p for p in value.split(sep) if p] if isinstance(value, str) else []


def lengths_km(geoms):
    """Horizontal length of each line, matching the source statistics."""
    coords, line = shapely.get_coordinates(np.asarray(geoms), return_index=True)
    total = np.zeros(len(geoms))
    if len(coords) > 1:
        lon, lat = np.radians(coords).T
        h = (np.sin(np.diff(lat) / 2) ** 2
             + np.cos(lat[:-1]) * np.cos(lat[1:]) * np.sin(np.diff(lon) / 2) ** 2)
        same = line[1:] == line[:-1]
        np.add.at(total, line[1:][same], 12742 * np.arcsin(np.sqrt(h[same])))
    return total


# ---------- keys ----------

def source_keys(areas_sources):
    """A key per area that survives rebuilds.

    The Skimap.org id if only one area cites it, else the OpenStreetMap id. None if the area
    has no id of its own.
    """
    def candidates(sources):
        skimap = sorted(f"s{s['id']}" for s in sources if s["type"] == "skimap.org")
        osm = sorted(
            f"{s['id'].split('/')[0][0]}{s['id'].split('/')[1]}"
            for s in sources if s["type"] == "openstreetmap"
        )
        return skimap + osm

    options = [candidates(s) for s in areas_sources]
    used = Counter(key for keys in options for key in set(keys))
    return [next((k for k in keys if used[k] == 1), None) for keys in options]


def slugify(name):
    if not name:
        return None
    ascii_name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", ascii_name.lower()).strip("-")[:60] or None


# ---------- ski areas ----------

def number(value, digits=0):
    """JSON number, or None for missing. Missing is never zero."""
    if value is None or pd.isna(value):
        return None
    return int(round(float(value))) if digits == 0 else round(float(value), digits)


def text(value):
    return value if isinstance(value, str) and value else None


def area_record(row):
    stats = json.loads(text(row.statistics) or "{}")
    runs = stats.get("runs", {}).get("byActivity", {}).get("downhill", {}).get("byDifficulty", {})
    lifts = stats.get("lifts", {}).get("byType", {})
    km = sum(v["lengthInKm"] for v in runs.values())
    low, high = row.min_elevation, row.max_elevation
    return {
        "id": row.id,
        "key": None,  # filled in once all sources are known
        "slug": slugify(text(row.name)),
        "name": text(row.name),
        "countries": split(row.country_codes),
        "lat": round(row.lat, 5),
        "lng": round(row.lng, 5),
        "km": round(km, 1) if runs else None,
        "vertical_m": number(high - low) if pd.notna(high) and pd.notna(low) else None,
        "min_m": number(low),
        "max_m": number(high),
        "lifts": sum(v["count"] for v in lifts.values()) or None,
        "difficulty_km": {k: round(v["lengthInKm"], 1) for k, v in runs.items()} or None,
        "difficulty_runs": {k: v["count"] for k, v in runs.items()},
        "lift_types": {k: {"count": v["count"], "km": round(v["lengthInKm"], 1)}
                       for k, v in lifts.items()},
        "nordic": "nordic" in split(row.activities, ","),
        "convention": text(row.run_convention),
        "websites": json.loads(text(row.websites) or "[]"),
        "umbrella": False,
        "part_of": [],
        "members": [],
    }


def load_areas(db):
    rows = read_layer(db, "ski_areas_point", "name, status, sources, websites, country_codes, "
                      "activities, min_elevation, max_elevation, statistics, run_convention, "
                      "geometry")
    rows["lng"], rows["lat"] = shapely.get_x(rows.geometry), shapely.get_y(rows.geometry)
    for column in ("min_elevation", "max_elevation"):
        rows[column] = pd.to_numeric(rows[column], errors="coerce")
    return rows


def mark_umbrellas(areas, lifts_by_area):
    """Flag areas that group at least two smaller named ones, such as regional passes."""
    by_id = {a["id"]: a for a in areas}
    owners = {}
    for area_id, lifts in lifts_by_area.items():
        for lift in lifts:
            owners.setdefault(lift, []).append(area_id)
    children = {}
    for area_id, lifts in lifts_by_area.items():
        child = by_id.get(area_id)
        if not child or not child["name"]:
            continue
        shared = pd.Series([o for lift in lifts for o in owners[lift] if o != area_id],
                           dtype=object).value_counts()
        for parent_id, count in shared.items():
            if (parent_id in by_id and count >= MEMBER_SHARE * len(lifts)
                    and len(lifts_by_area[parent_id]) > len(lifts)):
                children.setdefault(parent_id, []).append(child)
    for parent_id, members in children.items():
        parent = by_id[parent_id]
        if len(members) < 2 or not parent["name"]:
            continue
        parent["umbrella"] = True
        parent["members"] = sorted(m["key"] for m in members if m["key"])
        for member in members:
            if parent["key"]:
                member["part_of"].append(parent["key"])


def is_ranked(area):
    return bool(area["name"] and area["key"] and (area["km"] or 0) >= MIN_RANKED_KM
                and area["lifts"])


def add_percentiles(areas):
    """Share of comparable resorts (ranked, not umbrellas) that each resort beats."""
    peers = [a for a in areas if a["ranked"] and not a["umbrella"]]
    groups = {"world": peers}
    for area in peers:
        for code in area["countries"]:
            groups.setdefault(code, []).append(area)
    metrics = ("vertical_m", "max_m", "km", "lifts")
    values = {(g, m): np.sort([a[m] for a in members if a[m] is not None])
              for g, members in groups.items() for m in metrics}
    for area in areas:
        area["percentiles"] = {}
        for group in ["world", *area["countries"]]:
            result = {}
            for metric in metrics:
                ordered = values.get((group, metric), [])
                if area[metric] is not None and len(ordered) >= MIN_PEERS:
                    below = np.searchsorted(ordered, area[metric], side="left")
                    result[metric] = int(100 * below / len(ordered))
            if result:
                area["percentiles"][group] = result


# ---------- aggregates ----------

def share_by_country(frame):
    """One row per feature and country; a border feature is split, not counted twice."""
    codes = frame.country_codes.map(lambda v: split(v) or ["??"])
    out = frame.assign(country=codes, share=1 / codes.str.len()).explode("country")
    return out


def median(values):
    values = [v for v in values if v is not None]
    return number(np.median(values)) if values else None


def profile(areas, runs, lifts):
    """Totals from distinct runs and lifts, distributions from resorts."""
    peers = [a for a in areas if a["ranked"] and not a["umbrella"]]
    sizes = [a["km"] for a in areas if a["km"] is not None and not a["umbrella"]]
    bins = [0, 5, 20, 50, 100, 200, np.inf]
    top = {
        metric: [a["key"] for a in sorted((p for p in peers if p[metric] is not None),
                                          key=lambda p: -p[metric])[:10]]
        for metric in ("km", "vertical_m", "max_m", "lifts")
    }
    difficulty = (runs.km * runs.share).groupby(runs.difficulty.fillna("unknown")).sum()
    lift_types = lifts.groupby("lift_type").share.sum()
    return {
        "areas": len(areas),
        "ranked_areas": len(peers),
        "run_km": round(float((runs.km * runs.share).sum()), 1),
        "lifts": number(lifts.share.sum()),
        "difficulty_km": {k: round(float(v), 1) for k, v in difficulty.items()},
        "lift_types": {k: round(float(v), 1) for k, v in lift_types.items()},
        "median_vertical_m": median([a["vertical_m"] for a in peers]),
        "median_max_m": median([a["max_m"] for a in peers]),
        "size_km_bins": bins[:-1],
        "size_counts": np.histogram(sizes, bins=bins)[0].tolist(),
        "top": top,
        "coverage": {
            "areas_with_km": len([a for a in areas if a["km"] is not None]),
            "areas_with_vertical": len([a for a in areas if a["vertical_m"] is not None]),
            "areas_with_lifts": len([a for a in areas if a["lifts"] is not None]),
        },
    }


def steepness(runs):
    """Pitch of distinct runs by country, colour convention and difficulty."""
    usable = runs[runs.difficulty.notna() & (runs.km * 1000 >= MIN_PITCH_LENGTH_M)
                  & runs.average_pitch.between(0, MAX_PLAUSIBLE_PITCH, inclusive="right")]
    usable = usable.assign(
        max_pitch=usable.max_pitch.where(usable.max_pitch <= MAX_PLAUSIBLE_PITCH))
    rows = []
    for scope, frame in (("world", usable.assign(country="world")), ("country", usable)):
        grouped = frame.groupby(["country", "difficulty_convention", "difficulty"])
        for (country, convention, difficulty), group in grouped:
            if len(group) < MIN_PITCH_RUNS or country == "??":
                continue
            q25, q50, q75 = group.average_pitch.quantile([0.25, 0.5, 0.75])
            rows.append({
                "country": country, "convention": convention, "difficulty": difficulty,
                "runs": len(group), "pitch_p25": round(q25, 3), "pitch_median": round(q50, 3),
                "pitch_p75": round(q75, 3),
                "max_pitch_median": number(group.max_pitch.median(), 3),
            })
    return rows


# ---------- per-resort files ----------

def line(geom):
    return np.round(shapely.get_coordinates(shapely.simplify(geom, SIMPLIFY_DEG)), 5).tolist()


def by_area(frame):
    pairs = frame.assign(area=frame.ski_area_ids.map(split)).explode("area")
    return {area: group for area, group in pairs.dropna(subset=["area"]).groupby("area")}


def outlines(geom):
    """Outer rings of a run that is mapped as an area."""
    return [line(part.exterior) for part in shapely.get_parts(geom)]


def area_detail(area, runs, lifts, surfaces):
    detail = {k: v for k, v in area.items() if k != "id"}
    detail["runs"] = [] if runs is None else [{
        "name": text(r.name), "ref": text(r.ref), "difficulty": text(r.difficulty),
        "color": text(r.color), "km": round(r.km, 2),
        "average_pitch": number(r.average_pitch, 2), "line": line(r.geometry),
    } for r in runs.itertuples()]
    detail["run_areas"] = [] if surfaces is None else [{
        "name": text(r.name), "difficulty": text(r.difficulty), "color": text(r.color),
        "rings": outlines(r.geometry),
    } for r in surfaces.itertuples()]
    detail["lift_lines"] = [] if lifts is None else [{
        "name": text(r.name), "type": r.lift_type, "vertical_m": number(r.vertical_m),
        "length_m": number(r.inclined_length_m), "occupancy": number(r.occupancy),
        "capacity": number(r.capacity), "line": line(r.geometry),
    } for r in lifts.itertuples()]
    return detail


# ---------- build ----------

def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":"),
                               allow_nan=False), encoding="utf-8")


def check_against(previous, counts):
    for name, before in previous.items():
        after = counts.get(name, 0)
        if after < before * (1 - MAX_DROP):
            raise BuildError(f"{name} fell from {before} to {after} since the last build. "
                             "Use --force to accept.")


def build(data: Path, force=False, log=print):
    out = data / "derived" / "site"
    metadata = json.loads((data / "metadata.json").read_text())
    runs_csv = read_csv(data, "runs", ["id", "name", "ref", "difficulty", "color", "uses",
                                       "difficulty_convention", "average_pitch_%",
                                       "max_pitch_%", "ski_area_ids"])
    lifts_csv = read_csv(data, "lifts", ["id", "name", "lift_type", "status", "vertical_m",
                                         "inclined_length_m", "occupancy", "capacity",
                                         "ski_area_ids"])
    db = sqlite3.connect(f"file:{data / 'openskidata.gpkg'}?mode=ro", uri=True)
    try:
        rows = load_areas(db)
        run_shapes = read_layer(db, "runs_linestring", "status, country_codes, geometry")
        surface_shapes = read_layer(db, "runs_multipolygon", "status, geometry")
        lift_shapes = read_layer(db, "lifts_linestring", "country_codes, geometry")
        names = db.execute("select distinct country_codes, countries from ski_areas_point "
                           "where country_codes not like '%;%'").fetchall()
    finally:
        db.close()
    if len(rows) != metadata["counts"]["skiAreas"]["total"]:
        raise BuildError("The GeoPackage does not match metadata.json. Download again.")

    operating = rows[(rows.status == "operating")
                     & rows.activities.map(lambda a: "downhill" in split(a, ","))]
    areas = [area_record(r) for r in operating.itertuples()]
    sources = [json.loads(text(s) or "[]") for s in operating.sources]
    for area, key in zip(areas, source_keys(sources)):
        area["key"] = key
    area_ids = {a["id"] for a in areas}

    in_scope = lambda ids: any(i in area_ids for i in split(ids))
    downhill = runs_csv[runs_csv.uses.map(lambda u: "downhill" in split(u)).astype(bool)]
    surfaces = downhill.merge(surface_shapes, on="id")
    surfaces = surfaces[(surfaces.status.isna() | surfaces.status.isin(["", "operating"]))
                        & surfaces.ski_area_ids.map(in_scope).astype(bool)]
    runs = downhill.merge(run_shapes, on="id")
    runs = runs[runs.status.isna() | runs.status.isin(["", "operating"])]
    runs = runs[runs.ski_area_ids.map(in_scope).astype(bool)].rename(
        columns={"average_pitch_%": "average_pitch", "max_pitch_%": "max_pitch"})
    runs = runs.assign(km=lengths_km(runs.geometry))
    lifts = lifts_csv[(lifts_csv.status == "operating") & lifts_csv.ski_area_ids.map(in_scope).astype(bool)]
    lifts = lifts.merge(lift_shapes, on="id")

    runs_of, lifts_of, surfaces_of = by_area(runs), by_area(lifts), by_area(surfaces)
    mark_umbrellas(areas, {a: set(g.id) for a, g in lifts_of.items() if a in area_ids})
    for area in areas:
        area["ranked"] = is_ranked(area)
    add_percentiles(areas)

    run_shares, lift_shares = share_by_country(runs), share_by_country(lifts)
    country_names = {code: name for code, name in names if code and name}
    codes = sorted({c for a in areas for c in a["countries"]})
    countries = {
        "world": profile(areas, run_shares, lift_shares),
        "countries": {
            code: {"name": country_names.get(code, code),
                   **profile([a for a in areas if code in a["countries"]],
                             run_shares[run_shares.country == code],
                             lift_shares[lift_shares.country == code])}
            for code in codes
        },
    }

    lost = rows[rows.status == "abandoned"]
    lost = [{"name": text(r.name), "countries": split(r.country_codes),
             "lat": round(r.lat, 4), "lng": round(r.lng, 4),
             "downhill": "downhill" in split(r.activities, ",")} for r in lost.itertuples()]

    pages = [a for a in areas if a["name"] and a["key"]]
    keys = [a["key"] for a in pages]
    if len(keys) != len(set(keys)):
        raise BuildError("Two resorts share a source key.")
    counts = {"areas": len(areas), "ranked": sum(a["ranked"] for a in areas),
              "pages": len(pages), "runs": len(runs), "lifts": len(lifts),
              "lost": len(lost)}
    manifest_path = out / "manifest.json"
    if manifest_path.exists() and not force:
        check_against(json.loads(manifest_path.read_text())["counts"], counts)

    staging = out.with_name("site.tmp")
    shutil.rmtree(staging, ignore_errors=True)
    write_json(staging / "index.json", {
        "columns": INDEX_COLUMNS,
        "rows": [[a[c] for c in INDEX_COLUMNS] for a in areas],
    })
    write_json(staging / "countries.json", countries)
    write_json(staging / "steepness.json", steepness(run_shares))
    write_json(staging / "lost.json", lost)
    for area in pages:
        write_json(staging / "areas" / f"{area['key']}.json",
                   area_detail(area, runs_of.get(area["id"]), lifts_of.get(area["id"]),
                               surfaces_of.get(area["id"])))
    write_json(staging / "manifest.json", {
        "data_date": metadata["source"]["openStreetMap"]["dataTimestamp"][:10],
        "snapshot": metadata["run"]["startedAt"],
        "counts": counts,
        "credit": CREDIT,
    })
    shutil.rmtree(out, ignore_errors=True)
    staging.rename(out)
    log(f"Wrote {out}: " + ", ".join(f"{v:,} {k}" for k, v in counts.items()))
    return counts

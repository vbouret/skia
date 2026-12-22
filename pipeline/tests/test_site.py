import json
import sqlite3
import struct

import pandas as pd
import pytest
import shapely

from skia_pipeline import site


def blob(geom):
    return b"GP\x00\x01" + struct.pack("<i", 4326) + shapely.to_wkb(geom)


def build_source(data, operating_lifts=1):
    (data / "csv").mkdir(parents=True)
    run_line = shapely.LineString([(7.0, 46.0), (7.0, 46.02)])  # about 2.2 km
    lift_line = shapely.LineString([(7.0, 46.0), (7.001, 46.02)])
    stats = {"runs": {"byActivity": {"downhill": {"byDifficulty": {
        "easy": {"lengthInKm": 2.2, "count": 1}}}}},
        "lifts": {"byType": {"gondola": {"lengthInKm": 2.2, "count": 1}}}}
    areas = [
        ("a", "Mont Été", "operating", '[{"id":"7","type":"skimap.org"}]', "CH;FR", "downhill",
         1000.0, 2000.0, json.dumps(stats)),
        ("b", None, "operating", None, "CH", "downhill", None, None, None),
        ("c", "Gone", "abandoned", None, "CH", "downhill", None, None, None),
    ]
    db = sqlite3.connect(data / "openskidata.gpkg")
    db.execute("create table ski_areas_point (feature_id, name, status, sources, country_codes,"
               " activities, min_elevation, max_elevation, statistics, websites,"
               " run_convention, countries, geometry)")
    for a in areas:
        db.execute("insert into ski_areas_point values (?,?,?,?,?,?,?,?,?,null,'europe',?,?)",
                   (*a, "Switzerland", blob(shapely.Point(7, 46))))
    db.execute("create table runs_linestring (feature_id, status, country_codes, geometry)")
    db.execute("insert into runs_linestring values ('r', null, 'CH;FR', ?)", (blob(run_line),))
    db.execute("create table runs_multipolygon (feature_id, status, geometry)")
    db.execute("create table lifts_linestring (feature_id, country_codes, geometry)")
    db.execute("insert into lifts_linestring values ('l', 'CH', ?)", (blob(lift_line),))
    db.commit()
    db.close()
    pd.DataFrame([{"id": "r", "name": None, "ref": None, "difficulty": "easy", "color": "blue",
                   "uses": "downhill", "difficulty_convention": "europe", "average_pitch_%": 0.2,
                   "max_pitch_%": 4.9, "ski_area_ids": "a", "geometry": "LineString"}]).to_csv(data / "csv/runs.csv",
                                                                     index=False)
    pd.DataFrame([{"id": "l", "name": "Up", "lift_type": "gondola", "status": "operating",
                   "vertical_m": 500, "inclined_length_m": 2300, "occupancy": None,
                   "capacity": None, "ski_area_ids": "a", "geometry": "LineString"}]).to_csv(data / "csv/lifts.csv",
                                                                   index=False)
    (data / "metadata.json").write_text(json.dumps({
        "counts": {"skiAreas": {"total": 3}},
        "run": {"startedAt": "x"},
        "source": {"openStreetMap": {"dataTimestamp": "2026-01-01T00:00:00Z"}},
    }))


def read(data, name):
    return json.loads((data / "derived/site" / name).read_text())


def test_build_applies_data_rules(tmp_path):
    build_source(tmp_path)
    counts = site.build(tmp_path, log=lambda *_: None)
    assert counts["areas"] == 2 and counts["pages"] == 1 and counts["lost"] == 1
    index = read(tmp_path, "index.json")
    named, unnamed = (dict(zip(index["columns"], row)) for row in index["rows"])
    assert named["key"] == "s7" and named["slug"] == "mont-ete" and named["ranked"]
    assert unnamed["km"] is None and unnamed["lifts"] is None and not unnamed["ranked"]
    totals = read(tmp_path, "countries.json")
    split_km = totals["countries"]["CH"]["run_km"] + totals["countries"]["FR"]["run_km"]
    assert split_km == pytest.approx(totals["world"]["run_km"], abs=0.11)
    assert totals["world"]["run_km"] == pytest.approx(2.2, abs=0.05)
    resort = read(tmp_path, "areas/s7.json")
    assert resort["runs"][0]["name"] is None and len(resort["lift_lines"]) == 1


def test_large_drop_keeps_previous_build(tmp_path):
    build_source(tmp_path)
    site.build(tmp_path, log=lambda *_: None)
    path = tmp_path / "derived/site/manifest.json"
    manifest = json.loads(path.read_text())
    manifest["counts"]["areas"] = 100
    path.write_text(json.dumps(manifest))
    with pytest.raises(site.BuildError, match="areas fell"):
        site.build(tmp_path, log=lambda *_: None)
    assert json.loads(path.read_text())["counts"]["areas"] == 100


def test_umbrella_needs_two_smaller_members():
    areas = [{"id": i, "key": i, "name": i, "umbrella": False, "part_of": [], "members": []}
             for i in ("big", "one", "two")]
    site.mark_umbrellas(areas, {"big": {1, 2, 3, 4}, "one": {1, 2}, "two": {3, 4}})
    assert areas[0]["umbrella"] and areas[0]["members"] == ["one", "two"]
    assert areas[1]["part_of"] == ["big"] and not areas[1]["umbrella"]


def test_shared_source_id_falls_back_to_openstreetmap():
    shared = {"type": "skimap.org", "id": "5"}
    osm = lambda i: {"type": "openstreetmap", "id": f"way/{i}"}
    assert site.source_keys([[shared, osm(1)], [shared, osm(2)], [shared], []]) == [
        "w1", "w2", None, None]

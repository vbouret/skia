import json
from datetime import date, datetime, timezone

import httpx
import numpy as np
import pandas as pd
import pytest
import xarray as xr

from skia_pipeline import download, era5, metrics


def meta(snapshot="2026-01-01T00:00:00Z", runs=10):
    return {
        "run": {"startedAt": snapshot},
        "counts": {"skiAreas": {"operating": 5}, "runs": runs, "lifts": 5, "spots": 5},
        "files": {"csv": {k: 3 for k in download.DATASETS.values()},
                  "geojson": {k: 3 for k in download.DATASETS.values()}, "geoPackage": 3},
    }


def server(metadata, body=b"abc"):
    def handle(request):
        if request.url.path == "/metadata.json":
            return httpx.Response(200, json=metadata)
        return httpx.Response(200, content=body)

    return httpx.Client(transport=httpx.MockTransport(handle))


NOW = datetime(2026, 1, 2, tzinfo=timezone.utc)
quiet = dict(log=lambda *_: None)


def test_download_then_up_to_date_then_daily_limit(tmp_path):
    first = download.download(tmp_path, ["csv"], client=server(meta()), now=NOW, **quiet)
    assert len(first) == 4 and (tmp_path / "csv/runs.csv").read_bytes() == b"abc"
    assert download.download(tmp_path, ["csv"], client=server(meta()), now=NOW, **quiet) == []
    with pytest.raises(download.DownloadError, match="once|one automated"):
        download.download(tmp_path, ["csv"], client=server(meta("2026-01-02T00:00:00Z")),
                          now=NOW, **quiet)


def test_truncated_file_leaves_existing_data_untouched(tmp_path):
    (tmp_path / "csv").mkdir()
    (tmp_path / "csv/runs.csv").write_text("old")
    with pytest.raises(download.DownloadError, match="expected"):
        download.download(tmp_path, ["csv"], client=server(meta(), b"a"), now=NOW, **quiet)
    assert (tmp_path / "csv/runs.csv").read_text() == "old"
    assert not (tmp_path / "metadata.json").exists()


def test_large_drop_in_records_stops(tmp_path):
    (tmp_path / "metadata.json").write_text(json.dumps(meta("old", runs=100)))
    with pytest.raises(download.DownloadError, match="runs fell"):
        download.download(tmp_path, ["csv"], client=server(meta()), now=NOW, **quiet)


def test_expected_months_respects_publication_lag():
    today = date(2026, 12, 21)
    assert era5.expected_months(2025, today) == list(range(1, 13))
    assert era5.expected_months(2026, today) == list(range(1, 10))
    assert era5.expected_months(2027, today) == []


class FakeCDS:
    """Serves a small global-looking grid. Longitude 0.0 column is 'sea'."""

    def retrieve(self, dataset, request, target):
        year = int(request["year"][0])
        times = pd.to_datetime([f"{year}-{m}-01" for m in request["month"]])
        lat = np.round(np.arange(46.3, 45.6, -0.1), 1)
        lon = np.round(np.arange(0.0, 7.4, 0.1), 1)
        shape = (len(times), len(lat), len(lon))
        coords = {"valid_time": times, "latitude": lat, "longitude": lon}

        def grid(value, units):
            values = np.full(shape, value, "float32")
            values[:, :, 0] = np.nan
            return (("valid_time", "latitude", "longitude"), values, {"units": units})

        if request["variable"] == ["geopotential"]:
            data = {"z": grid(1500 * era5.G, "m**2 s**-2")}
        else:
            data = {"sf": grid(0.001, "m of water equivalent"), "snowc": grid(50, "%"),
                    "sde": grid(0.4, "m")}
        xr.Dataset(data, coords).to_netcdf(target)


def write_areas(tmp_path, lng):
    (tmp_path / "csv").mkdir(exist_ok=True)
    pd.DataFrame([{"id": "a", "name": "Test", "status": "operating", "has_downhill": "yes",
                   "lat": 46.0, "lng": lng, "sources": "x", "min_elevation_m": 1500,
                   "max_elevation_m": 2500}]).to_csv(tmp_path / "csv/ski_areas.csv", index=False)


@pytest.mark.parametrize("lng", [7.0, 0.01])  # the second one sits on a sea cell
def test_fetch_and_build_end_to_end(tmp_path, lng):
    write_areas(tmp_path, lng)
    era5.fetch(tmp_path, FakeCDS(), 2000, 2002, today=date(2026, 12, 1), **quiet)
    metrics.build(tmp_path, **quiet)
    row = pd.read_csv(tmp_path / "derived/snow_summary.csv").iloc[0]
    seasons = pd.read_csv(tmp_path / "derived/snow_seasons.csv")
    assert list(seasons.season) == ["2000-01", "2001-02"]  # partial seasons are dropped
    assert seasons.snowfall_mm.iloc[1] == pytest.approx(365, rel=1e-3)
    assert seasons.snow_cover_days.iloc[1] == pytest.approx(182.5)
    assert row.resort_above_cell_m == pytest.approx(500, abs=0.1)
    assert not row.permanent_snow


def test_southern_seasons_are_calendar_years():
    monthly = pd.DataFrame({"cell": 1, "year": 2020, "month": range(1, 13),
                            "sf": 0.0, "snowc": 1.0, "sde": 1.0})
    table = metrics.season_table(monthly, southern=True)
    assert list(table.label) == ["2020"] and table.snow_cover_days.iloc[0] == 366
    assert metrics.season_table(monthly, southern=False).empty

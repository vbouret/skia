"""Fetch ERA5-Land monthly means from CDS and keep only the cells near ski areas."""

import tempfile
import zipfile
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd
import xarray as xr

DATASET = "reanalysis-era5-land-monthly-means"
VARIABLES = {"snowfall": "sf", "snow_cover": "snowc", "snow_depth": "sde"}
FIRST_YEAR = 1991
LAG_MONTHS = 3  # CDS publishes monthly means 2-3 months late
STEP = 0.1
G = 9.80665


def load_areas(data: Path) -> pd.DataFrame:
    """Operating downhill ski areas, one row each."""
    areas = pd.read_csv(data / "csv" / "ski_areas.csv", encoding="utf-8-sig", low_memory=False)
    required = {"id", "name", "status", "has_downhill", "lat", "lng", "sources",
                "min_elevation_m", "max_elevation_m"}
    if missing := required - set(areas.columns):
        raise RuntimeError(f"ski_areas.csv is missing columns: {sorted(missing)}")
    keep = (areas.status == "operating") & (areas.has_downhill == "yes")
    return areas[keep].reset_index(drop=True)


def candidate_cells(areas: pd.DataFrame) -> pd.DataFrame:
    """The nearest grid cell of each area and its 8 neighbours, closest first.

    Neighbours let coastal areas fall back to land when the nearest cell is sea.
    """
    lat = areas.lat.to_numpy()
    lng = areas.lng.to_numpy() % 360
    lat_i = np.rint((90 - lat) / STEP).astype(int)
    lon_i = np.rint(lng / STEP).astype(int)
    frames = []
    for d_lat in (-1, 0, 1):
        for d_lon in (-1, 0, 1):
            i = np.clip(lat_i + d_lat, 0, 1800)
            j = lon_i + d_lon
            north_km = (90 - i * STEP - lat) * 111
            east_km = (j * STEP - lng) * 111 * np.cos(np.radians(lat))
            frames.append(pd.DataFrame({
                "area_id": areas.id,
                "cell": i * 3600 + j % 3600,
                "distance_km": np.hypot(north_km, east_km),
            }))
    return pd.concat(frames).sort_values(["area_id", "distance_km"], ignore_index=True)


def expected_months(year: int, today: date) -> list[int]:
    last = (today.year - year) * 12 + today.month - LAG_MONTHS
    return list(range(1, min(12, max(0, last)) + 1))


def open_netcdf(path: Path, workdir: Path) -> xr.Dataset:
    """CDS may wrap NetCDF output in a zip holding one file per variable type."""
    if zipfile.is_zipfile(path):
        with zipfile.ZipFile(path) as archive:
            archive.extractall(workdir)
            parts = [workdir / n for n in archive.namelist() if n.endswith(".nc")]
        return xr.merge([xr.open_dataset(p) for p in parts], compat="override")
    return xr.open_dataset(path)


def sample(ds: xr.Dataset, cells: np.ndarray, names) -> pd.DataFrame:
    """Read the given cells from every time step of a grid."""
    lat = 90 - (cells // 3600) * STEP
    lon = (cells % 3600) * STEP
    if float(ds.longitude.min()) < 0:
        lon = (lon + 180) % 360 - 180
    points = ds.sel(
        latitude=xr.DataArray(lat, dims="cell"),
        longitude=xr.DataArray(lon, dims="cell"),
        method="nearest",
    )
    time_name = "valid_time" if "valid_time" in ds.dims else "time"
    times = pd.DatetimeIndex(np.atleast_1d(ds[time_name].values))
    out = pd.DataFrame({
        "cell": np.tile(cells, len(times)),
        "year": np.repeat(times.year, len(cells)),
        "month": np.repeat(times.month, len(cells)),
    })
    for name in names:
        values = points[name]
        extra = [d for d in values.dims if d not in (time_name, "cell")]
        if extra:
            values = values.squeeze(extra, drop=True)
        if time_name not in values.dims:
            values = values.expand_dims(time_name)
        array = values.transpose(time_name, "cell").values.astype("float32")
        if name == "snowc" and ds[name].attrs.get("units") == "%":
            array = array / 100
        out[name] = array.ravel()
    return out


def request(variables, year, months):
    return {
        "product_type": ["monthly_averaged_reanalysis"],
        "variable": list(variables),
        "year": [str(year)],
        "month": [f"{m:02d}" for m in months],
        "time": ["00:00"],
        "data_format": "netcdf",
        "download_format": "unarchived",
    }


def retrieve(client, req, names, cells, raw: Path | None) -> pd.DataFrame:
    with tempfile.TemporaryDirectory(dir=raw.parent if raw else None) as tmp:
        target = raw or Path(tmp) / "download.nc"
        if not (raw and raw.exists()):
            partial = Path(tmp) / "partial"
            client.retrieve(DATASET, req, str(partial))
            partial.replace(target)
        with open_netcdf(target, Path(tmp)) as ds:
            return sample(ds, cells, names)


def covers(path: Path, cells: np.ndarray, months) -> bool:
    if not path.exists():
        return False
    cached = pd.read_parquet(path, columns=["cell", "month"])
    return set(months) <= set(cached.month) and np.isin(cells, cached.cell).all()


def fetch(data: Path, client, first_year=FIRST_YEAR, last_year=None, keep_raw=False,
          today=None, log=print):
    today = today or date.today()
    out = data / "era5"
    (out / "cells").mkdir(parents=True, exist_ok=True)
    if keep_raw:
        (out / "raw").mkdir(exist_ok=True)
    cells = np.unique(candidate_cells(load_areas(data)).cell.to_numpy())
    log(f"{len(cells):,} grid cells to sample")

    for year in range(first_year, (last_year or today.year) + 1):
        months = expected_months(year, today)
        target = out / "cells" / f"{year}.parquet"
        if not months or covers(target, cells, months):
            continue
        log(f"{year}: requesting {len(months)} months from CDS")
        raw = out / "raw" / f"{year}-{months[-1]:02d}.nc" if keep_raw else None
        frame = retrieve(client, request(VARIABLES, year, months), VARIABLES.values(), cells, raw)
        frame.to_parquet(target.with_suffix(".part"), index=False)
        target.with_suffix(".part").replace(target)

    orography = out / "orography.parquet"
    if not (orography.exists() and np.isin(cells, pd.read_parquet(orography).cell).all()):
        log("Requesting grid cell altitude")
        frame = retrieve(client, request(["geopotential"], 2020, [1]), ["z"], cells, None)
        frame.assign(elevation_m=frame.z / G)[["cell", "elevation_m"]].to_parquet(
            orography, index=False
        )

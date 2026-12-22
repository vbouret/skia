"""Turn monthly grid values into snowfall and snow season length per ski area."""

from pathlib import Path

import numpy as np
import pandas as pd

from .era5 import candidate_cells, load_areas

NORMAL_SEASONS = 30
RECENT_SEASONS = 10
MIN_TREND_SEASONS = 20
PERMANENT_COVER = 0.99


def best_cells(candidates: pd.DataFrame, monthly: pd.DataFrame) -> pd.DataFrame:
    """Closest candidate cell that has land data."""
    land = monthly.dropna(subset=["snowc"]).cell.unique()
    return candidates[candidates.cell.isin(land)].drop_duplicates("area_id")


def season_table(monthly: pd.DataFrame, southern: bool) -> pd.DataFrame:
    """One row per cell and complete season.

    Northern seasons run July to June ("2024-25"), southern ones are calendar years.
    ERA5-Land monthly accumulations are per day, so they are multiplied by the month length.
    """
    days = pd.to_datetime(monthly[["year", "month"]].assign(day=1)).dt.days_in_month
    start = monthly.year if southern else monthly.year - (monthly.month < 7)
    m = monthly.assign(
        season=start,
        snowfall_mm=monthly.sf * days * 1000,
        covered_days=monthly.snowc.clip(0, 1) * days,
    )
    g = m.groupby(["cell", "season"])
    table = g.agg(
        months=("month", "nunique"),
        snowfall_mm=("snowfall_mm", "sum"),
        snow_cover_days=("covered_days", "sum"),
        peak_depth_m=("sde", "max"),
        min_cover=("snowc", "min"),
    ).reset_index()
    table = table[table.months == 12].drop(columns="months")
    table["label"] = [
        str(s) if southern else f"{s}-{(s + 1) % 100:02d}" for s in table.season
    ]
    return table


def summarise(seasons: pd.DataFrame) -> dict:
    """Averages and trends for one cell, over the latest NORMAL_SEASONS seasons."""
    s = seasons.sort_values("season").tail(NORMAL_SEASONS)
    recent = s.tail(RECENT_SEASONS)
    earlier = s.iloc[: -len(recent)]
    out = {
        "seasons": len(s),
        "first_season": s.label.iloc[0],
        "last_season": s.label.iloc[-1],
        "permanent_snow": bool(s.min_cover.median() >= PERMANENT_COVER),
    }
    for column in ("snowfall_mm", "snow_cover_days", "peak_depth_m"):
        out[column] = s[column].mean()
        out[f"{column}_recent"] = recent[column].mean()
        out[f"{column}_earlier"] = earlier[column].mean() if len(earlier) else np.nan
        out[f"{column}_per_decade"] = (
            np.polyfit(s.season, s[column], 1)[0] * 10 if len(s) >= MIN_TREND_SEASONS else np.nan
        )
    return out


def build(data: Path, log=print):
    """Write data/derived/snow_summary.csv and snow_seasons.csv."""
    era5 = data / "era5"
    parts = sorted((era5 / "cells").glob("*.parquet"))
    if not parts:
        raise RuntimeError("No snow data yet. Run `skia snow fetch` first.")
    monthly = pd.concat([pd.read_parquet(p) for p in parts], ignore_index=True)
    areas = load_areas(data)
    chosen = areas.merge(best_cells(candidate_cells(areas), monthly), left_on="id",
                         right_on="area_id")

    summaries, all_seasons = [], []
    for southern, group in chosen.groupby(chosen.lat < 0):
        table = season_table(monthly[monthly.cell.isin(group.cell)], southern)
        if table.empty:
            continue
        by_cell = pd.DataFrame(
            [{"cell": cell, **summarise(t)} for cell, t in table.groupby("cell")]
        )
        summaries.append(group.merge(by_cell, on="cell"))
        all_seasons.append(group[["id", "cell"]].merge(table, on="cell"))
    if not summaries:
        raise RuntimeError("No complete season in the fetched years.")

    summary = pd.concat(summaries, ignore_index=True)
    orography = era5 / "orography.parquet"
    if orography.exists():
        summary = summary.merge(pd.read_parquet(orography), on="cell", how="left")
        summary = summary.rename(columns={"elevation_m": "cell_elevation_m"})
        middle = (summary.min_elevation_m + summary.max_elevation_m) / 2
        summary["resort_above_cell_m"] = middle - summary.cell_elevation_m

    columns = ["id", "name", "sources", "lat", "lng", "distance_km", "cell_elevation_m",
               "resort_above_cell_m", "seasons", "first_season", "last_season", "permanent_snow"]
    metrics = [c for c in summary.columns
               if c.startswith(("snowfall_mm", "snow_cover_days", "peak_depth_m"))]
    out = data / "derived"
    out.mkdir(exist_ok=True)
    summary = summary[[c for c in columns if c in summary] + metrics]
    summary.round(3).sort_values("id").to_csv(out / "snow_summary.csv", index=False)
    seasons = pd.concat(all_seasons, ignore_index=True)[
        ["id", "label", "snowfall_mm", "snow_cover_days", "peak_depth_m"]
    ].rename(columns={"label": "season"})
    seasons.round(3).sort_values(["id", "season"]).to_csv(out / "snow_seasons.csv", index=False)
    log(f"Wrote snow figures for {len(summary):,} of {len(areas):,} ski areas to {out}")

"""Refresh the OpenSkiData snapshot in data/.

Terms: automated downloading is permitted at most once per day.
Files are staged and only swapped in once all of them have arrived complete.
"""

import json
import shutil
from datetime import datetime, timedelta, timezone
from pathlib import Path

import httpx

BASE_URL = "https://tiles.openskimap.org"
DATASETS = {"ski_areas": "skiAreas", "runs": "runs", "lifts": "lifts", "spots": "spots"}
FORMATS = ("csv", "geojson", "gpkg")
MIN_INTERVAL = timedelta(hours=24)
MAX_DROP = 0.10


class DownloadError(RuntimeError):
    pass


def wanted_files(formats, metadata):
    """Map each relative path to its expected size on disk."""
    sizes = metadata["files"]
    files = {}
    for fmt in formats:
        if fmt == "gpkg":
            files["openskidata.gpkg"] = sizes["geoPackage"]
        else:
            for name, key in DATASETS.items():
                files[f"{fmt}/{name}.{fmt}"] = sizes[fmt][key]
    return files


def snapshot_id(metadata):
    return metadata["run"]["startedAt"]


def read_json(path):
    return json.loads(path.read_text()) if path.exists() else {}


def check_counts(old, new):
    """Stop if the new snapshot lost a large share of records."""
    if not old:
        return
    pairs = {
        "operating ski areas": lambda m: m["counts"]["skiAreas"]["operating"],
        "runs": lambda m: m["counts"]["runs"],
        "lifts": lambda m: m["counts"]["lifts"],
        "spots": lambda m: m["counts"]["spots"],
    }
    for label, get in pairs.items():
        before, after = get(old), get(new)
        if after < before * (1 - MAX_DROP):
            raise DownloadError(f"{label} fell from {before} to {after}. Use --force to accept.")


def is_current(data, rel, size, snapshot, state, local_meta):
    path = data / rel
    if not path.exists() or path.stat().st_size != size:
        return False
    known = state.get("files", {}).get(rel)
    if known is None and local_meta:  # files fetched by hand before this tool existed
        known = snapshot_id(local_meta)
    return known == snapshot


def fetch_file(client, url, target, size):
    part = target.with_name(target.name + ".part")
    target.parent.mkdir(parents=True, exist_ok=True)
    with client.stream("GET", url) as response:
        response.raise_for_status()
        with part.open("wb") as out:
            for chunk in response.iter_bytes(1 << 20):  # decompresses if needed
                out.write(chunk)
    got = part.stat().st_size
    if got != size:
        part.unlink()
        raise DownloadError(f"{url}: expected {size} bytes, got {got}. Retry later.")
    part.replace(target)


def download(data: Path, formats=FORMATS, force=False, client=None, now=None, log=print):
    """Return the list of files that were replaced."""
    now = now or datetime.now(timezone.utc)
    client = client or httpx.Client(
        timeout=120, follow_redirects=True, headers={"User-Agent": "skia-pipeline/0.1"}
    )
    state_path = data / ".download_state.json"
    state = read_json(state_path)
    local_meta = read_json(data / "metadata.json")

    response = client.get(f"{BASE_URL}/metadata.json")
    response.raise_for_status()
    metadata = response.json()
    snapshot = snapshot_id(metadata)

    files = wanted_files(formats, metadata)
    stale = {
        rel: size
        for rel, size in files.items()
        if force or not is_current(data, rel, size, snapshot, state, local_meta)
    }
    if not stale:
        log(f"Already up to date (snapshot {snapshot}).")
        return []

    last = state.get("last_download")
    if last and not force and now - datetime.fromisoformat(last) < MIN_INTERVAL:
        raise DownloadError(
            f"Last download was {last}. OpenSkiData allows one automated download a day."
        )
    if not force:
        check_counts(local_meta, metadata)

    # Staging is per snapshot, so a retry reuses finished files from the same build only.
    staging = data / ".staging" / snapshot.replace(":", "-")
    if staging.parent.exists():
        for other in staging.parent.iterdir():
            if other != staging:
                shutil.rmtree(other)
    for rel, size in stale.items():
        target = staging / rel
        if target.exists() and target.stat().st_size == size:
            continue
        log(f"Downloading {rel} ({size / 1e6:,.0f} MB)")
        fetch_file(client, f"{BASE_URL}/{rel}", target, size)

    for rel in stale:
        (data / rel).parent.mkdir(parents=True, exist_ok=True)
        (staging / rel).replace(data / rel)
    shutil.rmtree(staging.parent)

    (data / "metadata.json").write_text(json.dumps(metadata, indent=2))
    # Record every file's snapshot, so formats left out are still known to be older.
    previous = snapshot_id(local_meta) if local_meta else None
    known = {
        rel: previous
        for rel in wanted_files(FORMATS, metadata)
        if previous and (data / rel).exists()
    }
    known.update(state.get("files", {}))
    known.update({rel: snapshot for rel in stale})
    state_path.write_text(json.dumps({"last_download": now.isoformat(), "files": known}, indent=2))

    older = sorted(rel for rel, snap in known.items() if snap != snapshot)
    if older:
        log("Still from an older snapshot: " + ", ".join(older))
    return sorted(stale)

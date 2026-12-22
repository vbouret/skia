import argparse
import sys
from pathlib import Path

from . import download, era5, metrics, site
from .paths import DATA


def cds_client():
    import cdsapi

    try:
        return cdsapi.Client()
    except Exception as error:
        raise RuntimeError(f"CDS is not set up ({error}). See pipeline/README.md.") from error


def main(argv=None):
    parser = argparse.ArgumentParser(prog="skia", description="Skia data pipeline")
    parser.add_argument("--data", type=Path, default=DATA, help="data folder")
    commands = parser.add_subparsers(dest="command", required=True)

    dl = commands.add_parser("download", help="refresh the OpenSkiData files")
    dl.add_argument("--format", action="append", choices=download.FORMATS,
                    help="repeat to pick several; default is all")
    dl.add_argument("--force", action="store_true",
                    help="skip the once-a-day and record-count checks")

    snow = commands.add_parser("snow", help="snowfall and snow season length")
    snow.add_argument("step", choices=["fetch", "build", "all"])
    snow.add_argument("--first-year", type=int, default=era5.FIRST_YEAR)
    snow.add_argument("--last-year", type=int)
    snow.add_argument("--keep-raw", action="store_true",
                      help="keep the global NetCDF files (several GB)")

    web = commands.add_parser("site", help="build the website's JSON files")
    web.add_argument("--force", action="store_true",
                     help="accept a large drop in records since the last build")

    args = parser.parse_args(argv)
    try:
        if args.command == "download":
            download.download(args.data, args.format or download.FORMATS, args.force)
            return
        if args.command == "site":
            site.build(args.data, args.force)
            return
        if args.step in ("fetch", "all"):
            era5.fetch(args.data, cds_client(), args.first_year, args.last_year, args.keep_raw)
        if args.step in ("build", "all"):
            metrics.build(args.data)
    except (RuntimeError, OSError) as error:
        sys.exit(f"error: {error}")
    except Exception as error:  # network and CDS errors
        sys.exit(f"error: {type(error).__name__}: {error}")

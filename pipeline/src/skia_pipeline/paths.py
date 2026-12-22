import os
from pathlib import Path

DATA = Path(os.environ.get("SKIA_DATA_DIR") or Path(__file__).resolve().parents[3] / "data")

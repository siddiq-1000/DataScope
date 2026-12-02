"""Runtime configuration for the DataScope API."""
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[1]
ARTIFACT_DIR = Path(os.getenv("ARTIFACT_DIR", BASE_DIR / "artifacts"))
DATA_DIR = Path(os.getenv("DATA_DIR", BASE_DIR / "data"))
STATIC_DIR = Path(os.getenv("STATIC_DIR", BASE_DIR / "static"))

MODEL_PATH = ARTIFACT_DIR / "xgb.pkl"
FEATURE_COLUMNS_PATH = ARTIFACT_DIR / "feature_columns.json"
METRICS_PATH = ARTIFACT_DIR / "metrics.json"

# Pinned at build time: the pickle was produced by xgboost 2.1.3 (booster config version 2.1.3).
PINNED_XGBOOST_VERSION = "2.1.3"

# Production uses the platform-managed MySQL/TiDB DSN; local development falls back to SQLite.
DATABASE_URL = os.getenv("DATABASE_URL")
DATABASE_PATH = Path(os.getenv("DATABASE_PATH", DATA_DIR / "datascope.db"))

# Comma-separated list, or "*" for any origin (dev default). The published site is same-origin.
ALLOWED_ORIGINS = [
    o.strip() for o in os.getenv("ALLOWED_ORIGINS", "*").split(",") if o.strip()
]

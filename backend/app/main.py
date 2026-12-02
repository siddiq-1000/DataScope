"""DataScope API: win prediction + SHAP explanations, game data, and history."""
from __future__ import annotations

import json
import logging
import time
from typing import Dict, Literal, Optional

from fastapi import APIRouter, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator

from . import db
from .config import ALLOWED_ORIGINS, DATA_DIR, STATIC_DIR
from .features import FEATURE_COLUMNS, FEATURE_LABELS
from .model_service import model_service

log = logging.getLogger("datascope")
logging.basicConfig(level=logging.INFO)

WEAPON_IDS = {c.split("_weapon_")[1] for c in FEATURE_COLUMNS if "_weapon_" in c}
GRENADE_IDS = {c.split("_grenade_")[1] for c in FEATURE_COLUMNS if "_grenade_" in c}
MAP_IDS = {c[4:] for c in FEATURE_COLUMNS if c.startswith("map_")}


def _load_json(name: str) -> dict:
    with open(DATA_DIR / name) as fh:
        return json.load(fh)


GAME_DATA = {name: _load_json(f"{name}.json") for name in ("weapons", "materials", "grenades", "loadout")}

app = FastAPI(
    title="DataScope API",
    version="1.0.0",
    description="CS:GO analytics API. XGBoost win predictor with SHAP explanations, game data and history.",
    docs_url="/api/docs",
    redoc_url=None,
    openapi_url="/api/openapi.json",
)
router = APIRouter(prefix="/api")
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class SideState(BaseModel):
    players_alive: int = Field(5, ge=0, le=5)
    health: Optional[int] = Field(None, ge=0, le=500, description="Total HP of living players")
    armor: Optional[int] = Field(None, ge=0, le=500, description="Total armor points")
    helmets: Optional[int] = Field(None, ge=0, le=5)
    defuse_kits: int = Field(0, ge=0, le=5)
    money: int = Field(4000, ge=0, le=16000)
    weapons: Dict[str, int] = Field(default_factory=dict)
    grenades: Dict[str, int] = Field(default_factory=dict)

    @field_validator("weapons")
    @classmethod
    def _weapons(cls, v: Dict[str, int]) -> Dict[str, int]:
        bad = set(v) - WEAPON_IDS
        if bad:
            raise ValueError(f"unknown weapon ids: {sorted(bad)}")
        for k, n in v.items():
            if not 0 <= n <= 5:
                raise ValueError(f"weapon count for {k} must be 0-5")
        return {k: n for k, n in v.items() if n}

    @field_validator("grenades")
    @classmethod
    def _grenades(cls, v: Dict[str, int]) -> Dict[str, int]:
        bad = set(v) - GRENADE_IDS
        if bad:
            raise ValueError(f"unknown grenade ids: {sorted(bad)}")
        for k, n in v.items():
            if not 0 <= n <= 5:
                raise ValueError(f"grenade count for {k} must be 0-5")
        return {k: n for k, n in v.items() if n}


class PredictRequest(BaseModel):
    map: Optional[str] = None
    time_left: int = Field(40, ge=0, le=115)
    ct_score: int = Field(0, ge=0, le=30)
    t_score: int = Field(0, ge=0, le=30)
    bomb_planted: bool = False
    ct: SideState = Field(default_factory=SideState)
    t: SideState = Field(default_factory=SideState)

    @field_validator("map")
    @classmethod
    def _map(cls, v: Optional[str]) -> Optional[str]:
        if v in (None, "", "other"):
            return None
        if v not in MAP_IDS:
            raise ValueError(f"map must be one of {sorted(MAP_IDS)}")
        return v


class HistoryCreate(BaseModel):
    kind: Literal["prediction", "scenario"] = "prediction"
    label: Optional[str] = Field(None, max_length=120)
    source: Optional[str] = Field(None, max_length=40)
    request: Optional[dict] = None
    response: Optional[dict] = None


class OutcomeUpdate(BaseModel):
    id: str
    actual_winner: Literal["CT", "T"]


@app.on_event("startup")
def _startup() -> None:
    # The managed database may still be waking up; retry briefly but never block the listener.
    for attempt in range(1, 7):
        try:
            db.init_db()
            log.info("History database ready (attempt %s)", attempt)
            break
        except Exception as exc:  # noqa: BLE001
            log.warning("History database init failed (attempt %s/6): %s", attempt, exc)
            time.sleep(2)
    else:
        log.error("History database unavailable at startup; history endpoints will return errors")
    meta = model_service.meta()
    log.info(
        "Loaded xgboost %s model (%s trees) with %s features, hash %s",
        meta["xgboost_version"],
        meta["n_trees"],
        meta["feature_count"],
        meta["feature_columns_sha256_16"],
    )


@router.get("/health")
def health() -> dict:
    return {"status": "ok", "model_loaded": True, "database": db.ping(), **model_service.meta()}


@router.get("/meta")
def meta() -> dict:
    return {
        "model": model_service.meta(),
        "feature_columns": FEATURE_COLUMNS,
        "feature_labels": FEATURE_LABELS,
        "maps": sorted(MAP_IDS),
        "weapon_ids": sorted(WEAPON_IDS),
        "grenade_ids": sorted(GRENADE_IDS),
        "games": {k: v["meta"]["game_version"] for k, v in GAME_DATA.items()},
    }


@router.post("/predict")
def predict(body: PredictRequest) -> dict:
    payload = body.model_dump()
    result = model_service.predict(payload)
    result["input"] = payload
    return result


@router.get("/models")
def models() -> dict:
    return {
        "metrics": model_service.metrics(),
        "model": model_service.meta(),
        "labels": {
            "logreg": "Logistic Regression",
            "rf": "Random Forest",
            "xgb": "XGBoost (live)",
        },
        "note": "Metrics were produced by the training run that generated the attached pickle; "
        "they are reported here, not recomputed.",
    }


@router.get("/weapons")
def weapons() -> dict:
    return GAME_DATA["weapons"]


@router.get("/materials")
def materials() -> dict:
    return GAME_DATA["materials"]


@router.get("/grenades")
def grenades() -> dict:
    return GAME_DATA["grenades"]


@router.get("/loadout")
def loadout() -> dict:
    """Slots, ammo, prices, kill awards and gear from CS:GO's items_game.txt."""
    return GAME_DATA["loadout"]


@router.post("/history", status_code=201)
def create_history(body: HistoryCreate) -> dict:
    return db.save_entry(body.kind, body.label, body.source, body.request, body.response)


@router.get("/history")
def read_history(
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    kind: Optional[Literal["prediction", "scenario"]] = None,
) -> dict:
    return {
        "entries": db.list_entries(limit=limit, offset=offset, kind=kind),
        "stats": db.stats(),
    }


@router.get("/history/{entry_id}")
def read_entry(entry_id: str) -> dict:
    entry = db.get_entry(entry_id)
    if entry is None:
        raise HTTPException(status_code=404, detail="entry not found")
    return entry


@router.post("/outcome")
def outcome(body: OutcomeUpdate) -> dict:
    entry = db.set_outcome(body.id, body.actual_winner)
    if entry is None:
        raise HTTPException(status_code=404, detail="entry not found")
    return entry


app.include_router(router)


@app.middleware("http")
async def cache_headers(request, call_next):
    """Hashed build assets are immutable; HTML and RSC payloads (index.txt) must always be
    revalidated, otherwise a browser that cached an older build mixes chunks after a redeploy
    ("Failed to fetch RSC payload ... Cannot read properties of undefined (reading 'call')")."""
    response = await call_next(request)
    path = request.url.path
    if path.startswith("/api"):
        response.headers.setdefault("Cache-Control", "no-store")
    elif path.startswith("/_next/static/"):
        response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
    else:
        response.headers["Cache-Control"] = "no-cache, must-revalidate"
    return response


# The published container serves the static Next.js export and the /api routes on one origin.
if STATIC_DIR.is_dir():
    app.mount("/", StaticFiles(directory=str(STATIC_DIR), html=True), name="static")
else:
    log.warning("Static directory %s not found; serving API only", STATIC_DIR)

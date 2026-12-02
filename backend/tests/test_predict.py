"""DataScope API tests.

Run from backend/ with:
    DATABASE_PATH=/tmp/datascope_test.db ../.venv/bin/python -m pytest tests -q
or without pytest:
    DATABASE_PATH=/tmp/datascope_test.db ../.venv/bin/python tests/test_predict.py
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

# Use a throwaway history DB and import the app only after the env var is set.
os.environ.setdefault("DATABASE_PATH", "/tmp/datascope_test.db")
if Path(os.environ["DATABASE_PATH"]).exists():
    Path(os.environ["DATABASE_PATH"]).unlink()

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

from fastapi.testclient import TestClient  # noqa: E402

from app import db  # noqa: E402
from app.features import FEATURE_COLUMNS, build_feature_vector  # noqa: E402
from app.main import app  # noqa: E402

ARTIFACTS = BACKEND_DIR / "artifacts"
COLUMNS = json.loads((ARTIFACTS / "feature_columns.json").read_text())
INDEX = {name: i for i, name in enumerate(COLUMNS)}

# Mirage, 38 s, 10-9, bomb planted, 3 CT vs 4 T with AK/AWP.
SAMPLE = {
    "map": "de_mirage",
    "time_left": 38,
    "ct_score": 10,
    "t_score": 9,
    "bomb_planted": True,
    "ct": {
        "players_alive": 3,
        "health": 210,
        "armor": 150,
        "helmets": 2,
        "defuse_kits": 1,
        "money": 2400,
        "weapons": {"m4a4": 1, "awp": 1},
        "grenades": {"flashbang": 2, "smokegrenade": 1},
    },
    "t": {
        "players_alive": 4,
        "health": 280,
        "armor": 180,
        "helmets": 3,
        "money": 3200,
        "weapons": {"ak47": 2, "awp": 1},
        "grenades": {"hegrenade": 1, "molotovgrenade": 1},
    },
}

# TestClient only fires FastAPI startup (which creates the SQLite tables) inside a context
# manager, so create the schema explicitly for plain-function tests.
db.init_db()
client = TestClient(app)


def test_feature_order_matches_feature_columns_json():
    assert FEATURE_COLUMNS == COLUMNS, "features.py order drifted from feature_columns.json"
    assert len(FEATURE_COLUMNS) == 103


def test_feature_vector_length_and_values():
    vector = build_feature_vector(SAMPLE)
    assert len(vector) == len(COLUMNS) == 103
    assert vector[INDEX["map_de_mirage"]] == 1.0
    assert vector[INDEX["bomb_planted"]] == 1.0
    assert vector[INDEX["time_left"]] == 38.0
    assert vector[INDEX["ct_players_alive"]] == 3.0
    assert vector[INDEX["t_players_alive"]] == 4.0
    assert vector[INDEX["ct_health"]] == 210.0
    assert vector[INDEX["ct_weapon_awp"]] == 1.0
    assert vector[INDEX["t_weapon_ak47"]] == 2.0
    assert vector[INDEX["t_grenade_molotovgrenade"]] == 1.0
    # Unknown map -> every map column stays 0.
    unknown = build_feature_vector({**SAMPLE, "map": "de_unknown"})
    assert all(unknown[i] == 0.0 for i, c in enumerate(COLUMNS) if c.startswith("map_"))


def test_predict_sample_shape():
    response = client.post("/api/predict", json=SAMPLE)
    assert response.status_code == 200
    body = response.json()
    ct, t = body["ct_win_probability"], body["t_win_probability"]
    assert 0.0 <= ct <= 1.0 and 0.0 <= t <= 1.0
    assert abs(ct + t - 1.0) < 1e-6
    assert len(body["top_drivers"]) == 8
    for driver in body["top_drivers"]:
        assert driver["feature"] in COLUMNS
        assert driver["direction"] in ("CT", "T")
    assert body["feature_count"] == 103
    # A planted bomb with 4 Ts alive should favour T.
    assert t > 0.5


def test_unknown_weapon_is_rejected():
    bad = json.loads(json.dumps(SAMPLE))
    bad["ct"]["weapons"]["bfg9000"] = 1
    response = client.post("/api/predict", json=bad)
    assert response.status_code == 422
    assert "unknown weapon ids" in response.text


def test_unknown_grenade_is_rejected():
    bad = json.loads(json.dumps(SAMPLE))
    bad["t"]["grenades"]["nuke"] = 1
    assert client.post("/api/predict", json=bad).status_code == 422


def test_history_outcome_round_trip():
    prediction = client.post("/api/predict", json=SAMPLE).json()
    created = client.post(
        "/api/history",
        json={
            "kind": "prediction",
            "label": "pytest sample",
            "source": "tests",
            "request": SAMPLE,
            "response": prediction,
        },
    )
    assert created.status_code == 201
    entry = created.json()
    assert entry["kind"] == "prediction"
    assert entry["actual_winner"] is None
    assert entry["predicted_winner"] in ("CT", "T")

    listed = client.get("/api/history?limit=5").json()
    assert any(e["id"] == entry["id"] for e in listed["entries"])

    fetched = client.get(f"/api/history/{entry['id']}").json()
    assert fetched["label"] == "pytest sample"

    graded = client.post("/api/outcome", json={"id": entry["id"], "actual_winner": "CT"})
    assert graded.status_code == 200
    body = graded.json()
    assert body["actual_winner"] == "CT"
    assert body["correct"] is (body["predicted_winner"] == "CT")

    missing = client.post("/api/outcome", json={"id": "does-not-exist", "actual_winner": "T"})
    assert missing.status_code == 404


def test_game_data_endpoints():
    weapons = client.get("/api/weapons").json()
    assert len(weapons["weapons"]) == 33
    assert weapons["meta"]["game_version"] == "1.35.4.4"
    materials = client.get("/api/materials").json()
    assert len(materials["materials"]) >= 20
    grenades = client.get("/api/grenades").json()
    assert {g["id"] for g in grenades["grenades"]} == {
        "hegrenade", "flashbang", "smokegrenade",
        "incendiarygrenade", "molotovgrenade", "decoygrenade",
    }


if __name__ == "__main__":
    failures = 0
    for name, fn in sorted(globals().items()):
        if name.startswith("test_") and callable(fn):
            try:
                fn()
                print(f"PASS {name}")
            except Exception as exc:  # noqa: BLE001
                failures += 1
                print(f"FAIL {name}: {exc!r}")
    sys.exit(1 if failures else 0)


def test_loadout_endpoint():
    data = client.get("/api/loadout").json()
    ids = {w["id"]: w for w in data["weapons"]}
    assert data["meta"]["source_url"].startswith("https://github.com/SteamTracking/")
    assert ids["ak47"]["clip_size"] == 30 and ids["ak47"]["reserve_ammo"] == 90
    assert ids["negev"]["clip_size"] == 150 and ids["negev"]["menu_group"] == "Heavy"
    assert ids["awp"]["kill_award"] == 100
    assert {g["id"] for g in data["gear"]} == {"kevlar", "assaultsuit", "defuser"}
    assert data["rules"]["grenade_limit_total"] == 4

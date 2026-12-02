# DataScope — CS:GO Analytics & Training Lab

DataScope is a CS:GO (not CS2) analytics and training lab built around **your pre-trained XGBoost
win-probability model**. It never retrains or alters the pickle: the API loads `xgb.pkl` once at
startup, scores rounds from friendly inputs, and explains every prediction with TreeSHAP.

Six labs share one ballistics module, and every lab can push its round state into the predictor to
show how the win odds move. A seventh tab, the **Simulator**, opens straight into a CS:GO-style 3D
training game and adds full weapon-mechanics and loadout/slot tables.

| # | Lab | What it does |
|---|-----|--------------|
| 01 | **Win Predictor** | Map, clock, score, bomb, HP/armor/money/helmets/kits, players alive, weapons and grenades → CT/T win probability, top-8 SHAP drivers, debounced what-if sliders, save to history |
| 02 | **Weapon Lab** | 33 weapons, clickable body diagram (head/chest/stomach/arms/legs), armor & helmet toggles, distance falloff, shots-to-kill, TTK, live ranking table |
| 03 | **Accuracy Lab** | 250 seeded shots per stance (stand/crouch/move/jump) against a simplified silhouette: heatmap, hit distribution, cone angle, expected damage |
| 04 | **Wallbang Lab** | Stack up to 3 materials with thickness, see damage after each layer and whether the bullet is blocked |
| 05 | **Map & Doors** | Original top-down compound (simple shapes only), three doors, raycast sightlines that open and close in real time |
| 07 | **Simulator** | 3D game mode (three.js) on an original training compound in Source units: CS:GO movement (accelerate 5.5, friction 5.2, air-strafe, 57 u jump / 66 u crouch-jump, walk 52 %, crouch 34 %), every gun from CS:GO's final `items_game.txt` with inaccuracy, recoil, penetration, scopes, silencers, burst, Zeus, knife, grenades and C4; tracers (every shot or in-game rate), impact decals, damage numbers, hitboxes, aim intel (distance in u/m, zone, hitgroup, damage and shots-to-kill, wallbang verdict, jump-box verdict), spray analyzer, hit log, buy menu (B); first-person, third-person and spectate (free-fly / follow / overhead). Tabs **Weapon mechanics** (ammo, fire rate, damage per magazine, TTK, speed, light/heavy classes) and **Loadout & slots** (slots 1-5, grenades, gear, buy limits) |
| 06 | **History & Models** | Saved predictions/scenarios in SQLite, attach the real winner for later retraining, export the graded rows as JSON, chart comparing LogReg / RF / XGB from `metrics.json` |

## Stack

* **Frontend** — Next.js 14 (App Router) + TypeScript + Tailwind CSS + Recharts, dark HUD styling; three.js 0.170 for the Simulator.
* **Backend** — FastAPI + uvicorn, pydantic v2.
* **Model** — xgboost 2.1.3 (pinned), shap 0.54.1 `TreeExplainer`.
* **Database** — SQLite (WAL) for prediction history only. Swap in Supabase/Postgres by replacing
  `backend/app/db.py`; nothing else touches the database.

## Repository layout

```
datascope/
├── backend/
│   ├── app/
│   │   ├── main.py            # FastAPI app + all endpoints + pydantic validation
│   │   ├── model_service.py   # loads xgb.pkl once, predict + SHAP top drivers, meta/metrics
│   │   ├── features.py        # 103 ordered feature columns + labels + friendly→vector mapping
│   │   ├── db.py              # SQLite history (save/list/get/outcome/stats)
│   │   └── config.py          # env vars, paths, pinned xgboost version
│   ├── artifacts/             # your files, unmodified: xgb.pkl, feature_columns.json, metrics.json
│   ├── data/                  # weapons.json, materials.json, grenades.json, loadout.json (with source meta)
│   ├── scripts/build_data.py  # regenerates weapons/materials JSON from the raw dumps
│   ├── scripts/build_loadout.py # parses CS:GO items_game.txt into loadout.json (Simulator)
│   ├── tests/test_predict.py  # feature order, /predict, validation, history/outcome round trip
│   └── requirements.txt
├── frontend/
│   ├── app/                   # / /predictor /weapons /accuracy /wallbang /maps /history /simulator
│   ├── components/            # AppShell, ui kit, ShapChart, SideEditor, BodyDiagram, Heatmap…
│   │   └── sim/               # SimulatorGame (HUD), BuyMenu, MechanicsPanel, SlotsPanel
│   └── lib/                   # api.ts, ballistics.ts (shared physics), labs.ts, scenario.ts…
│       └── sim/               # world (map), player (movement), weapons, bots, effects, grenades, engine
├── docs/                      # sample request/response used in this README
├── NOTES_game_data.md         # provenance + every value that still needs verification
├── Dockerfile                 # single image: Next.js static export + FastAPI
├── scripts/dev.sh             # local preview: build export, serve with FastAPI
└── README.md
```

## How it is served

One FastAPI process serves both halves on the same origin:

* `/api/*` — the JSON API (interactive docs at `/api/docs`, schema at `/api/openapi.json`);
* `/*` — the Next.js **static export** (`frontend/out`, mounted at `STATIC_DIR`).

The frontend bundle calls the relative `/api` prefix by default, so there is no CORS or
second host to configure in production.

## Quick start

### Preview / local run (single process)

```bash
./scripts/dev.sh          # creates backend/.venv, builds frontend/out if missing, serves :3000
```

Open http://localhost:3000 (API docs at http://localhost:3000/api/docs). Set `REBUILD_FRONTEND=1`
to rebuild the export, and `PORT` to change the listening port. Without `DATABASE_URL` history is
stored in SQLite (`backend/data/datascope.db`).

### Separate dev servers (hot reload)

```bash
# terminal 1 — API on :8000
cd backend && ../.venv/bin/uvicorn app.main:app --reload --port 8000
# terminal 2 — Next.js dev server, pointing at the API
cd frontend && NEXT_PUBLIC_API_URL=http://localhost:8000 pnpm install && pnpm dev
```

On startup the service:

1. loads `artifacts/xgb.pkl` exactly once,
2. checks that the model expects the 103 columns from `feature_columns.json` (in order),
3. verifies class order (`0 = CT win`, `1 = T win`) and probes the model with a real vector,
4. creates the history table (retried a few times in case the database is still warming up).

## Environment variables

| Variable | Where | Default | Purpose |
|----------|-------|---------|---------|
| `NEXT_PUBLIC_API_URL` | frontend (build time) | `/api` | API base; leave unset for same-origin hosting |
| `PORT` | runtime | `3000` | Port the container/process listens on |
| `STATIC_DIR` | backend | `backend/static` | Directory with the exported frontend |
| `DATABASE_URL` | backend | *(unset → SQLite)* | MySQL/TiDB DSN for the durable history, e.g. `mysql://user:pass@host:4000/datascope?ssl=true` |
| `DATABASE_PATH` | backend | `backend/data/datascope.db` | SQLite fallback file when `DATABASE_URL` is unset |
| `ALLOWED_ORIGINS` | backend | `*` | Comma-separated CORS origins for split deployments |
| `ARTIFACT_DIR` | backend | `backend/artifacts` | Folder holding `xgb.pkl`, `feature_columns.json`, `metrics.json` |
| `DATA_DIR` | backend | `backend/data` | Folder holding the game-data JSON files |

Copy `backend/.env.example` and `frontend/.env.example` as templates. No API keys are required.

## API reference

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/health` | Status + model meta (feature count, column hash, xgboost version, trees) |
| GET | `/api/meta` | Feature columns, human labels, maps, weapon/grenade ids, game data versions |
| POST | `/api/predict` | Round state → CT/T win probability + top 8 SHAP drivers |
| GET | `/api/models` | `metrics.json` (LogReg/RF/XGB) + live model meta |
| GET | `/api/weapons` | 33 CS:GO weapons with `meta` provenance |
| GET | `/api/materials` | 22 surface materials with penetration/damage modifiers |
| GET | `/api/grenades` | 6 grenades with CS:GO prices and stats |
| GET | `/api/loadout` | Simulator loadout: 38 weapons (slot, side, price, kill award, clip/reserve, damage, inaccuracy, recoil, speed, zoom…), 6 grenades, 3 gear items and buy rules from CS:GO's final `items_game.txt` |
| POST | `/api/history` | Save a prediction or lab scenario (request + response) |
| GET | `/api/history` | List entries (`limit`, `offset`, `kind`) + accuracy stats |
| GET | `/api/history/{id}` | One entry |
| POST | `/api/outcome` | Attach the real winner (`CT`/`T`), computes `correct` |

### Predict request

`POST /api/predict` accepts friendly, validated inputs. Weapon and grenade ids are checked against the
model's feature columns, counts must be 0–5, `players_alive` 0–5, and map must be one of the eight
training maps (anything else → 422).

```json
{
  "map": "de_mirage",
  "time_left": 38,
  "ct_score": 10,
  "t_score": 9,
  "bomb_planted": true,
  "ct": {"players_alive": 3, "health": 210, "armor": 150, "helmets": 2, "defuse_kits": 1, "money": 2400,
         "weapons": {"m4a4": 1, "awp": 1}, "grenades": {"flashbang": 2, "smokegrenade": 1}},
  "t":  {"players_alive": 4, "health": 280, "armor": 180, "helmets": 3, "money": 3200,
         "weapons": {"ak47": 2, "awp": 1}, "grenades": {"hegrenade": 1, "molotovgrenade": 1}}
}
```

### Predict response (actual output)

```json
{
  "ct_win_probability": 0.0451,
  "t_win_probability": 0.9549,
  "predicted_winner": "T",
  "confidence": 0.9549,
  "feature_count": 103,
  "latency_ms": 6.59,
  "base_value_log_odds": 0.0,
  "model": {
    "name": "XGBoost classifier",
    "xgboost_version": "2.1.3",
    "params": {"objective": "binary:logistic", "learning_rate": 0.1, "n_estimators": 300, "max_depth": 6}
  },
  "top_drivers": [
    {"feature": "ct_armor", "label": "CT team armor", "value": 150.0, "shap_value": 1.248, "delta_pp": 27.7, "direction": "T", "share_pct": 28.9},
    {"feature": "ct_health", "label": "CT team HP", "value": 210.0, "shap_value": 0.777, "delta_pp": 18.5, "direction": "T", "share_pct": 18.0},
    {"feature": "bomb_planted", "label": "Bomb planted", "value": 1.0, "shap_value": 0.498, "delta_pp": 12.2, "direction": "T", "share_pct": 11.5}
  ]
}
```

`top_drivers` is truncated above; the API always returns 8. Full request/response files:
[`docs/sample_predict_request.json`](docs/sample_predict_request.json) and
[`docs/sample_predict_response.json`](docs/sample_predict_response.json).

## Feature order contract

The pickle has no column names, so order is the contract:

* `app/features.py` loads `artifacts/feature_columns.json` **at import** and builds every row as a
  dict keyed by column name, then emits `[values[c] for c in FEATURE_COLUMNS]`.
* Missing columns default to `0.0`, unknown weapon/grenade ids are rejected by pydantic, so the
  vector can never silently drift.
* `GET /api/health` exposes `feature_columns_sha256_16 = 355ba36396122e00` — a SHA-256 (first 16 hex) of
  the comma-joined column names. If you replace the pickle or `feature_columns.json`, this value
  changes and startup fails unless the model agrees.
* `tests/test_predict.py::test_feature_order_matches_feature_columns_json` asserts
  `FEATURE_COLUMNS == json.load(feature_columns.json)` and that there are exactly 103 columns.

Feature semantics assumed (please confirm, see `NOTES_game_data.md` §5):
`ct_health`/`t_health` = sum of living players' HP, `*_armor` = sum of armor points,
`*_helmets` = count of helmets, scores = round scores, money = team money,
weapons/grenades = counts per team, `map_de_*` one-hot (unknown map = all zeros).

## Tests

```bash
cd backend
pip install -r requirements-dev.txt
DATABASE_PATH=/tmp/datascope_test.db python -m pytest tests -q
# or without pytest:
DATABASE_PATH=/tmp/datascope_test.db python tests/test_predict.py
```

Covers: feature order vs `feature_columns.json`, 103 columns, vector values, `/predict` shape and
probability bounds, planted-bomb sanity, unknown weapon/grenade rejection (422), history save →
list → get → outcome round trip, and game-data endpoints.

## Game data

All weapon/material/grenade numbers live in `backend/data/*.json` with a `meta` block recording the
source URL, game version and notes. Weapons and materials are generated by
`backend/scripts/build_data.py` from the raw CS:GO dumps; nothing is typed from memory except the
grenade file (Counter-Strike Wiki, CS:GO sections). **Every value that still needs verification is
listed in [`NOTES_game_data.md`](NOTES_game_data.md).**

Physics (damage, falloff, spread, wallbang) lives in **one shared module**,
`frontend/lib/ballistics.ts`, imported by the Weapon, Accuracy, Wallbang and Predictor labs. The
pages state that these are simplified approximations, not engine reimplementations.

## Docker / hosting

The root `Dockerfile` is a two-stage build: Node builds `frontend/out` (relative `/api` base),
then a Python image installs `backend/requirements.txt` (plus `libgomp1` for XGBoost), copies the
API, model artifacts, game data and the export into `backend/static`, and runs
`uvicorn app.main:app` on `$PORT` (default 3000).

```bash
docker build -t datascope .
docker run -p 3000:3000 -e DATABASE_URL="mysql://user:pass@host:4000/datascope?ssl=true" datascope
```

The hosted instance stores history in the managed MySQL/TiDB database; container memory and
local files are temporary. `GET /api/health` reports `"database": true|false` so the platform
health check and uptime monitors can see the state of both the model and the database.

## Known limitations

* The model, its metrics and the scaler pickle are used exactly as supplied; DataScope does not
  retrain or evaluate them on new data.
* Lab physics are simplified teaching models (see the notes file for formulas and approximations).
* History is shared by every visitor of the hosted site (no accounts). Locally it falls back to
  SQLite when `DATABASE_URL` is unset.
* The map lab is an original abstract compound, not a Valve map, and is not used as a model feature.
* The Simulator is a training approximation, not the Source engine: bots don't shoot back; the recoil
  pattern is generated from each weapon's recoil seed/magnitude/angle (not Valve's exact table); reload
  times, knife damage, grenade effects and the bomb are approximations (see `NOTES_game_data.md` §6).
  It needs WebGL and a mouse (pointer lock); on phones the mechanics and slots tabs still work.

## Simulator controls

Click **Play** (or the game) to start; the mouse is locked when the browser allows it. Inside an embedded preview frame that blocks mouse lock, the game falls back to free-mouse aiming (move the mouse over the game; push to an edge or use the **arrow keys** to turn) and offers an "Open in a new tab" link. The amber **Weapon** drop-down in the toolbar lists every gun; hovering one shows a *how to shoot it* card (spray pattern, first-shot and running inaccuracy, head-accurate range, counter-strafe speed, shots to kill at 10/25/50 m, tap/burst/spray distances) and clicking equips it for free. **WASD** move, **Space** jump, **C/Ctrl** crouch, **Shift** walk,
**Mouse 1** fire / slash / full throw, **Mouse 2** scope / silencer / burst / stab / underhand throw,
**Z** (or the toolbar **Scope** button) scope to aim: real CS:GO zoom levels on scoped guns, a training aim scope 2× → 4× → 6× → off on every other gun (Mouse 2 also opens it when the gun has no Mouse 2 function; view only, accuracy and speed unchanged because CS:GO has no aim-down-sights), **R** reload, **1-5** slots, **Q** last weapon, **G** drop, **B** buy menu, **V** cycle first/third/spectate,
**Tab** next spectate target, **H** hitboxes, **X** clear tracers, **Esc** pause. Teleport buttons on the pause
screen jump to the range lane (bots at 10-50 m, markers every 5 m), the wallbang range (wood, drywall,
metal, cardboard, brick, concrete panels), and the jump course (18/32/48/56/64/72/96 u boxes).

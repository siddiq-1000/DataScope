<div align="center">

# 🎯 DataScope — CS:GO Analytics & Training Lab

**Interactive CS:GO round win-probability predictor, ballistics & penetration labs, and 3D Source-unit training simulator powered by XGBoost + TreeSHAP.**

![Next.js](https://img.shields.io/badge/Next.js-14-000000?style=flat-square&logo=next.js)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?style=flat-square&logo=fastapi)
![XGBoost](https://img.shields.io/badge/XGBoost-2.1.3-EC6B23?style=flat-square)
![Three.js](https://img.shields.io/badge/Three.js-0.170-000000?style=flat-square&logo=three.js)
![Docker](https://img.shields.io/badge/Docker-Ready-2496ED?style=flat-square&logo=docker)

[Labs Overview](#-the-7-interactive-labs) · [How We Built It](#%EF%B8%8F-how-we-built-it) · [Quick Start](#-quick-start) · [API Reference](#-api-reference) · [Lab Guides](docs/guides)

</div>

---

## ✨ What Is DataScope?

DataScope is a full-stack CS:GO (not CS2) analytics platform and training sandbox built around a **pre-trained XGBoost round-outcome classifier** (`xgb.pkl`, 300 trees, 103 features). Instead of treating the model as a black box, DataScope pairs live round scoring with **TreeSHAP** explanations, six interconnected physics/tactics labs, and a **3D WebGL training simulator**—all served from a single origin.

Every lab shares one ballistics engine (`frontend/lib/ballistics.ts`) and can push a modified round scenario directly into the **Win Predictor** to measure how weapon damage, accuracy, wallbang penetration, or map sightlines shift CT vs. T win odds.

---

## 🧪 The 7 Interactive Labs

| # | Lab | Route | What It Does | Guide |
|---|---|---|---|---|
| **01** | **Win Predictor** | `/predictor/` | Live CT/T win probability (`xgb.pkl`), Top-8 TreeSHAP drivers, presets, what-if sliders, and save-to-history | [Read Guide](docs/guides/01-win-predictor.md) |
| **02** | **Weapon Lab** | `/weapons/` | 33 CS:GO weapons, clickable body hitbox diagram, armor/helmet toggles, range falloff, STK, TTK, and live ranking | [Read Guide](docs/guides/02-weapon-lab.md) |
| **03** | **Accuracy Lab** | `/accuracy/` | 50–500 seeded shots per stance (`Stand`, `Crouch`, `Move`, `Jump`), spread heatmap, cone angle, and expected damage | [Read Guide](docs/guides/03-accuracy-lab.md) |
| **04** | **Wallbang Lab** | `/wallbang/` | Stack up to 3 surface layers (`Concrete`, `Wood`, `Sheetrock`, etc.) in cm and trace penetration power & remaining damage | [Read Guide](docs/guides/04-wallbang-lab.md) |
| **05** | **Map & Doors** | `/maps/` | Original 2D top-down compound with 3 toggleable doors and real-time raycasted sightlines | [Read Guide](docs/guides/05-map-and-doors-lab.md) |
| **06** | **History & Models** | `/history/` | SQLite/MySQL prediction history, CT/T outcome grading, JSON retraining export, and LogReg / RF / XGBoost benchmarks | [Read Guide](docs/guides/06-history-and-models-lab.md) |
| **07** | **Simulator** | `/simulator/` | 3D WebGL (`three.js`) Source-unit training range with buy menu (`B`), tracers, spray analyzer, aim intel, and mechanics/slots tables | [Read Guide](docs/guides/07-simulator.md) |

---

## 🏗️ How We Built It

### Architecture

DataScope compiles the Next.js 14 App Router frontend into a static export (`frontend/out`) and mounts it directly inside FastAPI (`uvicorn`). One process serves both the UI (`/*`) and the JSON API (`/api/*`), eliminating CORS headaches in production.

```mermaid
flowchart LR
  subgraph Client["Frontend (Next.js 14 Static Export)"]
    UI["7 Labs UI + Recharts + Tailwind HUD"]
    BAL["Shared Ballistics (lib/ballistics.ts)"]
    SIM["3D Simulator (three.js 0.170)"]
    UI --> BAL
    SIM --> BAL
  end

  subgraph Server["Backend (FastAPI + Uvicorn)"]
    API["/api/* Endpoints (Pydantic v2)"]
    FEAT["Feature Builder (103-col contract)"]
    XGB["XGBoost 2.1.3 + TreeSHAP"]
    DATA["CS:GO Game Data (JSON)"]
    DB[("SQLite / MySQL History")]
    API --> FEAT --> XGB
    API --> DATA
    API --> DB
  end

  Client -- "Same-origin /api/*" --> API
```

### Engineering Highlights

1. **Zero-Drift Feature Contract (`backend/app/features.py`)**
   - `xgb.pkl` has no embedded column names, so column order is enforced via `artifacts/feature_columns.json` (103 features, verified at startup with `feature_columns_sha256_16 = 355ba36396122e00`).
   - Pydantic v2 validates every weapon ID, grenade ID, player count (`0–5`), and map name before building the feature vector.
   - Startup automatically checks class mapping (`0 = CT win`, `1 = T win`) and probes the model with a real vector.

2. **Real-Time Explainability (`backend/app/model_service.py`)**
   - Loads `xgb.pkl` once at startup and wraps it with `shap.TreeExplainer`.
   - Every `POST /api/predict` call returns CT/T probabilities alongside the **Top 8 SHAP drivers** (log-odds impact + percentage-point delta from baseline).

3. **One Shared Ballistics Engine (`frontend/lib/ballistics.ts`)**
   - Damage, hitgroup multipliers (`head ×4`, `stomach ×1.25`, `chest/arms ×1`, `legs ×0.75`), armor penetration, distance falloff, spread cones, and multi-layer wallbang penetration all live in one TypeScript module shared across the labs.

4. **3D Source-Unit Training Simulator (`frontend/components/sim/` & `lib/sim/`)**
   - Built with `three.js` using CS:GO Source units (`57 u` jump, `66 u` crouch-jump, `5.5` accelerate, `5.2` friction, `52%` walk, `34%` crouch).
   - Powered by `loadout.json` parsed from CS:GO's `items_game.txt` (38 weapons, 6 grenades, 3 gear items, buy rules, and slot limits).
   - Includes a fallback free-mouse / arrow-key aiming mode when embedded frames block pointer lock.

5. **Closed-Loop Grading & Export (`backend/app/db.py`)**
   - Predictions and lab scenarios are persisted in SQLite (or MySQL/TiDB via `DATABASE_URL`).
   - Users can grade saved rounds with the real `CT`/`T` winner and export graded JSON rows for offline retraining—without ever mutating the deployed `xgb.pkl`.

---

## 🛠️ Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | Next.js 14 (App Router, static export), TypeScript, Tailwind CSS, Recharts, Lucide Icons |
| **3D Engine** | Three.js `0.170` (custom Source-movement controller, raycast hitboxes, tracers, decals) |
| **Backend** | Python 3.11+, FastAPI `0.115.6`, Uvicorn, Pydantic v2 |
| **ML & XAI** | XGBoost `2.1.3` (pinned), SHAP `0.54.1` (`TreeExplainer`), scikit-learn, pandas, numpy |
| **Persistence** | SQLite (WAL mode default) / MySQL or TiDB via SQLAlchemy `2.0` + PyMySQL |
| **Deployment** | Multi-stage `Dockerfile` (Node 20 build → Python slim runtime) |

---

## 🚀 Quick Start

### 1. Run Locally (Using Prebuilt Static Frontend)

From the `datascope/` folder:

```powershell
# Windows (PowerShell)
python -m venv .venv
.\.venv\Scripts\activate
pip install -r backend/requirements.txt

$env:STATIC_DIR="$PWD/frontend/out"
uvicorn app.main:app --app-dir backend --port 8000
```

```bash
# macOS / Linux
python -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt

STATIC_DIR="$PWD/frontend/out" uvicorn app.main:app --app-dir backend --port 8000
```

Open **http://localhost:8000** (Simulator: **http://localhost:8000/simulator/**, API docs: **http://localhost:8000/api/docs**).

### 2. Separate Dev Servers (Hot Reload)

```bash
# Terminal 1 — FastAPI backend on :8000
cd backend && ../.venv/bin/uvicorn app.main:app --reload --port 8000

# Terminal 2 — Next.js frontend on :3000
cd frontend && NEXT_PUBLIC_API_URL=http://localhost:8000 pnpm install && pnpm dev
```

### 3. Docker (Single-Container Production Build)

```bash
docker build -t datascope .
docker run -p 3000:3000 datascope
```

To persist history in MySQL/TiDB instead of container-local SQLite:

```bash
docker run -p 3000:3000 -e DATABASE_URL="mysql://user:pass@host:4000/datascope?ssl=true" datascope
```

---

## ⚙️ Environment Variables

| Variable | Scope | Default | Purpose |
|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | Frontend (build) | `/api` | API base URL; leave unset for same-origin hosting |
| `PORT` | Runtime | `3000` | Listening port for the server/container |
| `STATIC_DIR` | Backend | `backend/static` | Path to the Next.js static export (`frontend/out`) |
| `DATABASE_URL` | Backend | *(unset → SQLite)* | Optional MySQL/TiDB DSN for durable history |
| `DATABASE_PATH` | Backend | `backend/data/datascope.db` | SQLite file path when `DATABASE_URL` is unset |
| `ALLOWED_ORIGINS` | Backend | `*` | Comma-separated CORS origins for split hosting |
| `ARTIFACT_DIR` | Backend | `backend/artifacts` | Directory containing `xgb.pkl`, `feature_columns.json`, `metrics.json` |
| `DATA_DIR` | Backend | `backend/data` | Directory containing `weapons.json`, `materials.json`, `grenades.json`, `loadout.json` |

---

## 📡 API Reference

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Health status, model metadata (`n_trees`, `feature_count`, `feature_columns_sha256_16`), DB status |
| `GET` | `/api/meta` | Ordered feature columns, human labels, maps, weapon/grenade IDs, data versions |
| `POST` | `/api/predict` | Round state → CT/T win probabilities + Top 8 SHAP drivers |
| `GET` | `/api/models` | Benchmark metrics (`metrics.json` for LogReg, RF, XGBoost) + live model info |
| `GET` | `/api/weapons` | 33 CS:GO weapons with provenance metadata |
| `GET` | `/api/materials` | 22 surface materials with penetration and damage modifiers |
| `GET` | `/api/grenades` | 6 grenades with prices and stats |
| `GET` | `/api/loadout` | Full Simulator loadout & buy rules from `items_game.txt` |
| `POST` | `/api/history` | Save a prediction or lab scenario |
| `GET` | `/api/history` | List saved entries (`limit`, `offset`, `kind`) + accuracy summary |
| `GET` | `/api/history/{id}` | Retrieve a single saved entry |
| `POST` | `/api/outcome` | Attach the actual round winner (`CT` / `T`) and compute correctness |

---

## 🧪 Tests

```bash
cd backend
pip install -r requirements-dev.txt
DATABASE_PATH=/tmp/datascope_test.db python -m pytest tests -q
```

Covers feature column ordering (`103` columns vs. `feature_columns.json`), `/api/predict` response shape and probability bounds, planted-bomb sanity, `422` validation on invalid weapons/grenades, SQLite history save → list → get → outcome grading round trip, and game-data endpoints.

---

## 📂 Project Structure

```text
datascope/
├── backend/
│   ├── app/                 # FastAPI routes, feature builder, XGBoost+SHAP service, SQLite DB
│   ├── artifacts/           # xgb.pkl, feature_columns.json, metrics.json (unmodified)
│   ├── data/                # weapons.json, materials.json, grenades.json, loadout.json
│   ├── scripts/             # build_data.py, build_loadout.py
│   └── tests/               # test_predict.py
├── frontend/
│   ├── app/                 # /, /predictor, /weapons, /accuracy, /wallbang, /maps, /history, /simulator
│   ├── components/          # AppShell, ShapChart, SideEditor, BodyDiagram, Heatmap, sim/*
│   └── lib/                 # api.ts, ballistics.ts, labs.ts, scenario.ts, sim/*
├── docs/guides/             # Individual user guides for all 7 labs
├── Dockerfile               # Single-container build (Next.js export + FastAPI)
├── NOTES_game_data.md       # Data provenance and physics approximations
└── README.md
```

---

## ⚠️ Known Limitations

- The pre-trained `xgb.pkl` model and `metrics.json` are served read-only; DataScope does not retrain inside the web app.
- Lab physics (`lib/ballistics.ts`) and the 3D Simulator are simplified educational/training approximations, not a full Source engine reimplementation (bots do not shoot back; recoil patterns are generated from script parameters).
- The Map & Doors compound is an original abstract layout, not a Valve map.
- History is shared across visitors when hosted without authentication.

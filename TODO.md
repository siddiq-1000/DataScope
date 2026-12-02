# DataScope — hosted website

- [x] Single-origin serving: FastAPI serves `/api/*` plus the Next.js static export at `/`;
  `/api/docs` and `/api/health` (with model meta and `database` flag) work.
- [x] Durable prediction history in the managed MySQL/TiDB database via `DATABASE_URL`
  (SQLite fallback for local runs); save → list → get → outcome round trip verified.
- [x] Model untouched: `xgb.pkl` loaded once, 103 columns in `feature_columns.json` order
  (hash `355ba36396122e00`), class mapping 0=CT / 1=T, top-8 SHAP drivers per prediction.
- [x] Six labs (Predictor, Weapons, Accuracy, Wallbang, Maps & Doors, History & Models) and
  the shared ballistics module unchanged, with game data JSON + sources.
- [x] One multi-stage Dockerfile: Node builds `frontend/out`, Python image runs uvicorn on `$PORT`.
- [x] Tests updated for the `/api` prefix and passing (7/7).
- [x] README explains structure, run/preview commands, env vars and hosting.
- [x] Committed to `origin/main` (checkpoint). Publishing is done by the owner from the Manus UI.

## Simulator tab

- [x] `/simulator` opens straight into the 3D game mode; tabs Weapon mechanics and Loadout & slots.
- [x] Clear, high-contrast navigation with a prominent "Play Simulator" button (sidebar, header, mobile) and a Home card.
- [x] `GET /api/loadout` from CS:GO final items_game.txt + test (8/8 passing).
- [x] Movement verified: 250/215 u/s max speeds, walk 130, crouch 85, jump 57.0 u, crouch-jump 66.0 u,
  18 u step, 56 u box by jump, 64 u box only by crouch-jump, 72 u not reachable.
- [x] Shooting verified: armor/helmet damage, headshot kills, kill awards, grenade limits, wallbang through wood.
- [ ] Optional: exact Valve recoil tables, bots that shoot back, sound.

# Lab 01 — Win Predictor

**Route:** `/predictor/`

The **Win Predictor** uses a pre-trained **XGBoost** model (`xgb.pkl`, 300 trees, 103 features) and **TreeSHAP** to estimate the real-time **CT vs. T win probability** for any CS:GO round state and explain *why* the model favors one side.

---

## What It Does
- **Live Round Scoring:** Every change to map, score, clock, bomb status, or team equipment automatically re-scores the model via `POST /api/predict`.
- **TreeSHAP Explanations:** Displays the **Top 8 SHAP drivers** pushing the round toward a **T win (amber)** or **CT win (blue)**, along with single-feature percentage-point (`pp`) impact from the model baseline.
- **Quick Presets:** Load pre-configured round scenarios in one click:
  - **Post-plant 3v4** (Mirage, 38s, 4 Ts alive)
  - **Pistol round** (Dust II, 0-0, full HP, pistols)
  - **1v1 retake** (Inferno, bomb down, 22s left)
  - **CT eco hold** (Nuke, 2v5, no armor)
- **Lab Integration:** Receives scenarios pushed from other labs (Weapon Lab, Accuracy Lab, Wallbang Lab, Map & Doors) and shows the exact T-win probability delta (`+ / - pp`) compared to the baseline.
- **Save to History:** Saves the round state, predicted probabilities, and top SHAP drivers to the local SQLite database so you can grade the actual winner later in **History & Models**.

---

## How to Use It
1. **Pick a preset or configure Round Context:**
   - Select the **Map** (`de_mirage`, `de_dust2`, `de_inferno`, `de_nuke`, etc.).
   - Enter **CT score** and **T score**.
   - Adjust **Time left** (0–115 seconds) and toggle **Bomb planted**.
2. **Edit CT and T Team States:**
   - Set **Players alive** (0–5), **Team HP** (total across living players, up to 500), **Team Armor**, **Helmets**, **Defuse Kits** (CT), and **Team Money**.
   - Add or remove **Weapon** and **Grenade** counts for each team.
3. **Read the Model Output & SHAP Chart:**
   - Check the **Win probability** card for the CT% / T% split.
   - Inspect **Why this prediction (Top 8 SHAP drivers)** to see which features (e.g., `bomb_planted`, `ct_players_alive`, `t_weapons_ak47`, `time_left`) are driving the odds.
4. **Test What-If Scenarios:**
   - Use the **What-if sliders** on the right (T players alive, CT team HP, Time left, Bomb down/up) for rapid sensitivity testing.
5. **Save the Prediction:**
   - Enter an optional label and click **Save** to store it in the History database.

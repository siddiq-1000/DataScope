# Lab 03 — Accuracy Lab

**Route:** `/accuracy/`

The **Accuracy Lab** simulates firing seeded shots from any CS:GO weapon under different movement stances (**Stand**, **Crouch**, **Move**, **Jump**) and visualizes where bullets land on a front-facing target silhouette.

---

## What It Does
- **Spread Cone Simulation:** Fires **50 to 500 seeded shots** into a target plane at a chosen distance (`2 m` – `35 m`) using the weapon's stance inaccuracy values.
- **Shot Heatmap:** Renders every bullet impact on a density heatmap (`low → high`) over a simplified silhouette so you can see spread dispersion visually.
- **Hit Distribution Breakdown:** Shows the exact percentage and count of shots hitting **Head**, **Chest**, **Stomach**, **Arm**, **Leg**, or **Miss**.
- **Summary Metrics:** Computes **Cone angle (°)**, overall **Accuracy (%)**, **Headshot (%)**, and **Expected damage per shot** (factoring in target armor and helmet).
- **Weapon Inaccuracy Profile:** Displays the raw script inaccuracy values (`stand`, `crouch`, `move`, `jump`, etc.) for the selected weapon.

---

## How to Use It
1. **Configure Setup:**
   - Choose a **Weapon** from the dropdown.
   - Select a **Stance**: **Stand**, **Crouch**, **Move**, or **Jump**.
   - Adjust **Distance** (`2 m` – `35 m`) and **Shots** (`50` – `500`).
   - Toggle **Target armor** and **Target helmet** for expected damage calculations.
2. **Inspect the Heatmap & Metrics:**
   - Compare **Cone angle** and **Accuracy %** as you switch from `Crouch` to `Stand` or `Move`.
   - Click **Reshoot** in the top-right to increment the RNG seed and generate a fresh shot pattern.
3. **Send to Win Predictor:**
   - Use the **Send to Win Predictor** card at the bottom to test how expected damage from 3 accurate hits impacts round win odds.

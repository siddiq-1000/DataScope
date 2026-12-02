# Lab 02 — Weapon Lab

**Route:** `/weapons/`

The **Weapon Lab** is an interactive CS:GO ballistics and damage calculator covering **33 weapons** sourced from `weapons.json` (CS:GO 1.35.4.4 weapon script data). It lets you compare per-shot damage, shots-to-kill, and time-to-kill (TTK) across hitboxes, armor states, and engagement distances.

---

## What It Does
- **Damage Modeling:** Calculates exact damage per shot using base weapon damage, CS:GO hitgroup multipliers (**Head ×4**, **Stomach ×1.25**, **Chest/Arms ×1**, **Legs ×0.75**), armor ratio, helmet protection, and distance range falloff.
- **Interactive Body Diagram:** Click any body zone (Head, Chest, Stomach, Arm, Leg) to inspect damage and shots-to-kill for that hitgroup.
- **Hitgroup Comparison Chart:** Displays a live bar chart comparing damage across all five hitgroups for the selected weapon and range.
- **Live Weapon Ranking Table:** Ranks all 33 weapons by damage, shots-to-kill, TTK (ms), price, and RPM under your current hitbox, armor, and distance settings.
- **Push to Win Predictor:** Sends a scenario comparing a round with/without the weapon's damage advantage to **Lab 01 (Win Predictor)**.

---

## How to Use It
1. **Select a Weapon:**
   - Search by name or filter by category (**All**, **Rifles**, **Pistols**, **SMGs**, **Snipers**, **Shotguns**, **Heavy**) in the **Arsenal** panel, or click any row in the **Weapon ranking** table.
2. **Set Target Conditions:**
   - Toggle **Target has armor** (applies Kevlar armor ratio).
   - Toggle **Target has helmet** (reduces headshot damage when armor is active).
   - Drag the **Distance** slider (`1 m` – `35 m`) to observe range falloff percentage.
3. **Choose a Hitbox:**
   - Click a zone on the **Hit location** body diagram or use the hitgroup buttons below it.
4. **Analyze the Result:**
   - Read **Damage per shot**, **Shots to kill**, **TTK (100 HP)**, **Armor damage / hit**, and **Penetration power (1–3)**.
   - Optionally click **Send to Win Predictor** at the bottom to see how that weapon performance shifts round win probability.

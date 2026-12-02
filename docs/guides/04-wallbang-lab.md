# Lab 04 — Wallbang Lab

**Route:** `/wallbang/`

The **Wallbang Lab** models bullet penetration through up to **three stacked surfaces** using material properties from CS:GO's `surfaceproperties_cs.txt` (`materials.json`), showing step-by-step damage loss and whether the bullet passes through or is blocked.

---

## What It Does
- **Multi-Layer Penetration Trace:** Traces a bullet from the **Muzzle** through **1 to 3 surface layers** (each with its own material and thickness in cm) to the **Target**.
- **Step-by-Step Breakdown:** For each layer, displays remaining damage, thickness (`cm`), penetration cost, and remaining weapon penetration power (`powerBefore → powerAfter`).
- **Pass / Blocked Verdict:** Clearly flags whether the bullet **passes** or is **blocked** at a specific layer, along with final **Shots to kill** and **TTK (ms)**.
- **Material Reference Table:** Lists all CS:GO surface materials with their **Penetration modifier** and **Damage kept (%)**.

---

## How to Use It
1. **Configure the Shot:**
   - Select a **Weapon** (each shows its penetration power, e.g., AWP `penetration 3`).
   - Pick a **Hitgroup** (Head, Chest, Stomach, Arm, Leg), **Distance** (`1 m` – `35 m`), and **Armor / Helmet** toggles.
2. **Build the Wall Stack:**
   - For each layer, pick a **Material** (e.g., `Concrete`, `Wood`, `Sheetrock`, `Metal`, `Glass`) and set **Thickness** (`0.2 cm` – `40 cm`).
   - Click **+ Layer** (up to 3 layers) or the trash icon to remove a layer.
3. **Read the Penetration Trace:**
   - Follow the trace cards from left to right (**Muzzle → Layer 1 → Layer 2 → Target**) to see which surface drains the weapon's penetration budget or stops the bullet.
4. **Push to Win Predictor:**
   - Click **Send to Win Predictor** to see how surviving wallbang damage affects a round scenario.

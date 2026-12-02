# Lab 05 — Map & Doors Lab

**Route:** `/maps/`

The **Map & Doors Lab** is an interactive 2D top-down compound with three toggleable doors (`D1`, `D2`, `D3`) and three raycasted sightlines that recompute in real time against walls and closed doors.

---

## What It Does
- **Real-Time 2D Raycasting:** Evaluates three tactical sightlines:
  - `T spawn → A site`
  - `T mid → A site`
  - `T B → B site`
- **Clear vs. Blocked Feedback:** Draws clear lines of sight in **green** and blocked lines in **red** with a glowing intersection dot at the exact wall or closed door that stops the ray.
- **Interactive Door Controls:** Open or close **A connector door (`D1`)**, **Mid door (`D2`)**, and **B tunnel door (`D3`)** individually or all at once.
- **Tactical Scenario Link:** Includes a 2v2 post-plant scenario (`28s` left) that can be sent to the **Win Predictor** to compare pre-plant vs. post-plant odds.

---

## How to Use It
1. **Toggle Doors:**
   - Click any purple/green door directly on the 2D SVG compound map, use the **Door controls** switches on the right, or click **Open all** / **Close all**.
2. **Observe Sightline Changes:**
   - Watch the **Sightlines** panel update in real time—showing which lines are open (`Line of sight open`) and which are blocked (`Blocked by ...`).
3. **Test in Win Predictor:**
   - Click **Send to Win Predictor** at the bottom to load the 2v2 post-plant scenario into **Lab 01**.

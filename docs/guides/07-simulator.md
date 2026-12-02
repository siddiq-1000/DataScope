# Lab 07 — CS:GO Training Simulator

**Route:** `/simulator/`

The **Simulator** is an interactive 3D WebGL (`three.js`) CS:GO-style training compound running in Source units, paired with **Weapon mechanics** and **Loadout & slots** reference tables built from CS:GO's `items_game.txt` (`loadout.json`).

---

## Tabs Overview
1. **Game mode** — 3D first-person / third-person / spectate training range with bots, buy menu, tracers, spray analyzer, aim intel, and movement HUD.
2. **Weapon mechanics** — Reference table of every weapon's ammo, fire rate (RPM), damage per magazine, TTK, movement speed, and light/heavy classes.
3. **Loadout & slots** — Complete breakdown of CS:GO slots `1–5`, grenades, gear, and buy limits.

---

## Game Mode Features
- **Source-Style Movement:** CS:GO acceleration (`5.5`), friction (`5.2`), air-strafing, `57 u` jump, `66 u` crouch-jump, `52%` walk speed, and `34%` crouch speed.
- **Full Arsenal & Buy Menu (`B`):** Buy any rifle, SMG, pistol, sniper, shotgun, heavy weapon, knife/Zeus, grenades, or C4, and switch between **T** and **CT** sides.
- **Teleport Lanes:** Jump directly to **T spawn**, **CT spawn**, **Range lane**, **Wallbang range**, or **Jump course**.
- **Aim Intel & Ballistics HUD:** Live readout of target distance (`u / m`), zone, hitgroup, damage, shots-to-kill, wallbang verdict, and jump-box verdict.
- **Spray Analyzer & Hit Log:** Tracks bullet tracers (with optional persistent tracers for spray analysis), impact decals, floating damage numbers, and toggleable hitboxes (`H`).
- **Camera Modes (`V`):** Cycle between **First person**, **Third person**, and **Spectate** (free-fly / follow / overhead).

---

## Controls & Keybindings
| Key | Action |
|---|---|
| **Click** | Play (locks mouse pointer when supported) |
| **W A S D** | Move (Source acceleration) |
| **Arrows** | Turn / look (always works even without pointer lock) |
| **Space** | Jump (~57 u) |
| **C / Ctrl** | Crouch (crouch-jump ~66 u) |
| **Shift** | Walk (52% speed, silent) |
| **Mouse 1** | Fire / slash / full grenade throw |
| **Mouse 2** | Scope / silencer / burst / stab / underhand throw |
| **Z** | Cycle aim scope (`2× → 4× → 6× → off`) |
| **R** | Reload |
| **1–5** | Switch slots (Primary, Pistol, Knife/Zeus, Grenades, C4) |
| **Q** | Last weapon |
| **G** | Drop weapon |
| **B** | Open Buy menu |
| **V** | Cycle First person / Third person / Spectate |
| **Tab** | Next spectate target |
| **Wheel** | Spectate zoom |
| **H** | Toggle hitboxes |
| **X** | Clear tracers, decals & grenades |
| **Esc** | Pause and release mouse cursor |

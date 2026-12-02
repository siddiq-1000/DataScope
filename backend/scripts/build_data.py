"""Build DataScope game-data JSON files from public CS:GO sources.

Sources
-------
weapons:  https://github.com/twowordbird/csgo-weapon-json-output  (weapons-1.35.4.4.json)
          Parsed directly from CS:GO weapon scripts by the csgo-weapon-json project.
materials: https://github.com/SteamTracking/GameTracking-CS2 (commit 5ed109f, pre-CS2,
          path csgo/scripts/surfaceproperties_cs.txt) - the shipped CS:GO surface file.

Run from backend/:  python scripts/build_data.py
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RESEARCH = Path("/home/ubuntu/research")
OUT = ROOT / "data"

WEAPON_IDS = {
    "AK-47": "ak47",
    "AUG": "aug",
    "AWP": "awp",
    "CZ75-Auto": "cz75auto",
    "Desert Eagle": "deagle",
    "Dual Berettas": "elite",
    "FAMAS": "famas",
    "Five-SeveN": "fiveseven",
    "G3SG1": "g3sg1",
    "Galil AR": "galilar",
    "Glock-18": "glock",
    "M249": "m249",
    "M4A1-S": "m4a1s",
    "M4A4": "m4a4",
    "MAC-10": "mac10",
    "MAG-7": "mag7",
    "MP7": "mp7",
    "MP9": "mp9",
    "Negev": "negev",
    "Nova": "nova",
    "P2000": "p2000",
    "P250": "p250",
    "P90": "p90",
    "PP-Bizon": "bizon",
    "R8 Revolver": "r8revolver",
    "SCAR-20": "scar20",
    "SG 553": "sg553",
    "SSG 08": "ssg08",
    "Sawed-Off": "sawedoff",
    "Tec-9": "tec9",
    "UMP-45": "ump45",
    "USP-S": "usps",
    "XM1014": "xm1014",
}

SLUG = {
    "Rifle": "rifle",
    "Pistol": "pistol",
    "SMG": "smg",
    "Shotgun": "shotgun",
    "Sniper Rifle": "sniper",
    "Machinegun": "machinegun",
}


def build_weapons():
    raw = json.loads((RESEARCH / "weapons_13544.json").read_text())
    weapons = []
    for w in raw["weapons"]:
        wid = WEAPON_IDS[w["name"]]
        cycle = w["cycle_time"]
        weapons.append(
            {
                "id": wid,
                "name": w["name"],
                "category": SLUG[w["type"]],
                "type": w["type"],
                "price": w["price"],
                # Damage before range falloff and hitgroup multipliers.
                "base_damage": w["damage"],
                # Valve calls this "armor_ratio"; health damage vs armor = base * this * 0.5.
                "armor_ratio": round(w["armor_ratio"], 4),
                "armor_penetration_pct": round(w["armor_ratio"] * 50, 1),
                "range_modifier": round(w["range_modifier"], 4),
                "range": w["range"],
                "penetration": w["penetration"],
                "cycle_time": round(cycle, 4),
                "rpm": round(60 / cycle, 1),
                "clip_size": w["clip_size"],
                "pellets": w["bullets"],
                "full_auto": w["full_auto"],
                "spread": round(w["spread"], 4),
                "move_speed": w["max_player_speed"],
                "recoil": {
                    "magnitude": w["recoil_magnitude"],
                    "angle": w["recoil_angle"],
                    "angle_variance": w["recoil_angle_variance"],
                    "magnitude_variance": w["recoil_magnitude_variance"],
                },
                "inaccuracy": {
                    "stand": round(w["inaccuracy_stand"], 3),
                    "crouch": round(w["inaccuracy_crouch"], 3),
                    "move": round(w["inaccuracy_move"], 3),
                    "jump": round(w["inaccuracy_jump"], 3),
                    "land": round(w["inaccuracy_land"], 3),
                    "fire": round(w["inaccuracy_fire"], 3),
                    "ladder": round(w["inaccuracy_ladder"], 3),
                },
                "recovery_time": {
                    "stand": round(w["recovery_time_stand"], 4),
                    "crouch": round(w["recovery_time_crouch"], 4),
                },
            }
        )
    payload = {
        "meta": {
            "dataset": "CS:GO weapon attributes",
            "game": "Counter-Strike: Global Offensive",
            "game_version": raw["version"],
            "source_name": "csgo-weapon-json-output (twowordbird), parsed from CS:GO weapon scripts",
            "source_url": "https://github.com/twowordbird/csgo-weapon-json-output/blob/master/weapons-1.35.4.4.json",
            "retrieved": "2026-11-28",
            "notes": [
                "base_damage is the unmodified damage value before range falloff and hitgroup multipliers.",
                "armor_ratio is Valve's raw value; the game multiplies it by 0.5 when applying armor.",
                "inaccuracy values are the raw weapon-script units; the lab converts them to a cone angle (see ballistics module).",
                "MP5-SD is present in the model's feature list but not in this dataset version, so it is not offered in the weapon lab.",
            ],
        },
        "weapons": sorted(
            weapons,
            key=lambda x: (
                ["rifle", "sniper", "smg", "pistol", "shotgun", "machinegun"].index(x["category"]),
                x["price"],
                x["name"],
            ),
        ),
    }
    (OUT / "weapons.json").write_text(json.dumps(payload, indent=2) + "\n")
    return len(weapons)


MATERIAL_KEYS = [
    ("concrete", "Concrete wall"),
    ("concrete_block", "Concrete block"),
    ("brick", "Brick"),
    ("plaster", "Plaster"),
    ("sheetrock", "Drywall / sheetrock"),
    ("Wood", "Wood plank"),
    ("metal", "Sheet metal"),
    ("solidmetal", "Solid steel"),
    ("metalgrate", "Metal grate"),
    ("grate", "Grate"),
    ("glass", "Glass"),
    ("tile", "Tile"),
    ("dirt", "Dirt"),
    ("sand", "Sand"),
    ("computer", "Computer"),
    ("cardboard", "Cardboard"),
    ("plastic", "Plastic"),
    ("rubber", "Rubber"),
    ("carpet", "Carpet"),
    ("asphalt", "Asphalt"),
    ("rock", "Rock"),
    ("stucco", "Stucco"),
]


def parse_surfaces(text):
    groups = {}
    for m in re.finditer(r'^"([A-Za-z_0-9]+)"\s*\{\s*(.*?)^\}', text, re.S | re.M):
        name, body = m.group(1), m.group(2)
        props = dict(re.findall(r'"([A-Za-z_]+)"\s+"([^"]*)"', body))
        groups[name] = props
    # resolve "base"
    resolved = {}
    for name in groups:
        chain, cur = [], name
        while cur and cur not in chain:
            chain.append(cur)
            cur = groups.get(cur, {}).get("base")
        props = {}
        for parent in reversed(chain):
            props.update(groups.get(parent, {}))
        resolved[name] = props
    return resolved


def build_materials():
    text = (RESEARCH / "surfaceproperties_cs.txt").read_text(errors="ignore")
    groups = parse_surfaces(text)
    mats = []
    for key, label in MATERIAL_KEYS:
        p = groups.get(key)
        if not p or "penetrationmodifier" not in p:
            print("missing", key)
            continue
        mats.append(
            {
                "id": key.lower(),
                "name": label,
                "penetration_modifier": float(p["penetrationmodifier"]),
                "damage_modifier": float(p.get("damagemodifier", 0.5)),
                "thickness_hint": float(p["thickness"]) if "thickness" in p else None,
            }
        )
    payload = {
        "meta": {
            "dataset": "CS:GO surface / bullet-penetration properties",
            "game": "Counter-Strike: Global Offensive",
            "game_version": "CS:GO (surfaceproperties_cs.txt, last CS:GO-era commit of the SteamTracking mirror)",
            "source_name": "SteamTracking GameTracking-CS2, csgo/scripts/surfaceproperties_cs.txt",
            "source_url": "https://github.com/SteamTracking/GameTracking-CS2/blob/5ed109ff67960ed34f72ca064e82b1a89ca9ba83/csgo/scripts/surfaceproperties_cs.txt",
            "retrieved": "2026-11-28",
            "notes": [
                "Values are read directly from the shipped surface properties file; 'base' inheritance already resolved.",
                "penetration_modifier: how easily a bullet passes through (0.001-1.0, higher = easier).",
                "damage_modifier: fraction of bullet energy kept while passing through the material.",
                "The wallbang lab applies these through a simplified penetration model (see NOTES_game_data.md).",
            ],
        },
        "materials": mats,
    }
    (OUT / "materials.json").write_text(json.dumps(payload, indent=2) + "\n")
    return len(mats)


if __name__ == "__main__":
    n = build_weapons()
    m = build_materials()
    print(f"wrote {n} weapons, {m} materials to {OUT}")

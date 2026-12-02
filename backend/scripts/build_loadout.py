"""Build backend/data/loadout.json from CS:GO's shipped items_game.txt.

Source: SteamTracking/GameTracking-CS2 at commit 5ed109f (pre-CS2, CS:GO era),
path csgo/scripts/items/items_game.txt. Item prefabs inherit attributes from their
parent prefabs (e.g. weapon_ak47_prefab -> rifle -> primary -> ...), so we resolve the
whole chain before reading values.

Run from backend/:  python scripts/build_loadout.py [path/to/items_game.txt]
"""
from __future__ import annotations

import copy
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = Path(sys.argv[1] if len(sys.argv) > 1 else "/home/ubuntu/research/items_game.txt")
OUT = ROOT / "data" / "loadout.json"
SOURCE_URL = (
    "https://github.com/SteamTracking/GameTracking-CS2/blob/"
    "5ed109ff67960ed34f72ca064e82b1a89ca9ba83/csgo/scripts/items/items_game.txt"
)

TOKEN = re.compile(r'"((?:[^"\\]|\\.)*)"|([{}])')


def parse_vdf(text: str) -> dict:
    text = re.sub(r"//[^\n]*", "", text)
    stack: list[dict] = [{}]
    key: str | None = None
    for m in TOKEN.finditer(text):
        s, brace = m.group(1), m.group(2)
        if brace == "{":
            node: dict = {}
            parent = stack[-1]
            if key in parent and isinstance(parent[key], dict):
                node = parent[key]  # merge duplicate blocks
            parent[key] = node
            stack.append(node)
            key = None
        elif brace == "}":
            stack.pop()
            key = None
        elif key is None:
            key = s
        else:
            stack[-1][key] = s
            key = None
    return stack[0]


def resolve(prefabs: dict, name: str, seen=None) -> dict:
    """Merge a prefab with its parents (child wins)."""
    seen = seen or set()
    if name in seen or name not in prefabs:
        return {}
    seen.add(name)
    node = prefabs[name]
    merged: dict = {}
    for parent in (node.get("prefab") or "").split():
        _deep_merge(merged, resolve(prefabs, parent, seen))
    _deep_merge(merged, node)
    return merged


def _deep_merge(dst: dict, src: dict) -> None:
    for k, v in src.items():
        if isinstance(v, dict) and isinstance(dst.get(k), dict):
            _deep_merge(dst[k], v)
        else:
            dst[k] = copy.deepcopy(v)


def num(v, default=None):
    try:
        f = float(v)
        return int(f) if f.is_integer() else round(f, 6)
    except (TypeError, ValueError):
        return default


# DataScope id -> item_class in items_game
WEAPONS = {
    "ak47": "weapon_ak47", "aug": "weapon_aug", "awp": "weapon_awp", "bizon": "weapon_bizon",
    "cz75auto": "weapon_cz75a", "deagle": "weapon_deagle", "elite": "weapon_elite",
    "famas": "weapon_famas", "fiveseven": "weapon_fiveseven", "g3sg1": "weapon_g3sg1",
    "galilar": "weapon_galilar", "glock": "weapon_glock", "m249": "weapon_m249",
    "m4a1s": "weapon_m4a1_silencer", "m4a4": "weapon_m4a1", "mac10": "weapon_mac10",
    "mag7": "weapon_mag7", "mp5sd": "weapon_mp5sd", "mp7": "weapon_mp7", "mp9": "weapon_mp9",
    "negev": "weapon_negev", "nova": "weapon_nova", "p2000": "weapon_hkp2000",
    "p250": "weapon_p250", "p90": "weapon_p90", "r8revolver": "weapon_revolver",
    "sawedoff": "weapon_sawedoff", "scar20": "weapon_scar20", "sg553": "weapon_sg556",
    "ssg08": "weapon_ssg08", "tec9": "weapon_tec9", "ump45": "weapon_ump45",
    "usps": "weapon_usp_silencer", "xm1014": "weapon_xm1014", "taser": "weapon_taser",
    "knife": "weapon_knife",
    "knife_t": "weapon_knife_t",
    "c4": "weapon_c4",
}
GRENADES = {
    "hegrenade": "weapon_hegrenade", "flashbang": "weapon_flashbang",
    "smokegrenade": "weapon_smokegrenade", "molotov": "weapon_molotov",
    "incgrenade": "weapon_incgrenade", "decoy": "weapon_decoy",
}
GEAR = {"kevlar": "item_kevlar", "assaultsuit": "item_assaultsuit", "defuser": "item_defuser"}

# Buy-menu groups as in CS:GO (the game groups heavy = shotguns + machine guns).
MENU = {
    "Pistol": ("secondary", "Pistols"), "SMG": ("primary", "SMGs"),
    "Rifle": ("primary", "Rifles"), "SniperRifle": ("primary", "Rifles"),
    "Shotgun": ("primary", "Heavy"), "Machinegun": ("primary", "Heavy"),
    "Knife": ("melee", "Knife"), "Taser": ("melee", "Gear"), "C4": ("objective", "Objective"),
    "SubMachinegun": ("primary", "SMGs"),
}
# weapon_type overrides where the shipped visuals block reuses another class.
TYPE_OVERRIDE = {"taser": "Taser", "c4": "C4"}


def main() -> None:
    root = parse_vdf(SRC.read_text(encoding="utf-8", errors="replace"))["items_game"]
    prefabs = root["prefabs"]
    by_class: dict[str, dict] = {}
    for item in root["items"].values():
        cls = item.get("name")
        if cls and cls not in by_class and item.get("prefab"):
            by_class[cls] = item

    def full(cls: str) -> dict:
        item = by_class[cls]
        merged: dict = {}
        for p in item["prefab"].split():
            _deep_merge(merged, resolve(prefabs, p))
        _deep_merge(merged, item)
        return merged

    def sides(m: dict) -> list[str]:
        used = m.get("used_by_classes") or {}
        out = []
        if "terrorists" in used:
            out.append("T")
        if "counter-terrorists" in used:
            out.append("CT")
        return out

    weapons = []
    for wid, cls in WEAPONS.items():
        if cls not in by_class:
            print("missing", cls)
            continue
        m = full(cls)
        a = m.get("attributes", {})
        v = m.get("visuals", {})
        wtype = TYPE_OVERRIDE.get(wid, v.get("weapon_type", ""))
        slot, group = MENU.get(wtype, ("primary", wtype))
        weapons.append({
            "id": wid,
            "item_class": cls,
            "weapon_type": wtype,
            "slot": slot,
            "menu_group": group,
            "sides": sides(m),
            "price": num(a.get("in game price"), 0),
            "kill_award": num(a.get("kill award"), 300),
            "clip_size": num(a.get("primary clip size")),
            "reserve_ammo": num(a.get("primary reserve ammo max")),
            "ammo_type": v.get("primary_ammo"),
            "damage": num(a.get("damage")),
            "bullets": num(a.get("bullets"), 1),
            "cycle_time": num(a.get("cycletime")),
            "cycle_time_alt": num(a.get("cycletime alt")),
            "full_auto": a.get("is full auto") == "1",
            "max_player_speed": num(a.get("max player speed")),
            "max_player_speed_alt": num(a.get("max player speed alt")),
            "armor_ratio": num(a.get("armor ratio")),
            "penetration": num(a.get("penetration")),
            "range": num(a.get("range")),
            "range_modifier": num(a.get("range modifier")),
            "headshot_multiplier": num(a.get("headshot multiplier"), 4),
            "tracer_frequency": num(a.get("tracer frequency")),
            "zoom_levels": num(a.get("zoom levels"), 0),
            "zoom_fov_1": num(a.get("zoom fov 1")),
            "zoom_fov_2": num(a.get("zoom fov 2")),
            "has_silencer": a.get("has silencer") == "1",
            "has_burst_mode": a.get("has burst mode") == "1",
            "is_revolver": a.get("is revolver") == "1",
            "recoil_magnitude": num(a.get("recoil magnitude")),
            "recoil_angle_variance": num(a.get("recoil angle variance")),
            "inaccuracy_stand": num(a.get("inaccuracy stand")),
            "inaccuracy_crouch": num(a.get("inaccuracy crouch")),
            "inaccuracy_move": num(a.get("inaccuracy move")),
            "inaccuracy_jump": num(a.get("inaccuracy jump")),
            "inaccuracy_fire": num(a.get("inaccuracy fire")),
            "spread": num(a.get("spread")),
            "spread_alt": num(a.get("spread alt")),
            "inaccuracy_stand_alt": num(a.get("inaccuracy stand alt")),
            "inaccuracy_crouch_alt": num(a.get("inaccuracy crouch alt")),
            "inaccuracy_move_alt": num(a.get("inaccuracy move alt")),
            "inaccuracy_jump_alt": num(a.get("inaccuracy jump alt")),
            "inaccuracy_land": num(a.get("inaccuracy land")),
            "recoil_angle": num(a.get("recoil angle")),
            "recoil_magnitude_variance": num(a.get("recoil magnitude variance")),
            "recoil_seed": num(a.get("recoil seed")),
            "recovery_time_stand": num(a.get("recovery time stand")),
            "recovery_time_crouch": num(a.get("recovery time crouch")),
            "weapon_weight": num(a.get("weapon weight")),
        })

    grenades = []
    for gid, cls in GRENADES.items():
        m = full(cls)
        a = m.get("attributes", {})
        grenades.append({
            "id": gid, "item_class": cls, "sides": sides(m),
            "price": num(a.get("in game price"), 0),
            "kill_award": num(a.get("kill award"), 300),
            "max_player_speed": num(a.get("max player speed")),
            "damage": num(a.get("damage")),
            "slot": "grenade",
        })

    gear = []
    for gid, cls in GEAR.items():
        if cls not in by_class:
            print("missing gear", cls)
            continue
        m = full(cls)
        a = m.get("attributes", {})
        gear.append({"id": gid, "item_class": cls, "sides": sides(m),
                     "price": num(a.get("in game price"), 0), "slot": "equipment"})

    out = {
        "meta": {
            "dataset": "CS:GO loadout attributes (slots, ammo, prices, kill awards)",
            "game": "Counter-Strike: Global Offensive",
            "game_version": "CS:GO final pre-CS2 items_game.txt (GameTracking commit 5ed109f)",
            "source_name": "items_game.txt shipped with CS:GO, mirrored by SteamTracking/GameTracking",
            "source_url": SOURCE_URL,
            "retrieved": "2026-11-28",
            "notes": [
                "Values resolved through the prefab inheritance chain (item -> weapon prefab -> class prefab).",
                "Inventory rules (1 primary, 1 secondary, knife, max 4 grenades incl. 2 flashbangs, 1 of each other, taser, armor, kit) "
                "are CS:GO competitive defaults from game cvars (ammo_grenade_limit_total 4, ammo_grenade_limit_flashbang 2), not from this file.",
                "Grenade max carried: 4 total; flashbang up to 2; molotov (T) / incendiary (CT) are the same fire slot.",
            ],
        },
        "rules": {
            "grenade_limit_total": 4,
            "grenade_limit_flashbang": 2,
            "grenade_limit_default": 1,
            "max_money": 16000,
            "start_money": 800,
            "slots": ["primary", "secondary", "melee", "grenade", "objective", "equipment"],
            "default_loadout": {"T": ["glock", "knife_t"], "CT": ["usps", "knife"]},
            "ct_pistol_choice": ["usps", "p2000"],
        },
        "weapons": weapons,
        "grenades": grenades,
        "gear": gear,
    }
    OUT.write_text(json.dumps(out, indent=2) + "\n")
    print(f"wrote {OUT} weapons={len(weapons)} grenades={len(grenades)} gear={len(gear)}")


if __name__ == "__main__":
    main()

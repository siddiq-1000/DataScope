"""Translate a friendly round state into the model's 103 ordered features.

The model was trained on aggregated per-side round state:
  ct_health  = sum of the HP of living CT players (0-500)
  ct_armor   = sum of the armor points of living CT players (0-500)
  ct_helmets = number of living CT players wearing a helmet
  ct_weapon_* / ct_grenade_* = number of items held by the CT team
Scores are round scores, time_left is seconds, bomb_planted is 0/1.
"""
from __future__ import annotations

import json
from typing import Dict, List

from .config import FEATURE_COLUMNS_PATH

WEAPON_NAMES: Dict[str, str] = {
    "ak47": "AK-47",
    "aug": "AUG",
    "awp": "AWP",
    "bizon": "PP-Bizon",
    "cz75auto": "CZ75-Auto",
    "elite": "Dual Berettas",
    "famas": "FAMAS",
    "g3sg1": "G3SG1",
    "galilar": "Galil AR",
    "glock": "Glock-18",
    "m249": "M249",
    "m4a1s": "M4A1-S",
    "m4a4": "M4A4",
    "mac10": "MAC-10",
    "mag7": "MAG-7",
    "mp5sd": "MP5-SD",
    "mp7": "MP7",
    "mp9": "MP9",
    "negev": "Negev",
    "nova": "Nova",
    "p90": "P90",
    "r8revolver": "R8 Revolver",
    "sawedoff": "Sawed-Off",
    "scar20": "SCAR-20",
    "sg553": "SG 553",
    "ssg08": "SSG 08",
    "ump45": "UMP-45",
    "xm1014": "XM1014",
    "deagle": "Desert Eagle",
    "fiveseven": "Five-SeveN",
    "usps": "USP-S",
    "p250": "P250",
    "p2000": "P2000",
    "tec9": "Tec-9",
}

GRENADE_NAMES: Dict[str, str] = {
    "hegrenade": "HE grenade",
    "flashbang": "Flashbang",
    "smokegrenade": "Smoke grenade",
    "incendiarygrenade": "Incendiary",
    "molotovgrenade": "Molotov",
    "decoygrenade": "Decoy",
}

MAP_NAMES: Dict[str, str] = {
    "de_cache": "Cache",
    "de_dust2": "Dust II",
    "de_inferno": "Inferno",
    "de_mirage": "Mirage",
    "de_nuke": "Nuke",
    "de_overpass": "Overpass",
    "de_train": "Train",
    "de_vertigo": "Vertigo",
}

with open(FEATURE_COLUMNS_PATH) as fh:
    FEATURE_COLUMNS: List[str] = json.load(fh)


def _title(feature: str) -> str:
    if feature == "time_left":
        return "Time left"
    if feature in ("ct_score", "t_score"):
        return f"{("CT" if feature.startswith("ct_") else "T")} round score"
    if feature == "bomb_planted":
        return "Bomb planted"
    if feature in ("ct_health", "t_health"):
        return f"{("CT" if feature.startswith("ct_") else "T")} team HP"
    if feature in ("ct_armor", "t_armor"):
        return f"{("CT" if feature.startswith("ct_") else "T")} team armor"
    if feature in ("ct_money", "t_money"):
        return f"{("CT" if feature.startswith("ct_") else "T")} team money"
    if feature in ("ct_helmets", "t_helmets"):
        return f"{("CT" if feature.startswith("ct_") else "T")} helmets"
    if feature == "ct_defuse_kits":
        return "CT defuse kits"
    if feature in ("ct_players_alive", "t_players_alive"):
        return f"{("CT" if feature.startswith("ct_") else "T")} players alive"
    side = "CT" if feature.startswith("ct_") else "T"
    if "_weapon_" in feature:
        wid = feature.split("_weapon_")[1]
        return f"{side} {WEAPON_NAMES.get(wid, wid.upper())}"
    if "_grenade_" in feature:
        gid = feature.split("_grenade_")[1]
        return f"{side} {GRENADE_NAMES.get(gid, gid)}"
    if feature.startswith("map_"):
        mid = feature[4:]
        return f"Map: {MAP_NAMES.get(mid, mid)}"
    return feature.replace("_", " ")


FEATURE_LABELS: Dict[str, str] = {c: _title(c) for c in FEATURE_COLUMNS}


def build_feature_vector(payload: dict) -> List[float]:
    """Return values in exactly the order of feature_columns.json.

    Unknown/missing columns stay at 0.0 so the order can never drift.
    """
    values = {c: 0.0 for c in FEATURE_COLUMNS}

    values["time_left"] = float(payload.get("time_left", 0))
    values["ct_score"] = float(payload.get("ct_score", 0))
    values["t_score"] = float(payload.get("t_score", 0))
    values["bomb_planted"] = 1.0 if payload.get("bomb_planted") else 0.0

    for side in ("ct", "t"):
        state = payload.get(side) or {}
        alive = int(state.get("players_alive", 5))
        values[f"{side}_players_alive"] = float(alive)
        health = state.get("health")
        values[f"{side}_health"] = float(alive * 100 if health is None else health)
        armor = state.get("armor")
        values[f"{side}_armor"] = float(alive * 100 if armor is None else armor)
        helmets = state.get("helmets")
        values[f"{side}_helmets"] = float(alive if helmets is None else helmets)
        values[f"{side}_money"] = float(state.get("money", 4000))
        if side == "ct":
            values["ct_defuse_kits"] = float(state.get("defuse_kits", 0))
        for wid, count in (state.get("weapons") or {}).items():
            key = f"{side}_weapon_{wid}"
            if key in values:
                values[key] = float(count)
        for gid, count in (state.get("grenades") or {}).items():
            key = f"{side}_grenade_{gid}"
            if key in values:
                values[key] = float(count)

    map_id = payload.get("map")
    key = f"map_{map_id}"
    if key in values:
        values[key] = 1.0

    return [values[c] for c in FEATURE_COLUMNS]

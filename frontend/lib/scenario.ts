import type { RoundState, Side, SideState } from "./types";

export const MAPS = [
  { id: "de_mirage", name: "Mirage", short: "MIR" },
  { id: "de_dust2", name: "Dust II", short: "D2" },
  { id: "de_inferno", name: "Inferno", short: "INF" },
  { id: "de_cache", name: "Cache", short: "CAC" },
  { id: "de_nuke", name: "Nuke", short: "NUK" },
  { id: "de_overpass", name: "Overpass", short: "OVP" },
  { id: "de_train", name: "Train", short: "TRN" },
  { id: "de_vertigo", name: "Vertigo", short: "VRT" },
];

export const WEAPON_IDS = [
  "ak47", "aug", "awp", "bizon", "cz75auto", "deagle", "elite", "famas", "fiveseven",
  "g3sg1", "galilar", "glock", "m249", "m4a1s", "m4a4", "mac10", "mag7", "mp5sd", "mp7",
  "mp9", "negev", "nova", "p2000", "p250", "p90", "r8revolver", "sawedoff", "scar20",
  "sg553", "ssg08", "tec9", "ump45", "usps", "xm1014",
] as const;

export const GRENADE_IDS = [
  "hegrenade", "flashbang", "smokegrenade", "incendiarygrenade", "molotovgrenade", "decoygrenade",
] as const;

export const WEAPON_LABELS: Record<string, string> = {
  ak47: "AK-47", aug: "AUG", awp: "AWP", bizon: "PP-Bizon", cz75auto: "CZ75-Auto",
  deagle: "Desert Eagle", elite: "Dual Berettas", famas: "FAMAS", fiveseven: "Five-SeveN",
  g3sg1: "G3SG1", galilar: "Galil AR", glock: "Glock-18", m249: "M249", m4a1s: "M4A1-S",
  m4a4: "M4A4", mac10: "MAC-10", mag7: "MAG-7", mp5sd: "MP5-SD", mp7: "MP7", mp9: "MP9",
  negev: "Negev", nova: "Nova", p2000: "P2000", p250: "P250", p90: "P90",
  r8revolver: "R8 Revolver", sawedoff: "Sawed-Off", scar20: "SCAR-20", sg553: "SG 553",
  ssg08: "SSG 08", tec9: "Tec-9", ump45: "UMP-45", usps: "USP-S", xm1014: "XM1014",
};

export const GRENADE_LABELS: Record<string, string> = {
  hegrenade: "HE", flashbang: "Flash", smokegrenade: "Smoke", incendiarygrenade: "Inc",
  molotovgrenade: "Molly", decoygrenade: "Decoy",
};

export const WEAPON_SHORT: Record<string, string> = {
  ak47: "AK", aug: "AUG", awp: "AWP", bizon: "BIZ", cz75auto: "CZ", deagle: "DEAG",
  elite: "DUAL", famas: "FAMAS", fiveseven: "5-7", g3sg1: "G3", galilar: "GALIL",
  glock: "GLK", m249: "M249", m4a1s: "M4A1-S", m4a4: "M4A4", mac10: "MAC", mag7: "MAG7",
  mp5sd: "MP5", mp7: "MP7", mp9: "MP9", negev: "NEG", nova: "NOVA", p2000: "P2K",
  p250: "P250", p90: "P90", r8revolver: "R8", sawedoff: "SAW", scar20: "SCAR",
  sg553: "SG", ssg08: "SSG", tec9: "TEC", ump45: "UMP", usps: "USP", xm1014: "XM",
};

export function sideDefaults(side: Side, alive = 5, money = 4000): SideState {
  return {
    players_alive: alive,
    health: alive * 100,
    armor: alive * 100,
    helmets: alive,
    defuse_kits: side === "CT" ? Math.min(2, alive) : 0,
    money,
    weapons: {},
    grenades: {},
  };
}

export const DEFAULT_STATE: RoundState = {
  map: "de_mirage",
  time_left: 38,
  ct_score: 10,
  t_score: 9,
  bomb_planted: true,
  ct: {
    players_alive: 3,
    health: 210,
    armor: 150,
    helmets: 2,
    defuse_kits: 1,
    money: 2400,
    weapons: { m4a4: 1, awp: 1 },
    grenades: { flashbang: 2, smokegrenade: 1 },
  },
  t: {
    players_alive: 4,
    health: 280,
    armor: 180,
    helmets: 3,
    defuse_kits: 0,
    money: 3200,
    weapons: { ak47: 2, awp: 1 },
    grenades: { hegrenade: 1, molotovgrenade: 1 },
  },
};

export function cloneState(state: RoundState): RoundState {
  return JSON.parse(JSON.stringify(state));
}

export function withSide(state: RoundState, side: Side, patch: Partial<SideState>): RoundState {
  const next = cloneState(state);
  next[side === "CT" ? "ct" : "t"] = { ...next[side === "CT" ? "ct" : "t"], ...patch };
  return next;
}

export function clampSide(state: SideState): SideState {
  const alive = Math.max(0, Math.min(5, Math.round(state.players_alive)));
  return {
    ...state,
    players_alive: alive,
    health: Math.max(0, Math.min(alive * 100, Math.round(state.health ?? alive * 100))),
    armor: Math.max(0, Math.min(alive * 100, Math.round(state.armor ?? 0))),
    helmets: Math.max(0, Math.min(alive, Math.round(state.helmets ?? 0))),
    money: Math.max(0, Math.min(16000, Math.round(state.money))),
    weapons: Object.fromEntries(Object.entries(state.weapons).filter(([, n]) => n > 0)),
    grenades: Object.fromEntries(Object.entries(state.grenades).filter(([, n]) => n > 0)),
  };
}

export function totalWeaponValue(side: SideState): number {
  return Object.values(side.weapons).reduce((sum, n) => sum + n, 0);
}

export const SCENARIO_KEY = "datascope:pending-scenario";
export const BASELINE_KEY = "datascope:baseline-scenario";

/**
 * sessionStorage throws a SecurityError in sandboxed iframes and some privacy modes; fall back to
 * an in-memory store (client-side navigation keeps the same JS context, so hand-offs still work).
 */
const memoryStore = new Map<string, string>();
function storage(): Pick<Storage, "getItem" | "setItem" | "removeItem"> {
  try {
    const s = window.sessionStorage;
    const probe = "datascope:probe";
    s.setItem(probe, "1");
    s.removeItem(probe);
    return s;
  } catch {
    return {
      getItem: (k) => memoryStore.get(k) ?? null,
      setItem: (k, v) => void memoryStore.set(k, v),
      removeItem: (k) => void memoryStore.delete(k),
    };
  }
}

export function stashScenario(state: RoundState, baseline?: RoundState) {
  if (typeof window === "undefined") return;
  const s = storage();
  s.setItem(SCENARIO_KEY, JSON.stringify(state));
  if (baseline) s.setItem(BASELINE_KEY, JSON.stringify(baseline));
}

export function takeStashedScenario(): { state: RoundState; baseline: RoundState | null } | null {
  if (typeof window === "undefined") return null;
  const s = storage();
  const raw = s.getItem(SCENARIO_KEY);
  if (!raw) return null;
  s.removeItem(SCENARIO_KEY);
  const baseRaw = s.getItem(BASELINE_KEY);
  s.removeItem(BASELINE_KEY);
  try {
    return { state: JSON.parse(raw) as RoundState, baseline: baseRaw ? (JSON.parse(baseRaw) as RoundState) : null };
  } catch {
    return null;
  }
}

export function mapName(id: string | null): string {
  return MAPS.find((m) => m.id === id)?.name ?? "Unknown";
}

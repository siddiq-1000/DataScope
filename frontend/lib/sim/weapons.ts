/**
 * Weapons, inventory and buy rules for the Simulator, driven entirely by loadout.json
 * (CS:GO items_game.txt). Approximations (flagged in the UI and NOTES_game_data.md):
 *   - recoil pattern: generated from recoil_seed / recoil_magnitude / recoil_angle(_variance);
 *     the shape (climb for ~9 shots, then horizontal sway) imitates CS:GO but is not Valve's table;
 *   - reload times: class-level approximations (items_game has no reload time);
 *   - knife: 40 / 25 follow-up slash, 65 stab, backstab 90 / 180 (community-documented values).
 */
import type { LoadoutFile, LoadoutGrenade, LoadoutWeapon, Side } from "../types";
import { inaccuracyRad, reloadSeconds } from "../ballistics";

export type SlotKey = 1 | 2 | 3 | 4 | 5;

export interface GunState {
  weapon: LoadoutWeapon;
  clip: number;
  reserve: number;
  silencerOn: boolean;
  burstMode: boolean;
}

export interface Inventory {
  primary: GunState | null;
  secondary: GunState | null;
  melee: GunState;
  taser: GunState | null;
  grenades: string[];
  c4: boolean;
  armor: number;
  helmet: boolean;
  defuser: boolean;
}

/** Mulberry32: tiny deterministic PRNG so the same weapon always sprays the same way. */
export function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Recoil kick for shot index n (0-based) in degrees: [pitchUp, yaw]. */
export function recoilKick(w: LoadoutWeapon, n: number): [number, number] {
  const mag = w.recoil_magnitude ?? 0;
  if (mag <= 0) return [0, 0];
  const rand = prng((w.recoil_seed ?? 1) * 131 + n * 7919);
  const magVar = (w.recoil_magnitude_variance ?? 0) * (rand() * 2 - 1);
  const angVar = (w.recoil_angle_variance ?? 0) * (rand() * 2 - 1);
  // Climb phase, then a weaker sway whose direction flips in long chunks (like the AK "S").
  const climb = n < 9 ? 1 : 0.28;
  const pitch = ((mag + magVar) * 0.0125) * climb;
  let yawDeg = Math.sin((((w.recoil_angle ?? 0) + angVar) * Math.PI) / 180) * mag * 0.004;
  if (n >= 9) {
    const dir = Math.floor((n - 9) / 7 + (w.recoil_seed ?? 0) % 2) % 2 === 0 ? -1 : 1;
    yawDeg += dir * mag * 0.011;
  }
  return [pitch, yawDeg];
}

export const KNIFE = {
  slash: 40,
  slashFollow: 25,
  stab: 65,
  backSlash: 90,
  backStab: 180,
  slashRange: 48,
  stabRange: 32,
  slashCycle: 0.5,
  stabCycle: 1.0,
};

export function makeGun(w: LoadoutWeapon): GunState {
  return {
    weapon: w,
    clip: w.clip_size ?? 0,
    reserve: w.reserve_ammo ?? 0,
    silencerOn: w.has_silencer,
    burstMode: false,
  };
}

export function isGun(w: LoadoutWeapon): boolean {
  return w.slot === "primary" || w.slot === "secondary" || w.id === "taser";
}

/** Current cone half-angle in radians from CS:GO's inaccuracy model. */
export function currentInaccuracy(
  w: LoadoutWeapon,
  opts: { scoped: boolean; crouched: boolean; speed: number; maxSpeed: number; airborne: boolean; landing: number; fire: number },
): number {
  const alt = opts.scoped;
  const base = opts.crouched
    ? (alt ? w.inaccuracy_crouch_alt : w.inaccuracy_crouch) ?? w.inaccuracy_crouch ?? 0
    : (alt ? w.inaccuracy_stand_alt : w.inaccuracy_stand) ?? w.inaccuracy_stand ?? 0;
  const move = (alt ? w.inaccuracy_move_alt : w.inaccuracy_move) ?? w.inaccuracy_move ?? 0;
  // Movement penalty ramps from 34 % of max speed (walking is accurate) to 95 %.
  const lo = opts.maxSpeed * 0.34;
  const hi = opts.maxSpeed * 0.95;
  const moveFrac = Math.max(0, Math.min(1, (opts.speed - lo) / Math.max(1, hi - lo)));
  const jump = opts.airborne ? ((alt ? w.inaccuracy_jump_alt : w.inaccuracy_jump) ?? w.inaccuracy_jump ?? 0) : 0;
  const land = (w.inaccuracy_land ?? 0) * opts.landing;
  const spread = (alt ? w.spread_alt : w.spread) ?? w.spread ?? 0;
  return inaccuracyRad(base + move * moveFrac + jump + land + opts.fire + spread);
}

export function reloadTime(w: LoadoutWeapon): number {
  return reloadSeconds(w).seconds;
}

export interface BuyResult {
  ok: boolean;
  reason?: string;
  cost: number;
}

export class Arsenal {
  byId = new Map<string, LoadoutWeapon>();
  grenadeById = new Map<string, LoadoutGrenade>();
  constructor(public data: LoadoutFile) {
    for (const w of data.weapons) this.byId.set(w.id, w);
    for (const g of data.grenades) this.grenadeById.set(g.id, g);
  }

  weapon(id: string): LoadoutWeapon {
    const w = this.byId.get(id);
    if (!w) throw new Error(`Unknown weapon ${id}`);
    return w;
  }

  defaultInventory(side: Side): Inventory {
    const ids = this.data.rules.default_loadout[side];
    const inv: Inventory = {
      primary: null,
      secondary: null,
      melee: makeGun(this.weapon(side === "T" ? "knife_t" : "knife")),
      taser: null,
      grenades: [],
      c4: side === "T",
      armor: 0,
      helmet: false,
      defuser: false,
    };
    for (const id of ids) {
      const w = this.byId.get(id);
      if (w && w.slot === "secondary") inv.secondary = makeGun(w);
    }
    return inv;
  }

  grenadeLimit(inv: Inventory, id: string): string | null {
    const r = this.data.rules;
    if (inv.grenades.length >= r.grenade_limit_total) return `Grenade limit: ${r.grenade_limit_total} total`;
    const count = inv.grenades.filter((g) => g === id).length;
    const cap = id === "flashbang" ? r.grenade_limit_flashbang : r.grenade_limit_default;
    if (count >= cap) return `Limit: ${cap} × ${id}`;
    // Molotov and incendiary share one slot.
    if ((id === "molotov" || id === "incgrenade") && inv.grenades.some((g) => g === "molotov" || g === "incgrenade"))
      return "Limit: 1 fire grenade";
    return null;
  }

  /** Try to buy `id` for `side`. Mutates the inventory when ok. */
  buy(inv: Inventory, side: Side, id: string, money: number): BuyResult {
    const w = this.byId.get(id);
    const g = this.grenadeById.get(id);
    const gear = this.data.gear.find((x) => x.id === id);
    const sides = w?.sides ?? g?.sides ?? gear?.sides ?? [];
    if (!sides.includes(side)) return { ok: false, reason: `${side} cannot buy this`, cost: 0 };
    let cost = w?.price ?? g?.price ?? gear?.price ?? 0;
    if (gear) {
      if (id === "kevlar") {
        if (inv.armor >= 100) return { ok: false, reason: "Already have full kevlar", cost: 0 };
      } else if (id === "assaultsuit") {
        if (inv.armor >= 100 && inv.helmet) return { ok: false, reason: "Already have kevlar + helmet", cost: 0 };
        // With full kevlar you only pay for the helmet (350), as in CS:GO.
        if (inv.armor >= 100) cost = 350;
      } else if (id === "defuser" && inv.defuser) return { ok: false, reason: "Already have a kit", cost: 0 };
    }
    if (g) {
      const lim = this.grenadeLimit(inv, id);
      if (lim) return { ok: false, reason: lim, cost: 0 };
    }
    if (w?.id === "taser" && inv.taser) return { ok: false, reason: "Already carrying a Zeus", cost: 0 };
    if (cost > money) return { ok: false, reason: "Not enough money", cost };
    if (w) {
      if (w.id === "taser") inv.taser = makeGun(w);
      else if (w.slot === "primary") inv.primary = makeGun(w);
      else if (w.slot === "secondary") inv.secondary = makeGun(w);
    } else if (g) {
      inv.grenades.push(id);
    } else if (gear) {
      if (id === "kevlar") inv.armor = 100;
      if (id === "assaultsuit") {
        inv.armor = 100;
        inv.helmet = true;
      }
      if (id === "defuser") inv.defuser = true;
    }
    return { ok: true, cost };
  }
}

/**
 * DataScope ballistics — the single shared module behind the Weapon Lab, Accuracy Lab,
 * Wallbang Lab and the scenario builders.
 *
 * These are SIMPLIFIED APPROXIMATIONS of CS:GO mechanics, not a reimplementation of the
 * engine. The base numbers (damage, armor_ratio, range_modifier, inaccuracy, penetration)
 * come from data/weapons.json; the formulas below are documented approximations.
 */
import type { Hitgroup, LoadoutWeapon, Material, Stance, Weapon } from "./types";

export const UNITS_PER_METER = 39.37;
/** Weapon-script inaccuracy units are treated as 1/16 degree. */
export const INACCURACY_TO_DEG = 1 / 16;
/** CS:GO hitgroup multipliers. */
export const HITGROUP_MULTIPLIER: Record<Hitgroup, number> = {
  head: 4.0,
  chest: 1.0,
  stomach: 1.25,
  arm: 1.0,
  leg: 0.75,
};

export const HITGROUPS: { id: Hitgroup; label: string }[] = [
  { id: "head", label: "Head" },
  { id: "chest", label: "Chest" },
  { id: "stomach", label: "Stomach" },
  { id: "arm", label: "Arms" },
  { id: "leg", label: "Legs" },
];

export const STANCES: { id: Stance; label: string; hint: string }[] = [
  { id: "stand", label: "Standing", hint: "Base accuracy" },
  { id: "crouch", label: "Crouching", hint: "Tighter cone" },
  { id: "move", label: "Moving", hint: "Running penalty" },
  { id: "jump", label: "Jumping", hint: "Worst case" },
];

/** Cone half-angle in degrees for a stance. Jump/land script values are coefficients, so
 *  jumping is modelled as a large multiple of the standing cone (documented simplification). */
export function spreadConeDegrees(weapon: Weapon, stance: Stance): number {
  const stand = weapon.inaccuracy.stand * INACCURACY_TO_DEG;
  switch (stance) {
    case "crouch":
      return weapon.inaccuracy.crouch * INACCURACY_TO_DEG;
    case "move":
      return weapon.inaccuracy.move * INACCURACY_TO_DEG;
    case "jump":
      return Math.min(18, Math.max(6, stand * 20));
    default:
      return stand;
  }
}

/** Damage falloff: range_modifier^(distance_in_units / 500). */
export function rangeFalloff(weapon: Weapon, distanceM: number): number {
  return Math.pow(weapon.range_modifier, (distanceM * UNITS_PER_METER) / 500);
}

export function damagePerShot(
  weapon: Weapon,
  hitgroup: Hitgroup,
  distanceM: number,
  armor: boolean,
  helmet: boolean,
): number {
  let dmg = weapon.base_damage * HITGROUP_MULTIPLIER[hitgroup] * rangeFalloff(weapon, distanceM);
  const armorApplies = armor && (hitgroup !== "head" || helmet);
  if (armorApplies) dmg *= weapon.armor_ratio * 0.5;
  return Math.max(1, Math.floor(dmg));
}

/** Damage per pellet, so shotguns report the whole-pellet burst. */
export function burstDamage(weapon: Weapon, hitgroup: Hitgroup, distanceM: number, armor: boolean, helmet: boolean): number {
  return damagePerShot(weapon, hitgroup, distanceM, armor, helmet) * weapon.pellets;
}

export function shotsToKill(damage: number, hp = 100): number {
  return Math.max(1, Math.ceil(hp / Math.max(1, damage)));
}

export function timeToKillMs(weapon: Weapon, shots: number): number {
  return Math.round((Math.max(1, shots) - 1) * weapon.cycle_time * 1000);
}

export function armorDamage(weapon: Weapon, hitgroup: Hitgroup, distanceM: number): number {
  return Math.round(
    weapon.base_damage * HITGROUP_MULTIPLIER[hitgroup] * rangeFalloff(weapon, distanceM) * 0.5,
  );
}

/* ------------------------------------------------------------------ wallbang */

export interface WallLayer {
  material: Material;
  thicknessCm: number;
}

export interface WallStep {
  index: number;
  material: Material;
  thicknessCm: number;
  damageBefore: number;
  damageAfter: number;
  powerBefore: number;
  powerAfter: number;
  cost: number;
  blocked: boolean;
}

export interface WallbangResult {
  blocked: boolean;
  blockedAt: number | null;
  damageBefore: number;
  damageAfter: number;
  steps: WallStep[];
}

/**
 * Simplified penetration model (stated on the page):
 *   cost per surface = thickness_cm / (8 * penetration_modifier)
 *   a shot passes while the weapon's penetration budget (1-3) covers the cost;
 *   damage is scaled by damage_modifier^(thickness_cm / 6) and by the remaining budget.
 */
export function wallbang(
  weapon: Weapon,
  layers: WallLayer[],
  hitgroup: Hitgroup,
  distanceM: number,
  armor: boolean,
  helmet: boolean,
): WallbangResult {
  const startDamage = damagePerShot(weapon, hitgroup, distanceM, armor, helmet);
  let damage = startDamage;
  let power = weapon.penetration;
  const steps: WallStep[] = [];
  let blockedAt: number | null = null;

  layers.forEach((layer, index) => {
    const { material, thicknessCm } = layer;
    const before = damage;
    const powerBefore = power;
    const step = penetrateLayer(power, weapon.penetration, damage, material, thicknessCm);
    const { cost, passes } = step;
    power = step.power;
    damage = step.damage;
    if (!passes) blockedAt = index;
    steps.push({
      index,
      material,
      thicknessCm,
      damageBefore: Math.floor(before),
      damageAfter: Math.floor(damage),
      powerBefore: Number(powerBefore.toFixed(2)),
      powerAfter: Number(power.toFixed(2)),
      cost: Number(cost.toFixed(2)),
      blocked: !passes,
    });
  });

  return {
    blocked: blockedAt !== null,
    blockedAt,
    damageBefore: startDamage,
    damageAfter: Math.floor(damage),
    steps,
  };
}

/** One surface of the simplified penetration model, shared by the Wallbang Lab and the Simulator. */
export function penetrateLayer(
  power: number,
  maxPower: number,
  damage: number,
  material: Pick<Material, "penetration_modifier" | "damage_modifier">,
  thicknessCm: number,
): { passes: boolean; power: number; damage: number; cost: number } {
  const cost = thicknessCm / (8 * Math.max(0.01, material.penetration_modifier));
  const passes = material.penetration_modifier > 0 && power > cost;
  if (!passes) return { passes, power: 0, damage: 0, cost };
  const left = power - cost;
  const next =
    damage *
    Math.pow(material.damage_modifier, thicknessCm / 6) *
    (0.5 + 0.5 * Math.max(0, left / Math.max(0.01, maxPower)));
  return { passes, power: left, damage: Math.max(0, Math.floor(next)), cost };
}

/* ------------------------------------------------------------------- accuracy */

export interface ShotPoint {
  x: number;
  y: number;
  hit: Hitgroup | null;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Target geometry in cm, aim point at (0,0) on the chest. */
export function hitgroupAt(x: number, y: number): Hitgroup | null {
  if (Math.hypot(x, y - 33) <= 9.5) return "head";
  if (Math.abs(x) <= 20 && y >= -15 && y <= 15) return "chest";
  if (Math.abs(x) <= 16 && y < -15 && y >= -35) return "stomach";
  if (Math.abs(x) > 20 && Math.abs(x) <= 36 && y >= -20 && y <= 15) return "arm";
  if (Math.abs(x) <= 18 && Math.abs(x) >= 2 && y < -35 && y >= -95) return "leg";
  return null;
}

export function simulateShots(
  weapon: Weapon,
  stance: Stance,
  distanceM: number,
  count: number,
  seed = 1337,
): { points: ShotPoint[]; counts: Record<string, number>; accuracy: number; coneDeg: number } {
  const rand = mulberry32(seed);
  const coneRad = (spreadConeDegrees(weapon, stance) * Math.PI) / 180;
  const radiusCm = Math.tan(coneRad) * distanceM * 100;
  const points: ShotPoint[] = [];
  const counts: Record<string, number> = { head: 0, chest: 0, stomach: 0, arm: 0, leg: 0, miss: 0 };

  for (let i = 0; i < count; i += 1) {
    // Uniform sample inside the cone's disk: sqrt(u) gives constant density per area.
    const mag = Math.sqrt(rand());
    const ang = 2 * Math.PI * rand();
    const x = Math.cos(ang) * mag * radiusCm;
    const y = Math.sin(ang) * mag * radiusCm;
    const hit = hitgroupAt(x, y);
    counts[hit ?? "miss"] += 1;
    points.push({ x, y, hit });
  }
  return { points, counts, accuracy: 1 - counts.miss / count, coneDeg: spreadConeDegrees(weapon, stance) };
}


/* ------------------------------------------------------- loadout / simulator */
/*
 * Mechanics for LoadoutWeapon (CS:GO items_game.txt values). Distances here are in Source
 * units (1 unit = 1 inch, 39.37 units = 1 m) because the Simulator world is built in units.
 */

export const HU_PER_M = UNITS_PER_METER;
export const toMeters = (units: number) => units / UNITS_PER_METER;

export function hitgroupMultiplier(weapon: Pick<LoadoutWeapon, "headshot_multiplier">, hitgroup: Hitgroup): number {
  return hitgroup === "head" ? weapon.headshot_multiplier : HITGROUP_MULTIPLIER[hitgroup];
}

export function falloffUnits(weapon: Pick<LoadoutWeapon, "range_modifier">, units: number): number {
  return Math.pow(weapon.range_modifier, Math.max(0, units) / 500);
}

/**
 * CS:GO armor rule: health takes damage * armor_ratio * 0.5; the remainder is absorbed at
 * half rate by armor points. Legs are never armored; the head needs a helmet.
 */
export function applyArmor(
  damage: number,
  armorRatio: number,
  armorPoints: number,
  hitgroup: Hitgroup,
  helmet: boolean,
): { health: number; armor: number } {
  const armored = armorPoints > 0 && hitgroup !== "leg" && (hitgroup !== "head" || helmet);
  if (!armored) return { health: Math.floor(damage), armor: 0 };
  let health = damage * armorRatio * 0.5;
  let armor = (damage - health) * 0.5;
  if (armor > armorPoints) {
    armor = armorPoints;
    health = damage - armor * 2;
  }
  return { health: Math.floor(health), armor: Math.floor(armor) };
}

/** Damage of one bullet/pellet at `units` distance after falloff, hitgroup and armor. */
export function loadoutDamage(
  weapon: LoadoutWeapon,
  hitgroup: Hitgroup,
  units: number,
  armorPoints: number,
  helmet: boolean,
): { raw: number; health: number; armor: number } {
  const raw = weapon.damage * hitgroupMultiplier(weapon, hitgroup) * falloffUnits(weapon, units);
  const { health, armor } = applyArmor(raw, weapon.armor_ratio, armorPoints, hitgroup, helmet);
  return { raw, health, armor };
}

/** Shots needed to kill (armor points are consumed shot by shot). */
export function loadoutShotsToKill(
  weapon: LoadoutWeapon,
  hitgroup: Hitgroup,
  units: number,
  armorPoints: number,
  helmet: boolean,
  hp = 100,
): number {
  let health = hp;
  let armor = armorPoints;
  for (let shot = 1; shot <= 200; shot += 1) {
    const raw = weapon.damage * hitgroupMultiplier(weapon, hitgroup) * falloffUnits(weapon, units) * weapon.bullets;
    const dealt = applyArmor(raw, weapon.armor_ratio, armor, hitgroup, helmet);
    health -= Math.max(1, dealt.health);
    armor = Math.max(0, armor - dealt.armor);
    if (health <= 0) return shot;
  }
  return Infinity;
}

/**
 * Approximate reload durations in seconds. items_game.txt has no reload time (it comes from
 * model animations), so these are class-level approximations and are flagged on the page.
 */
const RELOAD_APPROX: Record<string, number> = {
  Pistol: 2.2,
  SubMachinegun: 2.6,
  Rifle: 2.5,
  SniperRifle: 3.7,
  Machinegun: 5.7,
  Shotgun: 0.5, // per shell, except MAG-7
};
export function reloadSeconds(weapon: LoadoutWeapon): { seconds: number; perShell: boolean } {
  if (weapon.id === "mag7") return { seconds: 2.5, perShell: false };
  const perShell = weapon.weapon_type === "Shotgun";
  return { seconds: RELOAD_APPROX[weapon.weapon_type] ?? 2.5, perShell };
}

export interface MechanicsRow {
  weapon: LoadoutWeapon;
  rpm: number;
  totalAmmo: number;
  magazines: number;
  magDumpSeconds: number;
  damagePerMag: number;
  dpsBody: number;
  armorPenPct: number;
  head: number;
  chest: number;
  stomach: number;
  leg: number;
  stkHead: number;
  stkChest: number;
  ttkChestMs: number;
  oneTapHead: boolean;
  speed: number;
  speedPct: number;
  scopedSpeed: number | null;
}

/** Everything the mechanics tables show, computed from the shipped attributes. */
export function mechanicsRow(weapon: LoadoutWeapon, units: number, armored: boolean, helmet: boolean): MechanicsRow {
  const armor = armored ? 100 : 0;
  const clip = weapon.clip_size ?? 0;
  const reserve = weapon.reserve_ammo ?? 0;
  const per = (hg: Hitgroup) => loadoutDamage(weapon, hg, units, armor, helmet).health * weapon.bullets;
  const stkChest = loadoutShotsToKill(weapon, "chest", units, armor, helmet);
  const stkHead = loadoutShotsToKill(weapon, "head", units, armor, helmet);
  const rawBody = weapon.damage * falloffUnits(weapon, units) * weapon.bullets;
  return {
    weapon,
    rpm: weapon.cycle_time > 0 ? 60 / weapon.cycle_time : 0,
    totalAmmo: clip + reserve,
    magazines: clip > 0 ? 1 + reserve / clip : 0,
    magDumpSeconds: clip > 0 ? (clip - 1) * weapon.cycle_time : 0,
    damagePerMag: Math.round(clip * rawBody),
    dpsBody: weapon.cycle_time > 0 ? Math.round(rawBody / weapon.cycle_time) : 0,
    armorPenPct: Math.round(weapon.armor_ratio * 50 * 10) / 10,
    head: per("head"),
    chest: per("chest"),
    stomach: per("stomach"),
    leg: per("leg"),
    stkHead,
    stkChest,
    ttkChestMs: Number.isFinite(stkChest) ? Math.round((stkChest - 1) * weapon.cycle_time * 1000) : Infinity,
    oneTapHead: stkHead === 1,
    speed: weapon.max_player_speed,
    speedPct: Math.round((weapon.max_player_speed / 250) * 100),
    scopedSpeed: weapon.zoom_levels > 0 ? weapon.max_player_speed_alt : null,
  };
}

/** Inaccuracy (script units) to cone half-angle in radians, same convention as the labs. */
export function inaccuracyRad(value: number | null | undefined): number {
  return (((value ?? 0) * INACCURACY_TO_DEG) * Math.PI) / 180;
}

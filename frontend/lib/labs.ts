import type { RoundState, Weapon } from "./types";
import { WEAPON_LABELS } from "./scenario";

const base = (): RoundState => ({
  map: "de_mirage",
  time_left: 42,
  ct_score: 8,
  t_score: 8,
  bomb_planted: false,
  ct: {
    players_alive: 3,
    health: 300,
    armor: 300,
    helmets: 3,
    defuse_kits: 1,
    money: 3400,
    weapons: { m4a4: 2 },
    grenades: { flashbang: 2, smokegrenade: 1 },
  },
  t: {
    players_alive: 3,
    health: 300,
    armor: 300,
    helmets: 3,
    defuse_kits: 0,
    money: 3400,
    weapons: { ak47: 2 },
    grenades: { flashbang: 1, hegrenade: 1 },
  },
});

/**
 * A lab scenario is a 3v3 mid-round state where the T side holds the tested weapon and
 * the CT side has taken the lab's computed damage. The baseline is the same round with
 * both sides on stock rifles and full HP, so the predictor shows a real delta.
 */
export function weaponScenario(
  weapon: Weapon,
  ctDamage: number,
  opts: { tCount?: number; ctHealth?: number; bomb?: boolean } = {},
) {
  const baseline = base();
  const scenario = base();
  const tCount = opts.tCount ?? 2;
  scenario.t.weapons = { [weapon.id]: tCount };
  const damage = Math.max(0, Math.round(ctDamage));
  // Keep the state self-consistent: every 100 damage removes one CT, and the survivors
  // always keep at least 1 HP so "players_alive" and "health" never contradict each other.
  const kills = Math.min(scenario.ct.players_alive, Math.floor(damage / 100));
  const alive = scenario.ct.players_alive - kills;
  scenario.ct.players_alive = alive;
  scenario.ct.health = alive === 0 ? 0 : Math.max(alive, 300 - damage);
  scenario.ct.armor = Math.min(scenario.ct.armor ?? 0, alive * 100);
  scenario.ct.helmets = Math.min(scenario.ct.helmets ?? 0, alive);
  scenario.bomb_planted = opts.bomb ?? false;
  const summary = `T side holds ${tCount}× ${WEAPON_LABELS[weapon.id] ?? weapon.name}; CT ${alive} alive, team HP ${scenario.ct.health}/${alive * 100} after ${damage} damage.`;
  return { scenario, baseline, summary };
}

export function customScenario(
  scenario: RoundState,
  summary: string,
  baseline: RoundState = base(),
) {
  return { scenario, baseline, summary };
}

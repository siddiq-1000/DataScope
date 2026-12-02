export type Side = "CT" | "T";

export interface SideState {
  players_alive: number;
  health: number | null;
  armor: number | null;
  helmets: number | null;
  defuse_kits: number;
  money: number;
  weapons: Record<string, number>;
  grenades: Record<string, number>;
}

export interface RoundState {
  map: string | null;
  time_left: number;
  ct_score: number;
  t_score: number;
  bomb_planted: boolean;
  ct: SideState;
  t: SideState;
}

export interface Driver {
  feature: string;
  label: string;
  value: number;
  shap_value: number;
  delta_pp: number;
  direction: Side;
  share_pct: number;
}

export interface PredictResponse {
  ct_win_probability: number;
  t_win_probability: number;
  predicted_winner: Side;
  confidence: number;
  top_drivers: Driver[];
  base_value_log_odds: number;
  feature_count: number;
  latency_ms: number;
  model: {
    name: string;
    xgboost_version: string;
    params: Record<string, unknown>;
  };
  warnings: string[];
  input?: RoundState;
}

export interface Weapon {
  id: string;
  name: string;
  category: "rifle" | "pistol" | "smg" | "shotgun" | "sniper" | "machinegun";
  type: string;
  price: number;
  base_damage: number;
  armor_ratio: number;
  armor_penetration_pct: number;
  range_modifier: number;
  range: number;
  penetration: number;
  cycle_time: number;
  rpm: number;
  clip_size: number;
  pellets: number;
  full_auto: boolean;
  spread: number;
  move_speed: number;
  recoil: { magnitude: number; angle: number; angle_variance: number; magnitude_variance: number };
  inaccuracy: {
    stand: number;
    crouch: number;
    move: number;
    jump: number;
    land: number;
    fire: number;
    ladder: number;
  };
  recovery_time: { stand: number; crouch: number };
}

export interface Material {
  id: string;
  name: string;
  penetration_modifier: number;
  damage_modifier: number;
  thickness_hint: number | null;
}

export interface Grenade {
  id: string;
  name: string;
  price: number;
  max_carried: number;
  [key: string]: unknown;
}

export interface GameFile<T> {
  meta: {
    dataset: string;
    game: string;
    game_version: string;
    source_name: string;
    source_url?: string;
    source_urls?: string[];
    retrieved: string;
    notes: string[];
  };
  weapons?: Weapon[];
  materials?: Material[];
  grenades?: Grenade[];
  [key: string]: unknown;
}

export interface Metrics {
  accuracy: number;
  precision: number;
  recall: number;
  f1_score: number;
  roc_auc: number;
  avg_single_predict_proba_latency_ms: number;
}

export interface ModelComparison {
  metrics: Record<"logreg" | "rf" | "xgb", Metrics>;
  labels: Record<string, string>;
  model: Record<string, unknown>;
  note: string;
}

export interface HistoryEntry {
  id: string;
  created_at: string;
  kind: "prediction" | "scenario";
  label: string | null;
  source: string | null;
  request: RoundState | null;
  response: PredictResponse | null;
  ct_prob: number | null;
  t_prob: number | null;
  predicted_winner: Side | null;
  actual_winner: Side | null;
  correct: boolean | null;
  outcome_at: string | null;
}

export interface HistoryStats {
  total: number;
  predictions: number;
  scenarios: number;
  graded: number;
  graded_correct: number;
  graded_accuracy: number | null;
  avg_confidence: number | null;
}

export type Hitgroup = "head" | "chest" | "stomach" | "arm" | "leg";
export type Stance = "stand" | "crouch" | "move" | "jump";

/* ------------------------------------------------------------- loadout / sim */
export type MenuGroup = "Pistols" | "SMGs" | "Rifles" | "Heavy" | "Knife" | "Gear" | "Objective";
export type Slot = "primary" | "secondary" | "melee" | "grenade" | "objective" | "equipment";

/** One weapon resolved from CS:GO's items_game.txt (final pre-CS2 build). */
export interface LoadoutWeapon {
  id: string;
  item_class: string;
  weapon_type: string;
  slot: Slot;
  menu_group: MenuGroup;
  sides: Side[];
  price: number;
  kill_award: number;
  clip_size: number | null;
  reserve_ammo: number | null;
  ammo_type: string | null;
  damage: number;
  bullets: number;
  cycle_time: number;
  cycle_time_alt: number | null;
  full_auto: boolean;
  max_player_speed: number;
  max_player_speed_alt: number | null;
  armor_ratio: number;
  penetration: number;
  range: number;
  range_modifier: number;
  headshot_multiplier: number;
  tracer_frequency: number | null;
  zoom_levels: number;
  zoom_fov_1: number | null;
  zoom_fov_2: number | null;
  has_silencer: boolean;
  has_burst_mode: boolean;
  is_revolver: boolean;
  recoil_magnitude: number | null;
  recoil_angle_variance: number | null;
  inaccuracy_stand: number | null;
  inaccuracy_crouch: number | null;
  inaccuracy_move: number | null;
  inaccuracy_jump: number | null;
  inaccuracy_fire: number | null;
  spread: number | null;
  recovery_time_stand: number | null;
  recovery_time_crouch: number | null;
  weapon_weight: number | null;
  spread_alt: number | null;
  inaccuracy_stand_alt: number | null;
  inaccuracy_crouch_alt: number | null;
  inaccuracy_move_alt: number | null;
  inaccuracy_jump_alt: number | null;
  inaccuracy_land: number | null;
  recoil_angle: number | null;
  recoil_magnitude_variance: number | null;
  recoil_seed: number | null;
}

export interface LoadoutGrenade {
  id: string;
  item_class: string;
  sides: Side[];
  price: number;
  kill_award: number;
  max_player_speed: number;
  damage: number;
  slot: "grenade";
}

export interface LoadoutGear {
  id: string;
  item_class: string;
  sides: Side[];
  price: number;
  slot: "equipment";
}

export interface LoadoutFile {
  meta: GameFile<never>["meta"];
  rules: {
    grenade_limit_total: number;
    grenade_limit_flashbang: number;
    grenade_limit_default: number;
    max_money: number;
    start_money: number;
    slots: Slot[];
    default_loadout: Record<Side, string[]>;
    ct_pistol_choice: string[];
  };
  weapons: LoadoutWeapon[];
  grenades: LoadoutGrenade[];
  gear: LoadoutGear[];
}

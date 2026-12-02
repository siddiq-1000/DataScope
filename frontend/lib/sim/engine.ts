/**
 * DataScope Simulator engine (three.js). Orchestrates the world, the Source-style player body,
 * weapons from loadout.json, bots with hitboxes, bullet penetration, tracers, grenades and the
 * three view modes (first-person, third-person, spectate). React polls `snapshot()` for the HUD.
 */
import * as THREE from "three";
import type { Hitgroup, LoadoutFile, LoadoutWeapon, Material, Side } from "../types";
import { applyArmor, falloffUnits, hitgroupMultiplier, loadoutDamage, loadoutShotsToKill, penetrateLayer, toMeters } from "../ballistics";
import { BOT_SPAWNS, PLAYER_SPAWNS, WORLD_BOXES, buildWorld, rayBox, zoneAt, type SurfaceMaterial, type WorldBox } from "./world";
import { MOVE, PlayerBody, type MoveInput } from "./player";
import { Bot, type ArmorSetting } from "./bots";
import { Effects } from "./effects";
import { GRENADE_LABEL, Grenades, type GrenadeId } from "./grenades";
import { Arsenal, KNIFE, currentInaccuracy, makeGun, recoilKick, reloadTime, type GunState, type Inventory } from "./weapons";

export type ViewMode = "first" | "third" | "spectate";
export type SpecMode = "free" | "follow" | "overhead";
export type TracerMode = "all" | "game" | "off";
export type SpawnKey = keyof typeof PLAYER_SPAWNS;

export const AIM_MAGS = [1, 2, 4, 6];

export interface EngineSettings {
  sensitivity: number;
  fov: number;
  botsMove: boolean;
  botArmor: ArmorSetting;
  tracerMode: TracerMode;
  tracerPersist: boolean;
  showHitboxes: boolean;
  infiniteAmmo: boolean;
  unlimitedMoney: boolean;
  grenadePreview: boolean;
  recoilCrosshair: boolean;
  /** Mouse 2 opens the training aim scope on guns that have no Mouse 2 function in CS:GO. */
  aimScopeRightClick: boolean;
}

export const DEFAULT_SETTINGS: EngineSettings = {
  sensitivity: 2,
  fov: 90,
  aimScopeRightClick: true,
  botsMove: true,
  botArmor: "helmet",
  tracerMode: "all",
  tracerPersist: false,
  showHitboxes: false,
  infiniteAmmo: false,
  unlimitedMoney: true,
  grenadePreview: true,
  recoilCrosshair: true,
};

export interface HitLogEntry {
  id: number;
  weapon: string;
  target: string;
  hitgroup: Hitgroup | "-";
  damage: number;
  armorDamage: number;
  distanceU: number;
  walls: string[];
  killed: boolean;
  hpLeft: number;
  note?: string;
}

export interface AimIntel {
  kind: "bot" | "surface" | "sky";
  distanceU: number | null;
  zone: string;
  hitgroup?: Hitgroup;
  botName?: string;
  botHp?: number;
  material?: SurfaceMaterial;
  surfaceLabel?: string;
  thicknessU?: number;
  penetrable?: boolean;
  throughPct?: number;
  jump?: { height: number; verdict: string };
  predicted: { hitgroup: Hitgroup; damage: number; stk: number }[];
  inRange: boolean;
}

export interface SprayPoint {
  x: number; // yaw offset in degrees (right +)
  y: number; // pitch offset in degrees (up +)
  hit: boolean;
  head: boolean;
}

export type HeldKind = "gun" | "knife" | "grenade" | "c4";

export interface Snapshot {
  /** True while the game is being played (pointer lock or free-mouse fallback). */
  locked: boolean;
  /** Pointer lock was refused (e.g. inside an embedded preview); aim with the free mouse / arrow keys. */
  freeMouse: boolean;
  viewMode: ViewMode;
  specMode: SpecMode;
  specTarget: string;
  side: Side;
  money: number;
  armor: number;
  helmet: boolean;
  defuser: boolean;
  held: HeldKind;
  weaponId: string;
  clip: number | null;
  reserve: number | null;
  reloading: number | null; // 0..1 progress
  zoom: number;
  scopeOverlay: "none" | "sniper" | "dot" | "aim";
  /** Training aim scope magnification (0 = off, else 2 / 4 / 6 ×). */
  aimZoom: number;
  silencer: boolean | null;
  burst: boolean | null;
  slots: { key: number; label: string; ids: string[]; active: boolean }[];
  grenades: string[];
  speed: number;
  maxSpeed: number;
  onGround: boolean;
  ducked: boolean;
  walking: boolean;
  lastJumpHeight: number;
  pos: [number, number, number];
  zone: string;
  inaccuracyDeg: number;
  spreadPx: number;
  recoilDot: { x: number; y: number } | null;
  punch: [number, number];
  fps: number;
  aim: AimIntel | null;
  hitlog: HitLogEntry[];
  feed: { id: number; text: string; tone: "kill" | "info" | "warn" }[];
  stats: { shots: number; hits: number; headshots: number; kills: number; damage: number };
  spray: SprayPoint[];
  flash: number;
  plant: { progress: number | null; bombTimer: number | null };
}

const SURFACE_TO_MATERIAL: Record<SurfaceMaterial, string> = {
  floor: "concrete",
  concrete: "concrete",
  brick: "brick",
  wood: "wood",
  metal: "metal",
  sheetrock: "sheetrock",
  cardboard: "cardboard",
  glass: "glass",
};

const BOMB_SITES = [
  { name: "A", x: 900, z: -1150, w: 360, d: 300 },
  { name: "B", x: -900, z: -1150, w: 360, d: 300 },
];

function vfovFrom43(hfovDeg: number): number {
  const h = (hfovDeg * Math.PI) / 180;
  return (2 * Math.atan(Math.tan(h / 2) * 0.75) * 180) / Math.PI;
}

function dirFromAngles(yaw: number, pitch: number, out = new THREE.Vector3()): THREE.Vector3 {
  return out.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
}

function faceNormal(box: WorldBox, p: THREE.Vector3): THREE.Vector3 {
  const d = [
    [Math.abs(p.x - box.min.x), new THREE.Vector3(-1, 0, 0)],
    [Math.abs(p.x - box.max.x), new THREE.Vector3(1, 0, 0)],
    [Math.abs(p.y - box.min.y), new THREE.Vector3(0, -1, 0)],
    [Math.abs(p.y - box.max.y), new THREE.Vector3(0, 1, 0)],
    [Math.abs(p.z - box.min.z), new THREE.Vector3(0, 0, -1)],
    [Math.abs(p.z - box.max.z), new THREE.Vector3(0, 0, 1)],
  ] as [number, THREE.Vector3][];
  d.sort((a, b) => a[0] - b[0]);
  return d[0][1];
}

export class SimEngine {
  settings: EngineSettings = { ...DEFAULT_SETTINGS };
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private vmScene = new THREE.Scene();
  private vmCamera = new THREE.PerspectiveCamera(68, 1, 0.1, 200);
  private viewmodel = new THREE.Group();
  private vmKick = 0;
  private arsenal: Arsenal;
  private materials = new Map<string, Material>();
  private body = new PlayerBody(WORLD_BOXES);
  private playerModel: Bot;
  private bots: Bot[] = [];
  private botParts: THREE.Mesh[] = [];
  private effects = new Effects();
  private grenades: Grenades;
  private raycaster = new THREE.Raycaster();
  private clock = new THREE.Clock();
  private raf = 0;
  private acc = 0;
  private now = 0;
  private keys = new Set<string>();
  private mouse = { left: false, right: false, leftEdge: false, rightEdge: false };
  private yaw = 0;
  private pitch = 0;
  private punch = new THREE.Vector2(); // x = pitch (deg, up +), y = yaw (deg)
  private recoilIndex = 0;
  private fireInacc = 0;
  private lastShot = -10;
  private nextAttack = 0;
  private triggerReleased = true;
  private burstLeft = 0;
  private revolverPrime: number | null = null;
  private zoom = 0;
  /** Training aim scope (not in CS:GO): index into AIM_MAGS, view only, accuracy unchanged. */
  private aimZoom = 0;
  private rezoomAt: number | null = null;
  private reloadEnd: number | null = null;
  private reloadStart = 0;
  private silencerBusyUntil = 0;
  private inv: Inventory;
  private side: Side = "T";
  private money = 16000;
  private held: "primary" | "secondary" | "melee" | "taser" | "grenade" | "c4" = "secondary";
  private lastHeld: typeof this.held = "melee";
  private grenadeIndex = 0;
  private grenadeArmed = false;
  private viewMode: ViewMode = "first";
  private specMode: SpecMode = "free";
  private specPos = new THREE.Vector3();
  private specYaw = 0;
  private specPitch = 0;
  private specTarget = 0;
  /** Playing state: input is captured only while true. */
  private playing = false;
  /** Real pointer lock is active. */
  private locked = false;
  /** Fallback when the browser refuses pointer lock: aim with relative mouse moves over the canvas. */
  private freeMouse = false;
  private cursor: { x: number; y: number } | null = null;
  private lockTimer: ReturnType<typeof setTimeout> | undefined;
  private hitlog: HitLogEntry[] = [];
  private feed: Snapshot["feed"] = [];
  private logId = 1;
  private stats = { shots: 0, hits: 0, headshots: 0, kills: 0, damage: 0 };
  private spray: SprayPoint[] = [];
  private sprayAnchor: { yaw: number; pitch: number } | null = null;
  private flashUntil = 0;
  private flashDuration = 1;
  private aim: AimIntel | null = null;
  private aimAt = 0;
  private fps = 0;
  private fpsFrames = 0;
  private fpsAt = 0;
  private plantStart: number | null = null;
  private bomb: { pos: THREE.Vector3; at: number; mesh: THREE.Mesh } | null = null;
  private tracerCount = 0;
  private landingUntil = 0;
  onRequestBuy?: () => void;
  onLockChange?: (locked: boolean) => void;

  constructor(private host: HTMLElement, loadout: LoadoutFile, materials: Material[]) {
    this.arsenal = new Arsenal(loadout);
    for (const m of materials) this.materials.set(m.id, m);
    this.inv = this.arsenal.defaultInventory(this.side);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.autoClear = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.tabIndex = 0;

    this.camera = new THREE.PerspectiveCamera(vfovFrom43(90), 1, 1, 14000);
    this.camera.rotation.order = "YXZ";
    this.setupScene();

    this.grenades = new Grenades(WORLD_BOXES, this.effects);
    this.scene.add(this.effects.group, this.grenades.group);

    this.playerModel = new Bot({ id: "you", pos: [0, 0, 0], zone: "", behavior: "static", yaw: 0 }, this.side);
    this.playerModel.parts.forEach((p) => (p.raycast = () => undefined));
    this.scene.add(this.playerModel.group);
    this.spawnBots();

    this.vmScene.add(new THREE.AmbientLight("#ffffff", 1.6));
    const vmLight = new THREE.DirectionalLight("#ffffff", 1.4);
    vmLight.position.set(1, 2, 1);
    this.vmScene.add(vmLight, this.viewmodel);
    this.buildViewmodel();

    this.teleport("T");
    this.bindInput();
    this.resize();
    window.addEventListener("resize", this.resize);
    this.clock.start();
    this.loop();
  }

  /* ---------------------------------------------------------------- setup */
  private setupScene() {
    const sky = document.createElement("canvas");
    sky.width = 16;
    sky.height = 256;
    const g = sky.getContext("2d")!;
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, "#5d87b8");
    grad.addColorStop(0.5, "#a9c3dd");
    grad.addColorStop(0.56, "#cdd6dc");
    grad.addColorStop(1, "#6b6f73");
    g.fillStyle = grad;
    g.fillRect(0, 0, 16, 256);
    const tex = new THREE.CanvasTexture(sky);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    this.scene.background = tex;
    this.scene.fog = new THREE.Fog("#b8c6d3", 2600, 9000);
    this.scene.add(new THREE.HemisphereLight("#dbe7f5", "#5b5146", 1.3));
    const sun = new THREE.DirectionalLight("#fff1d6", 2.2);
    sun.position.set(900, 1800, 700);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const s = sun.shadow.camera as THREE.OrthographicCamera;
    s.left = -1800;
    s.right = 1800;
    s.top = 1600;
    s.bottom = -1600;
    s.near = 100;
    s.far = 5000;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun, sun.target);
    const world = buildWorld();
    this.scene.add(world.group);
  }

  private spawnBots() {
    for (const b of this.bots) this.scene.remove(b.group);
    const botSide: Side = this.side === "T" ? "CT" : "T";
    this.bots = BOT_SPAWNS.map((s) => new Bot(s, botSide));
    this.botParts = [];
    for (const b of this.bots) {
      b.reset(this.settings.botArmor);
      b.showHitboxes(this.settings.showHitboxes);
      this.scene.add(b.group);
      this.botParts.push(...b.parts);
    }
  }

  private buildViewmodel() {
    this.viewmodel.clear();
    const w = this.heldWeapon();
    const dark = new THREE.MeshStandardMaterial({ color: "#23272e", roughness: 0.6, metalness: 0.4 });
    const accent = new THREE.MeshStandardMaterial({ color: this.side === "T" ? "#8a6a3d" : "#3e5f8a", roughness: 0.7 });
    const add = (size: [number, number, number], pos: [number, number, number], mat: THREE.Material = dark) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
      m.position.set(...pos);
      this.viewmodel.add(m);
      return m;
    };
    const kind = this.heldKind();
    if (kind === "knife") {
      add([0.6, 1.2, 5], [0, 0, -2], new THREE.MeshStandardMaterial({ color: "#c8ccd2", metalness: 0.9, roughness: 0.2 }));
      add([0.9, 1.4, 3], [0, -0.2, 1.8], accent);
    } else if (kind === "grenade") {
      const s = new THREE.Mesh(new THREE.SphereGeometry(1.4, 16, 12), new THREE.MeshStandardMaterial({ color: "#4b5a3a" }));
      this.viewmodel.add(s);
    } else if (kind === "c4") {
      add([4, 1.6, 3], [0, 0, -1], new THREE.MeshStandardMaterial({ color: "#6b5b3a" }));
      add([2, 0.3, 1.4], [0, 0.9, -1], new THREE.MeshStandardMaterial({ color: "#22c55e", emissive: "#16a34a" }));
    } else if (w) {
      const type = w.weapon_type;
      const long = type === "Rifle" || type === "SniperRifle" || type === "Machinegun" || type === "Shotgun";
      const len = long ? 13 : type === "SubMachinegun" ? 9 : 5;
      add([1.4, 1.8, len], [0, 0, -len / 2]);
      add([0.5, 0.5, long ? 5 : 2], [0, 0.3, -len - (long ? 2.5 : 1)]);
      add([1, 2.4, 1.4], [0, -1.8, long ? -3 : -0.5], accent);
      if (long) add([1.2, 1.6, 4], [0, -0.3, 2], accent);
      if (type === "SniperRifle" || w.zoom_levels > 0) {
        const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 5, 12), dark);
        scope.rotation.x = Math.PI / 2;
        scope.position.set(0, 1.5, -len / 2);
        this.viewmodel.add(scope);
      }
      const gun = this.heldGun();
      if (gun?.weapon.has_silencer && gun.silencerOn) {
        const sup = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 4, 10), dark);
        sup.rotation.x = Math.PI / 2;
        sup.position.set(0, 0.3, -len - (long ? 6 : 3));
        this.viewmodel.add(sup);
      }
    }
    this.viewmodel.scale.setScalar(kind === "grenade" ? 0.45 : 0.46);
    this.viewmodel.position.set(7, -6.2, -18);
    this.viewmodel.rotation.set(0, 0.04, 0);
  }

  /* ------------------------------------------------------------- inventory */
  private heldGun(): GunState | null {
    if (this.held === "primary") return this.inv.primary;
    if (this.held === "secondary") return this.inv.secondary;
    if (this.held === "taser") return this.inv.taser;
    if (this.held === "melee") return this.inv.melee;
    return null;
  }

  private heldWeapon(): LoadoutWeapon | null {
    return this.heldGun()?.weapon ?? null;
  }

  private heldKind(): HeldKind {
    if (this.held === "melee") return "knife";
    if (this.held === "grenade") return "grenade";
    if (this.held === "c4") return "c4";
    return "gun";
  }

  private maxSpeed(): number {
    const w = this.heldWeapon();
    if (this.held === "grenade") return 245;
    if (this.held === "c4") return 250;
    if (!w) return 250;
    if (this.zoom > 0 && w.max_player_speed_alt) return w.max_player_speed_alt;
    return w.max_player_speed;
  }

  private select(slot: typeof this.held) {
    if (slot === "primary" && !this.inv.primary) return;
    if (slot === "secondary" && !this.inv.secondary) return;
    if (slot === "taser" && !this.inv.taser) return;
    if (slot === "grenade" && this.inv.grenades.length === 0) return;
    if (slot === "c4" && !this.inv.c4) return;
    if (slot !== this.held) this.lastHeld = this.held;
    this.held = slot;
    this.zoom = 0;
    this.aimZoom = 0;
    this.rezoomAt = null;
    this.reloadEnd = null;
    this.burstLeft = 0;
    this.revolverPrime = null;
    this.grenadeArmed = false;
    this.grenades.hidePreview();
    this.plantStart = null;
    // Deploy time (approximate 1 s for guns, 0.5 s otherwise).
    this.nextAttack = Math.max(this.nextAttack, this.now + (this.heldKind() === "gun" ? 0.6 : 0.4));
    this.buildViewmodel();
  }

  private pressSlot(n: number) {
    if (n === 1) this.select("primary");
    else if (n === 2) this.select("secondary");
    else if (n === 3) this.select(this.held === "melee" && this.inv.taser ? "taser" : "melee");
    else if (n === 4) {
      if (this.held === "grenade") this.grenadeIndex = (this.grenadeIndex + 1) % Math.max(1, this.inv.grenades.length);
      this.select("grenade");
      this.buildViewmodel();
    } else if (n === 5) this.select("c4");
  }

  buy(id: string): { ok: boolean; reason?: string } {
    const before = this.inv.primary?.weapon.id;
    const res = this.arsenal.buy(this.inv, this.side, id, this.settings.unlimitedMoney ? Infinity : this.money);
    if (!res.ok) return res;
    if (!this.settings.unlimitedMoney) this.money -= res.cost;
    const w = this.arsenal.byId.get(id);
    if (w?.id === "taser") this.select("taser");
    else if (w?.slot === "primary") this.select("primary");
    else if (w?.slot === "secondary") this.select("secondary");
    if (before && w?.slot === "primary" && before !== id) this.pushFeed(`Dropped ${before} for ${id}`, "info");
    this.buildViewmodel();
    return { ok: true };
  }

  sell(slot: "primary" | "secondary" | "grenades") {
    if (slot === "primary") this.inv.primary = null;
    if (slot === "secondary") this.inv.secondary = null;
    if (slot === "grenades") this.inv.grenades = [];
    if (this.held === "primary" && !this.inv.primary) this.select("secondary");
    if (this.held === "grenade" && this.inv.grenades.length === 0) this.select("melee");
  }

  setSide(side: Side) {
    if (side === this.side) return;
    this.side = side;
    this.inv = this.arsenal.defaultInventory(side);
    this.money = this.arsenal.data.rules.start_money;
    this.held = "secondary";
    this.playerModel.group.removeFromParent();
    this.playerModel = new Bot({ id: "you", pos: [0, 0, 0], zone: "", behavior: "static", yaw: 0 }, side);
    this.playerModel.parts.forEach((p) => (p.raycast = () => undefined));
    this.scene.add(this.playerModel.group);
    this.spawnBots();
    this.teleport(side);
    this.buildViewmodel();
  }

  resetMoney() {
    this.money = this.arsenal.data.rules.max_money;
  }

  loadoutFor(): { side: Side; money: number; inv: Inventory } {
    return { side: this.side, money: this.settings.unlimitedMoney ? Infinity : this.money, inv: this.inv };
  }

  /* ------------------------------------------------------------- controls */
  teleport(key: SpawnKey) {
    const s = PLAYER_SPAWNS[key];
    this.body.teleport(s.pos.clone().setY(s.pos.y + 1));
    this.yaw = s.yaw;
    this.pitch = 0;
    this.specPos.copy(s.pos).setY(200);
    this.specYaw = s.yaw;
  }

  setViewMode(mode: ViewMode) {
    this.viewMode = mode;
    if (mode === "spectate" && this.specMode === "free") {
      this.specPos.copy(this.body.pos).setY(this.body.pos.y + 120);
      this.specYaw = this.yaw;
      this.specPitch = this.pitch;
    }
    this.zoom = 0;
  }

  setSpecMode(mode: SpecMode) {
    this.viewMode = "spectate";
    this.specMode = mode;
  }

  cycleSpecTarget(step = 1) {
    const n = this.bots.length + 1;
    this.specTarget = (this.specTarget + step + n) % n;
    if (this.viewMode === "spectate" && this.specMode === "free") this.specMode = "follow";
  }

  updateSettings(patch: Partial<EngineSettings>) {
    const prev = this.settings;
    this.settings = { ...prev, ...patch };
    if (patch.showHitboxes !== undefined && patch.showHitboxes !== prev.showHitboxes)
      this.bots.forEach((b) => b.showHitboxes(this.settings.showHitboxes));
    if (patch.botArmor && patch.botArmor !== prev.botArmor) this.bots.forEach((b) => b.alive && b.setArmor(this.settings.botArmor));
    if (patch.tracerPersist !== undefined) this.effects.setPersist(this.settings.tracerPersist);
    if (patch.unlimitedMoney === false && prev.unlimitedMoney) this.money = this.arsenal.data.rules.start_money;
  }

  clearMarks() {
    this.effects.clear();
    this.grenades.clear();
    this.spray = [];
  }

  resetStats() {
    this.stats = { shots: 0, hits: 0, headshots: 0, kills: 0, damage: 0 };
    this.hitlog = [];
    this.spray = [];
  }

  /** Start playing. Tries pointer lock; if the browser or an embedding frame refuses it, keep playing in free-mouse mode. */
  play() {
    this.playing = true;
    this.onLockChange?.(true);
    this.requestLock();
    clearTimeout(this.lockTimer);
    this.lockTimer = setTimeout(() => {
      if (this.playing && !this.locked) this.enterFreeMouse();
    }, 400);
    this.renderer.domElement.style.cursor = "none";
  }

  /** Stop capturing input (Esc, clicking outside, opening menus). */
  pause() {
    clearTimeout(this.lockTimer);
    this.playing = false;
    this.freeMouse = false;
    this.cursor = null;
    this.keys.clear();
    this.mouse.left = this.mouse.right = false;
    this.renderer.domElement.style.cursor = "";
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock?.();
    this.onLockChange?.(false);
  }

  get isPlaying() {
    return this.playing;
  }

  /** Set once the browser refused pointer lock; don't keep re-requesting (avoids console spam). */
  private lockRefused = false;

  requestLock() {
    const el = this.renderer.domElement;
    if (this.lockRefused) {
      this.enterFreeMouse();
      return;
    }
    try {
      const p = el.requestPointerLock?.() as unknown;
      if (p && typeof (p as Promise<void>).catch === "function") (p as Promise<void>).catch(() => this.enterFreeMouse());
    } catch {
      this.enterFreeMouse();
    }
  }

  private enterFreeMouse() {
    if (!this.playing || this.locked) return;
    this.lockRefused = true;
    this.freeMouse = true;
  }

  /**
   * Scope to aim. Guns with a real CS:GO scope (AWP, SSG 08, AUG, SG 553, autos) cycle their real
   * zoom levels; every other gun gets a training aim scope (2× → 4× → 6× → off) that only narrows
   * the view: CS:GO has no aim-down-sights, so accuracy and movement speed are unchanged.
   */
  toggleScope() {
    const w = this.heldWeapon();
    if (this.heldKind() !== "gun" || !w || w.id === "taser" || this.reloadEnd !== null) return;
    if (this.viewMode === "spectate") return;
    if (w.zoom_levels > 0) {
      this.zoom = (this.zoom + 1) % (w.zoom_levels + 1);
      this.rezoomAt = null;
    } else this.cycleAimScope();
  }

  private cycleAimScope() {
    const w = this.heldWeapon();
    if (this.heldKind() !== "gun" || !w || w.id === "taser" || this.reloadEnd !== null) return;
    this.aimZoom = (this.aimZoom + 1) % AIM_MAGS.length;
  }

  /** Give any gun for free (practice), ignoring money and side, and switch to it. */
  equip(id: string): boolean {
    const w = this.arsenal.byId.get(id);
    if (!w) return false;
    if (w.id === "taser") {
      this.inv.taser = makeGun(w);
      this.select("taser");
    } else if (w.slot === "primary") {
      this.inv.primary = makeGun(w);
      this.select("primary");
    } else if (w.slot === "secondary") {
      this.inv.secondary = makeGun(w);
      this.select("secondary");
    } else return false;
    this.buildViewmodel();
    this.pushFeed(`Equipped ${w.id} (practice, free)`, "info");
    return true;
  }

  private bindInput() {
    const el = this.renderer.domElement;
    el.addEventListener("click", this.onClick);
    document.addEventListener("pointerlockchange", this.onLock);
    document.addEventListener("pointerlockerror", this.onLockError);
    document.addEventListener("mousemove", this.onMouseMove);
    el.addEventListener("mousedown", this.onMouseDown);
    el.addEventListener("mouseleave", this.onMouseLeave);
    document.addEventListener("mousedown", this.onDocMouseDown, true);
    document.addEventListener("mouseup", this.onMouseUp);
    el.addEventListener("contextmenu", this.prevent);
    document.addEventListener("keydown", this.onKeyDown);
    document.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    el.addEventListener("wheel", this.onWheel, { passive: false });
  }

  private prevent = (e: Event) => e.preventDefault();
  private onClick = () => {
    if (!this.playing) this.play();
  };
  private onBlur = () => {
    if (this.playing && this.freeMouse) this.pause();
  };
  private onLockError = () => this.enterFreeMouse();
  private onLock = () => {
    this.locked = document.pointerLockElement === this.renderer.domElement;
    if (this.locked) {
      this.freeMouse = false;
      clearTimeout(this.lockTimer);
    } else if (this.playing && !this.freeMouse) {
      // Esc released the lock -> pause.
      this.pause();
    }
  };
  /** Clicking anywhere outside the game (sidebar, tabs, menus) stops capturing input. */
  private onDocMouseDown = (e: MouseEvent) => {
    if (!this.playing || this.locked) return;
    if (!this.host.contains(e.target as Node)) this.pause();
  };
  private onMouseLeave = () => {
    this.cursor = null;
  };
  private onMouseMove = (e: MouseEvent) => {
    if (!this.playing) return;
    if (!this.locked) {
      if (!this.freeMouse || e.target !== this.renderer.domElement) return;
      const r = this.renderer.domElement.getBoundingClientRect();
      this.cursor = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
    }
    this.look(e.movementX, e.movementY);
  };
  private look(mx: number, my: number) {
    const zoomFov = this.currentHFov();
    const scale = (this.settings.sensitivity * 0.022 * Math.PI) / 180 * (zoomFov / this.settings.fov);
    const dx = mx * scale;
    const dy = my * scale;
    if (this.viewMode === "spectate") {
      this.specYaw -= dx;
      this.specPitch = Math.max(-1.55, Math.min(1.55, this.specPitch - dy));
    } else {
      this.yaw -= dx;
      this.pitch = Math.max(-1.55, Math.min(1.55, this.pitch - dy));
    }
  }
  /** Arrow keys always turn; in free-mouse mode the cursor near an edge keeps turning. */
  private turnInput(dt: number) {
    if (!this.playing) return;
    const k = this.keys;
    let yawRate = (k.has("ArrowLeft") ? 1 : 0) - (k.has("ArrowRight") ? 1 : 0);
    let pitchRate = (k.has("ArrowUp") ? 1 : 0) - (k.has("ArrowDown") ? 1 : 0);
    if (this.freeMouse && this.cursor) {
      const edge = 0.08;
      const { x, y } = this.cursor;
      if (x < edge) yawRate += (edge - x) / edge;
      if (x > 1 - edge) yawRate -= (x - (1 - edge)) / edge;
      if (y < edge) pitchRate += ((edge - y) / edge) * 0.6;
      if (y > 1 - edge) pitchRate -= ((y - (1 - edge)) / edge) * 0.6;
    }
    if (!yawRate && !pitchRate) return;
    const speed = 2.4 * (this.currentHFov() / this.settings.fov);
    if (this.viewMode === "spectate") {
      this.specYaw += yawRate * speed * dt;
      this.specPitch = Math.max(-1.55, Math.min(1.55, this.specPitch + pitchRate * speed * dt));
    } else {
      this.yaw += yawRate * speed * dt;
      this.pitch = Math.max(-1.55, Math.min(1.55, this.pitch + pitchRate * speed * dt));
    }
  }
  private onMouseDown = (e: MouseEvent) => {
    if (!this.playing) return;
    if (e.button === 0) {
      this.mouse.left = true;
      this.mouse.leftEdge = true;
    }
    if (e.button === 2) {
      this.mouse.right = true;
      this.mouse.rightEdge = true;
    }
  };
  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) this.mouse.left = false;
    if (e.button === 2) this.mouse.right = false;
  };
  private onWheel = (e: WheelEvent) => {
    if (!this.playing) return;
    e.preventDefault();
    if (this.viewMode === "spectate" && this.specMode !== "free") {
      this.specDistance = Math.max(60, Math.min(3000, this.specDistance * (e.deltaY > 0 ? 1.12 : 0.89)));
    }
  };
  private specDistance = 160;
  private onKeyDown = (e: KeyboardEvent) => {
    if (!this.playing) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    const k = e.code;
    if (["Space", "Tab", "ControlLeft", "KeyB", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(k)) e.preventDefault();
    if (k === "Escape") {
      this.pause();
      return;
    }
    if (e.repeat) return;
    this.keys.add(k);
    if (k.startsWith("Digit")) this.pressSlot(Number(k.slice(5)));
    if (k === "KeyQ") this.select(this.lastHeld);
    if (k === "KeyR") this.startReload();
    if (k === "KeyZ") this.toggleScope();
    if (k === "KeyV") this.setViewMode(this.viewMode === "first" ? "third" : this.viewMode === "third" ? "spectate" : "first");
    if (k === "Tab") this.cycleSpecTarget(e.shiftKey ? -1 : 1);
    if (k === "KeyH") this.updateSettings({ showHitboxes: !this.settings.showHitboxes });
    if (k === "KeyX") this.clearMarks();
    if (k === "KeyG") this.dropHeld();
    if (k === "KeyB") {
      this.pause();
      this.onRequestBuy?.();
    }
  };
  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private dropHeld() {
    if (this.held === "primary") {
      this.inv.primary = null;
      this.select(this.inv.secondary ? "secondary" : "melee");
    } else if (this.held === "secondary") {
      this.inv.secondary = null;
      this.select(this.inv.primary ? "primary" : "melee");
    }
  }

  private currentHFov(): number {
    const w = this.heldWeapon();
    if (this.viewMode !== "spectate" && w && this.zoom > 0) {
      const f = this.zoom === 1 ? w.zoom_fov_1 : w.zoom_fov_2;
      if (f && f < 90) return f;
    }
    if (this.viewMode === "first" && this.aimZoom > 0) {
      const mag = AIM_MAGS[this.aimZoom];
      const half = (this.settings.fov * Math.PI) / 360;
      return (Math.atan(Math.tan(half) / mag) * 360) / Math.PI;
    }
    return this.settings.fov;
  }

  /* ---------------------------------------------------------------- loop */
  private resize = () => {
    const w = this.host.clientWidth || 800;
    const h = this.host.clientHeight || 600;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.vmCamera.aspect = w / h;
    this.vmCamera.updateProjectionMatrix();
  };

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, this.clock.getDelta());
    this.now += dt;
    this.fpsFrames += 1;
    if (this.now - this.fpsAt > 0.5) {
      this.fps = Math.round(this.fpsFrames / (this.now - this.fpsAt));
      this.fpsFrames = 0;
      this.fpsAt = this.now;
    }
    this.update(dt);
    this.render();
  };

  private moveInput(): MoveInput {
    const k = this.keys;
    return {
      forward: (k.has("KeyW") ? 1 : 0) - (k.has("KeyS") ? 1 : 0),
      right: (k.has("KeyD") ? 1 : 0) - (k.has("KeyA") ? 1 : 0),
      jump: k.has("Space"),
      duck: k.has("KeyC") || k.has("ControlLeft"),
      walk: k.has("ShiftLeft") || k.has("ShiftRight"),
    };
  }

  private update(dt: number) {
    const spectating = this.viewMode === "spectate";
    const input = spectating ? { forward: 0, right: 0, jump: false, duck: false, walk: false } : this.moveInput();
    // 128-tick movement.
    const wasAir = !this.body.onGround;
    this.acc += dt;
    const tick = 1 / 128;
    while (this.acc >= tick) {
      this.body.step(tick, this.yaw, input, this.maxSpeed(), this.now);
      this.acc -= tick;
    }
    if (wasAir && this.body.onGround) this.landingUntil = this.now + 0.3;
    if (spectating && this.specMode === "free") this.updateFreeCam(dt);
    this.turnInput(dt);

    // Bots.
    for (const b of this.bots) {
      b.update(dt, this.now, this.body.pos, this.settings.botsMove, this.settings.botArmor);
      b.group.updateMatrixWorld(true);
    }

    // Recoil decay (CS:GO weapon_recoil_decay2_exp 8 / lin 18 deg/s when not firing).
    const w = this.heldWeapon();
    const firing = w ? this.now - this.lastShot < w.cycle_time * 1.4 : false;
    if (firing) this.punch.multiplyScalar(Math.exp(-1.2 * dt));
    else {
      this.punch.multiplyScalar(Math.exp(-8 * dt));
      const len = this.punch.length();
      if (len > 0) this.punch.multiplyScalar(Math.max(0, len - 18 * dt) / len);
      this.recoilIndex = Math.max(0, this.recoilIndex - dt * 30);
    }
    if (w && w.recovery_time_stand) {
      const rec = this.body.ducked ? w.recovery_time_crouch ?? w.recovery_time_stand : w.recovery_time_stand;
      this.fireInacc *= Math.pow(0.1, dt / Math.max(0.05, rec));
    }

    if (!spectating) this.updateWeapon();
    this.mouse.leftEdge = false;
    this.mouse.rightEdge = false;
    if (!this.mouse.left) this.triggerReleased = true;

    this.updateBomb();
    this.grenades.update(dt, this.now, {
      bots: this.bots,
      eye: this.eye(),
      viewDir: this.viewDir(),
      onDamage: (bot, dmg, source, point) => this.damageBot(bot, dmg, 1.0, null, source, point, 0, []),
      onFlash: (secs) => {
        this.flashUntil = this.now + secs;
        this.flashDuration = Math.max(0.1, secs);
      },
      onEvent: (text) => this.pushFeed(text, "info"),
    });
    this.effects.update(this.now, dt);
    this.vmKick = Math.max(0, this.vmKick - dt * 8);
    if (this.now - this.aimAt > 0.1) {
      this.aimAt = this.now;
      this.aim = this.computeAim();
    }
  }

  private updateFreeCam(dt: number) {
    const k = this.keys;
    const speed = (k.has("ShiftLeft") ? 1400 : 600) * dt;
    const fwd = dirFromAngles(this.specYaw, this.specPitch);
    const right = new THREE.Vector3(Math.cos(this.specYaw), 0, -Math.sin(this.specYaw));
    if (k.has("KeyW")) this.specPos.addScaledVector(fwd, speed);
    if (k.has("KeyS")) this.specPos.addScaledVector(fwd, -speed);
    if (k.has("KeyD")) this.specPos.addScaledVector(right, speed);
    if (k.has("KeyA")) this.specPos.addScaledVector(right, -speed);
    if (k.has("Space")) this.specPos.y += speed;
    if (k.has("KeyC") || k.has("ControlLeft")) this.specPos.y -= speed;
  }

  eye(): THREE.Vector3 {
    return this.body.pos.clone().setY(this.body.pos.y + this.body.eyeHeight());
  }

  private viewDir(): THREE.Vector3 {
    return dirFromAngles(this.yaw, this.pitch);
  }

  /* --------------------------------------------------------------- weapon */
  private startReload() {
    const gun = this.heldGun();
    if (!gun || this.heldKind() !== "gun" || gun.weapon.id === "taser") return;
    const w = gun.weapon;
    if (this.reloadEnd || gun.clip >= (w.clip_size ?? 0) || (gun.reserve <= 0 && !this.settings.infiniteAmmo)) return;
    const t = reloadTime(w);
    const perShell = w.weapon_type === "Shotgun" && w.id !== "mag7";
    const shells = perShell ? Math.min((w.clip_size ?? 0) - gun.clip, this.settings.infiniteAmmo ? 99 : gun.reserve) : 1;
    this.reloadStart = this.now;
    this.reloadEnd = this.now + (perShell ? 0.4 + t * shells : t);
    this.zoom = 0;
    this.aimZoom = 0;
  }

  private finishReload() {
    const gun = this.heldGun();
    this.reloadEnd = null;
    if (!gun) return;
    const need = (gun.weapon.clip_size ?? 0) - gun.clip;
    const take = this.settings.infiniteAmmo ? need : Math.min(need, gun.reserve);
    gun.clip += take;
    if (!this.settings.infiniteAmmo) gun.reserve -= take;
  }

  private updateWeapon() {
    if (this.reloadEnd !== null && this.now >= this.reloadEnd) this.finishReload();
    if (this.rezoomAt !== null && this.now >= this.rezoomAt) {
      this.zoom = 1;
      this.rezoomAt = null;
    }
    const kind = this.heldKind();
    const gun = this.heldGun();
    const w = gun?.weapon;

    // Secondary attack.
    if (this.mouse.rightEdge) {
      if (kind === "gun" && w) {
        if (w.zoom_levels > 0 && this.reloadEnd === null) {
          this.zoom = (this.zoom + 1) % (w.zoom_levels + 1);
          this.rezoomAt = null;
        } else if (w.has_silencer && this.now >= this.silencerBusyUntil && gun) {
          gun.silencerOn = !gun.silencerOn;
          this.silencerBusyUntil = this.now + 2;
          this.nextAttack = Math.max(this.nextAttack, this.now + 2);
          this.pushFeed(gun.silencerOn ? "Silencer attached" : "Silencer removed", "info");
          this.buildViewmodel();
        } else if (w.has_burst_mode && gun) {
          gun.burstMode = !gun.burstMode;
          this.pushFeed(gun.burstMode ? "Switched to burst-fire mode" : "Switched to semi/full-auto", "info");
        } else if (this.settings.aimScopeRightClick) {
          this.cycleAimScope();
        }
      }
    }

    if (kind === "knife") return this.updateKnife();
    if (kind === "grenade") return this.updateGrenade();
    if (kind === "c4") return this.updatePlant();
    if (!gun || !w) return;

    if (this.reloadEnd !== null) return;
    if (gun.clip <= 0) {
      if (this.mouse.leftEdge && gun.reserve > 0) this.startReload();
      else if (this.mouse.leftEdge && this.settings.infiniteAmmo) this.startReload();
      else if (this.mouse.leftEdge) this.pushFeed("Out of ammo", "warn");
      return;
    }

    // Revolver: primary attack needs a 0.2 s hammer pull before the shot.
    if (w.is_revolver) {
      if (this.mouse.left && this.revolverPrime === null && this.now >= this.nextAttack) this.revolverPrime = this.now;
      if (this.revolverPrime !== null && this.now - this.revolverPrime >= 0.2) {
        this.revolverPrime = this.mouse.left ? this.now : null;
        this.fire(gun);
        this.nextAttack = this.now + w.cycle_time;
      }
      return;
    }

    if (this.burstLeft > 0 && this.now >= this.nextAttack) {
      this.fire(gun);
      this.burstLeft -= 1;
      this.nextAttack = this.now + (this.burstLeft > 0 ? 0.075 : 0.5);
      return;
    }
    const wantsFire = this.mouse.left && (w.full_auto || this.triggerReleased);
    let guard = 0;
    while (wantsFire && this.now >= this.nextAttack && gun.clip > 0 && guard < 4) {
      guard += 1;
      if (gun.burstMode) {
        this.fire(gun);
        this.burstLeft = 2;
        this.nextAttack = this.now + 0.075;
        this.triggerReleased = false;
        break;
      }
      this.fire(gun);
      this.triggerReleased = false;
      this.nextAttack = Math.max(this.nextAttack + w.cycle_time, this.now - 0.02);
      if (!w.full_auto) break;
    }
  }

  private fire(gun: GunState) {
    const w = gun.weapon;
    if (gun.clip <= 0) return;
    gun.clip -= 1;
    if (this.settings.infiniteAmmo && gun.clip === 0 && w.id === "taser") gun.clip = 1;
    this.stats.shots += 1;
    const scoped = this.zoom > 0;
    const inacc = currentInaccuracy(w, {
      scoped,
      crouched: this.body.ducked && this.body.onGround,
      speed: this.body.speed2D(),
      maxSpeed: this.maxSpeed(),
      airborne: !this.body.onGround,
      landing: Math.max(0, (this.landingUntil - this.now) / 0.3),
      fire: this.fireInacc,
    });
    // Bullets follow view + 2 × aimpunch (weapon_recoil_scale 2).
    const baseYaw = this.yaw + ((2 * this.punch.y) * Math.PI) / 180;
    const basePitch = this.pitch + ((2 * this.punch.x) * Math.PI) / 180;
    if (!this.sprayAnchor || this.now - this.lastShot > Math.max(0.35, w.cycle_time * 2)) {
      this.sprayAnchor = { yaw: this.yaw, pitch: this.pitch };
      this.spray = [];
      this.tracerCount = 0;
    }
    const eye = this.eye();
    const muzzle = this.viewMode === "first"
      ? eye.clone().add(dirFromAngles(this.yaw, this.pitch).multiplyScalar(20)).add(new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).multiplyScalar(5)).setY(eye.y - 5)
      : this.body.pos.clone().setY(this.body.pos.y + this.body.height - 22).add(dirFromAngles(this.yaw, 0).multiplyScalar(30));
    this.tracerCount += 1;
    const showTracer =
      this.settings.tracerMode === "all" ||
      (this.settings.tracerMode === "game" && (w.tracer_frequency ?? 0) > 0 && (this.tracerCount - 1) % (w.tracer_frequency ?? 1) === 0);
    for (let p = 0; p < Math.max(1, w.bullets); p += 1) {
      const a = Math.random() * Math.PI * 2;
      const r = inacc * Math.random();
      const yawOff = Math.cos(a) * r;
      const pitchOff = Math.sin(a) * r;
      const dir = dirFromAngles(baseYaw + yawOff, basePitch + pitchOff);
      const res = this.traceBullet(eye, dir, w);
      if (showTracer) this.effects.tracer(muzzle, res.end, this.now, res.hitBot ? "#fb7185" : res.walls.length ? "#fbbf24" : "#fde68a");
      if (this.spray.length < 60 && this.sprayAnchor) {
        const dy = ((baseYaw + yawOff - this.sprayAnchor.yaw) * 180) / Math.PI;
        const dp = ((basePitch + pitchOff - this.sprayAnchor.pitch) * 180) / Math.PI;
        this.spray.push({ x: -dy, y: dp, hit: res.hitBot, head: res.head });
      }
    }
    this.effects.muzzleFlash(muzzle, this.now);
    // Recoil + fire inaccuracy.
    const [kp, ky] = recoilKick(w, Math.floor(this.recoilIndex));
    this.punch.x += kp;
    this.punch.y += ky;
    this.recoilIndex += 1;
    this.fireInacc += w.inaccuracy_fire ?? 0;
    this.lastShot = this.now;
    this.vmKick = 1;
    // Bolt-action snipers unscope after the shot and re-zoom when the bolt is cycled.
    if (scoped && w.weapon_type === "SniperRifle" && w.cycle_time > 1) {
      this.zoom = 0;
      this.rezoomAt = this.now + w.cycle_time;
    }
    if (gun.clip === 0 && w.id === "taser" && !this.settings.infiniteAmmo) {
      this.inv.taser = null;
      this.select("melee");
    }
  }

  /** Trace one bullet/pellet through the world with penetration, then into bot hitboxes. */
  private traceBullet(origin: THREE.Vector3, dir: THREE.Vector3, w: LoadoutWeapon) {
    const range = w.range;
    this.raycaster.set(origin, dir);
    this.raycaster.far = range;
    const alive = this.botParts.filter((p) => (p.userData.bot as Bot).alive);
    const botHit = this.raycaster.intersectObjects(alive, false)[0];
    const hits: { box: WorldBox; enter: number; exit: number }[] = [];
    for (const box of WORLD_BOXES) {
      const h = rayBox(origin, dir, box);
      if (h && h[0] < range) hits.push({ box, enter: h[0], exit: h[1] });
    }
    hits.sort((a, b) => a.enter - b.enter);
    let power = w.penetration;
    let scale = 1;
    const walls: string[] = [];
    let stopAt: number | null = null;
    let cursor = 0;
    const limit = botHit ? botHit.distance : range;
    for (const h of hits) {
      if (h.enter >= limit) break;
      const enter = Math.max(h.enter, cursor);
      if (enter >= h.exit) continue;
      const pEnter = origin.clone().addScaledVector(dir, enter);
      const n = faceNormal(h.box, pEnter);
      this.effects.decal(pEnter, n, this.now, "wall");
      const thickness = h.exit - enter;
      const mat = this.materials.get(SURFACE_TO_MATERIAL[h.box.material]);
      if (h.box.kind === "floor" || walls.length >= 4 || !mat || w.penetration <= 0) {
        stopAt = enter;
        break;
      }
      const cm = thickness * 2.54;
      const step = penetrateLayer(power, w.penetration, 100 * scale, mat, cm);
      if (!step.passes) {
        stopAt = enter;
        break;
      }
      power = step.power;
      scale = step.damage / 100;
      walls.push(`${h.box.material} ${Math.round(cm)} cm`);
      cursor = h.exit;
      const pExit = origin.clone().addScaledVector(dir, h.exit);
      this.effects.decal(pExit, n.clone().negate(), this.now, "pen");
    }
    if (stopAt !== null || !botHit) {
      const dist = stopAt ?? Math.min(range, 9000);
      return { end: origin.clone().addScaledVector(dir, dist), hitBot: false, head: false, walls };
    }
    const bot = botHit.object.userData.bot as Bot;
    const hg = botHit.object.userData.hitgroup as Hitgroup;
    const raw = w.damage * scale * hitgroupMultiplier(w, hg) * falloffUnits(w, botHit.distance);
    this.damageBot(bot, raw, w.armor_ratio, hg, w.id, botHit.point, botHit.distance, walls);
    this.effects.decal(botHit.point, dir.clone().negate(), this.now, "hit");
    return { end: botHit.point.clone(), hitBot: true, head: hg === "head", walls };
  }

  private damageBot(
    bot: Bot,
    raw: number,
    armorRatio: number,
    hg: Hitgroup | null,
    source: string,
    point: THREE.Vector3,
    distance: number,
    walls: string[],
    note?: string,
  ) {
    if (!bot.alive) return;
    const group: Hitgroup = hg ?? "chest";
    const dealt = applyArmor(raw, armorRatio, bot.armor, group, bot.helmet);
    const health = Math.max(1, dealt.health);
    const killed = bot.damage(health, dealt.armor, this.now);
    this.stats.damage += Math.min(health, health + bot.hp);
    if (hg) {
      this.stats.hits += 1;
      if (hg === "head") this.stats.headshots += 1;
    }
    const color = hg === "head" ? "#fb7185" : killed ? "#f43f5e" : "#fde68a";
    this.effects.damageNumber(point.clone().setY(point.y + 8), `-${health}${hg === "head" ? " HS" : ""}`, color, this.now);
    this.hitlog.unshift({
      id: this.logId++,
      weapon: source,
      target: bot.spawn.id,
      hitgroup: hg ?? "-",
      damage: health,
      armorDamage: dealt.armor,
      distanceU: Math.round(distance),
      walls,
      killed,
      hpLeft: bot.hp,
      note,
    });
    if (this.hitlog.length > 60) this.hitlog.pop();
    if (killed) {
      this.stats.kills += 1;
      const w = this.arsenal.byId.get(source);
      const g = this.arsenal.grenadeById.get(source);
      const award = w?.kill_award ?? g?.kill_award ?? 300;
      if (!this.settings.unlimitedMoney) this.money = Math.min(this.arsenal.data.rules.max_money, this.money + award);
      this.pushFeed(
        `Killed ${bot.spawn.id} with ${source}${hg === "head" ? " (headshot)" : ""}${walls.length ? ` through ${walls.join(" + ")}` : ""} · +$${award}`,
        "kill",
      );
    }
  }

  private updateKnife() {
    const stab = this.mouse.right;
    const slash = this.mouse.left;
    if (!(stab || slash) || this.now < this.nextAttack) return;
    const range = stab ? KNIFE.stabRange : KNIFE.slashRange;
    const eye = this.eye();
    const dir = this.viewDir();
    this.raycaster.set(eye, dir);
    this.raycaster.far = range + 16;
    const alive = this.botParts.filter((p) => (p.userData.bot as Bot).alive);
    const hit = this.raycaster.intersectObjects(alive, false)[0];
    const follow = slash && this.now - this.lastShot < 0.8;
    this.nextAttack = this.now + (stab ? KNIFE.stabCycle : follow ? 0.4 : KNIFE.slashCycle);
    this.lastShot = this.now;
    this.vmKick = 1;
    this.stats.shots += 1;
    if (!hit) return;
    const bot = hit.object.userData.bot as Bot;
    const hg = hit.object.userData.hitgroup as Hitgroup;
    const back = bot.forward().dot(new THREE.Vector3(dir.x, 0, dir.z).normalize()) > 0.475;
    const dmg = stab ? (back ? KNIFE.backStab : KNIFE.stab) : back ? KNIFE.backSlash : follow ? KNIFE.slashFollow : KNIFE.slash;
    const w = this.inv.melee.weapon;
    this.damageBot(bot, dmg, w.armor_ratio, hg, w.id, hit.point, hit.distance, [], back ? "backstab" : stab ? "stab" : "slash");
  }

  private updateGrenade() {
    const id = this.inv.grenades[this.grenadeIndex % Math.max(1, this.inv.grenades.length)] as GrenadeId | undefined;
    if (!id) return;
    const eye = this.eye();
    const dir = this.viewDir();
    const strength = this.mouse.left && this.mouse.right ? 0.5 : this.mouse.right ? 0 : 1;
    if ((this.mouse.left || this.mouse.right) && this.now >= this.nextAttack) {
      this.grenadeArmed = true;
      this.armedStrength = strength;
      if (this.settings.grenadePreview) this.grenades.predict(eye.clone().addScaledVector(dir, 16), dir, this.body.vel, strength);
    } else if (this.grenadeArmed) {
      this.grenadeArmed = false;
      this.grenades.hidePreview();
      this.grenades.throw(id, eye.clone().addScaledVector(dir, 16), dir, this.body.vel, this.armedStrength, this.now);
      this.pushFeed(`Threw ${GRENADE_LABEL[id]} (${this.armedStrength === 1 ? "full" : this.armedStrength === 0 ? "underhand" : "medium"})`, "info");
      if (!this.settings.infiniteAmmo) {
        const idx = this.inv.grenades.indexOf(id);
        this.inv.grenades.splice(idx, 1);
      }
      this.nextAttack = this.now + 0.9;
      if (this.inv.grenades.length === 0) this.select(this.lastHeld === "grenade" ? "melee" : this.lastHeld);
      else this.buildViewmodel();
    }
  }
  private armedStrength = 1;

  private onSite(): string | null {
    const p = this.body.pos;
    for (const s of BOMB_SITES) if (Math.abs(p.x - s.x) < s.w / 2 && Math.abs(p.z - s.z) < s.d / 2) return s.name;
    return null;
  }

  private updatePlant() {
    if (this.bomb) return;
    const site = this.onSite();
    if (this.mouse.left && site && this.body.onGround) {
      if (this.plantStart === null) this.plantStart = this.now;
      if (this.now - this.plantStart >= 3.2) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(14, 6, 10), new THREE.MeshStandardMaterial({ color: "#6b5b3a", emissive: "#ef4444", emissiveIntensity: 0.3 }));
        mesh.position.copy(this.body.pos).setY(this.body.pos.y + 3);
        this.scene.add(mesh);
        this.bomb = { pos: this.body.pos.clone(), at: this.now, mesh };
        this.plantStart = null;
        this.inv.c4 = false;
        this.pushFeed(`Bomb planted at ${site} (40 s timer)`, "warn");
        this.select("melee");
      }
    } else {
      if (this.mouse.leftEdge && !site) this.pushFeed("C4 can only be planted inside a bomb site", "warn");
      this.plantStart = null;
    }
  }

  private updateBomb() {
    if (!this.bomb) return;
    const left = 40 - (this.now - this.bomb.at);
    (this.bomb.mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = Math.sin(this.now * (left < 10 ? 20 : 6)) > 0 ? 1 : 0.1;
    if (left <= 0) {
      this.effects.ring(this.bomb.pos, 1750, "#ef4444", this.now, 1.5);
      this.effects.ring(this.bomb.pos, 500, "#fde68a", this.now, 1.2);
      this.scene.remove(this.bomb.mesh);
      this.bomb = null;
      this.inv.c4 = this.side === "T";
      this.pushFeed("Bomb exploded (radius 500 × 3.5 = 1750 u). C4 returned to your inventory.", "warn");
    }
  }

  private pushFeed(text: string, tone: "kill" | "info" | "warn") {
    this.feed.unshift({ id: this.logId++, text, tone });
    if (this.feed.length > 8) this.feed.pop();
  }

  /* ------------------------------------------------------------ aim intel */
  private computeAim(): AimIntel | null {
    if (this.viewMode === "spectate") return null;
    const eye = this.eye();
    const dir = this.viewDir();
    const w = this.heldWeapon();
    this.raycaster.set(eye, dir);
    this.raycaster.far = 9000;
    const alive = this.botParts.filter((p) => (p.userData.bot as Bot).alive);
    const botHit = this.raycaster.intersectObjects(alive, false)[0];
    let first: { box: WorldBox; enter: number; exit: number } | null = null;
    for (const box of WORLD_BOXES) {
      const h = rayBox(eye, dir, box);
      if (h && h[0] > 0.01 && (!first || h[0] < first.enter)) first = { box, enter: h[0], exit: h[1] };
    }
    const armor = this.settings.botArmor === "none" ? 0 : 100;
    const helmet = this.settings.botArmor === "helmet";
    const predicted = (units: number) =>
      w && w.slot !== "melee"
        ? (["head", "chest", "stomach", "arm", "leg"] as Hitgroup[]).map((hg) => ({
            hitgroup: hg,
            damage: loadoutDamage(w, hg, units, armor, helmet).health * w.bullets,
            stk: loadoutShotsToKill(w, hg, units, armor, helmet),
          }))
        : [];
    if (botHit && (!first || botHit.distance < first.enter)) {
      const bot = botHit.object.userData.bot as Bot;
      const p = botHit.point;
      return {
        kind: "bot",
        distanceU: botHit.distance,
        zone: zoneAt(p.x, p.z),
        hitgroup: botHit.object.userData.hitgroup as Hitgroup,
        botName: bot.spawn.id,
        botHp: bot.hp,
        predicted: predicted(botHit.distance),
        inRange: !w || botHit.distance <= w.range,
      };
    }
    if (!first) return { kind: "sky", distanceU: null, zone: zoneAt(eye.x, eye.z), predicted: [], inRange: false };
    const p = eye.clone().addScaledVector(dir, first.enter);
    const thickness = first.exit - first.enter;
    let penetrable: boolean | undefined;
    let throughPct: number | undefined;
    const mat = this.materials.get(SURFACE_TO_MATERIAL[first.box.material]);
    if (w && w.penetration > 0 && mat && first.box.kind !== "floor") {
      const step = penetrateLayer(w.penetration, w.penetration, 100, mat, thickness * 2.54);
      penetrable = step.passes;
      throughPct = step.damage;
    } else if (first.box.kind === "floor") penetrable = false;
    return {
      kind: "surface",
      distanceU: first.enter,
      zone: zoneAt(p.x, p.z),
      material: first.box.material,
      surfaceLabel: first.box.label ?? `${first.box.material} ${first.box.kind}`,
      thicknessU: thickness,
      penetrable,
      throughPct,
      jump: first.box.jump,
      predicted: predicted(first.enter),
      inRange: !w || first.enter <= w.range,
    };
  }

  /* --------------------------------------------------------------- render */
  private render() {
    const hfov = this.currentHFov();
    const vfov = vfovFrom43(hfov);
    if (Math.abs(this.camera.fov - vfov) > 0.01) {
      this.camera.fov = vfov;
      this.camera.updateProjectionMatrix();
    }
    const eye = this.eye();
    const showBody = this.viewMode !== "first";
    this.playerModel.group.visible = showBody;
    this.playerModel.pose(this.body.pos, this.yaw, this.body.duckAmount);

    if (this.viewMode === "first") {
      this.camera.position.copy(eye);
      this.camera.rotation.set(this.pitch + ((0.9 * this.punch.x) * Math.PI) / 180, this.yaw + ((0.9 * this.punch.y) * Math.PI) / 180, 0);
    } else if (this.viewMode === "third") {
      const back = dirFromAngles(this.yaw, this.pitch).negate();
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      const desired = eye.clone().addScaledVector(back, 120).addScaledVector(right, 26).setY(eye.y + 10 - this.pitch * 30);
      this.camera.position.copy(this.clampCamera(eye, desired));
      this.camera.rotation.set(this.pitch, this.yaw, 0);
    } else {
      const target = this.specTargetPos();
      if (this.specMode === "free") {
        this.camera.position.copy(this.specPos);
        this.camera.rotation.set(this.specPitch, this.specYaw, 0);
      } else if (this.specMode === "follow") {
        const back = dirFromAngles(this.specYaw, this.specPitch).negate();
        const desired = target.clone().addScaledVector(back, this.specDistance);
        this.camera.position.copy(this.clampCamera(target, desired));
        this.camera.rotation.set(this.specPitch, this.specYaw, 0);
      } else {
        const h = Math.max(900, this.specDistance * 8);
        this.camera.position.set(target.x, h, target.z + 1);
        this.camera.lookAt(target.x, 0, target.z);
      }
    }
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    const scoped = (this.zoom > 0 && (this.heldWeapon()?.zoom_fov_1 ?? 90) < 90) || this.aimZoom > 0;
    if (this.viewMode === "first" && !scoped) {
      const bob = Math.sin(this.now * 9) * Math.min(1, this.body.speed2D() / 250) * 0.25;
      this.viewmodel.position.set(7, -6.2 + bob - (this.reloadEnd ? 3 : 0), -18 + this.vmKick * 0.8);
      this.viewmodel.rotation.x = this.vmKick * 0.08;
      this.renderer.clearDepth();
      this.renderer.render(this.vmScene, this.vmCamera);
    }
  }

  private clampCamera(from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3 {
    const dir = to.clone().sub(from);
    const len = dir.length();
    dir.normalize();
    let best = len;
    for (const box of WORLD_BOXES) {
      const h = rayBox(from, dir, box);
      if (h && h[0] < best) best = h[0];
    }
    return from.clone().addScaledVector(dir, Math.max(8, best - 8));
  }

  private specTargetPos(): THREE.Vector3 {
    if (this.specTarget === 0) return this.eye();
    const bot = this.bots[this.specTarget - 1];
    return bot ? bot.headPosition() : this.eye();
  }

  private specTargetName(): string {
    if (this.specTarget === 0) return "You";
    return this.bots[this.specTarget - 1]?.spawn.id ?? "You";
  }

  /* ------------------------------------------------------------- snapshot */
  snapshot(): Snapshot {
    const gun = this.heldGun();
    const w = gun?.weapon ?? null;
    const kind = this.heldKind();
    const h = this.host.clientHeight || 600;
    const vfovRad = (this.camera.fov * Math.PI) / 180;
    const pxPerRad = h / 2 / Math.tan(vfovRad / 2);
    const inacc =
      w && kind === "gun"
        ? currentInaccuracy(w, {
            scoped: this.zoom > 0,
            crouched: this.body.ducked && this.body.onGround,
            speed: this.body.speed2D(),
            maxSpeed: this.maxSpeed(),
            airborne: !this.body.onGround,
            landing: Math.max(0, (this.landingUntil - this.now) / 0.3),
            fire: this.fireInacc,
          })
        : 0;
    const extraPunch = this.viewMode === "first" ? 1.1 : 2; // bullets 2x punch, camera shows 0.9x
    const recoilDot =
      kind === "gun" && this.viewMode !== "spectate"
        ? {
            x: -Math.tan((extraPunch * this.punch.y * Math.PI) / 180) * pxPerRad,
            y: -Math.tan((extraPunch * this.punch.x * Math.PI) / 180) * pxPerRad,
          }
        : null;
    const slots: Snapshot["slots"] = [
      { key: 1, label: "Primary", ids: this.inv.primary ? [this.inv.primary.weapon.id] : [], active: this.held === "primary" },
      { key: 2, label: "Pistol", ids: this.inv.secondary ? [this.inv.secondary.weapon.id] : [], active: this.held === "secondary" },
      {
        key: 3,
        label: "Knife / Zeus",
        ids: [this.inv.melee.weapon.id, ...(this.inv.taser ? ["taser"] : [])],
        active: this.held === "melee" || this.held === "taser",
      },
      { key: 4, label: "Grenades", ids: [...this.inv.grenades], active: this.held === "grenade" },
      { key: 5, label: "C4", ids: this.inv.c4 ? ["c4"] : [], active: this.held === "c4" },
    ];
    const grenadeId = this.inv.grenades[this.grenadeIndex % Math.max(1, this.inv.grenades.length)];
    const scopeOverlay: Snapshot["scopeOverlay"] =
      this.viewMode === "first" && w && this.zoom > 0 && (w.zoom_fov_1 ?? 90) < 90
        ? w.weapon_type === "SniperRifle"
          ? "sniper"
          : "dot"
        : this.viewMode === "first" && this.aimZoom > 0
          ? "aim"
          : "none";
    return {
      locked: this.playing,
      freeMouse: this.freeMouse,
      viewMode: this.viewMode,
      specMode: this.specMode,
      specTarget: this.specTargetName(),
      side: this.side,
      money: this.settings.unlimitedMoney ? Infinity : this.money,
      armor: this.inv.armor,
      helmet: this.inv.helmet,
      defuser: this.inv.defuser,
      held: kind,
      weaponId: kind === "grenade" ? grenadeId ?? "" : kind === "c4" ? "c4" : w?.id ?? "",
      clip: kind === "gun" && gun ? gun.clip : null,
      reserve: kind === "gun" && gun ? gun.reserve : null,
      reloading: this.reloadEnd !== null ? Math.min(1, (this.now - this.reloadStart) / Math.max(0.01, this.reloadEnd - this.reloadStart)) : null,
      zoom: this.zoom,
      aimZoom: this.aimZoom > 0 ? AIM_MAGS[this.aimZoom] : 0,
      scopeOverlay,
      silencer: w?.has_silencer ? gun?.silencerOn ?? null : null,
      burst: w?.has_burst_mode ? gun?.burstMode ?? null : null,
      slots,
      grenades: [...this.inv.grenades],
      speed: Math.round(this.body.speed2D()),
      maxSpeed: this.maxSpeed(),
      onGround: this.body.onGround,
      ducked: this.body.ducked,
      walking: this.keys.has("ShiftLeft"),
      lastJumpHeight: Math.round(this.body.lastJumpHeight * 10) / 10,
      pos: [Math.round(this.body.pos.x), Math.round(this.body.pos.y), Math.round(this.body.pos.z)],
      zone: zoneAt(this.body.pos.x, this.body.pos.z),
      inaccuracyDeg: (inacc * 180) / Math.PI,
      spreadPx: Math.tan(inacc) * pxPerRad,
      recoilDot: this.settings.recoilCrosshair ? recoilDot : null,
      punch: [this.punch.x, this.punch.y],
      fps: this.fps,
      aim: this.aim,
      hitlog: this.hitlog.slice(0, 14),
      feed: [...this.feed],
      stats: { ...this.stats },
      spray: [...this.spray],
      flash: this.flashUntil > this.now ? Math.min(1, (this.flashUntil - this.now) / Math.min(1.5, this.flashDuration)) : 0,
      plant: {
        progress: this.plantStart !== null ? Math.min(1, (this.now - this.plantStart) / 3.2) : null,
        bombTimer: this.bomb ? Math.max(0, 40 - (this.now - this.bomb.at)) : null,
      },
    };
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener("resize", this.resize);
    const el = this.renderer.domElement;
    el.removeEventListener("click", this.onClick);
    document.removeEventListener("pointerlockchange", this.onLock);
    document.removeEventListener("pointerlockerror", this.onLockError);
    document.removeEventListener("mousedown", this.onDocMouseDown, true);
    el.removeEventListener("mouseleave", this.onMouseLeave);
    window.removeEventListener("blur", this.onBlur);
    clearTimeout(this.lockTimer);
    document.removeEventListener("mousemove", this.onMouseMove);
    el.removeEventListener("mousedown", this.onMouseDown);
    document.removeEventListener("mouseup", this.onMouseUp);
    el.removeEventListener("contextmenu", this.prevent);
    document.removeEventListener("keydown", this.onKeyDown);
    document.removeEventListener("keyup", this.onKeyUp);
    el.removeEventListener("wheel", this.onWheel);
    if (document.pointerLockElement === el) document.exitPointerLock();
    this.renderer.dispose();
    el.remove();
  }
}

export { MOVE, makeGun, toMeters };

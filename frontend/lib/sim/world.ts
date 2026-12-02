/**
 * DataScope Simulator world: an ORIGINAL training compound (not a Valve map) built in Source
 * units (1 unit = 1 inch, 39.37 units = 1 m, player 72 units tall, 32 units wide).
 *
 * Layout (top view, -z = north / CT side, +z = south / T side):
 *   T spawn (south) -> mid corridor with wooden doors -> CT spawn (north)
 *   East: A short yard (catwalk + jump course), A long range lane (distance markers), A site
 *   West: B yard (wallbang range with labelled materials), B tunnels, B site
 */
import * as THREE from "three";

export type SurfaceMaterial = "concrete" | "brick" | "wood" | "metal" | "sheetrock" | "cardboard" | "floor" | "glass";
export type BoxKind = "floor" | "wall" | "crate" | "door" | "panel" | "step" | "platform" | "cover";

export interface WorldBox {
  id: number;
  min: THREE.Vector3;
  max: THREE.Vector3;
  material: SurfaceMaterial;
  kind: BoxKind;
  label?: string;
  /** Jump-course box: height in units and what it takes to get on top. */
  jump?: { height: number; verdict: string };
}

export interface BotSpawn {
  id: string;
  pos: [number, number, number];
  zone: string;
  behavior: "static" | "strafe" | "peek" | "crouch";
  /** Yaw in radians the bot faces (0 = looking toward -z / north). */
  yaw: number;
  strafe?: number;
}

export interface WorldLabel {
  text: string;
  sub?: string;
  pos: [number, number, number];
  size?: number;
  color?: string;
  flat?: boolean;
}

export interface Zone {
  name: string;
  min: [number, number];
  max: [number, number];
}

/** Units the standing jump clears (v^2 / 2g = 301.993^2 / 1600 = 57 units). */
export const STAND_JUMP_CLEAR = 57;
/** Crouch-jumping tucks the legs 9 units, so ~66 units can be cleared. */
export const CROUCH_JUMP_CLEAR = 66;
export const STEP_HEIGHT = 18;

let nextId = 1;
const boxes: WorldBox[] = [];
function box(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  y1: number,
  y2: number,
  material: SurfaceMaterial,
  kind: BoxKind,
  extra: Partial<WorldBox> = {},
): WorldBox {
  const b: WorldBox = {
    id: nextId++,
    min: new THREE.Vector3(Math.min(x1, x2), y1, Math.min(z1, z2)),
    max: new THREE.Vector3(Math.max(x1, x2), y2, Math.max(z1, z2)),
    material,
    kind,
    ...extra,
  };
  boxes.push(b);
  return b;
}

const WALL_H = 224;

// Floor + outer walls ---------------------------------------------------------
box(-1632, -1432, 1632, 1432, -32, 0, "floor", "floor");
box(-1632, -1432, 1632, -1400, 0, 320, "concrete", "wall");
box(-1632, 1400, 1632, 1432, 0, 320, "concrete", "wall");
box(-1632, -1400, -1600, 1400, 0, 320, "concrete", "wall");
box(1600, -1400, 1632, 1400, 0, 320, "concrete", "wall");

// Mid corridor walls ------------------------------------------------------------
box(-224, -700, -192, 700, 0, WALL_H, "concrete", "wall");
box(192, -700, 224, 700, 0, WALL_H, "concrete", "wall");
// Mid doors: two 10 cm wooden leaves with a 56-unit gap, under a concrete lintel.
box(-192, -2, -28, 2, 0, 128, "wood", "door", { label: "Mid doors · wood 10 cm" });
box(28, -2, 192, 2, 0, 128, "wood", "door");
box(-192, -8, 192, 8, 128, WALL_H, "concrete", "wall");
box(-150, 300, -102, 348, 0, 48, "wood", "crate");
box(110, -420, 174, -356, 0, 64, "wood", "crate");

// Lane walls --------------------------------------------------------------------
box(1168, -200, 1200, 1000, 0, WALL_H, "concrete", "wall"); // A long
box(-1200, -200, -1168, 1000, 0, WALL_H, "concrete", "wall"); // B tunnels
// South dividers with entrances
box(224, 700, 600, 732, 0, WALL_H, "concrete", "wall");
box(760, 700, 1168, 732, 0, WALL_H, "concrete", "wall");
box(-1168, 700, -760, 732, 0, WALL_H, "concrete", "wall");
box(-600, 700, -224, 732, 0, WALL_H, "concrete", "wall");
// North dividers with site entrances
box(224, -732, 560, -700, 0, WALL_H, "concrete", "wall");
box(800, -732, 1168, -700, 0, WALL_H, "concrete", "wall");
box(-1168, -732, -800, -700, 0, WALL_H, "concrete", "wall");
box(-560, -732, -224, -700, 0, WALL_H, "concrete", "wall");

// A short yard: catwalk platform + stairs ------------------------------------------
box(420, 120, 900, 360, 0, 96, "concrete", "platform", { label: "Catwalk · 96 u" });
for (let i = 1; i <= 7; i += 1) {
  box(560, 360 + (8 - i) * 16, 760, 360 + (9 - i) * 16, 0, 12 * i, "concrete", "step");
}
// Jump course: same footprint, increasing heights.
const JUMP_HEIGHTS: [number, string][] = [
  [18, "Walk up (step height 18 u)"],
  [32, "Jump"],
  [48, "Jump"],
  [56, "Jump (max standing ~57 u)"],
  [64, "Crouch-jump only"],
  [72, "Too high: needs a boost"],
  [96, "Boost / ladder only"],
];
JUMP_HEIGHTS.forEach(([h, verdict], i) => {
  const x = 300 + i * 120;
  box(x, -330, x + 56, -274, 0, h, "wood", "crate", {
    label: `${h} u`,
    jump: { height: h, verdict },
  });
});
box(980, 480, 1044, 544, 0, 64, "wood", "crate");
box(300, 520, 348, 568, 0, 48, "wood", "crate");

// A long range lane: cover at the far end -------------------------------------------
box(1240, 1180, 1304, 1244, 0, 48, "wood", "crate");

// A site --------------------------------------------------------------------------
box(880, -1100, 944, -1036, 0, 64, "wood", "crate", { label: "Default · 64 u" });
box(888, -1092, 936, -1044, 64, 112, "wood", "crate");
box(1300, -1000, 1400, -900, 0, 96, "concrete", "cover");
box(560, -1250, 624, -1186, 0, 64, "wood", "crate");
box(624, -1250, 672, -1202, 0, 32, "wood", "crate");

// B yard: wallbang range ------------------------------------------------------------
export const WALLBANG_PANELS: { x: number; material: SurfaceMaterial; thickness: number }[] = [
  { x: -1100, material: "wood", thickness: 4 },
  { x: -940, material: "sheetrock", thickness: 4 },
  { x: -780, material: "metal", thickness: 2 },
  { x: -620, material: "cardboard", thickness: 2 },
  { x: -460, material: "brick", thickness: 8 },
  { x: -300, material: "concrete", thickness: 8 },
];
WALLBANG_PANELS.forEach((p) => {
  const cm = Math.round(p.thickness * 2.54);
  box(p.x, -p.thickness / 2, p.x + 112, p.thickness / 2, 0, 128, p.material, "panel", {
    label: `${p.material} · ${cm} cm`,
  });
});

// B tunnels + B site -------------------------------------------------------------------
box(-1500, 400, -1436, 464, 0, 64, "wood", "crate");
box(-1340, 120, -1292, 168, 0, 48, "wood", "crate");
box(-930, -1030, -866, -966, 0, WALL_H, "concrete", "cover");
box(-630, -1180, -566, -1116, 0, WALL_H, "concrete", "cover");
box(-1400, -1100, -1240, -1020, 0, 56, "metal", "cover", { label: "Car · metal" });
box(-1100, -1300, -1036, -1236, 0, 64, "wood", "crate");

// T spawn props
box(-80, 1000, -16, 1064, 0, 64, "wood", "crate");
box(400, 1100, 464, 1164, 0, 48, "wood", "crate");
box(-480, 1150, -416, 1214, 0, 48, "wood", "crate");

export const WORLD_BOXES: WorldBox[] = boxes;

export const ZONES: Zone[] = [
  { name: "T Spawn", min: [-1600, 732], max: [1600, 1400] },
  { name: "CT Spawn", min: [-224, -1400], max: [224, -900] },
  { name: "Mid", min: [-192, -900], max: [192, 732] },
  { name: "A Long", min: [1200, -200], max: [1600, 1400] },
  { name: "A Short yard", min: [224, -700], max: [1168, 700] },
  { name: "A Site", min: [224, -1400], max: [1600, -200] },
  { name: "B Tunnels", min: [-1600, -200], max: [-1200, 1400] },
  { name: "B Yard · wallbang range", min: [-1168, -700], max: [-224, 700] },
  { name: "B Site", min: [-1600, -1400], max: [-224, -200] },
];

export function zoneAt(x: number, z: number): string {
  for (const zone of ZONES) {
    if (x >= zone.min[0] && x <= zone.max[0] && z >= zone.min[1] && z <= zone.max[1]) return zone.name;
  }
  return "Compound";
}

/** Range lane: firing line at z = 1000, markers every 5 m. */
export const RANGE_FIRING_LINE_Z = 1000;
export const RANGE_X: [number, number] = [1200, 1600];

export const BOT_SPAWNS: BotSpawn[] = [
  // A long range bots at 10/20/30/40/50 m from the firing line.
  ...[10, 20, 30, 40, 50].map((m, i) => ({
    id: `range-${m}m`,
    pos: [1400, 0, RANGE_FIRING_LINE_Z - m * 39.37] as [number, number, number],
    zone: `A Long · ${m} m`,
    behavior: (i % 2 === 0 ? "static" : "strafe") as BotSpawn["behavior"],
    yaw: Math.PI,
    strafe: 110,
  })),
  // Wallbang range: one bot behind every panel.
  ...WALLBANG_PANELS.map((p) => ({
    id: `wallbang-${p.material}`,
    pos: [p.x + 56, 0, -90] as [number, number, number],
    zone: `Behind ${p.material}`,
    behavior: "static" as const,
    yaw: Math.PI,
  })),
  { id: "mid-doors", pos: [0, 0, -260], zone: "Mid (through doors)", behavior: "peek", yaw: Math.PI, strafe: 70 },
  { id: "a-default", pos: [800, 0, -1000], zone: "A Site", behavior: "strafe", yaw: Math.PI, strafe: 140 },
  { id: "a-ninja", pos: [1350, 0, -1200], zone: "A Site", behavior: "crouch", yaw: Math.PI * 1.25 },
  { id: "a-catwalk", pos: [700, 96, 200], zone: "Catwalk", behavior: "static", yaw: Math.PI },
  { id: "b-pillar", pos: [-760, 0, -1080], zone: "B Site", behavior: "strafe", yaw: Math.PI, strafe: 120 },
  { id: "b-car", pos: [-1320, 0, -1180], zone: "B Site", behavior: "peek", yaw: Math.PI, strafe: 60 },
  { id: "ct-spawn", pos: [0, 0, -1250], zone: "CT Spawn", behavior: "static", yaw: Math.PI },
];

export const PLAYER_SPAWNS = {
  T: { pos: new THREE.Vector3(0, 0, 1220), yaw: 0 },
  CT: { pos: new THREE.Vector3(0, 0, -1300), yaw: Math.PI },
  RANGE: { pos: new THREE.Vector3(1400, 0, RANGE_FIRING_LINE_Z + 40), yaw: 0 },
  WALLBANG: { pos: new THREE.Vector3(-700, 0, 560), yaw: 0 },
  JUMP: { pos: new THREE.Vector3(600, 0, -120), yaw: 0 },
};

export const WORLD_LABELS: WorldLabel[] = [
  { text: "T SPAWN", pos: [0, 160, 1330], size: 70, color: "#fbbf24" },
  { text: "CT SPAWN", pos: [0, 160, -1380], size: 70, color: "#38bdf8" },
  { text: "A", sub: "bomb site", pos: [900, 200, -1300], size: 120, color: "#fb7185" },
  { text: "B", sub: "bomb site", pos: [-900, 200, -1300], size: 120, color: "#fb7185" },
  { text: "MID", pos: [0, 190, 500], size: 50 },
  { text: "A LONG · RANGE", sub: "markers every 5 m", pos: [1400, 190, 1300], size: 46, color: "#34d399" },
  { text: "WALLBANG RANGE", sub: "same 2.5-power budget as the lab", pos: [-700, 200, 120], size: 46, color: "#a78bfa" },
  { text: "JUMP COURSE", sub: "standing ~57 u · crouch-jump ~66 u", pos: [660, 180, -300], size: 44, color: "#22d3ee" },
  { text: "B TUNNELS", pos: [-1400, 180, 1000], size: 46 },
  { text: "CATWALK", pos: [660, 200, 240], size: 40 },
];

/* ------------------------------------------------------------------ rendering */

const SURFACE_COLORS: Record<SurfaceMaterial, { base: string; line: string }> = {
  floor: { base: "#4d5562", line: "#646d7c" },
  concrete: { base: "#8b9099", line: "#767b84" },
  brick: { base: "#9c5d47", line: "#7c4636" },
  wood: { base: "#a3743f", line: "#7d5730" },
  metal: { base: "#5f7790", line: "#4c6075" },
  sheetrock: { base: "#d6d0c2", line: "#b9b2a3" },
  cardboard: { base: "#bf9c69", line: "#9b7c50" },
  glass: { base: "#9ed4ff", line: "#7ab4e0" },
};

const textureCache = new Map<string, THREE.Texture>();
function surfaceTexture(material: SurfaceMaterial): THREE.Texture {
  const cached = textureCache.get(material);
  if (cached) return cached;
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const { base, line } = SURFACE_COLORS[material];
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  // Deterministic speckle so surfaces read as material, not flat colour.
  let seed = material.length * 977;
  for (let i = 0; i < 900; i += 1) {
    seed = (seed * 16807) % 2147483647;
    const x = seed % size;
    seed = (seed * 16807) % 2147483647;
    const y = seed % size;
    ctx.fillStyle = i % 2 ? "rgba(0,0,0,0.06)" : "rgba(255,255,255,0.05)";
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.strokeStyle = line;
  if (material === "wood") {
    ctx.lineWidth = 2;
    for (let y = 0; y <= size; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
  } else if (material === "brick") {
    ctx.lineWidth = 2;
    for (let row = 0; row < 8; row += 1) {
      const y = row * 16;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
      for (let x = row % 2 ? 16 : 0; x < size; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 16);
        ctx.stroke();
      }
    }
  } else {
    // 64-unit grid (one texture tile), with 16-unit sub-grid on the floor for distance reading.
    if (material === "floor") {
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.45;
      for (let i = 32; i < size; i += 32) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, size);
        ctx.moveTo(0, i);
        ctx.lineTo(size, i);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(material, tex);
  return tex;
}

/** Box geometry with world-scaled UVs (one texture tile = 64 units) so the grid shows scale. */
function worldBoxGeometry(b: WorldBox): THREE.BufferGeometry {
  const size = new THREE.Vector3().subVectors(b.max, b.min);
  const center = new THREE.Vector3().addVectors(b.max, b.min).multiplyScalar(0.5);
  const geo = new THREE.BoxGeometry(size.x, size.y, size.z);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nor = geo.attributes.normal as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const tile = b.material === "floor" ? 128 : 64;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i) + center.x;
    const y = pos.getY(i) + center.y;
    const z = pos.getZ(i) + center.z;
    const nx = Math.abs(nor.getX(i));
    const ny = Math.abs(nor.getY(i));
    if (ny > 0.5) uv.setXY(i, x / tile, z / tile);
    else if (nx > 0.5) uv.setXY(i, z / tile, y / tile);
    else uv.setXY(i, x / tile, y / tile);
  }
  uv.needsUpdate = true;
  geo.translate(center.x, center.y, center.z);
  return geo;
}

export function makeTextSprite(
  text: string,
  { sub, size = 40, color = "#e6edf7" }: { sub?: string; size?: number; color?: string } = {},
): THREE.Sprite {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const fontPx = 64;
  ctx.font = `700 ${fontPx}px "JetBrains Mono", ui-monospace, monospace`;
  const w1 = ctx.measureText(text).width;
  ctx.font = `500 ${fontPx * 0.42}px "JetBrains Mono", ui-monospace, monospace`;
  const w2 = sub ? ctx.measureText(sub).width : 0;
  canvas.width = Math.ceil(Math.max(w1, w2) + 48);
  canvas.height = sub ? 120 : 92;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "rgba(5,8,15,0.55)";
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.fillStyle = color;
  c.font = `700 ${fontPx}px "JetBrains Mono", ui-monospace, monospace`;
  c.textBaseline = "top";
  c.fillText(text, 24, 12);
  if (sub) {
    c.fillStyle = "rgba(230,237,247,0.8)";
    c.font = `500 ${fontPx * 0.42}px "JetBrains Mono", ui-monospace, monospace`;
    c.fillText(sub, 24, 84);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true });
  const sprite = new THREE.Sprite(mat);
  const aspect = canvas.width / canvas.height;
  sprite.scale.set(size * aspect * (sub ? 1.3 : 1), size * (sub ? 1.3 : 1), 1);
  return sprite;
}

function floorText(text: string, color = "#34d399", width = 300): THREE.Mesh {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const c = canvas.getContext("2d")!;
  c.fillStyle = color;
  c.font = '700 72px "JetBrains Mono", ui-monospace, monospace';
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(text, 256, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, width / 4),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

export interface BuiltWorld {
  group: THREE.Group;
  /** Meshes to raycast against, with userData.box = WorldBox. */
  meshes: THREE.Mesh[];
}

export function buildWorld(): BuiltWorld {
  const group = new THREE.Group();
  const meshes: THREE.Mesh[] = [];
  const materials = new Map<SurfaceMaterial, THREE.MeshStandardMaterial>();
  const matFor = (m: SurfaceMaterial) => {
    let mat = materials.get(m);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({
        map: surfaceTexture(m),
        roughness: m === "metal" ? 0.45 : 0.9,
        metalness: m === "metal" ? 0.35 : 0,
      });
      materials.set(m, mat);
    }
    return mat;
  };
  for (const b of WORLD_BOXES) {
    const mesh = new THREE.Mesh(worldBoxGeometry(b), matFor(b.material));
    mesh.castShadow = b.kind !== "floor";
    mesh.receiveShadow = true;
    mesh.userData.box = b;
    group.add(mesh);
    meshes.push(mesh);
    if (b.jump) {
      const s = makeTextSprite(`${b.jump.height} u`, { sub: b.jump.verdict, size: 16, color: "#22d3ee" });
      s.position.set((b.min.x + b.max.x) / 2, b.max.y + 30, (b.min.z + b.max.z) / 2);
      group.add(s);
    } else if (b.label) {
      const s = makeTextSprite(b.label, { size: 13, color: "#e6edf7" });
      s.position.set((b.min.x + b.max.x) / 2, b.max.y + 22, (b.min.z + b.max.z) / 2);
      group.add(s);
    }
  }

  // Range lane distance markers (every 5 m) measured from the firing line.
  const lineMat = new THREE.MeshBasicMaterial({ color: "#34d399", transparent: true, opacity: 0.8 });
  const fire = new THREE.Mesh(new THREE.PlaneGeometry(RANGE_X[1] - RANGE_X[0], 6), new THREE.MeshBasicMaterial({ color: "#fbbf24" }));
  fire.rotation.x = -Math.PI / 2;
  fire.position.set((RANGE_X[0] + RANGE_X[1]) / 2, 0.6, RANGE_FIRING_LINE_Z);
  group.add(fire);
  const fireText = floorText("FIRING LINE", "#fbbf24", 260);
  fireText.position.set(1400, 0.7, RANGE_FIRING_LINE_Z + 40);
  group.add(fireText);
  for (let m = 5; m <= 60; m += 5) {
    const z = RANGE_FIRING_LINE_Z - m * 39.37;
    if (z < -1390) break;
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(RANGE_X[1] - RANGE_X[0], m % 10 === 0 ? 4 : 2), lineMat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set((RANGE_X[0] + RANGE_X[1]) / 2, 0.6, z);
    group.add(strip);
    if (m % 10 === 0) {
      const t = floorText(`${m} m · ${Math.round(m * 39.37)} u`, "#34d399", 220);
      t.position.set(1280, 0.7, z + 22);
      group.add(t);
    }
  }

  // Site plant zones.
  for (const [x, label] of [
    [900, "A"],
    [-900, "B"],
  ] as const) {
    const zone = new THREE.Mesh(
      new THREE.PlaneGeometry(360, 300),
      new THREE.MeshBasicMaterial({ color: "#fb7185", transparent: true, opacity: 0.12, depthWrite: false }),
    );
    zone.rotation.x = -Math.PI / 2;
    zone.position.set(x, 0.5, -1150);
    group.add(zone);
    const t = floorText(`BOMB SITE ${label}`, "#fb7185", 260);
    t.position.set(x, 0.6, -1000);
    group.add(t);
  }

  for (const l of WORLD_LABELS) {
    const s = makeTextSprite(l.text, { sub: l.sub, size: l.size, color: l.color });
    s.position.set(...l.pos);
    group.add(s);
  }
  return { group, meshes };
}

/** Axis-aligned slab test: entry/exit distance of a ray through a box (or null). */
export function rayBox(origin: THREE.Vector3, dir: THREE.Vector3, b: WorldBox): [number, number] | null {
  let tmin = -Infinity;
  let tmax = Infinity;
  for (const axis of ["x", "y", "z"] as const) {
    const o = origin[axis];
    const d = dir[axis];
    const lo = b.min[axis];
    const hi = b.max[axis];
    if (Math.abs(d) < 1e-9) {
      if (o < lo || o > hi) return null;
    } else {
      let t1 = (lo - o) / d;
      let t2 = (hi - o) / d;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }
  }
  if (tmax < 0) return null;
  return [Math.max(0, tmin), tmax];
}

/**
 * Grenades with Source-like physics: gravity 0.4 × sv_gravity (= 320 u/s²), elasticity 0.45,
 * throw speed 750 × 0.9 scaled by throw strength (left click 1.0, right click 0.3, both 0.65,
 * as CS:GO lerps 0.3..1.0), +1.25 × player velocity, and the CS:GO 10° upward pitch bias.
 * Effects are simplified (flagged in NOTES): HE radius = damage × 3.5 with a Gaussian falloff,
 * flash blindness from view angle and line of sight, 18 s smoke, 7 s fire at 40 dps, 15 s decoy.
 */
import * as THREE from "three";
import { rayBox, type WorldBox } from "./world";
import type { Effects } from "./effects";
import type { Bot } from "./bots";

export type GrenadeId = "hegrenade" | "flashbang" | "smokegrenade" | "molotov" | "incgrenade" | "decoy";

export const NADE = {
  gravity: 320,
  elasticity: 0.45,
  throwSpeed: 750,
  fuse: 1.5,
  smokeLife: 18,
  smokeRadius: 144,
  fireLife: 7,
  fireRadius: 120,
  fireDps: 40,
  decoyLife: 15,
  flashMax: 4.9,
};

const COLORS: Record<GrenadeId, string> = {
  hegrenade: "#4ade80",
  flashbang: "#e5e7eb",
  smokegrenade: "#94a3b8",
  molotov: "#f97316",
  incgrenade: "#fb923c",
  decoy: "#a78bfa",
};

export const GRENADE_LABEL: Record<GrenadeId, string> = {
  hegrenade: "HE Grenade",
  flashbang: "Flashbang",
  smokegrenade: "Smoke",
  molotov: "Molotov",
  incgrenade: "Incendiary",
  decoy: "Decoy",
};

interface Live {
  id: GrenadeId;
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  born: number;
  stillSince: number | null;
  detonated: boolean;
  trail: THREE.Vector3[];
  trailLine: THREE.Line;
}

interface Area {
  kind: "smoke" | "fire" | "decoy";
  pos: THREE.Vector3;
  born: number;
  life: number;
  obj: THREE.Group;
  lastTick: number;
}

export interface GrenadeContext {
  bots: Bot[];
  eye: THREE.Vector3;
  viewDir: THREE.Vector3;
  onDamage: (bot: Bot, damage: number, source: GrenadeId, point: THREE.Vector3) => void;
  onFlash: (seconds: number) => void;
  onEvent: (text: string) => void;
}

export function throwVelocity(dir: THREE.Vector3, playerVel: THREE.Vector3, strength: number): THREE.Vector3 {
  // Pitch bias: ang = -10 + ang * (100/90) (Source pitch convention, + is down).
  const pitchDown = -Math.asin(Math.max(-1, Math.min(1, dir.y))) * (180 / Math.PI);
  const biased = -10 + pitchDown * (100 / 90);
  const yaw = Math.atan2(dir.x, dir.z);
  const p = (-biased * Math.PI) / 180;
  const v = new THREE.Vector3(Math.sin(yaw) * Math.cos(p), Math.sin(p), Math.cos(yaw) * Math.cos(p));
  const speed = Math.min(750, Math.max(15, NADE.throwSpeed * 0.9)) * (0.3 + 0.7 * strength);
  return v.multiplyScalar(speed).addScaledVector(playerVel, 1.25);
}

export class Grenades {
  group = new THREE.Group();
  private live: Live[] = [];
  private areas: Area[] = [];
  private previewLine: THREE.Line;
  showTrails = true;

  constructor(private boxes: WorldBox[], private effects: Effects) {
    this.previewLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineDashedMaterial({ color: "#22d3ee", dashSize: 8, gapSize: 6, transparent: true, opacity: 0.9 }),
    );
    this.previewLine.visible = false;
    this.previewLine.raycast = () => undefined;
    this.group.add(this.previewLine);
  }

  /** Smoke clouds currently blocking sight (for the aim-intel readout). */
  smokes(): { pos: THREE.Vector3; radius: number }[] {
    return this.areas.filter((a) => a.kind === "smoke").map((a) => ({ pos: a.pos, radius: NADE.smokeRadius }));
  }

  private collide(p: THREE.Vector3, r: number): WorldBox | null {
    for (const b of this.boxes) {
      if (p.x + r > b.min.x && p.x - r < b.max.x && p.y + r > b.min.y && p.y - r < b.max.y && p.z + r > b.min.z && p.z - r < b.max.z) return b;
    }
    return null;
  }

  /** Integrate one grenade step; returns true if it bounced off the ground this step. */
  private integrate(pos: THREE.Vector3, vel: THREE.Vector3, dt: number): { ground: boolean; bounced: boolean } {
    const steps = Math.max(1, Math.ceil((vel.length() * dt) / 2));
    const h = dt / steps;
    let ground = false;
    let bounced = false;
    for (let s = 0; s < steps; s += 1) {
      vel.y -= NADE.gravity * h;
      for (const axis of ["x", "y", "z"] as const) {
        const before = pos[axis];
        pos[axis] += vel[axis] * h;
        if (this.collide(pos, 2)) {
          pos[axis] = before;
          if (axis === "y" && vel.y < 0) ground = true;
          vel[axis] = -vel[axis] * NADE.elasticity;
          if (axis === "y") {
            vel.x *= 0.8;
            vel.z *= 0.8;
          }
          bounced = true;
        }
      }
    }
    return { ground, bounced };
  }

  predict(origin: THREE.Vector3, dir: THREE.Vector3, playerVel: THREE.Vector3, strength: number) {
    const pos = origin.clone();
    const vel = throwVelocity(dir, playerVel, strength);
    const pts = [pos.clone()];
    for (let i = 0; i < 180; i += 1) {
      this.integrate(pos, vel, 1 / 60);
      if (i % 2 === 0) pts.push(pos.clone());
      if (vel.lengthSq() < 4) break;
    }
    this.previewLine.geometry.dispose();
    this.previewLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    this.previewLine.computeLineDistances();
    this.previewLine.visible = true;
  }

  hidePreview() {
    this.previewLine.visible = false;
  }

  throw(id: GrenadeId, origin: THREE.Vector3, dir: THREE.Vector3, playerVel: THREE.Vector3, strength: number, now: number) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(3, 10, 8),
      new THREE.MeshStandardMaterial({ color: COLORS[id], emissive: COLORS[id], emissiveIntensity: 0.4 }),
    );
    mesh.raycast = () => undefined;
    mesh.position.copy(origin);
    const trailLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: COLORS[id], transparent: true, opacity: 0.8 }));
    trailLine.raycast = () => undefined;
    this.group.add(mesh, trailLine);
    this.live.push({
      id,
      mesh,
      pos: origin.clone(),
      vel: throwVelocity(dir, playerVel, strength),
      born: now,
      stillSince: null,
      detonated: false,
      trail: [origin.clone()],
      trailLine,
    });
  }

  private lineOfSight(a: THREE.Vector3, b: THREE.Vector3): boolean {
    const dir = b.clone().sub(a);
    const len = dir.length();
    dir.normalize();
    for (const box of this.boxes) {
      if (box.kind === "floor") continue;
      const hit = rayBox(a, dir, box);
      if (hit && hit[0] > 0.5 && hit[0] < len - 0.5) return false;
    }
    return true;
  }

  private detonate(g: Live, now: number, ctx: GrenadeContext) {
    g.detonated = true;
    const p = g.pos.clone();
    if (g.id === "hegrenade") {
      const dmg = 99;
      const radius = dmg * 3.5;
      this.effects.ring(p, radius, "#4ade80", now, 0.8);
      this.effects.ring(p, radius * 0.35, "#fde68a", now, 0.5);
      for (const bot of ctx.bots) {
        if (!bot.alive) continue;
        const c = bot.group.position.clone().setY(bot.group.position.y + 40);
        const d = c.distanceTo(p);
        if (d > radius || !this.lineOfSight(p, c)) continue;
        const sigma = radius / 3;
        const raw = dmg * Math.exp(-(d * d) / (2 * sigma * sigma));
        if (raw >= 1) ctx.onDamage(bot, raw, g.id, c);
      }
      ctx.onEvent(`HE detonated (radius ${Math.round(radius)} u)`);
    } else if (g.id === "flashbang") {
      this.effects.ring(p, 60, "#ffffff", now, 0.3);
      const toFlash = p.clone().sub(ctx.eye);
      const dist = toFlash.length();
      if (this.lineOfSight(ctx.eye, p) && dist < 3000) {
        const dot = toFlash.normalize().dot(ctx.viewDir);
        const facing = dot > 0.6 ? 1 : dot > 0 ? 0.6 : 0.25;
        const distK = Math.max(0, 1 - dist / 3000);
        const secs = NADE.flashMax * facing * (0.35 + 0.65 * distK);
        ctx.onFlash(secs);
        ctx.onEvent(`Flashed for ${secs.toFixed(1)} s`);
      } else ctx.onEvent("Flash popped (no line of sight)");
    } else if (g.id === "smokegrenade") {
      const obj = new THREE.Group();
      const mat = new THREE.MeshLambertMaterial({ color: "#b8bec7", transparent: true, opacity: 0.92, depthWrite: true });
      for (let i = 0; i < 16; i += 1) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(55 + Math.random() * 35, 12, 10), mat);
        const a = (i / 16) * Math.PI * 2;
        const r = i === 0 ? 0 : 60 + Math.random() * 50;
        s.position.set(Math.cos(a) * r, 40 + Math.random() * 70, Math.sin(a) * r);
        s.raycast = () => undefined;
        obj.add(s);
      }
      obj.position.copy(p).setY(Math.max(0, p.y - 8));
      this.group.add(obj);
      this.areas.push({ kind: "smoke", pos: p, born: now, life: NADE.smokeLife, obj, lastTick: now });
      ctx.onEvent("Smoke deployed (18 s)");
    } else if (g.id === "molotov" || g.id === "incgrenade") {
      const obj = new THREE.Group();
      const disc = new THREE.Mesh(
        new THREE.CircleGeometry(NADE.fireRadius, 40),
        new THREE.MeshBasicMaterial({ color: g.id === "molotov" ? "#f97316" : "#fb923c", transparent: true, opacity: 0.55, depthWrite: false }),
      );
      disc.rotation.x = -Math.PI / 2;
      disc.raycast = () => undefined;
      obj.add(disc);
      for (let i = 0; i < 24; i += 1) {
        const f = new THREE.Mesh(new THREE.ConeGeometry(8, 30, 6), new THREE.MeshBasicMaterial({ color: i % 2 ? "#fbbf24" : "#ef4444", transparent: true, opacity: 0.85 }));
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * NADE.fireRadius * 0.9;
        f.position.set(Math.cos(a) * r, 15, Math.sin(a) * r);
        f.raycast = () => undefined;
        obj.add(f);
      }
      obj.position.copy(p).setY(p.y - 1);
      this.group.add(obj);
      this.areas.push({ kind: "fire", pos: p, born: now, life: NADE.fireLife, obj, lastTick: now });
      ctx.onEvent(`${GRENADE_LABEL[g.id]} fire (7 s, ${NADE.fireDps} dps)`);
    } else if (g.id === "decoy") {
      const obj = new THREE.Group();
      this.group.add(obj);
      this.areas.push({ kind: "decoy", pos: p, born: now, life: NADE.decoyLife, obj, lastTick: now });
      ctx.onEvent("Decoy active (15 s of fake gunfire)");
    }
  }

  update(dt: number, now: number, ctx: GrenadeContext) {
    for (const g of this.live) {
      if (g.detonated) continue;
      const { ground } = this.integrate(g.pos, g.vel, dt);
      g.mesh.position.copy(g.pos);
      if (this.showTrails && g.trail.length < 400) {
        g.trail.push(g.pos.clone());
        g.trailLine.geometry.dispose();
        g.trailLine.geometry = new THREE.BufferGeometry().setFromPoints(g.trail);
      }
      const age = now - g.born;
      const still = g.vel.lengthSq() < 100;
      if (still && g.stillSince === null) g.stillSince = now;
      if (!still) g.stillSince = null;
      if (g.id === "hegrenade" || g.id === "flashbang") {
        if (age >= NADE.fuse) this.detonate(g, now, ctx);
      } else if (g.id === "molotov" || g.id === "incgrenade") {
        if (ground || age >= 2) this.detonate(g, now, ctx);
      } else if (g.stillSince !== null && (g.id === "decoy" || age > 1.5)) {
        this.detonate(g, now, ctx);
      } else if (age > 8) this.detonate(g, now, ctx);
    }
    this.live = this.live.filter((g) => {
      if (!g.detonated) return true;
      this.group.remove(g.mesh);
      g.mesh.geometry.dispose();
      setTimeout(() => {
        this.group.remove(g.trailLine);
        g.trailLine.geometry.dispose();
      }, 4000);
      return false;
    });
    for (const a of this.areas) {
      const age = now - a.born;
      if (a.kind === "smoke") {
        const k = age < 0.6 ? age / 0.6 : age > a.life - 2 ? Math.max(0, (a.life - age) / 2) : 1;
        a.obj.scale.setScalar(0.3 + 0.7 * Math.min(1, age / 0.6));
        a.obj.children.forEach((c) => (((c as THREE.Mesh).material as THREE.Material).opacity = 0.92 * k));
      } else if (a.kind === "fire") {
        a.obj.children.forEach((c, i) => {
          if (i > 0) c.scale.y = 0.6 + 0.6 * Math.abs(Math.sin(now * 9 + i));
        });
        if (now - a.lastTick >= 0.25) {
          a.lastTick = now;
          for (const bot of ctx.bots) {
            if (!bot.alive) continue;
            const bp = bot.group.position;
            if (Math.hypot(bp.x - a.pos.x, bp.z - a.pos.z) < NADE.fireRadius && Math.abs(bp.y - a.pos.y) < 60)
              ctx.onDamage(bot, NADE.fireDps * 0.25, "molotov", bp.clone().setY(bp.y + 30));
          }
        }
      } else if (a.kind === "decoy" && now - a.lastTick > 0.7) {
        a.lastTick = now;
        this.effects.ring(a.pos, 40, "#a78bfa", now, 0.4);
      }
    }
    this.areas = this.areas.filter((a) => {
      if (now - a.born < a.life) return true;
      this.group.remove(a.obj);
      return false;
    });
  }

  clear() {
    for (const g of this.live) this.group.remove(g.mesh, g.trailLine);
    for (const a of this.areas) this.group.remove(a.obj);
    this.live = [];
    this.areas = [];
  }
}

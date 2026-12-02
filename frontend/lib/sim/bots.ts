/**
 * Training bots: simple humanoids whose visible parts ARE the hitboxes (head, chest, stomach,
 * arms, legs), sized for a 72-unit CS:GO player model. Bots do not shoot back.
 */
import * as THREE from "three";
import type { Hitgroup, Side } from "../types";
import type { BotSpawn } from "./world";

export type ArmorSetting = "none" | "kevlar" | "helmet";

const HITBOX_COLORS: Record<Hitgroup, string> = {
  head: "#fb7185",
  chest: "#fbbf24",
  stomach: "#a78bfa",
  arm: "#38bdf8",
  leg: "#34d399",
};

export class Bot {
  group = new THREE.Group();
  upper = new THREE.Group();
  legs: THREE.Mesh[] = [];
  parts: THREE.Mesh[] = [];
  hp = 100;
  armor = 0;
  helmet = false;
  alive = true;
  respawnAt = 0;
  crouch = 0;
  phase = Math.random() * Math.PI * 2;
  base: THREE.Vector3;
  facing: number;
  lastHitAt = 0;
  private helmetMesh: THREE.Mesh;
  private teamMat: THREE.MeshStandardMaterial;
  private normalMats = new Map<THREE.Mesh, THREE.Material>();

  constructor(public spawn: BotSpawn, public side: Side) {
    this.base = new THREE.Vector3(...spawn.pos);
    this.facing = spawn.yaw;
    const team = side === "T" ? "#b89660" : "#4f74a8";
    this.teamMat = new THREE.MeshStandardMaterial({ color: team, roughness: 0.8 });
    const dark = new THREE.MeshStandardMaterial({ color: side === "T" ? "#6d5636" : "#2c4569", roughness: 0.85 });
    const skin = new THREE.MeshStandardMaterial({ color: "#d8b08a", roughness: 0.7 });

    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, hit: Hitgroup, pos: [number, number, number], parent: THREE.Object3D) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(...pos);
      m.castShadow = true;
      m.userData.bot = this;
      m.userData.hitgroup = hit;
      parent.add(m);
      this.parts.push(m);
      this.normalMats.set(m, mat);
      return m;
    };
    // Legs (pivot at hip so crouching can shorten them).
    for (const x of [-6, 6]) {
      const geo = new THREE.BoxGeometry(11, 32, 12);
      geo.translate(0, -16, 0);
      const leg = add(geo, dark, "leg", [x, 32, 0], this.group);
      this.legs.push(leg);
    }
    this.group.add(this.upper);
    add(new THREE.BoxGeometry(26, 10, 14), dark, "stomach", [0, 37, 0], this.upper);
    add(new THREE.BoxGeometry(30, 16, 16), this.teamMat, "chest", [0, 50, 0], this.upper);
    for (const x of [-19, 19]) add(new THREE.BoxGeometry(7, 22, 8), this.teamMat, "arm", [x, 47, 0], this.upper);
    add(new THREE.SphereGeometry(6.5, 16, 12), skin, "head", [0, 65, 0], this.upper);
    // Helmet shell is cosmetic; the head sphere stays the hitbox.
    this.helmetMesh = new THREE.Mesh(
      new THREE.SphereGeometry(7.1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: "#3b4252", roughness: 0.5, metalness: 0.3 }),
    );
    this.helmetMesh.position.set(0, 66, 0);
    this.helmetMesh.raycast = () => undefined;
    this.upper.add(this.helmetMesh);
    // Rifle silhouette pointing forward (-z), not a hitbox.
    const gun = new THREE.Mesh(new THREE.BoxGeometry(3, 4, 30), new THREE.MeshStandardMaterial({ color: "#1f242c" }));
    gun.position.set(8, 50, -16);
    gun.raycast = () => undefined;
    this.upper.add(gun);

    this.group.position.copy(this.base);
    this.group.rotation.y = this.facing;
  }

  setArmor(setting: ArmorSetting) {
    this.armor = setting === "none" ? 0 : 100;
    this.helmet = setting === "helmet";
    this.helmetMesh.visible = this.helmet;
  }

  reset(setting: ArmorSetting) {
    this.hp = 100;
    this.alive = true;
    this.setArmor(setting);
    this.group.visible = true;
    this.group.rotation.z = 0;
  }

  showHitboxes(on: boolean) {
    for (const m of this.parts) {
      const hit = m.userData.hitgroup as Hitgroup;
      m.material = on
        ? new THREE.MeshBasicMaterial({ color: HITBOX_COLORS[hit], transparent: true, opacity: 0.85 })
        : (this.normalMats.get(m) as THREE.Material);
    }
  }

  /** World position of the head centre (for spectate follow / aim intel). */
  headPosition(target = new THREE.Vector3()): THREE.Vector3 {
    return target.set(0, 65 - 18 * this.crouch, 0).applyMatrix4(this.group.matrixWorld);
  }

  update(dt: number, t: number, playerPos: THREE.Vector3, moving: boolean, armor: ArmorSetting) {
    if (!this.alive) {
      // Fall-over animation, then respawn.
      this.group.rotation.z = Math.min(Math.PI / 2, this.group.rotation.z + dt * 6);
      if (t >= this.respawnAt) this.reset(armor);
      return;
    }
    const s = this.spawn;
    let offset = 0;
    let crouchTarget = 0;
    if (moving) {
      if (s.behavior === "strafe") {
        // ADAD-style: move, stop briefly, reverse.
        const cycle = (t * 0.6 + this.phase) % (Math.PI * 2);
        offset = Math.sin(cycle) * (s.strafe ?? 100);
      } else if (s.behavior === "peek") {
        const cycle = (t * 0.8 + this.phase) % 4;
        offset = (cycle < 1.2 ? Math.sin((cycle / 1.2) * Math.PI) : 0) * (s.strafe ?? 60);
        crouchTarget = cycle > 2.6 && cycle < 3.4 ? 1 : 0;
      }
    }
    if (s.behavior === "crouch") crouchTarget = 1;
    this.crouch += (crouchTarget - this.crouch) * Math.min(1, dt * 8);
    // Strafe along the bot's local x axis.
    const side = new THREE.Vector3(Math.cos(this.facing), 0, -Math.sin(this.facing));
    this.group.position.copy(this.base).addScaledVector(side, offset);
    // Face the player (yaw only), like a bot holding an angle.
    const dx = playerPos.x - this.group.position.x;
    const dz = playerPos.z - this.group.position.z;
    this.group.rotation.y = Math.atan2(-dx, -dz);
    // Crouch: shorten legs, lower the upper body by 18 units (72 -> 54).
    for (const leg of this.legs) {
      leg.scale.y = 1 - this.crouch * 0.56;
      leg.position.y = 32 - 18 * this.crouch;
    }
    this.upper.position.y = -18 * this.crouch;
  }

  /** Place the model manually (used for the player's own third-person body). */
  pose(pos: THREE.Vector3, yaw: number, crouch: number) {
    this.crouch = crouch;
    this.group.position.copy(pos);
    this.group.rotation.y = yaw;
    for (const leg of this.legs) {
      leg.scale.y = 1 - crouch * 0.56;
      leg.position.y = 32 - 18 * crouch;
    }
    this.upper.position.y = -18 * crouch;
  }

  /** Apply damage; returns true if this hit killed the bot. */
  damage(health: number, armorLoss: number, t: number): boolean {
    if (!this.alive) return false;
    this.hp = Math.max(0, this.hp - health);
    this.armor = Math.max(0, this.armor - armorLoss);
    this.lastHitAt = t;
    if (this.hp <= 0) {
      this.alive = false;
      this.respawnAt = t + 2;
      return true;
    }
    return false;
  }

  /** Forward vector (unit) the bot is facing, used for knife backstabs. */
  forward(): THREE.Vector3 {
    const y = this.group.rotation.y;
    return new THREE.Vector3(-Math.sin(y), 0, -Math.cos(y));
  }
}

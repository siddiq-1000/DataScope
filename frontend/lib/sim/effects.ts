/** Visual effects: bullet tracers, impact decals, floating damage numbers, muzzle flash. */
import * as THREE from "three";
import { makeTextSprite } from "./world";

interface Timed {
  obj: THREE.Object3D;
  born: number;
  life: number;
  kind: "tracer" | "decal" | "number" | "flash" | "ring";
  vel?: THREE.Vector3;
  persistent?: boolean;
}

const MAX_DECALS = 400;
const MAX_TRACERS = 600;

export class Effects {
  group = new THREE.Group();
  private items: Timed[] = [];
  private decalGeo = new THREE.PlaneGeometry(3, 3);
  private decalMat = new THREE.MeshBasicMaterial({ color: "#11151b", transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  private hitDecalMat = new THREE.MeshBasicMaterial({ color: "#fb7185", transparent: true, opacity: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  private penDecalMat = new THREE.MeshBasicMaterial({ color: "#fbbf24", transparent: true, opacity: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  /** Keep tracers until cleared (spray analysis). */
  persist = false;
  tracerLife = 1.6;

  tracer(from: THREE.Vector3, to: THREE.Vector3, now: number, color = "#fde68a", segments?: THREE.Vector3[]) {
    const pts = segments && segments.length > 1 ? segments : [from, to];
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95 });
    const line = new THREE.Line(geo, mat);
    line.raycast = () => undefined;
    this.group.add(line);
    this.items.push({ obj: line, born: now, life: this.tracerLife, kind: "tracer", persistent: this.persist });
    this.trim("tracer", MAX_TRACERS);
  }

  decal(point: THREE.Vector3, normal: THREE.Vector3, now: number, kind: "wall" | "hit" | "pen" = "wall") {
    const mat = kind === "hit" ? this.hitDecalMat : kind === "pen" ? this.penDecalMat : this.decalMat;
    const m = new THREE.Mesh(this.decalGeo, mat);
    m.position.copy(point).addScaledVector(normal, 0.15);
    m.lookAt(point.clone().add(normal));
    m.raycast = () => undefined;
    this.group.add(m);
    this.items.push({ obj: m, born: now, life: 30, kind: "decal", persistent: this.persist });
    this.trim("decal", MAX_DECALS);
  }

  damageNumber(point: THREE.Vector3, text: string, color: string, now: number) {
    const s = makeTextSprite(text, { size: 14, color });
    s.position.copy(point);
    (s.material as THREE.SpriteMaterial).depthTest = false;
    s.renderOrder = 10;
    this.group.add(s);
    this.items.push({ obj: s, born: now, life: 1.1, kind: "number", vel: new THREE.Vector3(0, 40, 0) });
  }

  muzzleFlash(point: THREE.Vector3, now: number) {
    const light = new THREE.PointLight("#ffcf7a", 2.5, 300, 2);
    light.position.copy(point);
    this.group.add(light);
    this.items.push({ obj: light, born: now, life: 0.05, kind: "flash" });
  }

  ring(point: THREE.Vector3, radius: number, color: string, now: number, life = 0.6) {
    const geo = new THREE.RingGeometry(radius * 0.92, radius, 48);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.copy(point).setY(point.y + 1);
    m.raycast = () => undefined;
    this.group.add(m);
    this.items.push({ obj: m, born: now, life, kind: "ring" });
  }

  setPersist(on: boolean) {
    this.persist = on;
    for (const it of this.items) if (it.kind === "tracer" || it.kind === "decal") it.persistent = on;
  }

  clear() {
    for (const it of this.items) this.dispose(it);
    this.items = [];
  }

  private trim(kind: Timed["kind"], max: number) {
    const of = this.items.filter((i) => i.kind === kind);
    if (of.length <= max) return;
    const drop = new Set(of.slice(0, of.length - max));
    this.items = this.items.filter((i) => {
      if (drop.has(i)) {
        this.dispose(i);
        return false;
      }
      return true;
    });
  }

  private dispose(it: Timed) {
    this.group.remove(it.obj);
    const o = it.obj as THREE.Mesh;
    if (it.kind === "tracer" || it.kind === "ring") {
      o.geometry?.dispose();
      (o.material as THREE.Material)?.dispose();
    } else if (it.kind === "number") {
      const mat = (it.obj as THREE.Sprite).material as THREE.SpriteMaterial;
      mat.map?.dispose();
      mat.dispose();
    }
  }

  update(now: number, dt: number) {
    this.items = this.items.filter((it) => {
      const age = now - it.born;
      if (!it.persistent && age > it.life) {
        this.dispose(it);
        return false;
      }
      const k = it.persistent ? 1 : Math.max(0, 1 - age / it.life);
      if (it.kind === "tracer" || it.kind === "ring") {
        ((it.obj as THREE.Line).material as THREE.Material).opacity = 0.2 + 0.75 * k;
      } else if (it.kind === "number" && it.vel) {
        it.obj.position.addScaledVector(it.vel, dt);
        ((it.obj as THREE.Sprite).material as THREE.SpriteMaterial).opacity = k;
      }
      return true;
    });
  }
}

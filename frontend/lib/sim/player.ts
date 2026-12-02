/**
 * Source-engine style player movement in units/s, using CS:GO's default movement cvars:
 *   sv_accelerate 5.5, sv_friction 5.2, sv_stopspeed 80, sv_airaccelerate 12 (wish speed
 *   capped at 30 in the air, which is what makes air-strafing work), sv_gravity 800,
 *   jump impulse 301.993 u/s (=> ~57 u standing jump). Walking (shift) = 52 % speed,
 *   crouching = 34 % speed. Hull 32 x 72 units (54 crouched), eyes at 64 (46 crouched).
 * Crouching in the air tucks the legs 9 units (simplification) so ~66 u boxes can be cleared.
 */
import * as THREE from "three";
import { STEP_HEIGHT, type WorldBox } from "./world";

export const MOVE = {
  accelerate: 5.5,
  airAccelerate: 12,
  airWishCap: 30,
  friction: 5.2,
  stopSpeed: 80,
  gravity: 800,
  jumpImpulse: 301.993,
  walkScale: 0.52,
  duckScale: 0.34,
  halfWidth: 16,
  standHeight: 72,
  duckHeight: 54,
  standEye: 64,
  duckEye: 46,
  airDuckLift: 9,
};

export interface MoveInput {
  forward: number; // -1..1
  right: number; // -1..1
  jump: boolean;
  duck: boolean;
  walk: boolean;
}

export class PlayerBody {
  pos = new THREE.Vector3(); // feet
  vel = new THREE.Vector3();
  onGround = false;
  ducked = false;
  duckAmount = 0; // 0 standing .. 1 fully ducked (eye smoothing)
  jumpHeld = false;
  lastJumpApex = 0;
  private jumpStartY = 0;
  private peakY = 0;
  airborne = false;
  landedAt = 0;
  lastJumpHeight = 0;

  constructor(private boxes: WorldBox[]) {}

  get height(): number {
    return this.ducked ? MOVE.duckHeight : MOVE.standHeight;
  }

  eyeHeight(): number {
    return MOVE.standEye + (MOVE.duckEye - MOVE.standEye) * this.duckAmount;
  }

  speed2D(): number {
    return Math.hypot(this.vel.x, this.vel.z);
  }

  private overlaps(px: number, py: number, pz: number, h: number): WorldBox | null {
    const hw = MOVE.halfWidth;
    for (const b of this.boxes) {
      if (
        px + hw > b.min.x &&
        px - hw < b.max.x &&
        pz + hw > b.min.z &&
        pz - hw < b.max.z &&
        py + h > b.min.y &&
        py < b.max.y
      ) {
        return b;
      }
    }
    return null;
  }

  teleport(p: THREE.Vector3) {
    this.pos.copy(p);
    this.vel.set(0, 0, 0);
    this.onGround = false;
  }

  /** Advance the body. `yaw` = view yaw (radians), `maxSpeed` = weapon speed in u/s. */
  step(dt: number, yaw: number, input: MoveInput, maxSpeed: number, now: number) {
    // Ducking: going down is instant for the hull, standing up needs head room.
    if (input.duck && !this.ducked) {
      this.ducked = true;
      if (!this.onGround) this.pos.y += MOVE.airDuckLift; // tuck legs mid-air
    } else if (!input.duck && this.ducked) {
      const lift = this.onGround ? 0 : -MOVE.airDuckLift;
      if (!this.overlaps(this.pos.x, this.pos.y + lift, this.pos.z, MOVE.standHeight)) {
        this.ducked = false;
        this.pos.y = Math.max(0, this.pos.y + lift);
      }
    }
    const target = this.ducked ? 1 : 0;
    this.duckAmount += (target - this.duckAmount) * Math.min(1, dt * 12);

    // Wish direction in the horizontal plane.
    const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const wish = new THREE.Vector3()
      .addScaledVector(fwd, input.forward)
      .addScaledVector(right, input.right);
    let wishSpeed = 0;
    if (wish.lengthSq() > 0) {
      wish.normalize();
      wishSpeed = maxSpeed;
      if (this.ducked && this.onGround) wishSpeed *= MOVE.duckScale;
      else if (input.walk) wishSpeed *= MOVE.walkScale;
    }

    // Jump (needs a fresh press, like CS:GO without autobhop).
    if (input.jump && !this.jumpHeld && this.onGround) {
      this.vel.y = MOVE.jumpImpulse;
      this.onGround = false;
      this.jumpStartY = this.pos.y;
      this.peakY = this.pos.y;
      this.airborne = true;
    }
    this.jumpHeld = input.jump;

    if (this.onGround) {
      // Friction
      const speed = this.speed2D();
      if (speed > 0.1) {
        const control = Math.max(speed, MOVE.stopSpeed);
        const drop = control * MOVE.friction * dt;
        const scale = Math.max(0, speed - drop) / speed;
        this.vel.x *= scale;
        this.vel.z *= scale;
      } else {
        this.vel.x = 0;
        this.vel.z = 0;
      }
      this.accelerate(wish, wishSpeed, MOVE.accelerate, dt, wishSpeed);
    } else {
      this.accelerate(wish, Math.min(wishSpeed, MOVE.airWishCap), MOVE.airAccelerate, dt, wishSpeed);
    }
    // Source applies half of the gravity before the move and half after (exact parabola).
    const airborneNow = !this.onGround;
    if (airborneNow) this.vel.y -= MOVE.gravity * dt * 0.5;

    // Integrate axis by axis with step-up.
    this.moveHorizontal("x", this.vel.x * dt);
    this.moveHorizontal("z", this.vel.z * dt);
    this.moveVertical(this.vel.y * dt);
    if (airborneNow && !this.onGround) this.vel.y -= MOVE.gravity * dt * 0.5;

    if (!this.onGround) {
      this.peakY = Math.max(this.peakY, this.pos.y);
      // Ground probe: still standing on something?
    } else if (this.airborne) {
      this.airborne = false;
      this.lastJumpHeight = Math.max(0, this.peakY - this.jumpStartY);
      this.landedAt = now;
    }
    if (this.onGround && !this.overlaps(this.pos.x, this.pos.y - 1, this.pos.z, this.height)) {
      // Walked off a ledge.
      this.onGround = false;
    }
    if (this.pos.y < -200) this.pos.y = 0;
  }

  private accelerate(wish: THREE.Vector3, wishSpeed: number, accel: number, dt: number, fullWish: number) {
    if (wishSpeed <= 0) return;
    const current = this.vel.x * wish.x + this.vel.z * wish.z;
    const add = wishSpeed - current;
    if (add <= 0) return;
    const accelSpeed = Math.min(accel * dt * fullWish, add);
    this.vel.x += accelSpeed * wish.x;
    this.vel.z += accelSpeed * wish.z;
  }

  private moveHorizontal(axis: "x" | "z", delta: number) {
    if (delta === 0) return;
    const h = this.height;
    this.pos[axis] += delta;
    const hit = this.overlaps(this.pos.x, this.pos.y, this.pos.z, h);
    if (!hit) return;
    // Step up onto low obstacles (stairs, 18-unit boxes) when grounded.
    const rise = hit.max.y - this.pos.y;
    if (this.onGround && rise > 0 && rise <= STEP_HEIGHT && !this.overlaps(this.pos.x, hit.max.y + 0.01, this.pos.z, h)) {
      this.pos.y = hit.max.y + 0.01;
      return;
    }
    const hw = MOVE.halfWidth;
    if (delta > 0) this.pos[axis] = hit.min[axis] - hw - 0.01;
    else this.pos[axis] = hit.max[axis] + hw + 0.01;
    this.vel[axis] = 0;
  }

  private moveVertical(delta: number) {
    const h = this.height;
    this.pos.y += delta;
    const hit = this.overlaps(this.pos.x, this.pos.y, this.pos.z, h);
    if (!hit) {
      if (delta !== 0) this.onGround = false;
      return;
    }
    if (delta < 0) {
      this.pos.y = hit.max.y;
      this.onGround = true;
      this.vel.y = 0;
    } else {
      this.pos.y = hit.min.y - h - 0.01;
      this.vel.y = Math.min(0, this.vel.y);
    }
  }
}

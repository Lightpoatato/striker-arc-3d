import { BALL_RADIUS, GRAVITY } from './constants';
import { BallState } from './types';

export interface StepBallOptions {
  dragCoeff?: number;
  magnusCoeff?: number;
  groundFriction?: number;
  restitution?: number;
}

export function stepBallPhysics(state: BallState, dt: number, opts: StepBallOptions = {}): void {
  if (!state.active) return;

  const dragCoeff = opts.dragCoeff ?? 0.028;
  const magnusCoeff = opts.magnusCoeff ?? 0.052;
  const groundFriction = opts.groundFriction ?? 1.65;
  const restitution = opts.restitution ?? 0.56;

  if (!state.isRolling) {
    // Air drag
    const speed = Math.hypot(state.vel.x, state.vel.y, state.vel.z);
    if (speed > 0.001) {
      const drag = dragCoeff * speed * dt;
      state.vel.x -= state.vel.x * drag;
      state.vel.y -= state.vel.y * drag;
      state.vel.z -= state.vel.z * drag;
    }

    // Magnus effect (omega x vel)
    const mx = state.omega.y * state.vel.z - state.omega.z * state.vel.y;
    const my = state.omega.z * state.vel.x - state.omega.x * state.vel.z;
    const mz = state.omega.x * state.vel.y - state.omega.y * state.vel.x;

    state.vel.x += mx * magnusCoeff * dt;
    state.vel.y += my * magnusCoeff * dt;
    state.vel.z += mz * magnusCoeff * dt;

    // Gravity
    state.vel.y += GRAVITY * dt;

    // Integrate position
    state.pos.x += state.vel.x * dt;
    state.pos.y += state.vel.y * dt;
    state.pos.z += state.vel.z * dt;

    // Spin decay
    const spinDecay = Math.exp(-0.22 * dt);
    state.omega.x *= spinDecay;
    state.omega.y *= spinDecay;
    state.omega.z *= spinDecay;

    // Ground bounce
    if (state.pos.y < BALL_RADIUS) {
      state.pos.y = BALL_RADIUS;
      if (state.vel.y < -0.65) {
        state.vel.y = -state.vel.y * restitution;
        state.bounces += 1;
        // Spin kick on bounce
        state.vel.x += state.omega.y * 0.04;
        state.vel.z += state.omega.x * 0.03;
        state.vel.x *= 0.86;
        state.vel.z *= 0.86;
      } else {
        state.vel.y = 0;
        state.isRolling = true;
      }
    }
  } else {
    // Rolling on turf with slight curve from side spin
    state.pos.y = BALL_RADIUS;
    state.vel.x += state.omega.y * state.vel.z * 0.008 * dt;
    const f = Math.exp(-groundFriction * dt);
    state.vel.x *= f;
    state.vel.z *= f;
    state.omega.y *= f;
    state.omega.x *= f;

    state.pos.x += state.vel.x * dt;
    state.pos.z += state.vel.z * dt;
  }
}

export function predictTrajectory(
  startPos: { x: number; y: number; z: number },
  startVel: { x: number; y: number; z: number },
  omega: { x: number; y: number; z: number },
  steps = 48,
  dt = 1 / 60
): Array<{ x: number; y: number; z: number }> {
  const sim: BallState = {
    pos: { ...startPos },
    vel: { ...startVel },
    omega: { ...omega },
    isRolling: false,
    active: true,
    bounces: 0,
  };
  const pts: Array<{ x: number; y: number; z: number }> = [{ ...sim.pos }];
  for (let i = 0; i < steps; i++) {
    stepBallPhysics(sim, dt);
    pts.push({ ...sim.pos });
    if (sim.pos.z <= 0) break;
  }
  return pts;
}

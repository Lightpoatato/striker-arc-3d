import { HumanRig } from './rigs';
import { SkillMoveId } from './types';

export interface SkillFrameOutput {
  ballLateral: number; // local X offset relative to dribbler facing
  ballForward: number; // local Z offset ahead of dribbler
  ballLift: number; // extra Y height above BALL_RADIUS
  extraYaw: number; // extra Y rotation in radians
  moveLateral: number; // lateral burst speed multiplier
  moveForward: number; // forward burst speed multiplier
  goldenTrail: boolean;
}

/**
 * Applies keyframed animations for all 10 skill moves based on normalized progress t in [0, 1].
 */
export function applySkillMoveFrame(
  id: SkillMoveId,
  t: number,
  rig: HumanRig
): SkillFrameOutput {
  const out: SkillFrameOutput = {
    ballLateral: 0,
    ballForward: 0.85,
    ballLift: 0,
    extraYaw: 0,
    moveLateral: 0,
    moveForward: 1,
    goldenTrail: false,
  };

  const s = (a: number, b: number) => Math.max(0, Math.min(1, (t - a) / (b - a)));
  const ease = (x: number) => x * x * (3 - 2 * x);

  switch (id) {
    case 'body_feint': {
      // 0–0.4 drop right, 0.4–0.7 snap left & push ball, 0.7–1.0 burst forward
      if (t < 0.4) {
        const k = ease(s(0, 0.4));
        rig.torso.rotation.z = 0.35 * k;
        rig.torso.rotation.x = 0.18 * k;
        rig.pelvis.position.y = 0.96 - 0.1 * k;
        rig.legR.rotation.z = -0.28 * k;
        rig.armL.rotation.z = 0.45 * k;
        rig.armR.rotation.z = -0.45 * k;
        out.ballLateral = 0.18 * k;
        out.moveLateral = 0.6;
      } else if (t < 0.72) {
        const k = ease(s(0.4, 0.72));
        rig.torso.rotation.z = 0.35 - 0.6 * k;
        rig.pelvis.position.y = 0.86 + 0.1 * k;
        rig.legL.rotation.z = 0.25 * k;
        out.ballLateral = 0.18 - 0.56 * k;
        out.ballForward = 0.85 + 0.25 * k;
        out.moveLateral = -1.25;
        out.moveForward = 1.2;
      } else {
        const k = ease(s(0.72, 1));
        rig.torso.rotation.z = -0.25 * (1 - k);
        out.ballLateral = -0.38 * (1 - k);
        out.ballForward = 1.1 - 0.25 * k;
        out.moveForward = 1.35;
      }
      break;
    }

    case 'step_over': {
      if (t < 0.36) {
        const k = s(0, 0.36);
        const arc = k * Math.PI;
        rig.legR.rotation.x = -Math.sin(arc) * 0.72;
        rig.legR.rotation.z = -Math.cos(arc) * 0.32;
        rig.shinR.rotation.x = Math.sin(arc) * 0.55;
        rig.torso.rotation.x = 0.14 * Math.sin(arc);
        rig.armL.rotation.z = 0.42 * Math.sin(arc);
        out.ballForward = 0.8;
      } else if (t < 0.65) {
        const k = s(0.36, 0.65);
        const arc = k * Math.PI;
        rig.legL.rotation.x = -Math.sin(arc) * 0.62;
        rig.legL.rotation.z = Math.cos(arc) * 0.28;
        rig.torso.rotation.z = 0.22 * Math.sin(arc);
        out.ballLateral = -0.15 * k;
      } else {
        const k = ease(s(0.65, 1));
        rig.torso.rotation.z = -0.2 * (1 - k);
        out.ballLateral = -0.35 * (1 - k);
        out.ballForward = 1.05 - 0.2 * k;
        out.moveLateral = -0.85 * (1 - k);
        out.moveForward = 1.35;
      }
      break;
    }

    case 'la_croqueta': {
      if (t < 0.35) {
        const k = ease(s(0, 0.35));
        rig.pelvis.position.y = 0.96 - 0.09 * k;
        rig.torso.rotation.x = 0.2 * k;
        rig.legR.rotation.z = 0.22 * k;
        out.ballLateral = -0.46 * k;
        out.moveLateral = -0.7;
      } else if (t < 0.7) {
        const k = ease(s(0.35, 0.7));
        rig.pelvis.position.y = 0.87 + 0.09 * k;
        rig.legL.rotation.z = -0.24 * k;
        out.ballLateral = -0.46 + 0.72 * k;
        out.ballForward = 0.85 + 0.32 * k;
        out.moveLateral = 1.15;
        out.moveForward = 1.25;
      } else {
        const k = ease(s(0.7, 1));
        out.ballLateral = 0.26 * (1 - k);
        out.ballForward = 1.17 - 0.32 * k;
        out.moveForward = 1.3;
      }
      break;
    }

    case 'nutmeg_roll': {
      if (t < 0.36) {
        const k = ease(s(0, 0.36));
        rig.legR.rotation.x = -0.45 * k;
        rig.shinR.rotation.x = 0.3 * k;
        out.ballForward = 0.65;
      } else if (t < 0.7) {
        const k = ease(s(0.36, 0.7));
        rig.legR.rotation.x = -0.45 + 0.9 * k;
        out.ballForward = 0.65 + 1.45 * k; // crisp roll straight forward through legs
        out.moveLateral = 0.65;
        out.moveForward = 1.3;
      } else {
        const k = ease(s(0.7, 1));
        out.ballForward = 2.1 - 1.25 * k;
        out.moveForward = 1.45;
      }
      break;
    }

    case 'elastico': {
      if (t < 0.4) {
        const k = ease(s(0, 0.4));
        rig.torso.rotation.z = 0.26 * k;
        rig.legR.rotation.z = -0.35 * k;
        out.ballLateral = 0.56 * k;
        out.moveLateral = 0.55;
      } else if (t < 0.72) {
        const k = ease(s(0.4, 0.72));
        rig.torso.rotation.z = 0.26 - 0.56 * k;
        rig.legR.rotation.z = -0.35 + 0.7 * k;
        out.ballLateral = 0.56 - 1.05 * k;
        out.ballForward = 0.85 + 0.28 * k;
        out.moveLateral = -1.3;
        out.moveForward = 1.2;
      } else {
        const k = ease(s(0.72, 1));
        rig.torso.rotation.z = -0.3 * (1 - k);
        out.ballLateral = -0.49 * (1 - k);
        out.ballForward = 1.13 - 0.28 * k;
        out.moveForward = 1.35;
      }
      break;
    }

    case 'roulette_360': {
      out.extraYaw = t * Math.PI * 2;
      rig.armL.rotation.z = 0.75 * Math.sin(t * Math.PI);
      rig.armR.rotation.z = -0.75 * Math.sin(t * Math.PI);
      rig.pelvis.position.y = 0.96 - 0.07 * Math.sin(t * Math.PI);
      out.ballForward = 0.7 + 0.3 * Math.sin(t * Math.PI);
      out.ballLateral = Math.sin(t * Math.PI * 2) * 0.28;
      out.moveForward = 1.2;
      break;
    }

    case 'heel_to_heel': {
      if (t < 0.34) {
        const k = ease(s(0, 0.34));
        rig.torso.rotation.x = -0.16 * k;
        rig.legR.rotation.x = -0.35 * k;
        out.ballForward = 0.72;
      } else if (t < 0.68) {
        const k = ease(s(0.34, 0.68));
        rig.legL.rotation.x = 0.58 * k;
        rig.pelvis.position.y = 0.96 + Math.sin(k * Math.PI) * 0.2;
        out.ballForward = 0.72 + 1.25 * k;
        out.ballLift = Math.sin(k * Math.PI) * 0.28;
        out.moveForward = 1.55;
      } else {
        const k = ease(s(0.68, 1));
        out.ballForward = 1.97 - 1.12 * k;
        out.moveForward = 1.45;
      }
      break;
    }

    case 'rainbow_flick': {
      if (t < 0.32) {
        const k = ease(s(0, 0.32));
        rig.pelvis.position.y = 0.96 - 0.14 * k;
        rig.torso.rotation.x = 0.26 * k;
        out.ballForward = 0.45;
      } else if (t < 0.68) {
        const k = s(0.32, 0.68);
        rig.legR.rotation.x = 0.95 * Math.sin(k * Math.PI);
        rig.shinR.rotation.x = -0.75 * Math.sin(k * Math.PI);
        out.ballForward = 0.45 + 1.55 * k;
        out.ballLift = Math.sin(k * Math.PI) * 1.95;
        out.moveForward = 1.2;
      } else {
        const k = ease(s(0.68, 1));
        out.ballForward = 2.0 - 1.15 * k;
        out.ballLift = 0.25 * (1 - k);
        out.moveForward = 1.35;
      }
      break;
    }

    case 'ball_roll_drag': {
      if (t < 0.38) {
        const k = ease(s(0, 0.38));
        rig.legR.rotation.z = 0.32 * k;
        out.ballLateral = -0.45 * k;
        out.ballForward = 0.78;
      } else if (t < 0.7) {
        const k = ease(s(0.38, 0.7));
        rig.torso.rotation.x = 0.24 * Math.sin(k * Math.PI);
        rig.pelvis.position.y = 0.96 - 0.1 * Math.sin(k * Math.PI);
        out.ballLateral = -0.45 + 0.9 * k;
        out.ballForward = 0.78 - 0.25 * Math.sin(k * Math.PI) + 0.35 * k;
        out.moveLateral = 0.95;
        out.moveForward = 0.95;
      } else {
        const k = ease(s(0.7, 1));
        out.ballLateral = 0.45 * (1 - k);
        out.ballForward = 1.13 - 0.28 * k;
        out.moveForward = 1.35;
      }
      break;
    }

    case 'sombrero_turn': {
      out.goldenTrail = true;
      if (t < 0.3) {
        const k = ease(s(0, 0.3));
        rig.torso.rotation.x = -0.22 * k;
        rig.legR.rotation.x = -0.6 * k;
        rig.armL.rotation.z = 0.5 * k;
        rig.armR.rotation.z = -0.5 * k;
        out.ballForward = 0.55;
      } else if (t < 0.72) {
        const k = s(0.3, 0.72);
        out.extraYaw = k * Math.PI * 2;
        out.ballForward = 0.55 + 1.55 * k;
        out.ballLift = Math.sin(k * Math.PI) * 2.15;
        out.moveForward = 1.25;
      } else {
        const k = ease(s(0.72, 1));
        out.ballForward = 2.1 - 1.25 * k;
        out.ballLift = 0.18 * (1 - k);
        out.moveForward = 1.35;
      }
      break;
    }
  }

  return out;
}

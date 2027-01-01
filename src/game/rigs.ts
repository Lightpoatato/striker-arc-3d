import * as THREE from 'three';
import { PlayerSkinDef } from './types';
import { createJerseyTexture } from './textures';

export interface HumanRig {
  root: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  forearmL: THREE.Group;
  forearmR: THREE.Group;
  handL: THREE.Mesh;
  handR: THREE.Mesh;
  legL: THREE.Group;
  legR: THREE.Group;
  shinL: THREE.Group;
  shinR: THREE.Group;
  footL: THREE.Mesh;
  footR: THREE.Mesh;
  dizzyGroup: THREE.Group;
  setSkin: (skin: PlayerSkinDef) => void;
  resetPose: () => void;
}

export function createSculptedRig(opts: {
  jerseyPrimary: string;
  jerseySecondary: string;
  shortsColor: string;
  sockColor: string;
  skinColor: string;
  hairColor: string;
  hairStyle?: PlayerSkinDef['hairStyle'];
  beard?: boolean;
  bootColor: string;
  number?: string;
  isKeeper?: boolean;
}): HumanRig {
  const root = new THREE.Group();
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.96, 0);
  root.add(pelvis);

  const skinMat = new THREE.MeshStandardMaterial({ color: opts.skinColor, roughness: 0.65 });
  const jerseyMat = new THREE.MeshStandardMaterial({
    map: createJerseyTexture(opts.jerseyPrimary, opts.jerseySecondary, opts.number ?? '10'),
    roughness: 0.72,
  });
  const shortsMat = new THREE.MeshStandardMaterial({ color: opts.shortsColor, roughness: 0.78 });
  const sockMat = new THREE.MeshStandardMaterial({ color: opts.sockColor, roughness: 0.8 });
  const bootMat = new THREE.MeshStandardMaterial({
    color: opts.bootColor,
    roughness: 0.35,
    metalness: 0.25,
  });
  const gloveMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.45 });
  const hairMat = new THREE.MeshStandardMaterial({ color: opts.hairColor, roughness: 0.85 });

  // Pelvis / Shorts block
  const pelvisMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.16, 0.2, 12), shortsMat);
  pelvisMesh.castShadow = true;
  pelvis.add(pelvisMesh);

  // Torso
  const torso = new THREE.Group();
  torso.position.set(0, 0.12, 0);
  pelvis.add(torso);

  const chestMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.16, 0.48, 12), jerseyMat);
  chestMesh.position.y = 0.24;
  chestMesh.castShadow = true;
  torso.add(chestMesh);

  // Head
  const head = new THREE.Group();
  head.position.set(0, 0.54, 0);
  torso.add(head);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.1, 8), skinMat);
  neck.position.y = 0.01;
  head.add(neck);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 16), skinMat);
  skull.position.y = 0.14;
  skull.castShadow = true;
  head.add(skull);

  // Eyes (strictly visible: white sclera + dark iris + catchlight)
  const scleraGeo = new THREE.SphereGeometry(0.024, 10, 10);
  const scleraMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.2 });
  const irisGeo = new THREE.SphereGeometry(0.014, 8, 8);
  const irisMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.15 });
  const catchGeo = new THREE.SphereGeometry(0.005, 6, 6);
  const catchMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });

  for (const side of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.052, 0.152, -0.126);
    const sclera = new THREE.Mesh(scleraGeo, scleraMat);
    const iris = new THREE.Mesh(irisGeo, irisMat);
    iris.position.set(0, 0, -0.013);
    const catchDot = new THREE.Mesh(catchGeo, catchMat);
    catchDot.position.set(0.005, 0.006, -0.024);
    eyeGroup.add(sclera, iris, catchDot);
    head.add(eyeGroup);

    // Subtle eyebrow strictly above eye
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.009, 0.012), hairMat);
    brow.position.set(side * 0.052, 0.184, -0.13);
    head.add(brow);
  }

  // Hair cap strictly above the brow/forehead (never covers eyes!)
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.44),
    hairMat
  );
  hairCap.position.set(0, 0.165, 0.012);
  hairCap.rotation.x = -0.18;
  head.add(hairCap);

  const hairBun = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), hairMat);
  hairBun.position.set(0, 0.21, 0.145);
  hairBun.visible = opts.hairStyle === 'bun';
  head.add(hairBun);

  // Beard (optional)
  const beardMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 12, 8, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.35),
    hairMat
  );
  beardMesh.position.set(0, 0.11, -0.018);
  beardMesh.scale.set(0.95, 0.85, 0.92);
  beardMesh.visible = Boolean(opts.beard);
  head.add(beardMesh);

  // Dizzy stars overhead (for Ankle Breaker stun in Dribble & Shoot)
  const dizzyGroup = new THREE.Group();
  dizzyGroup.position.set(0, 0.44, 0);
  dizzyGroup.visible = false;
  const starGeo = new THREE.OctahedronGeometry(0.055, 0);
  const starMat = new THREE.MeshBasicMaterial({ color: '#facc15' });
  for (let i = 0; i < 3; i++) {
    const star = new THREE.Mesh(starGeo, starMat);
    const a = (i / 3) * Math.PI * 2;
    star.position.set(Math.cos(a) * 0.24, 0, Math.sin(a) * 0.24);
    dizzyGroup.add(star);
  }
  head.add(dizzyGroup);

  // Arms
  function buildArm(side: -1 | 1) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.24, 0.44, 0);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.045, 0.28, 8), jerseyMat);
    upper.position.y = -0.14;
    upper.castShadow = true;
    arm.add(upper);

    const forearm = new THREE.Group();
    forearm.position.set(0, -0.28, 0);
    arm.add(forearm);
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.036, 0.27, 8), opts.isKeeper ? jerseyMat : skinMat);
    lower.position.y = -0.135;
    lower.castShadow = true;
    forearm.add(lower);

    const hand = new THREE.Mesh(
      new THREE.SphereGeometry(opts.isKeeper ? 0.068 : 0.042, 8, 8),
      opts.isKeeper ? gloveMat : skinMat
    );
    hand.position.set(0, -0.28, 0);
    forearm.add(hand);

    torso.add(arm);
    return { arm, forearm, hand };
  }

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Legs
  function buildLeg(side: -1 | 1) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.1, -0.06, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.062, 0.42, 10), shortsMat);
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    leg.add(thigh);

    const shin = new THREE.Group();
    shin.position.set(0, -0.42, 0);
    leg.add(shin);

    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.044, 0.42, 10), sockMat);
    calf.position.y = -0.21;
    calf.castShadow = true;
    shin.add(calf);

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.065, 0.22), bootMat);
    foot.position.set(0, -0.44, -0.055);
    foot.castShadow = true;
    shin.add(foot);

    pelvis.add(leg);
    return { leg, shin, foot };
  }

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  const resetPose = () => {
    pelvis.position.set(0, 0.96, 0);
    pelvis.rotation.set(0, 0, 0);
    torso.rotation.set(0, 0, 0);
    head.rotation.set(0, 0, 0);
    leftArm.arm.rotation.set(0, 0, 0.12);
    rightArm.arm.rotation.set(0, 0, -0.12);
    leftArm.forearm.rotation.set(0, 0, 0);
    rightArm.forearm.rotation.set(0, 0, 0);
    leftLeg.leg.rotation.set(0, 0, 0);
    rightLeg.leg.rotation.set(0, 0, 0);
    leftLeg.shin.rotation.set(0, 0, 0);
    rightLeg.shin.rotation.set(0, 0, 0);
  };
  resetPose();

  const setSkin = (skin: PlayerSkinDef) => {
    skinMat.color.set(skin.skinColor);
    jerseyMat.map = createJerseyTexture(skin.jerseyPrimary, skin.jerseySecondary, skin.number);
    jerseyMat.needsUpdate = true;
    shortsMat.color.set(skin.shortsColor);
    sockMat.color.set(skin.sockColor);
    bootMat.color.set(skin.bootColor);
    hairMat.color.set(skin.hairColor);
    hairBun.visible = skin.hairStyle === 'bun';
    beardMesh.visible = Boolean(skin.beard);
  };

  return {
    root,
    pelvis,
    torso,
    head,
    armL: leftArm.arm,
    armR: rightArm.arm,
    forearmL: leftArm.forearm,
    forearmR: rightArm.forearm,
    handL: leftArm.hand,
    handR: rightArm.hand,
    legL: leftLeg.leg,
    legR: rightLeg.leg,
    shinL: leftLeg.shin,
    shinR: rightLeg.shin,
    footL: leftLeg.foot,
    footR: rightLeg.foot,
    dizzyGroup,
    setSkin,
    resetPose,
  };
}

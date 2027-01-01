import * as THREE from 'three';

const _toTarget = new THREE.Vector3();
const _poleDir = new THREE.Vector3();
const _bendAxis = new THREE.Vector3();
const _midWorld = new THREE.Vector3();
const _dir1 = new THREE.Vector3();
const _dir2 = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _up = new THREE.Vector3(0, -1, 0);

/**
 * Analytical 2-bone IK solver for the goalkeeper arms & legs.
 * Points rootJoint->midJoint and midJoint->end toward targetWorld using poleWorld as bend hint.
 */
export function solveTwoBoneIK(
  rootJoint: THREE.Object3D,
  midJoint: THREE.Object3D,
  targetWorld: THREE.Vector3,
  len1: number,
  len2: number,
  poleWorld: THREE.Vector3
): void {
  const rootPos = new THREE.Vector3();
  rootJoint.getWorldPosition(rootPos);

  _toTarget.subVectors(targetWorld, rootPos);
  const rawDist = _toTarget.length();
  const maxDist = Math.max(0.01, len1 + len2 - 0.005);
  const minDist = Math.abs(len1 - len2) + 0.005;
  const dist = THREE.MathUtils.clamp(rawDist, minDist, maxDist);

  _dir1.copy(_toTarget).normalize();
  _poleDir.subVectors(poleWorld, rootPos).normalize();

  // Compute bend plane normal
  _bendAxis.crossVectors(_dir1, _poleDir);
  if (_bendAxis.lengthSq() < 1e-6) {
    _bendAxis.set(0, 0, 1);
  } else {
    _bendAxis.normalize();
  }

  // Law of cosines for elbow/knee angle
  const cosAngle = THREE.MathUtils.clamp(
    (len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist),
    -1,
    1
  );
  const angle = Math.acos(cosAngle);

  _q.setFromAxisAngle(_bendAxis, angle);
  _dir1.applyQuaternion(_q).normalize();

  // Place root rotation to point local -Y along _dir1
  const parentQuat = new THREE.Quaternion();
  if (rootJoint.parent) {
    rootJoint.parent.getWorldQuaternion(parentQuat);
  }
  const desiredWorldQ = new THREE.Quaternion().setFromUnitVectors(_up, _dir1);
  rootJoint.quaternion.copy(parentQuat.invert().multiply(desiredWorldQ));
  rootJoint.updateMatrixWorld(true);

  // Mid joint aims toward targetWorld
  midJoint.getWorldPosition(_midWorld);
  _dir2.subVectors(targetWorld, _midWorld).normalize();
  const midParentQ = new THREE.Quaternion();
  if (midJoint.parent) {
    midJoint.parent.getWorldQuaternion(midParentQ);
  }
  const desiredMidWorldQ = new THREE.Quaternion().setFromUnitVectors(_up, _dir2);
  midJoint.quaternion.copy(midParentQ.invert().multiply(desiredMidWorldQ));
}

export function pointToSegmentDistSq(
  p: THREE.Vector3,
  a: THREE.Vector3,
  b: THREE.Vector3
): number {
  const ab = new THREE.Vector3().subVectors(b, a);
  const ap = new THREE.Vector3().subVectors(p, a);
  const abLenSq = ab.lengthSq();
  if (abLenSq < 1e-6) return ap.lengthSq();
  const t = THREE.MathUtils.clamp(ap.dot(ab) / abLenSq, 0, 1);
  const closest = a.clone().addScaledVector(ab, t);
  return closest.distanceToSquared(p);
}

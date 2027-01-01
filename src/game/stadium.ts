import * as THREE from 'three';
import {
  GOAL_DEPTH,
  GOAL_HALF_W,
  GOAL_HEIGHT,
  GOAL_WIDTH,
  PITCH_LENGTH,
  PITCH_WIDTH,
  POST_RADIUS,
} from './constants';
import { createPitchTexture, createSkyTexture } from './textures';
import { TimeOfDay } from './types';

export interface TargetMesh {
  mesh: THREE.Mesh;
  active: boolean;
  hit: boolean;
  points: number;
  basePos: THREE.Vector3;
}

export class Stadium {
  public group = new THREE.Group();
  public skyMesh!: THREE.Mesh;
  public sunLight!: THREE.DirectionalLight;
  public hemiLight!: THREE.HemisphereLight;
  public netMesh!: THREE.Mesh;
  public netBasePositions!: Float32Array;
  public netVelocities!: Float32Array;
  public targets: TargetMesh[] = [];
  public ledBoards: THREE.Mesh[] = [];
  private crowdMesh!: THREE.InstancedMesh;
  private ledColors = [0x0ea5e9, 0x22c55e, 0xf59e0b, 0x6366f1];

  constructor() {
    this.buildSkyAndLights();
    this.buildPitch();
    this.buildGoal();
    this.buildStands();
    this.buildTargets();
  }

  public updateAtmosphere(elapsed: number): void {
    // Animate LED ad board color wave
    for (let i = 0; i < this.ledBoards.length; i++) {
      const mat = this.ledBoards[i].material as THREE.MeshBasicMaterial;
      const idx = (i + Math.floor(elapsed * 0.9)) % this.ledColors.length;
      mat.color.setHex(this.ledColors[idx]);
    }
    // Subtle crowd bounce
    if (this.crowdMesh) {
      this.crowdMesh.position.y = Math.sin(elapsed * 2.1) * 0.04;
    }
  }

  private buildSkyAndLights(): void {
    const skyGeo = new THREE.SphereGeometry(140, 24, 16);
    const skyMat = new THREE.MeshBasicMaterial({
      map: createSkyTexture('night'),
      side: THREE.BackSide,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.group.add(this.skyMesh);

    this.hemiLight = new THREE.HemisphereLight(0xaad4ff, 0x1e3f24, 0.72);
    this.group.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff5e4, 1.35);
    this.sunLight.position.set(22, 34, 24);
    this.sunLight.castShadow = true;
    const isMobile =
      typeof window !== 'undefined' &&
      (window.innerWidth < 800 || window.matchMedia?.('(pointer: coarse)').matches);
    const shadowSize = isMobile ? 1024 : 2048;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 95;
    this.sunLight.shadow.camera.left = -28;
    this.sunLight.shadow.camera.right = 28;
    this.sunLight.shadow.camera.top = 28;
    this.sunLight.shadow.camera.bottom = -28;
    this.sunLight.shadow.bias = -0.0005;
    this.group.add(this.sunLight);
  }

  public setTimeOfDay(time: TimeOfDay): void {
    const mat = this.skyMesh.material as THREE.MeshBasicMaterial;
    mat.map?.dispose();
    mat.map = createSkyTexture(time);
    mat.needsUpdate = true;

    if (time === 'night') {
      this.sunLight.color.set(0xddeeff);
      this.sunLight.intensity = 1.15;
      this.sunLight.position.set(18, 30, 22);
      this.hemiLight.color.set(0x7aa2f7);
      this.hemiLight.groundColor.set(0x0b2416);
      this.hemiLight.intensity = 0.65;
    } else if (time === 'dusk') {
      this.sunLight.color.set(0xffa45b);
      this.sunLight.intensity = 1.35;
      this.sunLight.position.set(-28, 16, 18);
      this.hemiLight.color.set(0xf59e0b);
      this.hemiLight.groundColor.set(0x1f2e1f);
      this.hemiLight.intensity = 0.72;
    } else {
      this.sunLight.color.set(0xffffff);
      this.sunLight.intensity = 1.5;
      this.sunLight.position.set(24, 38, 26);
      this.hemiLight.color.set(0xbae6fd);
      this.hemiLight.groundColor.set(0x285934);
      this.hemiLight.intensity = 0.85;
    }
  }

  private buildPitch(): void {
    const pitchGeo = new THREE.PlaneGeometry(PITCH_WIDTH, PITCH_LENGTH);
    const pitchMat = new THREE.MeshStandardMaterial({
      map: createPitchTexture(),
      roughness: 0.92,
    });
    const pitch = new THREE.Mesh(pitchGeo, pitchMat);
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.set(0, 0, 28);
    pitch.receiveShadow = true;
    this.group.add(pitch);

    // Crisp white pitch lines
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide });
    const addLine = (w: number, d: number, x: number, z: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), lineMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.015, z);
      this.group.add(m);
    };

    // Goal line
    addLine(PITCH_WIDTH, 0.14, 0, 0);
    // Penalty box (40.32m wide x 16.5m deep)
    addLine(40.32, 0.14, 0, 16.5);
    addLine(0.14, 16.5, -20.16, 8.25);
    addLine(0.14, 16.5, 20.16, 8.25);
    // 6-yard box
    addLine(18.32, 0.14, 0, 5.5);
    addLine(0.14, 5.5, -9.16, 2.75);
    addLine(0.14, 5.5, 9.16, 2.75);
    // Penalty spot
    const spot = new THREE.Mesh(new THREE.CircleGeometry(0.16, 16), lineMat);
    spot.rotation.x = -Math.PI / 2;
    spot.position.set(0, 0.018, 11);
    this.group.add(spot);

    // Penalty arc (D)
    const arcGeo = new THREE.RingGeometry(9.05, 9.19, 40, 1, -Math.PI * 0.21, Math.PI * 0.42);
    const arc = new THREE.Mesh(arcGeo, lineMat);
    arc.rotation.x = -Math.PI / 2;
    arc.rotation.z = Math.PI / 2;
    arc.position.set(0, 0.016, 11);
    this.group.add(arc);
  }

  private buildGoal(): void {
    const postMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.28,
      metalness: 0.35,
    });

    // Left & right uprights
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(POST_RADIUS, POST_RADIUS, GOAL_HEIGHT, 14), postMat);
      post.position.set(side * GOAL_HALF_W, GOAL_HEIGHT / 2, 0);
      post.castShadow = true;
      this.group.add(post);

      // Back stanchion
      const back = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, GOAL_HEIGHT, 10), postMat);
      back.position.set(side * GOAL_HALF_W, GOAL_HEIGHT / 2, -GOAL_DEPTH);
      this.group.add(back);

      // Side top bar
      const topSide = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, GOAL_DEPTH, 10), postMat);
      topSide.rotation.x = Math.PI / 2;
      topSide.position.set(side * GOAL_HALF_W, GOAL_HEIGHT, -GOAL_DEPTH / 2);
      this.group.add(topSide);
    }

    // Crossbar
    const crossbar = new THREE.Mesh(
      new THREE.CylinderGeometry(POST_RADIUS, POST_RADIUS, GOAL_WIDTH + POST_RADIUS * 2, 16),
      postMat
    );
    crossbar.rotation.z = Math.PI / 2;
    crossbar.position.set(0, GOAL_HEIGHT, 0);
    crossbar.castShadow = true;
    this.group.add(crossbar);

    // Deformable back net
    const netGeo = new THREE.PlaneGeometry(GOAL_WIDTH, GOAL_HEIGHT, 18, 8);
    const netMat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      wireframe: true,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    });
    this.netMesh = new THREE.Mesh(netGeo, netMat);
    this.netMesh.position.set(0, GOAL_HEIGHT / 2, -GOAL_DEPTH);
    this.group.add(this.netMesh);

    const posAttr = netGeo.attributes.position as THREE.BufferAttribute;
    this.netBasePositions = new Float32Array(posAttr.array.length);
    this.netBasePositions.set(posAttr.array);
    this.netVelocities = new Float32Array(posAttr.array.length);

    // Static side/top nets
    const sideNetMat = new THREE.MeshBasicMaterial({
      color: 0xcbd5e1,
      wireframe: true,
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
    });
    for (const side of [-1, 1]) {
      const sNet = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_HEIGHT, 6, 8), sideNetMat);
      sNet.rotation.y = Math.PI / 2;
      sNet.position.set(side * GOAL_HALF_W, GOAL_HEIGHT / 2, -GOAL_DEPTH / 2);
      this.group.add(sNet);
    }
    const topNet = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_WIDTH, GOAL_DEPTH, 18, 6), sideNetMat);
    topNet.rotation.x = Math.PI / 2;
    topNet.position.set(0, GOAL_HEIGHT, -GOAL_DEPTH / 2);
    this.group.add(topNet);
  }

  public impulseNet(wx: number, wy: number, vx: number, vy: number, vz: number): void {
    const pos = this.netMesh.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i) + GOAL_HEIGHT / 2;
      const dx = px - wx;
      const dy = py - wy;
      const distSq = dx * dx + dy * dy;
      if (distSq < 2.2) {
        const w = Math.exp(-distSq * 1.4);
        this.netVelocities[i * 3] += vx * 0.25 * w;
        this.netVelocities[i * 3 + 1] += vy * 0.25 * w;
        this.netVelocities[i * 3 + 2] += Math.min(-2.5, vz * 0.45) * w;
      }
    }
  }

  public updateNet(dt: number): void {
    const pos = this.netMesh.geometry.attributes.position as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const k = 32;
    const damping = 0.88;
    let dirty = false;

    for (let i = 0; i < arr.length; i++) {
      const disp = arr[i] - this.netBasePositions[i];
      const force = -k * disp;
      this.netVelocities[i] = (this.netVelocities[i] + force * dt) * Math.pow(damping, dt * 60);
      if (Math.abs(this.netVelocities[i]) > 0.001 || Math.abs(disp) > 0.001) {
        arr[i] += this.netVelocities[i] * dt;
        dirty = true;
      }
    }
    if (dirty) pos.needsUpdate = true;
  }

  private buildStands(): void {
    const standMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
    const backStand = new THREE.Mesh(new THREE.BoxGeometry(74, 14, 12), standMat);
    backStand.position.set(0, 6.5, -14);
    this.group.add(backStand);

    for (const side of [-1, 1]) {
      const sideStand = new THREE.Mesh(new THREE.BoxGeometry(10, 12, 86), standMat);
      sideStand.position.set(side * 38, 5.5, 24);
      this.group.add(sideStand);
    }

    // Instanced crowd silhouettes in the back stand (lightweight, single draw call)
    const crowdGeo = new THREE.BoxGeometry(0.42, 0.85, 0.35);
    const crowdMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const count = 240;
    this.crowdMesh = new THREE.InstancedMesh(crowdGeo, crowdMat, count);
    const dummy = new THREE.Object3D();
    const palette = [0x38bdf8, 0xf8fafc, 0xef4444, 0xfacc15, 0x22c55e, 0x64748b];
    const tmpColor = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const row = Math.floor(i / 48);
      const col = i % 48;
      dummy.position.set(-30 + col * 1.28 + (Math.random() - 0.5) * 0.35, 2.2 + row * 1.85, -8.3 - row * 0.9);
      dummy.scale.set(0.85 + Math.random() * 0.3, 0.8 + Math.random() * 0.35, 1);
      dummy.updateMatrix();
      this.crowdMesh.setMatrixAt(i, dummy.matrix);
      tmpColor.setHex(palette[Math.floor(Math.random() * palette.length)]);
      this.crowdMesh.setColorAt(i, tmpColor);
    }
    this.crowdMesh.instanceMatrix.needsUpdate = true;
    if (this.crowdMesh.instanceColor) this.crowdMesh.instanceColor.needsUpdate = true;
    this.group.add(this.crowdMesh);

    // LED ad boards behind goal
    const ledColors = this.ledColors;
    for (let i = 0; i < 4; i++) {
      const led = new THREE.Mesh(
        new THREE.BoxGeometry(14, 1.05, 0.2),
        new THREE.MeshBasicMaterial({ color: ledColors[i % ledColors.length] })
      );
      led.position.set(-22.5 + i * 15, 0.55, -5.5);
      this.group.add(led);
      this.ledBoards.push(led);
    }

    // Floodlight towers
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.4 });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb });
    const corners = [
      [-32, -8],
      [32, -8],
      [-32, 54],
      [32, 54],
    ];
    for (const [cx, cz] of corners) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 24, 8), poleMat);
      pole.position.set(cx, 12, cz);
      this.group.add(pole);
      const head = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.2, 0.8), lampMat);
      head.position.set(cx, 24, cz);
      head.lookAt(0, 0, 12);
      this.group.add(head);
    }
  }

  private buildTargets(): void {
    const spots = [
      { x: -GOAL_HALF_W + 0.85, y: GOAL_HEIGHT - 0.62, pts: 150 },
      { x: GOAL_HALF_W - 0.85, y: GOAL_HEIGHT - 0.62, pts: 150 },
      { x: -GOAL_HALF_W + 0.9, y: 0.68, pts: 100 },
      { x: GOAL_HALF_W - 0.9, y: 0.68, pts: 100 },
      { x: 0, y: GOAL_HEIGHT - 0.58, pts: 200 },
    ];
    const geo = new THREE.RingGeometry(0.28, 0.46, 24);
    for (const s of spots) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(s.x, s.y, -0.05);
      mesh.visible = false;
      this.group.add(mesh);
      this.targets.push({
        mesh,
        active: false,
        hit: false,
        points: s.pts,
        basePos: new THREE.Vector3(s.x, s.y, -0.05),
      });
    }
  }

  public setTargetsVisible(visible: boolean): void {
    this.targets.forEach((t) => {
      t.active = visible;
      t.hit = false;
      t.mesh.visible = visible;
      (t.mesh.material as THREE.MeshBasicMaterial).color.set(0xfacc15);
    });
  }
}

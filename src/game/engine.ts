import * as THREE from 'three';
import { AudioFX } from './audio';
import {
  BALL_RADIUS,
  FIXED_DT,
  GOAL_DEPTH,
  GOAL_HALF_W,
  GOAL_HEIGHT,
  POST_RADIUS,
  SWEET_SPOT_MAX,
  SWEET_SPOT_MIN,
  getPlayerSkin,
  getSkillMove,
} from './constants';
import { pointToSegmentDistSq, solveTwoBoneIK } from './ik';
import { predictTrajectory, stepBallPhysics } from './physics';
import { HumanRig, createSculptedRig } from './rigs';
import { applySkillMoveFrame } from './skillMoves';
import { Stadium } from './stadium';
import { loadSave, persistSave } from './storage';
import { createBallTexture } from './textures';
import {
  BallState,
  GameMode,
  HudSnapshot,
  ReplayCamera,
  SaveData,
  SkillMoveId,
  SpinPreset,
  TimeOfDay,
} from './types';

type GkArchetype = 'mid' | 'low' | 'high' | 'starfish';

interface WallPlayer {
  rig: HumanRig;
  x: number;
  z: number;
  jumpPhase: number;
  willJump: boolean;
}

interface Defender {
  rig: HumanRig;
  pos: THREE.Vector3;
  stunTimer: number;
  speed: number;
  homeOffsetX: number;
  role: 'press' | 'jockey';
}

interface ReplayFrame {
  ballPos: THREE.Vector3;
  gkPos: THREE.Vector3;
  gkRotZ: number;
  gkArmL: THREE.Euler;
  gkArmR: THREE.Euler;
  gkForearmL: THREE.Euler;
  gkForearmR: THREE.Euler;
  kickerPos: THREE.Vector3;
  kickerRotY: number;
  kickerLegR: number;
  wallHeights: number[];
}

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private stadium: Stadium;
  private audio = new AudioFX();
  public save: SaveData;

  private ballMesh: THREE.Mesh;
  private trajectoryLine: THREE.Line;
  private trailLine: THREE.Line;
  private trailMat: THREE.LineBasicMaterial;
  private trailPoints: THREE.Vector3[] = [];
  private aimReticle: THREE.Mesh;
  private gkRayLine: THREE.Line;

  private kicker: HumanRig;
  private keeper: HumanRig;
  private wall: WallPlayer[] = [];
  private defenders: Defender[] = [];
  private particles: Particle[] = [];
  private particleGeo = new THREE.SphereGeometry(0.06, 6, 6);

  private ball: BallState = {
    pos: { x: 0, y: BALL_RADIUS, z: 20 },
    vel: { x: 0, y: 0, z: 0 },
    omega: { x: 0, y: 0, z: 0 },
    isRolling: false,
    active: false,
    bounces: 0,
  };
  private prevBallPos = new THREE.Vector3(0, BALL_RADIUS, 20);
  private dribbleRing: THREE.Mesh;

  private mode: GameMode = 'gauntlet';
  private phase: HudSnapshot['phase'] = 'aim';
  private score = 0;
  private streak = 0;
  private round = 1;
  private maxRounds = 5;
  private timeLeft = 60;
  private shotSpeedKmh = 0;

  // Aim & kick controls
  private aimPoint = new THREE.Vector3(0, 1.3, 0);
  private dribblePointerAim = false;
  private dribblePointerTimer = 0;
  private power = 0;
  private isCharging = false;
  private powerDir = 1;
  private curve = 0;
  private strikeX = 0;
  private strikeY = 0;
  private runupTimer = 0;
  private resultTimer = 0;
  private celebrateTimer = 0;
  private shakeTime = 0;
  private shakeIntensity = 0;
  private hitstopTimer = 0;
  private paused = false;
  private ankleCombo = 0;

  // Dribble & Shoot state
  private moveInput = { x: 0, y: 0 };
  private isSprinting = false;
  private stamina = 1;
  private playerPos = new THREE.Vector3(0, 0, 26);
  private playerFacing = 0;
  private dribbleBallOffset = new THREE.Vector3(0, BALL_RADIUS, -0.85);
  private activeSkill: SkillMoveId | null = null;
  private activeSkillTimer = 0;
  private activeSkillDuration = 0.5;
  private skillCooldowns: number[] = [0, 0, 0, 0];

  // Goalkeeper AI
  private gkDiveTarget = new THREE.Vector3(0, 1.2, 0.3);
  private gkDiveTimer = 0;
  private gkBaseX = 0;
  private gkArchetype: GkArchetype = 'mid';
  private gkPov = false;
  private gkRay = false;

  // Replay
  private replayFrames: ReplayFrame[] = [];
  private replayIndex = 0;
  private replayCam: ReplayCamera = 'broadcast';

  // HUD
  private bannerText = '';
  private bannerSub = '';
  private bannerTone: HudSnapshot['bannerTone'] = '';
  private onHudUpdate: (snap: HudSnapshot) => void;
  private hudThrottle = 0;

  // Loop
  private rafId = 0;
  private lastTime = 0;
  private accumulator = 0;
  private elapsed = 0;

  private raycaster = new THREE.Raycaster();
  private goalPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.canvas = canvas;
    this.onHudUpdate = onHudUpdate;
    this.save = loadSave();
    this.audio.enabled = this.save.soundEnabled;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(52, 16 / 9, 0.1, 260);

    this.stadium = new Stadium();
    this.stadium.setTimeOfDay(this.save.timeOfDay);
    this.scene.add(this.stadium.group);

    this.ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_RADIUS, 24, 24),
      new THREE.MeshStandardMaterial({ map: createBallTexture(), roughness: 0.38, metalness: 0.05 })
    );
    this.ballMesh.castShadow = true;
    this.scene.add(this.ballMesh);

    this.aimReticle = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.28, 24),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    this.aimReticle.position.set(0, 1.3, 0.04);
    this.scene.add(this.aimReticle);

    const trajGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.trajectoryLine = new THREE.Line(
      trajGeo,
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 })
    );
    this.scene.add(this.trajectoryLine);

    const trailGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.trailMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 });
    this.trailLine = new THREE.Line(trailGeo, this.trailMat);
    this.trailLine.visible = false;
    this.scene.add(this.trailLine);

    const gkRayGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.gkRayLine = new THREE.Line(
      gkRayGeo,
      new THREE.LineBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.85 })
    );
    this.gkRayLine.visible = false;
    this.scene.add(this.gkRayLine);

    this.dribbleRing = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.72, 28),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.45 })
    );
    this.dribbleRing.rotation.x = -Math.PI / 2;
    this.dribbleRing.position.y = 0.03;
    this.dribbleRing.visible = false;
    this.scene.add(this.dribbleRing);

    const skin = getPlayerSkin(this.save.equippedSkin);
    this.kicker = createSculptedRig({
      jerseyPrimary: skin.jerseyPrimary,
      jerseySecondary: skin.jerseySecondary,
      shortsColor: skin.shortsColor,
      sockColor: skin.sockColor,
      skinColor: skin.skinColor,
      hairColor: skin.hairColor,
      hairStyle: skin.hairStyle,
      beard: skin.beard,
      bootColor: skin.bootColor,
      number: skin.number,
    });
    this.scene.add(this.kicker.root);

    this.keeper = createSculptedRig({
      jerseyPrimary: '#10b981',
      jerseySecondary: '#064e3b',
      shortsColor: '#064e3b',
      sockColor: '#10b981',
      skinColor: '#e2b898',
      hairColor: '#1f1612',
      bootColor: '#facc15',
      number: '1',
      isKeeper: true,
    });
    this.keeper.root.position.set(0, 0, 0.35);
    this.keeper.root.rotation.y = Math.PI;
    this.scene.add(this.keeper.root);

    this.resize();
    window.addEventListener('resize', this.handleResize);
    this.startMode('gauntlet');

    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.dispose();
  }

  private handleResize = () => this.resize();

  public resize(): void {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // --- Public API ---

  public startMode(mode: GameMode): void {
    this.mode = mode;
    this.score = 0;
    this.streak = 0;
    this.round = 1;
    this.maxRounds = mode === 'keeper_duel' ? 5 : 7;
    this.timeLeft = 60;
    this.replayFrames = [];
    this.trailPoints = [];
    this.trailLine.visible = false;
    this.clearWall();
    this.clearDefenders();

    this.stadium.setTargetsVisible(mode === 'target_blitz');
    this.setBanner(
      mode === 'gauntlet'
        ? 'GAUNTLET'
        : mode === 'target_blitz'
          ? 'TARGET BLITZ'
          : mode === 'keeper_duel'
            ? 'KEEPER DUEL'
            : 'DRIBBLE & SHOOT',
      mode === 'dribble_shoot' ? 'Beat defenders with skills, then fire!' : 'Aim, curve & hold Shoot!',
      'info'
    );

    this.setupNextShot();
    this.emitHud();
  }

  public restartCurrentMode(): void {
    this.startMode(this.mode);
  }

  public setAimFromClientPoint(clientX: number, clientY: number): void {
    if (this.phase !== 'aim' && this.phase !== 'dribble') return;
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.goalPlane, hit)) {
      this.aimPoint.x = THREE.MathUtils.clamp(hit.x, -GOAL_HALF_W + 0.15, GOAL_HALF_W - 0.15);
      this.aimPoint.y = THREE.MathUtils.clamp(hit.y, 0.28, GOAL_HEIGHT + 0.6);
      this.aimPoint.z = 0;
      if (this.phase === 'dribble') {
        this.dribblePointerAim = true;
        this.dribblePointerTimer = 2.0;
      }
    }
  }

  public beginCharge(): void {
    this.audio.unlock();
    this.audio.ensureAmbient();
    if (this.paused) return;
    if (this.phase !== 'aim' && this.phase !== 'dribble') return;
    this.isCharging = true;
    this.power = 0.08;
    this.powerDir = 1;
  }

  public togglePause(): void {
    this.paused = !this.paused;
    this.emitHud();
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public toggleLeftHanded(): void {
    this.save.leftHanded = !this.save.leftHanded;
    persistSave(this.save);
    this.emitHud();
  }

  private vibrate(pattern: number | number[]): void {
    try {
      navigator.vibrate?.(pattern);
    } catch {
      // ignore unsupported devices
    }
  }

  public releaseCharge(): void {
    if (!this.isCharging) return;
    this.isCharging = false;
    if (this.phase === 'dribble') {
      this.dribbleRing.visible = true;
    } else {
      this.dribbleRing.visible = false;
    }

    if (this.phase === 'aim') {
      this.phase = 'runup';
      this.runupTimer = 0.28;
    } else if (this.phase === 'dribble') {
      this.executeKick(this.power);
    }
  }

  public setCurve(v: number): void {
    this.curve = THREE.MathUtils.clamp(v, -1, 1);
  }

  public setStrikePoint(x: number, y: number): void {
    this.strikeX = THREE.MathUtils.clamp(x, -1, 1);
    this.strikeY = THREE.MathUtils.clamp(y, -1, 1);
    this.curve = THREE.MathUtils.clamp(-x * 0.9, -1, 1);
  }

  public applySpinPreset(preset: SpinPreset): void {
    if (preset === 'under') {
      this.strikeX = 0;
      this.strikeY = 0.65;
    } else if (preset === 'flat') {
      this.strikeX = 0;
      this.strikeY = 0;
    } else {
      this.strikeX = 0;
      this.strikeY = -0.7;
    }
  }

  public setMoveInput(x: number, y: number): void {
    this.moveInput.x = THREE.MathUtils.clamp(x, -1, 1);
    this.moveInput.y = THREE.MathUtils.clamp(y, -1, 1);
  }

  public setSprinting(sprinting: boolean): void {
    this.isSprinting = sprinting;
  }

  public triggerSkill(slotIndex: number): void {
    if (this.mode !== 'dribble_shoot' || this.phase !== 'dribble') return;
    if (slotIndex < 0 || slotIndex > 3) return;
    if (this.skillCooldowns[slotIndex] > 0) return;

    const skillId = this.save.equippedSkills[slotIndex];
    const def = getSkillMove(skillId);
    this.activeSkill = skillId;
    this.activeSkillDuration = def.duration;
    this.activeSkillTimer = def.duration;
    this.skillCooldowns[slotIndex] = def.cooldown;
    this.audio.playSkill();

    if (skillId === 'sombrero_turn') {
      this.trailMat.color.set(0xfacc15);
      this.trailPoints = [];
    }

    for (const d of this.defenders) {
      if (d.stunTimer <= 0 && d.pos.distanceTo(this.playerPos) < 3.8) {
        d.stunTimer = d.role === 'press' ? 2.4 : 1.9;
        d.rig.dizzyGroup.visible = true;
        this.ankleCombo += 1;
        this.save.stats.ankleBreakers += 1;
        const bonus = def.bonusCoins * this.ankleCombo;
        this.save.coins += bonus;
        this.score += bonus * 2;
        persistSave(this.save);
        this.audio.playAnkleBreaker();
        this.vibrate([25, 30, 45]);
        this.spawnBurst(d.pos.clone().add(new THREE.Vector3(0, 1.5, 0)), 0x38bdf8, 12);
        this.setBanner(
          this.ankleCombo > 1 ? `COMBO x${this.ankleCombo}!` : 'ANKLE BREAKER!',
          `${def.name} +${bonus} coins`,
          'bonus'
        );
      }
    }
  }

  public toggleGkPov(): void {
    this.gkPov = !this.gkPov;
    this.emitHud();
  }

  public toggleGkRay(): void {
    this.gkRay = !this.gkRay;
    this.gkRayLine.visible = this.gkRay;
    this.emitHud();
  }

  public setTimeOfDay(time: TimeOfDay): void {
    this.save.timeOfDay = time;
    this.stadium.setTimeOfDay(time);
    persistSave(this.save);
    this.emitHud();
  }

  public toggleSound(): void {
    this.save.soundEnabled = !this.save.soundEnabled;
    this.audio.setEnabled(this.save.soundEnabled);
    persistSave(this.save);
    this.emitHud();
  }

  public startReplay(): void {
    if (this.replayFrames.length < 4) return;
    this.phase = 'replay';
    this.replayIndex = 0;
    this.emitHud();
  }

  public stopReplay(): void {
    if (this.phase === 'replay') {
      this.setupNextShot();
    }
  }

  public setReplayCam(cam: ReplayCamera): void {
    this.replayCam = cam;
    this.emitHud();
  }

  public buyOrEquipSkill(id: SkillMoveId, slotIndex = 0): void {
    const def = getSkillMove(id);
    if (!this.save.unlockedSkills.includes(id)) {
      if (this.save.coins < def.cost) return;
      this.save.coins -= def.cost;
      this.save.unlockedSkills.push(id);
      this.audio.playCoin();
    }
    this.save.equippedSkills[slotIndex] = id;
    persistSave(this.save);
    this.emitHud();
  }

  public buyOrEquipSkin(id: string): void {
    const skin = getPlayerSkin(id);
    if (!this.save.unlockedSkins.includes(id)) {
      if (this.save.coins < skin.cost) return;
      this.save.coins -= skin.cost;
      this.save.unlockedSkins.push(id);
      this.audio.playCoin();
    }
    this.save.equippedSkin = id;
    this.kicker.setSkin(skin);
    persistSave(this.save);
    this.emitHud();
  }

  // --- Internal setup ---

  private clearWall(): void {
    for (const w of this.wall) this.scene.remove(w.rig.root);
    this.wall = [];
  }

  private clearDefenders(): void {
    for (const d of this.defenders) this.scene.remove(d.rig.root);
    this.defenders = [];
  }

  private spawnBurst(origin: THREE.Vector3, color: number, count = 16): void {
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.copy(origin);
      this.scene.add(mesh);
      const a = Math.random() * Math.PI * 2;
      const spd = 2.2 + Math.random() * 4.5;
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(a) * spd, 1.8 + Math.random() * 4.0, Math.sin(a) * spd),
        life: 0.55 + Math.random() * 0.35,
        maxLife: 0.9,
      });
    }
  }

  private setupNextShot(): void {
    this.kicker.resetPose();
    this.keeper.resetPose();
    this.keeper.root.position.set(0, 0, 0.35);
    this.keeper.root.rotation.set(0, Math.PI, 0);
    this.gkBaseX = 0;
    this.gkDiveTimer = 0;
    this.celebrateTimer = 0;
    this.activeSkill = null;
    this.activeSkillTimer = 0;
    this.ankleCombo = 0;
    this.power = 0;
    this.isCharging = false;
    this.trailPoints = [];
    this.trailLine.visible = false;
    this.trailMat.color.set(0x38bdf8);

    this.clearWall();
    this.clearDefenders();

    if (this.mode === 'dribble_shoot') {
      this.phase = 'dribble';
      this.playerPos.set((Math.random() - 0.5) * 4, 0, 26);
      this.dribbleBallOffset.set(0, BALL_RADIUS, -0.85);
      this.ball.pos = { x: this.playerPos.x, y: BALL_RADIUS, z: this.playerPos.z - 0.85 };
      this.ball.vel = { x: 0, y: 0, z: 0 };
      this.ball.omega = { x: 0, y: 0, z: 0 };
      this.ball.isRolling = true;
      this.ball.active = false;
      this.kicker.root.position.copy(this.playerPos);
      this.spawnDefenders();
    } else {
      this.phase = 'aim';
      const dist =
        this.mode === 'keeper_duel'
          ? 18
          : this.mode === 'target_blitz'
            ? 20
            : 18 + Math.min(this.round - 1, 5) * 2.2;
      const lat = this.mode === 'gauntlet' ? (Math.random() - 0.5) * 10 : (Math.random() - 0.5) * 5;
      this.ball.pos = { x: lat, y: BALL_RADIUS, z: dist };
      this.ball.vel = { x: 0, y: 0, z: 0 };
      this.ball.omega = { x: 0, y: 0, z: 0 };
      this.ball.isRolling = false;
      this.ball.active = false;
      this.ball.bounces = 0;
      this.kicker.root.position.set(lat + 0.4, 0, dist + 1.35);
      this.kicker.root.lookAt(0, 0, 0);
      this.kicker.root.rotateY(Math.PI);

      if (this.mode === 'gauntlet' || this.mode === 'target_blitz') {
        this.spawnWall(lat, dist);
      }
    }

    this.ballMesh.position.set(this.ball.pos.x, this.ball.pos.y, this.ball.pos.z);
  }

  private spawnWall(ballX: number, ballZ: number): void {
    const count = this.mode === 'gauntlet' ? Math.min(4, 2 + Math.floor(this.round / 2)) : 3;
    const wallDist = 9.15;
    const dir = new THREE.Vector3(-ballX, 0, -ballZ).normalize();
    const wx = ballX + dir.x * wallDist;
    const wz = ballZ + dir.z * wallDist;
    const perpX = -dir.z;
    const perpZ = dir.x;

    for (let i = 0; i < count; i++) {
      const offset = (i - (count - 1) / 2) * 0.62;
      const rig = createSculptedRig({
        jerseyPrimary: '#ef4444',
        jerseySecondary: '#7f1d1d',
        shortsColor: '#1e293b',
        sockColor: '#ef4444',
        skinColor: i % 2 === 0 ? '#e5b896' : '#8d5a3b',
        hairColor: '#1c1917',
        bootColor: '#ffffff',
        number: String(2 + i),
      });
      const px = wx + perpX * offset;
      const pz = wz + perpZ * offset;
      rig.root.position.set(px, 0, pz);
      rig.root.lookAt(ballX, 0, ballZ);
      rig.root.rotateY(Math.PI);
      this.scene.add(rig.root);
      this.wall.push({ rig, x: px, z: pz, jumpPhase: 0, willJump: Math.random() > 0.35 });
    }
  }

  private spawnDefenders(): void {
    const count = this.round >= 3 ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const rig = createSculptedRig({
        jerseyPrimary: '#ef4444',
        jerseySecondary: '#991b1b',
        shortsColor: '#111827',
        sockColor: '#ef4444',
        skinColor: i === 0 ? '#c68a63' : '#f1c7a5',
        hairColor: '#1a1412',
        bootColor: '#e2e8f0',
        number: String(4 + i),
      });
      const pos = new THREE.Vector3(count === 1 ? 0 : i === 0 ? -3.2 : 3.2, 0, 17 - i * 2.5);
      rig.root.position.copy(pos);
      this.scene.add(rig.root);
      this.defenders.push({
        rig,
        pos,
        stunTimer: 0,
        speed: i === 0 ? 3.25 + Math.min(this.round * 0.22, 1.4) : 2.95 + Math.min(this.round * 0.2, 1.2),
        homeOffsetX: (i - (count - 1) / 2) * 2.2,
        role: i === 0 ? 'press' : 'jockey',
      });
    }
  }

  private computeKickVelocity(power: number): { vel: THREE.Vector3; omega: THREE.Vector3 } {
    const start = new THREE.Vector3(this.ball.pos.x, this.ball.pos.y, this.ball.pos.z);
    let target: THREE.Vector3;
    if (this.mode === 'dribble_shoot') {
      if (this.dribblePointerAim) {
        target = this.aimPoint.clone();
      } else {
        // Movement direction aims automatically across the goal width
        const aimX = THREE.MathUtils.clamp(this.moveInput.x * 3.1 + this.playerPos.x * 0.2, -GOAL_HALF_W + 0.35, GOAL_HALF_W - 0.35);
        const aimY = THREE.MathUtils.clamp(1.0 + power * 1.1, 0.55, GOAL_HEIGHT - 0.25);
        target = new THREE.Vector3(aimX, aimY, 0);
      }
    } else {
      target = this.aimPoint.clone();
    }

    const toTarget = target.sub(start);
    const horizDist = Math.hypot(toTarget.x, toTarget.z);
    const sweet = power >= SWEET_SPOT_MIN && power <= SWEET_SPOT_MAX;
    const speed = 17 + power * 14 + (sweet ? 2.2 : 0);
    const flightTime = Math.max(0.32, horizDist / speed);

    const vx = toTarget.x / flightTime - this.curve * flightTime * 1.15;
    const vz = toTarget.z / flightTime;
    const vy = (toTarget.y - 0.5 * -14.8 * flightTime * flightTime) / flightTime - this.strikeY * 1.1;

    const omega = new THREE.Vector3(this.strikeY * -9.5, this.curve * 11.5, 0);
    return { vel: new THREE.Vector3(vx, vy, vz), omega };
  }

  private executeKick(power: number): void {
    const { vel, omega } = this.computeKickVelocity(power);
    this.ball.vel = { x: vel.x, y: vel.y, z: vel.z };
    this.ball.omega = { x: omega.x, y: omega.y, z: omega.z };
    this.ball.isRolling = false;
    this.ball.active = true;
    this.ball.bounces = 0;
    this.shotSpeedKmh = Math.round(vel.length() * 3.6);
    this.save.stats.shots += 1;
    if (this.shotSpeedKmh > this.save.stats.maxShotKmh) {
      this.save.stats.maxShotKmh = this.shotSpeedKmh;
    }
    this.prevBallPos.set(this.ball.pos.x, this.ball.pos.y, this.ball.pos.z);
    this.replayFrames = [];
    this.trailPoints = [new THREE.Vector3(this.ball.pos.x, this.ball.pos.y, this.ball.pos.z)];
    this.trailMat.color.set(power >= SWEET_SPOT_MIN && power <= SWEET_SPOT_MAX ? 0x4ade80 : 0x38bdf8);
    this.trailLine.visible = true;
    this.phase = 'flight';
    this.audio.playKick(power);
    this.vibrate(30);

    for (const w of this.wall) {
      if (w.willJump) w.jumpPhase = 0.01;
    }

    // Choose GK dive archetype from predicted shot height & lateral distance
    const pred = predictTrajectory(this.ball.pos, this.ball.vel, this.ball.omega, 55, 1 / 60);
    const atGoal = pred[pred.length - 1];
    const reactionNoise = this.mode === 'keeper_duel' ? 0.45 : 0.78;
    this.gkDiveTarget.set(
      THREE.MathUtils.clamp(atGoal.x + (Math.random() - 0.5) * reactionNoise, -GOAL_HALF_W + 0.35, GOAL_HALF_W - 0.35),
      THREE.MathUtils.clamp(atGoal.y + (Math.random() - 0.5) * 0.35, 0.35, GOAL_HEIGHT - 0.2),
      0.35
    );
    const dx = Math.abs(this.gkDiveTarget.x - this.gkBaseX);
    if (dx < 0.9 && this.gkDiveTarget.y < 1.1) this.gkArchetype = 'starfish';
    else if (this.gkDiveTarget.y < 0.85) this.gkArchetype = 'low';
    else if (this.gkDiveTarget.y > 1.75) this.gkArchetype = 'high';
    else this.gkArchetype = 'mid';

    this.gkDiveTimer = 0.01;
  }

  private finishShot(outcome: 'goal' | 'save' | 'post' | 'miss', bonusText = ''): void {
    this.ball.active = false;
    this.phase = 'result';
    this.resultTimer = outcome === 'goal' ? 2.1 : 1.35;

    const bp = new THREE.Vector3(this.ball.pos.x, this.ball.pos.y, this.ball.pos.z);

    if (outcome === 'goal') {
      this.streak += 1;
      this.save.stats.goals += 1;
      if (this.streak > this.save.stats.bestStreak) this.save.stats.bestStreak = this.streak;

      const isTopBins = Math.abs(bp.x) > GOAL_HALF_W - 1.15 && bp.y > GOAL_HEIGHT - 0.85;
      if (isTopBins) {
        this.save.stats.topBins += 1;
        this.hitstopTimer = 0.08;
      }

      const comboMult = this.mode === 'dribble_shoot' && this.ankleCombo > 0 ? 1 + this.ankleCombo * 0.5 : 1;
      const pts = Math.round((100 + this.streak * 25 + (isTopBins ? 75 : 0)) * comboMult);
      this.score += pts;
      const coinsEarned = Math.round((35 + this.streak * 10 + (isTopBins ? 25 : 0)) * comboMult);
      this.save.coins += coinsEarned;
      this.celebrateTimer = 2.0;
      this.audio.playGoalCheer();
      this.vibrate([40, 30, 60]);
      this.spawnBurst(bp, isTopBins ? 0xfacc15 : 0x4ade80, isTopBins ? 30 : 22);
      this.setBanner(
        isTopBins ? 'TOP BINS!' : 'GOAL!',
        bonusText || `+${pts} pts · +${coinsEarned} coins`,
        'goal'
      );
    } else if (outcome === 'save') {
      this.streak = 0;
      this.save.stats.savesAgainst += 1;
      this.audio.playSave();
      this.vibrate(25);
      this.setBanner('SAVED!', 'Keeper got a hand on it', 'save');
    } else if (outcome === 'post') {
      this.streak = 0;
      this.hitstopTimer = 0.05;
      this.shakeTime = 0.32;
      this.shakeIntensity = 0.26;
      this.spawnBurst(bp, 0xfacc15, 16);
      this.audio.playPost();
      this.vibrate([50, 20, 30]);
      this.setBanner('OFF THE POST!', 'So close!', 'post');
    } else {
      this.streak = 0;
      this.setBanner('WIDE', 'Try adjusting your curve', 'miss');
    }

    if (this.score > this.save.bestScores[this.mode]) {
      this.save.bestScores[this.mode] = this.score;
    }
    persistSave(this.save);
    this.emitHud();
  }

  private setBanner(text: string, sub: string, tone: HudSnapshot['bannerTone']): void {
    this.bannerText = text;
    this.bannerSub = sub;
    this.bannerTone = tone;
  }

  // --- Main loop ---

  private loop = (now: number) => {
    this.rafId = requestAnimationFrame(this.loop);
    const frameDt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    if (!this.paused) {
      this.elapsed += frameDt;
      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - frameDt);
      } else {
        this.accumulator += frameDt;
        while (this.accumulator >= FIXED_DT) {
          this.fixedUpdate(FIXED_DT);
          this.accumulator -= FIXED_DT;
        }
      }
      this.stadium.updateNet(frameDt);
      this.stadium.updateAtmosphere(this.elapsed);
      this.updateParticles(frameDt);
    }

    this.updateCamera(frameDt);
    this.renderer.render(this.scene, this.camera);

    this.hudThrottle += frameDt;
    if (this.hudThrottle >= 0.05) {
      this.hudThrottle = 0;
      this.emitHud();
    }
  };

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= 9.8 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const s = Math.max(0.01, p.life / p.maxLife);
      p.mesh.scale.setScalar(s);
    }
  }

  private fixedUpdate(dt: number): void {
    if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);
    if (this.dribblePointerTimer > 0) {
      this.dribblePointerTimer -= dt;
      if (this.dribblePointerTimer <= 0) this.dribblePointerAim = false;
    }

    if (this.isCharging) {
      this.power += this.powerDir * dt * 1.15;
      if (this.power >= 1) {
        this.power = 1;
        this.powerDir = -1;
      } else if (this.power <= 0.1) {
        this.power = 0.1;
        this.powerDir = 1;
      }
    }

    for (let i = 0; i < 4; i++) {
      if (this.skillCooldowns[i] > 0) this.skillCooldowns[i] = Math.max(0, this.skillCooldowns[i] - dt);
    }

    if (this.mode === 'target_blitz' && (this.phase === 'aim' || this.phase === 'flight')) {
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      if (this.timeLeft <= 0 && this.phase === 'aim') {
        this.phase = 'gameover';
        this.setBanner('TIME UP!', `Final Score: ${this.score}`, 'info');
      }
    }

    if (this.phase === 'dribble') {
      this.dribbleRing.visible = true;
    } else {
      this.dribbleRing.visible = false;
    }

    if (this.phase === 'aim') {
      this.aimReticle.visible = true;
      this.aimReticle.position.set(this.aimPoint.x, this.aimPoint.y, 0.04);
      this.updateTrajectoryPreview();
      this.gkBaseX = Math.sin(this.elapsed * 1.7) * 0.65;
      this.keeper.root.position.set(this.gkBaseX, 0, 0.35);
    } else if (this.phase === 'dribble' && this.dribblePointerAim) {
      this.aimReticle.visible = true;
      this.aimReticle.position.set(this.aimPoint.x, this.aimPoint.y, 0.04);
      this.trajectoryLine.visible = false;
    } else {
      this.aimReticle.visible = false;
      this.trajectoryLine.visible = false;
    }

    if (this.phase === 'runup') {
      this.runupTimer -= dt;
      const p = 1 - Math.max(0, this.runupTimer / 0.28);
      this.kicker.legR.rotation.x = THREE.MathUtils.lerp(-0.9, 0.65, p);
      this.kicker.torso.rotation.x = THREE.MathUtils.lerp(0.1, -0.15, p);
      if (this.runupTimer <= 0) {
        this.executeKick(this.power);
      }
    }

    if (this.phase === 'dribble') {
      this.updateDribble(dt);
    }

    if (this.phase === 'flight') {
      this.prevBallPos.set(this.ball.pos.x, this.ball.pos.y, this.ball.pos.z);
      stepBallPhysics(this.ball, dt);
      this.ballMesh.position.set(this.ball.pos.x, this.ball.pos.y, this.ball.pos.z);
      this.ballMesh.rotation.x -= this.ball.vel.z * dt * 2.1;
      this.ballMesh.rotation.y += this.ball.omega.y * dt;

      this.trailPoints.push(this.ballMesh.position.clone());
      if (this.trailPoints.length > 26) this.trailPoints.shift();
      this.trailLine.geometry.setFromPoints(this.trailPoints);

      this.updateWallJump(dt);
      this.updateKeeperDive(dt);

      if (this.replayFrames.length < 360) {
        this.replayFrames.push({
          ballPos: this.ballMesh.position.clone(),
          gkPos: this.keeper.root.position.clone(),
          gkRotZ: this.keeper.root.rotation.z,
          gkArmL: this.keeper.armL.rotation.clone(),
          gkArmR: this.keeper.armR.rotation.clone(),
          gkForearmL: this.keeper.forearmL.rotation.clone(),
          gkForearmR: this.keeper.forearmR.rotation.clone(),
          kickerPos: this.kicker.root.position.clone(),
          kickerRotY: this.kicker.root.rotation.y,
          kickerLegR: this.kicker.legR.rotation.x,
          wallHeights: this.wall.map((w) => w.rig.root.position.y),
        });
      }

      this.checkShotCollisions();
    }

    if (this.phase === 'result') {
      this.resultTimer -= dt;
      if (this.celebrateTimer > 0) {
        this.celebrateTimer -= dt;
        this.updateCelebration();
      }
      if (this.resultTimer <= 0) {
        if (this.mode !== 'target_blitz' && this.round >= this.maxRounds) {
          this.phase = 'gameover';
          this.setBanner('ROUND COMPLETE', `Final Score: ${this.score}`, 'info');
        } else {
          this.round += 1;
          this.setupNextShot();
        }
      }
    }

    if (this.phase === 'replay') {
      const f = this.replayFrames[Math.floor(this.replayIndex)];
      if (f) {
        this.ballMesh.position.copy(f.ballPos);
        this.keeper.root.position.copy(f.gkPos);
        this.keeper.root.rotation.z = f.gkRotZ;
        this.keeper.armL.rotation.copy(f.gkArmL);
        this.keeper.armR.rotation.copy(f.gkArmR);
        this.keeper.forearmL.rotation.copy(f.gkForearmL);
        this.keeper.forearmR.rotation.copy(f.gkForearmR);
        this.kicker.root.position.copy(f.kickerPos);
        this.kicker.root.rotation.y = f.kickerRotY;
        this.kicker.legR.rotation.x = f.kickerLegR;
        this.wall.forEach((w, idx) => {
          if (f.wallHeights[idx] !== undefined) w.rig.root.position.y = f.wallHeights[idx];
        });
      }
      this.replayIndex += dt * 45;
      if (this.replayIndex >= this.replayFrames.length) this.replayIndex = 0;
    }

    if (this.gkRay) {
      const pts = [
        new THREE.Vector3(this.keeper.root.position.x, 1.5, this.keeper.root.position.z),
        new THREE.Vector3(this.ball.pos.x, this.ball.pos.y, this.ball.pos.z),
      ];
      this.gkRayLine.geometry.setFromPoints(pts);
    }
  }

  private updateTrajectoryPreview(): void {
    this.trajectoryLine.visible = true;
    const { vel, omega } = this.computeKickVelocity(this.isCharging ? this.power : 0.78);
    const pts = predictTrajectory(this.ball.pos, vel, omega, 42, 1 / 60).map(
      (p) => new THREE.Vector3(p.x, p.y, p.z)
    );
    this.trajectoryLine.geometry.setFromPoints(pts);
  }

  private updateWallJump(dt: number): void {
    for (const w of this.wall) {
      if (w.jumpPhase > 0) {
        w.jumpPhase += dt * 3.1;
        const p = Math.min(Math.PI, w.jumpPhase);
        const h = Math.sin(p) * 0.62;
        w.rig.root.position.y = Math.max(0, h);
        // Realistic tucked jump pose
        const tuck = Math.sin(p);
        w.rig.armL.rotation.z = 0.25 + tuck * 0.45;
        w.rig.armR.rotation.z = -0.25 - tuck * 0.45;
        w.rig.shinL.rotation.x = tuck * 0.55;
        w.rig.shinR.rotation.x = tuck * 0.55;
        if (w.jumpPhase >= Math.PI) {
          w.jumpPhase = 0;
          w.rig.resetPose();
        }
      }
    }
  }

  private updateKeeperDive(dt: number): void {
    if (this.gkDiveTimer <= 0) return;
    this.gkDiveTimer += dt;
    const diveDur = this.gkArchetype === 'low' ? 0.36 : this.gkArchetype === 'high' ? 0.48 : 0.42;
    const t = Math.min(1, this.gkDiveTimer / diveDur);
    const ease = 1 - Math.pow(1 - t, 3);
    const targetX = this.gkDiveTarget.x;
    this.keeper.root.position.x = THREE.MathUtils.lerp(this.gkBaseX, targetX, ease);

    if (this.gkArchetype === 'starfish') {
      this.keeper.root.rotation.z = 0;
      this.keeper.root.position.y = Math.sin(t * Math.PI) * 0.25;
      this.keeper.armL.rotation.z = -1.35 * ease;
      this.keeper.armR.rotation.z = 1.35 * ease;
      this.keeper.legL.rotation.z = -0.45 * ease;
      this.keeper.legR.rotation.z = 0.45 * ease;
    } else {
      const leanScale = this.gkArchetype === 'low' ? 0.48 : this.gkArchetype === 'high' ? 0.28 : 0.36;
      const lean = THREE.MathUtils.clamp((targetX - this.gkBaseX) * leanScale, -1.25, 1.25);
      this.keeper.root.rotation.z = lean * ease;
      this.keeper.root.position.y =
        this.gkArchetype === 'high' ? Math.sin(t * Math.PI) * 0.62 : Math.sin(t * Math.PI) * 0.22;

      const targetWorld = new THREE.Vector3(this.ball.pos.x, this.ball.pos.y, this.ball.pos.z);
      const poleL = new THREE.Vector3(this.keeper.root.position.x - 0.8, 1.4, -0.4);
      const poleR = new THREE.Vector3(this.keeper.root.position.x + 0.8, 1.4, -0.4);
      solveTwoBoneIK(this.keeper.armL, this.keeper.forearmL, targetWorld, 0.28, 0.27, poleL);
      solveTwoBoneIK(this.keeper.armR, this.keeper.forearmR, targetWorld, 0.28, 0.27, poleR);
    }
  }

  private checkShotCollisions(): void {
    const bp = new THREE.Vector3(this.ball.pos.x, this.ball.pos.y, this.ball.pos.z);

    for (const w of this.wall) {
      const dx = bp.x - w.x;
      const dz = bp.z - w.z;
      if (Math.hypot(dx, dz) < 0.42 && bp.y < 1.95 + w.rig.root.position.y) {
        this.ball.vel.z = -this.ball.vel.z * 0.55;
        this.ball.vel.x += (Math.random() - 0.5) * 4;
        this.finishShot('save');
        return;
      }
    }

    const handLPos = new THREE.Vector3();
    const handRPos = new THREE.Vector3();
    this.keeper.handL.getWorldPosition(handLPos);
    this.keeper.handR.getWorldPosition(handRPos);
    const gkCenter = this.keeper.root.position.clone().add(new THREE.Vector3(0, 1.0, 0));
    const saveDistSq = Math.min(
      bp.distanceToSquared(handLPos),
      bp.distanceToSquared(handRPos),
      pointToSegmentDistSq(bp, gkCenter, handLPos),
      pointToSegmentDistSq(bp, gkCenter, handRPos)
    );
    if (saveDistSq < 0.19) {
      this.ball.vel.z = Math.abs(this.ball.vel.z) * 0.45;
      this.finishShot('save');
      return;
    }

    // Swept check across goal plane z = 0 to prevent fast-shot tunneling
    const crossedGoal = this.prevBallPos.z >= 0 && bp.z < 0;
    let planeHit = bp;
    if (crossedGoal && Math.abs(this.prevBallPos.z - bp.z) > 1e-5) {
      const frac = this.prevBallPos.z / (this.prevBallPos.z - bp.z);
      planeHit = new THREE.Vector3().lerpVectors(this.prevBallPos, bp, frac);
    }

    if (crossedGoal || Math.abs(bp.z) < 0.28) {
      const hitLeft = Math.abs(planeHit.x + GOAL_HALF_W) < BALL_RADIUS + POST_RADIUS && planeHit.y <= GOAL_HEIGHT + POST_RADIUS;
      const hitRight = Math.abs(planeHit.x - GOAL_HALF_W) < BALL_RADIUS + POST_RADIUS && planeHit.y <= GOAL_HEIGHT + POST_RADIUS;
      const hitBar = Math.abs(planeHit.y - GOAL_HEIGHT) < BALL_RADIUS + POST_RADIUS && Math.abs(planeHit.x) <= GOAL_HALF_W + POST_RADIUS;
      if (hitLeft || hitRight || hitBar) {
        this.ball.vel.z = -this.ball.vel.z * 0.6;
        this.finishShot('post');
        return;
      }
    }

    if (bp.z < 0 && Math.abs(planeHit.x) < GOAL_HALF_W && planeHit.y < GOAL_HEIGHT) {
      this.audio.playNet();
      this.stadium.impulseNet(bp.x, bp.y, this.ball.vel.x, this.ball.vel.y, this.ball.vel.z);

      let bonus = '';
      if (this.mode === 'target_blitz') {
        for (const t of this.stadium.targets) {
          if (t.active && !t.hit && bp.distanceTo(t.basePos) < 0.72) {
            t.hit = true;
            this.score += t.points;
            (t.mesh.material as THREE.MeshBasicMaterial).color.set(0x22c55e);
            bonus = `BULLSEYE +${t.points}!`;
          }
        }
      }
      this.finishShot('goal', bonus);
      return;
    }

    if (bp.z < -GOAL_DEPTH - 2 || Math.abs(bp.x) > 30 || (this.ball.isRolling && Math.hypot(this.ball.vel.x, this.ball.vel.z) < 0.8)) {
      this.finishShot('miss');
    }
  }

  private updateDribble(dt: number): void {
    const sprinting = this.isSprinting && this.stamina > 0.05 && (this.moveInput.x !== 0 || this.moveInput.y !== 0);
    this.stamina = sprinting ? Math.max(0, this.stamina - dt * 0.35) : Math.min(1, this.stamina + dt * 0.22);

    const speed = sprinting ? 7.6 : 5.0;
    let vx = this.moveInput.x * speed;
    let vz = -this.moveInput.y * speed;

    let skillLat = 0;
    let skillFwd = 0.85;
    let skillLift = 0;
    let extraYaw = 0;

    if (this.activeSkill && this.activeSkillTimer > 0) {
      this.activeSkillTimer -= dt;
      const t = 1 - Math.max(0, this.activeSkillTimer / this.activeSkillDuration);
      this.kicker.resetPose();
      const sf = applySkillMoveFrame(this.activeSkill, t, this.kicker);
      skillLat = sf.ballLateral;
      skillFwd = sf.ballForward;
      skillLift = sf.ballLift;
      extraYaw = sf.extraYaw;

      const fx = -Math.sin(this.playerFacing);
      const fz = -Math.cos(this.playerFacing);
      const rx = -fz;
      const rz = fx;
      vx = vx * sf.moveForward + rx * sf.moveLateral * 3.0;
      vz = vz * sf.moveForward + rz * sf.moveLateral * 3.0;

      if (sf.goldenTrail) {
        this.trailLine.visible = true;
        this.trailMat.color.set(0xfacc15);
      }

      if (this.activeSkillTimer <= 0) {
        this.activeSkill = null;
        this.kicker.resetPose();
        this.trailLine.visible = false;
      }
    } else if (Math.hypot(vx, vz) > 0.1) {
      const stride = Math.sin(this.elapsed * (sprinting ? 14 : 9)) * 0.55;
      this.kicker.legL.rotation.x = stride;
      this.kicker.legR.rotation.x = -stride;
      this.kicker.armL.rotation.x = -stride * 0.7;
      this.kicker.armR.rotation.x = stride * 0.7;
    }

    this.playerPos.x = THREE.MathUtils.clamp(this.playerPos.x + vx * dt, -18, 18);
    this.playerPos.z = THREE.MathUtils.clamp(this.playerPos.z + vz * dt, 7, 32);

    if (Math.hypot(this.moveInput.x, this.moveInput.y) > 0.1) {
      this.playerFacing = Math.atan2(this.moveInput.x, -this.moveInput.y) + Math.PI;
    }
    this.kicker.root.rotation.y = this.playerFacing + extraYaw;
    this.kicker.root.position.copy(this.playerPos);

    // Momentum-based dribble ball target + skill offsets
    const forwardX = -Math.sin(this.playerFacing);
    const forwardZ = -Math.cos(this.playerFacing);
    const rightX = -forwardZ;
    const rightZ = forwardX;
    const targetOffsetX = forwardX * skillFwd + rightX * skillLat + (sprinting ? forwardX * 0.25 : 0);
    const targetOffsetZ = forwardZ * skillFwd + rightZ * skillLat + (sprinting ? forwardZ * 0.25 : 0);
    this.dribbleBallOffset.x = THREE.MathUtils.lerp(this.dribbleBallOffset.x, targetOffsetX, Math.min(1, dt * 14));
    this.dribbleBallOffset.z = THREE.MathUtils.lerp(this.dribbleBallOffset.z, targetOffsetZ, Math.min(1, dt * 14));
    this.dribbleBallOffset.y = BALL_RADIUS + skillLift;

    this.ball.pos.x = this.playerPos.x + this.dribbleBallOffset.x;
    this.ball.pos.z = this.playerPos.z + this.dribbleBallOffset.z;
    this.ball.pos.y = this.dribbleBallOffset.y;
    this.ballMesh.position.set(this.ball.pos.x, this.ball.pos.y, this.ball.pos.z);

    if (this.trailLine.visible) {
      this.trailPoints.push(this.ballMesh.position.clone());
      if (this.trailPoints.length > 20) this.trailPoints.shift();
      this.trailLine.geometry.setFromPoints(this.trailPoints);
    }

    this.dribbleRing.visible = true;
    this.dribbleRing.position.set(this.playerPos.x, 0.03, this.playerPos.z);

    for (const d of this.defenders) {
      if (d.stunTimer > 0) {
        d.stunTimer -= dt;
        d.rig.dizzyGroup.rotation.y += dt * 6;
        if (d.stunTimer <= 0) d.rig.dizzyGroup.visible = false;
        continue;
      }
      // Press defender runs straight at player; Jockey defender cuts off the shooting lane toward goal
      const targetPos =
        d.role === 'jockey'
          ? new THREE.Vector3(this.playerPos.x * 0.55 + d.homeOffsetX * 0.35, 0, Math.max(8, this.playerPos.z - 4.2))
          : this.playerPos;
      const toTarget = new THREE.Vector3().subVectors(targetPos, d.pos);
      const distToTarget = toTarget.length();
      if (distToTarget > 0.25) {
        toTarget.normalize();
        d.pos.addScaledVector(toTarget, d.speed * dt);
        d.rig.root.position.copy(d.pos);
        d.rig.root.lookAt(this.playerPos.x, 0, this.playerPos.z);
        d.rig.root.rotateY(Math.PI);
      }
      if (d.pos.distanceTo(this.playerPos) < 0.85 && !this.activeSkill) {
        this.finishShot('save');
        return;
      }
    }
  }

  private updateCelebration(): void {
    const skin = getPlayerSkin(this.save.equippedSkin);
    const t = this.elapsed;
    switch (skin.celebration) {
      case 'sky_point':
        this.kicker.armL.rotation.set(-2.6, 0, -0.35);
        this.kicker.armR.rotation.set(-2.6, 0, 0.35);
        this.kicker.head.rotation.x = -0.35;
        break;
      case 'belligol':
        this.kicker.armL.rotation.set(0, 0, -1.45);
        this.kicker.armR.rotation.set(0, 0, 1.45);
        this.kicker.head.rotation.x = -0.18;
        break;
      case 'siuuu':
        this.kicker.root.position.y = Math.abs(Math.sin(t * 7)) * 0.45;
        this.kicker.armL.rotation.set(0.4, 0, -1.1);
        this.kicker.armR.rotation.set(0.4, 0, 1.1);
        break;
      case 'crossed_arms':
        this.kicker.armL.rotation.set(-1.1, 0.7, 0.3);
        this.kicker.armR.rotation.set(-1.1, -0.7, -0.3);
        break;
      case 'shaka':
        this.kicker.torso.rotation.z = Math.sin(t * 9) * 0.16;
        this.kicker.armL.rotation.set(-1.4, 0.3, -0.8 + Math.sin(t * 10) * 0.3);
        this.kicker.armR.rotation.set(-1.4, -0.3, 0.8 - Math.sin(t * 10) * 0.3);
        break;
      case 'zen_hover':
        this.kicker.pelvis.position.y = 0.76 + Math.sin(t * 3.5) * 0.08;
        this.kicker.legL.rotation.set(-1.1, 0, -0.5);
        this.kicker.legR.rotation.set(-1.1, 0, 0.5);
        this.kicker.armL.rotation.set(-0.6, 0, -0.65);
        this.kicker.armR.rotation.set(-0.6, 0, 0.65);
        break;
      case 'samba_hop':
        this.kicker.root.position.y = Math.abs(Math.sin(t * 10)) * 0.28;
        this.kicker.armL.rotation.set(-2.2, 0, Math.sin(t * 12) * 0.4);
        this.kicker.armR.rotation.set(-1.2, 0, -Math.sin(t * 12) * 0.4);
        break;
      case 'flex_304':
        this.kicker.armL.rotation.set(-1.55, 0.45, -0.35);
        this.kicker.armR.rotation.set(-1.55, -0.45, 0.35);
        this.kicker.forearmL.rotation.set(-1.1, 0, 0);
        this.kicker.forearmR.rotation.set(-1.1, 0, 0);
        break;
    }
  }

  private updateCamera(dt: number): void {
    const desiredPos = new THREE.Vector3();
    const desiredLook = new THREE.Vector3();

    if (this.gkPov) {
      desiredPos.set(this.keeper.root.position.x, 1.65, this.keeper.root.position.z - 0.15);
      desiredLook.set(this.ball.pos.x, this.ball.pos.y, this.ball.pos.z);
    } else if (this.phase === 'replay') {
      if (this.replayCam === 'follow') {
        desiredPos.set(this.ballMesh.position.x + 2.5, this.ballMesh.position.y + 1.8, this.ballMesh.position.z + 4.8);
        desiredLook.copy(this.ballMesh.position);
      } else if (this.replayCam === 'behind_goal') {
        desiredPos.set(0, 2.5, -5.5);
        desiredLook.copy(this.ballMesh.position);
      } else if (this.replayCam === 'gk_stretch') {
        desiredPos.set(this.keeper.root.position.x + 3.2, 1.4, 2.2);
        desiredLook.set(this.keeper.root.position.x, 1.1, 0.3);
      } else {
        desiredPos.set(10, 5.5, 16);
        desiredLook.copy(this.ballMesh.position);
      }
    } else if (this.phase === 'dribble') {
      desiredPos.set(this.playerPos.x * 0.75, 4.6, this.playerPos.z + 8.5);
      desiredLook.set(this.playerPos.x * 0.4, 1.1, this.playerPos.z - 10);
    } else {
      desiredPos.set(this.ball.pos.x * 0.85 + 0.5, 3.15, this.ball.pos.z + 6.4);
      desiredLook.set(this.aimPoint.x * 0.35, 1.25, 0);
    }

    if (this.shakeTime > 0) {
      const m = this.shakeIntensity * (this.shakeTime / 0.32);
      desiredPos.x += (Math.random() - 0.5) * m;
      desiredPos.y += (Math.random() - 0.5) * m;
    }

    this.camera.position.lerp(desiredPos, Math.min(1, dt * 8));
    this.camera.lookAt(desiredLook);
  }

  private emitHud(): void {
    this.onHudUpdate({
      mode: this.mode,
      score: this.score,
      bestScore: this.save.bestScores[this.mode],
      coins: this.save.coins,
      streak: this.streak,
      round: this.round,
      maxRounds: this.maxRounds,
      timeLeft: this.timeLeft,
      power: this.power,
      isCharging: this.isCharging,
      sweetSpot: this.power >= SWEET_SPOT_MIN && this.power <= SWEET_SPOT_MAX,
      curve: this.curve,
      strikeX: this.strikeX,
      strikeY: this.strikeY,
      stamina: this.stamina,
      skillCooldowns: this.skillCooldowns.map((c, i) => {
        const def = getSkillMove(this.save.equippedSkills[i]);
        return def.cooldown > 0 ? c / def.cooldown : 0;
      }),
      equippedSkills: [...this.save.equippedSkills],
      bannerText: this.bannerText,
      bannerSub: this.bannerSub,
      bannerTone: this.bannerTone,
      phase: this.phase,
      replayCam: this.replayCam,
      gkPov: this.gkPov,
      gkRay: this.gkRay,
      timeOfDay: this.save.timeOfDay,
      soundEnabled: this.save.soundEnabled,
      distanceMeters: Math.round(Math.hypot(this.ball.pos.x, this.ball.pos.z)),
      shotSpeedKmh: this.shotSpeedKmh,
    });
  }
}

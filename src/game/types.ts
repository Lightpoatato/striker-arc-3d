export type GameMode = 'gauntlet' | 'target_blitz' | 'keeper_duel' | 'dribble_shoot';

export type TimeOfDay = 'night' | 'dusk' | 'day';

export type ReplayCamera = 'broadcast' | 'follow' | 'behind_goal' | 'gk_stretch';

export type SpinPreset = 'under' | 'flat' | 'dip';

export type CelebrationId =
  | 'sky_point'
  | 'siuuu'
  | 'crossed_arms'
  | 'shaka'
  | 'zen_hover'
  | 'samba_hop'
  | 'flex_304'
  | 'belligol';

export type SkillMoveId =
  | 'body_feint'
  | 'step_over'
  | 'la_croqueta'
  | 'nutmeg_roll'
  | 'elastico'
  | 'roulette_360'
  | 'heel_to_heel'
  | 'rainbow_flick'
  | 'ball_roll_drag'
  | 'sombrero_turn';

export interface SkillMoveDef {
  id: SkillMoveId;
  name: string;
  description: string;
  cost: number;
  cooldown: number;
  duration: number;
  bonusCoins: number;
  badge?: string;
}

export interface PlayerSkinDef {
  id: string;
  name: string;
  number: string;
  cost: number;
  jerseyPrimary: string;
  jerseySecondary: string;
  shortsColor: string;
  sockColor: string;
  skinColor: string;
  hairColor: string;
  hairStyle: 'short' | 'fade' | 'bun' | 'curly' | 'taper';
  beard?: boolean;
  bootColor: string;
  celebration: CelebrationId;
  celebrationName: string;
}

export interface CareerStats {
  goals: number;
  shots: number;
  savesAgainst: number;
  topBins: number;
  ankleBreakers: number;
  bestStreak: number;
  maxShotKmh: number;
}

export interface SaveData {
  coins: number;
  bestScores: Record<GameMode, number>;
  unlockedSkills: SkillMoveId[];
  equippedSkills: SkillMoveId[];
  unlockedSkins: string[];
  equippedSkin: string;
  timeOfDay: TimeOfDay;
  soundEnabled: boolean;
  leftHanded: boolean;
  stats: CareerStats;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface BallState {
  pos: Vec3;
  vel: Vec3;
  omega: Vec3; // spin in rad/s (x: topspin/backspin, y: curve)
  isRolling: boolean;
  active: boolean;
  bounces: number;
}

export interface HudSnapshot {
  mode: GameMode;
  score: number;
  bestScore: number;
  coins: number;
  streak: number;
  round: number;
  maxRounds: number;
  timeLeft: number;
  power: number; // 0..1
  isCharging: boolean;
  sweetSpot: boolean;
  curve: number; // -1..1
  strikeX: number; // -1..1
  strikeY: number; // -1..1
  stamina: number; // 0..1
  skillCooldowns: number[]; // 0..1 remaining for 4 slots
  equippedSkills: SkillMoveId[];
  bannerText: string;
  bannerSub: string;
  bannerTone: 'goal' | 'save' | 'post' | 'miss' | 'bonus' | 'info' | '';
  phase: 'aim' | 'runup' | 'flight' | 'result' | 'dribble' | 'gameover' | 'replay';
  replayCam: ReplayCamera;
  gkPov: boolean;
  gkRay: boolean;
  timeOfDay: TimeOfDay;
  soundEnabled: boolean;
  distanceMeters: number;
  shotSpeedKmh: number;
}

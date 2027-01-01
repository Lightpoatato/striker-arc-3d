import { PlayerSkinDef, SaveData, SkillMoveDef } from './types';

export const FIXED_DT = 1 / 120;
export const GRAVITY = -14.8;
export const BALL_RADIUS = 0.22;
export const GOAL_WIDTH = 7.32;
export const GOAL_HALF_W = GOAL_WIDTH / 2;
export const GOAL_HEIGHT = 2.44;
export const GOAL_DEPTH = 2.2;
export const POST_RADIUS = 0.065;

export const SWEET_SPOT_MIN = 0.76;
export const SWEET_SPOT_MAX = 0.88;

export const PITCH_WIDTH = 68;
export const PITCH_LENGTH = 84;

export const SAVE_KEY = 'striker_arc_3d_v2';

export const SKILL_MOVES: SkillMoveDef[] = [
  {
    id: 'body_feint',
    name: 'Body Feint',
    description: 'Sharp shoulder drop & cut.',
    cost: 0,
    cooldown: 1.4,
    duration: 0.45,
    bonusCoins: 25,
  },
  {
    id: 'step_over',
    name: 'Step-Over',
    description: 'Scissor step-over around the ball.',
    cost: 0,
    cooldown: 1.7,
    duration: 0.55,
    bonusCoins: 30,
  },
  {
    id: 'la_croqueta',
    name: 'La Croqueta',
    description: 'Tight side-to-side inside-foot glide.',
    cost: 150,
    cooldown: 1.8,
    duration: 0.45,
    bonusCoins: 40,
  },
  {
    id: 'nutmeg_roll',
    name: 'Nutmeg Roll',
    description: 'Sole roll through legs (+60 bonus).',
    cost: 250,
    cooldown: 2.3,
    duration: 0.5,
    bonusCoins: 60,
    badge: '+60',
  },
  {
    id: 'elastico',
    name: 'Elastico',
    description: 'Whip ball outside then snap inside.',
    cost: 350,
    cooldown: 2.2,
    duration: 0.5,
    bonusCoins: 50,
  },
  {
    id: 'roulette_360',
    name: 'Roulette 360',
    description: 'Full 360° spin around the tackler.',
    cost: 450,
    cooldown: 2.6,
    duration: 0.65,
    bonusCoins: 55,
  },
  {
    id: 'heel_to_heel',
    name: 'Heel-to-Heel',
    description: 'Forward burst flick into space.',
    cost: 550,
    cooldown: 2.1,
    duration: 0.48,
    bonusCoins: 45,
  },
  {
    id: 'rainbow_flick',
    name: 'Rainbow Flick',
    description: 'High arc loft over defender (+60).',
    cost: 700,
    cooldown: 3.0,
    duration: 0.7,
    bonusCoins: 60,
    badge: '+60',
  },
  {
    id: 'ball_roll_drag',
    name: 'Ball Roll Drag',
    description: 'Drag-back fake freezes lunging foes.',
    cost: 850,
    cooldown: 2.7,
    duration: 0.58,
    bonusCoins: 65,
  },
  {
    id: 'sombrero_turn',
    name: 'Sombrero Turn',
    description: 'Golden-trail flick over defender (+80).',
    cost: 1100,
    cooldown: 3.2,
    duration: 0.72,
    bonusCoins: 80,
    badge: '+80',
  },
];

export const PLAYER_SKINS: PlayerSkinDef[] = [
  {
    id: 'messi',
    name: 'L. Messi',
    number: '10',
    cost: 0,
    jerseyPrimary: '#75b8ff',
    jerseySecondary: '#ffffff',
    shortsColor: '#0e1726',
    sockColor: '#75b8ff',
    skinColor: '#f1c7a5',
    hairColor: '#3a2618',
    hairStyle: 'short',
    beard: true,
    bootColor: '#f5c542',
    celebration: 'sky_point',
    celebrationName: 'Double-Index Sky Point',
  },
  {
    id: 'ronaldo',
    name: 'C. Ronaldo',
    number: '7',
    cost: 300,
    jerseyPrimary: '#c81d25',
    jerseySecondary: '#0f7a3d',
    shortsColor: '#c81d25',
    sockColor: '#0f7a3d',
    skinColor: '#d9a47e',
    hairColor: '#1f1612',
    hairStyle: 'fade',
    bootColor: '#ff4d6d',
    celebration: 'siuuu',
    celebrationName: 'Siuuu Jump & Spin',
  },
  {
    id: 'mbappe',
    name: 'K. Mbappe',
    number: '9',
    cost: 450,
    jerseyPrimary: '#1a42a8',
    jerseySecondary: '#e63946',
    shortsColor: '#ffffff',
    sockColor: '#e63946',
    skinColor: '#7a4b2a',
    hairColor: '#121010',
    hairStyle: 'fade',
    bootColor: '#38bdf8',
    celebration: 'crossed_arms',
    celebrationName: 'Crossed-Arms Power Pose',
  },
  {
    id: 'neymar',
    name: 'Neymar Jr',
    number: '11',
    cost: 550,
    jerseyPrimary: '#facc15',
    jerseySecondary: '#15803d',
    shortsColor: '#1d4ed8',
    sockColor: '#ffffff',
    skinColor: '#c68a63',
    hairColor: '#2c1e12',
    hairStyle: 'curly',
    bootColor: '#fb7185',
    celebration: 'shaka',
    celebrationName: 'Shaka Dance Groove',
  },
  {
    id: 'haaland',
    name: 'E. Haaland',
    number: '9',
    cost: 650,
    jerseyPrimary: '#67c3f3',
    jerseySecondary: '#ffffff',
    shortsColor: '#ffffff',
    sockColor: '#67c3f3',
    skinColor: '#f6d5ba',
    hairColor: '#e6c27a',
    hairStyle: 'bun',
    bootColor: '#a3e635',
    celebration: 'zen_hover',
    celebrationName: 'Zen Meditation Hover',
  },
  {
    id: 'vinijr',
    name: 'Vini Jr',
    number: '7',
    cost: 750,
    jerseyPrimary: '#f8fafc',
    jerseySecondary: '#d4af37',
    shortsColor: '#f8fafc',
    sockColor: '#f8fafc',
    skinColor: '#6d3f22',
    hairColor: '#151212',
    hairStyle: 'taper',
    bootColor: '#f97316',
    celebration: 'samba_hop',
    celebrationName: 'Samba Hop & Point',
  },
  {
    id: 'yamal',
    name: 'L. Yamal',
    number: '19',
    cost: 900,
    jerseyPrimary: '#172554',
    jerseySecondary: '#9f1239',
    shortsColor: '#172554',
    sockColor: '#9f1239',
    skinColor: '#b07b56',
    hairColor: '#1d1714',
    hairStyle: 'curly',
    bootColor: '#22d3ee',
    celebration: 'flex_304',
    celebrationName: '304 Hands Flex',
  },
  {
    id: 'bellingham',
    name: 'J. Bellingham',
    number: '5',
    cost: 1000,
    jerseyPrimary: '#f8fafc',
    jerseySecondary: '#111827',
    shortsColor: '#f8fafc',
    sockColor: '#111827',
    skinColor: '#8d5a3b',
    hairColor: '#161311',
    hairStyle: 'fade',
    bootColor: '#e2e8f0',
    celebration: 'belligol',
    celebrationName: 'Open Arms Belligol',
  },
];

export const DEFAULT_SAVE: SaveData = {
  coins: 200,
  bestScores: {
    gauntlet: 0,
    target_blitz: 0,
    keeper_duel: 0,
    dribble_shoot: 0,
  },
  unlockedSkills: ['body_feint', 'step_over'],
  equippedSkills: ['body_feint', 'step_over', 'body_feint', 'step_over'],
  unlockedSkins: ['messi'],
  equippedSkin: 'messi',
  timeOfDay: 'night',
  soundEnabled: true,
};

export function getSkillMove(id: string): SkillMoveDef {
  return SKILL_MOVES.find((s) => s.id === id) ?? SKILL_MOVES[0];
}

export function getPlayerSkin(id: string): PlayerSkinDef {
  return PLAYER_SKINS.find((s) => s.id === id) ?? PLAYER_SKINS[0];
}

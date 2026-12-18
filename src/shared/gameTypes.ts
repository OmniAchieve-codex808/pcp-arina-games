export type GameCategory = 'Platformer' | 'Arcade' | 'Puzzle' | 'Action';

export type GameObjectType =
  | 'player'
  | 'platform'
  | 'hazard'
  | 'collectible'
  | 'enemy'
  | 'goal'
  | 'bouncy';

export type RuleTrigger =
  | 'key_left'
  | 'key_right'
  | 'key_up'
  | 'key_down'
  | 'key_action'
  | 'touch_collectible'
  | 'touch_hazard'
  | 'touch_goal'
  | 'touch_bouncy';

export type RuleAction =
  | 'move_left'
  | 'move_right'
  | 'move_up'
  | 'move_down'
  | 'jump'
  | 'shoot_projectile'
  | 'add_score'
  | 'destroy_target'
  | 'bounce_high'
  | 'lose_life'
  | 'restart_scene'
  | 'win_game';

export interface GameObject {
  id: string;
  name: string;
  type: GameObjectType;
  spriteId: string;
  customSpriteUrl?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  color: string;
  speed: number;
  jumpForce: number;
  gravityScale: number;
  bounce: number;
  solid: boolean;
  patrolAxis: 'none' | 'x' | 'y';
  patrolRange: number;
  pointsValue: number;
  depth?: number;
}

export interface GameRule {
  id: string;
  trigger: RuleTrigger;
  action: RuleAction;
  value?: number;
  sfx?: 'coin' | 'jump' | 'hit' | 'win' | 'laser' | 'none';
}

export interface GameSceneBlueprint {
  version: number;
  width: number;
  height: number;
  gridSize: number;
  gravity: number;
  backgroundTheme: 'midnight-ruins' | 'deep-orbit' | 'slate-labyrinth' | 'citadel-night' | 'dawn-horizon';
  cameraStyle?: '2.5d-follow' | '2.5d-overview' | 'flat-2d';
  winCondition: {
    type: 'reach_goal' | 'collect_all' | 'score_target';
    targetScore?: number;
  };
  loseCondition: {
    type: 'fall_out' | 'lives_zero';
    maxLives: number;
  };
  objects: GameObject[];
  rules: GameRule[];
}

export interface PublicUserSummary {
  id: number;
  handle: string;
  displayName: string;
  avatarUrl: string;
  bio?: string;
}

export interface GameSummary {
  id: number;
  slug: string;
  title: string;
  description: string;
  category: GameCategory;
  controlsGuide: string;
  thumbnailUrl: string;
  isPublished: boolean;
  playsCount: number;
  likesCount: number;
  ratingAvg: number;
  featured: boolean;
  createdAt: string;
  updatedAt: string;
  creator: PublicUserSummary;
  likedByMe?: boolean;
  favoritedByMe?: boolean;
}

export interface GameDetail extends GameSummary {
  sceneJson: GameSceneBlueprint;
}

export interface GameComment {
  id: number;
  gameId: number;
  body: string;
  createdAt: string;
  author: PublicUserSummary;
}

export interface LeaderboardEntry {
  id: number;
  score: number;
  createdAt: string;
  player: PublicUserSummary;
  gameTitle?: string;
  gameSlug?: string;
}

export interface CustomSprite {
  id: number;
  name: string;
  category: string;
  dataUrl: string;
  createdAt: string;
}

export const TRIGGER_LABELS: Record<RuleTrigger, string> = {
  key_left: 'When Left / A Held',
  key_right: 'When Right / D Held',
  key_up: 'When Up / W Pressed',
  key_down: 'When Down / S Held',
  key_action: 'When Space / Action Pressed',
  touch_collectible: 'On Player Touches Collectible',
  touch_hazard: 'On Player Touches Hazard or Enemy',
  touch_goal: 'On Player Reaches Goal Portal',
  touch_bouncy: 'On Player Touches Spring Pad',
};

export const ACTION_LABELS: Record<RuleAction, string> = {
  move_left: 'Move Left',
  move_right: 'Move Right',
  move_up: 'Move Up',
  move_down: 'Move Down',
  jump: 'Jump Upward',
  shoot_projectile: 'Fire Energy Bolt',
  add_score: 'Add Points to Score',
  destroy_target: 'Collect / Remove Target',
  bounce_high: 'High Spring Bounce',
  lose_life: 'Lose 1 Life & Knockback',
  restart_scene: 'Restart Level Immediately',
  win_game: 'Complete Level & Win',
};

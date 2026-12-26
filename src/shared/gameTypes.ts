export type GameCategory = 'Platformer' | 'Arcade' | 'Puzzle' | 'Action' | 'Shooter' | 'Casual';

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
  sourceType: 'html5';
  fileSizeBytes: number;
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
  htmlContent: string;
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

export const GAME_CATEGORIES: GameCategory[] = [
  'Arcade',
  'Action',
  'Platformer',
  'Puzzle',
  'Shooter',
  'Casual',
];

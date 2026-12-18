import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import type { GameSceneBlueprint } from '../shared/gameTypes.ts';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  handle: text('handle').notNull().unique(),
  displayName: text('display_name').notNull(),
  bio: text('bio').notNull().default('Indie game maker and arcade player.'),
  avatarUrl: text('avatar_url')
    .notNull()
    .default('/src/assets/images/creator_avatar_default_1797518111080.jpg'),
  passwordHash: text('password_hash'),
  role: text('role').notNull().default('creator'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const games = pgTable('games', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  creatorId: integer('creator_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  category: text('category').notNull().default('Platformer'),
  controlsGuide: text('controls_guide')
    .notNull()
    .default('Arrow Keys or WASD to move, Space to jump or fire.'),
  thumbnailUrl: text('thumbnail_url').notNull().default(''),
  sceneJson: jsonb('scene_json').$type<GameSceneBlueprint>().notNull(),
  isPublished: boolean('is_published').notNull().default(false),
  playsCount: integer('plays_count').notNull().default(0),
  likesCount: integer('likes_count').notNull().default(0),
  ratingAvg: integer('rating_avg').notNull().default(47),
  featured: boolean('featured').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const gameLikes = pgTable(
  'game_likes',
  {
    id: serial('id').primaryKey(),
    gameId: integer('game_id')
      .references(() => games.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('game_likes_game_user_idx').on(table.gameId, table.userId)],
);

export const gameFavorites = pgTable(
  'game_favorites',
  {
    id: serial('id').primaryKey(),
    gameId: integer('game_id')
      .references(() => games.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('game_favorites_game_user_idx').on(table.gameId, table.userId)],
);

export const recentPlays = pgTable(
  'recent_plays',
  {
    id: serial('id').primaryKey(),
    gameId: integer('game_id')
      .references(() => games.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    lastPlayedAt: timestamp('last_played_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('recent_plays_game_user_idx').on(table.gameId, table.userId)],
);

export const comments = pgTable('comments', {
  id: serial('id').primaryKey(),
  gameId: integer('game_id')
    .references(() => games.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  body: text('body').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const scores = pgTable('scores', {
  id: serial('id').primaryKey(),
  gameId: integer('game_id')
    .references(() => games.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  score: integer('score').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const customSprites = pgTable('custom_sprites', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  category: text('category').notNull().default('Custom'),
  dataUrl: text('data_url').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  games: many(games),
  comments: many(comments),
  scores: many(scores),
  customSprites: many(customSprites),
}));

export const gamesRelations = relations(games, ({ one, many }) => ({
  creator: one(users, {
    fields: [games.creatorId],
    references: [users.id],
  }),
  comments: many(comments),
  scores: many(scores),
}));

export const commentsRelations = relations(comments, ({ one }) => ({
  game: one(games, {
    fields: [comments.gameId],
    references: [games.id],
  }),
  author: one(users, {
    fields: [comments.userId],
    references: [users.id],
  }),
}));

export const scoresRelations = relations(scores, ({ one }) => ({
  game: one(games, {
    fields: [scores.gameId],
    references: [games.id],
  }),
  player: one(users, {
    fields: [scores.userId],
    references: [users.id],
  }),
}));

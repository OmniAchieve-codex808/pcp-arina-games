import crypto from 'crypto';
import { and, desc, eq, ilike, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  comments,
  customSprites,
  gameFavorites,
  gameLikes,
  games,
  recentPlays,
  scores,
  users,
} from './schema.ts';
import { SEED_GAMES } from './seedTemplates.ts';
import type {
  CustomSprite,
  GameCategory,
  GameComment,
  GameDetail,
  GameSceneBlueprint,
  GameSummary,
  LeaderboardEntry,
  PublicUserSummary,
} from '../shared/gameTypes.ts';

function sanitizeHandle(raw: string): string {
  const cleaned = raw.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 18);
  return cleaned || 'player';
}

function slugifyTitle(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || 'arcade-game'}-${suffix}`;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, key] = parts;
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export async function getUserByUid(uid: string) {
  try {
    const rows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database getUserByUid failed:', error);
    throw new Error('Failed to load user profile.', { cause: error });
  }
}

export async function getUserByEmail(email: string) {
  try {
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.email, email.toLowerCase().trim()))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database getUserByEmail failed:', error);
    throw new Error('Failed to load account.', { cause: error });
  }
}

export async function getOrCreateFirebaseUser(input: {
  uid: string;
  email: string;
  displayName: string;
  avatarUrl?: string;
}) {
  try {
    const normalizedEmail = input.email.toLowerCase().trim();
    const existingByEmail = await db
      .select()
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    if (existingByEmail[0]) {
      const updated = await db
        .update(users)
        .set({
          uid: input.uid,
          displayName: existingByEmail[0].displayName || input.displayName,
          avatarUrl: existingByEmail[0].avatarUrl || input.avatarUrl || '/src/assets/images/creator_avatar_default_1797518111080.jpg',
        })
        .where(eq(users.id, existingByEmail[0].id))
        .returning();
      return updated[0];
    }

    const baseHandle = sanitizeHandle(input.displayName || normalizedEmail.split('@')[0] || 'maker');
    const uniqueHandle = `${baseHandle}_${crypto.randomBytes(2).toString('hex')}`;
    const result = await db
      .insert(users)
      .values({
        uid: input.uid,
        email: normalizedEmail,
        handle: uniqueHandle,
        displayName: input.displayName || 'Creator',
        avatarUrl: input.avatarUrl || '/src/assets/images/creator_avatar_default_1797518111080.jpg',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email: normalizedEmail },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database getOrCreateFirebaseUser failed:', error);
    throw new Error('Failed to synchronize user account.', { cause: error });
  }
}

export async function registerEmailUser(input: {
  email: string;
  password: string;
  displayName: string;
  handle: string;
}) {
  try {
    const normalizedEmail = input.email.toLowerCase().trim();
    const cleanedHandle = sanitizeHandle(input.handle || input.displayName);
    const existingEmail = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);
    if (existingEmail.length > 0) {
      throw new Error('An account with that email already exists.');
    }

    let finalHandle = cleanedHandle;
    const existingHandle = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.handle, finalHandle))
      .limit(1);
    if (existingHandle.length > 0) {
      finalHandle = `${cleanedHandle}_${crypto.randomBytes(2).toString('hex')}`;
    }

    const uid = `local:${crypto.randomUUID()}`;
    const passwordHash = hashPassword(input.password);
    const inserted = await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail,
        handle: finalHandle,
        displayName: input.displayName.trim() || finalHandle,
        passwordHash,
      })
      .returning();
    return inserted[0];
  } catch (error) {
    if (error instanceof Error && error.message.includes('already exists')) {
      throw error;
    }
    console.error('Database registerEmailUser failed:', error);
    throw new Error('Registration failed. Please try again.', { cause: error });
  }
}

export async function updateUserProfile(
  userId: number,
  updates: { displayName?: string; handle?: string; bio?: string; avatarUrl?: string },
) {
  try {
    const setData: Partial<typeof users.$inferInsert> = {};
    if (updates.displayName !== undefined && updates.displayName.trim()) {
      setData.displayName = updates.displayName.trim().slice(0, 48);
    }
    if (updates.bio !== undefined) {
      setData.bio = updates.bio.trim().slice(0, 240);
    }
    if (updates.handle !== undefined && updates.handle.trim()) {
      const cleaned = sanitizeHandle(updates.handle);
      const conflict = await db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.handle, cleaned), sql`${users.id} != ${userId}`))
        .limit(1);
      if (conflict.length > 0) {
        throw new Error('That handle is already taken.');
      }
      setData.handle = cleaned;
    }
    if (updates.avatarUrl !== undefined && updates.avatarUrl.trim()) {
      setData.avatarUrl = updates.avatarUrl.trim();
    }
    const updated = await db
      .update(users)
      .set(setData)
      .where(eq(users.id, userId))
      .returning();
    return updated[0];
  } catch (error) {
    if (error instanceof Error && error.message.includes('already taken')) {
      throw error;
    }
    console.error('Database updateUserProfile failed:', error);
    throw new Error('Failed to update profile.', { cause: error });
  }
}

let seededChecked = false;

export async function ensureStarterGamesSeeded(): Promise<void> {
  if (seededChecked) return;
  try {
    const countRows = await db.select({ count: sql<number>`count(*)::int` }).from(games);
    const totalGames = countRows[0]?.count ?? 0;
    if (totalGames > 0) {
      seededChecked = true;
      return;
    }

    const studioUid = 'system:arcadeforge-studio';
    const existingStudio = await db
      .select()
      .from(users)
      .where(eq(users.uid, studioUid))
      .limit(1);

    let studioUser = existingStudio[0];
    if (!studioUser) {
      const inserted = await db
        .insert(users)
        .values({
          uid: studioUid,
          email: 'studio@arcadeforge.app',
          handle: 'arcadeforge_collective',
          displayName: 'ArcadeForge Collective',
          bio: 'Official curated showcase worlds built inside the ArcadeForge 2D Studio.',
          avatarUrl: '/src/assets/images/creator_avatar_default_1797518111080.jpg',
          role: 'curator',
        })
        .onConflictDoNothing()
        .returning();
      studioUser = inserted[0] ?? (await getUserByUid(studioUid))!;
    }

    for (const seed of SEED_GAMES) {
      const existing = await db
        .select({ id: games.id })
        .from(games)
        .where(eq(games.slug, seed.slug))
        .limit(1);
      if (existing.length === 0) {
        const [createdGame] = await db
          .insert(games)
          .values({
            slug: seed.slug,
            creatorId: studioUser.id,
            title: seed.title,
            description: seed.description,
            category: seed.category,
            controlsGuide: seed.controlsGuide,
            thumbnailUrl: seed.thumbnailUrl,
            sceneJson: seed.sceneJson,
            isPublished: true,
            playsCount: seed.playsCount,
            likesCount: seed.likesCount,
            ratingAvg: seed.ratingAvg,
            featured: seed.featured,
          })
          .returning();

        if (createdGame) {
          await db.insert(scores).values([
            { gameId: createdGame.id, userId: studioUser.id, score: 450 },
            { gameId: createdGame.id, userId: studioUser.id, score: 320 },
          ]);
          await db.insert(comments).values({
            gameId: createdGame.id,
            userId: studioUser.id,
            body: 'Built and published with the visual rule editor. Try beating the top score or remixing the layout in the Studio!',
          });
        }
      }
    }
    seededChecked = true;
  } catch (error) {
    console.error('Starter seeding skipped due to error:', error);
  }
}

function mapCreator(row: {
  id: number;
  handle: string;
  displayName: string;
  avatarUrl: string;
  bio?: string;
}): PublicUserSummary {
  return {
    id: row.id,
    handle: row.handle,
    displayName: row.displayName,
    avatarUrl: row.avatarUrl,
    bio: row.bio,
  };
}

export async function listPublicGames(options: {
  search?: string;
  category?: string;
  sort?: 'trending' | 'top' | 'new';
  viewerUserId?: number;
}): Promise<GameSummary[]> {
  await ensureStarterGamesSeeded();
  try {
    const conditions = [eq(games.isPublished, true)];
    if (options.category && options.category !== 'All') {
      conditions.push(eq(games.category, options.category));
    }
    if (options.search && options.search.trim()) {
      const pattern = `%${options.search.trim()}%`;
      conditions.push(or(ilike(games.title, pattern), ilike(games.description, pattern))!);
    }

    const orderBy =
      options.sort === 'new'
        ? [desc(games.createdAt)]
        : options.sort === 'top'
          ? [desc(games.likesCount), desc(games.ratingAvg)]
          : [desc(games.featured), desc(games.playsCount)];

    const rows = await db
      .select({
        game: games,
        creator: {
          id: users.id,
          handle: users.handle,
          displayName: users.displayName,
          avatarUrl: users.avatarUrl,
        },
      })
      .from(games)
      .innerJoin(users, eq(games.creatorId, users.id))
      .where(and(...conditions))
      .orderBy(...orderBy)
      .limit(48);

    let likedSet = new Set<number>();
    let favSet = new Set<number>();
    if (options.viewerUserId) {
      const [likesRows, favRows] = await Promise.all([
        db.select({ gameId: gameLikes.gameId }).from(gameLikes).where(eq(gameLikes.userId, options.viewerUserId)),
        db.select({ gameId: gameFavorites.gameId }).from(gameFavorites).where(eq(gameFavorites.userId, options.viewerUserId)),
      ]);
      likedSet = new Set(likesRows.map((r) => r.gameId));
      favSet = new Set(favRows.map((r) => r.gameId));
    }

    return rows.map(({ game, creator }) => ({
      id: game.id,
      slug: game.slug,
      title: game.title,
      description: game.description,
      category: game.category as GameCategory,
      controlsGuide: game.controlsGuide,
      thumbnailUrl: game.thumbnailUrl,
      isPublished: game.isPublished,
      playsCount: game.playsCount,
      likesCount: game.likesCount,
      ratingAvg: game.ratingAvg,
      featured: game.featured,
      createdAt: game.createdAt.toISOString(),
      updatedAt: game.updatedAt.toISOString(),
      creator: mapCreator(creator),
      likedByMe: likedSet.has(game.id),
      favoritedByMe: favSet.has(game.id),
    }));
  } catch (error) {
    console.error('Database listPublicGames failed:', error);
    throw new Error('Failed to load community games.', { cause: error });
  }
}

export async function getGameBySlugOrId(
  identifier: string,
  viewerUserId?: number,
): Promise<GameDetail | null> {
  await ensureStarterGamesSeeded();
  try {
    const numericId = /^\d+$/.test(identifier) ? Number(identifier) : null;
    const whereClause = numericId
      ? or(eq(games.slug, identifier), eq(games.id, numericId))
      : eq(games.slug, identifier);

    const rows = await db
      .select({
        game: games,
        creator: {
          id: users.id,
          handle: users.handle,
          displayName: users.displayName,
          avatarUrl: users.avatarUrl,
          bio: users.bio,
        },
      })
      .from(games)
      .innerJoin(users, eq(games.creatorId, users.id))
      .where(whereClause)
      .limit(1);

    const row = rows[0];
    if (!row) return null;
    if (!row.game.isPublished && row.game.creatorId !== viewerUserId) {
      return null;
    }

    let likedByMe = false;
    let favoritedByMe = false;
    if (viewerUserId) {
      const [likeRow, favRow] = await Promise.all([
        db
          .select({ id: gameLikes.id })
          .from(gameLikes)
          .where(and(eq(gameLikes.gameId, row.game.id), eq(gameLikes.userId, viewerUserId)))
          .limit(1),
        db
          .select({ id: gameFavorites.id })
          .from(gameFavorites)
          .where(and(eq(gameFavorites.gameId, row.game.id), eq(gameFavorites.userId, viewerUserId)))
          .limit(1),
      ]);
      likedByMe = likeRow.length > 0;
      favoritedByMe = favRow.length > 0;
    }

    return {
      id: row.game.id,
      slug: row.game.slug,
      title: row.game.title,
      description: row.game.description,
      category: row.game.category as GameCategory,
      controlsGuide: row.game.controlsGuide,
      thumbnailUrl: row.game.thumbnailUrl,
      isPublished: row.game.isPublished,
      playsCount: row.game.playsCount,
      likesCount: row.game.likesCount,
      ratingAvg: row.game.ratingAvg,
      featured: row.game.featured,
      createdAt: row.game.createdAt.toISOString(),
      updatedAt: row.game.updatedAt.toISOString(),
      creator: mapCreator(row.creator),
      likedByMe,
      favoritedByMe,
      sceneJson: row.game.sceneJson,
    };
  } catch (error) {
    console.error('Database getGameBySlugOrId failed:', error);
    throw new Error('Failed to load game.', { cause: error });
  }
}

export async function createOrUpdateGame(input: {
  id?: number;
  creatorId: number;
  title: string;
  description: string;
  category: GameCategory;
  controlsGuide: string;
  thumbnailUrl: string;
  sceneJson: GameSceneBlueprint;
  isPublished: boolean;
}): Promise<GameDetail> {
  try {
    const safeTitle = input.title.trim().slice(0, 80) || 'Untitled Arcade Project';
    const safeDesc = input.description.trim().slice(0, 800);
    const safeControls = input.controlsGuide.trim().slice(0, 200) || 'WASD / Arrows to Move, Space for Action';
    const safeCategory: GameCategory = ['Platformer', 'Arcade', 'Puzzle', 'Action'].includes(
      input.category,
    )
      ? input.category
      : 'Platformer';

    let savedId: number;
    if (input.id) {
      const existing = await db.select().from(games).where(eq(games.id, input.id)).limit(1);
      if (!existing[0]) {
        throw new Error('Game project not found.');
      }
      if (existing[0].creatorId !== input.creatorId) {
        throw new Error('You do not have permission to edit this game.');
      }
      const [updated] = await db
        .update(games)
        .set({
          title: safeTitle,
          description: safeDesc,
          category: safeCategory,
          controlsGuide: safeControls,
          thumbnailUrl: input.thumbnailUrl,
          sceneJson: input.sceneJson,
          isPublished: input.isPublished,
          updatedAt: new Date(),
        })
        .where(eq(games.id, input.id))
        .returning();
      savedId = updated.id;
    } else {
      const [inserted] = await db
        .insert(games)
        .values({
          slug: slugifyTitle(safeTitle),
          creatorId: input.creatorId,
          title: safeTitle,
          description: safeDesc,
          category: safeCategory,
          controlsGuide: safeControls,
          thumbnailUrl: input.thumbnailUrl,
          sceneJson: input.sceneJson,
          isPublished: input.isPublished,
        })
        .returning();
      savedId = inserted.id;
    }

    const full = await getGameBySlugOrId(String(savedId), input.creatorId);
    if (!full) throw new Error('Unable to reload saved game.');
    return full;
  } catch (error) {
    if (error instanceof Error && (error.message.includes('permission') || error.message.includes('not found'))) {
      throw error;
    }
    console.error('Database createOrUpdateGame failed:', error);
    throw new Error('Failed to save game project.', { cause: error });
  }
}

export async function deleteUserGame(gameId: number, userId: number): Promise<void> {
  try {
    const existing = await db.select().from(games).where(eq(games.id, gameId)).limit(1);
    if (!existing[0]) throw new Error('Game not found.');
    if (existing[0].creatorId !== userId) {
      throw new Error('You can only delete your own creations.');
    }
    await db.delete(games).where(eq(games.id, gameId));
  } catch (error) {
    if (error instanceof Error && (error.message.includes('only delete') || error.message.includes('not found'))) {
      throw error;
    }
    console.error('Database deleteUserGame failed:', error);
    throw new Error('Failed to delete game.', { cause: error });
  }
}

export async function recordPlay(gameId: number, viewerUserId?: number): Promise<void> {
  try {
    await db
      .update(games)
      .set({ playsCount: sql`${games.playsCount} + 1` })
      .where(eq(games.id, gameId));

    if (viewerUserId) {
      await db
        .insert(recentPlays)
        .values({ gameId, userId: viewerUserId, lastPlayedAt: new Date() })
        .onConflictDoUpdate({
          target: [recentPlays.gameId, recentPlays.userId],
          set: { lastPlayedAt: new Date() },
        });
    }
  } catch (error) {
    console.error('Database recordPlay failed:', error);
  }
}

export async function toggleLike(gameId: number, userId: number) {
  try {
    const existing = await db
      .select({ id: gameLikes.id })
      .from(gameLikes)
      .where(and(eq(gameLikes.gameId, gameId), eq(gameLikes.userId, userId)))
      .limit(1);

    let liked = false;
    if (existing[0]) {
      await db.delete(gameLikes).where(eq(gameLikes.id, existing[0].id));
      await db
        .update(games)
        .set({ likesCount: sql`GREATEST(${games.likesCount} - 1, 0)` })
        .where(eq(games.id, gameId));
      liked = false;
    } else {
      await db.insert(gameLikes).values({ gameId, userId });
      await db
        .update(games)
        .set({ likesCount: sql`${games.likesCount} + 1` })
        .where(eq(games.id, gameId));
      liked = true;
    }

    const updated = await db
      .select({ likesCount: games.likesCount })
      .from(games)
      .where(eq(games.id, gameId))
      .limit(1);
    return { liked, likesCount: updated[0]?.likesCount ?? 0 };
  } catch (error) {
    console.error('Database toggleLike failed:', error);
    throw new Error('Failed to update like.', { cause: error });
  }
}

export async function toggleFavorite(gameId: number, userId: number) {
  try {
    const existing = await db
      .select({ id: gameFavorites.id })
      .from(gameFavorites)
      .where(and(eq(gameFavorites.gameId, gameId), eq(gameFavorites.userId, userId)))
      .limit(1);

    if (existing[0]) {
      await db.delete(gameFavorites).where(eq(gameFavorites.id, existing[0].id));
      return { favorited: false };
    } else {
      await db.insert(gameFavorites).values({ gameId, userId });
      return { favorited: true };
    }
  } catch (error) {
    console.error('Database toggleFavorite failed:', error);
    throw new Error('Failed to update library favorite.', { cause: error });
  }
}

export async function getGameComments(gameId: number): Promise<GameComment[]> {
  try {
    const rows = await db
      .select({
        comment: comments,
        author: {
          id: users.id,
          handle: users.handle,
          displayName: users.displayName,
          avatarUrl: users.avatarUrl,
        },
      })
      .from(comments)
      .innerJoin(users, eq(comments.userId, users.id))
      .where(eq(comments.gameId, gameId))
      .orderBy(desc(comments.createdAt))
      .limit(50);

    return rows.map(({ comment, author }) => ({
      id: comment.id,
      gameId: comment.gameId,
      body: comment.body,
      createdAt: comment.createdAt.toISOString(),
      author: mapCreator(author),
    }));
  } catch (error) {
    console.error('Database getGameComments failed:', error);
    throw new Error('Failed to load comments.', { cause: error });
  }
}

export async function addGameComment(gameId: number, userId: number, body: string): Promise<GameComment> {
  try {
    const clean = body.trim().slice(0, 500);
    if (!clean) throw new Error('Comment cannot be empty.');
    const [inserted] = await db.insert(comments).values({ gameId, userId, body: clean }).returning();
    const authorRows = await db
      .select({
        id: users.id,
        handle: users.handle,
        displayName: users.displayName,
        avatarUrl: users.avatarUrl,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    return {
      id: inserted.id,
      gameId: inserted.gameId,
      body: inserted.body,
      createdAt: inserted.createdAt.toISOString(),
      author: mapCreator(authorRows[0]!),
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes('cannot be empty')) {
      throw error;
    }
    console.error('Database addGameComment failed:', error);
    throw new Error('Failed to post comment.', { cause: error });
  }
}

export async function submitGameScore(gameId: number, userId: number, scoreValue: number) {
  try {
    const cleanScore = Math.max(0, Math.min(999999, Math.round(scoreValue)));
    const [inserted] = await db
      .insert(scores)
      .values({ gameId, userId, score: cleanScore })
      .returning();
    return inserted;
  } catch (error) {
    console.error('Database submitGameScore failed:', error);
    throw new Error('Failed to save score.', { cause: error });
  }
}

export async function getGameLeaderboard(gameId: number): Promise<LeaderboardEntry[]> {
  try {
    const rows = await db
      .select({
        score: scores,
        player: {
          id: users.id,
          handle: users.handle,
          displayName: users.displayName,
          avatarUrl: users.avatarUrl,
        },
      })
      .from(scores)
      .innerJoin(users, eq(scores.userId, users.id))
      .where(eq(scores.gameId, gameId))
      .orderBy(desc(scores.score), desc(scores.createdAt))
      .limit(20);

    return rows.map(({ score, player }) => ({
      id: score.id,
      score: score.score,
      createdAt: score.createdAt.toISOString(),
      player: mapCreator(player),
    }));
  } catch (error) {
    console.error('Database getGameLeaderboard failed:', error);
    throw new Error('Failed to load leaderboard.', { cause: error });
  }
}

export async function getGlobalLeaderboard(): Promise<LeaderboardEntry[]> {
  await ensureStarterGamesSeeded();
  try {
    const rows = await db
      .select({
        score: scores,
        player: {
          id: users.id,
          handle: users.handle,
          displayName: users.displayName,
          avatarUrl: users.avatarUrl,
        },
        gameTitle: games.title,
        gameSlug: games.slug,
      })
      .from(scores)
      .innerJoin(users, eq(scores.userId, users.id))
      .innerJoin(games, eq(scores.gameId, games.id))
      .where(eq(games.isPublished, true))
      .orderBy(desc(scores.score), desc(scores.createdAt))
      .limit(30);

    return rows.map(({ score, player, gameTitle, gameSlug }) => ({
      id: score.id,
      score: score.score,
      createdAt: score.createdAt.toISOString(),
      player: mapCreator(player),
      gameTitle,
      gameSlug,
    }));
  } catch (error) {
    console.error('Database getGlobalLeaderboard failed:', error);
    throw new Error('Failed to load global leaderboard.', { cause: error });
  }
}

export async function getUserDashboardData(userId: number) {
  try {
    const [creationsRows, favoriteRows, recentRows, spritesRows] = await Promise.all([
      db
        .select({
          game: games,
          creator: {
            id: users.id,
            handle: users.handle,
            displayName: users.displayName,
            avatarUrl: users.avatarUrl,
          },
        })
        .from(games)
        .innerJoin(users, eq(games.creatorId, users.id))
        .where(eq(games.creatorId, userId))
        .orderBy(desc(games.updatedAt)),
      db
        .select({
          game: games,
          creator: {
            id: users.id,
            handle: users.handle,
            displayName: users.displayName,
            avatarUrl: users.avatarUrl,
          },
        })
        .from(gameFavorites)
        .innerJoin(games, eq(gameFavorites.gameId, games.id))
        .innerJoin(users, eq(games.creatorId, users.id))
        .where(eq(gameFavorites.userId, userId))
        .orderBy(desc(gameFavorites.createdAt)),
      db
        .select({
          game: games,
          creator: {
            id: users.id,
            handle: users.handle,
            displayName: users.displayName,
            avatarUrl: users.avatarUrl,
          },
        })
        .from(recentPlays)
        .innerJoin(games, eq(recentPlays.gameId, games.id))
        .innerJoin(users, eq(games.creatorId, users.id))
        .where(eq(recentPlays.userId, userId))
        .orderBy(desc(recentPlays.lastPlayedAt))
        .limit(12),
      db
        .select()
        .from(customSprites)
        .where(eq(customSprites.userId, userId))
        .orderBy(desc(customSprites.createdAt))
        .limit(24),
    ]);

    const toSummary = (row: {
      game: typeof games.$inferSelect;
      creator: { id: number; handle: string; displayName: string; avatarUrl: string };
    }): GameSummary => ({
      id: row.game.id,
      slug: row.game.slug,
      title: row.game.title,
      description: row.game.description,
      category: row.game.category as GameCategory,
      controlsGuide: row.game.controlsGuide,
      thumbnailUrl: row.game.thumbnailUrl,
      isPublished: row.game.isPublished,
      playsCount: row.game.playsCount,
      likesCount: row.game.likesCount,
      ratingAvg: row.game.ratingAvg,
      featured: row.game.featured,
      createdAt: row.game.createdAt.toISOString(),
      updatedAt: row.game.updatedAt.toISOString(),
      creator: mapCreator(row.creator),
    });

    return {
      creations: creationsRows.map(toSummary),
      favorites: favoriteRows.map(toSummary),
      recentPlays: recentRows.map(toSummary),
      customSprites: spritesRows.map((s): CustomSprite => ({
        id: s.id,
        name: s.name,
        category: s.category,
        dataUrl: s.dataUrl,
        createdAt: s.createdAt.toISOString(),
      })),
    };
  } catch (error) {
    console.error('Database getUserDashboardData failed:', error);
    throw new Error('Failed to load user dashboard.', { cause: error });
  }
}

export async function saveCustomSprite(
  userId: number,
  name: string,
  dataUrl: string,
): Promise<CustomSprite> {
  try {
    // Only allow safe raster image data URLs (PNG/JPEG/WEBP/GIF) to prevent SVG XSS
    const allowedPrefix = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
    if (!allowedPrefix.test(dataUrl) || dataUrl.length > 350000) {
      throw new Error('Please upload a PNG, JPG, GIF, or WEBP image under 250KB.');
    }
    const cleanName = name.trim().slice(0, 40) || 'Custom Sprite';
    const [inserted] = await db
      .insert(customSprites)
      .values({
        userId,
        name: cleanName,
        category: 'Custom',
        dataUrl,
      })
      .returning();
    return {
      id: inserted.id,
      name: inserted.name,
      category: inserted.category,
      dataUrl: inserted.dataUrl,
      createdAt: inserted.createdAt.toISOString(),
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes('Please upload')) {
      throw error;
    }
    console.error('Database saveCustomSprite failed:', error);
    throw new Error('Failed to upload sprite.', { cause: error });
  }
}

export async function listUserSprites(userId: number): Promise<CustomSprite[]> {
  try {
    const rows = await db
      .select()
      .from(customSprites)
      .where(eq(customSprites.userId, userId))
      .orderBy(desc(customSprites.createdAt))
      .limit(24);
    return rows.map((s) => ({
      id: s.id,
      name: s.name,
      category: s.category,
      dataUrl: s.dataUrl,
      createdAt: s.createdAt.toISOString(),
    }));
  } catch (error) {
    console.error('Database listUserSprites failed:', error);
    throw new Error('Failed to load custom sprites.', { cause: error });
  }
}

import path from 'path';
import dotenv from 'dotenv';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import {
  addGameComment,
  createOrUpdateGame,
  deleteUserGame,
  getGameBySlugOrId,
  getGameComments,
  getGameLeaderboard,
  getGlobalLeaderboard,
  getUserByEmail,
  getUserDashboardData,
  listPublicGames,
  listUserSprites,
  recordPlay,
  registerEmailUser,
  saveCustomSprite,
  submitGameScore,
  toggleFavorite,
  toggleLike,
  updateUserProfile,
  verifyPassword,
} from './src/db/arcadeRepo.ts';
import {
  clearSessionCookie,
  optionalAuth,
  requireAuth,
  setSessionCookie,
  type AuthRequest,
} from './src/middleware/auth.ts';
import type { GameCategory, GameSceneBlueprint } from './src/shared/gameTypes.ts';

dotenv.config();

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

function toClientUser(user: NonNullable<AuthRequest['dbUser']>) {
  return {
    id: user.id,
    uid: user.uid,
    email: user.email,
    handle: user.handle,
    displayName: user.displayName,
    bio: user.bio,
    avatarUrl: user.avatarUrl,
    role: user.role,
  };
}

function isValidSceneBlueprint(scene: unknown): scene is GameSceneBlueprint {
  if (!scene || typeof scene !== 'object') return false;
  const s = scene as GameSceneBlueprint;
  return (
    typeof s.width === 'number' &&
    typeof s.height === 'number' &&
    typeof s.gravity === 'number' &&
    Array.isArray(s.objects) &&
    Array.isArray(s.rules) &&
    s.objects.length <= 200 &&
    s.rules.length <= 80
  );
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/auth/me', optionalAuth, (req: AuthRequest, res) => {
  if (!req.dbUser) {
    res.json({ user: null });
    return;
  }
  res.json({ user: toClientUser(req.dbUser) });
});

app.post('/api/auth/register', async (req, res) => {
  try {
    const { email, password, displayName, handle } = req.body ?? {};
    if (typeof email !== 'string' || !email.includes('@') || email.length > 120) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    const created = await registerEmailUser({
      email,
      password,
      displayName: typeof displayName === 'string' ? displayName : email.split('@')[0] || 'Creator',
      handle: typeof handle === 'string' ? handle : email.split('@')[0] || 'creator',
    });
    setSessionCookie(res, created.uid);
    res.status(201).json({ user: toClientUser(created) });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Registration failed.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const user = await getUserByEmail(email);
    if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    setSessionCookie(res, user.uid);
    res.json({ user: toClientUser(user) });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Unable to sign in right now.' });
  }
});

app.post('/api/auth/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.patch('/api/auth/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { displayName, handle, bio, avatarUrl } = req.body ?? {};
    const updated = await updateUserProfile(req.dbUser!.id, {
      displayName: typeof displayName === 'string' ? displayName : undefined,
      handle: typeof handle === 'string' ? handle : undefined,
      bio: typeof bio === 'string' ? bio : undefined,
      avatarUrl: typeof avatarUrl === 'string' ? avatarUrl : undefined,
    });
    res.json({ user: toClientUser(updated) });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to update profile.';
    res.status(400).json({ error: msg });
  }
});

app.get('/api/games', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const search = typeof req.query['search'] === 'string' ? req.query['search'] : undefined;
    const category = typeof req.query['category'] === 'string' ? req.query['category'] : undefined;
    const sortParam = req.query['sort'];
    const sort = sortParam === 'new' || sortParam === 'top' ? sortParam : 'trending';
    const items = await listPublicGames({
      search,
      category,
      sort,
      viewerUserId: req.dbUser?.id,
    });
    res.json({ games: items });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to load games.';
    res.status(500).json({ error: msg });
  }
});

app.get('/api/games/:slugOrId', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const identifier = String(req.params['slugOrId'] || '');
    const game = await getGameBySlugOrId(identifier, req.dbUser?.id);
    if (!game) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }
    res.json({ game });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to load game.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/games', requireAuth, async (req: AuthRequest, res) => {
  try {
    const {
      id,
      title,
      description,
      category,
      controlsGuide,
      thumbnailUrl,
      sceneJson,
      isPublished,
    } = req.body ?? {};
    if (typeof title !== 'string' || !title.trim()) {
      res.status(400).json({ error: 'Game title is required.' });
      return;
    }
    if (!isValidSceneBlueprint(sceneJson)) {
      res.status(400).json({ error: 'Invalid game scene layout data.' });
      return;
    }
    const safeThumb =
      typeof thumbnailUrl === 'string' &&
      (thumbnailUrl === '' ||
        thumbnailUrl.startsWith('/src/assets/images/') ||
        /^data:image\/(png|jpeg|jpg|webp);base64,/.test(thumbnailUrl))
        ? thumbnailUrl
        : '';

    const saved = await createOrUpdateGame({
      id: typeof id === 'number' ? id : undefined,
      creatorId: req.dbUser!.id,
      title,
      description: typeof description === 'string' ? description : '',
      category: (typeof category === 'string' ? category : 'Platformer') as GameCategory,
      controlsGuide:
        typeof controlsGuide === 'string'
          ? controlsGuide
          : 'WASD / Arrow Keys to Move, Space for Action',
      thumbnailUrl: safeThumb,
      sceneJson,
      isPublished: Boolean(isPublished),
    });
    res.json({ game: saved });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to save game.';
    res.status(400).json({ error: msg });
  }
});

app.delete('/api/games/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const gameId = Number(req.params['id']);
    if (!Number.isInteger(gameId) || gameId <= 0) {
      res.status(400).json({ error: 'Invalid game ID.' });
      return;
    }
    await deleteUserGame(gameId, req.dbUser!.id);
    res.json({ ok: true });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to delete game.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/games/:id/play', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const gameId = Number(req.params['id']);
    if (!Number.isInteger(gameId) || gameId <= 0) {
      res.status(400).json({ error: 'Invalid game ID.' });
      return;
    }
    await recordPlay(gameId, req.dbUser?.id);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Failed to record play.' });
  }
});

app.post('/api/games/:id/like', requireAuth, async (req: AuthRequest, res) => {
  try {
    const gameId = Number(req.params['id']);
    if (!Number.isInteger(gameId) || gameId <= 0) {
      res.status(400).json({ error: 'Invalid game ID.' });
      return;
    }
    const result = await toggleLike(gameId, req.dbUser!.id);
    res.json(result);
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to toggle like.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/games/:id/favorite', requireAuth, async (req: AuthRequest, res) => {
  try {
    const gameId = Number(req.params['id']);
    if (!Number.isInteger(gameId) || gameId <= 0) {
      res.status(400).json({ error: 'Invalid game ID.' });
      return;
    }
    const result = await toggleFavorite(gameId, req.dbUser!.id);
    res.json(result);
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to update favorite.';
    res.status(500).json({ error: msg });
  }
});

app.get('/api/games/:id/comments', async (req, res) => {
  try {
    const gameId = Number(req.params['id']);
    if (!Number.isInteger(gameId) || gameId <= 0) {
      res.status(400).json({ error: 'Invalid game ID.' });
      return;
    }
    const items = await getGameComments(gameId);
    res.json({ comments: items });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to load comments.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/games/:id/comments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const gameId = Number(req.params['id']);
    const body = req.body?.body;
    if (!Number.isInteger(gameId) || gameId <= 0 || typeof body !== 'string') {
      res.status(400).json({ error: 'Invalid comment request.' });
      return;
    }
    const comment = await addGameComment(gameId, req.dbUser!.id, body);
    res.status(201).json({ comment });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to post comment.';
    res.status(400).json({ error: msg });
  }
});

app.get('/api/games/:id/leaderboard', async (req, res) => {
  try {
    const gameId = Number(req.params['id']);
    if (!Number.isInteger(gameId) || gameId <= 0) {
      res.status(400).json({ error: 'Invalid game ID.' });
      return;
    }
    const entries = await getGameLeaderboard(gameId);
    res.json({ entries });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to load leaderboard.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/games/:id/scores', requireAuth, async (req: AuthRequest, res) => {
  try {
    const gameId = Number(req.params['id']);
    const score = Number(req.body?.score);
    if (!Number.isInteger(gameId) || gameId <= 0 || !Number.isFinite(score)) {
      res.status(400).json({ error: 'Invalid score payload.' });
      return;
    }
    const saved = await submitGameScore(gameId, req.dbUser!.id, score);
    res.status(201).json({ score: saved });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to submit score.';
    res.status(500).json({ error: msg });
  }
});

app.get('/api/leaderboards', async (_req, res) => {
  try {
    const entries = await getGlobalLeaderboard();
    res.json({ entries });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to load leaderboards.';
    res.status(500).json({ error: msg });
  }
});

app.get('/api/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    const data = await getUserDashboardData(req.dbUser!.id);
    res.json(data);
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to load dashboard.';
    res.status(500).json({ error: msg });
  }
});

app.get('/api/sprites', requireAuth, async (req: AuthRequest, res) => {
  try {
    const sprites = await listUserSprites(req.dbUser!.id);
    res.json({ sprites });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to load sprites.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/sprites', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { name, dataUrl } = req.body ?? {};
    if (typeof name !== 'string' || typeof dataUrl !== 'string') {
      res.status(400).json({ error: 'Sprite name and image data are required.' });
      return;
    }
    const sprite = await saveCustomSprite(req.dbUser!.id, name, dataUrl);
    res.status(201).json({ sprite });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to upload sprite.';
    res.status(400).json({ error: msg });
  }
});

async function startServer() {
  const isProd = process.env['NODE_ENV'] === 'production';

  if (isProd) {
    const distDir = path.resolve('dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env['PORT']) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`ArcadeForge server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

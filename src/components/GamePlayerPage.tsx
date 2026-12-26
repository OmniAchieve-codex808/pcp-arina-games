import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  ExternalLink,
  Heart,
  Maximize2,
  MessageSquare,
  Minimize2,
  RotateCw,
  Share2,
  Trophy,
  Upload,
} from 'lucide-react';
import type { GameComment, GameDetail, LeaderboardEntry } from '../shared/gameTypes.ts';
import { apiFetch } from '../lib/firebase.ts';

interface GamePlayerPageProps {
  slugOrId: string;
  isSignedIn: boolean;
  currentUserId?: number;
  onNavigate: (path: string) => void;
  onOpenAuth: () => void;
}

function formatSize(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const GamePlayerPage: React.FC<GamePlayerPageProps> = ({
  slugOrId,
  isSignedIn,
  currentUserId,
  onNavigate,
  onOpenAuth,
}) => {
  const [game, setGame] = useState<GameDetail | null>(null);
  const [comments, setComments] = useState<GameComment[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [reloadKey, setReloadKey] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [commentText, setCommentText] = useState('');
  const [postingComment, setPostingComment] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [scoreNotice, setScoreNotice] = useState<string | null>(null);

  const iframeRef = useRef<HTMLIFrameElement>(null);
  const playerContainerRef = useRef<HTMLDivElement>(null);
  const recordedPlayIdRef = useRef<number | null>(null);

  const loadGame = useCallback(async () => {
    setLoading(true);
    setError(null);
    setScoreNotice(null);
    try {
      const res = await apiFetch(`/api/games/${encodeURIComponent(slugOrId)}`);
      const data = await res.json();
      if (!res.ok || !data.game) {
        throw new Error(data.error || 'Game not found.');
      }
      setGame(data.game);

      if (recordedPlayIdRef.current !== data.game.id) {
        recordedPlayIdRef.current = data.game.id;
        apiFetch(`/api/games/${data.game.id}/play`, { method: 'POST' }).catch(() => {});
      }

      const [cRes, lRes] = await Promise.all([
        apiFetch(`/api/games/${data.game.id}/comments`),
        apiFetch(`/api/games/${data.game.id}/leaderboard`),
      ]);
      const cData = await cRes.json();
      const lData = await lRes.json();
      setComments(cData.comments || []);
      setLeaderboard(lData.entries || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load game.');
    } finally {
      setLoading(false);
    }
  }, [slugOrId]);

  useEffect(() => {
    loadGame();
  }, [loadGame]);

  const handleScoreSubmit = useCallback(
    async (score: number) => {
      if (!game || score <= 0) return;
      if (!isSignedIn) {
        setScoreNotice(`Run score: ${score.toLocaleString()}. Sign in to save it to the leaderboard.`);
        return;
      }
      try {
        const res = await apiFetch(`/api/games/${game.id}/scores`, {
          method: 'POST',
          body: JSON.stringify({ score }),
        });
        if (res.ok) {
          setScoreNotice(`Score ${score.toLocaleString()} saved to leaderboard.`);
          const lRes = await apiFetch(`/api/games/${game.id}/leaderboard`);
          const lData = await lRes.json();
          setLeaderboard(lData.entries || []);
        }
      } catch {
        // ignore transient score save errors
      }
    },
    [game, isSignedIn],
  );

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const payload = event.data as { type?: unknown; score?: unknown } | null;
      if (!payload || payload.type !== 'ARCADEFORGE_SCORE') return;
      const numeric = Number(payload.score);
      if (!Number.isFinite(numeric)) return;
      const clamped = Math.max(0, Math.min(999999, Math.round(numeric)));
      if (clamped > 0) {
        void handleScoreSubmit(clamped);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [handleScoreSubmit]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    if (!playerContainerRef.current) return;
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
    } else {
      await playerContainerRef.current.requestFullscreen().catch(() => {});
    }
  };

  const handleLike = async () => {
    if (!game) return;
    if (!isSignedIn) {
      onOpenAuth();
      return;
    }
    const res = await apiFetch(`/api/games/${game.id}/like`, { method: 'POST' });
    const data = await res.json();
    if (res.ok) {
      setGame({ ...game, likedByMe: data.liked, likesCount: data.likesCount });
    }
  };

  const handleFavorite = async () => {
    if (!game) return;
    if (!isSignedIn) {
      onOpenAuth();
      return;
    }
    const res = await apiFetch(`/api/games/${game.id}/favorite`, { method: 'POST' });
    const data = await res.json();
    if (res.ok) {
      setGame({ ...game, favoritedByMe: data.favorited });
    }
  };

  const handleShare = async () => {
    if (!game) return;
    const shareUrl = `${window.location.origin}/play/${game.slug}`;
    await navigator.clipboard.writeText(shareUrl).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!game) return;
    if (!isSignedIn) {
      onOpenAuth();
      return;
    }
    if (!commentText.trim()) return;
    setPostingComment(true);
    try {
      const res = await apiFetch(`/api/games/${game.id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body: commentText }),
      });
      const data = await res.json();
      if (res.ok && data.comment) {
        setComments((prev) => [data.comment, ...prev]);
        setCommentText('');
      }
    } finally {
      setPostingComment(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="h-[480px] animate-pulse rounded-xl border border-slate-800 bg-[#121625]" />
      </div>
    );
  }

  if (error || !game) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-white">Game Unavailable</h1>
        <p className="mt-2 text-sm text-slate-400">{error || 'This game could not be found.'}</p>
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="mt-6 rounded-lg bg-violet-600 px-5 py-2 text-sm font-semibold text-white hover:bg-violet-500"
        >
          Back to Explore
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-400 transition-colors hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Explore
        </button>

        <div className="flex items-center gap-2">
          {currentUserId === game.creator.id && (
            <button
              type="button"
              onClick={() => onNavigate(`/upload/${game.slug}`)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/70 px-3.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" />
              Edit Upload
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('/upload')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/70 px-3.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            Upload Your Game
          </button>
        </div>
      </div>

      {/* Sandboxed HTML5 Game Player */}
      <div
        ref={playerContainerRef}
        className="overflow-hidden rounded-2xl border border-slate-800 bg-[#090B12]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#121625] px-4 py-2.5">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className="font-medium text-slate-200">{game.title}</span>
            <span aria-hidden="true">·</span>
            <span>HTML5 Sandbox</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{formatSize(game.fileSizeBytes)}</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#0E111D] px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              <RotateCw className="h-3.5 w-3.5" />
              Reload
            </button>
            <a
              href={`/api/games/${encodeURIComponent(game.slug)}/raw`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#0E111D] px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Standalone
            </a>
            <button
              type="button"
              onClick={toggleFullscreen}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#0E111D] px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
              {isFullscreen ? 'Exit' : 'Fullscreen'}
            </button>
          </div>
        </div>

        <div className={isFullscreen ? 'h-[calc(100vh-45px)] w-full' : 'aspect-video min-h-[380px] w-full'}>
          <iframe
            ref={iframeRef}
            key={reloadKey}
            title={game.title}
            srcDoc={game.htmlContent}
            sandbox="allow-scripts"
            allow="autoplay; fullscreen"
            referrerPolicy="no-referrer"
            className="h-full w-full border-0 bg-[#090B12]"
          />
        </div>
      </div>

      {scoreNotice && (
        <div className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-950/40 px-4 py-2 text-xs text-emerald-300">
          {scoreNotice}
        </div>
      )}

      {/* Metadata & Engagement Bar */}
      <div className="mt-6 flex flex-col justify-between gap-6 border-b border-slate-800 pb-6 md:flex-row md:items-start">
        <div className="max-w-2xl">
          <h1 className="font-display text-2xl font-bold text-white sm:text-3xl text-balance">
            {game.title}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span>HTML5</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{formatSize(game.fileSizeBytes)}</span>
            <span aria-hidden="true">·</span>
            <span>{game.category}</span>
            <span aria-hidden="true">·</span>
            <span>Created by {game.creator.displayName} (@{game.creator.handle})</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{game.playsCount.toLocaleString()} plays</span>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-slate-300">{game.description}</p>
          <p className="mt-3 text-xs text-slate-400">
            <span className="font-semibold text-slate-200">Controls:</span> {game.controlsGuide}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleLike}
            className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
              game.likedByMe
                ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                : 'border-slate-700 bg-[#121625] text-slate-200 hover:bg-slate-800'
            }`}
          >
            <Heart className={`h-4 w-4 ${game.likedByMe ? 'fill-rose-400 text-rose-400' : ''}`} />
            <span className="tabular-nums">{game.likesCount}</span>
          </button>

          <button
            type="button"
            onClick={handleFavorite}
            className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
              game.favoritedByMe
                ? 'border-violet-500/40 bg-violet-500/15 text-violet-200'
                : 'border-slate-700 bg-[#121625] text-slate-200 hover:bg-slate-800'
            }`}
          >
            <Bookmark className={`h-4 w-4 ${game.favoritedByMe ? 'fill-violet-400 text-violet-400' : ''}`} />
            {game.favoritedByMe ? 'Saved' : 'Save'}
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#121625] px-4 py-2 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap"
          >
            {copiedLink ? <Check className="h-4 w-4 text-emerald-400" /> : <Share2 className="h-4 w-4" />}
            {copiedLink ? 'Link Copied' : 'Share'}
          </button>
        </div>
      </div>

      {/* Lower Split: Comments + High-Score Leaderboard */}
      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        <section className="lg:col-span-7">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-violet-400" />
            <h2 className="font-display text-lg font-semibold text-white">
              Community Comments ({comments.length})
            </h2>
          </div>

          <form onSubmit={handlePostComment} className="mt-4 flex gap-3">
            <input
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder={
                isSignedIn
                  ? 'Share feedback or high-score tips...'
                  : 'Sign in to leave a comment...'
              }
              className="flex-1 rounded-lg border border-slate-800 bg-[#121625] px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={postingComment}
              className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-violet-500 disabled:opacity-50 whitespace-nowrap"
            >
              {isSignedIn ? (postingComment ? 'Posting...' : 'Post') : 'Sign In'}
            </button>
          </form>

          <div className="mt-5 space-y-3">
            {comments.length === 0 ? (
              <p className="text-sm text-slate-400">No comments yet. Start the discussion.</p>
            ) : (
              comments.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl border border-slate-800/80 bg-[#121625] p-4"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                    <span className="font-semibold text-slate-200">{c.author.displayName}</span>
                    <span>{new Date(c.createdAt).toLocaleDateString()}</span>
                  </div>
                  <p className="mt-1.5 text-sm text-slate-300">{c.body}</p>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="lg:col-span-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-400" />
              <h2 className="font-display text-lg font-semibold text-white">High Scores</h2>
            </div>
            {!isSignedIn && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="text-xs font-medium text-violet-400 hover:text-violet-300"
              >
                Sign in to save scores
              </button>
            )}
          </div>

          <div className="mt-4 overflow-hidden rounded-xl border border-slate-800 bg-[#121625]">
            {leaderboard.length === 0 ? (
              <p className="p-6 text-center text-sm text-slate-400">
                No scores recorded yet. Complete a run to claim #1.
              </p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-800 text-xs text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Rank</th>
                    <th className="px-4 py-2.5 font-medium">Player</th>
                    <th className="px-4 py-2.5 text-right font-medium">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {leaderboard.map((entry, idx) => (
                    <tr key={entry.id}>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-400 tabular-nums">
                        #{idx + 1}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-200">
                        {entry.player.displayName}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold text-emerald-400 tabular-nums">
                        {entry.score.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};

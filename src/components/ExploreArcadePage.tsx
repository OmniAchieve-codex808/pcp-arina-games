import React, { useEffect, useState } from 'react';
import { Gamepad2, Heart, Play, Search, Upload } from 'lucide-react';
import type { GameSummary } from '../shared/gameTypes.ts';
import { apiFetch } from '../lib/firebase.ts';

interface ExploreArcadePageProps {
  onNavigate: (path: string) => void;
  onOpenAuth: () => void;
  isSignedIn: boolean;
}

const CATEGORIES = ['All', 'Arcade', 'Action', 'Platformer', 'Puzzle', 'Shooter', 'Casual'] as const;
const SORTS: { key: 'trending' | 'top' | 'new'; label: string }[] = [
  { key: 'trending', label: 'Trending' },
  { key: 'top', label: 'Top Rated' },
  { key: 'new', label: 'New Releases' },
];

export const GameThumbnail: React.FC<{ src: string; title: string; className?: string }> = ({
  src,
  title,
  className = '',
}) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-800 via-slate-900 to-indigo-950 p-4 text-center ${className}`}
      >
        <Gamepad2 className="h-8 w-8 text-violet-400" />
        <span className="mt-2 font-display text-sm font-semibold text-slate-200 line-clamp-1">
          {title}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={title}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

export const ExploreArcadePage: React.FC<ExploreArcadePageProps> = ({
  onNavigate,
  onOpenAuth,
  isSignedIn,
}) => {
  const [games, setGames] = useState<GameSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('All');
  const [sort, setSort] = useState<'trending' | 'top' | 'new'>('trending');

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (search.trim()) params.set('search', search.trim());
        if (category !== 'All') params.set('category', category);
        params.set('sort', sort);
        const res = await apiFetch(`/api/games?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to load games.');
        if (active) setGames(data.games || []);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to fetch arcade catalog.');
      } finally {
        if (active) setLoading(false);
      }
    }, 150);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search, category, sort]);

  const featuredGame = games.find((g) => g.featured) || games[0] || null;
  const gridGames = games;

  const handleToggleLike = async (e: React.MouseEvent, gameId: number) => {
    e.stopPropagation();
    if (!isSignedIn) {
      onOpenAuth();
      return;
    }
    try {
      const res = await apiFetch(`/api/games/${gameId}/like`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setGames((prev) =>
          prev.map((g) =>
            g.id === gameId ? { ...g, likedByMe: data.liked, likesCount: data.likesCount } : g,
          ),
        );
      }
    } catch {
      // ignore transient click error
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      {/* Hero Spotlight */}
      {featuredGame && (
        <section className="overflow-hidden rounded-2xl border border-slate-800 bg-[#121625]">
          <div className="grid items-stretch lg:grid-cols-12">
            <div className="relative aspect-video lg:col-span-7 lg:aspect-auto lg:min-h-[340px]">
              <GameThumbnail
                src={featuredGame.thumbnailUrl}
                title={featuredGame.title}
                className="h-full w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#121625] via-transparent to-transparent lg:bg-gradient-to-r lg:from-transparent lg:via-transparent lg:to-[#121625]" />
            </div>

            <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-5">
              <div>
                <p className="text-xs font-medium text-violet-400">Featured Community Creation</p>
                <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl text-balance">
                  {featuredGame.title}
                </h1>
                <p className="mt-3 text-sm leading-relaxed text-slate-300">
                  {featuredGame.description}
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span>{featuredGame.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>by {featuredGame.creator.displayName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{featuredGame.playsCount.toLocaleString()} plays</span>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate(`/play/${featuredGame.slug}`)}
                  className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-violet-500 whitespace-nowrap"
                >
                  <Play className="h-4 w-4" />
                  Play Now
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/upload')}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/60 px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap"
                >
                  <Upload className="h-4 w-4" />
                  Upload Game
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Search, Categories & Sorting Toolbar */}
      <section className="mt-10 flex flex-col gap-4 border-b border-slate-800/90 pb-6 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-[#121625] p-1">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  category === cat
                    ? 'bg-violet-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#121625] p-1">
            {SORTS.map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setSort(s.key)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  sort === s.key
                    ? 'bg-slate-700 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search games or descriptions..."
            className="w-full rounded-lg border border-slate-800 bg-[#121625] py-2 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
          />
        </div>
      </section>

      {/* Catalog Grid */}
      <section className="mt-8">
        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-sm text-rose-200">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-72 animate-pulse rounded-xl border border-slate-800 bg-[#121625]"
              />
            ))}
          </div>
        ) : gridGames.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-[#121625] p-12 text-center">
            <p className="font-display text-lg font-semibold text-white">No matching games found</p>
            <p className="mt-1 text-sm text-slate-400">
              Try clearing your search filter or upload a new standalone HTML5 game.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/upload')}
              className="mt-5 rounded-lg bg-violet-600 px-5 py-2 text-sm font-semibold text-white hover:bg-violet-500"
            >
              Upload HTML5 Game
            </button>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {gridGames.map((game) => (
              <article
                key={game.id}
                onClick={() => onNavigate(`/play/${game.slug}`)}
                className="group cursor-pointer overflow-hidden rounded-xl border border-slate-800 bg-[#121625] transition-colors hover:border-slate-700"
              >
                <div className="relative aspect-4/3 overflow-hidden bg-slate-900">
                  <GameThumbnail
                    src={game.thumbnailUrl}
                    title={game.title}
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#121625]/80 via-transparent to-transparent" />
                </div>

                <div className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-display text-lg font-semibold text-white group-hover:text-violet-300 line-clamp-1">
                      {game.title}
                    </h3>
                    <button
                      type="button"
                      onClick={(e) => handleToggleLike(e, game.id)}
                      aria-label={game.likedByMe ? 'Unlike game' : 'Like game'}
                      className={`inline-flex items-center gap-1 text-xs transition-colors shrink-0 ${
                        game.likedByMe ? 'text-rose-400' : 'text-slate-400 hover:text-rose-300'
                      }`}
                    >
                      <Heart className={`h-3.5 w-3.5 ${game.likedByMe ? 'fill-rose-400' : ''}`} />
                      <span className="tabular-nums">{game.likesCount}</span>
                    </button>
                  </div>

                  <p className="mt-1.5 text-sm text-slate-400 line-clamp-2">{game.description}</p>

                  <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span>HTML5</span>
                    <span aria-hidden="true">·</span>
                    <span>{game.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate max-w-[110px]">{game.creator.displayName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{game.playsCount.toLocaleString()} plays</span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { LogOut, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import type { GameSummary } from '../shared/gameTypes.ts';
import type { AuthUser } from './AuthModal.tsx';
import { apiFetch } from '../lib/firebase.ts';
import { GameThumbnail } from './ExploreArcadePage.tsx';

interface UserProfilePageProps {
  user: AuthUser | null;
  onOpenAuth: () => void;
  onUserUpdated: (user: AuthUser) => void;
  onLogout: () => void;
  onNavigate: (path: string) => void;
}

export const UserProfilePage: React.FC<UserProfilePageProps> = ({
  user,
  onOpenAuth,
  onUserUpdated,
  onLogout,
  onNavigate,
}) => {
  const [tab, setTab] = useState<'creations' | 'library'>('creations');
  const [creations, setCreations] = useState<GameSummary[]>([]);
  const [favorites, setFavorites] = useState<GameSummary[]>([]);
  const [recentPlays, setRecentPlays] = useState<GameSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const [editingProfile, setEditingProfile] = useState(false);
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [handle, setHandle] = useState(user?.handle || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [profileError, setProfileError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (!user) return;
    setDisplayName(user.displayName);
    setHandle(user.handle);
    setBio(user.bio);

    (async () => {
      setLoading(true);
      try {
        const res = await apiFetch('/api/dashboard');
        const data = await res.json();
        if (res.ok) {
          setCreations(data.creations || []);
          setFavorites(data.favorites || []);
          setRecentPlays(data.recentPlays || []);
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [user]);

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-16 text-center">
        <h1 className="font-display text-3xl font-bold text-white">Creator Dashboard</h1>
        <p className="mt-2 text-sm text-slate-400">
          Sign in to manage your saved game drafts, published titles, and favorited library.
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="mt-6 rounded-lg bg-violet-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
        >
          Sign In / Register
        </button>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileError(null);
    try {
      const res = await apiFetch('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ displayName, handle, bio }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update profile.');
      onUserUpdated(data.user);
      setEditingProfile(false);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleDeleteGame = async (gameId: number) => {
    const res = await apiFetch(`/api/games/${gameId}`, { method: 'DELETE' });
    if (res.ok) {
      setCreations((prev) => prev.filter((g) => g.id !== gameId));
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      {/* Profile Header */}
      <section className="rounded-2xl border border-slate-800 bg-[#121625] p-6">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <img
              src={user.avatarUrl}
              alt={user.displayName}
              referrerPolicy="no-referrer"
              className="h-16 w-16 rounded-xl border border-slate-700 object-cover"
            />
            <div>
              <h1 className="font-display text-2xl font-bold text-white">{user.displayName}</h1>
              <p className="text-sm text-slate-400">
                @{user.handle} <span aria-hidden="true">·</span> {user.email}
              </p>
              <p className="mt-1 text-sm text-slate-300">{user.bio}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setEditingProfile((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/70 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 whitespace-nowrap"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit Profile
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/70 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-700 whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        {editingProfile && (
          <form onSubmit={handleSaveProfile} className="mt-6 border-t border-slate-800 pt-5 space-y-4">
            {profileError && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-950/30 px-3.5 py-2 text-xs text-rose-200">
                {profileError}
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-300">Display Name</label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B0E18] px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300">Handle</label>
                <input
                  type="text"
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B0E18] px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300">Bio</label>
              <textarea
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B0E18] px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={savingProfile}
                className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
              >
                {savingProfile ? 'Saving...' : 'Save Changes'}
              </button>
              <button
                type="button"
                onClick={() => setEditingProfile(false)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Tabs: My Creations vs Library */}
      <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#121625] p-1">
          <button
            type="button"
            onClick={() => setTab('creations')}
            className={`rounded-md px-4 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'creations' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            My Creations ({creations.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('library')}
            className={`rounded-md px-4 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'library' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Library ({favorites.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('/upload')}
          className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" />
          Upload HTML5 Game
        </button>
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-400">Loading your dashboard...</div>
      ) : tab === 'creations' ? (
        <section className="mt-6">
          {creations.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-[#121625] p-10 text-center">
              <p className="font-display text-lg font-semibold text-white">No uploads yet</p>
              <p className="mt-1 text-sm text-slate-400">
                Upload a standalone HTML5 (.html) game to test and publish it to the Arcade.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('/upload')}
                className="mt-4 rounded-lg bg-violet-600 px-5 py-2 text-sm font-semibold text-white hover:bg-violet-500"
              >
                Upload Game
              </button>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {creations.map((g) => (
                <div
                  key={g.id}
                  className="overflow-hidden rounded-xl border border-slate-800 bg-[#121625]"
                >
                  <div className="aspect-4/3 bg-slate-900">
                    <GameThumbnail
                      src={g.thumbnailUrl}
                      title={g.title}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="p-4">
                    <h3 className="font-display text-base font-semibold text-white line-clamp-1">
                      {g.title}
                    </h3>
                    <div className="mt-1 flex items-center gap-2 text-xs text-slate-400">
                      <span className={g.isPublished ? 'text-emerald-400' : 'text-amber-400'}>
                        {g.isPublished ? 'Published' : 'Draft'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{g.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{g.playsCount} plays</span>
                    </div>

                    <div className="mt-4 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onNavigate(`/upload/${g.slug}`)}
                        className="flex-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700"
                      >
                        Edit / Replace HTML5
                      </button>
                      {g.isPublished && (
                        <button
                          type="button"
                          onClick={() => onNavigate(`/play/${g.slug}`)}
                          aria-label="Play game"
                          className="rounded-lg border border-slate-700 p-1.5 text-slate-300 hover:bg-slate-800"
                        >
                          <Play className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteGame(g.id)}
                        aria-label="Delete project"
                        className="rounded-lg border border-slate-700 p-1.5 text-rose-400 hover:bg-rose-950/50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="mt-6 space-y-10">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">Favorited Games</h2>
            {favorites.length === 0 ? (
              <p className="mt-2 text-sm text-slate-400">
                Games you save in the Arcade will appear here.
              </p>
            ) : (
              <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {favorites.map((g) => (
                  <div
                    key={g.id}
                    onClick={() => onNavigate(`/play/${g.slug}`)}
                    className="cursor-pointer overflow-hidden rounded-xl border border-slate-800 bg-[#121625] hover:border-slate-700"
                  >
                    <div className="aspect-4/3 bg-slate-900">
                      <GameThumbnail
                        src={g.thumbnailUrl}
                        title={g.title}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="p-4">
                      <h3 className="font-display text-base font-semibold text-white">{g.title}</h3>
                      <p className="mt-1 text-xs text-slate-400">
                        {g.category} · by {g.creator.displayName}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <h2 className="font-display text-lg font-semibold text-white">Recently Played</h2>
            {recentPlays.length === 0 ? (
              <p className="mt-2 text-sm text-slate-400">
                Launch any community game to track your play history here.
              </p>
            ) : (
              <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {recentPlays.map((g) => (
                  <div
                    key={g.id}
                    onClick={() => onNavigate(`/play/${g.slug}`)}
                    className="cursor-pointer overflow-hidden rounded-xl border border-slate-800 bg-[#121625] hover:border-slate-700"
                  >
                    <div className="aspect-4/3 bg-slate-900">
                      <GameThumbnail
                        src={g.thumbnailUrl}
                        title={g.title}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="p-4">
                      <h3 className="font-display text-base font-semibold text-white">{g.title}</h3>
                      <p className="mt-1 text-xs text-slate-400">
                        {g.category} · by {g.creator.displayName}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
};

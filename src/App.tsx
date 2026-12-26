import { useCallback, useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { onAuthStateChanged } from 'firebase/auth';
import { apiFetch, auth, logOutFirebase } from './lib/firebase.ts';
import { AuthModal, type AuthUser } from './components/AuthModal.tsx';
import { ExploreArcadePage } from './components/ExploreArcadePage.tsx';
import { GamePlayerPage } from './components/GamePlayerPage.tsx';
import { UploadGamePage } from './components/UploadGamePage.tsx';
import { LeaderboardsPage } from './components/LeaderboardsPage.tsx';
import { UserProfilePage } from './components/UserProfilePage.tsx';

function parseRoute(fullPath: string) {
  const url = new URL(fullPath, window.location.origin);
  const path = url.pathname;

  if (path.startsWith('/play/')) {
    return { view: 'play' as const, slug: path.slice('/play/'.length) };
  }
  if (path.startsWith('/game/')) {
    return { view: 'play' as const, slug: path.slice('/game/'.length) };
  }
  if (path === '/upload' || path === '/studio') {
    return { view: 'upload' as const, slug: undefined };
  }
  if (path.startsWith('/upload/')) {
    return { view: 'upload' as const, slug: path.slice('/upload/'.length) };
  }
  if (path.startsWith('/studio/')) {
    return { view: 'upload' as const, slug: path.slice('/studio/'.length) };
  }
  if (path === '/leaderboards') {
    return { view: 'leaderboards' as const };
  }
  if (path === '/profile') {
    return { view: 'profile' as const };
  }
  return { view: 'explore' as const };
}

export default function App() {
  const [routeUrl, setRouteUrl] = useState(
    () => window.location.pathname + window.location.search,
  );
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navigate = useCallback((to: string) => {
    window.history.pushState({}, '', to);
    setRouteUrl(to);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRouteUrl(window.location.pathname + window.location.search);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const res = await apiFetch('/api/auth/me');
      if (res.ok) {
        const data = await res.json();
        setUser(data.user || null);
      }
    } catch {
      // ignore transient network check
    }
  }, []);

  useEffect(() => {
    refreshSession();
    const unsub = onAuthStateChanged(auth, () => {
      refreshSession();
    });
    return () => unsub();
  }, [refreshSession]);

  const handleLogout = async () => {
    await logOutFirebase().catch(() => {});
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
    navigate('/');
  };

  const route = parseRoute(routeUrl);

  const navItems = [
    { label: 'Explore', path: '/', active: route.view === 'explore' },
    { label: 'Upload Game', path: '/upload', active: route.view === 'upload' },
    { label: 'Leaderboards', path: '/leaderboards', active: route.view === 'leaderboards' },
    { label: 'Profile', path: '/profile', active: route.view === 'profile' },
  ];

  return (
    <div className="min-h-screen bg-[#0B0D14] text-slate-100 flex flex-col overflow-x-hidden">
      {/* Strict 3-Zone Top Bar Contract (responsive across mobile, tablet, desktop) */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#0B0D14]/95">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-3 sm:gap-8 sm:px-6 sm:py-3.5">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigate('/')}
            className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            ArcadeForge
          </button>

          {/* Zone 2: Desktop & Tablet Single-Line Navigation Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400">
            {navItems.map((item) => (
              <button
                key={item.path}
                type="button"
                onClick={() => navigate(item.path)}
                className={`transition-colors whitespace-nowrap shrink-0 ${
                  item.active
                    ? 'text-white underline decoration-violet-500 decoration-2 underline-offset-8'
                    : 'hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Primary Auth / Profile Action + Mobile Menu Trigger */}
          <div className="flex items-center gap-2 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => navigate('/profile')}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#121625] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <img
                  src={user.avatarUrl}
                  alt={user.displayName}
                  referrerPolicy="no-referrer"
                  className="h-5 w-5 rounded object-cover"
                />
                <span className="max-w-[96px] truncate">@{user.handle}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-violet-500 whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-[#121625] text-slate-200 md:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <nav className="border-t border-slate-800 bg-[#0F1320] px-4 py-3 md:hidden">
            <div className="flex flex-col gap-1">
              {navItems.map((item) => (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => navigate(item.path)}
                  className={`flex h-11 items-center rounded-lg px-3 text-left text-sm font-medium transition-colors ${
                    item.active
                      ? 'bg-violet-600/20 text-white'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </nav>
        )}
      </header>

      <main className="flex-1">
        {route.view === 'explore' && (
          <ExploreArcadePage
            onNavigate={navigate}
            onOpenAuth={() => setAuthModalOpen(true)}
            isSignedIn={Boolean(user)}
          />
        )}

        {route.view === 'play' && route.slug && (
          <GamePlayerPage
            slugOrId={route.slug}
            isSignedIn={Boolean(user)}
            currentUserId={user?.id}
            onNavigate={navigate}
            onOpenAuth={() => setAuthModalOpen(true)}
          />
        )}

        {route.view === 'upload' && (
          <UploadGamePage
            editSlugOrId={route.slug}
            isSignedIn={Boolean(user)}
            onOpenAuth={() => setAuthModalOpen(true)}
            onNavigate={navigate}
          />
        )}

        {route.view === 'leaderboards' && <LeaderboardsPage onNavigate={navigate} />}

        {route.view === 'profile' && (
          <UserProfilePage
            user={user}
            onOpenAuth={() => setAuthModalOpen(true)}
            onUserUpdated={setUser}
            onLogout={handleLogout}
            onNavigate={navigate}
          />
        )}
      </main>

      <footer className="border-t border-slate-800/80 py-6 text-center text-xs text-slate-500">
        ArcadeForge — Community HTML5 Game Arcade & Upload Platform
      </footer>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={(u) => setUser(u)}
      />
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { Trophy } from 'lucide-react';
import type { LeaderboardEntry } from '../shared/gameTypes.ts';
import { apiFetch } from '../lib/firebase.ts';

interface LeaderboardsPageProps {
  onNavigate: (path: string) => void;
}

export const LeaderboardsPage: React.FC<LeaderboardsPageProps> = ({ onNavigate }) => {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const res = await apiFetch('/api/leaderboards');
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to load leaderboards.');
        setEntries(data.entries || []);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load leaderboards.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <div className="mx-auto max-w-5xl px-6 py-8">
      <div className="flex items-center gap-3">
        <Trophy className="h-6 w-6 text-amber-400" />
        <div>
          <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
            Global Leaderboards
          </h1>
          <p className="text-sm text-slate-400">
            Top verified runs across community-built ArcadeForge games.
          </p>
        </div>
      </div>

      {error && (
        <div className="mt-6 rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-sm text-rose-200">
          {error}
        </div>
      )}

      <div className="mt-6 overflow-hidden rounded-xl border border-slate-800 bg-[#121625]">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-400">Loading high scores...</div>
        ) : entries.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">No scores recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 bg-[#0E111D] text-xs text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium sm:px-5">Rank</th>
                  <th className="px-4 py-3 font-medium sm:px-5">Player</th>
                  <th className="px-4 py-3 font-medium sm:px-5">Game</th>
                  <th className="hidden px-5 py-3 font-medium sm:table-cell">Date</th>
                  <th className="px-4 py-3 text-right font-medium sm:px-5">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {entries.map((entry, idx) => (
                  <tr key={entry.id} className="hover:bg-slate-800/30">
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-400 tabular-nums sm:px-5">
                      #{idx + 1}
                    </td>
                    <td className="px-4 py-3.5 sm:px-5">
                      <div className="font-medium text-white">{entry.player.displayName}</div>
                      <div className="text-xs text-slate-400">@{entry.player.handle}</div>
                    </td>
                    <td className="px-4 py-3.5 sm:px-5">
                      {entry.gameSlug ? (
                        <button
                          type="button"
                          onClick={() => onNavigate(`/play/${entry.gameSlug}`)}
                          className="font-medium text-violet-300 hover:text-violet-200 hover:underline text-left"
                        >
                          {entry.gameTitle}
                        </button>
                      ) : (
                        <span className="text-slate-300">{entry.gameTitle}</span>
                      )}
                    </td>
                    <td className="hidden px-5 py-3.5 text-xs text-slate-400 tabular-nums sm:table-cell">
                      {new Date(entry.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-semibold text-emerald-400 tabular-nums sm:px-5">
                      {entry.score.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiChevronLeft, FiChevronRight, FiSearch } from 'react-icons/fi';
import { AppLayout } from '../../components/layout/AppLayout';
import { Avatar } from '../../components/common/Avatar';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from '../../hooks/useTranslation';
import { fetchLeaderboardUsers } from '../../services/authService';
import { listFriendships } from '../../services/friendService';
import { UserProfile } from '../../types';

type RankingMode = 'global' | 'weekly' | 'monthly' | 'friends' | 'team';

const PAGE_SIZE = 15;

export function LeaderboardPage() {
  const { profile } = useAuth();
  const { t } = useTranslation();
  const [mode, setMode] = useState<RankingMode>('global');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [friendUids, setFriendUids] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setPage(1);

    const sortField =
      mode === 'weekly'
        ? 'weeklyPoints'
        : mode === 'monthly'
        ? 'monthlyPoints'
        : mode === 'team'
        ? 'totalPoints'
        : 'rating';

    Promise.all([
      fetchLeaderboardUsers(sortField, 150),
      profile?.uid ? listFriendships(profile.uid) : Promise.resolve([]),
    ])
      .then(([list, friendships]) => {
        if (cancelled) return;
        setUsers(list);
        const set = new Set<string>();
        if (profile?.uid) set.add(profile.uid);
        for (const f of friendships) {
          f.userUids.forEach((id) => set.add(id));
        }
        setFriendUids(set);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [mode, profile?.uid]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return users.filter((u) => {
      if (mode === 'friends' && !friendUids.has(u.uid)) return false;
      if (
        term &&
        !u.usernameLower.includes(term) &&
        !u.displayName.toLowerCase().includes(term)
      ) {
        return false;
      }
      return true;
    });
  }, [users, mode, friendUids, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <AppLayout title={t('leaderboard.title')}>
      <div className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="inline-flex flex-wrap p-1 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] shadow-2xs gap-1">
            {(
              [
                { id: 'global', label: t('leaderboard.tabs.global') },
                { id: 'weekly', label: t('leaderboard.tabs.weekly') },
                { id: 'monthly', label: t('leaderboard.tabs.monthly') },
                { id: 'friends', label: t('leaderboard.tabs.friends') },
                { id: 'team', label: t('leaderboard.tabs.team') },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMode(tab.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  mode === tab.id
                    ? 'bg-[#4F46E5] dark:bg-[#818CF8] text-white dark:text-[#0B1020] shadow-xs'
                    : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-72">
            <FiSearch className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={t('leaderboard.searchPlaceholder')}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] text-sm text-[#172033] dark:text-[#F8FAFC] placeholder-[#94A3B8] dark:placeholder-[#64748B] shadow-2xs focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8]"
            />
          </div>
        </div>

        <div className="rounded-2xl zk-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-xs font-mono font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  <th className="py-3.5 px-5">{t('leaderboard.colRank')}</th>
                  <th className="py-3.5 px-5">{t('leaderboard.colPlayer')}</th>
                  <th className="py-3.5 px-5 text-right">{t('leaderboard.colRating')}</th>
                  <th className="py-3.5 px-5 text-right">{t('leaderboard.colWins')}</th>
                  <th className="py-3.5 px-5 text-right">
                    {mode === 'weekly'
                      ? t('leaderboard.colWeeklyPts')
                      : mode === 'monthly'
                      ? t('leaderboard.colMonthlyPts')
                      : t('leaderboard.colTotalPts')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#263449] text-sm">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-[#64748B] dark:text-[#94A3B8]">
                      {t('leaderboard.loading')}
                    </td>
                  </tr>
                ) : paged.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-[#64748B] dark:text-[#94A3B8]">
                      {t('leaderboard.empty')}
                    </td>
                  </tr>
                ) : (
                  paged.map((u, idx) => {
                    const rank = (page - 1) * PAGE_SIZE + idx + 1;
                    const pointsVal =
                      mode === 'weekly'
                        ? u.weeklyPoints
                        : mode === 'monthly'
                        ? u.monthlyPoints
                        : u.totalPoints;
                    return (
                      <tr
                        key={u.uid}
                        className={`hover:bg-[#F5F7FB] dark:hover:bg-[#111827] transition-colors ${
                          u.uid === profile?.uid ? 'bg-[#4F46E5]/[0.06] dark:bg-[#818CF8]/12' : ''
                        }`}
                      >
                        <td className="py-3.5 px-5 font-mono font-bold tabular-nums text-[#172033] dark:text-[#F8FAFC]">
                          #{rank}
                        </td>
                        <td className="py-3.5 px-5">
                          <Link
                            to={`/profile/${u.uid}`}
                            className="flex items-center gap-3 hover:text-[#4F46E5] dark:hover:text-[#818CF8] transition-colors"
                          >
                            <Avatar src={u.photoURL} alt={u.displayName} size="xs" isOnline={u.isOnline} />
                            <div>
                              <div className="font-semibold text-[#172033] dark:text-[#F8FAFC]">{u.displayName}</div>
                              <div className="text-xs font-mono text-[#64748B] dark:text-[#94A3B8]">@{u.username}</div>
                            </div>
                          </Link>
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono font-semibold text-[#4F46E5] dark:text-[#818CF8] tabular-nums">
                          {u.rating}
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono tabular-nums text-[#172033] dark:text-[#F8FAFC]">
                          {u.wins}
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono tabular-nums text-[#172033] dark:text-[#F8FAFC]">
                          {pointsVal}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="px-5 py-3.5 border-t border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB]/60 dark:bg-[#111827]/60 flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8]">
            <span>
              {t('leaderboard.pagination', {
                page,
                totalPages,
                count: filtered.length,
              })}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="p-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] text-[#172033] dark:text-[#F8FAFC] disabled:opacity-40 cursor-pointer"
              >
                <FiChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="p-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] text-[#172033] dark:text-[#F8FAFC] disabled:opacity-40 cursor-pointer"
              >
                <FiChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiSearch, FiShield, FiSlash } from 'react-icons/fi';
import { AppLayout } from '../../components/layout/AppLayout';
import { Avatar } from '../../components/common/Avatar';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from '../../hooks/useTranslation';
import {
  adminSetUserBlocked,
  adminSetUserRole,
  fetchAllUsersAdmin,
} from '../../services/authService';
import { UserProfile } from '../../types';

export function UserManagementPage() {
  const { profile } = useAuth();
  const { t, tStatus } = useTranslation();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const list = await fetchAllUsersAdmin(200);
      setUsers(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadUsers();
  }, []);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return users;
    return users.filter(
      (u) =>
        u.usernameLower.includes(term) ||
        u.displayName.toLowerCase().includes(term)
    );
  }, [users, search]);

  return (
    <AppLayout title={t('admin.usersTitle')}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/admin"
              className="px-4 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] hover:border-[#4F46E5] dark:hover:border-[#818CF8] text-[#172033] dark:text-[#F8FAFC] text-xs font-semibold transition-colors"
            >
              {t('admin.navOverview')}
            </Link>
            <Link
              to="/admin/questions"
              className="px-4 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] hover:border-[#4F46E5] dark:hover:border-[#818CF8] text-[#172033] dark:text-[#F8FAFC] text-xs font-semibold transition-colors"
            >
              {t('admin.navQuestionsShort')}
            </Link>
            <Link
              to="/admin/users"
              className="px-4 py-2 rounded-xl bg-[#4F46E5] dark:bg-[#818CF8] text-white dark:text-[#0B1020] font-semibold text-xs shadow-xs"
            >
              {t('admin.navUsersShort')}
            </Link>
            <Link
              to="/admin/games"
              className="px-4 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] hover:border-[#4F46E5] dark:hover:border-[#818CF8] text-[#172033] dark:text-[#F8FAFC] text-xs font-semibold transition-colors"
            >
              {t('admin.navGamesShort')}
            </Link>
          </div>

          <div className="relative w-full sm:w-72">
            <FiSearch className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('admin.searchUsersPlaceholder')}
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] text-sm text-[#172033] dark:text-[#F8FAFC] placeholder-[#94A3B8] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8] transition-colors"
            />
          </div>
        </div>

        <div className="zk-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-xs font-mono text-[#64748B] dark:text-[#94A3B8]">
                  <th className="py-3.5 px-5">{t('admin.colUser')}</th>
                  <th className="py-3.5 px-5">{t('admin.colStats')}</th>
                  <th className="py-3.5 px-5">{t('admin.colRole')}</th>
                  <th className="py-3.5 px-5">{t('admin.colStatus')}</th>
                  <th className="py-3.5 px-5 text-right">{t('admin.colActions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#263449] text-sm">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-[#64748B] dark:text-[#94A3B8]">
                      {t('admin.loadingUsers')}
                    </td>
                  </tr>
                ) : (
                  filtered.map((u) => (
                    <tr
                      key={u.uid}
                      className="hover:bg-[#F5F7FB]/70 dark:hover:bg-[#111827]/50 transition-colors"
                    >
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-3">
                          <Avatar src={u.photoURL} alt={u.displayName} size="xs" isOnline={u.isOnline} />
                          <div>
                            <div className="font-semibold text-[#172033] dark:text-[#F8FAFC]">
                              {u.displayName}
                            </div>
                            <div className="text-xs font-mono text-[#64748B] dark:text-[#94A3B8]">
                              @{u.username}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-5 font-mono text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                        {t('admin.userStats', {
                          rating: u.rating,
                          wins: u.wins,
                          losses: u.losses,
                          points: u.totalPoints,
                        })}
                      </td>
                      <td className="py-3.5 px-5 font-mono text-xs uppercase font-semibold">
                        <span
                          className={
                            u.role === 'admin'
                              ? 'text-[#4F46E5] dark:text-[#818CF8]'
                              : 'text-[#64748B] dark:text-[#94A3B8]'
                          }
                        >
                          {tStatus('role', u.role)}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 font-mono text-xs font-semibold">
                        <span
                          className={
                            u.isBlocked
                              ? 'text-[#DC2626] dark:text-rose-400'
                              : 'text-[#16A34A] dark:text-emerald-400'
                          }
                        >
                          {tStatus('userState', u.isBlocked ? 'blocked' : 'active')}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        {profile && u.uid !== profile.uid && (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                void adminSetUserRole(
                                  u,
                                  u.role === 'admin' ? 'player' : 'admin',
                                  profile.uid
                                ).then(loadUsers);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] hover:border-[#4F46E5] dark:hover:border-[#818CF8] text-xs font-medium text-[#172033] dark:text-[#F8FAFC] cursor-pointer transition-colors"
                            >
                              <FiShield className="w-3.5 h-3.5 text-[#4F46E5] dark:text-[#818CF8]" />
                              {u.role === 'admin' ? t('admin.demote') : t('admin.makeAdmin')}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                void adminSetUserBlocked(u.uid, !u.isBlocked).then(loadUsers);
                              }}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                                u.isBlocked
                                  ? 'bg-[#16A34A]/10 dark:bg-emerald-500/15 text-[#16A34A] dark:text-emerald-400 hover:bg-[#16A34A]/20'
                                  : 'bg-[#DC2626]/10 dark:bg-rose-500/15 text-[#DC2626] dark:text-rose-400 hover:bg-[#DC2626]/20'
                              }`}
                            >
                              <FiSlash className="w-3.5 h-3.5" />
                              {u.isBlocked ? t('admin.unblock') : t('admin.block')}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}

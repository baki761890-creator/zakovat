import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FiArrowRight,
  FiAward,
  FiCpu,
  FiHash,
  FiPlus,
  FiTarget,
  FiUsers,
  FiZap,
} from 'react-icons/fi';
import { AppLayout } from '../../components/layout/AppLayout';
import { Avatar } from '../../components/common/Avatar';
import { EloRatingChart } from '../../components/common/EloRatingChart';
import { useAuth } from '../../context/AuthContext';
import { ACHIEVEMENT_CATALOG } from '../../constants';
import { fetchLeaderboardUsers } from '../../services/authService';
import { listUserMatches } from '../../services/gameService';
import { MatchRecord } from '../../types';
import { calculateLevelFromXp } from '../../utils/zakovat';
import { useTranslation } from '../../hooks/useTranslation';

export function DashboardPage() {
  const { profile } = useAuth();
  const { t, tAchievement } = useTranslation();
  const [recentMatches, setRecentMatches] = useState<MatchRecord[]>([]);
  const [globalRank, setGlobalRank] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!profile?.uid) return;
    let cancelled = false;
    setLoading(true);
    Promise.all([listUserMatches(profile.uid, 10), fetchLeaderboardUsers('rating', 100)])
      .then(([matches, topUsers]) => {
        if (cancelled) return;
        setRecentMatches(matches);
        const idx = topUsers.findIndex((u) => u.uid === profile.uid);
        setGlobalRank(idx >= 0 ? idx + 1 : null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [profile?.uid]);

  if (!profile) {
    return (
      <AppLayout title={t('dashboard.title')}>
        <div className="h-48 rounded-2xl zk-card animate-pulse" />
      </AppLayout>
    );
  }

  const winRate =
    profile.totalGames > 0
      ? Math.round((profile.wins / profile.totalGames) * 100)
      : 0;
  const levelInfo = calculateLevelFromXp(profile.experience);
  const unlockedSet = new Set(profile.achievements);

  return (
    <AppLayout title={t('dashboard.pageTitle')}>
      <div className="space-y-8">
        {/* Welcome & Level Banner */}
        <section className="rounded-2xl zk-card p-6 sm:p-8 relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#4F46E5] via-[#6366F1] to-[#0EA5E9] dark:from-[#818CF8] dark:to-[#A78BFA]" />
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-center gap-5">
              <Avatar
                src={profile.photoURL}
                alt={profile.displayName}
                size="lg"
                isOnline={true}
              />
              <div className="space-y-1">
                <p className="text-xs font-mono font-semibold text-[#4F46E5] dark:text-[#818CF8]">
                  @{profile.username} ·{' '}
                  {globalRank
                    ? t('dashboard.rankBadge', { rank: globalRank })
                    : t('dashboard.unranked')}
                </p>
                <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#172033] dark:text-[#F8FAFC]">
                  {t('dashboard.welcomeBack', { name: profile.displayName })}
                </h2>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  {t('dashboard.xpLine', {
                    level: levelInfo.level,
                    current: levelInfo.currentLevelXp,
                    next: levelInfo.nextLevelXp,
                  })}
                </p>
              </div>
            </div>

            <div className="w-full lg:w-72 space-y-2">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-[#64748B] dark:text-[#94A3B8]">
                  {t('dashboard.expProgress')}
                </span>
                <span className="text-[#4F46E5] dark:text-[#818CF8] font-semibold">
                  {levelInfo.progressPct}%
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-[#EEF2F9] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#263449] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#4F46E5] to-[#0EA5E9] dark:from-[#818CF8] dark:to-[#A78BFA] transition-all duration-300"
                  style={{ width: `${levelInfo.progressPct}%` }}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Core KPI Strip */}
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {[
            { label: t('dashboard.kpi.rating'), value: profile.rating, accent: 'text-[#4F46E5] dark:text-[#818CF8]' },
            { label: t('dashboard.kpi.totalGames'), value: profile.totalGames, accent: 'text-[#172033] dark:text-[#F8FAFC]' },
            { label: t('dashboard.kpi.wins'), value: profile.wins, accent: 'text-[#16A34A] dark:text-[#4ADE80]' },
            { label: t('dashboard.kpi.losses'), value: profile.losses, accent: 'text-[#DC2626] dark:text-[#F87171]' },
            { label: t('dashboard.kpi.winRate'), value: `${winRate}%`, accent: 'text-[#0EA5E9] dark:text-[#38BDF8]' },
            { label: t('dashboard.kpi.totalPoints'), value: profile.totalPoints, accent: 'text-[#D97706] dark:text-[#FBBF24]' },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl zk-card zk-card-hover p-4 space-y-1"
            >
              <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">{stat.label}</p>
              <p className={`text-2xl font-mono font-bold tabular-nums ${stat.accent}`}>
                {stat.value}
              </p>
            </div>
          ))}
        </section>

        {/* Quick Actions */}
        <section className="space-y-3">
          <h3 className="font-display font-semibold text-base text-[#172033] dark:text-[#F8FAFC]">
            {t('dashboard.quickActions')}
          </h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <Link
              to="/play"
              className="flex items-center justify-between p-4 rounded-2xl border border-[#4F46E5]/30 dark:border-[#818CF8]/35 bg-[#4F46E5]/[0.07] dark:bg-[#818CF8]/12 hover:bg-[#4F46E5]/[0.12] dark:hover:bg-[#818CF8]/18 transition-colors"
            >
              <div className="flex items-center gap-3">
                <FiZap className="w-5 h-5 text-[#4F46E5] dark:text-[#818CF8] shrink-0" />
                <div>
                  <div className="text-sm font-semibold text-[#172033] dark:text-[#F8FAFC]">{t('dashboard.actions.playOnline')}</div>
                  <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">{t('dashboard.actions.playOnlineSub')}</div>
                </div>
              </div>
              <FiArrowRight className="w-4 h-4 text-[#4F46E5] dark:text-[#818CF8] shrink-0" />
            </Link>

            <Link
              to="/play?tab=ranked"
              className="flex items-center justify-between p-4 rounded-2xl zk-card zk-card-hover hover:border-[#6366F1]/50"
            >
              <div className="flex items-center gap-3">
                <FiTarget className="w-5 h-5 text-[#6366F1] dark:text-[#A78BFA] shrink-0" />
                <div>
                  <div className="text-sm font-semibold text-[#172033] dark:text-[#F8FAFC]">{t('dashboard.actions.ranked1v1')}</div>
                  <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">{t('dashboard.actions.ranked1v1Sub')}</div>
                </div>
              </div>
              <FiArrowRight className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8] shrink-0" />
            </Link>

            <Link
              to="/practice"
              className="flex items-center justify-between p-4 rounded-2xl zk-card zk-card-hover hover:border-[#16A34A]/50"
            >
              <div className="flex items-center gap-3">
                <FiCpu className="w-5 h-5 text-[#16A34A] dark:text-[#4ADE80] shrink-0" />
                <div>
                  <div className="text-sm font-semibold text-[#172033] dark:text-[#F8FAFC]">{t('dashboard.actions.practiceBot')}</div>
                  <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">{t('dashboard.actions.practiceBotSub')}</div>
                </div>
              </div>
              <FiArrowRight className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8] shrink-0" />
            </Link>

            <Link
              to="/play/create"
              className="flex items-center justify-between p-4 rounded-2xl zk-card zk-card-hover hover:border-[#0EA5E9]/50"
            >
              <div className="flex items-center gap-3">
                <FiPlus className="w-5 h-5 text-[#0EA5E9] dark:text-[#38BDF8] shrink-0" />
                <div>
                  <div className="text-sm font-semibold text-[#172033] dark:text-[#F8FAFC]">{t('dashboard.actions.createRoom')}</div>
                  <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">{t('dashboard.actions.createRoomSub')}</div>
                </div>
              </div>
              <FiArrowRight className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8] shrink-0" />
            </Link>

            <Link
              to="/play/join"
              className="flex items-center justify-between p-4 rounded-2xl zk-card zk-card-hover hover:border-[#D97706]/50"
            >
              <div className="flex items-center gap-3">
                <FiHash className="w-5 h-5 text-[#D97706] dark:text-[#FBBF24] shrink-0" />
                <div>
                  <div className="text-sm font-semibold text-[#172033] dark:text-[#F8FAFC]">{t('dashboard.actions.joinRoom')}</div>
                  <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">{t('dashboard.actions.joinRoomSub')}</div>
                </div>
              </div>
              <FiArrowRight className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8] shrink-0" />
            </Link>
          </div>
        </section>

        {/* ELO Chart */}
        <EloRatingChart
          matches={recentMatches}
          uid={profile.uid}
          currentRating={profile.rating}
        />

        {/* Recent Matches & Achievements */}
        <div className="grid lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 rounded-2xl zk-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-semibold text-base text-[#172033] dark:text-[#F8FAFC]">
                {t('dashboard.recentMatches')}
              </h3>
              <Link to="/history" className="text-xs font-medium text-[#4F46E5] dark:text-[#818CF8] hover:underline">
                {t('dashboard.viewAll')}
              </Link>
            </div>

            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-14 rounded-xl bg-[#EEF2F9] dark:bg-[#111827] animate-pulse" />
                ))}
              </div>
            ) : recentMatches.length === 0 ? (
              <div className="py-10 text-center space-y-3">
                <FiUsers className="w-8 h-8 text-[#64748B] dark:text-[#94A3B8] mx-auto" />
                <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
                  {t('dashboard.noMatches')}
                </p>
                <Link
                  to="/play"
                  className="inline-flex items-center px-4 py-2 rounded-xl bg-[#4F46E5] dark:bg-[#818CF8] text-white dark:text-[#0B1020] text-xs font-semibold"
                >
                  {t('dashboard.findMatch')}
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-[#E2E8F0] dark:divide-[#263449]">
                {recentMatches.slice(0, 6).map((m) => {
                  const me = m.playerSummaries.find((p) => p.uid === profile.uid);
                  const isWin = m.winner === me?.team;
                  const isDraw = m.winner === 'draw';
                  const delta = me?.ratingDelta ?? 0;
                  return (
                    <Link
                      key={m.matchId}
                      to={`/results/${m.gameId}`}
                      className="py-3.5 flex items-center justify-between gap-4 hover:bg-[#F5F7FB] dark:hover:bg-[#111827] px-2.5 rounded-xl transition-colors"
                    >
                      <div className="space-y-0.5">
                        <div className="text-sm font-semibold text-[#172033] dark:text-[#F8FAFC]">
                          {m.mode === 'ranked_1v1'
                            ? t('dashboard.rankedDuelName')
                            : t('dashboard.teamBattleName', { format: m.format })}
                        </div>
                        <div className="text-xs text-[#64748B] dark:text-[#94A3B8] font-mono">
                          {t('dashboard.scoreLine', { a: m.teamAScore, b: m.teamBScore })}
                        </div>
                      </div>
                      <div className="text-right font-mono">
                        <div
                          className={`text-xs font-bold ${
                            isDraw
                              ? 'text-[#D97706] dark:text-[#FBBF24]'
                              : isWin
                              ? 'text-[#16A34A] dark:text-[#4ADE80]'
                              : 'text-[#DC2626] dark:text-[#F87171]'
                          }`}
                        >
                          {isDraw
                            ? t('common.draw')
                            : isWin
                            ? t('common.victory')
                            : t('common.defeat')}
                        </div>
                        <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                          {delta >= 0 ? `+${delta}` : delta} {t('common.elo')}
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          <section className="lg:col-span-5 rounded-2xl zk-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-semibold text-base text-[#172033] dark:text-[#F8FAFC]">
                {t('dashboard.achievements')}
              </h3>
              <span className="text-xs font-mono text-[#64748B] dark:text-[#94A3B8]">
                {profile.achievements.length}/{ACHIEVEMENT_CATALOG.length}
              </span>
            </div>

            <div className="space-y-3">
              {ACHIEVEMENT_CATALOG.map((ach) => {
                const unlocked = unlockedSet.has(ach.achievementId);
                const localized = tAchievement(ach.achievementId);
                return (
                  <div
                    key={ach.achievementId}
                    className={`p-3.5 rounded-xl border transition-colors ${
                      unlocked
                        ? 'border-[#16A34A]/30 bg-[#16A34A]/[0.08] dark:bg-[#22C55E]/10'
                        : 'border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] opacity-70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <FiAward
                          className={`w-4 h-4 shrink-0 ${
                            unlocked ? 'text-[#16A34A] dark:text-[#4ADE80]' : 'text-[#64748B] dark:text-[#94A3B8]'
                          }`}
                        />
                        <span className="text-sm font-semibold text-[#172033] dark:text-[#F8FAFC]">
                          {localized.title}
                        </span>
                      </div>
                      <span className="text-xs font-mono font-semibold text-[#4F46E5] dark:text-[#818CF8]">
                        +{ach.xpReward} {t('common.xp')}
                      </span>
                    </div>
                    <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
                      {localized.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </AppLayout>
  );
}

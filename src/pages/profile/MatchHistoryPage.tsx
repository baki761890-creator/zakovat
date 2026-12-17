import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppLayout } from '../../components/layout/AppLayout';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from '../../hooks/useTranslation';
import { listUserMatches, listUserPracticeSessions } from '../../services/gameService';
import { MatchRecord, PracticeSession } from '../../types';
import { formatDuration } from '../../utils/zakovat';

export function MatchHistoryPage() {
  const { profile } = useAuth();
  const { t, tCategory, tDifficulty, tStatus } = useTranslation();
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [practice, setPractice] = useState<PracticeSession[]>([]);
  const [tab, setTab] = useState<'multiplayer' | 'practice'>('multiplayer');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!profile?.uid) return;
    setLoading(true);
    Promise.all([
      listUserMatches(profile.uid, 30),
      listUserPracticeSessions(profile.uid, 30),
    ])
      .then(([m, p]) => {
        setMatches(m);
        setPractice(p);
      })
      .finally(() => setLoading(false));
  }, [profile?.uid]);

  return (
    <AppLayout title={t('history.title')}>
      <div className="space-y-6">
        <div className="inline-flex flex-wrap p-1 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] shadow-2xs gap-1">
          <button
            type="button"
            onClick={() => setTab('multiplayer')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              tab === 'multiplayer'
                ? 'bg-[#4F46E5] dark:bg-[#818CF8] text-white dark:text-[#0B1020]'
                : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC]'
            }`}
          >
            {t('history.tabMultiplayer', { count: matches.length })}
          </button>
          <button
            type="button"
            onClick={() => setTab('practice')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              tab === 'practice'
                ? 'bg-[#4F46E5] dark:bg-[#818CF8] text-white dark:text-[#0B1020]'
                : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC]'
            }`}
          >
            {t('history.tabPractice', { count: practice.length })}
          </button>
        </div>

        <div className="rounded-2xl zk-card overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-sm text-[#64748B] dark:text-[#94A3B8]">{t('history.loading')}</div>
          ) : tab === 'multiplayer' ? (
            matches.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#64748B] dark:text-[#94A3B8]">
                {t('history.noMultiplayer')}
              </div>
            ) : (
              <div className="divide-y divide-[#E2E8F0] dark:divide-[#263449]">
                {matches.map((m) => {
                  const me = m.playerSummaries.find((p) => p.uid === profile?.uid);
                  const isWin = m.winner === me?.team;
                  const isDraw = m.winner === 'draw';
                  const delta = me?.ratingDelta ?? 0;
                  return (
                    <Link
                      key={m.matchId}
                      to={`/results/${m.gameId}`}
                      className="p-4 sm:px-6 flex items-center justify-between gap-4 hover:bg-[#F5F7FB] dark:hover:bg-[#111827] transition-colors"
                    >
                      <div className="space-y-0.5">
                        <div className="text-sm font-semibold text-[#172033] dark:text-[#F8FAFC]">
                          {m.mode === 'ranked_1v1'
                            ? t('dashboard.rankedDuelName')
                            : t('dashboard.teamBattleName', { format: m.format })}
                        </div>
                        <div className="text-xs font-mono text-[#64748B] dark:text-[#94A3B8]">
                          {t('dashboard.scoreLine', { a: m.teamAScore, b: m.teamBScore })} ·{' '}
                          {formatDuration(m.durationSec)}
                        </div>
                      </div>
                      <div className="text-right font-mono text-xs">
                        <div
                          className={`font-bold ${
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
                        <div className="text-[#64748B] dark:text-[#94A3B8]">
                          {delta >= 0 ? `+${delta}` : delta} {t('common.elo')}
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )
          ) : practice.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#64748B] dark:text-[#94A3B8]">
              {t('history.noPractice')}
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0] dark:divide-[#263449]">
              {practice.map((s) => (
                <div
                  key={s.sessionId}
                  className="p-4 sm:px-6 flex items-center justify-between gap-4 text-sm"
                >
                  <div>
                    <div className="font-semibold text-[#172033] dark:text-[#F8FAFC]">
                      {t('history.botLabel', {
                        difficulty: tDifficulty(s.difficulty),
                        category: tCategory(s.category),
                      })}
                    </div>
                    <div className="text-xs font-mono text-[#64748B] dark:text-[#94A3B8]">
                      {t('history.practiceMeta', {
                        count: s.totalQuestions,
                        source: s.usedAiProvider
                          ? t('history.sourceAi')
                          : t('history.sourceBank'),
                      })}
                    </div>
                  </div>
                  <div className="text-right font-mono text-xs">
                    <div className="text-[#172033] dark:text-[#F8FAFC]">
                      {t('history.scoreLine', {
                        player: s.playerScore,
                        bot: s.botScore,
                      })}
                    </div>
                    <div
                      className={`font-bold ${
                        s.winner === 'player'
                          ? 'text-[#16A34A] dark:text-[#4ADE80]'
                          : s.winner === 'bot'
                          ? 'text-[#DC2626] dark:text-[#F87171]'
                          : 'text-[#D97706] dark:text-[#FBBF24]'
                      }`}
                    >
                      {tStatus('practiceWinner', s.winner)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}

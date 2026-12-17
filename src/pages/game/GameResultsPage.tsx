import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { FiAward, FiCheckCircle, FiRotateCcw, FiXCircle } from 'react-icons/fi';
import { AppLayout } from '../../components/layout/AppLayout';
import { Avatar } from '../../components/common/Avatar';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from '../../hooks/useTranslation';
import { db } from '../../services/firebase';
import { applyOwnMatchStats, fetchGameReveals } from '../../services/gameService';
import { getLocalizedAnswerFields } from '../../services/questionService';
import { GameReveal, MatchRecord } from '../../types';
import { formatDuration } from '../../utils/zakovat';

export function GameResultsPage() {
  const { gameId } = useParams<{ gameId: string }>();
  const { profile } = useAuth();
  const { language, t } = useTranslation();

  const [match, setMatch] = useState<MatchRecord | null>(null);
  const [reveals, setReveals] = useState<GameReveal[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!gameId) return;
    let cancelled = false;
    setLoading(true);
    Promise.all([getDoc(doc(db, 'matches', gameId)), fetchGameReveals(gameId)])
      .then(([matchSnap, revList]) => {
        if (cancelled) return;
        if (matchSnap.exists()) {
          setMatch(matchSnap.data() as MatchRecord);
        }
        setReveals(revList);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [gameId]);

  // Apply player's own rating & XP outcome once per match
  useEffect(() => {
    if (!match || !profile) return;
    const key = `zakovat_applied_${match.matchId}_${profile.uid}`;
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, '1');
    } catch {
      // Proceed if storage blocked
    }
    void applyOwnMatchStats(profile, match).catch(() => {});
  }, [match, profile]);

  if (loading) {
    return (
      <AppLayout title={t('results.title')}>
        <div className="h-64 rounded-2xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] animate-pulse" />
      </AppLayout>
    );
  }

  if (!match) {
    return (
      <AppLayout title={t('results.title')}>
        <div className="zk-card p-8 text-center space-y-4">
          <h2 className="font-display font-bold text-xl text-[#172033] dark:text-[#F8FAFC]">
            {t('results.unavailableTitle')}
          </h2>
          <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">{t('results.unavailableDesc')}</p>
          <Link
            to="/play"
            className="inline-flex items-center px-5 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] text-xs font-semibold transition-colors"
          >
            {t('results.returnArena')}
          </Link>
        </div>
      </AppLayout>
    );
  }

  const mySummary = match.playerSummaries.find((p) => p.uid === profile?.uid);
  const headline =
    match.winner === 'draw'
      ? t('results.endedDraw')
      : mySummary
      ? match.winner === mySummary.team
        ? t('results.victoryHeadline')
        : t('results.defeatHeadline')
      : t('results.teamWinsHeadline', { team: match.winner });

  const modeLabel =
    match.mode === 'ranked_1v1'
      ? t('dashboard.rankedDuelName')
      : t('dashboard.teamBattleName', { format: match.format });

  return (
    <AppLayout title={t('results.title')}>
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Outcome Banner */}
        <section className="zk-card p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#4F46E5]/10 dark:bg-[#818CF8]/15 border border-[#4F46E5]/25 dark:border-[#818CF8]/30 flex items-center justify-center mx-auto text-[#4F46E5] dark:text-[#818CF8]">
            <FiAward className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-mono text-[#64748B] dark:text-[#94A3B8]">
              {t('results.metaLine', {
                mode: modeLabel,
                duration: formatDuration(match.durationSec),
              })}
            </p>
            <h2 className="font-display font-bold text-3xl text-[#172033] dark:text-[#F8FAFC]">
              {headline}
            </h2>
          </div>

          <div className="flex items-center justify-center gap-8 pt-2 font-mono">
            <div>
              <p className="text-xs font-semibold text-[#4F46E5] dark:text-[#818CF8]">
                {t('common.teamA')}
              </p>
              <p className="text-4xl font-bold tabular-nums text-[#172033] dark:text-[#F8FAFC]">
                {match.teamAScore}
              </p>
            </div>
            <span className="text-[#64748B] dark:text-[#94A3B8] text-2xl">:</span>
            <div>
              <p className="text-xs font-semibold text-[#0EA5E9] dark:text-[#A78BFA]">
                {t('common.teamB')}
              </p>
              <p className="text-4xl font-bold tabular-nums text-[#172033] dark:text-[#F8FAFC]">
                {match.teamBScore}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-4">
            <Link
              to="/play/create"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] font-semibold text-xs transition-colors shadow-xs"
            >
              <FiRotateCcw className="w-4 h-4" />
              {t('results.playAgain')}
            </Link>
            <Link
              to="/dashboard"
              className="px-5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] hover:border-[#4F46E5] dark:hover:border-[#818CF8] text-[#172033] dark:text-[#F8FAFC] text-xs font-semibold transition-colors"
            >
              {t('results.backDashboard')}
            </Link>
          </div>
        </section>

        {/* Player Standings */}
        <section className="zk-card p-6 space-y-4">
          <h3 className="font-display font-semibold text-base text-[#172033] dark:text-[#F8FAFC]">
            {t('results.playerPerformance')}
          </h3>
          <div className="divide-y divide-[#E2E8F0] dark:divide-[#263449]">
            {match.playerSummaries.map((p) => (
              <div key={p.uid} className="py-3 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <Avatar src={p.photoURL} alt={p.displayName} size="sm" />
                  <div>
                    <div className="text-sm font-semibold text-[#172033] dark:text-[#F8FAFC]">
                      {p.displayName} · {t('common.teamLabel', { team: p.team })}
                    </div>
                    <div className="text-xs font-mono text-[#64748B] dark:text-[#94A3B8]">
                      @{p.username}
                    </div>
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <div className="text-sm font-bold text-[#172033] dark:text-[#F8FAFC]">
                    {p.score} {t('common.pts')}
                  </div>
                  <div
                    className={`text-xs font-semibold ${
                      p.ratingDelta >= 0
                        ? 'text-[#16A34A] dark:text-emerald-400'
                        : 'text-[#DC2626] dark:text-rose-400'
                    }`}
                  >
                    {p.ratingDelta >= 0 ? `+${p.ratingDelta}` : p.ratingDelta} {t('common.elo')}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Round-by-Round Review */}
        {reveals.length > 0 && (
          <section className="zk-card p-6 space-y-4">
            <h3 className="font-display font-semibold text-base text-[#172033] dark:text-[#F8FAFC]">
              {t('results.roundBreakdown')}
            </h3>
            <div className="space-y-3">
              {reveals.map((r) => {
                const mine = r.results.find((res) => res.uid === profile?.uid);
                const localized = getLocalizedAnswerFields(r, language);
                return (
                  <div
                    key={r.roundIndex}
                    className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="text-[#64748B] dark:text-[#94A3B8]">
                        {t('results.roundLabel', { round: r.roundIndex + 1 })}
                      </span>
                      {mine && (
                        <span
                          className={`inline-flex items-center gap-1 font-semibold tabular-nums ${
                            mine.isCorrect
                              ? 'text-[#16A34A] dark:text-emerald-400'
                              : 'text-[#DC2626] dark:text-rose-400'
                          }`}
                        >
                          {mine.isCorrect ? (
                            <FiCheckCircle className="w-3.5 h-3.5" />
                          ) : (
                            <FiXCircle className="w-3.5 h-3.5" />
                          )}
                          {mine.isCorrect
                            ? `+${mine.pointsAwarded} ${t('common.pts')}`
                            : t('common.missed')}
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-semibold text-[#172033] dark:text-[#F8FAFC]">
                      {t('results.answerPrefix', { answer: localized.answer })}
                    </p>
                    {localized.explanation && (
                      <p className="text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                        {localized.explanation}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </AppLayout>
  );
}

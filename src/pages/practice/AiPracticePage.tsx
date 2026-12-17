import React, { useEffect, useRef, useState } from 'react';
import { FiCheckCircle, FiCpu, FiInfo, FiRotateCcw, FiSend, FiXCircle } from 'react-icons/fi';
import { AppLayout } from '../../components/layout/AppLayout';
import { useAuth } from '../../context/AuthContext';
import { useSoundEffects } from '../../hooks/useSoundEffects';
import { useTranslation } from '../../hooks/useTranslation';
import { BOT_DIFFICULTY_PROFILES, QUESTION_CATEGORIES } from '../../constants';
import {
  collectAllAcceptedAnswers,
  getGameQuestions,
  getLocalizedAnswerFields,
  getLocalizedQuestionText,
} from '../../services/questionService';
import { listUserPracticeSessions, savePracticeSession } from '../../services/gameService';
import { Difficulty, FullQuestion, PracticeSession } from '../../types';
import { evaluateAnswerLocally, pointsForDifficulty } from '../../utils/zakovat';

interface PracticeRoundRecord {
  question: FullQuestion;
  userAnswer: string;
  userCorrect: boolean;
  userPoints: number;
  botCorrect: boolean;
  botPoints: number;
  feedback: string;
}

export function AiPracticePage() {
  const { profile } = useAuth();
  const { playCorrect, playIncorrect } = useSoundEffects();
  const { language, t, tBot, tCategory, tDifficulty, tStatus } = useTranslation();

  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [category, setCategory] = useState('Mixed');
  const [questionCount, setQuestionCount] = useState(5);

  const [phase, setPhase] = useState<'setup' | 'playing' | 'summary'>('setup');
  const [questions, setQuestions] = useState<FullQuestion[]>([]);
  const [roundIdx, setRoundIdx] = useState(0);
  const [usedAi, setUsedAi] = useState(false);

  const [userAnswer, setUserAnswer] = useState('');
  const [timeLeft, setTimeLeft] = useState(40);
  const [botState, setBotState] = useState<'thinking' | 'answered'>('thinking');
  const [evaluating, setEvaluating] = useState(false);
  const [currentResult, setCurrentResult] = useState<PracticeRoundRecord | null>(null);

  const [playerScore, setPlayerScore] = useState(0);
  const [botScore, setBotScore] = useState(0);
  const [records, setRecords] = useState<PracticeRoundRecord[]>([]);
  const [history, setHistory] = useState<PracticeSession[]>([]);
  const [loadingStart, setLoadingStart] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  const botTimerRef = useRef<number | null>(null);
  const botWillBeCorrectRef = useRef<boolean>(false);

  useEffect(() => {
    fetch('/api/ai/status')
      .then((res) => res.json())
      .then((data: { configured?: boolean }) => setAiConfigured(Boolean(data.configured)))
      .catch(() => setAiConfigured(false));
  }, []);

  useEffect(() => {
    if (!profile?.uid) return;
    void listUserPracticeSessions(profile.uid, 12).then(setHistory);
  }, [profile?.uid]);

  const clearBotTimer = () => {
    if (botTimerRef.current !== null) {
      window.clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }
  };

  const scheduleBotTurn = (diff: Difficulty) => {
    clearBotTimer();
    setBotState('thinking');
    const botProfile = BOT_DIFFICULTY_PROFILES[diff];
    const delay =
      botProfile.minResponseMs +
      Math.random() * (botProfile.maxResponseMs - botProfile.minResponseMs);
    botWillBeCorrectRef.current = Math.random() < botProfile.accuracy;

    botTimerRef.current = window.setTimeout(() => {
      setBotState('answered');
    }, delay);
  };

  useEffect(() => () => clearBotTimer(), []);

  // Countdown timer during active round
  useEffect(() => {
    if (phase !== 'playing' || currentResult) return;
    const interval = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          void handleSubmitRound(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, roundIdx, currentResult]);

  const handleStartPractice = async () => {
    setLoadingStart(true);
    setStartError(null);
    if (aiConfigured === null) {
      setStartError(t('aiPractice.generationFailed'));
      setLoadingStart(false);
      return;
    }

    setPlayerScore(0);
    setBotScore(0);
    setRecords([]);
    setRoundIdx(0);
    setCurrentResult(null);
    setUserAnswer('');

    let loadedQuestions: FullQuestion[] = [];
    let aiUsed = false;

    if (aiConfigured) {
      try {
        const res = await fetch('/api/ai/generate-questions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            category,
            difficulty,
            count: questionCount,
            language,
          }),
        });
        if (!res.ok) {
          throw new Error(`AI question request failed with status ${res.status}`);
        }

        const data = (await res.json()) as {
          questions?: Array<{
            questionText: string;
            category: string;
            difficulty: Difficulty;
            answer: string;
            acceptedAnswers: string[];
            explanation: string;
          }>;
        };
        if (!data.questions?.length) {
          throw new Error('AI question request returned no questions');
        }

        aiUsed = true;
        loadedQuestions = data.questions.map((q, idx) => ({
          questionId: `ai_${Date.now()}_${idx}`,
          questionText: q.questionText,
          category: q.category,
          difficulty: q.difficulty,
          createdBy: 'ai_bot',
          createdAt: null as unknown as FullQuestion['createdAt'],
          updatedAt: null as unknown as FullQuestion['updatedAt'],
          isApproved: true,
          status: 'approved',
          reportCount: 0,
          answer: q.answer,
          acceptedAnswers: q.acceptedAnswers,
          explanation: q.explanation,
        }));
      } catch (error) {
        console.error('AI question generation failed:', error);
        setStartError(t('aiPractice.generationFailed'));
        setLoadingStart(false);
        return;
      }
    }

    if (loadedQuestions.length === 0) {
      loadedQuestions = await getGameQuestions(category, difficulty, questionCount);
    }

    setUsedAi(aiUsed);
    setQuestions(loadedQuestions);
    setTimeLeft(40);
    setPhase('playing');
    setLoadingStart(false);
    scheduleBotTurn(difficulty);
  };

  const handleSubmitRound = async (timedOut = false) => {
    if (currentResult || evaluating || !questions[roundIdx]) return;
    clearBotTimer();
    setEvaluating(true);

    const q = questions[roundIdx];
    const submitted = timedOut ? '' : userAnswer.trim();
    const localizedAns = getLocalizedAnswerFields(q, language);
    const allAccepted = collectAllAcceptedAnswers(q);
    let userCorrect = evaluateAnswerLocally(submitted, q.answer, allAccepted);
    let feedback = '';

    if (submitted && !userCorrect && aiConfigured) {
      try {
        const res = await fetch('/api/ai/evaluate-answer', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            questionText: getLocalizedQuestionText(q, language),
            canonicalAnswer: localizedAns.answer,
            acceptedAnswers: allAccepted,
            userAnswer: submitted,
            language,
          }),
        });
        if (res.ok) {
          const evalData = (await res.json()) as { isCorrect?: boolean; feedback?: string };
          userCorrect = Boolean(evalData.isCorrect);
          feedback = evalData.feedback || '';
        }
      } catch {
        // Keep local evaluation result
      }
    }

    const roundPts = pointsForDifficulty(q.difficulty);
    const userPts = userCorrect ? roundPts : 0;
    const botDidAnswerCorrect = botWillBeCorrectRef.current;
    const botPts = botDidAnswerCorrect ? roundPts : 0;

    if (userCorrect) playCorrect();
    else playIncorrect();

    const record: PracticeRoundRecord = {
      question: q,
      userAnswer: submitted,
      userCorrect,
      userPoints: userPts,
      botCorrect: botDidAnswerCorrect,
      botPoints: botPts,
      feedback,
    };

    setPlayerScore((prev) => prev + userPts);
    setBotScore((prev) => prev + botPts);
    setRecords((prev) => [...prev, record]);
    setCurrentResult(record);
    setEvaluating(false);
  };

  const handleNextOrFinish = async () => {
    if (roundIdx + 1 < questions.length) {
      setRoundIdx((prev) => prev + 1);
      setCurrentResult(null);
      setUserAnswer('');
      setTimeLeft(40);
      scheduleBotTurn(difficulty);
      return;
    }

    setPhase('summary');
    if (profile) {
      const winner: 'player' | 'bot' | 'draw' =
        playerScore > botScore ? 'player' : botScore > playerScore ? 'bot' : 'draw';
      await savePracticeSession(profile, {
        difficulty,
        category,
        totalQuestions: questions.length,
        playerScore,
        botScore,
        winner,
        usedAiProvider: usedAi,
      });
      const updated = await listUserPracticeSessions(profile.uid, 12);
      setHistory(updated);
    }
  };

  const botInfo = tBot(difficulty);
  const activeQuestion = questions[roundIdx];
  const activeLocalizedAnswer = activeQuestion ? getLocalizedAnswerFields(activeQuestion, language) : null;

  return (
    <AppLayout title={t('aiPractice.title')}>
      <div className="max-w-4xl mx-auto space-y-6">
        {phase === 'setup' && (
          <>
            <section className="zk-card p-6 sm:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="font-display font-bold text-2xl text-[#172033] dark:text-[#F8FAFC]">
                    {t('aiPractice.arenaTitle')}
                  </h2>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                    {aiConfigured
                      ? t('aiPractice.aiEnabledDesc')
                      : t('aiPractice.bankFallbackDesc')}
                  </p>
                </div>
                <span className="text-xs font-mono font-semibold text-[#16A34A] dark:text-emerald-400">
                  {aiConfigured ? t('aiPractice.aiActiveBadge') : t('aiPractice.bankModeBadge')}
                </span>
              </div>

              <div className="rounded-xl border border-[#0EA5E9]/25 dark:border-[#38BDF8]/25 bg-[#0EA5E9]/8 dark:bg-[#38BDF8]/10 p-4 flex items-start gap-3">
                <FiInfo className="w-4 h-4 text-[#0284C7] dark:text-[#38BDF8] shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-[#0284C7] dark:text-[#38BDF8]">
                    {t('aiPractice.instructionsTitle')}
                  </div>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                    {t('aiPractice.instructionsText')}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-medium text-[#172033] dark:text-[#F8FAFC]">
                  {t('aiPractice.botDifficulty')}
                </label>
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {(['easy', 'medium', 'hard', 'expert'] as Difficulty[]).map((d) => {
                    const info = tBot(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDifficulty(d)}
                        className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                          difficulty === d
                            ? 'border-[#16A34A] dark:border-emerald-500 bg-[#16A34A]/10 dark:bg-emerald-500/12'
                            : 'border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] hover:border-[#4F46E5]/50 dark:hover:border-[#818CF8]/50'
                        }`}
                      >
                        <div className="text-xs font-mono font-semibold uppercase text-[#16A34A] dark:text-emerald-400">
                          {tDifficulty(d)}
                        </div>
                        <div className="font-display font-bold text-sm text-[#172033] dark:text-[#F8FAFC] mt-0.5">
                          {info.name}
                        </div>
                        <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
                          {info.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="bot-cat" className="text-xs font-medium text-[#172033] dark:text-[#F8FAFC]">
                    {t('aiPractice.categoryLabel')}
                  </label>
                  <select
                    id="bot-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-sm text-[#172033] dark:text-[#F8FAFC] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8]"
                  >
                    <option value="Mixed">{tCategory('Mixed')}</option>
                    {QUESTION_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {tCategory(c)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="bot-count" className="text-xs font-medium text-[#172033] dark:text-[#F8FAFC]">
                    {t('aiPractice.questionCountLabel')}
                  </label>
                  <select
                    id="bot-count"
                    value={questionCount}
                    onChange={(e) => setQuestionCount(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-sm text-[#172033] dark:text-[#F8FAFC] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8]"
                  >
                    {[3, 5, 8, 10].map((n) => (
                      <option key={n} value={n}>
                        {t('common.questionsLabel', { count: n })}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="button"
                disabled={loadingStart}
                onClick={() => void handleStartPractice()}
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] font-semibold text-sm transition-colors cursor-pointer disabled:opacity-60 shadow-xs"
              >
                {loadingStart
                  ? t('aiPractice.preparing')
                  : t('aiPractice.challengeBtn', { botName: botInfo.name })}
              </button>
              {startError && (
                <p role="alert" className="text-sm text-red-600 dark:text-rose-400">
                  {startError}
                </p>
              )}
            </section>

            {/* Practice History */}
            <section className="zk-card p-6 space-y-4">
              <h3 className="font-display font-semibold text-base text-[#172033] dark:text-[#F8FAFC]">
                {t('aiPractice.historyTitle')}
              </h3>
              {history.length === 0 ? (
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8] py-4">
                  {t('aiPractice.historyEmpty')}
                </p>
              ) : (
                <div className="divide-y divide-[#E2E8F0] dark:divide-[#263449]">
                  {history.map((s) => (
                    <div
                      key={s.sessionId}
                      className="py-3 flex flex-wrap items-center justify-between gap-4 text-sm"
                    >
                      <div>
                        <span className="font-semibold text-[#172033] dark:text-[#F8FAFC]">
                          {tDifficulty(s.difficulty)}
                        </span>
                        <span className="text-[#64748B] dark:text-[#94A3B8]">
                          {' · '}
                          {t('aiPractice.historyMeta', {
                            cat: tCategory(s.category),
                            count: s.totalQuestions,
                          })}
                        </span>
                      </div>
                      <div className="font-mono text-xs flex items-center gap-4 tabular-nums">
                        <span className="text-[#172033] dark:text-[#F8FAFC]">
                          {t('aiPractice.historyLine', {
                            player: s.playerScore,
                            bot: s.botScore,
                          })}
                        </span>
                        <span
                          className={`font-bold ${
                            s.winner === 'player'
                              ? 'text-[#16A34A] dark:text-emerald-400'
                              : s.winner === 'bot'
                              ? 'text-[#DC2626] dark:text-rose-400'
                              : 'text-[#D97706] dark:text-amber-400'
                          }`}
                        >
                          {tStatus('practiceWinner', s.winner)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {phase === 'playing' && activeQuestion && activeLocalizedAnswer && (
          <div className="space-y-6">
            <div className="zk-card grid grid-cols-3 gap-4 p-5 items-center">
              <div>
                <p className="text-xs font-mono font-semibold text-[#4F46E5] dark:text-[#818CF8]">
                  {t('aiPractice.you')}
                </p>
                <p className="text-3xl font-mono font-bold tabular-nums text-[#172033] dark:text-[#F8FAFC]">
                  {playerScore}
                </p>
              </div>
              <div className="text-center font-mono text-xs space-y-1">
                <div className="text-[#64748B] dark:text-[#94A3B8]">
                  {t('aiPractice.qProgress', { current: roundIdx + 1, total: questions.length })}
                </div>
                <div
                  className={`text-lg font-bold tabular-nums ${
                    timeLeft <= 8
                      ? 'text-[#DC2626] dark:text-rose-400'
                      : 'text-[#172033] dark:text-[#F8FAFC]'
                  }`}
                >
                  {timeLeft}s
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs font-mono font-semibold text-[#16A34A] dark:text-emerald-400">
                  {botInfo.name}
                </p>
                <p className="text-3xl font-mono font-bold tabular-nums text-[#172033] dark:text-[#F8FAFC]">
                  {botScore}
                </p>
              </div>
            </div>

            <div className="zk-card p-6 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#64748B] dark:text-[#94A3B8]">
                <span>
                  {tCategory(activeQuestion.category)} · {tDifficulty(activeQuestion.difficulty)}
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#16A34A] dark:text-emerald-400">
                  <FiCpu className="w-3.5 h-3.5" />
                  {botState === 'thinking'
                    ? t('aiPractice.botThinking', { botName: botInfo.name })
                    : t('aiPractice.botLocked', { botName: botInfo.name })}
                </span>
              </div>

              <p className="font-display font-semibold text-xl sm:text-2xl leading-relaxed text-[#172033] dark:text-[#F8FAFC]">
                {getLocalizedQuestionText(activeQuestion, language)}
              </p>

              {!currentResult ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSubmitRound(false);
                  }}
                  className="flex flex-col sm:flex-row gap-3"
                >
                  <input
                    type="text"
                    required
                    maxLength={200}
                    value={userAnswer}
                    onChange={(e) => setUserAnswer(e.target.value)}
                    placeholder={t('aiPractice.answerPlaceholder')}
                    className="flex-1 px-4 py-3 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-sm text-[#172033] dark:text-[#F8FAFC] placeholder-[#94A3B8] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8] transition-colors"
                  />
                  <button
                    type="submit"
                    disabled={evaluating || !userAnswer.trim()}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] font-semibold text-sm cursor-pointer disabled:opacity-50 transition-colors shadow-xs"
                  >
                    <FiSend className="w-4 h-4" />
                    <span>{evaluating ? t('aiPractice.checking') : t('aiPractice.submit')}</span>
                  </button>
                </form>
              ) : (
                <div className="space-y-4">
                  <div
                    className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                      currentResult.userCorrect
                        ? 'border-[#16A34A]/30 dark:border-emerald-500/30 bg-[#16A34A]/8 dark:bg-emerald-500/10 text-[#16A34A] dark:text-emerald-300'
                        : 'border-[#DC2626]/30 dark:border-rose-500/30 bg-[#DC2626]/8 dark:bg-rose-500/10 text-[#DC2626] dark:text-rose-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 text-sm font-semibold">
                      {currentResult.userCorrect ? (
                        <FiCheckCircle className="w-5 h-5 shrink-0" />
                      ) : (
                        <FiXCircle className="w-5 h-5 shrink-0" />
                      )}
                      <span>
                        {currentResult.userCorrect
                          ? t('aiPractice.correctMsg', { pts: currentResult.userPoints })
                          : t('aiPractice.incorrectMsg', { answer: activeLocalizedAnswer.answer })}
                      </span>
                    </div>
                    <span className="text-xs font-mono font-semibold tabular-nums">
                      {t('aiPractice.botScoreTag', {
                        score: currentResult.botCorrect
                          ? `+${currentResult.botPoints}`
                          : t('common.missed'),
                      })}
                    </span>
                  </div>

                  {currentResult.feedback && (
                    <p className="text-xs font-medium text-[#0284C7] dark:text-[#38BDF8]">
                      {currentResult.feedback}
                    </p>
                  )}

                  {activeLocalizedAnswer.explanation && (
                    <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-xs text-[#172033]/85 dark:text-[#F8FAFC]/85 leading-relaxed">
                      {activeLocalizedAnswer.explanation}
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => void handleNextOrFinish()}
                      className="px-6 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] font-semibold text-sm cursor-pointer transition-colors shadow-xs"
                    >
                      {roundIdx + 1 < questions.length
                        ? t('aiPractice.nextQuestion')
                        : t('aiPractice.viewFinalScore')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {phase === 'summary' && (
          <section className="zk-card p-8 space-y-6">
            <div className="text-center space-y-2">
              <p className="text-xs font-mono font-semibold text-[#16A34A] dark:text-emerald-400 uppercase">
                {t('aiPractice.practiceComplete')}
              </p>
              <h2 className="font-display font-bold text-3xl text-[#172033] dark:text-[#F8FAFC]">
                {playerScore > botScore
                  ? t('aiPractice.playerWon', { botName: botInfo.name })
                  : botScore > playerScore
                  ? t('aiPractice.botWon', { botName: botInfo.name })
                  : t('aiPractice.drawMsg')}
              </h2>
              <p className="font-mono text-xl tabular-nums text-[#172033] dark:text-[#F8FAFC]">
                {t('aiPractice.scoreSummary', {
                  player: playerScore,
                  bot: botScore,
                  botName: botInfo.name,
                })}
              </p>
            </div>

            <div className="space-y-3">
              {records.map((r, i) => {
                const localizedRecAns = getLocalizedAnswerFields(r.question, language);
                return (
                  <div
                    key={r.question.questionId + i}
                    className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] space-y-1"
                  >
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="text-[#64748B] dark:text-[#94A3B8]">
                        {t('aiPractice.qShort', {
                          index: i + 1,
                          category: tCategory(r.question.category),
                        })}
                      </span>
                      <span
                        className={`font-semibold tabular-nums ${
                          r.userCorrect
                            ? 'text-[#16A34A] dark:text-emerald-400'
                            : 'text-[#DC2626] dark:text-rose-400'
                        }`}
                      >
                        {r.userCorrect
                          ? `+${r.userPoints} ${t('common.pts')}`
                          : t('common.missed')}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-[#172033] dark:text-[#F8FAFC]">
                      {getLocalizedQuestionText(r.question, language)}
                    </p>
                    <p className="text-xs font-semibold text-[#16A34A] dark:text-emerald-400">
                      {t('aiPractice.answerLabel', { answer: localizedRecAns.answer })}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setPhase('setup')}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] font-semibold text-sm cursor-pointer transition-colors shadow-xs"
              >
                <FiRotateCcw className="w-4 h-4" />
                {t('aiPractice.practiceAgain')}
              </button>
            </div>
          </section>
        )}
      </div>
    </AppLayout>
  );
}

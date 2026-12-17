import React, { useEffect, useMemo, useState } from 'react';
import {
  FiBookmark,
  FiChevronDown,
  FiChevronUp,
  FiEye,
  FiFlag,
  FiPlus,
  FiSearch,
  FiShuffle,
  FiX,
} from 'react-icons/fi';
import { AppLayout } from '../../components/layout/AppLayout';
import { useAuth } from '../../context/AuthContext';
import { SUPPORTED_LANGUAGES } from '../../context/LanguageContext';
import { useTranslation } from '../../hooks/useTranslation';
import { QUESTION_CATEGORIES } from '../../constants';
import { CURATED_ZAKOVAT_QUESTIONS } from '../../constants/questionBank';
import { updatePrivatePreferences } from '../../services/authService';
import {
  createQuestion,
  getLocalizedAnswerFields,
  getLocalizedQuestionText,
  getQuestionAnswer,
  listApprovedQuestions,
  reportQuestion,
} from '../../services/questionService';
import {
  AppLanguage,
  Difficulty,
  FullQuestionTranslation,
  QuestionAnswerItem,
  QuestionItem,
} from '../../types';

interface TranslationDraft {
  questionText: string;
  answer: string;
  accepted: string;
  explanation: string;
}

const emptyTranslationDrafts = (): Record<AppLanguage, TranslationDraft> => ({
  uz: { questionText: '', answer: '', accepted: '', explanation: '' },
  ru: { questionText: '', answer: '', accepted: '', explanation: '' },
  en: { questionText: '', answer: '', accepted: '', explanation: '' },
});

export function QuestionBankPage() {
  const { profile, privateAccount, isAdmin, refreshPrivateAccount } = useAuth();
  const { language, t, tCategory, tDifficulty } = useTranslation();
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [difficultyFilter, setDifficultyFilter] = useState<Difficulty | 'all'>('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  // Reveal / study answer modal
  const [selectedQuestion, setSelectedQuestion] = useState<QuestionItem | null>(null);
  const [selectedAnswer, setSelectedAnswer] = useState<QuestionAnswerItem | null>(null);

  // Submit new question modal
  const [submitOpen, setSubmitOpen] = useState(false);
  const [newText, setNewText] = useState('');
  const [newCategory, setNewCategory] = useState<string>(QUESTION_CATEGORIES[0]);
  const [newDifficulty, setNewDifficulty] = useState<Difficulty>('medium');
  const [newAnswer, setNewAnswer] = useState('');
  const [newAccepted, setNewAccepted] = useState('');
  const [newExplanation, setNewExplanation] = useState('');
  const [showTranslations, setShowTranslations] = useState(false);
  const [transTab, setTransTab] = useState<AppLanguage>('uz');
  const [transDrafts, setTransDrafts] = useState<Record<AppLanguage, TranslationDraft>>(
    emptyTranslationDrafts
  );
  const [submitMsg, setSubmitMsg] = useState('');

  const loadQuestions = async () => {
    setLoading(true);
    try {
      const dbList = await listApprovedQuestions(120);
      if (dbList.length > 0) {
        setQuestions(dbList);
      } else {
        // Fallback display from curated bank until admin seeds Firestore
        setQuestions(
          CURATED_ZAKOVAT_QUESTIONS.map((q) => ({
            questionId: q.questionId,
            questionText: q.questionText,
            category: q.category,
            difficulty: q.difficulty,
            createdBy: 'system',
            createdAt: null as unknown as QuestionItem['createdAt'],
            updatedAt: null as unknown as QuestionItem['updatedAt'],
            isApproved: true,
            status: 'approved',
            reportCount: 0,
          }))
        );
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadQuestions();
  }, []);

  const favIds = useMemo(
    () => new Set(privateAccount?.favoriteQuestionIds || []),
    [privateAccount?.favoriteQuestionIds]
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return questions.filter((q) => {
      if (categoryFilter !== 'All' && q.category !== categoryFilter) return false;
      if (difficultyFilter !== 'all' && q.difficulty !== difficultyFilter) return false;
      if (onlyFavorites && !favIds.has(q.questionId)) return false;
      const localized = getLocalizedQuestionText(q, language).toLowerCase();
      const catLabel = tCategory(q.category).toLowerCase();
      if (
        term &&
        !q.questionText.toLowerCase().includes(term) &&
        !localized.includes(term) &&
        !q.category.toLowerCase().includes(term) &&
        !catLabel.includes(term)
      ) {
        return false;
      }
      return true;
    });
  }, [questions, search, categoryFilter, difficultyFilter, onlyFavorites, favIds, language, tCategory]);

  const handleInspectQuestion = async (q: QuestionItem) => {
    setSelectedQuestion(q);
    setSelectedAnswer(null);
    const dbAns = await getQuestionAnswer(q.questionId);
    if (dbAns) {
      setSelectedAnswer(dbAns);
      return;
    }
    const localMatch = CURATED_ZAKOVAT_QUESTIONS.find((item) => item.questionId === q.questionId);
    if (localMatch) {
      setSelectedAnswer({
        questionId: localMatch.questionId,
        answer: localMatch.answer,
        acceptedAnswers: localMatch.acceptedAnswers,
        explanation: localMatch.explanation,
        createdBy: 'system',
        isApproved: true,
        createdAt: q.createdAt,
      });
    }
  };

  const handleRandomQuestion = () => {
    const pool = filtered.length > 0 ? filtered : questions;
    if (pool.length === 0) return;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    void handleInspectQuestion(pick);
  };

  const handleToggleFavorite = async (questionId: string) => {
    if (!profile || !privateAccount) return;
    const next = favIds.has(questionId)
      ? privateAccount.favoriteQuestionIds.filter((id) => id !== questionId)
      : [...privateAccount.favoriteQuestionIds, questionId].slice(0, 200);
    await updatePrivatePreferences(profile.uid, privateAccount, { favoriteQuestionIds: next });
    await refreshPrivateAccount();
  };

  const handleCreateQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSubmitMsg('');

    const translationsPayload: Partial<Record<AppLanguage, FullQuestionTranslation>> = {};
    for (const lang of SUPPORTED_LANGUAGES) {
      const draft = transDrafts[lang];
      const qText = draft.questionText.trim();
      const ans = draft.answer.trim();
      const exp = draft.explanation.trim();
      const acc = draft.accepted
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (qText || ans || exp || acc.length > 0) {
        translationsPayload[lang] = {
          ...(qText ? { questionText: qText } : {}),
          ...(ans ? { answer: ans } : {}),
          ...(acc.length > 0 ? { acceptedAnswers: acc } : {}),
          ...(exp ? { explanation: exp } : {}),
        };
      }
    }

    await createQuestion({
      questionText: newText,
      category: newCategory,
      difficulty: newDifficulty,
      answer: newAnswer,
      acceptedAnswers: newAccepted
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      explanation: newExplanation,
      translations: Object.keys(translationsPayload).length > 0 ? translationsPayload : undefined,
      createdBy: profile.uid,
      autoApprove: isAdmin,
    });
    setSubmitMsg(
      isAdmin ? t('questionBank.publishedMsg') : t('questionBank.submittedMsg')
    );
    setNewText('');
    setNewAnswer('');
    setNewAccepted('');
    setNewExplanation('');
    setTransDrafts(emptyTranslationDrafts());
    setShowTranslations(false);
    if (isAdmin) void loadQuestions();
  };

  const localizedSelectedAnswer = selectedAnswer
    ? getLocalizedAnswerFields(selectedAnswer, language)
    : null;

  return (
    <AppLayout title={t('questionBank.title')}>
      <div className="space-y-6">
        {/* Controls Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 flex-1">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <FiSearch className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('questionBank.searchPlaceholder')}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] text-sm text-[#172033] dark:text-[#F8FAFC] placeholder-[#94A3B8] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8] transition-colors"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] text-xs font-medium text-[#172033] dark:text-[#F8FAFC] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8]"
            >
              <option value="All">{tCategory('All')}</option>
              {QUESTION_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {tCategory(c)}
                </option>
              ))}
            </select>

            <select
              value={difficultyFilter}
              onChange={(e) => setDifficultyFilter(e.target.value as Difficulty | 'all')}
              className="px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] text-xs font-medium text-[#172033] dark:text-[#F8FAFC] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8]"
            >
              <option value="all">{tDifficulty('all')}</option>
              <option value="easy">{tDifficulty('easy')}</option>
              <option value="medium">{tDifficulty('medium')}</option>
              <option value="hard">{tDifficulty('hard')}</option>
              <option value="expert">{tDifficulty('expert')}</option>
            </select>

            <button
              type="button"
              onClick={() => setOnlyFavorites((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                onlyFavorites
                  ? 'border-[#D97706] dark:border-amber-500 bg-[#D97706]/10 dark:bg-amber-500/15 text-[#D97706] dark:text-amber-400'
                  : 'border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC]'
              }`}
            >
              <FiBookmark className="w-3.5 h-3.5" />
              {t('questionBank.favoritesCount', { count: favIds.size })}
            </button>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleRandomQuestion}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] hover:border-[#4F46E5] dark:hover:border-[#818CF8] text-xs font-semibold text-[#172033] dark:text-[#F8FAFC] cursor-pointer transition-colors"
            >
              <FiShuffle className="w-4 h-4 text-[#4F46E5] dark:text-[#818CF8]" />
              {t('questionBank.random')}
            </button>
            <button
              type="button"
              onClick={() => {
                setSubmitMsg('');
                setSubmitOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] text-xs font-semibold cursor-pointer transition-colors shadow-xs"
            >
              <FiPlus className="w-4 h-4" />
              {t('questionBank.submitQuestion')}
            </button>
          </div>
        </div>

        {/* Questions Grid */}
        {loading ? (
          <div className="grid sm:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-36 rounded-2xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] animate-pulse"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="zk-card p-10 text-center text-sm text-[#64748B] dark:text-[#94A3B8]">
            {t('questionBank.noQuestions')}
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-4">
            {filtered.map((q) => {
              const isFav = favIds.has(q.questionId);
              return (
                <div
                  key={q.questionId}
                  className="zk-card zk-card-hover p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-mono text-[#64748B] dark:text-[#94A3B8]">
                      <span className="text-[#4F46E5] dark:text-[#818CF8] font-medium">
                        {tCategory(q.category)} · {tDifficulty(q.difficulty)}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleToggleFavorite(q.questionId)}
                        className={`p-1 rounded cursor-pointer transition-colors ${
                          isFav
                            ? 'text-[#D97706] dark:text-amber-400'
                            : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC]'
                        }`}
                        title={t('questionBank.toggleFavorite')}
                      >
                        <FiBookmark className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-sm font-medium text-[#172033] dark:text-[#F8FAFC] leading-relaxed line-clamp-3">
                      {getLocalizedQuestionText(q, language)}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-2.5 border-t border-[#E2E8F0] dark:border-[#263449]">
                    <button
                      type="button"
                      onClick={() => void handleInspectQuestion(q)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4F46E5] dark:text-[#818CF8] hover:underline cursor-pointer"
                    >
                      <FiEye className="w-3.5 h-3.5" />
                      {t('questionBank.revealAnswer')}
                    </button>

                    {profile && (
                      <button
                        type="button"
                        onClick={() => {
                          void reportQuestion(
                            profile.uid,
                            q.questionId,
                            t('questionBank.reportReason'),
                            t('questionBank.reportDetails')
                          );
                        }}
                        className="inline-flex items-center gap-1 text-xs text-[#64748B] dark:text-[#94A3B8] hover:text-[#D97706] dark:hover:text-amber-400 cursor-pointer transition-colors"
                      >
                        <FiFlag className="w-3.5 h-3.5" />
                        {t('questionBank.report')}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Reveal Answer Modal */}
      {selectedQuestion && (
        <div className="fixed inset-0 z-50 bg-[#0B1020]/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-lg w-full zk-card p-6 space-y-4">
            <div className="flex items-center justify-between text-xs font-mono text-[#4F46E5] dark:text-[#818CF8]">
              <span>
                {tCategory(selectedQuestion.category)} · {tDifficulty(selectedQuestion.difficulty)}
              </span>
              <button
                type="button"
                onClick={() => setSelectedQuestion(null)}
                className="p-1 text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC] cursor-pointer"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>
            <p className="font-display font-semibold text-lg text-[#172033] dark:text-[#F8FAFC] leading-relaxed">
              {getLocalizedQuestionText(selectedQuestion, language)}
            </p>
            <div className="p-4 rounded-xl border border-[#16A34A]/30 dark:border-emerald-500/30 bg-[#16A34A]/8 dark:bg-emerald-500/10 space-y-1.5">
              <p className="text-xs font-mono font-semibold text-[#16A34A] dark:text-emerald-400">
                {t('questionBank.answerTitle')}
              </p>
              <p className="text-base font-bold text-[#172033] dark:text-[#F8FAFC]">
                {localizedSelectedAnswer?.answer || t('questionBank.loadingAnswer')}
              </p>
              {localizedSelectedAnswer?.explanation && (
                <p className="text-xs text-[#172033]/85 dark:text-[#F8FAFC]/85 leading-relaxed pt-1">
                  {localizedSelectedAnswer.explanation}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Submit Question Modal */}
      {submitOpen && (
        <div className="fixed inset-0 z-50 bg-[#0B1020]/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleCreateQuestion}
            className="max-w-lg w-full zk-card p-6 space-y-4 my-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-[#172033] dark:text-[#F8FAFC]">
                {t('questionBank.contributeTitle')}
              </h3>
              <button
                type="button"
                onClick={() => setSubmitOpen(false)}
                className="p-1 text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC] cursor-pointer"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>

            {submitMsg && (
              <div className="rounded-xl border border-[#16A34A]/30 dark:border-emerald-500/30 bg-[#16A34A]/8 dark:bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-[#16A34A] dark:text-emerald-300">
                {submitMsg}
              </div>
            )}

            <textarea
              required
              minLength={10}
              maxLength={1000}
              rows={3}
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              placeholder={t('questionBank.promptPlaceholder')}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-sm text-[#172033] dark:text-[#F8FAFC] placeholder-[#94A3B8] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8]"
            />

            <div className="grid grid-cols-2 gap-3">
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-xs text-[#172033] dark:text-[#F8FAFC]"
              >
                {QUESTION_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {tCategory(c)}
                  </option>
                ))}
              </select>
              <select
                value={newDifficulty}
                onChange={(e) => setNewDifficulty(e.target.value as Difficulty)}
                className="px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-xs text-[#172033] dark:text-[#F8FAFC]"
              >
                <option value="easy">{tDifficulty('easy')}</option>
                <option value="medium">{tDifficulty('medium')}</option>
                <option value="hard">{tDifficulty('hard')}</option>
                <option value="expert">{tDifficulty('expert')}</option>
              </select>
            </div>

            <input
              type="text"
              required
              value={newAnswer}
              onChange={(e) => setNewAnswer(e.target.value)}
              placeholder={t('questionBank.answerPlaceholder')}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-sm text-[#172033] dark:text-[#F8FAFC] placeholder-[#94A3B8] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8]"
            />
            <input
              type="text"
              value={newAccepted}
              onChange={(e) => setNewAccepted(e.target.value)}
              placeholder={t('questionBank.acceptedPlaceholder')}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-sm text-[#172033] dark:text-[#F8FAFC] placeholder-[#94A3B8] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8]"
            />
            <textarea
              rows={2}
              value={newExplanation}
              onChange={(e) => setNewExplanation(e.target.value)}
              placeholder={t('questionBank.explanationPlaceholder')}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-sm text-[#172033] dark:text-[#F8FAFC] placeholder-[#94A3B8] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8]"
            />

            {/* Optional Multi-language Translations */}
            <div className="rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] p-3 space-y-3">
              <button
                type="button"
                onClick={() => setShowTranslations((prev) => !prev)}
                className="w-full flex items-center justify-between text-xs font-semibold text-[#4F46E5] dark:text-[#818CF8] cursor-pointer"
              >
                <span>{t('common.optionalTranslations')}</span>
                {showTranslations ? (
                  <FiChevronUp className="w-4 h-4" />
                ) : (
                  <FiChevronDown className="w-4 h-4" />
                )}
              </button>

              {showTranslations && (
                <div className="space-y-3 pt-1">
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    {t('common.optionalTranslationsHint')}
                  </p>
                  <div className="inline-flex rounded-lg border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] p-0.5 gap-1">
                    {SUPPORTED_LANGUAGES.map((langCode) => (
                      <button
                        key={langCode}
                        type="button"
                        onClick={() => setTransTab(langCode)}
                        className={`px-2.5 py-1 rounded-md text-xs font-mono font-semibold cursor-pointer transition-colors ${
                          transTab === langCode
                            ? 'bg-[#4F46E5] dark:bg-[#818CF8] text-white dark:text-[#0B1020]'
                            : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC]'
                        }`}
                      >
                        {langCode.toUpperCase()}
                      </button>
                    ))}
                  </div>

                  <textarea
                    rows={2}
                    value={transDrafts[transTab].questionText}
                    onChange={(e) =>
                      setTransDrafts((prev) => ({
                        ...prev,
                        [transTab]: { ...prev[transTab], questionText: e.target.value },
                      }))
                    }
                    placeholder={t('common.translationQuestionPlaceholder', {
                      lang: t(`languages.${transTab}`),
                    })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] text-xs text-[#172033] dark:text-[#F8FAFC]"
                  />
                  <input
                    type="text"
                    value={transDrafts[transTab].answer}
                    onChange={(e) =>
                      setTransDrafts((prev) => ({
                        ...prev,
                        [transTab]: { ...prev[transTab], answer: e.target.value },
                      }))
                    }
                    placeholder={t('common.translationAnswerPlaceholder', {
                      lang: t(`languages.${transTab}`),
                    })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] text-xs text-[#172033] dark:text-[#F8FAFC]"
                  />
                  <input
                    type="text"
                    value={transDrafts[transTab].accepted}
                    onChange={(e) =>
                      setTransDrafts((prev) => ({
                        ...prev,
                        [transTab]: { ...prev[transTab], accepted: e.target.value },
                      }))
                    }
                    placeholder={t('common.translationAcceptedPlaceholder')}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] text-xs text-[#172033] dark:text-[#F8FAFC]"
                  />
                  <textarea
                    rows={2}
                    value={transDrafts[transTab].explanation}
                    onChange={(e) =>
                      setTransDrafts((prev) => ({
                        ...prev,
                        [transTab]: { ...prev[transTab], explanation: e.target.value },
                      }))
                    }
                    placeholder={t('common.translationExplanationPlaceholder', {
                      lang: t(`languages.${transTab}`),
                    })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] text-xs text-[#172033] dark:text-[#F8FAFC]"
                  />
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSubmitOpen(false)}
                className="px-4 py-2 rounded-lg text-xs font-medium text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC] cursor-pointer"
              >
                {t('common.close')}
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] font-semibold text-xs cursor-pointer transition-colors"
              >
                {t('questionBank.submitQuestion')}
              </button>
            </div>
          </form>
        </div>
      )}
    </AppLayout>
  );
}

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FiCheck,
  FiChevronDown,
  FiChevronUp,
  FiDownload,
  FiEdit2,
  FiPlus,
  FiTrash2,
  FiUpload,
  FiX,
} from 'react-icons/fi';
import { AppLayout } from '../../components/layout/AppLayout';
import { useAuth } from '../../context/AuthContext';
import { SUPPORTED_LANGUAGES } from '../../context/LanguageContext';
import { useTranslation } from '../../hooks/useTranslation';
import { QUESTION_CATEGORIES } from '../../constants';
import {
  approveOrRejectQuestion,
  createQuestion,
  deleteQuestionAdmin,
  exportQuestionsAdmin,
  getLocalizedQuestionText,
  getQuestionAnswer,
  importQuestionsAdmin,
  listAllQuestionsAdmin,
  updateQuestionAdmin,
} from '../../services/questionService';
import {
  AppLanguage,
  Difficulty,
  FullQuestionTranslation,
  QuestionItem,
} from '../../types';
import { AppError } from '../../utils/appError';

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

export function QuestionManagementPage() {
  const { profile } = useAuth();
  const { language, t, formatError, tCategory, tDifficulty, tStatus } = useTranslation();
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [notice, setNotice] = useState<{
    key?: string;
    params?: Record<string, string | number>;
    text?: string;
  } | null>(null);

  // Modal state for Add / Edit
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [qText, setQText] = useState('');
  const [category, setCategory] = useState<string>(QUESTION_CATEGORIES[0]);
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [answer, setAnswer] = useState('');
  const [accepted, setAccepted] = useState('');
  const [explanation, setExplanation] = useState('');
  const [isApproved, setIsApproved] = useState(true);
  const [showTranslations, setShowTranslations] = useState(false);
  const [transTab, setTransTab] = useState<AppLanguage>('uz');
  const [transDrafts, setTransDrafts] = useState<Record<AppLanguage, TranslationDraft>>(
    emptyTranslationDrafts
  );

  const loadQuestions = async () => {
    setLoading(true);
    try {
      const list = await listAllQuestionsAdmin(250);
      setQuestions(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadQuestions();
  }, []);

  const openCreateModal = () => {
    setEditingId(null);
    setQText('');
    setCategory(QUESTION_CATEGORIES[0]);
    setDifficulty('medium');
    setAnswer('');
    setAccepted('');
    setExplanation('');
    setIsApproved(true);
    setTransDrafts(emptyTranslationDrafts());
    setShowTranslations(false);
    setModalOpen(true);
  };

  const openEditModal = async (q: QuestionItem) => {
    setEditingId(q.questionId);
    setQText(q.questionText);
    setCategory(q.category);
    setDifficulty(q.difficulty);
    setIsApproved(q.isApproved);
    const ans = await getQuestionAnswer(q.questionId);
    setAnswer(ans?.answer || '');
    setAccepted(ans?.acceptedAnswers.join(', ') || '');
    setExplanation(ans?.explanation || '');

    const nextDrafts = emptyTranslationDrafts();
    for (const lang of SUPPORTED_LANGUAGES) {
      nextDrafts[lang] = {
        questionText: q.translations?.[lang]?.questionText || '',
        answer: ans?.translations?.[lang]?.answer || '',
        accepted: ans?.translations?.[lang]?.acceptedAnswers?.join(', ') || '',
        explanation: ans?.translations?.[lang]?.explanation || '',
      };
    }
    const hasAnyTranslation = SUPPORTED_LANGUAGES.some(
      (l) =>
        nextDrafts[l].questionText ||
        nextDrafts[l].answer ||
        nextDrafts[l].accepted ||
        nextDrafts[l].explanation
    );
    setTransDrafts(nextDrafts);
    setShowTranslations(hasAnyTranslation);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const acceptedArr = accepted
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const translationsPayload: Partial<Record<AppLanguage, FullQuestionTranslation>> = {};
    for (const lang of SUPPORTED_LANGUAGES) {
      const draft = transDrafts[lang];
      const trText = draft.questionText.trim();
      const trAns = draft.answer.trim();
      const trExp = draft.explanation.trim();
      const trAcc = draft.accepted
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (trText || trAns || trExp || trAcc.length > 0) {
        translationsPayload[lang] = {
          ...(trText ? { questionText: trText } : {}),
          ...(trAns ? { answer: trAns } : {}),
          ...(trAcc.length > 0 ? { acceptedAnswers: trAcc } : {}),
          ...(trExp ? { explanation: trExp } : {}),
        };
      }
    }
    const hasTranslations = Object.keys(translationsPayload).length > 0;

    if (editingId) {
      await updateQuestionAdmin(editingId, {
        questionText: qText,
        category,
        difficulty,
        answer,
        acceptedAnswers: acceptedArr,
        explanation,
        isApproved,
        translations: hasTranslations ? translationsPayload : undefined,
      });
      setNotice({ key: 'admin.questionUpdated' });
    } else {
      await createQuestion({
        questionText: qText,
        category,
        difficulty,
        answer,
        acceptedAnswers: acceptedArr,
        explanation,
        translations: hasTranslations ? translationsPayload : undefined,
        createdBy: profile.uid,
        autoApprove: isApproved,
      });
      setNotice({ key: 'admin.questionCreated' });
    }
    setModalOpen(false);
    await loadQuestions();
  };

  const handleExport = async () => {
    const full = await exportQuestionsAdmin();
    const blob = new Blob([JSON.stringify(full, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zakovat-questions-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !profile) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed)) {
        throw new AppError('errors.invalidJsonArray', 'Expected JSON array of questions.');
      }
      const count = await importQuestionsAdmin(profile.uid, parsed);
      setNotice({ key: 'admin.importedCount', params: { count } });
      await loadQuestions();
    } catch (err) {
      if (err instanceof AppError) {
        setNotice({ text: formatError(err, 'errors.invalidJsonFile') });
      } else {
        setNotice({ key: 'errors.invalidJsonFile' });
      }
    }
  };

  const filtered = questions.filter(
    (q) => statusFilter === 'all' || q.status === statusFilter
  );

  return (
    <AppLayout title={t('admin.questionsTitle')}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/admin"
              className="px-4 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] hover:border-[#4F46E5] dark:hover:border-[#818CF8] text-[#172033] dark:text-[#F8FAFC] text-xs font-semibold transition-colors"
            >
              {t('admin.navOverview')}
            </Link>
            <Link
              to="/admin/questions"
              className="px-4 py-2 rounded-xl bg-[#4F46E5] dark:bg-[#818CF8] text-white dark:text-[#0B1020] font-semibold text-xs shadow-xs"
            >
              {t('admin.navQuestionsShort')}
            </Link>
            <Link
              to="/admin/users"
              className="px-4 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] hover:border-[#4F46E5] dark:hover:border-[#818CF8] text-[#172033] dark:text-[#F8FAFC] text-xs font-semibold transition-colors"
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

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] hover:border-[#4F46E5] dark:hover:border-[#818CF8] text-[#172033] dark:text-[#F8FAFC] text-xs font-semibold cursor-pointer transition-colors">
              <FiUpload className="w-3.5 h-3.5 text-[#4F46E5] dark:text-[#818CF8]" />
              {t('admin.importJson')}
              <input type="file" accept="application/json" onChange={handleImport} className="hidden" />
            </label>
            <button
              type="button"
              onClick={() => void handleExport()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] hover:border-[#4F46E5] dark:hover:border-[#818CF8] text-[#172033] dark:text-[#F8FAFC] text-xs font-semibold cursor-pointer transition-colors"
            >
              <FiDownload className="w-3.5 h-3.5 text-[#4F46E5] dark:text-[#818CF8]" />
              {t('admin.exportJson')}
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] text-xs font-semibold cursor-pointer transition-colors shadow-xs"
            >
              <FiPlus className="w-3.5 h-3.5" />
              {t('admin.addQuestion')}
            </button>
          </div>
        </div>

        {notice && (
          <div className="rounded-xl border border-[#0EA5E9]/30 bg-[#0EA5E9]/10 px-4 py-2.5 text-xs font-medium text-[#0284C7] dark:text-[#38BDF8]">
            {notice.key ? t(notice.key, notice.params) : notice.text}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'pending', 'approved', 'rejected'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                statusFilter === st
                  ? 'bg-[#4F46E5] dark:bg-[#818CF8] text-white dark:text-[#0B1020]'
                  : 'text-[#64748B] dark:text-[#94A3B8] hover:bg-[#FFFFFF] dark:hover:bg-[#172033] hover:text-[#172033] dark:hover:text-[#F8FAFC]'
              }`}
            >
              {tStatus('question', st)}
            </button>
          ))}
        </div>

        <div className="zk-card divide-y divide-[#E2E8F0] dark:divide-[#263449]">
          {loading ? (
            <div className="p-8 text-center text-sm text-[#64748B] dark:text-[#94A3B8]">
              {t('admin.loadingQuestions')}
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#64748B] dark:text-[#94A3B8]">
              {t('admin.noQuestionsInView')}
            </div>
          ) : (
            filtered.map((q) => (
              <div key={q.questionId} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="text-xs font-mono text-[#64748B] dark:text-[#94A3B8]">
                    {tCategory(q.category)} · {tDifficulty(q.difficulty)} ·{' '}
                    <span
                      className={`font-semibold ${
                        q.status === 'approved'
                          ? 'text-[#16A34A] dark:text-emerald-400'
                          : q.status === 'pending'
                          ? 'text-[#D97706] dark:text-amber-400'
                          : 'text-[#DC2626] dark:text-rose-400'
                      }`}
                    >
                      {tStatus('question', q.status).toUpperCase()}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-[#172033] dark:text-[#F8FAFC] line-clamp-2">
                    {getLocalizedQuestionText(q, language)}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {q.status !== 'approved' && (
                    <button
                      type="button"
                      onClick={() => {
                        void approveOrRejectQuestion(q.questionId, true).then(loadQuestions);
                      }}
                      className="p-2 rounded-lg bg-[#16A34A]/10 dark:bg-emerald-500/15 text-[#16A34A] dark:text-emerald-400 hover:bg-[#16A34A]/20 cursor-pointer transition-colors"
                      title={t('common.approve')}
                    >
                      <FiCheck className="w-4 h-4" />
                    </button>
                  )}
                  {q.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => {
                        void approveOrRejectQuestion(q.questionId, false).then(loadQuestions);
                      }}
                      className="p-2 rounded-lg bg-[#DC2626]/10 dark:bg-rose-500/15 text-[#DC2626] dark:text-rose-400 hover:bg-[#DC2626]/20 cursor-pointer transition-colors"
                      title={t('common.reject')}
                    >
                      <FiX className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void openEditModal(q)}
                    className="p-2 rounded-lg border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] hover:border-[#4F46E5] dark:hover:border-[#818CF8] text-[#172033] dark:text-[#F8FAFC] cursor-pointer transition-colors"
                    title={t('common.edit')}
                  >
                    <FiEdit2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void deleteQuestionAdmin(q.questionId).then(loadQuestions);
                    }}
                    className="p-2 rounded-lg border border-[#DC2626]/30 dark:border-rose-500/30 text-[#DC2626] dark:text-rose-400 hover:bg-[#DC2626]/10 dark:hover:bg-rose-500/10 cursor-pointer transition-colors"
                    title={t('common.delete')}
                  >
                    <FiTrash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-[#0B1020]/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSave}
            className="max-w-lg w-full zk-card p-6 space-y-4 my-auto"
          >
            <h3 className="font-display font-bold text-lg text-[#172033] dark:text-[#F8FAFC]">
              {editingId ? t('admin.editQuestion') : t('admin.addQuestion')}
            </h3>

            <textarea
              required
              minLength={10}
              rows={3}
              value={qText}
              onChange={(e) => setQText(e.target.value)}
              placeholder={t('admin.questionPromptPlaceholder')}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-sm text-[#172033] dark:text-[#F8FAFC] placeholder-[#94A3B8] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8]"
            />

            <div className="grid grid-cols-2 gap-3">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-xs text-[#172033] dark:text-[#F8FAFC]"
              >
                {QUESTION_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {tCategory(c)}
                  </option>
                ))}
              </select>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as Difficulty)}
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
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder={t('admin.canonicalAnswerPlaceholder')}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-sm text-[#172033] dark:text-[#F8FAFC] placeholder-[#94A3B8] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8]"
            />
            <input
              type="text"
              value={accepted}
              onChange={(e) => setAccepted(e.target.value)}
              placeholder={t('admin.acceptedVariantsPlaceholder')}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-sm text-[#172033] dark:text-[#F8FAFC] placeholder-[#94A3B8] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8]"
            />
            <textarea
              rows={2}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              placeholder={t('admin.explanationPlaceholder')}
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

            <label className="flex items-center gap-2 text-xs text-[#172033] dark:text-[#F8FAFC]">
              <input
                type="checkbox"
                checked={isApproved}
                onChange={(e) => setIsApproved(e.target.checked)}
                className="accent-[#4F46E5] dark:accent-[#818CF8]"
              />
              {t('admin.approvedCheckbox')}
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-lg text-xs font-medium text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC] cursor-pointer"
              >
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] font-semibold text-xs cursor-pointer transition-colors"
              >
                {t('admin.saveQuestion')}
              </button>
            </div>
          </form>
        </div>
      )}
    </AppLayout>
  );
}

import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppLayout } from '../../components/layout/AppLayout';
import { useAuth } from '../../context/AuthContext';
import { GAME_FORMATS, QUESTION_CATEGORIES } from '../../constants';
import { createRoom } from '../../services/roomService';
import { GameFormat, GameMode, RoomDifficulty } from '../../types';
import { useTranslation } from '../../hooks/useTranslation';

export function CreateRoomPage() {
  const { profile } = useAuth();
  const { t, formatError, tCategory, tDifficulty } = useTranslation();
  const navigate = useNavigate();

  const [name, setName] = useState(() =>
    profile
      ? t('createRoom.defaultName', { username: profile.username })
      : t('createRoom.fallbackName')
  );
  const [mode, setMode] = useState<GameMode>('team');
  const [format, setFormat] = useState<GameFormat>('2x2');
  const [isPrivate, setIsPrivate] = useState(false);
  const [category, setCategory] = useState('Mixed');
  const [difficulty, setDifficulty] = useState<RoomDifficulty>('mixed');
  const [questionCount, setQuestionCount] = useState(5);
  const [questionDurationSec, setQuestionDurationSec] = useState(30);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setError('');
    setSubmitting(true);
    try {
      const room = await createRoom({
        hostProfile: profile,
        name: name.trim() || t('createRoom.fallbackName'),
        mode,
        format: mode === 'ranked_1v1' ? '1x1' : format,
        isPrivate,
        category,
        difficulty,
        questionCount,
        questionDurationSec,
      });
      navigate(`/lobby/${room.roomId}`);
    } catch (err) {
      setError(formatError(err, 'errors.createRoomFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppLayout title={t('createRoom.title')}>
      <div className="max-w-3xl mx-auto">
        <form
          onSubmit={handleSubmit}
          className="zk-card p-6 sm:p-8 space-y-6"
        >
          <div className="space-y-1">
            <h2 className="font-display font-bold text-xl text-[#172033] dark:text-[#F8FAFC]">
              {t('createRoom.heading')}
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              {t('createRoom.subtitle')}
            </p>
          </div>

          {error && (
            <div className="rounded-xl border border-[#DC2626]/30 dark:border-rose-500/30 bg-[#DC2626]/8 dark:bg-rose-500/10 px-4 py-3 text-xs font-medium text-[#DC2626] dark:text-rose-300">
              {error}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="room-name" className="text-xs font-medium text-[#172033] dark:text-[#F8FAFC]">
                {t('createRoom.roomName')}
              </label>
              <input
                id="room-name"
                type="text"
                required
                minLength={2}
                maxLength={64}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-sm text-[#172033] dark:text-[#F8FAFC] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8] transition-colors"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#172033] dark:text-[#F8FAFC]">
                {t('createRoom.gameMode')}
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMode('team')}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                    mode === 'team'
                      ? 'border-[#4F46E5] dark:border-[#818CF8] bg-[#4F46E5]/10 dark:bg-[#818CF8]/15 text-[#4F46E5] dark:text-[#818CF8]'
                      : 'border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC]'
                  }`}
                >
                  {t('createRoom.modeTeam')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('ranked_1v1');
                    setFormat('1x1');
                  }}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                    mode === 'ranked_1v1'
                      ? 'border-[#4F46E5] dark:border-[#818CF8] bg-[#4F46E5]/10 dark:bg-[#818CF8]/15 text-[#4F46E5] dark:text-[#818CF8]'
                      : 'border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC]'
                  }`}
                >
                  {t('createRoom.modeRanked')}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#172033] dark:text-[#F8FAFC]">
                {t('createRoom.visibility')}
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setIsPrivate(false)}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                    !isPrivate
                      ? 'border-[#16A34A] dark:border-emerald-500 bg-[#16A34A]/10 dark:bg-emerald-500/15 text-[#16A34A] dark:text-emerald-400'
                      : 'border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC]'
                  }`}
                >
                  {t('createRoom.publicLobby')}
                </button>
                <button
                  type="button"
                  onClick={() => setIsPrivate(true)}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                    isPrivate
                      ? 'border-[#D97706] dark:border-amber-500 bg-[#D97706]/10 dark:bg-amber-500/15 text-[#D97706] dark:text-amber-400'
                      : 'border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC]'
                  }`}
                >
                  {t('createRoom.privateLobby')}
                </button>
              </div>
            </div>
          </div>

          {mode === 'team' && (
            <div className="space-y-2">
              <label className="text-xs font-medium text-[#172033] dark:text-[#F8FAFC]">
                {t('createRoom.teamFormat')}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {GAME_FORMATS.map((f) => (
                  <button
                    key={f.value}
                    type="button"
                    onClick={() => setFormat(f.value)}
                    className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                      format === f.value
                        ? 'border-[#4F46E5] dark:border-[#818CF8] bg-[#4F46E5]/10 dark:bg-[#818CF8]/15'
                        : 'border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] hover:border-[#4F46E5]/50 dark:hover:border-[#818CF8]/50'
                    }`}
                  >
                    <div className="font-mono font-bold text-sm text-[#172033] dark:text-[#F8FAFC]">
                      {f.value}
                    </div>
                    <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      {t('common.playersCount', { count: f.maxPlayers })}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="room-cat" className="text-xs font-medium text-[#172033] dark:text-[#F8FAFC]">
                {t('createRoom.category')}
              </label>
              <select
                id="room-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-sm text-[#172033] dark:text-[#F8FAFC] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8]"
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
              <label htmlFor="room-diff" className="text-xs font-medium text-[#172033] dark:text-[#F8FAFC]">
                {t('createRoom.difficulty')}
              </label>
              <select
                id="room-diff"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as RoomDifficulty)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-sm text-[#172033] dark:text-[#F8FAFC] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8]"
              >
                <option value="mixed">{tDifficulty('mixed')}</option>
                <option value="easy">{tDifficulty('easy')}</option>
                <option value="medium">{tDifficulty('medium')}</option>
                <option value="hard">{tDifficulty('hard')}</option>
                <option value="expert">{tDifficulty('expert')}</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="room-qcount" className="text-xs font-medium text-[#172033] dark:text-[#F8FAFC]">
                {t('createRoom.questionsLabel', { count: questionCount })}
              </label>
              <select
                id="room-qcount"
                value={questionCount}
                onChange={(e) => setQuestionCount(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-sm text-[#172033] dark:text-[#F8FAFC] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8]"
              >
                {[3, 5, 8, 10, 12, 15].map((n) => (
                  <option key={n} value={n}>
                    {t('common.roundsLabel', { count: n })}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="room-dur" className="text-xs font-medium text-[#172033] dark:text-[#F8FAFC]">
                {t('createRoom.timerPerRound')}
              </label>
              <select
                id="room-dur"
                value={questionDurationSec}
                onChange={(e) => setQuestionDurationSec(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-sm text-[#172033] dark:text-[#F8FAFC] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8]"
              >
                {[15, 20, 30, 45, 60, 90].map((sec) => (
                  <option key={sec} value={sec}>
                    {t('common.secondsLabel', { sec })}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/play')}
              className="px-5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] text-xs font-semibold text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC] cursor-pointer transition-colors"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] font-semibold text-sm transition-colors cursor-pointer disabled:opacity-60 shadow-xs"
            >
              {submitting ? t('createRoom.creating') : t('createRoom.submitBtn')}
            </button>
          </div>
        </form>
      </div>
    </AppLayout>
  );
}

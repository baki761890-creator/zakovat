import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiArrowRight, FiHash } from 'react-icons/fi';
import { AppLayout } from '../../components/layout/AppLayout';
import { useAuth } from '../../context/AuthContext';
import { joinRoomByCode } from '../../services/roomService';
import { useTranslation } from '../../hooks/useTranslation';

export function JoinRoomPage() {
  const { profile } = useAuth();
  const { t, formatError } = useTranslation();
  const navigate = useNavigate();

  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setError('');
    setLoading(true);
    try {
      const room = await joinRoomByCode(code, profile);
      navigate(`/lobby/${room.roomId}`);
    } catch (err) {
      setError(formatError(err, 'errors.joinRoomFailed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppLayout title={t('joinRoom.title')}>
      <div className="max-w-md mx-auto pt-6">
        <form
          onSubmit={handleJoin}
          className="zk-card p-8 space-y-6"
        >
          <div className="space-y-1.5 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#4F46E5]/10 dark:bg-[#818CF8]/15 border border-[#4F46E5]/25 dark:border-[#818CF8]/30 flex items-center justify-center mx-auto text-[#4F46E5] dark:text-[#818CF8] mb-3">
              <FiHash className="w-6 h-6" />
            </div>
            <h2 className="font-display font-bold text-xl text-[#172033] dark:text-[#F8FAFC]">
              {t('joinRoom.heading')}
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              {t('joinRoom.subtitle')}
            </p>
          </div>

          {error && (
            <div className="rounded-xl border border-[#DC2626]/30 dark:border-rose-500/30 bg-[#DC2626]/8 dark:bg-rose-500/10 px-4 py-3 text-xs font-medium text-[#DC2626] dark:text-rose-300">
              {error}
            </div>
          )}

          <input
            type="text"
            required
            maxLength={8}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            placeholder="AB12CD"
            className="w-full text-center font-mono text-2xl font-bold tracking-[0.25em] py-3.5 px-4 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-[#172033] dark:text-[#F8FAFC] placeholder-[#94A3B8] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8] transition-colors"
          />

          <button
            type="submit"
            disabled={loading || code.length < 6}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] font-semibold text-sm transition-colors cursor-pointer disabled:opacity-50 shadow-xs"
          >
            <span>{loading ? t('joinRoom.connecting') : t('joinRoom.enterLobby')}</span>
            <FiArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </AppLayout>
  );
}

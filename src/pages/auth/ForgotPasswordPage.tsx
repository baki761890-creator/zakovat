import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FiArrowLeft, FiCheckCircle, FiLock, FiMail } from 'react-icons/fi';
import { confirmResetPassword, sendForgotPasswordEmail } from '../../services/authService';
import { useTranslation } from '../../hooks/useTranslation';
import { LanguageSwitcher } from '../../components/common/LanguageSwitcher';
import { ThemeSwitcher } from '../../components/common/ThemeSwitcher';

export function ForgotPasswordPage() {
  const [searchParams] = useSearchParams();
  const oobCode = searchParams.get('oobCode');
  const { t, formatError } = useTranslation();

  const [email, setEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [sent, setSent] = useState(false);
  const [resetDone, setResetDone] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await sendForgotPasswordEmail(email);
      setSent(true);
    } catch (err) {
      setError(formatError(err, 'errors.resetEmailFailed'));
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!oobCode) return;
    setError('');
    if (newPassword.length < 6) {
      setError(t('errors.passwordTooShort'));
      return;
    }
    setLoading(true);
    try {
      await confirmResetPassword(oobCode, newPassword);
      setResetDone(true);
    } catch (err) {
      setError(formatError(err, 'errors.resetConfirmFailed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FB] dark:bg-[#0B1020] text-[#172033] dark:text-[#F8FAFC] flex items-center justify-center p-6">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center justify-between gap-3">
          <Link
            to="/login"
            className="inline-flex items-center gap-2 text-xs font-medium text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC] transition-colors"
          >
            <FiArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>{t('auth.backToSignIn')}</span>
          </Link>
          <div className="flex items-center gap-2 shrink-0">
            <ThemeSwitcher variant="compact" />
            <LanguageSwitcher variant="compact" />
          </div>
        </div>

        <div className="rounded-2xl zk-card p-8 space-y-6">
          {oobCode ? (
            <>
              <div className="space-y-1.5">
                <h1 className="font-display font-bold text-2xl text-[#172033] dark:text-[#F8FAFC]">
                  {t('auth.setNewPasswordTitle')}
                </h1>
                <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
                  {t('auth.setNewPasswordSubtitle')}
                </p>
              </div>

              {error && (
                <div className="rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/10 px-4 py-3 text-xs font-medium text-[#DC2626] dark:text-[#FCA5A5]">
                  {error}
                </div>
              )}

              {resetDone ? (
                <div className="space-y-4">
                  <div className="rounded-xl border border-[#16A34A]/30 bg-[#16A34A]/10 p-4 flex items-center gap-3 text-xs font-medium text-[#16A34A] dark:text-[#86EFAC]">
                    <FiCheckCircle className="w-5 h-5 shrink-0" />
                    <span>{t('auth.passwordUpdatedMsg')}</span>
                  </div>
                  <Link
                    to="/login"
                    className="block w-full text-center py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] font-semibold text-sm transition-colors"
                  >
                    {t('auth.goToSignIn')}
                  </Link>
                </div>
              ) : (
                <form onSubmit={handleConfirmReset} className="space-y-4">
                  <div className="space-y-1.5">
                    <label htmlFor="new-pw" className="text-xs font-semibold text-[#172033] dark:text-[#E2E8F0]">
                      {t('auth.newPasswordLabel')}
                    </label>
                    <div className="relative">
                      <FiLock className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="new-pw"
                        type="password"
                        required
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder={t('auth.minCharsPlaceholder')}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-sm text-[#172033] dark:text-[#F8FAFC] placeholder-[#94A3B8] dark:placeholder-[#64748B] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8]"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] font-semibold text-sm transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {loading ? t('auth.updating') : t('auth.updatePassword')}
                  </button>
                </form>
              )}
            </>
          ) : (
            <>
              <div className="space-y-1.5">
                <h1 className="font-display font-bold text-2xl text-[#172033] dark:text-[#F8FAFC]">
                  {t('auth.resetPasswordTitle')}
                </h1>
                <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
                  {t('auth.resetPasswordSubtitle')}
                </p>
              </div>

              {error && (
                <div className="rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/10 px-4 py-3 text-xs font-medium text-[#DC2626] dark:text-[#FCA5A5]">
                  {error}
                </div>
              )}

              {sent ? (
                <div className="rounded-xl border border-[#16A34A]/30 bg-[#16A34A]/10 p-4 flex items-center gap-3 text-xs font-medium text-[#16A34A] dark:text-[#86EFAC]">
                  <FiCheckCircle className="w-5 h-5 shrink-0" />
                  <span>{t('auth.resetSentMsg', { email })}</span>
                </div>
              ) : (
                <form onSubmit={handleRequestReset} className="space-y-4">
                  <div className="space-y-1.5">
                    <label htmlFor="reset-email" className="text-xs font-semibold text-[#172033] dark:text-[#E2E8F0]">
                      {t('auth.emailLabel')}
                    </label>
                    <div className="relative">
                      <FiMail className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="reset-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder={t('auth.emailPlaceholder')}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-sm text-[#172033] dark:text-[#F8FAFC] placeholder-[#94A3B8] dark:placeholder-[#64748B] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8]"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] font-semibold text-sm transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {loading ? t('auth.sending') : t('auth.sendResetLink')}
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

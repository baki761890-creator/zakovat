import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FcGoogle } from 'react-icons/fc';
import { FiArrowLeft, FiCheckCircle, FiLock, FiMail, FiUser, FiXCircle } from 'react-icons/fi';
import {
  checkUsernameAvailable,
  consumeGoogleRedirectResult,
  loginWithGoogle,
  registerWithEmail,
  validateUsernameFormat,
} from '../../services/authService';
import { useTranslation } from '../../hooks/useTranslation';
import { LanguageSwitcher } from '../../components/common/LanguageSwitcher';
import { ThemeSwitcher } from '../../components/common/ThemeSwitcher';

export function RegisterPage() {
  const navigate = useNavigate();
  const { t, formatError } = useTranslation();

  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'available' | 'taken' | 'invalid'>('idle');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    void consumeGoogleRedirectResult()
      .then((redirectPath) => {
        if (active && redirectPath) navigate(redirectPath, { replace: true });
      })
      .catch((err) => {
        if (active) setError(formatError(err, 'errors.googleSignInFailed'));
      });
    return () => {
      active = false;
    };
  }, [formatError, navigate]);

  useEffect(() => {
    const trimmed = username.trim();
    if (!trimmed) {
      setUsernameStatus('idle');
      return;
    }
    if (validateUsernameFormat(trimmed)) {
      setUsernameStatus('invalid');
      return;
    }

    setUsernameStatus('checking');
    const timer = setTimeout(() => {
      void checkUsernameAvailable(trimmed)
        .then((ok) => setUsernameStatus(ok ? 'available' : 'taken'))
        .catch(() => setUsernameStatus('idle'));
    }, 350);

    return () => clearTimeout(timer);
  }, [username]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const formatErr = validateUsernameFormat(username.trim());
    if (formatErr) {
      setError(t(formatErr));
      return;
    }
    if (usernameStatus === 'taken') {
      setError(t('errors.usernameTaken'));
      return;
    }
    if (password.length < 6) {
      setError(t('errors.passwordTooShort'));
      return;
    }
    if (password !== confirmPassword) {
      setError(t('errors.passwordsMismatch'));
      return;
    }

    setLoading(true);
    try {
      await registerWithEmail({
        email,
        password,
        username: username.trim(),
        displayName: displayName.trim() || username.trim(),
      });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(formatError(err, 'errors.registrationFailed'));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setLoading(true);
    try {
      const profile = await loginWithGoogle('/dashboard');
      if (profile) navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(formatError(err, 'errors.googleSignInFailed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FB] dark:bg-[#0B1020] text-[#172033] dark:text-[#F8FAFC] flex items-center justify-center p-6">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-xs font-medium text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC] transition-colors"
          >
            <FiArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>{t('auth.backToHome')}</span>
          </Link>
          <div className="flex items-center gap-2 shrink-0">
            <ThemeSwitcher variant="compact" />
            <LanguageSwitcher variant="compact" />
          </div>
        </div>

        <div className="rounded-2xl zk-card p-8 space-y-6">
          <div className="space-y-1.5">
            <h1 className="font-display font-bold text-2xl text-[#172033] dark:text-[#F8FAFC]">
              {t('auth.registerTitle')}
            </h1>
            <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
              {t('auth.registerSubtitle')}
            </p>
          </div>

          {error && (
            <div className="rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/10 px-4 py-3 text-xs font-medium text-[#DC2626] dark:text-[#FCA5A5]">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={() => void handleGoogle()}
            className="w-full flex items-center justify-center gap-3 py-2.5 px-4 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] hover:border-[#4F46E5]/50 dark:hover:border-[#818CF8]/60 text-sm font-medium text-[#172033] dark:text-[#F8FAFC] transition-colors cursor-pointer disabled:opacity-60"
          >
            <FcGoogle className="w-5 h-5" />
            <span>{t('auth.signUpGoogle')}</span>
          </button>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-[#E2E8F0] dark:border-[#263449]" />
            <span className="shrink mx-3 text-xs text-[#64748B] dark:text-[#94A3B8]">{t('auth.orManual')}</span>
            <div className="flex-grow border-t border-[#E2E8F0] dark:border-[#263449]" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="reg-username" className="text-xs font-semibold text-[#172033] dark:text-[#E2E8F0]">
                  {t('auth.usernameLabel')}
                </label>
                {usernameStatus === 'available' && (
                  <span className="text-[11px] font-medium text-[#16A34A] dark:text-[#4ADE80] inline-flex items-center gap-1">
                    <FiCheckCircle className="w-3 h-3" /> {t('auth.usernameAvailable')}
                  </span>
                )}
                {usernameStatus === 'taken' && (
                  <span className="text-[11px] font-medium text-[#DC2626] dark:text-[#FCA5A5] inline-flex items-center gap-1">
                    <FiXCircle className="w-3 h-3" /> {t('auth.usernameTaken')}
                  </span>
                )}
                {usernameStatus === 'invalid' && (
                  <span className="text-[11px] font-medium text-[#D97706] dark:text-[#FBBF24]">{t('auth.usernameHint')}</span>
                )}
              </div>
              <div className="relative">
                <FiUser className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="reg-username"
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={t('auth.usernamePlaceholder')}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-sm text-[#172033] dark:text-[#F8FAFC] placeholder-[#94A3B8] dark:placeholder-[#64748B] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="reg-display" className="text-xs font-semibold text-[#172033] dark:text-[#E2E8F0]">
                {t('auth.displayNameLabel')}
              </label>
              <input
                id="reg-display"
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={t('auth.displayNamePlaceholder')}
                className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-sm text-[#172033] dark:text-[#F8FAFC] placeholder-[#94A3B8] dark:placeholder-[#64748B] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="reg-email" className="text-xs font-semibold text-[#172033] dark:text-[#E2E8F0]">
                {t('auth.emailLabel')}
              </label>
              <div className="relative">
                <FiMail className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="reg-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t('auth.emailPlaceholder')}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-sm text-[#172033] dark:text-[#F8FAFC] placeholder-[#94A3B8] dark:placeholder-[#64748B] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="reg-password" className="text-xs font-semibold text-[#172033] dark:text-[#E2E8F0]">
                  {t('auth.passwordLabel')}
                </label>
                <div className="relative">
                  <FiLock className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="reg-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-sm text-[#172033] dark:text-[#F8FAFC] placeholder-[#94A3B8] dark:placeholder-[#64748B] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-confirm" className="text-xs font-semibold text-[#172033] dark:text-[#E2E8F0]">
                  {t('auth.confirmPasswordLabel')}
                </label>
                <input
                  id="reg-confirm"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-sm text-[#172033] dark:text-[#F8FAFC] placeholder-[#94A3B8] dark:placeholder-[#64748B] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || usernameStatus === 'taken'}
              className="w-full py-2.5 px-4 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] font-semibold text-sm shadow-xs transition-colors cursor-pointer disabled:opacity-60"
            >
              {loading ? t('auth.creatingAccount') : t('auth.createAccountBtn')}
            </button>
          </form>

          <p className="text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
            {t('auth.alreadyRegistered')}{' '}
            <Link to="/login" className="text-[#4F46E5] dark:text-[#818CF8] hover:underline font-semibold">
              {t('auth.signInLink')}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

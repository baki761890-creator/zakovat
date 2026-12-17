import React, { useEffect, useRef, useState } from 'react';
import { AppLayout } from '../../components/layout/AppLayout';
import { LanguageSwitcher } from '../../components/common/LanguageSwitcher';
import { ThemeSwitcher } from '../../components/common/ThemeSwitcher';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useTranslation } from '../../hooks/useTranslation';
import {
  changeAccountPassword,
  updatePrivatePreferences,
} from '../../services/authService';

export function SettingsPage() {
  const { firebaseUser, profile, privateAccount, refreshPrivateAccount } = useAuth();
  const { theme } = useTheme();
  const { language, t, formatError } = useTranslation();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [savingPw, setSavingPw] = useState(false);
  const [langSaved, setLangSaved] = useState(false);
  const [themeSaved, setThemeSaved] = useState(false);

  const prevLangRef = useRef(language);
  useEffect(() => {
    if (prevLangRef.current !== language) {
      prevLangRef.current = language;
      setLangSaved(true);
      const timer = window.setTimeout(() => setLangSaved(false), 2200);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [language]);

  const prevThemeRef = useRef(theme);
  useEffect(() => {
    if (prevThemeRef.current !== theme) {
      prevThemeRef.current = theme;
      setThemeSaved(true);
      const timer = window.setTimeout(() => setThemeSaved(false), 2200);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [theme]);

  const isEmailProvider = firebaseUser?.providerData.some(
    (p) => p.providerId === 'password'
  );

  const handleToggleSound = async () => {
    if (!profile || !privateAccount) return;
    await updatePrivatePreferences(profile.uid, privateAccount, {
      soundEnabled: !privateAccount.soundEnabled,
    });
    await refreshPrivateAccount();
  };

  const handleToggleNotifications = async () => {
    if (!profile || !privateAccount) return;
    await updatePrivatePreferences(profile.uid, privateAccount, {
      notificationsEnabled: !privateAccount.notificationsEnabled,
    });
    await refreshPrivateAccount();
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setStatus('');
    if (newPassword.length < 6) {
      setError(t('errors.passwordTooShort'));
      return;
    }
    setSavingPw(true);
    try {
      await changeAccountPassword(currentPassword, newPassword);
      setStatus(t('settings.passwordUpdated'));
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      setError(formatError(err, 'errors.passwordChangeFailed'));
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <AppLayout title={t('settings.title')}>
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Language Preferences */}
        <section className="rounded-2xl zk-card p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display font-semibold text-lg text-[#172033] dark:text-[#F8FAFC]">
                {t('settings.languageSection')}
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
                {t('settings.languageDesc')}
              </p>
            </div>
            {langSaved && (
              <span className="text-xs font-medium text-[#16A34A] dark:text-[#4ADE80] shrink-0">
                {t('settings.languageSaved')}
              </span>
            )}
          </div>

          <LanguageSwitcher variant="cards" />
        </section>

        {/* Appearance & Audio */}
        <section className="rounded-2xl zk-card p-6 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display font-semibold text-lg text-[#172033] dark:text-[#F8FAFC]">
                {t('settings.appearanceAudio')}
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
                {t('settings.colorThemeDesc')}
              </p>
            </div>
            {themeSaved && (
              <span className="text-xs font-medium text-[#16A34A] dark:text-[#4ADE80] shrink-0">
                {t('settings.themeSaved')}
              </span>
            )}
          </div>

          <ThemeSwitcher variant="cards" />

          <div className="flex items-center justify-between gap-4 pt-4 border-t border-[#E2E8F0] dark:border-[#263449]">
            <div>
              <div className="text-sm font-medium text-[#172033] dark:text-[#F8FAFC]">
                {t('settings.soundEffects')}
              </div>
              <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                {t('settings.soundEffectsDesc')}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleToggleSound()}
              className={`px-4 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                privateAccount?.soundEnabled !== false
                  ? 'bg-[#16A34A]/12 text-[#16A34A] dark:text-[#4ADE80] border border-[#16A34A]/30'
                  : 'bg-[#EEF2F9] dark:bg-[#111827] text-[#64748B] dark:text-[#94A3B8] border border-[#E2E8F0] dark:border-[#263449]'
              }`}
            >
              {privateAccount?.soundEnabled !== false ? t('common.enabled') : t('common.muted')}
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 pt-4 border-t border-[#E2E8F0] dark:border-[#263449]">
            <div>
              <div className="text-sm font-medium text-[#172033] dark:text-[#F8FAFC]">
                {t('settings.inAppNotifs')}
              </div>
              <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                {t('settings.inAppNotifsDesc')}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleToggleNotifications()}
              className={`px-4 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                privateAccount?.notificationsEnabled !== false
                  ? 'bg-[#16A34A]/12 text-[#16A34A] dark:text-[#4ADE80] border border-[#16A34A]/30'
                  : 'bg-[#EEF2F9] dark:bg-[#111827] text-[#64748B] dark:text-[#94A3B8] border border-[#E2E8F0] dark:border-[#263449]'
              }`}
            >
              {privateAccount?.notificationsEnabled !== false
                ? t('common.enabled')
                : t('common.disabled')}
            </button>
          </div>
        </section>

        <section className="rounded-2xl zk-card p-6 space-y-4">
          <h2 className="font-display font-semibold text-lg text-[#172033] dark:text-[#F8FAFC]">
            {t('settings.securityAccount')}
          </h2>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] font-mono">
            {t('settings.signedInAs', {
              account: firebaseUser?.email || t('settings.googleAccount'),
            })}
          </p>

          {isEmailProvider ? (
            <form onSubmit={handlePasswordChange} className="space-y-4 pt-2">
              {error && (
                <div className="rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/10 px-4 py-2.5 text-xs font-medium text-[#DC2626] dark:text-[#FCA5A5]">
                  {error}
                </div>
              )}
              {status && (
                <div className="rounded-xl border border-[#16A34A]/30 bg-[#16A34A]/10 px-4 py-2.5 text-xs font-medium text-[#16A34A] dark:text-[#86EFAC]">
                  {status}
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder={t('settings.currentPassword')}
                  className="px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-sm text-[#172033] dark:text-[#F8FAFC] placeholder-[#94A3B8] dark:placeholder-[#64748B] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8]"
                />
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder={t('settings.newPassword')}
                  className="px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-sm text-[#172033] dark:text-[#F8FAFC] placeholder-[#94A3B8] dark:placeholder-[#64748B] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8]"
                />
              </div>

              <button
                type="submit"
                disabled={savingPw}
                className="px-5 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] font-semibold text-xs cursor-pointer"
              >
                {savingPw ? t('auth.updating') : t('settings.updatePassword')}
              </button>
            </form>
          ) : (
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">{t('settings.googleManaged')}</p>
          )}
        </section>
      </div>
    </AppLayout>
  );
}

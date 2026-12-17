import { FiDatabase, FiKey, FiShield } from 'react-icons/fi';
import { useTranslation } from '../../hooks/useTranslation';
import { LanguageSwitcher } from './LanguageSwitcher';
import { ThemeSwitcher } from './ThemeSwitcher';

export function FirebaseSetupScreen() {
  const { t } = useTranslation();

  return (
    <div className="min-h-screen bg-[#F5F7FB] dark:bg-[#0B1020] text-[#172033] dark:text-[#F8FAFC] flex items-center justify-center p-6">
      <div className="max-w-2xl w-full rounded-2xl zk-card p-8 space-y-6">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="space-y-2">
            <p className="text-xs font-mono uppercase tracking-wider text-[#4F46E5] dark:text-[#818CF8]">
              {t('system.setupKicker')}
            </p>
            <h1 className="text-2xl font-display font-bold text-[#172033] dark:text-[#F8FAFC]">
              {t('system.setupTitle')}
            </h1>
            <p className="text-sm text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
              {t('system.setupDesc')}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <ThemeSwitcher variant="compact" />
            <LanguageSwitcher variant="compact" />
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-4 text-sm">
          <div className="rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] p-4 space-y-2">
            <FiKey className="w-5 h-5 text-[#4F46E5] dark:text-[#818CF8]" />
            <div className="font-semibold text-[#172033] dark:text-[#F8FAFC]">{t('system.setupStep1Title')}</div>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              {t('system.setupStep1Desc')}
            </p>
          </div>
          <div className="rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] p-4 space-y-2">
            <FiDatabase className="w-5 h-5 text-[#16A34A] dark:text-[#4ADE80]" />
            <div className="font-semibold text-[#172033] dark:text-[#F8FAFC]">{t('system.setupStep2Title')}</div>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              {t('system.setupStep2Desc')}
            </p>
          </div>
          <div className="rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] p-4 space-y-2">
            <FiShield className="w-5 h-5 text-[#0EA5E9] dark:text-[#A78BFA]" />
            <div className="font-semibold text-[#172033] dark:text-[#F8FAFC]">{t('system.setupStep3Title')}</div>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              {t('system.setupStep3Desc')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

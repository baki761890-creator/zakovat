import { Link } from 'react-router-dom';
import { FiArrowLeft } from 'react-icons/fi';
import { useTranslation } from '../hooks/useTranslation';
import { LanguageSwitcher } from '../components/common/LanguageSwitcher';
import { ThemeSwitcher } from '../components/common/ThemeSwitcher';

export function NotFoundPage() {
  const { t } = useTranslation();

  return (
    <div className="min-h-screen bg-[#F5F7FB] dark:bg-[#0B1020] text-[#172033] dark:text-[#F8FAFC] flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-2xl zk-card p-8 text-center space-y-5">
        <div className="flex items-center justify-center gap-2">
          <ThemeSwitcher variant="compact" />
          <LanguageSwitcher variant="compact" />
        </div>
        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#4F46E5] dark:text-[#818CF8]">
          {t('system.notFoundCode')}
        </p>
        <h1 className="font-display font-bold text-4xl text-[#172033] dark:text-[#F8FAFC]">
          {t('system.notFoundTitle')}
        </h1>
        <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
          {t('system.notFoundDesc')}
        </p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] font-semibold text-sm transition-colors"
        >
          <FiArrowLeft className="w-4 h-4" />
          {t('system.returnHome')}
        </Link>
      </div>
    </div>
  );
}

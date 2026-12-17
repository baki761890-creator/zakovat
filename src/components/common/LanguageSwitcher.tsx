import { FiGlobe } from 'react-icons/fi';
import { SUPPORTED_LANGUAGES, useTranslation } from '../../context/LanguageContext';
import { AppLanguage } from '../../types';

const SHORT_LABELS: Record<AppLanguage, string> = {
  uz: 'UZ',
  ru: 'RU',
  en: 'EN',
};

export function LanguageSwitcher({
  variant = 'compact',
  className = '',
}: {
  variant?: 'compact' | 'cards';
  className?: string;
}) {
  const { language, setLanguage, t } = useTranslation();

  if (variant === 'cards') {
    return (
      <div className={`grid grid-cols-1 sm:grid-cols-3 gap-3 ${className}`}>
        {SUPPORTED_LANGUAGES.map((lang) => {
          const active = language === lang;
          return (
            <button
              key={lang}
              type="button"
              onClick={() => void setLanguage(lang)}
              className={`flex items-center justify-between px-4 py-3 rounded-xl border text-left transition-colors cursor-pointer ${
                active
                  ? 'border-[#4F46E5] bg-[#4F46E5]/[0.07] text-[#4F46E5] dark:border-[#818CF8] dark:bg-[#818CF8]/12 dark:text-[#818CF8]'
                  : 'border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-[#172033] dark:text-[#F8FAFC] hover:border-[#6366F1]/50'
              }`}
            >
              <div className="min-w-0">
                <div className="text-sm font-semibold">{t(`languages.${lang}`)}</div>
                <div className="text-xs font-mono text-[#64748B] dark:text-[#94A3B8] uppercase">{lang}</div>
              </div>
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  active ? 'bg-[#4F46E5] dark:bg-[#818CF8]' : 'bg-[#CBD5E1] dark:bg-[#334155]'
                }`}
              />
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label={t('languages.label')}
      className={`inline-flex items-center rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] p-0.5 shadow-2xs shrink-0 ${className}`}
    >
      <FiGlobe className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8] mx-1.5 hidden sm:block shrink-0" />
      {SUPPORTED_LANGUAGES.map((lang) => {
        const active = language === lang;
        return (
          <button
            key={lang}
            type="button"
            onClick={() => void setLanguage(lang)}
            aria-pressed={active}
            title={t(`languages.${lang}`)}
            className={`px-2.5 py-1 rounded-lg text-xs font-mono font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              active
                ? 'bg-[#4F46E5] dark:bg-[#818CF8] text-white dark:text-[#0B1020] shadow-xs'
                : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC]'
            }`}
          >
            {SHORT_LABELS[lang]}
          </button>
        );
      })}
    </div>
  );
}

import { FiCheck, FiMoon, FiSun } from 'react-icons/fi';
import { useTheme } from '../../context/ThemeContext';
import { useTranslation } from '../../hooks/useTranslation';

interface ThemeSwitcherProps {
  variant?: 'compact' | 'cards';
  className?: string;
  onChange?: (mode: 'light' | 'dark') => void;
}

export function ThemeSwitcher({
  variant = 'compact',
  className = '',
  onChange,
}: ThemeSwitcherProps) {
  const { theme, setTheme, toggleTheme } = useTheme();
  const { t } = useTranslation();

  const handleSelect = (mode: 'light' | 'dark') => {
    setTheme(mode);
    onChange?.(mode);
  };

  if (variant === 'cards') {
    return (
      <div className={`grid grid-cols-1 sm:grid-cols-2 gap-3 ${className}`}>
        {/* Light Mode Card */}
        <button
          type="button"
          onClick={() => handleSelect('light')}
          className={`group text-left rounded-2xl border p-4 transition-all cursor-pointer ${
            theme === 'light'
              ? 'border-[#4F46E5] bg-[#4F46E5]/[0.06] ring-2 ring-[#4F46E5]/15 dark:border-[#818CF8] dark:bg-[#818CF8]/10'
              : 'border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] hover:border-[#6366F1]/50'
          }`}
        >
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-[#FFFFFF] border border-[#E2E8F0] text-[#4F46E5] flex items-center justify-center shadow-xs">
                <FiSun className="w-4 h-4" />
              </span>
              <span className="font-semibold text-sm text-[#172033] dark:text-[#F8FAFC]">
                {t('settings.light')}
              </span>
            </div>
            {theme === 'light' && (
              <span className="w-5 h-5 rounded-full bg-[#4F46E5] text-white flex items-center justify-center">
                <FiCheck className="w-3 h-3" />
              </span>
            )}
          </div>
          {/* Mini Light UI Preview */}
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F5F7FB] p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="h-2 w-12 rounded-full bg-[#4F46E5]" />
              <span className="h-2 w-6 rounded-full bg-[#0EA5E9]" />
            </div>
            <div className="rounded-lg bg-[#FFFFFF] border border-[#E2E8F0] p-2 flex items-center gap-2">
              <span className="w-4 h-4 rounded-md bg-[#4F46E5]/15" />
              <div className="space-y-1 flex-1">
                <span className="block h-1.5 w-3/4 rounded bg-[#172033]/75" />
                <span className="block h-1.5 w-1/2 rounded bg-[#64748B]/45" />
              </div>
            </div>
          </div>
          <p className="mt-2.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
            {t('settings.lightPreviewDesc')}
          </p>
        </button>

        {/* Dark Mode Card */}
        <button
          type="button"
          onClick={() => handleSelect('dark')}
          className={`group text-left rounded-2xl border p-4 transition-all cursor-pointer ${
            theme === 'dark'
              ? 'border-[#818CF8] bg-[#818CF8]/10 ring-2 ring-[#818CF8]/20'
              : 'border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] hover:border-[#4F46E5]/50'
          }`}
        >
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-[#172033] border border-[#263449] text-[#818CF8] flex items-center justify-center">
                <FiMoon className="w-4 h-4" />
              </span>
              <span className="font-semibold text-sm text-[#172033] dark:text-[#F8FAFC]">
                {t('settings.dark')}
              </span>
            </div>
            {theme === 'dark' && (
              <span className="w-5 h-5 rounded-full bg-[#818CF8] text-[#0B1020] flex items-center justify-center">
                <FiCheck className="w-3 h-3" />
              </span>
            )}
          </div>
          {/* Mini Dark UI Preview */}
          <div className="rounded-xl border border-[#263449] bg-[#0B1020] p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="h-2 w-12 rounded-full bg-[#818CF8]" />
              <span className="h-2 w-6 rounded-full bg-[#A78BFA]" />
            </div>
            <div className="rounded-lg bg-[#172033] border border-[#263449] p-2 flex items-center gap-2">
              <span className="w-4 h-4 rounded-md bg-[#818CF8]/25" />
              <div className="space-y-1 flex-1">
                <span className="block h-1.5 w-3/4 rounded bg-[#F8FAFC]/85" />
                <span className="block h-1.5 w-1/2 rounded bg-[#94A3B8]/50" />
              </div>
            </div>
          </div>
          <p className="mt-2.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
            {t('settings.darkPreviewDesc')}
          </p>
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        const next = theme === 'dark' ? 'light' : 'dark';
        toggleTheme();
        onChange?.(next);
      }}
      aria-label={t('common.toggleTheme')}
      title={t('common.toggleTheme')}
      className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] text-[#172033] dark:text-[#F8FAFC] hover:border-[#4F46E5]/50 dark:hover:border-[#818CF8]/60 hover:bg-[#F5F7FB] dark:hover:bg-[#1E293B] shadow-2xs transition-colors text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${className}`}
    >
      {theme === 'dark' ? (
        <>
          <FiSun className="w-3.5 h-3.5 text-[#FBBF24]" />
          <span className="hidden sm:inline">{t('settings.light')}</span>
        </>
      ) : (
        <>
          <FiMoon className="w-3.5 h-3.5 text-[#4F46E5]" />
          <span className="hidden sm:inline">{t('settings.dark')}</span>
        </>
      )}
    </button>
  );
}

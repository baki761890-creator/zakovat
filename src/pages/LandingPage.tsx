import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { FiArrowRight, FiAward, FiCpu, FiUsers } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext';
import { HERO_ARENA_IMAGE, MODE_BOT_IMAGE, MODE_TEAM_IMAGE } from '../constants';
import { useTranslation } from '../hooks/useTranslation';
import { LanguageSwitcher } from '../components/common/LanguageSwitcher';
import { ThemeSwitcher } from '../components/common/ThemeSwitcher';

export function LandingPage() {
  const { firebaseUser } = useAuth();
  const { t } = useTranslation();

  return (
    <div className="min-h-screen bg-[#F5F7FB] dark:bg-[#0B1020] text-[#172033] dark:text-[#F8FAFC] flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF]/90 dark:bg-[#0B1020]/90 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          <Link
            to="/"
            className="flex items-center gap-2.5 font-display font-bold text-lg tracking-tight text-[#172033] dark:text-[#F8FAFC] whitespace-nowrap shrink-0"
          >
            <img src="/favicon.svg" alt="" aria-hidden="true" className="w-7 h-7 shrink-0" />
            <span>{t('app.name')}</span>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#64748B] dark:text-[#94A3B8]">
            <a
              href="#modes"
              className="hover:text-[#172033] dark:hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0"
            >
              {t('nav.gameModes')}
            </a>
            <a
              href="#formats"
              className="hover:text-[#172033] dark:hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0"
            >
              {t('nav.formats')}
            </a>
            <a
              href="#how-it-works"
              className="hover:text-[#172033] dark:hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0"
            >
              {t('nav.rules')}
            </a>
            <Link
              to="/login"
              className="hover:text-[#172033] dark:hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0"
            >
              {t('nav.signIn')}
            </Link>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeSwitcher variant="compact" />
            <LanguageSwitcher variant="compact" />
            <Link
              to={firebaseUser ? '/dashboard' : '/register'}
              className="inline-flex items-center px-3.5 sm:px-4 py-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] font-semibold text-xs shadow-xs transition-colors whitespace-nowrap shrink-0"
            >
              {firebaseUser ? t('landing.enterArena') : t('landing.startPlaying')}
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-[#E2E8F0] dark:border-[#263449]">
        <div className="absolute inset-0 bg-gradient-to-br from-[#4F46E5]/[0.07] via-[#F5F7FB] to-[#0EA5E9]/[0.09] dark:from-[#4F46E5]/15 dark:via-[#0B1020] dark:to-[#A78BFA]/10 pointer-events-none" />
        <div className="max-w-7xl mx-auto px-6 py-16 lg:py-24 grid lg:grid-cols-12 gap-10 items-stretch relative">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="lg:col-span-6 flex flex-col justify-center space-y-6"
          >
            <p className="text-xs font-mono font-semibold uppercase tracking-widest text-[#4F46E5] dark:text-[#818CF8]">
              {t('landing.badge')}
            </p>
            <h1 className="font-display font-bold text-4xl sm:text-5xl lg:text-[3.25rem] leading-[1.08] tracking-tight text-[#172033] dark:text-[#F8FAFC] [text-wrap:balance]">
              {t('landing.heroTitle')}
            </h1>
            <p className="text-base sm:text-lg text-[#64748B] dark:text-[#94A3B8] leading-relaxed max-w-xl">
              {t('landing.heroSubtitle')}
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link
                to={firebaseUser ? '/dashboard' : '/register'}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-[#4F46E5] to-[#6366F1] hover:from-[#4338CA] hover:to-[#4F46E5] dark:from-[#818CF8] dark:to-[#A78BFA] dark:hover:opacity-95 text-white dark:text-[#0B1020] font-semibold text-sm shadow-sm transition-all whitespace-nowrap shrink-0"
              >
                <span>{firebaseUser ? t('landing.openDashboard') : t('landing.createFreeAccount')}</span>
                <FiArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center px-5 py-3 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] hover:border-[#4F46E5]/50 dark:hover:border-[#818CF8]/60 text-[#172033] dark:text-[#F8FAFC] font-medium text-sm shadow-2xs transition-colors whitespace-nowrap shrink-0"
              >
                {t('landing.signInToLobby')}
              </Link>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#64748B] dark:text-[#94A3B8] pt-2">
              <span>{t('landing.feature1')}</span>
              <span aria-hidden="true">·</span>
              <span>{t('landing.feature2')}</span>
              <span aria-hidden="true">·</span>
              <span>{t('landing.feature3')}</span>
              <span aria-hidden="true">·</span>
              <span>{t('landing.feature4')}</span>
            </div>
          </motion.div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[300px] lg:min-h-[420px] rounded-2xl overflow-hidden zk-card relative">
              <img
                src={HERO_ARENA_IMAGE}
                alt={t('landing.heroAlt')}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#172033]/55 via-transparent to-transparent dark:from-[#0B1020]/75" />
            </div>
          </div>
        </div>
      </section>

      {/* Modes Showcase */}
      <section id="modes" className="max-w-7xl mx-auto px-6 py-20 space-y-10 w-full">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-mono font-semibold uppercase tracking-widest text-[#0EA5E9] dark:text-[#38BDF8]">
            {t('landing.arenasKicker')}
          </p>
          <h2 className="font-display font-bold text-3xl text-[#172033] dark:text-[#F8FAFC]">
            {t('landing.arenasTitle')}
          </h2>
        </div>

        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-2xl zk-card zk-card-hover overflow-hidden flex flex-col">
            <div className="h-56 overflow-hidden bg-[#EEF2F9] dark:bg-[#111827]">
              <img
                src={MODE_TEAM_IMAGE}
                alt={t('landing.modeATitle')}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 space-y-3 flex-1 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-mono font-semibold text-[#4F46E5] dark:text-[#818CF8]">
                  <FiUsers className="w-4 h-4" />
                  <span>{t('landing.modeATag')}</span>
                </div>
                <h3 className="font-display font-bold text-xl text-[#172033] dark:text-[#F8FAFC]">
                  {t('landing.modeATitle')}
                </h3>
                <p className="text-sm text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                  {t('landing.modeADesc')}
                </p>
              </div>
              <div className="pt-3 text-xs text-[#64748B] dark:text-[#94A3B8]">
                {t('landing.modeAFooter')}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col gap-6">
            <div className="rounded-2xl zk-card zk-card-hover overflow-hidden flex-1 flex flex-col">
              <div className="h-40 overflow-hidden bg-[#EEF2F9] dark:bg-[#111827]">
                <img
                  src={MODE_BOT_IMAGE}
                  alt={t('landing.modeCTitle')}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-6 space-y-2">
                <div className="flex items-center gap-2 text-xs font-mono font-semibold text-[#16A34A] dark:text-[#4ADE80]">
                  <FiCpu className="w-4 h-4" />
                  <span>{t('landing.modeCTag')}</span>
                </div>
                <h3 className="font-display font-bold text-lg text-[#172033] dark:text-[#F8FAFC]">
                  {t('landing.modeCTitle')}
                </h3>
                <p className="text-sm text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                  {t('landing.modeCDesc')}
                </p>
              </div>
            </div>

            <div className="rounded-2xl zk-card zk-card-hover p-6 space-y-2">
              <div className="flex items-center gap-2 text-xs font-mono font-semibold text-[#6366F1] dark:text-[#A78BFA]">
                <FiAward className="w-4 h-4" />
                <span>{t('landing.modeBTag')}</span>
              </div>
              <h3 className="font-display font-bold text-lg text-[#172033] dark:text-[#F8FAFC]">
                {t('landing.modeBTitle')}
              </h3>
              <p className="text-sm text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                {t('landing.modeBDesc')}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Formats & Rules */}
      <section
        id="formats"
        className="border-t border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#111827]/70 py-16 px-6"
      >
        <div className="max-w-7xl mx-auto space-y-8" id="how-it-works">
          <h2 className="font-display font-bold text-2xl text-[#172033] dark:text-[#F8FAFC]">
            {t('landing.flowTitle')}
          </h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                step: '01',
                title: t('landing.steps.s1Title'),
                desc: t('landing.steps.s1Desc'),
              },
              {
                step: '02',
                title: t('landing.steps.s2Title'),
                desc: t('landing.steps.s2Desc'),
              },
              {
                step: '03',
                title: t('landing.steps.s3Title'),
                desc: t('landing.steps.s3Desc'),
              },
              {
                step: '04',
                title: t('landing.steps.s4Title'),
                desc: t('landing.steps.s4Desc'),
              },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#172033] p-5 space-y-2"
              >
                <span className="font-mono text-xs font-semibold text-[#4F46E5] dark:text-[#818CF8]">
                  {item.step}
                </span>
                <h3 className="font-display font-semibold text-base text-[#172033] dark:text-[#F8FAFC]">
                  {item.title}
                </h3>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#0B1020] py-8 px-6 mt-auto">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#64748B] dark:text-[#94A3B8]">
          <span>{t('landing.footerBrand')}</span>
          <div className="flex items-center gap-6">
            <Link to="/login" className="hover:text-[#172033] dark:hover:text-[#F8FAFC] transition-colors">
              {t('nav.signIn')}
            </Link>
            <Link to="/register" className="hover:text-[#172033] dark:hover:text-[#F8FAFC] transition-colors">
              {t('landing.registerLink')}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

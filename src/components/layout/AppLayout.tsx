import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { FiAward, FiBell, FiBookOpen, FiCheck, FiCpu, FiGrid, FiLogOut, FiMenu, FiSettings, FiShield, FiUsers, FiX, FiZap } from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import { useGame } from '../../context/GameContext';
import { useTranslation } from '../../hooks/useTranslation';
import { AppNotification } from '../../types';
import { Avatar } from '../common/Avatar';
import { LanguageSwitcher } from '../common/LanguageSwitcher';
import { ThemeSwitcher } from '../common/ThemeSwitcher';

interface NavItem {
  to: string;
  labelKey: string;
  icon: React.ReactNode;
}

const PRIMARY_NAV: NavItem[] = [
  { to: '/dashboard', labelKey: 'nav.dashboard', icon: <FiGrid className="w-4 h-4" /> },
  { to: '/play', labelKey: 'nav.onlineArena', icon: <FiZap className="w-4 h-4" /> },
  { to: '/practice', labelKey: 'nav.aiPractice', icon: <FiCpu className="w-4 h-4" /> },
  { to: '/questions', labelKey: 'nav.questionBank', icon: <FiBookOpen className="w-4 h-4" /> },
  { to: '/leaderboard', labelKey: 'nav.leaderboard', icon: <FiAward className="w-4 h-4" /> },
  { to: '/friends', labelKey: 'nav.friends', icon: <FiUsers className="w-4 h-4" /> },
];

export function AppLayout({
  title,
  children,
}: {
  title?: string;
  children: React.ReactNode;
}) {
  const { profile, isAdmin, signOut } = useAuth();
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useGame();
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  const localizeNotification = (n: AppNotification): { title: string; message: string } => {
    if (n.type === 'friend_request') {
      const reqMatch = n.message.match(/^(.+?) wants to add you as a friend\.$/);
      if (reqMatch) {
        return {
          title: t('notifications.friendRequestTitle'),
          message: t('notifications.friendRequestMsg', { sender: reqMatch[1] }),
        };
      }
      const accMatch = n.message.match(/^(.+?) accepted your friend request\.$/);
      if (accMatch) {
        return {
          title: t('notifications.friendAcceptedTitle'),
          message: t('notifications.friendAcceptedMsg', { sender: accMatch[1] }),
        };
      }
    }
    if (n.type === 'room_invite') {
      const invMatch = n.message.match(/^(.+?) invited you to "(.+?)" \((.+?)\)\. Code: ([A-Z0-9]+)$/);
      if (invMatch) {
        return {
          title: t('notifications.roomInviteTitle'),
          message: t('notifications.roomInviteMsg', {
            sender: invMatch[1],
            room: invMatch[2],
            format: invMatch[3],
            code: invMatch[4],
          }),
        };
      }
    }
    if (n.type === 'game_start') {
      const rankedMatch = n.message.match(/^(.+?) \((\d+)\) matched with you!/);
      if (rankedMatch) {
        return {
          title: t('notifications.rankedMatchTitle'),
          message: t('notifications.rankedMatchMsg', {
            username: rankedMatch[1],
            rating: rankedMatch[2],
          }),
        };
      }
      const startMatch = n.message.match(/^(.+?) has begun!$/);
      if (startMatch) {
        return {
          title: t('notifications.gameStartTitle'),
          message: t('notifications.gameStartMsg', { room: startMatch[1] }),
        };
      }
    }
    return { title: n.title, message: n.message };
  };

  return (
    <div className="min-h-screen flex bg-[#F5F7FB] dark:bg-[#0B1020] text-[#172033] dark:text-[#F8FAFC]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#111827]">
        <div className="h-16 px-6 flex items-center border-b border-[#E2E8F0] dark:border-[#263449]">
          <Link
            to="/dashboard"
            className="flex items-center gap-2.5 font-display font-bold text-lg tracking-tight text-[#172033] dark:text-[#F8FAFC] whitespace-nowrap shrink-0"
          >
            <img src="/favicon.svg" alt="" aria-hidden="true" className="w-7 h-7 shrink-0" />
            <span>{t('app.name')}</span>
          </Link>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
          {PRIMARY_NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#4F46E5]/[0.09] dark:bg-[#818CF8]/15 text-[#4F46E5] dark:text-[#818CF8] border border-[#4F46E5]/20 dark:border-[#818CF8]/30 font-semibold'
                    : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC] hover:bg-[#F5F7FB] dark:hover:bg-[#172033] border border-transparent'
                }`
              }
            >
              {item.icon}
              <span>{t(item.labelKey)}</span>
            </NavLink>
          ))}

          {isAdmin && (
            <div className="pt-4 mt-4 border-t border-[#E2E8F0] dark:border-[#263449]">
              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#16A34A]/10 dark:bg-[#22C55E]/15 text-[#16A34A] dark:text-[#4ADE80] border border-[#16A34A]/25 dark:border-[#22C55E]/30 font-semibold'
                      : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC] hover:bg-[#F5F7FB] dark:hover:bg-[#172033] border border-transparent'
                  }`
                }
              >
                <FiShield className="w-4 h-4" />
                <span>{t('nav.adminPanel')}</span>
              </NavLink>
            </div>
          )}
        </nav>

        <div className="p-4 border-t border-[#E2E8F0] dark:border-[#263449] space-y-2">
          <Link
            to="/profile"
            className="flex items-center gap-3 p-2 rounded-xl hover:bg-[#F5F7FB] dark:hover:bg-[#172033] transition-colors"
          >
            <Avatar
              src={profile?.photoURL}
              alt={profile?.displayName || t('common.player')}
              size="sm"
              isOnline={true}
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold truncate text-[#172033] dark:text-[#F8FAFC]">
                {profile?.displayName || t('common.scholar')}
              </p>
              <p className="text-xs font-mono text-[#64748B] dark:text-[#94A3B8] truncate">
                {profile?.rating ?? 1200} {t('common.elo')} · {t('common.levelShort', { level: profile?.level ?? 1 })}
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-2 pt-1">
            <Link
              to="/settings"
              className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC] hover:bg-[#F5F7FB] dark:hover:bg-[#172033] transition-colors whitespace-nowrap"
            >
              <FiSettings className="w-3.5 h-3.5" />
              <span>{t('nav.settings')}</span>
            </Link>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium text-[#DC2626] dark:text-[#F87171] hover:bg-[#DC2626]/10 transition-colors cursor-pointer whitespace-nowrap"
            >
              <FiLogOut className="w-3.5 h-3.5" />
              <span>{t('nav.signOut')}</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-8 border-b border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF]/90 dark:bg-[#0B1020]/90 backdrop-blur-md flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label={t('nav.openMenu')}
              className="lg:hidden p-2.5 rounded-xl text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC] hover:bg-[#F5F7FB] dark:hover:bg-[#172033] cursor-pointer"
            >
              <FiMenu className="w-5 h-5" />
            </button>
            <h1 className="font-display font-semibold text-base sm:text-lg truncate text-[#172033] dark:text-[#F8FAFC]">
              {title || t('app.arenaTitle')}
            </h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <LanguageSwitcher variant="compact" className="hidden sm:inline-flex" />
            <ThemeSwitcher variant="compact" />

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label={t('nav.notifications')}
                className="relative p-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC] hover:border-[#4F46E5]/50 dark:hover:border-[#818CF8]/60 shadow-2xs transition-colors cursor-pointer"
              >
                <FiBell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#4F46E5] dark:bg-[#818CF8] text-white dark:text-[#0B1020] font-mono text-[10px] font-bold flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setNotifOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] shadow-xl overflow-hidden z-50">
                    <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#263449] flex items-center justify-between">
                      <span className="text-sm font-semibold text-[#172033] dark:text-[#F8FAFC]">
                        {t('nav.notifications')}
                      </span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={() => void markAllAsRead()}
                          className="text-xs font-medium text-[#4F46E5] dark:text-[#818CF8] hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <FiCheck className="w-3.5 h-3.5" />
                          {t('nav.markAllRead')}
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-[#E2E8F0] dark:divide-[#263449]">
                      {notifications.length === 0 ? (
                        <p className="p-6 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                          {t('nav.noNotifications')}
                        </p>
                      ) : (
                        notifications.map((n) => {
                          const localized = localizeNotification(n);
                          return (
                            <button
                              key={n.notificationId}
                              type="button"
                              onClick={() => {
                                void markAsRead(n.notificationId);
                                setNotifOpen(false);
                                if (n.link) navigate(n.link);
                              }}
                              className={`w-full text-left p-3.5 hover:bg-[#F5F7FB] dark:hover:bg-[#111827] transition-colors cursor-pointer ${
                                n.isRead
                                  ? 'opacity-70'
                                  : 'bg-[#4F46E5]/[0.05] dark:bg-[#818CF8]/10'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-[#172033] dark:text-[#F8FAFC]">
                                  {localized.title}
                                </span>
                                {!n.isRead && (
                                  <span className="text-[11px] font-mono font-semibold text-[#4F46E5] dark:text-[#818CF8]">
                                    {t('nav.newBadge')}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1 line-clamp-2">
                                {localized.message}
                              </p>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            <Link
              to="/play/create"
              className="hidden sm:inline-flex items-center px-4 py-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] font-semibold text-xs shadow-xs transition-colors whitespace-nowrap shrink-0"
            >
              {t('nav.createRoom')}
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#172033]/50 dark:bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-[#FFFFFF] dark:bg-[#111827] border-r border-[#E2E8F0] dark:border-[#263449] flex flex-col z-10 shadow-2xl">
            <div className="h-16 px-5 flex items-center justify-between border-b border-[#E2E8F0] dark:border-[#263449]">
              <div className="flex items-center gap-2 font-display font-bold text-lg text-[#172033] dark:text-[#F8FAFC]">
                <img src="/favicon.svg" alt="" aria-hidden="true" className="w-6 h-6 shrink-0" />
                <span>{t('app.name')}</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label={t('common.close')}
                className="p-2 rounded-lg text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC] cursor-pointer"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>
            <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#263449] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">{t('languages.label')}</span>
                <LanguageSwitcher variant="compact" />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">{t('settings.colorTheme')}</span>
                <ThemeSwitcher variant="compact" />
              </div>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {PRIMARY_NAV.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-medium ${
                      isActive
                        ? 'bg-[#4F46E5]/[0.09] dark:bg-[#818CF8]/15 text-[#4F46E5] dark:text-[#818CF8] font-semibold'
                        : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC]'
                    }`
                  }
                >
                  {item.icon}
                  <span>{t(item.labelKey)}</span>
                </NavLink>
              ))}
              <NavLink
                to="/profile"
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-medium ${
                    isActive
                      ? 'bg-[#4F46E5]/[0.09] dark:bg-[#818CF8]/15 text-[#4F46E5] dark:text-[#818CF8] font-semibold'
                      : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC]'
                  }`
                }
              >
                <FiUsers className="w-4 h-4" />
                <span>{t('nav.profile')}</span>
              </NavLink>
              <NavLink
                to="/settings"
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-medium ${
                    isActive
                      ? 'bg-[#4F46E5]/[0.09] dark:bg-[#818CF8]/15 text-[#4F46E5] dark:text-[#818CF8] font-semibold'
                      : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC]'
                  }`
                }
              >
                <FiSettings className="w-4 h-4" />
                <span>{t('nav.settings')}</span>
              </NavLink>
              {isAdmin && (
                <NavLink
                  to="/admin"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-medium text-[#16A34A] dark:text-[#4ADE80]"
                >
                  <FiShield className="w-4 h-4" />
                  <span>{t('nav.adminPanel')}</span>
                </NavLink>
              )}
            </nav>
            <div className="p-4 border-t border-[#E2E8F0] dark:border-[#263449]">
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#DC2626]/10 text-[#DC2626] dark:text-[#F87171] text-sm font-medium cursor-pointer"
              >
                <FiLogOut className="w-4 h-4" />
                <span>{t('nav.signOut')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import React, { useEffect, useRef } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { FiShieldOff } from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from '../../hooks/useTranslation';
import { logSystemEvent } from '../../services/monitoringService';

export function ProtectedRoute({
  children,
  requireAdmin = false,
}: {
  children: React.ReactNode;
  requireAdmin?: boolean;
}) {
  const { firebaseUser, profile, authReady, isAdmin, isBlocked, signOut } = useAuth();
  const { t } = useTranslation();
  const location = useLocation();
  const lastLoggedRouteRef = useRef<string>('');

  const isUnauthorizedAdminAccess = Boolean(authReady && firebaseUser && requireAdmin && !isAdmin);
  const isBlockedAccess = Boolean(authReady && firebaseUser && isBlocked);

  useEffect(() => {
    if (!isUnauthorizedAdminAccess && !isBlockedAccess) return;
    const key = `${firebaseUser?.uid}:${location.pathname}:${isUnauthorizedAdminAccess ? 'admin' : 'blocked'}`;
    if (lastLoggedRouteRef.current === key) return;
    lastLoggedRouteRef.current = key;

    void logSystemEvent({
      severity: 'WARN',
      service: 'auth',
      eventName: 'unauthorized_access_attempt',
      message: isUnauthorizedAdminAccess
        ? `Non-admin user attempted to access restricted route ${location.pathname}`
        : `Blocked account attempted to access protected route ${location.pathname}`,
      username: profile?.username || 'user',
      errorCode: isUnauthorizedAdminAccess ? 'ADMIN_ROLE_REQUIRED' : 'ACCOUNT_BLOCKED',
      metadata: {
        route: location.pathname.slice(0, 100),
        reason: isUnauthorizedAdminAccess ? 'missing_admin_role' : 'blocked_user',
      },
      activityCategory: 'security',
      activityStatus: 'blocked',
    });
  }, [
    isUnauthorizedAdminAccess,
    isBlockedAccess,
    firebaseUser?.uid,
    location.pathname,
    profile?.username,
  ]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F5F7FB] dark:bg-[#0B1020] flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-[#4F46E5] dark:border-[#818CF8] border-t-transparent animate-spin" />
      </div>
    );
  }

  if (!firebaseUser) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (isBlocked) {
    return (
      <div className="min-h-screen bg-[#F5F7FB] dark:bg-[#0B1020] text-[#172033] dark:text-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-[#DC2626]/30 bg-[#FFFFFF] dark:bg-[#172033] shadow-lg p-8 space-y-4 text-center">
          <FiShieldOff className="w-10 h-10 text-[#DC2626] dark:text-[#F87171] mx-auto" />
          <h1 className="text-xl font-display font-bold">{t('system.suspendedTitle')}</h1>
          <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
            {t('system.suspendedDesc')}
          </p>
          <button
            type="button"
            onClick={() => void signOut()}
            className="px-4 py-2.5 rounded-xl bg-[#F5F7FB] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#263449] hover:border-[#4F46E5]/50 text-sm font-semibold text-[#172033] dark:text-[#F8FAFC] transition-colors cursor-pointer"
          >
            {t('nav.signOut')}
          </button>
        </div>
      </div>
    );
  }

  if (requireAdmin && !isAdmin) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
}

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  collection,
  doc,
  getCountFromServer,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  query,
} from 'firebase/firestore';
import { FiBookOpen, FiDatabase, FiLayers, FiShield, FiUsers } from 'react-icons/fi';
import { AppLayout } from '../../components/layout/AppLayout';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from '../../hooks/useTranslation';
import { db } from '../../services/firebase';
import { listAdminReports } from '../../services/friendService';
import { seedStarterQuestionsAdmin } from '../../services/questionService';
import { ModerationReport, PlatformSettings } from '../../types';

export function AdminDashboardPage() {
  const { profile } = useAuth();
  const { t, formatError, tStatus } = useTranslation();

  const [counts, setCounts] = useState({
    users: 0,
    activeUsers: 0,
    games: 0,
    questions: 0,
  });
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [settings, setSettings] = useState<{
    defaultQuestionDurationSec: number;
    maxRoomPlayers: number;
    maintenanceMode: boolean;
    announcement: string;
  }>({
    defaultQuestionDurationSec: 30,
    maxRoomPlayers: 10,
    maintenanceMode: false,
    announcement: '',
  });
  const [seeding, setSeeding] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{
    key?: string;
    params?: Record<string, string | number>;
    text?: string;
  } | null>(null);

  const loadData = async () => {
    try {
      const [uSnap, onlineSnap, gSnap, qSnap, rList, setSnap] = await Promise.all([
        getCountFromServer(collection(db, 'users')),
        getCountFromServer(query(collection(db, 'users'), where('isOnline', '==', true))),
        getCountFromServer(collection(db, 'games')),
        getCountFromServer(collection(db, 'questions')),
        listAdminReports(50),
        getDoc(doc(db, 'platformSettings', 'default')),
      ]);

      setCounts({
        users: uSnap.data().count,
        activeUsers: onlineSnap.data().count,
        games: gSnap.data().count,
        questions: qSnap.data().count,
      });
      setReports(rList as ModerationReport[]);

      if (setSnap.exists()) {
        const s = setSnap.data() as PlatformSettings;
        setSettings({
          defaultQuestionDurationSec: s.defaultQuestionDurationSec,
          maxRoomPlayers: s.maxRoomPlayers,
          maintenanceMode: s.maintenanceMode,
          announcement: s.announcement,
        });
      }
    } catch {
      // Handle gracefully if counts fail
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleSeedQuestions = async () => {
    if (!profile) return;
    setSeeding(true);
    setStatusNotice(null);
    try {
      const added = await seedStarterQuestionsAdmin(profile.uid);
      setStatusNotice({ key: 'admin.seededMsg', params: { count: added } });
      await loadData();
    } catch (err) {
      setStatusNotice({ text: formatError(err, 'admin.seedingFailed') });
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setStatusNotice(null);
    await setDoc(doc(db, 'platformSettings', 'default'), {
      ...settings,
      updatedBy: profile.uid,
      updatedAt: serverTimestamp(),
    });
    setStatusNotice({ key: 'admin.settingsSaved' });
  };

  const handleReportStatus = async (reportId: string, status: 'resolved' | 'dismissed') => {
    await updateDoc(doc(db, 'reports', reportId), {
      status,
      updatedAt: serverTimestamp(),
    });
    await loadData();
  };

  const openReportsCount = reports.filter((r) => r.status === 'open').length;
  const onlinePct =
    counts.users > 0 ? Math.min(100, Math.round((counts.activeUsers / counts.users) * 100)) : 0;

  return (
    <AppLayout title={t('admin.controlCenterTitle')}>
      <div className="space-y-6">
        {/* Admin Navigation Bar */}
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/admin"
            className="px-4 py-2 rounded-xl bg-[#4F46E5] dark:bg-[#818CF8] text-white dark:text-[#0B1020] font-semibold text-xs shadow-xs"
          >
            {t('admin.navOverview')}
          </Link>
          <Link
            to="/admin/questions"
            className="px-4 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] hover:border-[#4F46E5] dark:hover:border-[#818CF8] text-[#172033] dark:text-[#F8FAFC] text-xs font-semibold transition-colors"
          >
            {t('admin.navQuestions')}
          </Link>
          <Link
            to="/admin/users"
            className="px-4 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] hover:border-[#4F46E5] dark:hover:border-[#818CF8] text-[#172033] dark:text-[#F8FAFC] text-xs font-semibold transition-colors"
          >
            {t('admin.navUsers')}
          </Link>
          <Link
            to="/admin/games"
            className="px-4 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] hover:border-[#4F46E5] dark:hover:border-[#818CF8] text-[#172033] dark:text-[#F8FAFC] text-xs font-semibold transition-colors"
          >
            {t('admin.navGames')}
          </Link>
        </div>

        {statusNotice && (
          <div className="rounded-xl border border-[#16A34A]/30 dark:border-emerald-500/30 bg-[#16A34A]/8 dark:bg-emerald-500/10 px-4 py-3 text-xs font-medium text-[#16A34A] dark:text-emerald-300">
            {statusNotice.key ? t(statusNotice.key, statusNotice.params) : statusNotice.text}
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              label: t('admin.kpiUsers'),
              val: counts.users,
              icon: <FiUsers className="w-4 h-4 text-[#4F46E5] dark:text-[#818CF8]" />,
              accent: 'bg-[#4F46E5] dark:bg-[#818CF8]',
              pct: 100,
            },
            {
              label: t('admin.kpiOnline'),
              val: counts.activeUsers,
              icon: <FiShield className="w-4 h-4 text-[#16A34A] dark:text-emerald-400" />,
              accent: 'bg-[#16A34A] dark:bg-emerald-400',
              pct: onlinePct,
            },
            {
              label: t('admin.kpiGames'),
              val: counts.games,
              icon: <FiLayers className="w-4 h-4 text-[#0EA5E9] dark:text-[#38BDF8]" />,
              accent: 'bg-[#0EA5E9] dark:bg-[#38BDF8]',
              pct: counts.games > 0 ? 100 : 0,
            },
            {
              label: t('admin.kpiQuestions'),
              val: counts.questions,
              icon: <FiBookOpen className="w-4 h-4 text-[#D97706] dark:text-amber-400" />,
              accent: 'bg-[#D97706] dark:bg-amber-400',
              pct: counts.questions > 0 ? 100 : 0,
            },
          ].map((c) => (
            <div
              key={c.label}
              className="zk-card p-5 space-y-3"
            >
              <div className="flex items-center justify-between text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                <span>{c.label}</span>
                {c.icon}
              </div>
              <p className="text-3xl font-mono font-bold tabular-nums text-[#172033] dark:text-[#F8FAFC]">
                {c.val}
              </p>
              <div className="h-1.5 rounded-full bg-[#F5F7FB] dark:bg-[#111827] overflow-hidden">
                <div
                  className={`h-full rounded-full ${c.accent} transition-all duration-300`}
                  style={{ width: `${c.pct}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="grid lg:grid-cols-12 gap-6">
          {/* Platform Settings & Seed */}
          <section className="lg:col-span-5 space-y-6">
            <div className="zk-card p-6 space-y-4">
              <div className="flex items-center gap-2">
                <FiDatabase className="w-4 h-4 text-[#4F46E5] dark:text-[#818CF8]" />
                <h2 className="font-display font-semibold text-base text-[#172033] dark:text-[#F8FAFC]">
                  {t('admin.starterBankTitle')}
                </h2>
              </div>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                {t('admin.starterBankDesc')}
              </p>
              <button
                type="button"
                disabled={seeding}
                onClick={() => void handleSeedQuestions()}
                className="w-full py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] font-semibold text-xs cursor-pointer disabled:opacity-60 transition-colors shadow-xs"
              >
                {seeding ? t('admin.seedingBtn') : t('admin.seedBtn')}
              </button>
            </div>

            <form
              onSubmit={handleSaveSettings}
              className="zk-card p-6 space-y-4"
            >
              <h2 className="font-display font-semibold text-base text-[#172033] dark:text-[#F8FAFC]">
                {t('admin.platformSettingsTitle')}
              </h2>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                    {t('admin.defaultTimerLabel')}
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={120}
                    value={settings.defaultQuestionDurationSec}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        defaultQuestionDurationSec: Number(e.target.value),
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-sm text-[#172033] dark:text-[#F8FAFC] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                    {t('admin.maxPlayersLabel')}
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={10}
                    value={settings.maxRoomPlayers}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, maxRoomPlayers: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-sm text-[#172033] dark:text-[#F8FAFC] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                  {t('admin.announcementLabel')}
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={settings.announcement}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, announcement: e.target.value }))
                  }
                  placeholder={t('admin.announcementPlaceholder')}
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-sm text-[#172033] dark:text-[#F8FAFC] placeholder-[#94A3B8] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8]"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-[#0B1020] font-semibold text-xs cursor-pointer transition-colors shadow-xs"
              >
                {t('admin.saveConfigBtn')}
              </button>
            </form>
          </section>

          {/* Moderation Reports */}
          <section className="lg:col-span-7 zk-card p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display font-semibold text-base text-[#172033] dark:text-[#F8FAFC]">
                {t('admin.reportsTitle', { count: reports.length })}
              </h2>
              {openReportsCount > 0 && (
                <span className="text-xs font-mono font-semibold text-[#D97706] dark:text-amber-400 tabular-nums">
                  {openReportsCount}
                </span>
              )}
            </div>
            {reports.length === 0 ? (
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] py-8 text-center">
                {t('admin.noReports')}
              </p>
            ) : (
              <div className="divide-y divide-[#E2E8F0] dark:divide-[#263449] max-h-[420px] overflow-y-auto">
                {reports.map((r) => (
                  <div key={r.reportId} className="py-3.5 flex items-center justify-between gap-4">
                    <div className="space-y-0.5 min-w-0">
                      <div className="text-xs font-mono font-medium text-[#D97706] dark:text-amber-400">
                        {tStatus('targetType', r.targetType).toUpperCase()} · {r.targetId} ·{' '}
                        {tStatus('report', r.status)}
                      </div>
                      <div className="text-sm font-medium text-[#172033] dark:text-[#F8FAFC] truncate">
                        {r.reason}
                      </div>
                    </div>

                    {r.status === 'open' && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleReportStatus(r.reportId, 'resolved')}
                          className="px-3 py-1.5 rounded-lg bg-[#16A34A]/10 dark:bg-emerald-500/20 text-[#16A34A] dark:text-emerald-400 hover:bg-[#16A34A]/20 text-xs font-semibold cursor-pointer transition-colors"
                        >
                          {t('admin.resolveBtn')}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleReportStatus(r.reportId, 'dismissed')}
                          className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#263449] text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC] text-xs font-medium cursor-pointer transition-colors"
                        >
                          {t('admin.dismissBtn')}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </AppLayout>
  );
}

import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { FiAward, FiCheck, FiEdit3, FiUpload } from 'react-icons/fi';
import { AppLayout } from '../../components/layout/AppLayout';
import { Avatar } from '../../components/common/Avatar';
import { EloRatingChart } from '../../components/common/EloRatingChart';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from '../../hooks/useTranslation';
import { ACHIEVEMENT_CATALOG, PRESET_AVATARS } from '../../constants';
import {
  fetchUserProfile,
  updateUserProfileDetails,
  uploadUserAvatar,
} from '../../services/authService';
import { listUserMatches } from '../../services/gameService';
import { MatchRecord, UserProfile } from '../../types';
import { calculateLevelFromXp } from '../../utils/zakovat';

export function ProfilePage() {
  const { uid: routeUid } = useParams<{ uid?: string }>();
  const { profile: myProfile } = useAuth();
  const { t, formatError, tStatus, tAchievement } = useTranslation();

  const targetUid = routeUid || myProfile?.uid;
  const isOwnProfile = !routeUid || routeUid === myProfile?.uid;

  const [viewedProfile, setViewedProfile] = useState<UserProfile | null>(null);
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [editing, setEditing] = useState(false);

  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [photoURL, setPhotoURL] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [feedback, setFeedback] = useState<{ key?: string; text?: string } | null>(null);

  useEffect(() => {
    if (!targetUid) return;
    if (isOwnProfile && myProfile) {
      setViewedProfile(myProfile);
      setDisplayName(myProfile.displayName);
      setUsername(myProfile.username);
      setPhotoURL(myProfile.photoURL);
    } else {
      void fetchUserProfile(targetUid).then((p) => {
        setViewedProfile(p);
      });
    }
    void listUserMatches(targetUid, 10).then(setMatches);
  }, [targetUid, isOwnProfile, myProfile]);

  if (!viewedProfile) {
    return (
      <AppLayout title={t('profile.playerProfile')}>
        <div className="h-48 rounded-2xl zk-card animate-pulse" />
      </AppLayout>
    );
  }

  const levelInfo = calculateLevelFromXp(viewedProfile.experience);
  const winRate =
    viewedProfile.totalGames > 0
      ? Math.round((viewedProfile.wins / viewedProfile.totalGames) * 100)
      : 0;

  const handleAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !myProfile) return;
    setUploading(true);
    setFeedback(null);
    try {
      const url = await uploadUserAvatar(myProfile.uid, file);
      setPhotoURL(url);
      setFeedback({ key: 'profile.avatarUploaded' });
    } catch (err) {
      if (err instanceof Error) {
        setFeedback({
          text: `${formatError(err, 'errors.saveProfileFailed')} ${t('profile.uploadFallbackSuffix')}`,
        });
      } else {
        setFeedback({ key: 'profile.uploadUnavailable' });
      }
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myProfile) return;
    setSaving(true);
    setFeedback(null);
    try {
      await updateUserProfileDetails(myProfile.uid, myProfile, {
        displayName,
        username,
        photoURL,
      });
      setEditing(false);
      setFeedback({ key: 'profile.profileUpdated' });
    } catch (err) {
      setFeedback({ text: formatError(err, 'errors.saveProfileFailed') });
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppLayout title={isOwnProfile ? t('profile.myProfile') : `@${viewedProfile.username}`}>
      <div className="max-w-4xl mx-auto space-y-6">
        {feedback && (
          <div className="rounded-xl border border-[#4F46E5]/30 dark:border-[#818CF8]/35 bg-[#4F46E5]/10 px-4 py-3 text-xs font-medium text-[#4F46E5] dark:text-[#818CF8]">
            {feedback.key ? t(feedback.key) : feedback.text}
          </div>
        )}

        <section className="rounded-2xl zk-card p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="flex items-center gap-5">
              <Avatar
                src={viewedProfile.photoURL}
                alt={viewedProfile.displayName}
                size="xl"
                isOnline={viewedProfile.isOnline}
              />
              <div className="space-y-1">
                <p className="text-xs font-mono font-semibold text-[#4F46E5] dark:text-[#818CF8]">
                  @{viewedProfile.username} · {tStatus('role', viewedProfile.role).toUpperCase()}
                </p>
                <h2 className="font-display font-bold text-2xl text-[#172033] dark:text-[#F8FAFC]">
                  {viewedProfile.displayName}
                </h2>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8] font-mono">
                  {t('profile.levelSummary', {
                    level: levelInfo.level,
                    rating: viewedProfile.rating,
                    rate: winRate,
                  })}
                </p>
              </div>
            </div>

            {isOwnProfile && (
              <button
                type="button"
                onClick={() => setEditing((prev) => !prev)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] hover:border-[#4F46E5] dark:hover:border-[#818CF8] text-xs font-semibold text-[#172033] dark:text-[#F8FAFC] cursor-pointer self-start"
              >
                <FiEdit3 className="w-4 h-4" />
                {editing ? t('profile.cancelEdit') : t('profile.editProfile')}
              </button>
            )}
          </div>

          {editing && isOwnProfile && (
            <form
              onSubmit={handleSave}
              className="pt-6 border-t border-[#E2E8F0] dark:border-[#263449] space-y-4"
            >
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#172033] dark:text-[#E2E8F0]">
                    {t('profile.displayName')}
                  </label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-sm text-[#172033] dark:text-[#F8FAFC] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#172033] dark:text-[#E2E8F0]">
                    {t('profile.username')}
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-sm text-[#172033] dark:text-[#F8FAFC] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8]"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[#172033] dark:text-[#E2E8F0]">
                    {t('profile.avatarImage')}
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4F46E5] dark:text-[#818CF8] hover:underline cursor-pointer">
                    <FiUpload className="w-3.5 h-3.5" />
                    <span>{uploading ? t('profile.uploading') : t('profile.uploadImage')}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarFile}
                      className="hidden"
                    />
                  </label>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  {PRESET_AVATARS.map((url) => (
                    <button
                      key={url}
                      type="button"
                      onClick={() => setPhotoURL(url)}
                      className={`p-1 rounded-xl border cursor-pointer transition-colors ${
                        photoURL === url
                          ? 'border-[#4F46E5] dark:border-[#818CF8] bg-[#4F46E5]/10'
                          : 'border-[#E2E8F0] dark:border-[#263449]'
                      }`}
                    >
                      <Avatar src={url} alt={viewedProfile.displayName} size="sm" />
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] font-semibold text-xs cursor-pointer"
              >
                <FiCheck className="w-4 h-4" />
                {saving ? t('common.saving') : t('profile.saveChanges')}
              </button>
            </form>
          )}
        </section>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { label: t('profile.stats.totalMatches'), val: viewedProfile.totalGames },
            { label: t('profile.stats.wins'), val: viewedProfile.wins },
            { label: t('profile.stats.losses'), val: viewedProfile.losses },
            { label: t('profile.stats.totalPoints'), val: viewedProfile.totalPoints },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-2xl zk-card p-4"
            >
              <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">{item.label}</p>
              <p className="text-2xl font-mono font-bold tabular-nums mt-1 text-[#172033] dark:text-[#F8FAFC]">
                {item.val}
              </p>
            </div>
          ))}
        </div>

        {/* Rating & ELO Chart */}
        <EloRatingChart
          matches={matches}
          uid={viewedProfile.uid}
          currentRating={viewedProfile.rating}
        />

        {/* Unlocked Achievements */}
        <section className="rounded-2xl zk-card p-6 space-y-4">
          <h3 className="font-display font-semibold text-base text-[#172033] dark:text-[#F8FAFC]">
            {t('profile.unlockedBadges')}
          </h3>
          <div className="grid sm:grid-cols-2 gap-3">
            {ACHIEVEMENT_CATALOG.filter((a) =>
              viewedProfile.achievements.includes(a.achievementId)
            ).map((a) => {
              const localized = tAchievement(a.achievementId);
              return (
                <div
                  key={a.achievementId}
                  className="p-3.5 rounded-xl border border-[#16A34A]/30 bg-[#16A34A]/[0.08] dark:bg-[#22C55E]/10 flex items-center gap-3"
                >
                  <FiAward className="w-5 h-5 text-[#16A34A] dark:text-[#4ADE80] shrink-0" />
                  <div>
                    <div className="text-sm font-semibold text-[#172033] dark:text-[#F8FAFC]">{localized.title}</div>
                    <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">{localized.description}</div>
                  </div>
                </div>
              );
            })}
            {viewedProfile.achievements.length === 0 && (
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">{t('profile.noBadges')}</p>
            )}
          </div>
        </section>

        {/* Recent Matches */}
        <section className="rounded-2xl zk-card p-6 space-y-4">
          <h3 className="font-display font-semibold text-base text-[#172033] dark:text-[#F8FAFC]">
            {t('profile.recentMatches')}
          </h3>
          {matches.length === 0 ? (
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">{t('profile.noMatches')}</p>
          ) : (
            <div className="divide-y divide-[#E2E8F0] dark:divide-[#263449] text-sm">
              {matches.map((m) => (
                <div key={m.matchId} className="py-3 flex items-center justify-between">
                  <span className="font-medium text-[#172033] dark:text-[#F8FAFC]">
                    {m.mode === 'ranked_1v1'
                      ? t('profile.modeRanked')
                      : t('profile.modeTeam', { format: m.format })}
                  </span>
                  <span className="font-mono text-xs text-[#64748B] dark:text-[#94A3B8]">
                    {t('dashboard.scoreLine', { a: m.teamAScore, b: m.teamBScore })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppLayout>
  );
}

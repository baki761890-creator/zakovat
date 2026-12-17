import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiCheck, FiSearch, FiTrash2, FiUserPlus, FiX } from 'react-icons/fi';
import { AppLayout } from '../../components/layout/AppLayout';
import { Avatar } from '../../components/common/Avatar';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from '../../hooks/useTranslation';
import { fetchUserProfile } from '../../services/authService';
import {
  listFriendRequests,
  listFriendships,
  removeFriendship,
  respondToFriendRequest,
  searchUsers,
  sendFriendRequest,
} from '../../services/friendService';
import { FriendRequest, Friendship, UserProfile } from '../../types';

export function FriendsPage() {
  const { profile } = useAuth();
  const { t, formatError } = useTranslation();

  const [friends, setFriends] = useState<Array<{ friendship: Friendship; user: UserProfile }>>([]);
  const [incoming, setIncoming] = useState<FriendRequest[]>([]);
  const [outgoing, setOutgoing] = useState<FriendRequest[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState<UserProfile[]>([]);
  const [statusNotice, setStatusNotice] = useState<{
    key?: string;
    params?: Record<string, string | number>;
    text?: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAll = async () => {
    if (!profile?.uid) return;
    setLoading(true);
    try {
      const [edges, reqs] = await Promise.all([
        listFriendships(profile.uid),
        listFriendRequests(profile.uid),
      ]);
      const resolvedFriends = await Promise.all(
        edges.map(async (edge) => {
          const otherUid = edge.userUids.find((u) => u !== profile.uid) || '';
          const user = await fetchUserProfile(otherUid);
          return user ? { friendship: edge, user } : null;
        })
      );
      setFriends(
        resolvedFriends.filter(
          (item): item is { friendship: Friendship; user: UserProfile } => Boolean(item)
        )
      );
      setIncoming(reqs.incoming);
      setOutgoing(reqs.outgoing);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.uid]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await searchUsers(searchTerm, 15);
    setSearchResults(res.filter((u) => u.uid !== profile?.uid));
  };

  const handleSendRequest = async (target: UserProfile) => {
    if (!profile) return;
    setStatusNotice(null);
    try {
      await sendFriendRequest(profile, target);
      setStatusNotice({ key: 'friends.requestSent', params: { username: target.username } });
      await loadAll();
    } catch (err) {
      setStatusNotice({ text: formatError(err, 'errors.sendFriendRequestFailed') });
    }
  };

  const handleRespond = async (req: FriendRequest, accept: boolean) => {
    if (!profile) return;
    await respondToFriendRequest(req, accept, profile);
    await loadAll();
  };

  const handleRemoveFriend = async (friendshipId: string) => {
    await removeFriendship(friendshipId);
    await loadAll();
  };

  const friendUidSet = new Set(friends.map((f) => f.user.uid));
  const pendingOutSet = new Set(outgoing.map((o) => o.receiverUid));

  return (
    <AppLayout title={t('friends.title')}>
      <div className="space-y-6">
        {statusNotice && (
          <div className="rounded-xl border border-[#4F46E5]/30 dark:border-[#818CF8]/35 bg-[#4F46E5]/10 px-4 py-3 text-xs font-medium text-[#4F46E5] dark:text-[#818CF8]">
            {statusNotice.key ? t(statusNotice.key, statusNotice.params) : statusNotice.text}
          </div>
        )}

        {/* User Search */}
        <section className="rounded-2xl zk-card p-6 space-y-4">
          <h2 className="font-display font-semibold text-base text-[#172033] dark:text-[#F8FAFC]">
            {t('friends.findPlayers')}
          </h2>
          <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <FiSearch className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={t('friends.searchPlaceholder')}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-sm text-[#172033] dark:text-[#F8FAFC] placeholder-[#94A3B8] dark:placeholder-[#64748B] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8]"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] font-semibold text-xs cursor-pointer"
            >
              {t('friends.searchBtn')}
            </button>
          </form>

          {searchResults.length > 0 && (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
              {searchResults.map((u) => {
                const alreadyFriend = friendUidSet.has(u.uid);
                const requested = pendingOutSet.has(u.uid);
                return (
                  <div
                    key={u.uid}
                    className="p-3.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] flex items-center justify-between gap-3"
                  >
                    <Link to={`/profile/${u.uid}`} className="flex items-center gap-3 min-w-0">
                      <Avatar src={u.photoURL} alt={u.displayName} size="sm" isOnline={u.isOnline} />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate text-[#172033] dark:text-[#F8FAFC]">{u.displayName}</div>
                        <div className="text-xs font-mono text-[#64748B] dark:text-[#94A3B8] truncate">
                          @{u.username} · {u.rating}
                        </div>
                      </div>
                    </Link>

                    {alreadyFriend ? (
                      <span className="text-xs font-mono font-semibold text-[#16A34A] dark:text-[#4ADE80]">
                        {t('friends.friendBadge')}
                      </span>
                    ) : requested ? (
                      <span className="text-xs font-mono font-semibold text-[#D97706] dark:text-[#FBBF24]">
                        {t('friends.pendingBadge')}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleSendRequest(u)}
                        className="p-2 rounded-lg bg-[#4F46E5] dark:bg-[#818CF8] text-white dark:text-[#0B1020] hover:opacity-90 cursor-pointer shrink-0"
                        title={t('friends.sendRequestTitle')}
                      >
                        <FiUserPlus className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <div className="grid lg:grid-cols-12 gap-6">
          {/* Friends List */}
          <section className="lg:col-span-7 rounded-2xl zk-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-semibold text-base text-[#172033] dark:text-[#F8FAFC]">
                {t('friends.friendsList', { count: friends.length })}
              </h2>
            </div>

            {loading ? (
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">{t('friends.loading')}</p>
            ) : friends.length === 0 ? (
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] py-6">{t('friends.noFriends')}</p>
            ) : (
              <div className="divide-y divide-[#E2E8F0] dark:divide-[#263449]">
                {friends.map(({ friendship, user }) => (
                  <div
                    key={friendship.friendshipId}
                    className="py-3.5 flex items-center justify-between gap-4"
                  >
                    <Link to={`/profile/${user.uid}`} className="flex items-center gap-3 min-w-0">
                      <Avatar
                        src={user.photoURL}
                        alt={user.displayName}
                        size="sm"
                        isOnline={user.isOnline}
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate text-[#172033] dark:text-[#F8FAFC]">
                          {user.displayName}
                        </div>
                        <div className="text-xs font-mono text-[#64748B] dark:text-[#94A3B8]">
                          @{user.username} · {user.rating} {t('common.elo')} ·{' '}
                          {user.isOnline ? t('common.online') : t('common.offline')}
                        </div>
                      </div>
                    </Link>

                    <div className="flex items-center gap-2 shrink-0">
                      <Link
                        to="/play/create"
                        className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] hover:border-[#4F46E5] dark:hover:border-[#818CF8] text-xs font-medium text-[#172033] dark:text-[#F8FAFC]"
                      >
                        {t('friends.challenge')}
                      </Link>
                      <button
                        type="button"
                        onClick={() => void handleRemoveFriend(friendship.friendshipId)}
                        className="p-2 rounded-lg text-[#DC2626] dark:text-[#F87171] hover:bg-[#DC2626]/10 cursor-pointer"
                        title={t('friends.removeFriend')}
                      >
                        <FiTrash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Pending Requests */}
          <section className="lg:col-span-5 rounded-2xl zk-card p-6 space-y-4">
            <h2 className="font-display font-semibold text-base text-[#172033] dark:text-[#F8FAFC]">
              {t('friends.incomingRequests', { count: incoming.length })}
            </h2>

            {incoming.length === 0 ? (
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] py-4">{t('friends.noIncoming')}</p>
            ) : (
              <div className="space-y-3">
                {incoming.map((req) => (
                  <div
                    key={req.requestId}
                    className="p-3.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar src={req.senderPhotoURL} alt={req.senderDisplayName} size="sm" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate text-[#172033] dark:text-[#F8FAFC]">
                          {req.senderDisplayName}
                        </div>
                        <div className="text-xs font-mono text-[#64748B] dark:text-[#94A3B8] truncate">
                          @{req.senderUsername}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleRespond(req, true)}
                        className="p-2 rounded-lg bg-[#16A34A] text-white hover:opacity-90 cursor-pointer"
                        title={t('common.approve')}
                      >
                        <FiCheck className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRespond(req, false)}
                        className="p-2 rounded-lg border border-[#DC2626]/30 text-[#DC2626] dark:text-[#F87171] hover:bg-[#DC2626]/10 cursor-pointer"
                        title={t('common.reject')}
                      >
                        <FiX className="w-4 h-4" />
                      </button>
                    </div>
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

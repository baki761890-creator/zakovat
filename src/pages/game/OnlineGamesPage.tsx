import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { doc, onSnapshot } from 'firebase/firestore';
import { FiHash, FiPlus, FiRefreshCw, FiTarget, FiUsers } from 'react-icons/fi';
import { AppLayout } from '../../components/layout/AppLayout';
import { useAuth } from '../../context/AuthContext';
import { GAME_FORMATS } from '../../constants';
import { db } from '../../services/firebase';
import {
  cancelRankedMatchmaking,
  enterRankedMatchmaking,
  joinRoomById,
  listPublicWaitingRooms,
} from '../../services/roomService';
import { GameFormat, MatchmakingEntry, Room } from '../../types';
import { useTranslation } from '../../hooks/useTranslation';

export function OnlineGamesPage() {
  const { profile } = useAuth();
  const { t, formatError, tCategory, tDifficulty } = useTranslation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') === 'ranked' ? 'ranked' : 'rooms';

  const [rooms, setRooms] = useState<Room[]>([]);
  const [formatFilter, setFormatFilter] = useState<GameFormat | 'all'>('all');
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [error, setError] = useState('');

  // Ranked Matchmaking state
  const [searching, setSearching] = useState(false);

  const loadRooms = async () => {
    setLoadingRooms(true);
    try {
      const list = await listPublicWaitingRooms(30);
      setRooms(list);
    } catch (err) {
      setError(formatError(err, 'errors.loadRoomsFailed'));
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    void loadRooms();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Listen to own matchmakingQueue entry while searching
  useEffect(() => {
    if (!searching || !profile?.uid) return;
    const unsub = onSnapshot(doc(db, 'matchmakingQueue', profile.uid), (snap) => {
      if (!snap.exists()) return;
      const entry = snap.data() as MatchmakingEntry;
      if (entry.status === 'matched' && entry.matchedRoomId) {
        setSearching(false);
        void joinRoomById(entry.matchedRoomId, profile, 'B').then(() => {
          navigate(`/lobby/${entry.matchedRoomId}`);
        });
      }
    });
    return () => unsub();
  }, [searching, profile, navigate]);

  const handleJoinRoom = async (roomId: string) => {
    if (!profile) return;
    setError('');
    setJoiningId(roomId);
    try {
      await joinRoomById(roomId, profile);
      navigate(`/lobby/${roomId}`);
    } catch (err) {
      setError(formatError(err, 'errors.joinRoomFailed'));
    } finally {
      setJoiningId(null);
    }
  };

  const handleFindRanked = async () => {
    if (!profile) return;
    setError('');
    setSearching(true);
    try {
      const res = await enterRankedMatchmaking(profile);
      if (res.matchedRoomId) {
        setSearching(false);
        navigate(`/lobby/${res.matchedRoomId}`);
      }
    } catch (err) {
      setSearching(false);
      setError(formatError(err, 'errors.matchmakingFailed'));
    }
  };

  const handleCancelRanked = async () => {
    if (!profile) return;
    setSearching(false);
    await cancelRankedMatchmaking(profile.uid);
  };

  const filteredRooms = rooms.filter(
    (r) => formatFilter === 'all' || r.format === formatFilter
  );

  return (
    <AppLayout title={t('online.title')}>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="inline-flex p-1 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] shadow-xs">
            <button
              type="button"
              onClick={() => setSearchParams({})}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'rooms'
                  ? 'bg-[#4F46E5] dark:bg-[#818CF8] text-white dark:text-[#0B1020]'
                  : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC]'
              }`}
            >
              {t('online.tabRooms')}
            </button>
            <button
              type="button"
              onClick={() => setSearchParams({ tab: 'ranked' })}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'ranked'
                  ? 'bg-[#4F46E5] dark:bg-[#818CF8] text-white dark:text-[#0B1020]'
                  : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC]'
              }`}
            >
              {t('online.tabRanked')}
            </button>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/play/join"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] hover:border-[#4F46E5] dark:hover:border-[#818CF8] text-[#172033] dark:text-[#F8FAFC] text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <FiHash className="w-4 h-4 text-[#4F46E5] dark:text-[#818CF8]" />
              {t('online.joinByCode')}
            </Link>
            <Link
              to="/play/create"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] text-xs font-semibold transition-colors whitespace-nowrap shadow-xs"
            >
              <FiPlus className="w-4 h-4" />
              {t('online.createRoom')}
            </Link>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-[#DC2626]/30 dark:border-rose-500/30 bg-[#DC2626]/8 dark:bg-rose-500/10 px-4 py-3 text-xs font-medium text-[#DC2626] dark:text-rose-300">
            {error}
          </div>
        )}

        {activeTab === 'rooms' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setFormatFilter('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    formatFilter === 'all'
                      ? 'bg-[#4F46E5] dark:bg-[#818CF8] text-white dark:text-[#0B1020]'
                      : 'text-[#64748B] dark:text-[#94A3B8] hover:bg-[#FFFFFF] dark:hover:bg-[#172033] hover:text-[#172033] dark:hover:text-[#F8FAFC]'
                  }`}
                >
                  {t('formats.all')}
                </button>
                {GAME_FORMATS.map((f) => (
                  <button
                    key={f.value}
                    type="button"
                    onClick={() => setFormatFilter(f.value)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                      formatFilter === f.value
                        ? 'bg-[#4F46E5] dark:bg-[#818CF8] text-white dark:text-[#0B1020]'
                        : 'text-[#64748B] dark:text-[#94A3B8] hover:bg-[#FFFFFF] dark:hover:bg-[#172033] hover:text-[#172033] dark:hover:text-[#F8FAFC]'
                    }`}
                  >
                    {f.value}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => void loadRooms()}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] dark:text-[#94A3B8] hover:text-[#4F46E5] dark:hover:text-[#818CF8] cursor-pointer transition-colors"
              >
                <FiRefreshCw className={`w-3.5 h-3.5 ${loadingRooms ? 'animate-spin' : ''}`} />
                {t('common.refresh')}
              </button>
            </div>

            {loadingRooms ? (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-40 rounded-2xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] animate-pulse"
                  />
                ))}
              </div>
            ) : filteredRooms.length === 0 ? (
              <div className="zk-card p-12 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-[#F5F7FB] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#263449] flex items-center justify-center mx-auto text-[#64748B] dark:text-[#94A3B8]">
                  <FiUsers className="w-6 h-6" />
                </div>
                <h3 className="font-display font-semibold text-base text-[#172033] dark:text-[#F8FAFC]">
                  {t('online.noPublicRoomsTitle')}
                </h3>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8] max-w-md mx-auto">
                  {t('online.noPublicRoomsDesc')}
                </p>
                <div className="pt-1">
                  <Link
                    to="/play/create"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] font-semibold text-xs transition-colors"
                  >
                    <FiPlus className="w-4 h-4" />
                    {t('online.createPublicRoom')}
                  </Link>
                </div>
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredRooms.map((room) => (
                  <div
                    key={room.roomId}
                    className="zk-card zk-card-hover p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8] font-mono tabular-nums">
                        <span className="text-[#4F46E5] dark:text-[#818CF8] font-semibold">
                          {room.format} · {tCategory(room.category)}
                        </span>
                        <span>{room.participantUids.length}/{room.maxPlayers}</span>
                      </div>
                      <h3 className="font-display font-bold text-lg text-[#172033] dark:text-[#F8FAFC] truncate">
                        {room.name}
                      </h3>
                      <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                        {t('online.roomSummary', {
                          count: room.questionCount,
                          sec: room.questionDurationSec,
                          diff: tDifficulty(room.difficulty),
                        })}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={joiningId === room.roomId || room.participantUids.length >= room.maxPlayers}
                      onClick={() => void handleJoinRoom(room.roomId)}
                      className="w-full py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {joiningId === room.roomId
                        ? t('online.joining')
                        : room.participantUids.length >= room.maxPlayers
                        ? t('online.roomFullBtn')
                        : t('online.joinLobby')}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="max-w-2xl mx-auto zk-card p-8 space-y-6 text-center">
            <div className="w-14 h-14 rounded-2xl bg-[#4F46E5]/10 dark:bg-[#818CF8]/15 border border-[#4F46E5]/25 dark:border-[#818CF8]/30 flex items-center justify-center mx-auto text-[#4F46E5] dark:text-[#818CF8]">
              <FiTarget className="w-7 h-7" />
            </div>
            <div className="space-y-2">
              <h2 className="font-display font-bold text-2xl text-[#172033] dark:text-[#F8FAFC]">
                {t('online.rankedTitle')}
              </h2>
              <p className="text-sm text-[#64748B] dark:text-[#94A3B8] max-w-md mx-auto">
                {t('online.rankedDesc', { rating: profile?.rating ?? 1200 })}
              </p>
            </div>

            {searching ? (
              <div className="space-y-4">
                <div className="inline-flex items-center gap-3 px-5 py-3 rounded-xl border border-[#0EA5E9]/30 bg-[#0EA5E9]/10 text-[#0284C7] dark:text-[#38BDF8] text-sm font-medium">
                  <span className="w-4 h-4 rounded-full border-2 border-[#0EA5E9] border-t-transparent animate-spin" />
                  {t('online.searchingOpponent')}
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => void handleCancelRanked()}
                    className="px-5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] hover:border-[#64748B] text-xs font-semibold text-[#172033] dark:text-[#F8FAFC] cursor-pointer transition-colors"
                  >
                    {t('online.cancelSearch')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => void handleFindRanked()}
                  className="px-6 py-3 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] font-semibold text-sm transition-colors cursor-pointer shadow-xs"
                >
                  {t('online.findOpponent')}
                </button>
                <Link
                  to="/leaderboard"
                  className="px-5 py-3 rounded-xl border border-[#E2E8F0] dark:border-[#263449] hover:border-[#4F46E5] dark:hover:border-[#818CF8] text-xs font-semibold text-[#172033] dark:text-[#F8FAFC] transition-colors"
                >
                  {t('online.viewStandings')}
                </Link>
              </div>
            )}
          </div>
        )}
      </div>
    </AppLayout>
  );
}

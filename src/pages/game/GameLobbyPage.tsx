import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import {
  FiCheck,
  FiCopy,
  FiLogOut,
  FiMic,
  FiPlay,
  FiRepeat,
  FiUserPlus,
  FiX,
} from 'react-icons/fi';
import { AppLayout } from '../../components/layout/AppLayout';
import { Avatar } from '../../components/common/Avatar';
import { TeamCommsPanel } from '../../components/game/TeamCommsPanel';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../services/firebase';
import { fetchUserProfile } from '../../services/authService';
import { inviteFriendToRoom, listFriendships } from '../../services/friendService';
import { startGameFromRoom } from '../../services/gameService';
import {
  hostKickParticipant,
  hostReassignTeam,
  joinRoomById,
  leaveRoom,
  sendRoomHeartbeat,
  switchTeam,
  toggleReady,
} from '../../services/roomService';
import { Room, RoomParticipant, TeamSide, UserProfile } from '../../types';
import { useTranslation } from '../../hooks/useTranslation';

export function GameLobbyPage() {
  const { roomId } = useParams<{ roomId: string }>();
  const { profile } = useAuth();
  const { t, formatError, tCategory } = useTranslation();
  const navigate = useNavigate();

  const [room, setRoom] = useState<Room | null>(null);
  const [participants, setParticipants] = useState<RoomParticipant[]>([]);
  const [copied, setCopied] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');

  // Invite friends modal
  const [inviteOpen, setInviteOpen] = useState(false);
  const [friends, setFriends] = useState<UserProfile[]>([]);
  const [invitedUids, setInvitedUids] = useState<Set<string>>(new Set());

  // Live room & participants sync + auto-reconnection
  useEffect(() => {
    if (!roomId || !profile) return;

    const unsubRoom = onSnapshot(doc(db, 'rooms', roomId), (snap) => {
      if (!snap.exists()) {
        setError('lobby.roomNotExists');
        return;
      }
      const data = snap.data() as Room;
      setRoom(data);

      if (data.status === 'terminated') {
        setError('lobby.roomTerminated');
      } else if (data.status === 'in_game' && data.activeGameId) {
        navigate(`/game/${data.activeGameId}`, { replace: true });
      }
    });

    const unsubParticipants = onSnapshot(
      collection(db, 'rooms', roomId, 'participants'),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as RoomParticipant);
        setParticipants(list);
      }
    );

    // Ensure participant presence / reconnection
    void joinRoomById(roomId, profile).catch((err) => {
      setError(formatError(err, 'errors.joinRoomFailed'));
    });

    const heartbeat = setInterval(() => {
      void sendRoomHeartbeat(roomId, profile.uid, true);
    }, 12000);

    return () => {
      clearInterval(heartbeat);
      void sendRoomHeartbeat(roomId, profile.uid, false);
      unsubRoom();
      unsubParticipants();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, profile, navigate]);

  const loadFriendsForInvite = async () => {
    if (!profile) return;
    setInviteOpen(true);
    const edges = await listFriendships(profile.uid);
    const otherUids = edges
      .map((e) => e.userUids.find((u) => u !== profile.uid))
      .filter((u): u is string => Boolean(u));
    const profiles = await Promise.all(otherUids.map((uid) => fetchUserProfile(uid)));
    setFriends(profiles.filter((p): p is UserProfile => Boolean(p)));
  };

  if (!room || !profile) {
    return (
      <AppLayout title={t('lobby.fallbackTitle')}>
        <div className="h-64 rounded-2xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] animate-pulse" />
      </AppLayout>
    );
  }

  const isHost = room.hostUid === profile.uid;
  const me = participants.find((p) => p.uid === profile.uid);
  const teamA = participants.filter((p) => p.team === 'A');
  const teamB = participants.filter((p) => p.team === 'B');
  const allReady = participants.length >= 2 && participants.every((p) => p.isReady || p.uid === room.hostUid);
  const teamsBalanced = teamA.length >= 1 && teamB.length >= 1;

  const displayError = error.startsWith('lobby.') ? t(error) : error;

  const handleCopyCode = () => {
    void navigator.clipboard?.writeText(room.roomCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleLeave = async () => {
    await leaveRoom(room.roomId, profile.uid);
    navigate('/play');
  };

  const handleStartGame = async () => {
    if (!isHost) return;
    setError('');
    setStarting(true);
    try {
      const gameId = await startGameFromRoom(room, participants, profile.uid);
      navigate(`/game/${gameId}`);
    } catch (err) {
      setError(formatError(err, 'errors.startGameFailed'));
      setStarting(false);
    }
  };

  const renderRoster = (team: TeamSide, members: RoomParticipant[]) => (
    <div className="zk-card p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3
            className={`font-display font-bold text-lg ${
              team === 'A'
                ? 'text-[#2563EB] dark:text-[#60A5FA]'
                : 'text-[#DC2626] dark:text-[#F87171]'
            }`}
          >
            {team === 'A' ? t('comms.blueTeamTitle') : t('comms.redTeamTitle')}
          </h3>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] font-mono tabular-nums">
            {t('lobby.slots', { count: members.length, max: room.maxPlayers / 2 })}
          </p>
        </div>
        {me && me.team !== team && members.length < room.maxPlayers / 2 && (
          <button
            type="button"
            onClick={() => void switchTeam(room.roomId, profile.uid, team)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] hover:border-[#4F46E5] dark:hover:border-[#818CF8] text-xs font-medium text-[#172033] dark:text-[#F8FAFC] cursor-pointer transition-colors"
          >
            <FiRepeat className="w-3.5 h-3.5" />
            {t('lobby.joinTeam', { team })}
          </button>
        )}
      </div>

      <div className="space-y-2.5">
        {members.length === 0 ? (
          <div className="p-6 rounded-xl border border-dashed border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827]/60 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
            {t('lobby.waitingPlayers')}
          </div>
        ) : (
          members.map((p) => (
            <div
              key={p.uid}
              className="p-3 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Avatar src={p.photoURL} alt={p.displayName} size="sm" isOnline={p.isConnected} />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#172033] dark:text-[#F8FAFC] truncate flex items-center gap-1.5">
                    <span className="truncate">
                      {p.displayName} {p.uid === room.hostUid ? t('lobby.hostBadge') : ''}
                    </span>
                    {p.voiceConnected && (
                      <FiMic
                        title={t('comms.inVoiceChannel')}
                        className="w-3.5 h-3.5 shrink-0 text-[#16A34A] dark:text-emerald-400"
                      />
                    )}
                  </div>
                  <div className="text-xs font-mono text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                    @{p.username} · {p.rating} {t('common.elo')}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`text-xs font-mono font-semibold ${
                    p.isReady
                      ? 'text-[#16A34A] dark:text-emerald-400'
                      : 'text-[#D97706] dark:text-amber-400'
                  }`}
                >
                  {p.isReady ? t('lobby.readyStatus') : t('lobby.waitingStatus')}
                </span>

                {isHost && p.uid !== profile.uid && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      title={t('lobby.moveToTeam', { team: team === 'A' ? 'B' : 'A' })}
                      onClick={() =>
                        void hostReassignTeam(room.roomId, p.uid, team === 'A' ? 'B' : 'A')
                      }
                      className="p-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] hover:border-[#4F46E5] dark:hover:border-[#818CF8] text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC] cursor-pointer transition-colors"
                    >
                      <FiRepeat className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title={t('lobby.removePlayer')}
                      onClick={() => void hostKickParticipant(room.roomId, p.uid)}
                      className="p-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] hover:border-[#DC2626] dark:hover:border-rose-500 text-[#64748B] dark:text-[#94A3B8] hover:text-[#DC2626] dark:hover:text-rose-400 cursor-pointer transition-colors"
                    >
                      <FiX className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );

  return (
    <AppLayout title={t('lobby.titlePrefix', { name: room.name })}>
      <div className="space-y-6 pb-20 lg:pb-0">
        {displayError && (
          <div className="rounded-xl border border-[#DC2626]/30 dark:border-rose-500/30 bg-[#DC2626]/8 dark:bg-rose-500/10 px-4 py-3 text-xs font-medium text-[#DC2626] dark:text-rose-300">
            {displayError}
          </div>
        )}

        {/* Room Header Controls */}
        <div className="zk-card p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#4F46E5] dark:text-[#818CF8] font-medium">
              <span>{room.format}</span>
              <span>·</span>
              <span>{tCategory(room.category)}</span>
              <span>·</span>
              <span>{t('common.questionsLabel', { count: room.questionCount })}</span>
              <span>·</span>
              <span>{t('common.secondsShort', { sec: room.questionDurationSec })}</span>
            </div>
            <h2 className="font-display font-bold text-2xl text-[#172033] dark:text-[#F8FAFC]">
              {room.name}
            </h2>
            <div className="flex items-center gap-3 text-xs text-[#64748B] dark:text-[#94A3B8]">
              <span>{t('lobby.roomCodeLabel')}</span>
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-2 px-3 py-1 rounded-lg border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] font-mono font-bold text-[#172033] dark:text-[#F8FAFC] hover:border-[#4F46E5] dark:hover:border-[#818CF8] cursor-pointer transition-colors"
              >
                <span>{room.roomCode}</span>
                {copied ? (
                  <FiCheck className="w-3.5 h-3.5 text-[#16A34A] dark:text-emerald-400" />
                ) : (
                  <FiCopy className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8]" />
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void loadFriendsForInvite()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] hover:border-[#4F46E5] dark:hover:border-[#818CF8] text-xs font-semibold text-[#172033] dark:text-[#F8FAFC] cursor-pointer transition-colors"
            >
              <FiUserPlus className="w-4 h-4 text-[#4F46E5] dark:text-[#818CF8]" />
              {t('lobby.inviteFriends')}
            </button>

            {me && (
              <button
                type="button"
                onClick={() => void toggleReady(room.roomId, profile.uid, !me.isReady)}
                className={`px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                  me.isReady
                    ? 'bg-[#16A34A]/12 dark:bg-emerald-500/20 border border-[#16A34A]/35 dark:border-emerald-500/40 text-[#16A34A] dark:text-emerald-300'
                    : 'bg-[#D97706] hover:bg-[#B45309] dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-[#0B1020]'
                }`}
              >
                {me.isReady ? t('lobby.readyDone') : t('lobby.markReady')}
              </button>
            )}

            {isHost && (
              <button
                type="button"
                disabled={starting || !allReady || !teamsBalanced}
                onClick={() => void handleStartGame()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] text-xs font-bold cursor-pointer disabled:opacity-50 transition-colors shadow-xs"
              >
                <FiPlay className="w-4 h-4" />
                <span>{starting ? t('lobby.launching') : t('lobby.startMatch')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleLeave()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#DC2626]/30 dark:border-rose-500/30 text-[#DC2626] dark:text-rose-400 hover:bg-[#DC2626]/10 dark:hover:bg-rose-500/10 text-xs font-semibold cursor-pointer transition-colors"
            >
              <FiLogOut className="w-4 h-4" />
              {t('lobby.leave')}
            </button>
          </div>
        </div>

        {isHost && (!allReady || !teamsBalanced) && (
          <div className="rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] px-4 py-3 text-xs text-[#64748B] dark:text-[#94A3B8]">
            {t('lobby.hostWaitNotice')}
          </div>
        )}

        {/* Team Rosters + Private Team Chat & Voice */}
        <div className="flex flex-col lg:flex-row gap-6 items-start">
          <div className="flex-1 min-w-0 w-full grid md:grid-cols-2 gap-6">
            {renderRoster('A', teamA)}
            {renderRoster('B', teamB)}
          </div>

          {me && (
            <TeamCommsPanel
              roomId={room.roomId}
              room={room}
              participants={participants}
              myTeam={me.team}
              currentUser={profile}
              isHost={isHost}
            />
          )}
        </div>
      </div>

      {/* Invite Friends Modal */}
      {inviteOpen && (
        <div className="fixed inset-0 z-50 bg-[#0B1020]/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full zk-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-[#172033] dark:text-[#F8FAFC]">
                {t('lobby.inviteTitle')}
              </h3>
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="p-1.5 rounded-lg text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC] cursor-pointer"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>

            {friends.length === 0 ? (
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] py-6 text-center">
                {t('lobby.noFriends', { code: room.roomCode })}
              </p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {friends.map((f) => {
                  const invited = invitedUids.has(f.uid);
                  return (
                    <div
                      key={f.uid}
                      className="flex items-center justify-between p-3 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827]"
                    >
                      <div className="flex items-center gap-3">
                        <Avatar src={f.photoURL} alt={f.displayName} size="xs" isOnline={f.isOnline} />
                        <div>
                          <div className="text-sm font-medium text-[#172033] dark:text-[#F8FAFC]">
                            {f.displayName}
                          </div>
                          <div className="text-xs font-mono text-[#64748B] dark:text-[#94A3B8]">
                            @{f.username}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={invited}
                        onClick={() => {
                          void inviteFriendToRoom(profile, f.uid, room);
                          setInvitedUids((prev) => new Set(prev).add(f.uid));
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] text-xs font-semibold cursor-pointer disabled:opacity-50 transition-colors"
                      >
                        {invited ? t('lobby.inviteSent') : t('lobby.inviteBtn')}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </AppLayout>
  );
}

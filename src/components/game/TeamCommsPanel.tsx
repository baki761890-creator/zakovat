import React, { useEffect, useMemo, useRef, useState } from 'react';
import { QueryDocumentSnapshot } from 'firebase/firestore';
import {
  FiChevronDown,
  FiChevronRight,
  FiChevronUp,
  FiLock,
  FiMessageSquare,
  FiMic,
  FiMicOff,
  FiPhoneCall,
  FiPhoneOff,
  FiRefreshCw,
  FiSend,
  FiShield,
  FiSmile,
  FiTrash2,
  FiVolume2,
  FiVolumeX,
  FiX,
} from 'react-icons/fi';
import { Avatar } from '../common/Avatar';
import { useTeamVoice } from '../../hooks/useTeamVoice';
import { useTranslation } from '../../hooks/useTranslation';
import {
  DEFAULT_CHAT_PAGE_SIZE,
  deleteOwnTeamChatMessage,
  fetchOlderTeamChatMessages,
  MAX_CHAT_MESSAGE_LENGTH,
  sendTeamChatMessage,
  subscribeTeamChatMessages,
} from '../../services/chatService';
import { updateRoomCommunicationSettings } from '../../services/roomService';
import { Room, RoomParticipant, TeamChatMessage, TeamSide, UserProfile } from '../../types';

const QUICK_EMOJIS = [
  '👍', '👏', '🔥', '💡', '🎯', '🧠',
  '⚡', '✅', '❓', '🤔', '😅', '🙌',
  '🏆', '📚', '⏰', '👀', '🤝', '💪',
  '🎉', '✨', '🔍', '💬', '🎧', '🤫',
];

interface TeamCommsPanelProps {
  roomId: string;
  room: Room | null;
  participants: RoomParticipant[];
  myTeam: TeamSide | undefined;
  currentUser: UserProfile;
  isHost: boolean;
  isGameView?: boolean;
}

export function TeamCommsPanel({
  roomId,
  room,
  participants,
  myTeam,
  currentUser,
  isHost,
  isGameView = false,
}: TeamCommsPanelProps) {
  const { t, formatError } = useTranslation();

  const [activeTab, setActiveTab] = useState<'chat' | 'voice'>('chat');
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  // Chat state
  const [liveMessages, setLiveMessages] = useState<TeamChatMessage[]>([]);
  const [olderMessages, setOlderMessages] = useState<TeamChatMessage[]>([]);
  const [oldestSnapshot, setOldestSnapshot] = useState<QueryDocumentSnapshot | null>(null);
  const [hasMoreHistory, setHasMoreHistory] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [chatLoading, setChatLoading] = useState(true);
  const [chatError, setChatError] = useState<string>('');
  const [messageDraft, setMessageDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [hostUpdating, setHostUpdating] = useState(false);
  const [reconnectTick, setReconnectTick] = useState(0);

  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const seenMessageIdsRef = useRef<Set<string>>(new Set());
  const initialSnapshotDoneRef = useRef(false);
  const hasLoadedOlderRef = useRef(false);

  const chatEnabled = room?.chatEnabled !== false;
  const voiceEnabled = room?.voiceEnabled !== false;

  const isChatVisible =
    activeTab === 'chat' &&
    ((typeof window !== 'undefined' && window.innerWidth >= 1024 && !desktopCollapsed) ||
      mobileDrawerOpen);

  const isChatVisibleRef = useRef(isChatVisible);
  isChatVisibleRef.current = isChatVisible;

  // Clear unread when user opens chat
  useEffect(() => {
    if (isChatVisible && unreadCount > 0) {
      setUnreadCount(0);
    }
  }, [isChatVisible, unreadCount]);

  // Real-time Firestore listener strictly scoped to myTeam
  useEffect(() => {
    if (!roomId || !myTeam) return;
    setChatLoading(true);
    setChatError('');
    setOlderMessages([]);
    setOldestSnapshot(null);
    setHasMoreHistory(false);
    hasLoadedOlderRef.current = false;
    seenMessageIdsRef.current = new Set();
    initialSnapshotDoneRef.current = false;

    const unsubscribe = subscribeTeamChatMessages(
      roomId,
      myTeam,
      DEFAULT_CHAT_PAGE_SIZE,
      ({ messages, oldestSnapshot: cursor, hasMore }) => {
        setLiveMessages(messages);
        setOldestSnapshot((prev) => prev || cursor);
        if (!hasLoadedOlderRef.current) {
          setHasMoreHistory(hasMore);
        }
        setChatLoading(false);
        setChatError('');

        if (!initialSnapshotDoneRef.current) {
          messages.forEach((m) => seenMessageIdsRef.current.add(m.messageId));
          initialSnapshotDoneRef.current = true;
          return;
        }

        let newFromTeammates = 0;
        for (const m of messages) {
          if (!seenMessageIdsRef.current.has(m.messageId)) {
            seenMessageIdsRef.current.add(m.messageId);
            if (m.senderId !== currentUser.uid) {
              newFromTeammates += 1;
            }
          }
        }
        if (newFromTeammates > 0 && !isChatVisibleRef.current) {
          setUnreadCount((prev) => prev + newFromTeammates);
        }
      },
      (err) => {
        setChatLoading(false);
        setChatError(formatError(err, 'comms.chatLoadError'));
      }
    );

    return () => {
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, myTeam, reconnectTick]);

  // Combine older paginated messages + live messages without duplicates
  const allMessages = useMemo(() => {
    const map = new Map<string, TeamChatMessage>();
    for (const m of olderMessages) map.set(m.messageId, m);
    for (const m of liveMessages) map.set(m.messageId, m);
    return Array.from(map.values());
  }, [olderMessages, liveMessages]);

  // Auto-scroll to latest message
  useEffect(() => {
    const el = chatScrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceFromBottom < 140 || allMessages.length <= 5) {
      el.scrollTop = el.scrollHeight;
    }
  }, [allMessages.length, activeTab, mobileDrawerOpen, desktopCollapsed]);

  const {
    backendConfigured,
    status: voiceStatus,
    micEnabled,
    speakerMuted,
    channelName,
    speakingUids,
    connectedPeerMap,
    voiceError,
    joinVoice,
    leaveVoice,
    toggleMic,
    toggleSpeaker,
    clearVoiceError,
  } = useTeamVoice({
    roomId,
    uid: currentUser.uid,
    team: myTeam,
    roomStatus: room?.status,
    voiceEnabled,
  });

  const teammates = useMemo(() => {
    if (!myTeam) return [];
    return participants.filter((p) => p.team === myTeam);
  }, [participants, myTeam]);

  const teamVoiceCounts = useMemo(() => {
    const aVoice = participants.filter((p) => p.team === 'A' && p.voiceConnected).length;
    const bVoice = participants.filter((p) => p.team === 'B' && p.voiceConnected).length;
    return { A: aVoice, B: bVoice };
  }, [participants]);

  const myVoiceCount = useMemo(() => {
    if (!myTeam) return 0;
    const ids = new Set<string>();
    teammates.forEach((p) => {
      if (p.voiceConnected) ids.add(p.uid);
    });
    Object.keys(connectedPeerMap).forEach((id) => ids.add(id));
    return ids.size;
  }, [myTeam, teammates, connectedPeerMap]);

  if (!myTeam) {
    return null;
  }

  const isBlue = myTeam === 'A';
  const teamChannelLabel = isBlue ? t('comms.blueTeamChannel') : t('comms.redTeamChannel');
  const teamBadgeClasses = isBlue
    ? 'bg-[#2563EB]/10 dark:bg-[#60A5FA]/15 text-[#2563EB] dark:text-[#93C5FD] border-[#2563EB]/25 dark:border-[#60A5FA]/30'
    : 'bg-[#DC2626]/10 dark:bg-[#F87171]/15 text-[#DC2626] dark:text-[#FCA5A5] border-[#DC2626]/25 dark:border-[#F87171]/30';
  const teamAccentText = isBlue
    ? 'text-[#2563EB] dark:text-[#60A5FA]'
    : 'text-[#DC2626] dark:text-[#F87171]';

  const handleLoadOlder = async () => {
    if (!oldestSnapshot || loadingOlder || !hasMoreHistory) return;
    setLoadingOlder(true);
    try {
      const res = await fetchOlderTeamChatMessages(
        roomId,
        myTeam,
        oldestSnapshot,
        DEFAULT_CHAT_PAGE_SIZE
      );
      setOlderMessages((prev) => [...res.messages, ...prev]);
      hasLoadedOlderRef.current = true;
      setOldestSnapshot(res.oldestSnapshot);
      setHasMoreHistory(res.hasMore);
    } catch (err) {
      setChatError(formatError(err, 'comms.chatLoadError'));
    } finally {
      setLoadingOlder(false);
    }
  };

  const handleSendMessage = async () => {
    if (sending || !chatEnabled) return;
    const trimmed = messageDraft.trim();
    if (!trimmed) return;
    setSending(true);
    setSendError('');
    setEmojiOpen(false);
    try {
      await sendTeamChatMessage({
        roomId,
        teamId: myTeam,
        senderId: currentUser.uid,
        senderName: currentUser.displayName || currentUser.username,
        senderAvatar: currentUser.photoURL,
        text: trimmed,
      });
      setMessageDraft('');
      requestAnimationFrame(() => {
        if (chatScrollRef.current) {
          chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
        }
      });
    } catch (err) {
      setSendError(formatError(err, 'comms.sendMessageFailed'));
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSendMessage();
    }
  };

  const handleToggleHostChat = async () => {
    if (!isHost || hostUpdating) return;
    setHostUpdating(true);
    try {
      await updateRoomCommunicationSettings(roomId, { chatEnabled: !chatEnabled });
    } finally {
      setHostUpdating(false);
    }
  };

  const handleToggleHostVoice = async () => {
    if (!isHost || hostUpdating) return;
    setHostUpdating(true);
    try {
      await updateRoomCommunicationSettings(roomId, { voiceEnabled: !voiceEnabled });
    } finally {
      setHostUpdating(false);
    }
  };

  const formatMsgTime = (msg: TeamChatMessage) => {
    if (!msg.createdAt || typeof msg.createdAt.toDate !== 'function') {
      return '--:--';
    }
    const d = msg.createdAt.toDate();
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const resolvedVoiceError = voiceError ? formatError(voiceError, 'comms.voiceGenericError') : '';

  const renderPanelContent = (mobile = false) => (
    <div className="flex flex-col h-full min-h-0">
      {/* Header */}
      <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#263449] flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg border text-xs font-semibold truncate ${teamBadgeClasses}`}
            >
              <FiLock className="w-3 h-3 shrink-0" />
              <span className="truncate">{teamChannelLabel}</span>
            </span>
          </div>
          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-1 truncate">
            {t('comms.privateNotice')}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!mobile ? (
            <button
              type="button"
              onClick={() => setDesktopCollapsed(true)}
              aria-label={t('comms.collapsePanel')}
              title={t('comms.collapsePanel')}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC] cursor-pointer transition-colors"
            >
              <FiChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(false)}
              aria-label={t('common.close')}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC] cursor-pointer"
            >
              <FiX className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Host Moderation Strip (no cross-team eavesdropping) */}
      {isHost && (
        <div className="px-4 py-2.5 border-b border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB]/80 dark:bg-[#111827]/70 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
          <div className="flex items-center gap-1.5 font-medium text-[#64748B] dark:text-[#94A3B8]">
            <FiShield className="w-3.5 h-3.5 text-[#4F46E5] dark:text-[#818CF8]" />
            <span>{t('comms.hostControlsLabel')}</span>
            <span className="font-mono text-[11px] tabular-nums">
              ({teamVoiceCounts.A}/{teamVoiceCounts.B})
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={hostUpdating}
              onClick={() => void handleToggleHostChat()}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                chatEnabled
                  ? 'border-[#16A34A]/30 dark:border-emerald-500/30 bg-[#16A34A]/10 dark:bg-emerald-500/15 text-[#16A34A] dark:text-emerald-300'
                  : 'border-[#DC2626]/30 dark:border-rose-500/30 bg-[#DC2626]/10 dark:bg-rose-500/15 text-[#DC2626] dark:text-rose-300'
              }`}
            >
              {chatEnabled ? t('comms.hostChatOn') : t('comms.hostChatOff')}
            </button>
            <button
              type="button"
              disabled={hostUpdating}
              onClick={() => void handleToggleHostVoice()}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                voiceEnabled
                  ? 'border-[#16A34A]/30 dark:border-emerald-500/30 bg-[#16A34A]/10 dark:bg-emerald-500/15 text-[#16A34A] dark:text-emerald-300'
                  : 'border-[#DC2626]/30 dark:border-rose-500/30 bg-[#DC2626]/10 dark:bg-rose-500/15 text-[#DC2626] dark:text-rose-300'
              }`}
            >
              {voiceEnabled ? t('comms.hostVoiceOn') : t('comms.hostVoiceOff')}
            </button>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="grid grid-cols-2 p-2 gap-2 border-b border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB]/50 dark:bg-[#111827]/40 shrink-0">
        <button
          type="button"
          onClick={() => {
            setActiveTab('chat');
            setUnreadCount(0);
          }}
          className={`min-h-[40px] px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap ${
            activeTab === 'chat'
              ? 'bg-[#FFFFFF] dark:bg-[#172033] text-[#4F46E5] dark:text-[#818CF8] border border-[#E2E8F0] dark:border-[#263449] shadow-2xs'
              : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC] border border-transparent'
          }`}
        >
          <FiMessageSquare className="w-4 h-4 shrink-0" />
          <span>{t('comms.tabChat')}</span>
          {unreadCount > 0 && (
            <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#4F46E5] dark:bg-[#818CF8] text-white dark:text-[#0B1020] font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('voice')}
          className={`min-h-[40px] px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap ${
            activeTab === 'voice'
              ? 'bg-[#FFFFFF] dark:bg-[#172033] text-[#4F46E5] dark:text-[#818CF8] border border-[#E2E8F0] dark:border-[#263449] shadow-2xs'
              : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC] border border-transparent'
          }`}
        >
          {voiceStatus === 'connected' ? (
            <FiMic className="w-4 h-4 shrink-0 text-[#16A34A] dark:text-emerald-400" />
          ) : (
            <FiVolume2 className="w-4 h-4 shrink-0" />
          )}
          <span>{t('comms.tabVoice')}</span>
          <span className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular-nums">
            ({myVoiceCount})
          </span>
        </button>
      </div>

      {/* Tab Body */}
      {activeTab === 'chat' ? (
        <div className="flex-1 flex flex-col min-h-0">
          {!chatEnabled && (
            <div className="mx-3 mt-3 px-3 py-2 rounded-xl border border-[#D97706]/30 dark:border-amber-500/30 bg-[#D97706]/10 dark:bg-amber-500/10 text-xs text-[#D97706] dark:text-amber-300 font-medium shrink-0">
              {t('comms.chatDisabledByHost')}
            </div>
          )}

          {/* Message Feed */}
          <div
            ref={chatScrollRef}
            className="flex-1 overflow-y-auto p-3.5 space-y-3 min-h-[220px]"
          >
            {hasMoreHistory && (
              <div className="text-center">
                <button
                  type="button"
                  disabled={loadingOlder}
                  onClick={() => void handleLoadOlder()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-xs font-medium text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC] cursor-pointer disabled:opacity-50"
                >
                  {loadingOlder ? t('common.loading') : t('comms.loadOlder')}
                </button>
              </div>
            )}

            {chatLoading ? (
              <div className="space-y-2.5">
                <div className="h-12 rounded-xl bg-[#F5F7FB] dark:bg-[#111827] animate-pulse" />
                <div className="h-12 rounded-xl bg-[#F5F7FB] dark:bg-[#111827] animate-pulse w-4/5 ml-auto" />
                <div className="h-12 rounded-xl bg-[#F5F7FB] dark:bg-[#111827] animate-pulse" />
              </div>
            ) : chatError ? (
              <div className="rounded-xl border border-[#DC2626]/30 dark:border-rose-500/30 bg-[#DC2626]/10 dark:bg-rose-500/10 p-3 text-xs text-[#DC2626] dark:text-rose-300 space-y-2">
                <p>{chatError}</p>
                <button
                  type="button"
                  onClick={() => setReconnectTick((v) => v + 1)}
                  className="inline-flex items-center gap-1.5 font-semibold underline cursor-pointer"
                >
                  <FiRefreshCw className="w-3.5 h-3.5" />
                  {t('comms.retryConnection')}
                </button>
              </div>
            ) : allMessages.length === 0 ? (
              <div className="py-10 text-center space-y-1.5">
                <FiMessageSquare className={`w-6 h-6 mx-auto opacity-60 ${teamAccentText}`} />
                <p className="text-xs font-medium text-[#172033] dark:text-[#F8FAFC]">
                  {t('comms.emptyChatTitle')}
                </p>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8] max-w-[240px] mx-auto">
                  {t('comms.emptyChatDesc')}
                </p>
              </div>
            ) : (
              allMessages.map((msg) => {
                const isMine = msg.senderId === currentUser.uid;
                return (
                  <div
                    key={msg.messageId}
                    className={`group flex items-end gap-2 ${isMine ? 'flex-row-reverse' : 'flex-row'}`}
                  >
                    <Avatar src={msg.senderAvatar} alt={msg.senderName} size="xs" />
                    <div
                      className={`max-w-[78%] flex flex-col ${
                        isMine ? 'items-end' : 'items-start'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 px-1 mb-0.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        <span className="font-semibold truncate max-w-[130px]">
                          {isMine ? t('comms.youLabel') : msg.senderName}
                        </span>
                        <span className="font-mono tabular-nums">{formatMsgTime(msg)}</span>
                        {isMine && (
                          <button
                            type="button"
                            onClick={() =>
                              void deleteOwnTeamChatMessage(roomId, myTeam, msg.messageId)
                            }
                            aria-label={t('common.delete')}
                            title={t('common.delete')}
                            className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 text-[#64748B] hover:text-[#DC2626] dark:hover:text-rose-400 cursor-pointer transition-opacity"
                          >
                            <FiTrash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      <div
                        className={`px-3 py-2 rounded-2xl text-xs leading-relaxed whitespace-pre-wrap break-words ${
                          isMine
                            ? 'bg-[#4F46E5] dark:bg-[#818CF8] text-white dark:text-[#0B1020] rounded-br-sm'
                            : 'bg-[#F5F7FB] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#263449] text-[#172033] dark:text-[#F8FAFC] rounded-bl-sm'
                        }`}
                      >
                        {msg.text}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Chat Composer */}
          <div className="p-3 border-t border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] space-y-2 shrink-0 relative">
            {sendError && (
              <div className="text-[11px] font-medium text-[#DC2626] dark:text-rose-400 px-1">
                {sendError}
              </div>
            )}

            {emojiOpen && (
              <div className="absolute bottom-full left-3 right-3 mb-2 p-2.5 rounded-2xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] shadow-xl grid grid-cols-6 gap-1.5 z-20">
                {QUICK_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      setMessageDraft((prev) =>
                        (prev + emoji).slice(0, MAX_CHAT_MESSAGE_LENGTH)
                      );
                      setEmojiOpen(false);
                    }}
                    className="h-9 rounded-lg hover:bg-[#F5F7FB] dark:hover:bg-[#111827] text-base flex items-center justify-center cursor-pointer transition-colors"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-end gap-2">
              <button
                type="button"
                disabled={!chatEnabled}
                onClick={() => setEmojiOpen((v) => !v)}
                aria-label={t('comms.emojiPicker')}
                title={t('comms.emojiPicker')}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-[#64748B] dark:text-[#94A3B8] hover:text-[#4F46E5] dark:hover:text-[#818CF8] disabled:opacity-40 cursor-pointer transition-colors shrink-0"
              >
                <FiSmile className="w-4 h-4" />
              </button>

              <div className="flex-1 min-w-0 relative">
                <textarea
                  rows={1}
                  maxLength={MAX_CHAT_MESSAGE_LENGTH}
                  disabled={!chatEnabled || sending}
                  value={messageDraft}
                  onChange={(e) => {
                    setMessageDraft(e.target.value);
                    if (sendError) setSendError('');
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder={
                    chatEnabled ? t('comms.chatPlaceholder') : t('comms.chatDisabledShort')
                  }
                  className="w-full min-h-[44px] max-h-24 px-3 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-xs text-[#172033] dark:text-[#F8FAFC] placeholder-[#94A3B8] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8] resize-none disabled:opacity-50"
                />
                {messageDraft.length >= 380 && (
                  <span className="absolute right-2 bottom-1 text-[10px] font-mono text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                    {messageDraft.length}/{MAX_CHAT_MESSAGE_LENGTH}
                  </span>
                )}
              </div>

              <button
                type="button"
                disabled={!chatEnabled || sending || !messageDraft.trim()}
                onClick={() => void handleSendMessage()}
                aria-label={t('comms.sendBtn')}
                title={t('comms.sendBtn')}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] disabled:opacity-45 cursor-pointer transition-colors shrink-0 shadow-xs"
              >
                <FiSend className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* VOICE TAB */
        <div className="flex-1 overflow-y-auto p-4 space-y-4 min-h-[260px]">
          {!voiceEnabled && (
            <div className="px-3 py-2.5 rounded-xl border border-[#D97706]/30 dark:border-amber-500/30 bg-[#D97706]/10 dark:bg-amber-500/10 text-xs text-[#D97706] dark:text-amber-300 font-medium">
              {t('comms.voiceDisabledByHost')}
            </div>
          )}

          {backendConfigured === false && (
            <div className="px-3 py-2.5 rounded-xl border border-[#0EA5E9]/30 dark:border-[#38BDF8]/30 bg-[#0EA5E9]/10 dark:bg-[#38BDF8]/10 text-xs text-[#172033] dark:text-[#F8FAFC] space-y-1">
              <p className="font-semibold text-[#0284C7] dark:text-[#38BDF8]">
                {t('comms.voiceSetupNeededTitle')}
              </p>
              <p className="text-[#64748B] dark:text-[#94A3B8]">
                {t('comms.voiceSetupNeededDesc')}
              </p>
            </div>
          )}

          {resolvedVoiceError && (
            <div className="px-3 py-2.5 rounded-xl border border-[#DC2626]/30 dark:border-rose-500/30 bg-[#DC2626]/10 dark:bg-rose-500/10 text-xs text-[#DC2626] dark:text-rose-300 flex items-start justify-between gap-2">
              <span>{resolvedVoiceError}</span>
              <button
                type="button"
                onClick={clearVoiceError}
                className="shrink-0 p-0.5 cursor-pointer"
                aria-label={t('common.close')}
              >
                <FiX className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Voice Status Card */}
          <div className="p-3.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                {t('comms.voiceStatusLabel')}
              </span>
              <span
                className={`text-xs font-mono font-semibold ${
                  voiceStatus === 'connected'
                    ? 'text-[#16A34A] dark:text-emerald-400'
                    : voiceStatus === 'connecting' || voiceStatus === 'reconnecting'
                    ? 'text-[#D97706] dark:text-amber-400'
                    : 'text-[#64748B] dark:text-[#94A3B8]'
                }`}
              >
                {t(`comms.voiceStates.${voiceStatus}`)}
              </span>
            </div>

            {channelName && (
              <div className="text-[11px] font-mono text-[#64748B] dark:text-[#94A3B8] truncate">
                {t('comms.channelIdLabel', { channel: channelName })}
              </div>
            )}

            {voiceStatus === 'disconnected' ? (
              <button
                type="button"
                disabled={!voiceEnabled}
                onClick={() => void joinVoice()}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors shadow-xs"
              >
                <FiPhoneCall className="w-4 h-4" />
                <span>{t('comms.joinVoice')}</span>
              </button>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => void toggleMic()}
                  className={`min-h-[44px] px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                    micEnabled
                      ? 'border-[#16A34A]/35 dark:border-emerald-500/40 bg-[#16A34A]/12 dark:bg-emerald-500/20 text-[#16A34A] dark:text-emerald-300'
                      : 'border-[#DC2626]/35 dark:border-rose-500/40 bg-[#DC2626]/10 dark:bg-rose-500/15 text-[#DC2626] dark:text-rose-300'
                  }`}
                >
                  {micEnabled ? <FiMic className="w-4 h-4" /> : <FiMicOff className="w-4 h-4" />}
                  <span>{micEnabled ? t('comms.micOn') : t('comms.micOff')}</span>
                </button>

                <button
                  type="button"
                  onClick={toggleSpeaker}
                  className={`min-h-[44px] px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                    !speakerMuted
                      ? 'border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] text-[#172033] dark:text-[#F8FAFC]'
                      : 'border-[#D97706]/35 dark:border-amber-500/40 bg-[#D97706]/12 dark:bg-amber-500/20 text-[#D97706] dark:text-amber-300'
                  }`}
                >
                  {speakerMuted ? (
                    <FiVolumeX className="w-4 h-4" />
                  ) : (
                    <FiVolume2 className="w-4 h-4" />
                  )}
                  <span>{speakerMuted ? t('comms.speakerMuted') : t('comms.speakerOn')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void leaveVoice()}
                  className="min-h-[44px] px-2.5 rounded-xl border border-[#DC2626]/35 dark:border-rose-500/40 bg-[#DC2626]/10 dark:bg-rose-500/15 hover:bg-[#DC2626]/20 text-[#DC2626] dark:text-rose-300 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <FiPhoneOff className="w-4 h-4" />
                  <span>{t('comms.leaveVoice')}</span>
                </button>
              </div>
            )}

            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              {t('comms.micHint')}
            </p>
          </div>

          {/* Connected Teammates Roster */}
          <div className="space-y-2">
            <p className="text-xs font-mono font-semibold text-[#64748B] dark:text-[#94A3B8]">
              {t('comms.teammatesInVoice', { count: myVoiceCount, total: teammates.length })}
            </p>

            <div className="space-y-2">
              {teammates.map((member) => {
                const livePeer = connectedPeerMap[member.uid];
                const isInVoice = Boolean(livePeer) || Boolean(member.voiceConnected);
                const memberMicOn = livePeer
                  ? livePeer.micEnabled
                  : Boolean(member.microphoneEnabled);
                const isSpeaking =
                  speakingUids.has(member.uid) || Boolean(livePeer?.isSpeaking);

                return (
                  <div
                    key={member.uid}
                    className={`p-2.5 rounded-xl border flex items-center justify-between gap-2.5 transition-colors ${
                      isSpeaking
                        ? 'border-[#16A34A] dark:border-emerald-400 bg-[#16A34A]/8 dark:bg-emerald-500/12'
                        : 'border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar
                        src={member.photoURL}
                        alt={member.displayName}
                        size="xs"
                        isOnline={isInVoice}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#172033] dark:text-[#F8FAFC] truncate">
                          {member.displayName}
                          {member.uid === currentUser.uid ? ` (${t('comms.youLabel')})` : ''}
                        </div>
                        <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                          {isSpeaking
                            ? t('comms.speakingNow')
                            : isInVoice
                            ? t('comms.inVoiceChannel')
                            : t('comms.notInVoice')}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0">
                      {!isInVoice ? (
                        <span className="text-[11px] font-mono text-[#94A3B8]">—</span>
                      ) : memberMicOn ? (
                        <span
                          className={`inline-flex items-center justify-center w-7 h-7 rounded-lg ${
                            isSpeaking
                              ? 'bg-[#16A34A] text-white dark:bg-emerald-400 dark:text-[#0B1020]'
                              : 'bg-[#16A34A]/12 dark:bg-emerald-500/20 text-[#16A34A] dark:text-emerald-300'
                          }`}
                        >
                          <FiMic className="w-3.5 h-3.5" />
                        </span>
                      ) : (
                        <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-[#DC2626]/10 dark:bg-rose-500/15 text-[#DC2626] dark:text-rose-400">
                          <FiMicOff className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar Panel */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 transition-all duration-200 ${
          desktopCollapsed
            ? 'w-auto'
            : `w-[350px] xl:w-[380px] zk-card rounded-2xl overflow-hidden ${
                isGameView ? 'h-[calc(100vh-8.5rem)] sticky top-20' : 'h-[580px]'
              }`
        }`}
      >
        {desktopCollapsed ? (
          <button
            type="button"
            onClick={() => setDesktopCollapsed(false)}
            className="zk-card rounded-2xl px-4 py-3 flex items-center gap-2.5 text-xs font-bold text-[#172033] dark:text-[#F8FAFC] hover:border-[#4F46E5] dark:hover:border-[#818CF8] cursor-pointer transition-colors whitespace-nowrap"
          >
            <FiMessageSquare className={`w-4 h-4 ${teamAccentText}`} />
            <span>{t('comms.openTeamComms')}</span>
            {unreadCount > 0 && (
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#4F46E5] dark:bg-[#818CF8] text-white dark:text-[#0B1020] font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
            {voiceStatus === 'connected' && (
              <FiMic className="w-3.5 h-3.5 text-[#16A34A] dark:text-emerald-400" />
            )}
            <FiChevronDown className="w-4 h-4 text-[#64748B]" />
          </button>
        ) : (
          renderPanelContent(false)
        )}
      </aside>

      {/* Mobile Floating Thumb-Zone Trigger */}
      <div className="lg:hidden fixed bottom-4 right-4 z-40">
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          className="min-h-[48px] px-4 rounded-2xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF]/95 dark:bg-[#172033]/95 backdrop-blur-md shadow-xl flex items-center gap-2.5 text-xs font-bold text-[#172033] dark:text-[#F8FAFC] cursor-pointer"
        >
          <FiMessageSquare className={`w-4 h-4 ${teamAccentText}`} />
          <span>{t('comms.mobileTrigger')}</span>
          {unreadCount > 0 && (
            <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#4F46E5] dark:bg-[#818CF8] text-white dark:text-[#0B1020] font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
          {voiceStatus === 'connected' && (
            <FiMic className="w-3.5 h-3.5 text-[#16A34A] dark:text-emerald-400" />
          )}
          <FiChevronUp className="w-4 h-4 text-[#64748B]" />
        </button>
      </div>

      {/* Mobile Bottom Sheet Drawer */}
      {mobileDrawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end">
          <div
            className="fixed inset-0 bg-[#0B1020]/60 backdrop-blur-xs"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <div className="relative z-10 h-[82vh] max-h-[82vh] w-full rounded-t-3xl border-t border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] shadow-2xl flex flex-col overflow-hidden">
            <div className="pt-2.5 pb-1 flex justify-center shrink-0">
              <div className="w-10 h-1.5 rounded-full bg-[#CBD5E1] dark:bg-[#334155]" />
            </div>
            <div className="flex-1 min-h-0 flex flex-col">{renderPanelContent(true)}</div>
          </div>
        </div>
      )}
    </>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ConnectionState,
  Participant,
  RemoteParticipant,
  RemoteTrack,
  RemoteTrackPublication,
  Room as LiveKitRoom,
  RoomEvent,
  Track,
} from 'livekit-client';
import { updateParticipantVoiceState } from '../services/roomService';
import { checkVoiceBackendStatus, requestTeamVoiceToken } from '../services/voiceService';
import { RoomStatus, TeamSide } from '../types';
import { AppError } from '../utils/appError';

export type VoiceUiStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

export interface VoicePeerState {
  uid: string;
  micEnabled: boolean;
  isSpeaking: boolean;
}

interface UseTeamVoiceParams {
  roomId: string | undefined;
  uid: string | undefined;
  team: TeamSide | undefined;
  roomStatus: RoomStatus | undefined;
  voiceEnabled: boolean;
}

export function useTeamVoice({
  roomId,
  uid,
  team,
  roomStatus,
  voiceEnabled,
}: UseTeamVoiceParams) {
  const [backendConfigured, setBackendConfigured] = useState<boolean | null>(null);
  const [status, setStatus] = useState<VoiceUiStatus>('disconnected');
  const [micEnabled, setMicEnabled] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [channelName, setChannelName] = useState<string | null>(null);
  const [speakingUids, setSpeakingUids] = useState<Set<string>>(new Set());
  const [connectedPeerMap, setConnectedPeerMap] = useState<Record<string, VoicePeerState>>({});
  const [voiceError, setVoiceError] = useState<unknown>(null);

  const lkRoomRef = useRef<LiveKitRoom | null>(null);
  const audioElsRef = useRef<Set<HTMLMediaElement>>(new Set());
  const speakerMutedRef = useRef(false);
  const activeParamsRef = useRef({ roomId, uid });

  activeParamsRef.current = { roomId, uid };

  useEffect(() => {
    speakerMutedRef.current = speakerMuted;
    audioElsRef.current.forEach((el) => {
      el.muted = speakerMuted;
    });
  }, [speakerMuted]);

  // Check if LiveKit server credentials exist
  useEffect(() => {
    let mounted = true;
    void checkVoiceBackendStatus().then((res) => {
      if (mounted) setBackendConfigured(res.configured);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const syncConnectedPeersFromRoom = useCallback((lkRoom: LiveKitRoom) => {
    const next: Record<string, VoicePeerState> = {};
    const localId = lkRoom.localParticipant.identity;
    if (localId) {
      next[localId] = {
        uid: localId,
        micEnabled: lkRoom.localParticipant.isMicrophoneEnabled,
        isSpeaking: lkRoom.localParticipant.isSpeaking,
      };
    }
    lkRoom.remoteParticipants.forEach((rp: RemoteParticipant) => {
      next[rp.identity] = {
        uid: rp.identity,
        micEnabled: rp.isMicrophoneEnabled,
        isSpeaking: rp.isSpeaking,
      };
    });
    setConnectedPeerMap(next);
  }, []);

  const cleanupAudioElements = useCallback(() => {
    audioElsRef.current.forEach((el) => {
      try {
        el.pause();
        el.srcObject = null;
        el.remove();
      } catch {
        // Ignore DOM cleanup errors
      }
    });
    audioElsRef.current.clear();
  }, []);

  const leaveVoice = useCallback(async () => {
    const lkRoom = lkRoomRef.current;
    lkRoomRef.current = null;

    if (lkRoom) {
      try {
        await lkRoom.localParticipant.setMicrophoneEnabled(false);
      } catch {
        // Ignore mic disable failure on disconnect
      }
      try {
        await lkRoom.disconnect(true);
      } catch {
        // Ignore disconnect error
      }
    }

    cleanupAudioElements();
    setStatus('disconnected');
    setMicEnabled(false);
    setChannelName(null);
    setSpeakingUids(new Set());
    setConnectedPeerMap({});

    const { roomId: activeRoomId, uid: activeUid } = activeParamsRef.current;
    if (activeRoomId && activeUid) {
      await updateParticipantVoiceState(activeRoomId, activeUid, {
        voiceConnected: false,
        microphoneEnabled: false,
      });
    }
  }, [cleanupAudioElements]);

  const joinVoice = useCallback(async () => {
    if (!roomId || !uid || !team) return;
    if (!voiceEnabled) {
      setVoiceError(
        new AppError('comms.voiceDisabledByHost', 'Host has disabled voice chat for this room.')
      );
      return;
    }
    if (lkRoomRef.current && lkRoomRef.current.state !== ConnectionState.Disconnected) {
      return;
    }

    setVoiceError(null);
    setStatus('connecting');

    try {
      const tokenData = await requestTeamVoiceToken(roomId);
      setBackendConfigured(true);

      const lkRoom = new LiveKitRoom({
        adaptiveStream: false,
        dynacast: false,
        audioCaptureDefaults: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        reconnectPolicy: {
          nextRetryDelayInMs: (ctx) => (ctx.retryCount < 5 ? 1200 * (ctx.retryCount + 1) : null),
        },
      });

      lkRoomRef.current = lkRoom;

      lkRoom.on(RoomEvent.ConnectionStateChanged, (state: ConnectionState) => {
        if (state === ConnectionState.Connected) setStatus('connected');
        else if (state === ConnectionState.Reconnecting) setStatus('reconnecting');
        else if (state === ConnectionState.Connecting) setStatus('connecting');
        else if (state === ConnectionState.Disconnected) setStatus('disconnected');
      });

      lkRoom.on(RoomEvent.Reconnecting, () => setStatus('reconnecting'));
      lkRoom.on(RoomEvent.Reconnected, () => {
        setStatus('connected');
        syncConnectedPeersFromRoom(lkRoom);
      });

      lkRoom.on(RoomEvent.Disconnected, () => {
        cleanupAudioElements();
        setStatus('disconnected');
        setMicEnabled(false);
        setSpeakingUids(new Set());
        setConnectedPeerMap({});
        if (activeParamsRef.current.roomId && activeParamsRef.current.uid) {
          void updateParticipantVoiceState(
            activeParamsRef.current.roomId,
            activeParamsRef.current.uid,
            { voiceConnected: false, microphoneEnabled: false }
          );
        }
      });

      lkRoom.on(
        RoomEvent.TrackSubscribed,
        (
          track: RemoteTrack,
          _publication: RemoteTrackPublication,
          _participant: RemoteParticipant
        ) => {
          if (track.kind === Track.Kind.Audio) {
            const el = track.attach();
            el.autoplay = true;
            el.muted = speakerMutedRef.current;
            el.style.display = 'none';
            document.body.appendChild(el);
            audioElsRef.current.add(el);
          }
          syncConnectedPeersFromRoom(lkRoom);
        }
      );

      lkRoom.on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack) => {
        if (track.kind === Track.Kind.Audio) {
          const detached = track.detach();
          detached.forEach((el) => {
            audioElsRef.current.delete(el);
            el.remove();
          });
        }
        syncConnectedPeersFromRoom(lkRoom);
      });

      lkRoom.on(RoomEvent.ParticipantConnected, () => syncConnectedPeersFromRoom(lkRoom));
      lkRoom.on(RoomEvent.ParticipantDisconnected, () => syncConnectedPeersFromRoom(lkRoom));
      lkRoom.on(RoomEvent.TrackMuted, () => syncConnectedPeersFromRoom(lkRoom));
      lkRoom.on(RoomEvent.TrackUnmuted, () => syncConnectedPeersFromRoom(lkRoom));
      lkRoom.on(RoomEvent.LocalTrackPublished, () => syncConnectedPeersFromRoom(lkRoom));
      lkRoom.on(RoomEvent.LocalTrackUnpublished, () => syncConnectedPeersFromRoom(lkRoom));

      lkRoom.on(RoomEvent.ActiveSpeakersChanged, (speakers: Participant[]) => {
        const ids = new Set<string>();
        speakers.forEach((sp) => {
          if (sp.identity) ids.add(sp.identity);
        });
        setSpeakingUids(ids);
        syncConnectedPeersFromRoom(lkRoom);
      });

      await lkRoom.connect(tokenData.serverUrl, tokenData.token);
      setChannelName(tokenData.roomName);
      setStatus('connected');

      // Explicit user-triggered mic activation only after clicking Join Voice
      let micActive = false;
      try {
        await lkRoom.localParticipant.setMicrophoneEnabled(true, {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        });
        micActive = lkRoom.localParticipant.isMicrophoneEnabled;
      } catch (micErr) {
        const name = micErr instanceof Error ? micErr.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setVoiceError(
            new AppError(
              'comms.micPermissionDenied',
              'Microphone permission was denied. Listening in muted mode.'
            )
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setVoiceError(
            new AppError(
              'comms.micNotFound',
              'No microphone device found. Listening in muted mode.'
            )
          );
        } else {
          setVoiceError(
            new AppError('comms.micGenericError', 'Could not enable microphone.')
          );
        }
      }

      setMicEnabled(micActive);
      syncConnectedPeersFromRoom(lkRoom);

      await updateParticipantVoiceState(roomId, uid, {
        voiceConnected: true,
        microphoneEnabled: micActive,
      });
    } catch (err) {
      lkRoomRef.current = null;
      cleanupAudioElements();
      setStatus('disconnected');
      setMicEnabled(false);
      setVoiceError(err);
    }
  }, [roomId, uid, team, voiceEnabled, cleanupAudioElements, syncConnectedPeersFromRoom]);

  const toggleMic = useCallback(async () => {
    const lkRoom = lkRoomRef.current;
    if (!lkRoom || status === 'disconnected') return;

    const target = !micEnabled;
    setVoiceError(null);
    try {
      await lkRoom.localParticipant.setMicrophoneEnabled(target, {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      });
      const actual = lkRoom.localParticipant.isMicrophoneEnabled;
      setMicEnabled(actual);
      syncConnectedPeersFromRoom(lkRoom);
      if (roomId && uid) {
        await updateParticipantVoiceState(roomId, uid, {
          voiceConnected: true,
          microphoneEnabled: actual,
        });
      }
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setVoiceError(
          new AppError(
            'comms.micPermissionDenied',
            'Microphone permission denied. Allow access in browser settings.'
          )
        );
      } else {
        setVoiceError(new AppError('comms.micGenericError', 'Failed to toggle microphone.'));
      }
    }
  }, [micEnabled, status, roomId, uid, syncConnectedPeersFromRoom]);

  const toggleSpeaker = useCallback(() => {
    setSpeakerMuted((prev) => !prev);
  }, []);

  // Disconnect immediately if host disables voice or room ends
  useEffect(() => {
    if (
      status !== 'disconnected' &&
      (!voiceEnabled || roomStatus === 'finished' || roomStatus === 'terminated')
    ) {
      void leaveVoice();
    }
  }, [voiceEnabled, roomStatus, status, leaveVoice]);

  // Periodic voice heartbeat while connected
  useEffect(() => {
    if (status !== 'connected' || !roomId || !uid) return;
    const timer = setInterval(() => {
      void updateParticipantVoiceState(roomId, uid, {
        voiceConnected: true,
        microphoneEnabled: micEnabled,
      });
    }, 15000);
    return () => clearInterval(timer);
  }, [status, roomId, uid, micEnabled]);

  // Ensure clean disconnect on unmount or browser close
  useEffect(() => {
    const handleUnload = () => {
      if (lkRoomRef.current) {
        try {
          void lkRoomRef.current.disconnect(true);
        } catch {
          // Ignore
        }
      }
    };
    window.addEventListener('beforeunload', handleUnload);
    return () => {
      window.removeEventListener('beforeunload', handleUnload);
      if (lkRoomRef.current) {
        void leaveVoice();
      }
    };
  }, [leaveVoice]);

  return {
    backendConfigured,
    status,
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
    clearVoiceError: () => setVoiceError(null),
  };
}

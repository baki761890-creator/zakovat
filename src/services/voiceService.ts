import { auth } from './firebase';
import { TeamSide } from '../types';
import { AppError } from '../utils/appError';

export interface VoiceTokenResponse {
  configured: boolean;
  token: string;
  serverUrl: string;
  roomName: string;
  team: TeamSide;
}

export interface VoiceBackendStatus {
  configured: boolean;
  serverUrl: string | null;
}

function getTokenEndpoint(): string {
  const override = (import.meta.env.VITE_VOICE_TOKEN_ENDPOINT as string | undefined)?.trim();
  return override || '/api/voice/token';
}

export async function checkVoiceBackendStatus(): Promise<VoiceBackendStatus> {
  const override = (import.meta.env.VITE_VOICE_TOKEN_ENDPOINT as string | undefined)?.trim();
  if (override) {
    return { configured: true, serverUrl: null };
  }
  try {
    const res = await fetch('/api/voice/status');
    if (!res.ok) return { configured: false, serverUrl: null };
    const data = (await res.json()) as Partial<VoiceBackendStatus>;
    return {
      configured: Boolean(data.configured),
      serverUrl: typeof data.serverUrl === 'string' ? data.serverUrl : null,
    };
  } catch {
    return { configured: false, serverUrl: null };
  }
}

export async function requestTeamVoiceToken(roomId: string): Promise<VoiceTokenResponse> {
  const user = auth?.currentUser;
  if (!user) {
    throw new AppError('comms.voiceAuthRequired', 'Sign in to join team voice chat.');
  }

  const idToken = await user.getIdToken();
  const res = await fetch(getTokenEndpoint(), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ roomId }),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    configured?: boolean;
    token?: string;
    serverUrl?: string;
    roomName?: string;
    team?: TeamSide;
    errorCode?: string;
    error?: string;
  };

  if (!res.ok) {
    switch (payload.errorCode) {
      case 'VOICE_NOT_CONFIGURED':
        throw new AppError(
          'comms.voiceNotConfigured',
          'LiveKit voice server is not configured yet.'
        );
      case 'VOICE_DISABLED':
        throw new AppError(
          'comms.voiceDisabledByHost',
          'Host has disabled voice chat for this room.'
        );
      case 'NOT_PARTICIPANT':
        throw new AppError(
          'comms.voiceNotParticipant',
          'Only active room participants can join voice chat.'
        );
      case 'ROOM_ENDED':
        throw new AppError('errors.roomEnded', 'This room has already ended.');
      case 'RATE_LIMITED':
        throw new AppError('errors.tooManyRequests', 'Too many requests. Please wait.');
      default:
        throw new AppError(
          'comms.voiceTokenFailed',
          payload.error || 'Could not obtain voice channel token.'
        );
    }
  }

  if (!payload.token || !payload.serverUrl || !payload.roomName || !payload.team) {
    throw new AppError('comms.voiceTokenFailed', 'Invalid voice token response.');
  }

  return {
    configured: true,
    token: payload.token,
    serverUrl: payload.serverUrl,
    roomName: payload.roomName,
    team: payload.team,
  };
}

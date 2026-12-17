import { useCallback, useRef } from 'react';
import { useAuth } from '../context/AuthContext';

export function useSoundEffects() {
  const { privateAccount } = useAuth();
  const ctxRef = useRef<AudioContext | null>(null);

  const playTone = useCallback(
    (freq: number, durationMs: number, type: OscillatorType = 'sine', gain = 0.06) => {
      if (privateAccount && !privateAccount.soundEnabled) return;
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        if (!ctxRef.current) {
          ctxRef.current = new AudioCtx();
        }
        const ctx = ctxRef.current;
        if (ctx.state === 'suspended') {
          void ctx.resume();
        }
        const osc = ctx.createOscillator();
        const amp = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, ctx.currentTime);
        amp.gain.setValueAtTime(gain, ctx.currentTime);
        amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationMs / 1000);
        osc.connect(amp);
        amp.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + durationMs / 1000);
      } catch {
        // Ignore browser autoplay restrictions
      }
    },
    [privateAccount]
  );

  const playCorrect = useCallback(() => {
    playTone(523.25, 110, 'triangle', 0.07);
    setTimeout(() => playTone(659.25, 160, 'triangle', 0.07), 90);
  }, [playTone]);

  const playIncorrect = useCallback(() => {
    playTone(220, 180, 'sawtooth', 0.04);
  }, [playTone]);

  const playTick = useCallback(() => {
    playTone(880, 45, 'sine', 0.03);
  }, [playTone]);

  const playStart = useCallback(() => {
    playTone(440, 100, 'sine', 0.05);
    setTimeout(() => playTone(554.37, 100, 'sine', 0.05), 85);
    setTimeout(() => playTone(659.25, 180, 'sine', 0.06), 170);
  }, [playTone]);

  return { playCorrect, playIncorrect, playTick, playStart };
}

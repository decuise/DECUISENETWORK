import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Loops `/order-alert.mp3` continuously while `active` is true (e.g., pending orders waiting for accept/reject).
 * Handles browser autoplay restrictions gracefully and stops immediately when `active` turns false.
 */
export function useOrderAlertSound(active: boolean) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [blocked, setBlocked] = useState(false);

  const getAudio = useCallback(() => {
    if (!audioRef.current) {
      const a = new Audio('/order-alert.mp3');
      a.loop = true;
      a.preload = 'auto';
      audioRef.current = a;
    }
    return audioRef.current;
  }, []);

  const tryPlay = useCallback(() => {
    const audio = getAudio();
    const p = audio.play();
    if (p && typeof p.then === 'function') {
      p.then(() => setBlocked(false)).catch(() => setBlocked(true));
    }
  }, [getAudio]);

  const stop = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    setBlocked(false);
  }, []);

  // Unlock autoplay on the user's first interaction if needed
  useEffect(() => {
    if (!active) return;
    const onInteract = () => {
      if (blocked) {
        tryPlay();
      }
    };
    window.addEventListener('pointerdown', onInteract, { once: true });
    window.addEventListener('keydown', onInteract, { once: true });
    return () => {
      window.removeEventListener('pointerdown', onInteract);
      window.removeEventListener('keydown', onInteract);
    };
  }, [active, blocked, tryPlay]);

  useEffect(() => {
    if (active) {
      tryPlay();
    } else {
      stop();
    }
  }, [active, tryPlay, stop]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
    };
  }, []);

  return { blocked, enableSound: tryPlay, stopSound: stop };
}

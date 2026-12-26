import { useEffect } from 'preact/hooks';
import { useServices } from '../services/ServicesProvider';

const GESTURES = ['pointerup', 'keydown', 'click'] as const;

/** Browsers let audio start only on a gesture, and put it to sleep after a call or leaving the page. */
export function useSoundUnlock(): void {
  const { sound } = useServices();
  useEffect(() => {
    const unlock = () => {
      void sound.unlock();
    };
    for (const gesture of GESTURES)
      addEventListener(gesture, unlock, { capture: true, passive: true });
    return () => {
      for (const gesture of GESTURES) removeEventListener(gesture, unlock, { capture: true });
    };
  }, [sound]);
}

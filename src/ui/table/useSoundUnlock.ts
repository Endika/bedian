import { useEffect } from 'preact/hooks';
import { useServices } from '../services/ServicesProvider';

const GESTURES = ['pointerup', 'keydown', 'click'] as const;

/**
 * Wakes the audio at the gestures of the person, which is the only time the browser lets it start,
 * and again after a call or a visit to another page has put it to sleep. Before the first one nothing sounds.
 */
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

import { useEffect, useRef, useState } from 'preact/hooks';
import {
  type BatteryState,
  createFpsProbe,
  decideMotion,
  type MotionDecision,
} from '../../application/board/motionBudget';
import { usePrefersReducedMotion } from '../dice/usePrefersReducedMotion';

type BatteryManager = EventTarget & { level: number; charging: boolean };
type Navigator2 = Navigator & {
  connection?: { saveData?: boolean };
  getBattery?: () => Promise<BatteryManager>;
};

const saveDataOn = (): boolean => (navigator as Navigator2).connection?.saveData === true;

/** The charge of the battery where the browser says it, kept up to date; null where it does not. */
function useBattery(): BatteryState | null {
  const [battery, setBattery] = useState<BatteryState | null>(null);
  useEffect(() => {
    const ask = (navigator as Navigator2).getBattery;
    if (typeof ask !== 'function') return;
    let release = () => {};
    let alive = true;
    ask
      .call(navigator)
      .then((manager) => {
        if (!alive) return;
        const read = () => setBattery({ level: manager.level, charging: manager.charging });
        read();
        manager.addEventListener('levelchange', read);
        manager.addEventListener('chargingchange', read);
        release = () => {
          manager.removeEventListener('levelchange', read);
          manager.removeEventListener('chargingchange', read);
        };
      })
      .catch(() => undefined);
    return () => {
      alive = false;
      release();
    };
  }, []);
  return battery;
}

/** Whether the page is on screen: nothing should move in a hidden tab. */
export function usePageVisible(): boolean {
  const [visible, setVisible] = useState(() => !document.hidden);
  useEffect(() => {
    const update = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  return visible;
}

export type MotionBudget = {
  decision: MotionDecision;
  /** Call with the timestamp of every animation frame; the first two seconds of them measure the device. */
  frame(now: number): void;
  /** Call when frames stopped for a reason that says nothing of the device, such as a hidden tab. */
  restartMeasure(): void;
};

/**
 * Whether the ambience of the map moves, by `decideMotion` from what the device and the person ask
 * for and from how fast the first frames came. A device found slow stays still for as long as the page lives.
 */
export function useMotionBudget(): MotionBudget {
  const reduced = usePrefersReducedMotion();
  const battery = useBattery();
  const [fps, setFps] = useState<number | null>(null);
  const probe = useRef(createFpsProbe());
  const budget = useRef<MotionBudget | null>(null);
  budget.current ??= {
    decision: 'animated',
    frame(now) {
      const measured = probe.current.tick(now);
      if (measured !== null) setFps((before) => before ?? measured);
    },
    restartMeasure: () => probe.current.reset(),
  };
  budget.current.decision = decideMotion({
    prefersReducedMotion: reduced,
    saveData: saveDataOn(),
    battery,
    fps,
  });
  return budget.current;
}

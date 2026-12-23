import { useEffect, useRef } from 'preact/hooks';

/** Tells `report` each new `value`, and only then: not when it is just another function that listens. */
export function useReport<T>(value: T, report: ((value: T) => void) | undefined) {
  const latest = useRef(report);
  latest.current = report;
  useEffect(() => {
    latest.current?.(value);
  }, [value]);
}

/** Tells `report` that something is on screen, and when it goes. */
export function useShown(report: ((shown: boolean) => void) | undefined) {
  const latest = useRef(report);
  latest.current = report;
  useEffect(() => {
    latest.current?.(true);
    return () => latest.current?.(false);
  }, []);
}

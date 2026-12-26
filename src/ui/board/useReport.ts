import { useEffect, useRef } from 'preact/hooks';

/** Only on a new value, not when `report` is just another function. */
export function useReport<T>(value: T, report: ((value: T) => void) | undefined) {
  const latest = useRef(report);
  latest.current = report;
  useEffect(() => {
    latest.current?.(value);
  }, [value]);
}

export function useShown(report: ((shown: boolean) => void) | undefined) {
  const latest = useRef(report);
  latest.current = report;
  useEffect(() => {
    latest.current?.(true);
    return () => latest.current?.(false);
  }, []);
}

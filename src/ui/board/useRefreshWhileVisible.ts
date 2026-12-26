import { useEffect, useRef } from 'preact/hooks';

/** A hidden tab stops it; coming back calls at once and restarts the clock. */
export function useRefreshWhileVisible(refresh: () => void, everyMs: number) {
  const latest = useRef(refresh);
  latest.current = refresh;
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;
    const stop = () => {
      if (timer !== null) clearInterval(timer);
      timer = null;
    };
    const start = () => {
      stop();
      timer = setInterval(() => latest.current(), everyMs);
    };
    const onVisibility = () => {
      if (document.hidden) {
        stop();
        return;
      }
      latest.current();
      start();
    };
    if (!document.hidden) start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [everyMs]);
}

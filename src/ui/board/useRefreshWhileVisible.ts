import { useEffect, useRef } from 'preact/hooks';

/**
 * Calls `refresh` every `everyMs` while the page is on screen. Coming back to a hidden tab calls it
 * at once and starts the clock again; hiding the tab, or leaving the page, stops it.
 */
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

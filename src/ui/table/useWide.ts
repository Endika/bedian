import { useEffect, useState } from 'preact/hooks';

const QUERY = '(min-width: 64rem)';

const matches = (): boolean =>
  typeof window.matchMedia !== 'function' || window.matchMedia(QUERY).matches;

/** Whether there is room for the board and the chat side by side; follows the window as it changes. */
export function useWide(): boolean {
  const [wide, setWide] = useState(matches);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(QUERY);
    const update = () => setWide(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return wide;
}

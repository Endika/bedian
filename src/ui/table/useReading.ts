import { useEffect, useState } from 'preact/hooks';

/** Only offered where map and chat are side by side; Escape goes back. */
export function useReading(offered: boolean): [boolean, (reading: boolean) => void] {
  const [asked, setAsked] = useState(false);
  const reading = asked && offered;
  useEffect(() => {
    if (!reading) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) setAsked(false);
    };
    document.addEventListener('keydown', onEscape);
    return () => document.removeEventListener('keydown', onEscape);
  }, [reading]);
  return [reading, setAsked];
}

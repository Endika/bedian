import { useEffect, useState } from 'preact/hooks';

/** Whether the chat is spread over the map to read at ease, which only a screen with both side by side offers; Escape goes back. */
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

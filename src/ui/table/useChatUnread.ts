import { useEffect, useState } from 'preact/hooks';
import { unreadAfter } from '../../application/table/tabs';

/** How many lines of the chat came while the person was not looking at it; what is there on arrival is not new. */
export function useChatUnread(
  events: readonly { seq: number }[],
  loaded: boolean,
  watching: boolean,
): number {
  const newest = events.at(-1)?.seq ?? 0;
  const [seen, setSeen] = useState<number | null>(null);
  useEffect(() => {
    if (loaded && (seen === null || watching)) setSeen(newest);
  }, [loaded, watching, newest, seen]);
  return watching || seen === null ? 0 : unreadAfter(events, seen);
}

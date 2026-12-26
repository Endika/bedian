import type { RefObject } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { TimelineEntry } from '../../application/gamelog/timeline';

const NEAR = 24;
const MARGIN = 8;

type Inputs = {
  timeline: readonly TimelineEntry[];
  /** Whether what was said before the person came has loaded. */
  loaded: boolean;
  active: boolean;
  /** Changes when the pictures load, which makes lines taller. */
  pictures: unknown;
  /** Whoever writes has read what came before. */
  own(entry: TimelineEntry): boolean;
};

const isNear = (box: HTMLElement): boolean =>
  box.scrollHeight - box.scrollTop - box.clientHeight < NEAR;

const startOf = (box: HTMLElement, seq: number): number => {
  const line = box.querySelector<HTMLElement>(`[data-seq="${seq}"]`);
  const shown = line?.closest<HTMLElement>('.chat-run') ?? line;
  return shown ? shown.offsetTop - MARGIN : box.scrollHeight;
};

/**
 * At the end while the new lines fit, else at their start so a long narration is read from its first word; a reader who went up stays.
 * Returns the first unread line when there is one to point at; `behind` means the end is out of sight.
 */
export function useReadingPlace(
  log: RefObject<HTMLDivElement | null>,
  { timeline, loaded, active, pictures, own }: Inputs,
): { fresh: number | null; behind: boolean; onScroll(): void; toEnd(): void } {
  const [fresh, setFresh] = useState<number | null>(null);
  const [behind, setBehind] = useState(false);
  const atEnd = useRef(true);
  const lastTop = useRef(0);
  const known = useRef<number | null>(null);
  const unread = useRef<{ seq: number; own: boolean } | null>(null);
  const tall = useRef(0);

  const stand = (box: HTMLElement) => {
    if (unread.current !== null) {
      const start = startOf(box, unread.current.seq);
      if (start < box.scrollHeight - box.clientHeight) {
        box.scrollTop = start;
        lastTop.current = start;
        atEnd.current = false;
        setFresh(unread.current.own ? null : unread.current.seq);
        return;
      }
      unread.current = null;
      setFresh(null);
    }
    box.scrollTop = box.scrollHeight;
  };

  useEffect(() => {
    const box = log.current as HTMLDivElement;
    const newest = timeline.at(-1)?.line.seq ?? 0;
    const before = known.current;
    if (loaded) known.current = newest;
    const first =
      before === null || newest === before
        ? undefined
        : timeline.find(({ line }) => line.seq > before);
    if (first) {
      if (own(first)) {
        atEnd.current = true;
        unread.current = { seq: first.line.seq, own: true };
      } else if (unread.current === null) {
        unread.current = { seq: first.line.seq, own: false };
        if (!atEnd.current) setFresh(first.line.seq);
      }
    }
    if (active && atEnd.current) stand(box);
    setBehind(!isNear(box));
  }, [timeline, loaded, active, pictures]);

  // Older lines come in above the ones being read, which must stay where they were.
  const oldest = timeline[0]?.key;
  useLayoutEffect(() => {
    const box = log.current as HTMLDivElement;
    if (!atEnd.current) box.scrollTop += box.scrollHeight - tall.current;
  }, [oldest]);
  useLayoutEffect(() => {
    tall.current = (log.current as HTMLDivElement).scrollHeight;
  });

  // In a combat what stands over the chat shrinks the log, which then no longer shows its end.
  useEffect(() => {
    if (typeof ResizeObserver !== 'function') return;
    const box = log.current as HTMLDivElement;
    const sizes = new ResizeObserver(() => {
      if (atEnd.current) box.scrollTop = box.scrollHeight;
    });
    sizes.observe(box);
    return () => sizes.disconnect();
  }, []);

  return {
    fresh,
    behind,
    toEnd() {
      const box = log.current as HTMLDivElement;
      atEnd.current = true;
      unread.current = null;
      setFresh(null);
      setBehind(false);
      box.scrollTop = box.scrollHeight;
    },
    onScroll() {
      const box = log.current as HTMLDivElement;
      const near = isNear(box);
      setBehind(!near);
      // Lines coming in while the log is still scrolling down leave it far from the end: only going up is the reader's doing.
      if (near || box.scrollTop < lastTop.current) atEnd.current = near;
      if (near) unread.current = null;
      lastTop.current = box.scrollTop;
    },
  };
}

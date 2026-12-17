import type { TableLink, TableNotice } from './TableEvents';

/** How long notices are gathered before the screen asks again: a burst of changes is one request. */
export const GATHER_MS = 150;

type Options = {
  startTimer(run: () => void, ms: number): () => void;
  isHidden(): boolean;
  /** Whether a notice is news to the screen; asked again when the time is up, as the screen may have caught up by then. */
  matters(notice: TableNotice): boolean;
  refresh(): void;
};

export type LiveRefresh = {
  notice(notice: TableNotice): void;
  link(now: TableLink): void;
  stop(): void;
};

/**
 * Decides when a screen asks for its view again. A notice that matters starts a short wait, and a burst
 * of them is one request if any of them still matters when the wait is over. Nothing is heard in a
 * hidden page, which refreshes when it is shown. A connection that comes back after being lost reads
 * everything at once, as the notices missed meanwhile are not sent again; the first connection reads
 * nothing, as the screen has just been loaded.
 */
export function createLiveRefresh(options: Options): LiveRefresh {
  let cancel: (() => void) | null = null;
  let heard: TableNotice[] = [];
  let connected = false;
  let lost = false;
  return {
    notice(notice) {
      if (options.isHidden() || !options.matters(notice)) return;
      heard.push(notice);
      if (cancel !== null) return;
      cancel = options.startTimer(() => {
        cancel = null;
        const burst = heard;
        heard = [];
        if (burst.some((one) => options.matters(one))) options.refresh();
      }, GATHER_MS);
    },
    link(now) {
      if (now === 'down') {
        lost = connected;
        return;
      }
      if (lost) options.refresh();
      lost = false;
      connected = true;
    },
    stop() {
      cancel?.();
      cancel = null;
      heard = [];
    },
  };
}

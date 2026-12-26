import type { TableLink, TableNotice } from './TableEvents';

/** A burst of changes is one request. */
export const GATHER_MS = 150;

type Options = {
  startTimer(run: () => void, ms: number): () => void;
  isHidden(): boolean;
  /** Asked again after the wait: the screen may have caught up. */
  matters(notice: TableNotice): boolean;
  refresh(): void;
};

export type LiveRefresh = {
  notice(notice: TableNotice): void;
  link(now: TableLink): void;
  stop(): void;
};

/**
 * A burst is one request. A hidden page hears nothing and refreshes when shown. A reconnection
 * reads everything, as missed notices are not resent; the first connection reads nothing.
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

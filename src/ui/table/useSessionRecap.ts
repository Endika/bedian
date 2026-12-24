import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { browserStorage } from '../../application/shared/storage';
import type { GameSession } from '../../application/table/SessionGateway';
import {
  createRecapMemory,
  type ListedSession,
  listedSessions,
  type Recap,
  recapOf,
  recapToCome,
} from '../../application/table/sessionRecap';

type Panel = { recap: Recap | null };

export type SessionRecapView = {
  /** What the panel shows, or null while it is closed. */
  panel: Panel | null;
  /** The closed sessions, the newest first. */
  listed: readonly ListedSession[];
  /** Opens the list, or closes the panel when it is open. */
  toggle(): void;
  /** Leaves the recap for the list. */
  seeAll(): void;
  close(): void;
};

/**
 * The recap of the last session, which the table shows once when the person opens it (decided on the first reading of
 * the sessions, or once the summary it waits for is written if nobody has played on, and never when one closes while they play), and the list of the sessions they may ask for afterwards.
 * Dismissing the recap, in either way, is remembered by this browser for that session.
 */
export function useSessionRecap(
  campaignId: string,
  sessions: readonly GameSession[],
  loaded: boolean,
): SessionRecapView {
  const memory = useMemo(() => createRecapMemory(browserStorage(), campaignId), [campaignId]);
  const [panel, setPanel] = useState<Panel | null>(null);
  const decided = useRef(false);

  useEffect(() => {
    if (!loaded || decided.current || recapToCome(sessions)) return;
    decided.current = true;
    const recap = recapOf(sessions, memory.isSeen);
    if (recap !== null) setPanel({ recap });
  }, [loaded, sessions, memory]);

  const read = () => {
    if (panel?.recap) memory.see(panel.recap.number);
  };
  const close = () => {
    read();
    setPanel(null);
  };

  return {
    panel,
    listed: listedSessions(sessions),
    toggle: () => (panel === null ? setPanel({ recap: null }) : close()),
    seeAll: () => {
      read();
      setPanel({ recap: null });
    },
    close,
  };
}

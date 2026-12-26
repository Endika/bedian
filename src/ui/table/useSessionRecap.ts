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
  /** Null while closed. */
  panel: Panel | null;
  /** Newest first. */
  listed: readonly ListedSession[];
  toggle(): void;
  seeAll(): void;
  close(): void;
};

/**
 * The recap is shown once when the person opens the table (or once its awaited summary is written, if nobody has played on),
 * never when a session closes while they play. Dismissing it is remembered by this browser for that session.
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

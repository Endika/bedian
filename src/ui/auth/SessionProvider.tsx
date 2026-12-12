import { type ComponentChildren, createContext } from 'preact';
import { useContext, useEffect, useState } from 'preact/hooks';
import type { Session } from '../../application/auth/AuthGateway';
import { clearDraft } from '../../application/character/wizard/draftStorage';
import { browserStorage } from '../../application/shared/storage';
import { useServices } from '../services/ServicesProvider';

type SessionState = { session: Session | null; ready: boolean };

const SessionContext = createContext<SessionState>({ session: null, ready: false });

export function SessionProvider({ children }: { children: ComponentChildren }) {
  const { auth } = useServices();
  const [state, setState] = useState<SessionState>({ session: null, ready: false });

  useEffect(() => {
    let signedIn = false;
    return auth.onSessionChange((session) => {
      if (signedIn && session === null) clearDraft(browserStorage());
      signedIn = session !== null;
      setState({ session, ready: true });
    });
  }, [auth]);

  return <SessionContext.Provider value={state}>{children}</SessionContext.Provider>;
}

export function useSessionState(): SessionState {
  return useContext(SessionContext);
}

export function useSession(): Session | null {
  return useSessionState().session;
}

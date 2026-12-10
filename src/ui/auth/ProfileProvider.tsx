import { type ComponentChildren, createContext } from 'preact';
import { useContext, useEffect, useState } from 'preact/hooks';
import { useServices } from '../services/ServicesProvider';
import { useSession } from './SessionProvider';

type ProfileState = { displayName: string | null; setDisplayName(name: string): void };

const ProfileContext = createContext<ProfileState>({ displayName: null, setDisplayName: () => {} });

export function ProfileProvider({ children }: { children: ComponentChildren }) {
  const { account } = useServices();
  const userId = useSession()?.userId;
  const [displayName, setDisplayName] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) {
      setDisplayName(null);
      return;
    }
    let cancelled = false;
    account.getProfile(userId).then((result) => {
      if (!cancelled && result.ok) setDisplayName(result.profile.displayName);
    });
    return () => {
      cancelled = true;
    };
  }, [account, userId]);

  return (
    <ProfileContext.Provider value={{ displayName, setDisplayName }}>
      {children}
    </ProfileContext.Provider>
  );
}

export function useProfile(): ProfileState {
  return useContext(ProfileContext);
}

import { type ComponentChildren, createContext } from 'preact';
import { useContext, useEffect, useState } from 'preact/hooks';
import { useServices } from '../services/ServicesProvider';
import { useSession } from './SessionProvider';

type ProfileState = {
  displayName: string | null;
  setDisplayName(name: string): void;
  /** The id of the colour of the person's dice; null is the default die, and while it is not known. */
  dieColor: string | null;
  setDieColor(id: string | null): void;
};

const ProfileContext = createContext<ProfileState>({
  displayName: null,
  setDisplayName: () => {},
  dieColor: null,
  setDieColor: () => {},
});

export function ProfileProvider({ children }: { children: ComponentChildren }) {
  const { account } = useServices();
  const userId = useSession()?.userId;
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [dieColor, setDieColor] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) {
      setDisplayName(null);
      setDieColor(null);
      return;
    }
    let cancelled = false;
    account.getProfile(userId).then((result) => {
      if (!cancelled && result.ok) setDisplayName(result.profile.displayName);
    });
    account.getDieColor(userId).then((result) => {
      if (!cancelled && result.ok) setDieColor(result.dieColor);
    });
    return () => {
      cancelled = true;
    };
  }, [account, userId]);

  return (
    <ProfileContext.Provider value={{ displayName, setDisplayName, dieColor, setDieColor }}>
      {children}
    </ProfileContext.Provider>
  );
}

export function useProfile(): ProfileState {
  return useContext(ProfileContext);
}

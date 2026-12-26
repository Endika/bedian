import { useEffect } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import { isCurrentPath, withBase } from '../../application/navigation/paths';
import { useSession } from '../auth/SessionProvider';
import { pendingInvite } from './pendingInvite';

export function ResumeInvite() {
  const session = useSession();
  const { path, route } = useLocation();
  const arrived = isCurrentPath(path, '/') || isCurrentPath(path, '/entrar');
  useEffect(() => {
    if (session && arrived && pendingInvite.load() !== null) route(withBase('/unirse'));
  }, [session, arrived]);
  return null;
}

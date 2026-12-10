import { useLocation } from 'preact-iso';
import { isCurrentPath, withBase } from '../../application/navigation/paths';
import { useProfile } from './ProfileProvider';
import { useSessionState } from './SessionProvider';

export function AccountNavItem() {
  const { path } = useLocation();
  const { session, ready } = useSessionState();
  const { displayName } = useProfile();
  if (!ready) return null;

  const target = session ? '/cuenta' : '/entrar';
  const label = session ? (displayName ?? session.email) : 'Entrar';
  return (
    <li class="nav-account">
      <a href={withBase(target)} aria-current={isCurrentPath(path, target) ? 'page' : undefined}>
        {label}
      </a>
    </li>
  );
}

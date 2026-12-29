import type { ComponentChildren } from 'preact';
import { useLocation } from 'preact-iso';
import {
  isCurrentPath,
  isInsidePath,
  isTablePath,
  withBase,
} from '../../application/navigation/paths';
import { AccountNavItem } from '../auth/AccountNavItem';
import { useSession } from '../auth/SessionProvider';
import { FeedbackScroll } from '../feedback/FeedbackScroll';
import { routes } from '../routes';
import { useServices } from '../services/ServicesProvider';
import { ThemeToggle } from '../theme/ThemeToggle';
import { SiteMenu } from './SiteMenu';
import { SOURCE_URL } from './source';
import './shell.css';

const SRD_URL = 'https://www.dndbeyond.com/srd';
const LICENSE_URL = 'https://creativecommons.org/licenses/by/4.0/legalcode';

function BrandMark() {
  return (
    <svg class="brand-mark" viewBox="0 0 64 64" width="30" height="30" aria-hidden="true">
      <g fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round">
        <path stroke-width="4" d="M32 5 55.4 18.5v27L32 59 8.6 45.5v-27Z" />
        <path stroke-width="3" d="M32 13 48.5 41.5h-33Z" />
        <path stroke-width="2.5" d="M32 13V5M48.5 41.5l6.9 4M15.5 41.5l-6.9 4" />
      </g>
    </svg>
  );
}

function currentOf(path: string, routePath: string): 'page' | 'true' | undefined {
  if (isCurrentPath(path, routePath)) return 'page';
  return isInsidePath(path, routePath) ? 'true' : undefined;
}

export function Shell({ children }: { children: ComponentChildren }) {
  const { path } = useLocation();
  const { features } = useServices();
  const signedIn = useSession() !== null;
  const atTable = isTablePath(path);

  const letter = features.accounts && signedIn ? <FeedbackScroll /> : null;

  const bar = (
    <div class="shell-bar">
      <a class="brand" href={withBase('/')}>
        <BrandMark />
        <span>Bedian</span>
      </a>
      <nav aria-label="Principal">
        <ul>
          {routes
            .filter(
              (route) =>
                !route.fallback && route.inNav !== false && (route.signedIn !== true || signedIn),
            )
            .map((route) => (
              <li key={route.path}>
                <a href={withBase(route.path)} aria-current={currentOf(path, route.path)}>
                  {route.title}
                </a>
              </li>
            ))}
          <AccountNavItem />
        </ul>
      </nav>
      <ThemeToggle />
    </div>
  );

  return (
    <div class="shell" data-table={atTable}>
      <a class="skip-link" href="#main">
        Saltar al contenido
      </a>
      <header class="shell-header">
        {atTable ? (
          <>
            <SiteMenu>{bar}</SiteMenu>
            {letter}
          </>
        ) : (
          bar
        )}
      </header>
      <main id="main" tabIndex={-1}>
        <div class="container">{children}</div>
      </main>
      <footer class="shell-footer">
        <div class="container footer-inner">
          <p class="footer-links">
            <a href={withBase('/privacidad')}>Privacidad</a>
            <a href={withBase('/creditos')}>Créditos</a>
            <a href={SOURCE_URL}>Código fuente</a>
            <small class="version">v{__APP_VERSION__}</small>
          </p>
          <p class="attribution">
            Esta obra incluye material procedente del documento de referencia del sistema 5.2.1
            (“SRD 5.2.1”) de Wizards of the Coast LLC, disponible en <a href={SRD_URL}>{SRD_URL}</a>
            . La licencia sobre el SRD 5.2.1 se concede de acuerdo con la licencia internacional de
            atribución/reconocimiento 4.0 de Creative Commons, disponible en{' '}
            <a href={LICENSE_URL}>{LICENSE_URL}</a>.
          </p>
        </div>
      </footer>
      {atTable ? null : letter}
    </div>
  );
}

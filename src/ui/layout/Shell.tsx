import type { ComponentChildren } from 'preact';
import { useLocation } from 'preact-iso';
import { isCurrentPath, withBase } from '../../application/navigation/paths';
import { AccountNavItem } from '../auth/AccountNavItem';
import { routes } from '../routes';
import { ThemeToggle } from '../theme/ThemeToggle';
import './shell.css';

const SRD_URL = 'https://www.dndbeyond.com/srd';
const LICENSE_URL = 'https://creativecommons.org/licenses/by/4.0/legalcode';

export function Shell({ children }: { children: ComponentChildren }) {
  const { path } = useLocation();

  return (
    <div class="shell">
      <a class="skip-link" href="#main">
        Saltar al contenido
      </a>
      <header class="shell-header">
        <a class="brand" href={withBase('/')}>
          Bedian
        </a>
        <nav aria-label="Principal">
          <ul>
            {routes
              .filter((route) => !route.fallback && route.inNav !== false)
              .map((route) => (
                <li key={route.path}>
                  <a
                    href={withBase(route.path)}
                    aria-current={isCurrentPath(path, route.path) ? 'page' : undefined}
                  >
                    {route.title}
                  </a>
                </li>
              ))}
            <AccountNavItem />
          </ul>
        </nav>
        <ThemeToggle />
      </header>
      <main id="main" tabIndex={-1}>
        {children}
      </main>
      <footer class="shell-footer">
        <p class="attribution">
          Esta obra incluye material procedente del documento de referencia del sistema 5.2.1 (“SRD
          5.2.1”) de Wizards of the Coast LLC, disponible en <a href={SRD_URL}>{SRD_URL}</a>. La
          licencia sobre el SRD 5.2.1 se concede de acuerdo con la licencia internacional de
          atribución/reconocimiento 4.0 de Creative Commons, disponible en{' '}
          <a href={LICENSE_URL}>{LICENSE_URL}</a>.
        </p>
        <p>
          <a href={withBase('/privacidad')}>Privacidad</a>
        </p>
        <small class="version">v{__APP_VERSION__}</small>
      </footer>
    </div>
  );
}

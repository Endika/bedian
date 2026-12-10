import type { ComponentChildren } from 'preact';
import { useLocation } from 'preact-iso';
import { isCurrentPath, withBase } from '../../application/navigation/paths';
import { AccountNavItem } from '../auth/AccountNavItem';
import { routes } from '../routes';
import { ThemeToggle } from '../theme/ThemeToggle';
import './shell.css';

const LICENSE_URL = 'https://creativecommons.org/licenses/by/4.0/';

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
        <p>
          Incluye material del SRD 5.2 de Wizards of the Coast, <a href={LICENSE_URL}>CC-BY-4.0</a>
        </p>
        <p>
          <a href={withBase('/privacidad')}>Privacidad</a>
        </p>
        <small class="version">v{__APP_VERSION__}</small>
      </footer>
    </div>
  );
}

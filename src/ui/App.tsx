import type { ComponentType } from 'preact';
import { useEffect } from 'preact/hooks';
import { LocationProvider, Route, Router } from 'preact-iso';
import { documentTitle, withBase } from '../application/navigation/paths';
import { ProfileProvider } from './auth/ProfileProvider';
import { SessionProvider } from './auth/SessionProvider';
import { Shell } from './layout/Shell';
import { type AppRoute, routes } from './routes';

function withDocumentTitle({ title, path, component: Page }: AppRoute): ComponentType {
  return function TitledPage() {
    useEffect(() => {
      document.title = documentTitle(title, path === '/');
    }, []);
    return <Page />;
  };
}

const titledRoutes = routes.map((route) => ({
  path: withBase(route.path),
  fallback: route.fallback === true,
  component: withDocumentTitle(route),
}));

export function App() {
  return (
    <LocationProvider>
      <SessionProvider>
        <ProfileProvider>
          <Shell>
            <Router>
              {titledRoutes.map((route) =>
                route.fallback ? (
                  <Route key={route.path} default component={route.component} />
                ) : (
                  <Route key={route.path} path={route.path} component={route.component} />
                ),
              )}
            </Router>
          </Shell>
        </ProfileProvider>
      </SessionProvider>
    </LocationProvider>
  );
}

import type { ComponentType } from 'preact';
import { useEffect } from 'preact/hooks';
import { LocationProvider, Route, Router } from 'preact-iso';
import { documentTitle, withBase } from '../application/navigation/paths';
import { ProfileProvider } from './auth/ProfileProvider';
import { SessionProvider } from './auth/SessionProvider';
import { ResumeInvite } from './campaign/ResumeInvite';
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

const titled = (list: readonly AppRoute[]) =>
  list.map((route) => ({
    path: withBase(route.path),
    fallback: route.fallback === true,
    component: withDocumentTitle(route),
  }));

const titledRoutes = titled(routes);

/** `extraRoutes` are pages that exist only in some builds, such as the development panel. */
export function App({ extraRoutes = [] }: { extraRoutes?: readonly AppRoute[] }) {
  const pages = [...titled(extraRoutes), ...titledRoutes];
  return (
    <LocationProvider>
      <SessionProvider>
        <ProfileProvider>
          <ResumeInvite />
          <Shell>
            <Router>
              {pages.map((route) =>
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

export const BASE_PATH = '/bedian';

const APP_NAME = 'Bedian';

export function withBase(path: string): string {
  return `${BASE_PATH}${path}`;
}

function trimTrailingSlashes(path: string): string {
  return path.replace(/\/+$/, '');
}

export function isCurrentPath(currentPath: string, routePath: string): boolean {
  return trimTrailingSlashes(currentPath) === trimTrailingSlashes(withBase(routePath));
}

export function isInsidePath(currentPath: string, routePath: string): boolean {
  return (
    routePath !== '/' &&
    trimTrailingSlashes(currentPath).startsWith(`${trimTrailingSlashes(withBase(routePath))}/`)
  );
}

/** Whether the page is the table itself, which gives its whole height to the game. */
export const isTablePath = (path: string): boolean => /\/mesa\/*$/.test(path);

const HOME_TITLE = 'Bedian · Crónicas de Eriodor';

export function documentTitle(pageTitle: string, isHome: boolean): string {
  return isHome ? HOME_TITLE : `${pageTitle} · ${APP_NAME}`;
}

export function appUrl(origin: string): string {
  return `${origin}${withBase('/')}`;
}

export function recoveryUrl(origin: string): string {
  return `${origin}${withBase('/restablecer')}`;
}

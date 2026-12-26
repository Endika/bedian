import { isUuid } from '../../domain/shared/uuid';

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

/** The table takes the whole height. */
export const isTablePath = (path: string): boolean => /\/mesa\/*$/.test(path);

export const levelUpPath = (characterId: string, campaignId: string | null): string =>
  withBase(`/personajes/${characterId}/subir${campaignId === null ? '' : `?mesa=${campaignId}`}`);

export const afterLevelUp = (characterId: string, campaignId: string | undefined): string =>
  withBase(isUuid(campaignId) ? `/campanas/${campaignId}/mesa` : `/personajes/${characterId}`);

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

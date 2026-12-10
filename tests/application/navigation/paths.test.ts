import { expect, test } from 'vitest';
import {
  appUrl,
  BASE_PATH,
  documentTitle,
  HOME_TITLE,
  isCurrentPath,
  isInsidePath,
  recoveryUrl,
  withBase,
} from '../../../src/application/navigation/paths';

test('base path is the GitHub Pages project path', () => {
  expect(BASE_PATH).toBe('/bedian');
});

test('withBase prefixes the base path', () => {
  expect(withBase('/')).toBe('/bedian/');
  expect(withBase('/catalogo')).toBe('/bedian/catalogo');
});

test('isCurrentPath matches the route with or without trailing slashes', () => {
  expect(isCurrentPath('/bedian/catalogo', '/catalogo')).toBe(true);
  expect(isCurrentPath('/bedian/catalogo/', '/catalogo')).toBe(true);
  expect(isCurrentPath('/bedian', '/')).toBe(true);
  expect(isCurrentPath('/bedian/', '/')).toBe(true);
  expect(isCurrentPath('/bedian//', '/')).toBe(true);
});

test('isCurrentPath rejects other paths', () => {
  expect(isCurrentPath('/bedian/entrar', '/catalogo')).toBe(false);
  expect(isCurrentPath('/bedian/catalogo/otro', '/catalogo')).toBe(false);
  expect(isCurrentPath('/catalogo', '/catalogo')).toBe(false);
  expect(isCurrentPath('/bedian/catalogo', '/')).toBe(false);
});

test('documentTitle appends the app name', () => {
  expect(documentTitle('Catálogo', false)).toBe('Catálogo · Bedian');
});

test('documentTitle for the home page is the full site title', () => {
  expect(documentTitle('Inicio', true)).toBe('Bedian · Crónicas de Eriodor');
  expect(HOME_TITLE).toBe('Bedian · Crónicas de Eriodor');
});

test('appUrl joins an origin with the app home', () => {
  expect(appUrl('https://endika.github.io')).toBe('https://endika.github.io/bedian/');
});

test('recoveryUrl points at the reset page under the base', () => {
  expect(recoveryUrl('https://endika.github.io')).toBe(
    'https://endika.github.io/bedian/restablecer',
  );
});

test('a page inside a section is told apart from the section itself', () => {
  expect(isInsidePath('/bedian/compendio/conjuros', '/compendio')).toBe(true);
  expect(isInsidePath('/bedian/compendio/conjuros/', '/compendio')).toBe(true);
  expect(isInsidePath('/bedian/compendio', '/compendio')).toBe(false);
  expect(isInsidePath('/bedian/compendiox', '/compendio')).toBe(false);
  expect(isInsidePath('/bedian/catalogo', '/compendio')).toBe(false);
});

test('the home page is never a section of the rest', () => {
  expect(isInsidePath('/bedian/catalogo', '/')).toBe(false);
});

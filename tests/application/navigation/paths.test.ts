import { expect, test } from 'vitest';
import {
  afterLevelUp,
  appUrl,
  BASE_PATH,
  documentTitle,
  isCurrentPath,
  isInsidePath,
  isTablePath,
  levelUpPath,
  recoveryUrl,
} from '../../../src/application/navigation/paths';

test('base path is the GitHub Pages project path', () => {
  expect(BASE_PATH).toBe('/bedian');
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

test('the table is the page of a game, not its settings', () => {
  expect(isTablePath('/bedian/campanas/c1/mesa')).toBe(true);
  expect(isTablePath('/bedian/mesa/')).toBe(true);
  expect(isTablePath('/bedian/mesa/ajustes')).toBe(false);
  expect(isTablePath('/bedian/campanas')).toBe(false);
  expect(isTablePath('/bedian/sobremesa')).toBe(false);
});

test('levelling up from a table goes back to it, and from the sheet to the sheet', () => {
  const table = 'c0000000-0000-4000-8000-000000000001';
  expect(levelUpPath('p1', null)).toBe('/bedian/personajes/p1/subir');
  expect(levelUpPath('p1', table)).toBe(`/bedian/personajes/p1/subir?mesa=${table}`);
  expect(afterLevelUp('p1', table)).toBe(`/bedian/campanas/${table}/mesa`);
  expect(afterLevelUp('p1', undefined)).toBe('/bedian/personajes/p1');
  expect(afterLevelUp('p1', '../../otra')).toBe('/bedian/personajes/p1');
});

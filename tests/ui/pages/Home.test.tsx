import { cleanup, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, expect, test, vi } from 'vitest';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { renderApp } from '../renderApp';

afterEach(cleanup);

const main = () => within(screen.getByRole('main'));

test('explains what Bedian is', () => {
  renderApp('/bedian/');
  expect(main().getByRole('heading', { level: 2, name: 'Qué es Bedian' })).toBeTruthy();
  expect(main().getByText(/personas aventureras de Bedian/)).toBeTruthy();
  expect(main().getByText(/Reglas del SRD 5\.2/)).toBeTruthy();
});

test('shows an example turn with a d20 result', () => {
  renderApp('/bedian/');
  expect(main().getByRole('heading', { level: 2, name: 'Así se juega' })).toBeTruthy();
  expect(main().getByText(/Percepción: d20 \(14\) \+ 3 = 17 contra CD 15/)).toBeTruthy();
  expect(main().getByText('Éxito.')).toBeTruthy();
  expect(main().getByText(/Ejemplo ilustrativo/)).toBeTruthy();
});

test('plays the example instead once it has loaded', async () => {
  renderApp('/bedian/');
  expect(document.querySelector('.showcase-board')).not.toBeNull();
  expect(await main().findByRole('button', { name: 'Combate' })).toBeTruthy();
  expect(main().queryByText(/Percepción: d20/)).toBeNull();
});

test('leaves the example as text when the played one cannot load', async () => {
  vi.doMock('../../../src/ui/showcase/Showcase', () => {
    throw new Error('gone');
  });
  renderApp('/bedian/');
  await waitFor(() => expect(document.querySelector('.showcase-board')).toBeNull());
  expect(main().getByText(/Percepción: d20/)).toBeTruthy();
  vi.doUnmock('../../../src/ui/showcase/Showcase');
});

test('anonymous visitors get Entrar and the catalog link', () => {
  renderApp('/bedian/');
  expect(main().getByRole('link', { name: 'Entrar' }).getAttribute('href')).toBe('/bedian/entrar');
  expect(main().getByRole('link', { name: 'Ver catálogo' }).getAttribute('href')).toBe(
    '/bedian/catalogo',
  );
});

test('people with a session only get the catalog link', async () => {
  const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
  await auth.signIn('ana@example.com', 'secret123');
  renderApp('/bedian/', { auth });
  expect(main().queryByRole('link', { name: 'Entrar' })).toBeNull();
  expect(main().getByRole('link', { name: 'Ver catálogo' })).toBeTruthy();
});

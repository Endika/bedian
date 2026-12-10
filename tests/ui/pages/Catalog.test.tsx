import { cleanup, render, screen, within } from '@testing-library/preact';
import { afterEach, expect, test } from 'vitest';
import { catalog } from '../../../src/content/catalog';
import type { CatalogEntry } from '../../../src/domain/catalog/CatalogEntry';
import { CatalogCard } from '../../../src/ui/catalog/CatalogCard';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { renderApp } from '../renderApp';

afterEach(cleanup);

test('lists the catalog', () => {
  renderApp('/bedian/catalogo');
  const cards = screen.getAllByRole('article');
  expect(cards).toHaveLength(3);
  expect(cards.map((c) => within(c).getByRole('heading', { level: 2 }).textContent)).toEqual(
    catalog.map((e) => e.title),
  );
});

test('each card shows levels, duration, players and tags', () => {
  renderApp('/bedian/catalogo');
  const [crypt, , tower] = screen.getAllByRole('article') as [
    HTMLElement,
    HTMLElement,
    HTMLElement,
  ];
  expect(within(crypt).getByText('1–3')).toBeTruthy();
  expect(within(crypt).getByText('3 h')).toBeTruthy();
  expect(within(crypt).getByText('2–5 personas')).toBeTruthy();
  expect(within(crypt).getByText('muertos vivientes')).toBeTruthy();
  expect(within(tower).getByText('2,5 h')).toBeTruthy();
});

test('a range with equal ends shows one number', () => {
  const [entry] = catalog as [CatalogEntry];
  render(<CatalogCard entry={{ ...entry, levels: [3, 3], players: [4, 4] }} />);
  expect(screen.getByText('3')).toBeTruthy();
  expect(screen.getByText('4 personas')).toBeTruthy();
});

test('play asks to sign in when anonymous', () => {
  renderApp('/bedian/catalogo');
  const buttons = screen.getAllByRole('link', { name: 'Jugar' });
  expect(buttons).toHaveLength(3);
  for (const button of buttons) expect(button.getAttribute('href')).toBe('/bedian/entrar');
  expect(screen.queryByText('Preparar campaña')).toBeNull();
});

test('with a session the action reads Preparar campaña and is not available yet', async () => {
  const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
  await auth.signIn('ana@example.com', 'secret123');
  renderApp('/bedian/catalogo', { auth });
  const buttons = screen.getAllByRole('button', { name: 'Preparar campaña' });
  expect(buttons).toHaveLength(3);
  for (const button of buttons) expect((button as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getAllByText('Llega pronto')).toHaveLength(3);
  expect(screen.queryByRole('link', { name: 'Jugar' })).toBeNull();
});

test('says the adventures are examples', () => {
  renderApp('/bedian/catalogo');
  expect(screen.getByText(/Aventuras de ejemplo de Bedian/)).toBeTruthy();
});

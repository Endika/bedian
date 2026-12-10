import { cleanup, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, expect, test } from 'vitest';
import { CATEGORIES } from '../../../../src/application/compendium/categories';
import { FAKE_COUNTS } from '../../../fakes/fakeCompendium';
import { renderApp } from '../../renderApp';

afterEach(cleanup);

test('the hub shows a card per category with its count and link', async () => {
  const { compendium } = renderApp('/bedian/compendio');
  expect(await screen.findByRole('heading', { level: 1, name: 'Compendio' })).toBeTruthy();
  const cards = screen.getAllByRole('article');
  expect(cards).toHaveLength(CATEGORIES.length);
  CATEGORIES.forEach((category, index) => {
    const card = cards[index] as HTMLElement;
    const link = within(card).getByRole('link', { name: category.title });
    expect(link.getAttribute('href')).toBe(`/bedian/compendio/${category.slug}`);
    expect(within(card).getByText(category.lead)).toBeTruthy();
    expect(card.textContent).toContain(`${FAKE_COUNTS[category.id]} entradas`);
  });
  expect(compendium.calls).toEqual([]);
});

test('the categories are second-level headings under the page title', async () => {
  renderApp('/bedian/compendio');
  await screen.findByRole('heading', { level: 1, name: 'Compendio' });
  expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(
    CATEGORIES.map((category) => category.title),
  );
});

test('the navigation links to the compendium and marks it inside its pages', async () => {
  renderApp('/bedian/compendio');
  const nav = await screen.findByRole('navigation', { name: 'Principal' });
  const link = within(nav).getByRole('link', { name: 'Compendio' });
  expect(link.getAttribute('href')).toBe('/bedian/compendio');
  expect(link.getAttribute('aria-current')).toBe('page');
  cleanup();
  renderApp('/bedian/compendio/conjuros');
  const inner = within(await screen.findByRole('navigation', { name: 'Principal' }));
  await waitFor(() =>
    expect(inner.getByRole('link', { name: 'Compendio' }).getAttribute('aria-current')).toBe(
      'true',
    ),
  );
  expect(inner.getByRole('link', { name: 'Inicio' }).getAttribute('aria-current')).toBeNull();
});

test('the title of the tab names the compendium', async () => {
  renderApp('/bedian/compendio');
  await waitFor(() => expect(document.title).toBe('Compendio · Bedian'));
});

test('the attribution of the SRD stays in the footer', async () => {
  renderApp('/bedian/compendio');
  await screen.findByRole('heading', { level: 1, name: 'Compendio' });
  expect(screen.getByText(/Esta obra incluye material procedente/)).toBeTruthy();
});
